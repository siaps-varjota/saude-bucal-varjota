// B4 — numerador mensal lido da aba "ESCOVAÇÃO" da planilha.
// Formato: Equipe | 09/2026 | 10/2026 | ... (uma coluna por mês, valor = crianças com escovação).
// Nos meses que têm coluna nessa aba, o numerador do B4 vem daqui; nos demais segue a "B4 LISTA".
// O denominador continua sendo a "B4 LISTA" (crianças 6–12 anos da equipe).

import { chaveEquipe } from "@/lib/dadosMensais";

export interface DadosEscovacao {
  /** chave `${chaveEquipe(equipe)}|MM/YYYY` → quantidade */
  valores: Map<string, number>;
  /** Meses ("MM/YYYY") que têm coluna na aba. */
  meses: Set<string>;
}

const parseLinhaCSV = (line: string): string[] => {
  const fields: string[] = [];
  let cur = "";
  let q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (ch === "," && !q) { fields.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  fields.push(cur.trim());
  return fields;
};

const toNum = (v: string | undefined): number => {
  const s = (v ?? "").trim();
  if (!s || s === "-") return 0;
  return parseFloat(s.replace(/\./g, "").replace(",", ".")) || 0;
};

/** "9/2026", "09/2026" → "09/2026"; outro texto → null. */
const normalizarMes = (raw: string): string | null => {
  const m = raw.trim().match(/^(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const mes = parseInt(m[1], 10);
  if (mes < 1 || mes > 12) return null;
  return `${String(mes).padStart(2, "0")}/${m[2]}`;
};

export const parseAbaEscovacao = (csv: string): DadosEscovacao => {
  const valores = new Map<string, number>();
  const meses = new Set<string>();
  const lines = csv.split("\n").map((l) => l.replace(/\r$/, "")).filter((l) => l.trim() !== "");
  if (lines.length < 2) return { valores, meses };

  const header = parseLinhaCSV(lines[0].replace(/^\uFEFF/, ""));
  const colunas = header
    .map((h, i) => ({ i, mes: i === 0 ? null : normalizarMes(h) }))
    .filter((c): c is { i: number; mes: string } => !!c.mes);
  colunas.forEach((c) => meses.add(c.mes));

  for (const line of lines.slice(1)) {
    const f = parseLinhaCSV(line);
    const equipe = (f[0] ?? "").trim();
    if (!equipe || equipe.toUpperCase() === "TOTAL") continue;
    const chave = chaveEquipe(equipe);
    for (const c of colunas) {
      const k = `${chave}|${c.mes}`;
      valores.set(k, (valores.get(k) ?? 0) + toNum(f[c.i]));
    }
  }
  return { valores, meses };
};

/**
 * Numerador B4 do mês pela aba ESCOVAÇÃO. `equipes` vazio (ou "all") = município.
 * Retorna null quando o mês não tem coluna na aba (usar a B4 LISTA).
 */
export const escovacaoDoMes = (
  dados: DadosEscovacao | null | undefined,
  mes: string,
  equipes: string[] | string = [],
): number | null => {
  if (!dados || !dados.meses.has(mes)) return null;
  const lista = typeof equipes === "string" ? (equipes === "all" || !equipes ? [] : [equipes]) : equipes;
  const filtro = lista.length > 0 ? new Set(lista.map(chaveEquipe)) : null;
  let soma = 0;
  dados.valores.forEach((v, k) => {
    const [eq, m] = k.split("|");
    if (m !== mes) return;
    if (filtro && !filtro.has(eq)) return;
    soma += v;
  });
  return soma;
};
