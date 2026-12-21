// Leitura e parser CSV usados pelas ferramentas MCP (sem dependências de React).
import type { ToolContext } from "@lovable.dev/mcp-js";
import type { Dataset } from "./datasets";

export const parseCsvLine = (line: string): string[] => {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === "," && !quoted) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
};

export interface ParsedCsv {
  headers: string[];
  rows: Record<string, string>[];
}

export const parseCsv = (text: string): ParsedCsv => {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r/g, "");
  const lines = clean.split("\n").filter((l) => l.trim() !== "");
  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = parseCsvLine(lines[0]);
  const rows = lines.slice(1).map((line) => {
    const cols = parseCsvLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = cols[i] ?? "";
    });
    return row;
  });
  return { headers, rows };
};

/**
 * Lê a aba pela função fetch-sheet com o login de quem está usando a ferramenta;
 * é ela que confere se a conta está liberada.
 */
export const fetchCsv = async (d: Dataset, ctx: ToolContext): Promise<ParsedCsv> => {
  const token = ctx.getToken();
  if (!token) throw new Error("Entre com sua conta para consultar os dados.");
  const base = `https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co`;
  const res = await fetch(`${base}/functions/v1/fetch-sheet?gids=${d.gid}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  const corpo = await res.json().catch(() => null);
  if (!res.ok || !corpo?.abas) {
    throw new Error(corpo?.error ?? `Falha ao buscar planilha (HTTP ${res.status})`);
  }
  return parseCsv(corpo.abas[d.gid] ?? "");
};

// Normaliza texto para comparação (sem acento, minúsculo) e trata ESF como ESB.
export const norm = (v: string) =>
  (v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\besf\b/g, "esb")
    .trim();
