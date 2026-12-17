// Dados mensais de B1 e B2 lidos das abas por mês da planilha (MARÇO … DEZEMBRO, ATUAL).
// Essas abas são a fonte das contagens de B1 (numerador) e B2 (numerador e denominador).
// As abas "B1 LISTA" e "B2 LISTA" servem só como listas de pacientes, não para contar.

import { normalizeEquipe } from "@/hooks/useOficialData";

export interface LinhaMensal {
  mes: string;    // "MM/YYYY"
  equipe: string; // nome da equipe como o painel usa (ex.: "ESB PEDREIRAS")
  numB1: number;
  numB2: number;
  denB2: number;
}

export interface DadosMensais {
  linhas: LinhaMensal[];
  /** Meses ("MM/YYYY") que têm aba com dados. */
  meses: Set<string>;
}

export interface SomaMensal {
  numB1: number;
  numB2: number;
  denB2: number;
  /** false quando o mês não tem aba com dados. */
  temDado: boolean;
}

/** As abas mensais identificam a equipe pelo INE; aqui fica o nome usado no restante do painel. */
export const EQUIPE_POR_INE: Record<string, string> = {
  "0001951963": "ESB PEDREIRAS",
  "0001951157": "ESB CENTRO",
  "0002375389": "ESB ACAMPAMENTO",
  "0001951939": "ESB ARARINHA",
  "0001951823": "ESB EMPRÉSTIMOS",
  "0001951580": "ESB CROATÁ/JATOBÁ",
  "0002518619": "ESB CENTRO SEDE 2",
  "0002518627": "ESB CENTRO SEDE 3",
  "0001952072": "ESB VILA NAIARA/OLHO D'ÁGUA",
};

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Chave de comparação de equipe: ESF→ESB, SEDE 1→CENTRO, maiúsculas e sem acento. */
export const chaveEquipe = (nome: string): string => semAcento(normalizeEquipe(nome));

const toNum = (v: string | undefined): number => {
  const s = (v ?? "").trim();
  if (!s || s === "-") return 0;
  return parseFloat(s.replace(/\./g, "").replace(",", ".")) || 0;
};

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

/** Converte o nome da coluna INE ("0001951963 - ESB - PEDREIRA") no nome da equipe do painel. */
export const equipeDaColunaIne = (raw: string): string | null => {
  const ine = raw.match(/^\s*(\d{6,})/)?.[1];
  if (ine && EQUIPE_POR_INE[ine]) return EQUIPE_POR_INE[ine];
  // INE desconhecido: usa o nome escrito depois do código ("ESB - X" → "ESB X").
  const nome = raw.replace(/^\s*\d+\s*-\s*/, "").replace(/\s*-\s*/g, " ").trim();
  return nome ? nome.toUpperCase() : null;
};

/**
 * Lê o CSV de uma aba mensal. Cabeçalho esperado:
 * INE | B1 Numerador | B1 Denominador | B1 (%) | | B2 Numerador | B2 Denominador | ...
 */
export const parseAbaMensal = (csv: string, mes: string): LinhaMensal[] => {
  const lines = csv.split("\n").map((l) => l.replace(/\r$/, "")).filter((l) => l.trim() !== "");
  if (lines.length < 2) return [];
  const header = parseLinhaCSV(lines[0].replace(/^\uFEFF/, "")).map((h) => h.toUpperCase().replace(/\s+/g, " "));
  const col = (nome: string, padrao: number) => {
    const i = header.indexOf(nome);
    return i >= 0 ? i : padrao;
  };
  const cIne = col("INE", 0);
  const cNumB1 = col("B1 NUMERADOR", 1);
  const cNumB2 = col("B2 NUMERADOR", 5);
  const cDenB2 = col("B2 DENOMINADOR", 6);

  const out: LinhaMensal[] = [];
  for (const line of lines.slice(1)) {
    const f = parseLinhaCSV(line);
    const equipe = equipeDaColunaIne(f[cIne] ?? "");
    if (!equipe) continue;
    out.push({ mes, equipe, numB1: toNum(f[cNumB1]), numB2: toNum(f[cNumB2]), denB2: toNum(f[cDenB2]) });
  }
  return out;
};

/** "MM/YYYY" de um mês (0–11) e ano. */
export const chaveMes = (mesIdx: number, ano: number): string =>
  `${String(mesIdx + 1).padStart(2, "0")}/${ano}`;

/**
 * Soma B1/B2 de um mês. `equipes` vazio (ou "all") = todas as equipes do município.
 */
export const somarMes = (
  dados: DadosMensais | null | undefined,
  mes: string,
  equipes: string[] | string = [],
): SomaMensal => {
  const lista = typeof equipes === "string" ? (equipes === "all" || !equipes ? [] : [equipes]) : equipes;
  const filtro = lista.length > 0 ? new Set(lista.map(chaveEquipe)) : null;
  const soma: SomaMensal = { numB1: 0, numB2: 0, denB2: 0, temDado: !!dados?.meses.has(mes) };
  if (!dados) return soma;
  for (const l of dados.linhas) {
    if (l.mes !== mes) continue;
    if (filtro && !filtro.has(chaveEquipe(l.equipe))) continue;
    soma.numB1 += l.numB1;
    soma.numB2 += l.numB2;
    soma.denB2 += l.denB2;
  }
  return soma;
};

export const montarDadosMensais = (linhas: LinhaMensal[]): DadosMensais => ({
  linhas,
  meses: new Set(linhas.map((l) => l.mes)),
});
