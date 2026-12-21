// Entrega as abas da planilha de Saúde Bucal só para contas liberadas (tabela user_roles).
// GET ?gids=1,2,3[&nocache=1]  →  { abas: { "1": "<csv>", ... }, desatualizado: boolean }
//
// Segredos: BUCAL_SHEET_ID (id da planilha), LOVABLE_API_KEY e GOOGLE_SHEETS_API_KEY
// (os dois últimos vêm com o conector Google Sheets do Lovable).
import { createClient } from 'npm:@supabase/supabase-js@2'

const GATEWAY_URL = 'https://connector-gateway.lovable.dev/google_sheets/v4'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
}

// Abas que o painel pode pedir. A aba de logins (CPF) fica de fora de propósito.
const GIDS_PERMITIDOS = new Set([
  '424984913', // B1 lista
  '2062770567', // B1 denominador
  '929511633', // B2 lista
  '1259472924', // B3
  '506888516', // B4 lista
  '155025387', // Escovação
  '987145384', // B5
  '1896101952', // B6
  '533321977', // Dados oficiais
  '1300316699', // ATUAL
  '645080147', // MARÇO
  '2122957753', // ABRIL
  '300918085', // MAIO
  '2120414249', // JUNHO
  '789702773', // JULHO
  '1863916880', // AGOSTO
  '1275522351', // SETEMBRO
  '485720590', // OUTUBRO
  '1129364055', // NOVEMBRO
  '878538494', // DEZEMBRO
])

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })

/** Mesmo formato do CSV publicado pelo Google: todas as linhas com a mesma quantidade de colunas. */
function toCsv(values: unknown[][]): string {
  const colunas = values.reduce((max, row) => Math.max(max, row.length), 0)
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v)
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return values
    .map((row) => Array.from({ length: colunas }, (_, i) => esc(row[i])).join(','))
    .join('\n')
}

// Cache em memória por instância, para não estourar a cota de leitura do Google Sheets.
const CACHE = new Map<string, { csv: string; expira: number }>()
const CACHE_TTL_MS = 60_000
let titulos: { porGid: Map<string, string>; expira: number } | null = null
const TITULOS_TTL_MS = 10 * 60_000

