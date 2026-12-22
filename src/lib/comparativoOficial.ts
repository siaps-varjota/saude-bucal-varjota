// Comparativo mês a mês entre o resultado oficial (SIAPS) e o preliminar (planilha).
// No restante do painel o oficial substitui o preliminar; aqui os dois são lidos separados.

import { calcularResultadoFinal, conceitoPorIndicador, type Conceito, type EquipeResult } from "@/hooks/useResultadoFinal";
import type { OficialData, OficialRow } from "@/hooks/useOficialData";
import type { Quadrimestre } from "@/hooks/useQuadrimesterFilter";
import { chaveEquipe } from "@/lib/dadosMensais";
import { percentualB2 } from "@/lib/b2Percentage";
import { MESES_ABBR } from "@/lib/mesesFiltro";

export const INDICADORES_COMPARATIVO = [
  { codigo: "B1", label: "1ª Consulta Odontológica" },
  { codigo: "B2", label: "Tratamento Concluído" },
  { codigo: "B3", label: "Taxa de Exodontias" },
  { codigo: "B4", label: "Escovação Supervisionada" },
  { codigo: "B5", label: "Proced. Odont. Preventivos" },
  { codigo: "B6", label: "Trat. Restaurador Atraumático" },
] as const;

type Codigo = (typeof INDICADORES_COMPARATIVO)[number]["codigo"];

export interface ValorComparado {
  numerador: number;
  denominador: number;
  porcentagem: number;
  conceito: Conceito;
}

export interface LinhaComparativo {
  codigo: Codigo;
  label: string;
  oficial: ValorComparado | null;
  preliminar: ValorComparado | null;
  /** Oficial − preliminar, em pontos percentuais; null quando falta um dos lados. */
  diferenca: number | null;
  mesmoConceito: boolean | null;
  /** Equipes somadas na linha. */
  equipes: number;
}

/** Entradas de calcularResultadoFinal, sem período, equipe e oficial. */
type Args = Parameters<typeof calcularResultadoFinal>;
export interface FontesPreliminares {
  patients: Args[0];
  tratamentoPatients: Args[1];
  tab3Patients: Args[2];
  tab4Patients: Args[3];
  tab5Patients: Args[4];
  tab6Patients: Args[5];
  denominadorB1Data: Args[8];
  dadosMensais?: Args[11];
  escovacao?: Args[12];
}

/** "11/2026" → "Nov/2026" */
export const rotuloMes = (mes: string): string => {
  const [mm, ano] = mes.split("/");
  return `${MESES_ABBR[Number(mm) - 1]}/${ano}`;
};

const quadDoMes = (mes: string): Quadrimestre => {
  const [mm, ano] = mes.split("/").map(Number);
  return `Q${Math.ceil(mm / 4) as 1 | 2 | 3}-${ano}` as Quadrimestre;
};

/** Meses ("MM/YYYY") do primeiro mês com oficial até o mês atual, do mais recente ao mais antigo. */
export const mesesDoComparativo = (oficial: OficialData | undefined, hoje = new Date()) => {
  const comOficial = new Set((oficial?.rows ?? []).map((r) => r.mes));
  const ordem = (m: string) => { const [mm, a] = m.split("/").map(Number); return a * 12 + mm - 1; };
  const atual = hoje.getFullYear() * 12 + hoje.getMonth();
  const passados = [...comOficial].map(ordem).filter((n) => n <= atual);
  const inicio = passados.length > 0 ? Math.min(...passados) : atual;
  const lista: { mes: string; temOficial: boolean }[] = [];
  for (let n = atual; n >= inicio; n--) {
    const mes = `${String((n % 12) + 1).padStart(2, "0")}/${Math.floor(n / 12)}`;
    lista.push({ mes, temOficial: comOficial.has(mes) });
  }
  return lista;
};

/** Resultado preliminar por equipe no quadrimestre do mês, sem usar nada do oficial. */
export const preliminarDoMes = (f: FontesPreliminares, mes: string): EquipeResult[] =>
  calcularResultadoFinal(
    f.patients, f.tratamentoPatients, f.tab3Patients, f.tab4Patients, f.tab5Patients, f.tab6Patients,
    quadDoMes(mes), "all", f.denominadorB1Data, undefined, [], f.dadosMensais, f.escovacao,
  ).porEquipe;

interface Contagem { num: number; den: number }

const montarValor = (codigo: Codigo, label: string, c: Contagem): ValorComparado => {
  const porcentagem = codigo === "B2" ? percentualB2(c.num, c.den) : (c.num / c.den) * 100;
  return { numerador: c.num, denominador: c.den, porcentagem, conceito: conceitoPorIndicador(label, porcentagem) };
};

const somar = (contagens: Contagem[]): Contagem | null =>
  contagens.length === 0 ? null : contagens.reduce((s, c) => ({ num: s.num + c.num, den: s.den + c.den }), { num: 0, den: 0 });

/**
 * As 6 linhas do mês. `equipe` = "all" soma o município. Quando os dois lados têm dado, a soma usa
 * só as equipes presentes em ambos, para a diferença não vir de uma equipe que falta em um deles.
 */
export const montarComparativo = (
  preliminares: EquipeResult[],
  oficial: OficialData | undefined,
  mes: string,
  equipe = "all",
  mesesEscovacao?: Set<string>,
): LinhaComparativo[] => {
  const alvo = equipe === "all" ? null : chaveEquipe(equipe);
  const incluir = (nome: string) => alvo === null || chaveEquipe(nome) === alvo;
  const rotulo = rotuloMes(mes);

  return INDICADORES_COMPARATIVO.map(({ codigo, label }) => {
    const oficiais = new Map<string, Contagem>();
    (oficial?.rows ?? []).filter((r) => r.mes === mes && incluir(r.equipe)).forEach((r) => {
      const den = r[`den${codigo}` as keyof OficialRow] as number;
      if (den > 0) oficiais.set(chaveEquipe(r.equipe), { num: r[`num${codigo}` as keyof OficialRow] as number, den });
    });

    const prelim = new Map<string, Contagem>();
    preliminares.filter((r) => incluir(r.equipe)).forEach((r) => {
      const m = r.indicadores.find((i) => i.indicador === label)?.mesesDetalhe.find((d) => d.mes === rotulo);
      if (!m || m.denominador <= 0) return;
      // B4 zerado em mês sem coluna na aba ESCOVAÇÃO é falta de registro, não resultado zero.
      if (codigo === "B4" && m.numerador === 0 && !mesesEscovacao?.has(mes)) return;
      const chave = chaveEquipe(r.equipe);
      if (!prelim.has(chave)) prelim.set(chave, { num: m.numerador, den: m.denominador });
    });

    const emAmbos = [...oficiais.keys()].filter((k) => prelim.has(k));
    const dosDois = (mapa: Map<string, Contagem>) =>
      emAmbos.length > 0 ? emAmbos.map((k) => mapa.get(k)!) : [...mapa.values()];
    const somaOf = somar(dosDois(oficiais));
    const somaPre = somar(dosDois(prelim));
    const of = somaOf && montarValor(codigo, label, somaOf);
    const pre = somaPre && montarValor(codigo, label, somaPre);

    return {
      codigo, label, oficial: of, preliminar: pre,
      diferenca: of && pre ? of.porcentagem - pre.porcentagem : null,
      mesmoConceito: of && pre ? of.conceito === pre.conceito : null,
      equipes: emAmbos.length || Math.max(oficiais.size, prelim.size),
    };
  });
};
