// ── Visão por equipe (B1–B6) ──────────────────────────────────────────────────
// Filtro que troca os cards padrão de cada aba por cards de TODAS as equipes:
//  - "quad": média do quadrimestre + numerador/denominador de cada mês;
//  - "Mmm/aaaa": só aquele mês.
import { Quadrimestre, getQuadrimestreAtual } from "@/hooks/useQuadrimesterFilter";

export type VisaoEquipes = "padrao" | "quad" | string;

const MES_ABBR = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const INICIO_QUAD: Record<string, number> = { Q1: 0, Q2: 4, Q3: 8 };

/** Os 4 meses do quadrimestre no formato do Resultado Final ("Set/2026"). */
export function mesesDoQuadrimestre(quad: Quadrimestre): string[] {
  const m = /^(Q[1-3])-(\d{4})$/.exec(quad);
  if (!m) return [];
  const ini = INICIO_QUAD[m[1]];
  return [0, 1, 2, 3].map((i) => `${MES_ABBR[ini + i]}/${m[2]}`);
}

/** Meses do quadrimestre que já começaram (mês atual incluído). */
export function mesesDecorridosDoQuadrimestre(quad: Quadrimestre, hoje: Date = new Date()): string[] {
  const chaveHoje = hoje.getFullYear() * 12 + hoje.getMonth();
  return mesesDoQuadrimestre(quad).filter((rot) => {
    const [a, b] = rot.split("/");
    return Number(b) * 12 + MES_ABBR.indexOf(a) <= chaveHoje;
  });
}

/** true quando o rótulo é o mês corrente do calendário. */
export function ehMesAtual(rotulo: string, hoje: Date = new Date()): boolean {
  return rotulo === `${MES_ABBR[hoje.getMonth()]}/${hoje.getFullYear()}`;
}

/**
 * Quadrimestre usado na visão por equipe: o escolhido no filtro "períodos" da aba
 * (quando há exatamente um); senão o quadrimestre atual ("média atual").
 */
export function quadDaVisao(quadrimestresFiltro: Quadrimestre[], hoje: Date = new Date()): Quadrimestre {
  return quadrimestresFiltro.length === 1 ? quadrimestresFiltro[0] : getQuadrimestreAtual(hoje);
}

/** Visão efetiva: um mês que não pertence ao quadrimestre volta para a média do quadrimestre. */
export function visaoEfetiva(visao: VisaoEquipes, quad: Quadrimestre, hoje: Date = new Date()): VisaoEquipes {
  if (visao === "padrao" || visao === "quad") return visao;
  return mesesDecorridosDoQuadrimestre(quad, hoje).includes(visao) ? visao : "quad";
}

export function rotuloQuadrimestre(quad: Quadrimestre): string {
  const m = /^Q([1-3])-(\d{4})$/.exec(quad);
  return m ? `${m[1]}º Quadrimestre ${m[2]}` : "Todos os períodos";
}