class ErroSheets extends Error {
  constructor(public status: number) {
    super(`Google Sheets respondeu ${status}`)
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** GET no conector, repetindo em 429/5xx. */
async function lerSheets(caminho: string, chaves: { lovable: string; sheets: string }) {
  let status = 0
  for (const espera of [0, 400, 1200, 2500]) {
    if (espera) await sleep(espera)
    const resp = await fetch(`${GATEWAY_URL}/spreadsheets/${caminho}`, {
      headers: { Authorization: `Bearer ${chaves.lovable}`, 'X-Connection-Api-Key': chaves.sheets },
    })
    if (resp.ok) return await resp.json()
    status = resp.status
    console.error('[fetch-sheet] Google Sheets', status, (await resp.text()).slice(0, 300))
    if (status !== 429 && status < 500) break
  }
  throw new ErroSheets(status)
}

type Chaves = { lovable: string; sheets: string }

/** A API lê pelo nome da aba; o painel usa o gid, que não muda se a aba for renomeada. */
async function titulosPorGid(sheetId: string, chaves: Chaves, forcar: boolean) {
  if (!forcar && titulos && titulos.expira > Date.now()) return titulos.porGid
  const meta = await lerSheets(`${sheetId}?fields=sheets.properties(sheetId,title)`, chaves)
  const porGid = new Map<string, string>()
  for (const s of meta.sheets ?? []) porGid.set(String(s.properties.sheetId ?? 0), s.properties.title)
  titulos = { porGid, expira: Date.now() + TITULOS_TTL_MS }
  return porGid
}

async function baixarAbas(sheetId: string, gids: string[], chaves: Chaves) {
  const ler = async (forcarTitulos: boolean) => {
    const porGid = await titulosPorGid(sheetId, chaves, forcarTitulos)
    const ranges = gids.map((g) => {
      const titulo = porGid.get(g)
      if (!titulo) throw new ErroSheets(404)
      return `ranges=${encodeURIComponent(`'${titulo.replace(/'/g, "''")}'`)}`
    })
    const q = [...ranges, 'valueRenderOption=FORMATTED_VALUE', 'dateTimeRenderOption=FORMATTED_STRING']
    return await lerSheets(`${sheetId}/values:batchGet?${q.join('&')}`, chaves)
  }
  let resp
  try {
    resp = await ler(false)
  } catch (e) {
    // Aba renomeada ou criada depois do cache de nomes: relê os nomes uma vez.
    if (!(e instanceof ErroSheets) || (e.status !== 400 && e.status !== 404)) throw e
    resp = await ler(true)
  }
  // O batchGet devolve os intervalos na mesma ordem em que foram pedidos.
  gids.forEach((g, i) => {
    CACHE.set(g, { csv: toCsv(resp.valueRanges?.[i]?.values ?? []), expira: Date.now() + CACHE_TTL_MS })
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const auth = req.headers.get('Authorization')
    if (!auth?.startsWith('Bearer ')) return json({ error: 'Entre com sua conta.' }, 401)

    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: auth } },
    })
    const { data, error } = await supabase.auth.getClaims(auth.slice('Bearer '.length))
    if (error || !data?.claims?.sub) return json({ error: 'Sessão inválida. Entre de novo.' }, 401)

    // A RLS de user_roles deixa cada pessoa ler só a própria liberação.
    const { data: papeis, error: erroPapel } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', data.claims.sub)
      .limit(1)
    if (erroPapel) {
      console.error('[fetch-sheet] user_roles', erroPapel.message)
      return json({ error: 'Não foi possível conferir o acesso.' }, 500)
    }
    if (!papeis?.length) return json({ error: 'Conta ainda não liberada.' }, 403)

    const url = new URL(req.url)
    const gids = [...new Set((url.searchParams.get('gids') ?? '').split(',').filter(Boolean))]
    if (!gids.length) return json({ error: 'Informe gids.' }, 400)
    if (gids.some((g) => !GIDS_PERMITIDOS.has(g))) return json({ error: 'Aba não permitida.' }, 403)

    const sheetId = Deno.env.get('BUCAL_SHEET_ID')
    const lovable = Deno.env.get('LOVABLE_API_KEY')
    const sheets = Deno.env.get('GOOGLE_SHEETS_API_KEY')
    const faltando = Object.entries({
      BUCAL_SHEET_ID: sheetId,
      LOVABLE_API_KEY: lovable,
      GOOGLE_SHEETS_API_KEY: sheets,
    }).filter(([, v]) => !v).map(([k]) => k)
    if (!sheetId || !lovable || !sheets) {
      return json({ error: `Configuração incompleta: falta ${faltando.join(', ')}.` }, 500)
    }

    const semCache = url.searchParams.get('nocache') === '1'
    const buscar = gids.filter((g) => semCache || (CACHE.get(g)?.expira ?? 0) <= Date.now())
    let desatualizado = false
    if (buscar.length) {
      try {
        await baixarAbas(sheetId, buscar, { lovable, sheets })
      } catch (e) {
        // Google fora do ar: usa a última cópia, se houver de todas as abas pedidas.
        if (gids.some((g) => !CACHE.has(g))) throw e
        desatualizado = true
      }
    }

    return json({ abas: Object.fromEntries(gids.map((g) => [g, CACHE.get(g)!.csv])), desatualizado })
  } catch (e) {
    console.error('[fetch-sheet]', e)
    if (e instanceof ErroSheets) {
      return json({ error: `Não foi possível ler a planilha (Google respondeu ${e.status}).` }, 502)
    }
    return json({ error: 'Erro ao ler a planilha.' }, 500)
  }
})
