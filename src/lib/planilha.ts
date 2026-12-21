import { supabase } from "@/integrations/supabase/client";

// Leitura das abas da planilha pela função `fetch-sheet`, que confere o login e a
// liberação da conta antes de responder. O navegador só conhece o gid de cada aba.

export const GID = {
  b1Lista: "424984913",
  b1Denominador: "2062770567",
  b2Lista: "929511633",
  b3: "1259472924",
  b4Lista: "506888516",
  escovacao: "155025387",
  b5: "987145384",
  b6: "1896101952",
  oficial: "533321977",
} as const;

interface Opcoes {
  /** Ignora a cópia de até 1 minuto guardada no servidor. */
  semCache?: boolean;
}

const pedir = async (gids: string[], { semCache }: Opcoes): Promise<Record<string, string>> => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Sessão encerrada. Entre de novo.");

  const url = new URL(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/fetch-sheet`);
  url.searchParams.set("gids", gids.join(","));
  if (semCache) url.searchParams.set("nocache", "1");

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
    cache: "no-store",
  });
  const corpo = await res.json().catch(() => null);
  if (!res.ok || !corpo?.abas) {
    throw new Error(corpo?.error ?? `Falha ao carregar a planilha (${res.status})`);
  }
  return corpo.abas;
};

// Dois componentes pedindo a mesma aba ao mesmo tempo dividem uma só busca.
const emAndamento = new Map<string, Promise<Record<string, string>>>();

/** CSV de várias abas numa só leitura, na ordem pedida. */
export const buscarAbas = async (gids: string[], opcoes: Opcoes = {}): Promise<string[]> => {
  const chave = `${gids.join(",")}|${opcoes.semCache ? 1 : 0}`;
  let busca = emAndamento.get(chave);
  if (!busca) {
    busca = pedir(gids, opcoes).finally(() => emAndamento.delete(chave));
    emAndamento.set(chave, busca);
  }
  const abas = await busca;
  return gids.map((g) => abas[g] ?? "");
};

export const buscarAba = async (gid: string, opcoes: Opcoes = {}): Promise<string> =>
  (await buscarAbas([gid], opcoes))[0];
