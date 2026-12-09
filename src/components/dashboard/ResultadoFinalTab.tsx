import { limitarPercentualB2 } from "@/lib/b2Percentage";
import { exodontiaSimulationDeltas } from "@/lib/exodontiaSimulation";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { FonteBadge } from "@/components/dashboard/FonteBadge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Trophy, Award, Filter, ChevronDown, ChevronRight,
  BarChart2, Target, FileDown, FlaskConical, HelpCircle, X, GitBranch,
} from "lucide-react";
import { toast } from "sonner";
import { EquipeResult, Conceito, IndicadorResult } from "@/hooks/useResultadoFinal";
import { rotuloUnidade, slugUnidade } from "@/lib/pdfUnidade";
import { Quadrimestre, QUADRIMESTRE_OPTIONS_SEM_TODOS } from "@/hooks/useQuadrimesterFilter";

import { META_THRESHOLDS, strictMeta, calcFaltam as calcFaltamShared, calcFaltamMediaMensal, calcFaltamMesAtual, calcFaltamMesAtualB3, projetaMediaMensal, chaveMes, indiceMesAberto } from "@/lib/metaThresholds";
import { formatDesempate } from "@/lib/desempateScore";
import { MesReferenciaMultiSelect } from "./MesReferenciaMultiSelect";

interface ResultadoFinalTabProps {
  geral: EquipeResult;
  porEquipe: EquipeResult[];
  /** Todas as equipes, sem o filtro: base da posição real no ranking. */
  todasEquipes?: EquipeResult[];
  quadrimestre: Quadrimestre;
  onQuadrimestreChange: (q: Quadrimestre) => void;
  equipe: string;
  onEquipeChange: (e: string) => void;
  equipeOptions: string[];
  mesesFiltro?: string[];
  onMesesFiltroChange?: (v: string[]) => void;
}

const INDICADOR_OPTIONS = [
  { value: "todos",                          label: "Todos os Indicadores" },
  { value: "1ª Consulta Odontológica",       label: "B1 — 1ª Consulta Odontológica" },
  { value: "Tratamento Concluído",           label: "B2 — Tratamento Concluído" },
  { value: "Taxa de Exodontias",             label: "B3 — Taxa de Exodontias" },
  { value: "Escovação Supervisionada",       label: "B4 — Escovação Supervisionada" },
  { value: "Proced. Odont. Preventivos",     label: "B5 — Proced. Odont. Preventivos" },
  { value: "Trat. Restaurador Atraumático",  label: "B6 — Trat. Restaurador Atraumático" },
];

const CONCEITO_LABELS: Record<Conceito, string> = {
  regular: "Regular", suficiente: "Suficiente", bom: "Bom", otimo: "Ótimo", none: "-",
};

const CONCEITO_COLORS: Record<Conceito, string> = {
  regular:    "bg-red-100 text-red-700 border-red-200",
  suficiente: "bg-amber-100 text-amber-700 border-amber-200",
  bom:        "bg-emerald-100 text-emerald-700 border-emerald-200",
  otimo:      "bg-blue-100 text-blue-700 border-blue-200",
  none:       "bg-muted text-muted-foreground border-border",
};

const NOTA_SCORE: Record<Conceito, string> = {
  regular: "0,25", suficiente: "0,50", bom: "0,75", otimo: "1,00", none: "0,00",
};

// ── Thresholds para Meta do Quadrimestre ─────────────────────────────────────
// Regra única compartilhada com o PDF de pendências (src/lib/metaThresholds.ts)


// ── Indicadores que exibem o card de Simulação ────────────────────────────────
const INDICADORES_COM_SIMULACAO = new Set([
  "1ª Consulta Odontológica",
  "Tratamento Concluído",
  "Taxa de Exodontias",
  "Escovação Supervisionada",
  "Proced. Odont. Preventivos",
  "Trat. Restaurador Atraumático",
]);

// ── Helpers ───────────────────────────────────────────────────────────────────
function getNotaFinalColor(nota: number): string {
  if (nota > 7.5)  return "text-blue-700";
  if (nota >= 5)   return "text-emerald-700";
  if (nota >= 2.6) return "text-amber-700";
  return "text-red-700";
}

function getNotaFinalBg(nota: number): string {
  if (nota > 7.5)  return "bg-gradient-to-br from-blue-100 to-blue-50 border-blue-200";
  if (nota >= 5)   return "bg-gradient-to-br from-emerald-100 to-emerald-50 border-emerald-200";
  if (nota >= 2.6) return "bg-gradient-to-br from-amber-100 to-amber-50 border-amber-200";
  return "bg-gradient-to-br from-red-100 to-red-50 border-red-200";
}

function getConceitoFinal(nota: number): Conceito {
  if (nota > 7.5) return "otimo";
  if (nota >= 5) return "bom";
  if (nota >= 2.6) return "suficiente";
  return "regular";
}

function fmtNum(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function derivaConceito(pct: number, thresholds: NonNullable<(typeof META_THRESHOLDS)[string]>): {
  label: string; textColor: string; bgBorder: string; nota: string;
} {
  if (pct > thresholds.thresholdOtimo * 100)
    return { label: "Ótimo",      textColor: "text-blue-700",    bgBorder: "bg-blue-50 border-blue-200",       nota: "1,00" };
  if (pct > thresholds.thresholdBom * 100)
    return { label: "Bom",        textColor: "text-emerald-700", bgBorder: "bg-emerald-50 border-emerald-200", nota: "0,75" };
  if (pct > 0)
    return { label: "Suficiente", textColor: "text-amber-700",   bgBorder: "bg-amber-50 border-amber-200",     nota: "0,50" };
  return   { label: "Regular",   textColor: "text-red-700",     bgBorder: "bg-red-50 border-red-200",         nota: "0,25" };
}

// ── B3 (Taxa de Exodontias) — menor-melhor, faixa NÃO monotônica ────────────
// Conforme Nota Metodológica B3: Ótimo é uma faixa intermediária (≥3% e <10%),
// não o extremo — abaixo de 3% também é Regular. derivaConceito() genérico
// (que assume "maior % = melhor", crescente) não serve aqui; B3 precisa de
// função própria fiel à tabela de parâmetros da nota metodológica:
//   Ótimo:      ≥ 3%  e < 10%
//   Bom:        ≥ 10% e < 12%
//   Suficiente: ≥ 12% e < 14%
//   Regular:    < 3%  ou ≥ 14%
function derivaConceitoB3(pct: number): {
  label: string; textColor: string; bgBorder: string; nota: string;
} {
  if (pct >= 3 && pct < 10)
    return { label: "Ótimo",      textColor: "text-blue-700",    bgBorder: "bg-blue-50 border-blue-200",       nota: "1,00" };
  if (pct >= 10 && pct < 12)
    return { label: "Bom",        textColor: "text-emerald-700", bgBorder: "bg-emerald-50 border-emerald-200", nota: "0,75" };
  if (pct >= 12 && pct < 14)
    return { label: "Suficiente", textColor: "text-amber-700",   bgBorder: "bg-amber-50 border-amber-200",     nota: "0,50" };
  return   { label: "Regular",   textColor: "text-red-700",     bgBorder: "bg-red-50 border-red-200",         nota: "0,25" };
}

// Nº de meses do período visualizado (4 = quadrimestre completo)
const PeriodoMesesContext = createContext(4);

// ── Card Meta do Quadrimestre ─────────────────────────────────────────────────
// Método: o conceito do período é a MÉDIA dos percentuais mensais. Para fechar o
// período com média ≥ meta, (N × meta − Σ meses já fechados) é dividido entre o
// mês em andamento e os meses que ainda não aconteceram; o mês atual precisa
// atingir esse percentual (os próximos serão calculados quando existirem).
const MetaQuadrimestreCard = ({
  denominador,
  numerador,
  thresholds,
  deltaNum,
  deltaDenom,
  faltaUnit: faltaUnitProp,
  meses,
  capMensal,
}: {
  denominador: number;
  numerador: number;
  thresholds: NonNullable<(typeof META_THRESHOLDS)[string]>;
  deltaNum?: number;
  deltaDenom?: number;
  faltaUnit?: string;
  mesesDecorridos?: number;
  meses?: { mes?: string; numerador: number; denominador: number }[];
  /** Teto da razão mensal na média (ex.: 1 para B2, que nunca passa de 100%). */
  capMensal?: number;
}) => {
  const periodoMeses = useContext(PeriodoMesesContext);
  const unit      = thresholds.unit || "atend.";
  const exibeUnit = faltaUnitProp ?? unit;
  const dn = deltaNum ?? 1;
  const dd = deltaDenom ?? 0;

  const mesesLista = (meses ?? []).map(m => ({ mes: m.mes, num: m.numerador ?? 0, den: m.denominador ?? 0 }));
  const calc = (threshold: number) =>
    calcFaltamMesAtual(mesesLista, periodoMeses, threshold, dn, dd, capMensal);
  const bom   = calc(thresholds.thresholdBom);
  const otimo = calc(thresholds.thresholdOtimo);

  // Sem dados mensais: mantém o somatório do período como alternativa.
  const semMeses = !bom || !otimo;
  const aggBom   = calcFaltamShared(numerador, denominador, thresholds.thresholdBom,   dn, dd);
  const aggOtimo = calcFaltamShared(numerador, denominador, thresholds.thresholdOtimo, dn, dd);

  const mesAtual = bom?.idxAberto != null ? mesesLista[bom.idxAberto] : undefined;
  const numMes = mesAtual?.num ?? numerador;

  // Semanas que restam no mês atual (só quando o mês atual é o mês do calendário).
  const hoje = new Date();
  const ehMesCorrente = !!mesAtual && chaveMes(mesAtual.mes) === hoje.getFullYear() * 12 + hoje.getMonth();
  const diasNoMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate();
  const semanasRestantes = ehMesCorrente ? Math.max(1, diasNoMes - hoje.getDate() + 1) / 7 : 0;
  const fmtSemanal = (faltam: number) => semanasRestantes > 0 ? (faltam / semanasRestantes).toFixed(1) : "—";

  const renderColuna = (
    r: ReturnType<typeof calcFaltamMesAtual> | null,
    agg: number,
    okClass: string,
    labelMeta: string,
    ehOtimo: boolean,
  ) => {
    // Mês inalcançável pela média mensal: propõe 100% no mês atual e nos próximos.
    if (r && r.faltam === null && mesAtual && dd > 0) {
      // Indicadores em que cada unidade nova também soma no denominador (B5, B6):
      // o % do mês só se aproxima de 100% sem nunca chegar, então não existe
      // "faltam p/ 100%". Mostrar (denominador − numerador) aqui dava um número
      // MENOR que o do Bom, o que não faz sentido.
      return (
        <>
          <p className="text-xs font-medium text-red-600">Inalcançável no período</p>
          <p className="text-xs font-semibold text-foreground">
            Mesmo somando atendimentos neste mês{r.mesAberto ? ` (${r.mesAberto})` : ""}, a média não chega a {labelMeta.replace(/^[<>]=?\s*/, "")}.
          </p>
          {ehOtimo && <p className="text-xs text-muted-foreground">Foque em garantir o Bom.</p>}
        </>
      );
    }
    if (r && r.faltam === null && mesAtual) {
      const falta100 = Math.max(0, Math.ceil(mesAtual.den - mesAtual.num));
      const restantes = Math.max(1, periodoMeses - (r.idxAberto ?? 0));
      return (
        <>
          <p className="text-xs font-medium text-red-600">Inalcançável no período</p>
          <p className="text-xs font-semibold text-foreground">Proposta: 100% {restantes > 1 ? `nos ${restantes} meses restantes` : "neste mês"}</p>
          <p className="text-xs font-medium text-red-600"><span className="whitespace-nowrap">Faltam p/ 100%{r.mesAberto ? ` (${r.mesAberto})` : ""}:</span> {falta100.toLocaleString("pt-BR")} {exibeUnit}</p>
          <p className="text-xs text-red-600">Média/semana: {fmtSemanal(falta100)}</p>
        </>
      );
    }
    const faltam = r ? (r.faltam ?? agg) : agg;
    const metaMes = r ? numMes + faltam * dn : null;
    const metaAgg = numerador + (agg > 0 ? agg * dn : 0);
    return (
      <>
        <p className={`text-lg font-bold leading-tight ${okClass}`}>
          {(r ? metaMes ?? "—" : metaAgg).toLocaleString("pt-BR")}{" "}
          <span className="text-xs font-normal">{unit}</span>
        </p>
        {r ? (
          <>
            <p className="text-xs font-semibold text-foreground"><span className="whitespace-nowrap">Neste mês{r.mesAberto ? ` (${r.mesAberto})` : ""}</span> precisa de ≥ {(r.alvo * 100).toFixed(1).replace(".", ",")}%</p>
            <p className="text-xs text-muted-foreground">Média/semana: {metaMes != null ? (metaMes / 4.33).toFixed(1) : "—"}</p>
          </>
        ) : null}
        {faltam > 0
            ? <>
                <p className="text-xs font-medium text-red-600"><span className="whitespace-nowrap">Faltam NESTE MÊS{r?.mesAberto ? ` (${r.mesAberto})` : ""}:</span> {faltam.toLocaleString("pt-BR")} {exibeUnit}</p>
                <p className="text-xs text-red-600">Média/semana: {fmtSemanal(faltam)}</p>
              </>
            : <p className={`text-xs font-medium ${okClass}`}>✓ Meta atingida!</p>}
      </>
    );
  };

  return (
    <div className="flex flex-col justify-center bg-violet-50 border border-violet-200 rounded-lg px-3 py-2 shadow-sm">
      <div className="flex items-center gap-1.5 mb-1.5">
        <Target className="h-3.5 w-3.5 text-violet-600 shrink-0" />
        <span className="text-xs font-semibold text-violet-700 uppercase tracking-wide">
          {periodoMeses === 1 ? "Meta do Mês" : periodoMeses === 4 ? "Meta do Quadrimestre" : `Meta do Período (${periodoMeses} meses)`}
        </span>
        <span className="text-xs text-muted-foreground ml-0.5">
          {!semMeses && mesAtual?.mes ? `— ${mesAtual.mes}` : `de ${denominador.toLocaleString("pt-BR")}`}
        </span>
      </div>

      <div className="flex gap-4 items-start">
        <div className="w-[200px] break-words">
          <p className="text-xs font-semibold text-emerald-700">Bom ({thresholds.labelBom})</p>
          {renderColuna(bom, aggBom, "text-emerald-700", thresholds.labelBom, false)}
        </div>
        <div className="w-[200px] break-words">
          <p className="text-xs font-semibold text-blue-700">Ótimo ({thresholds.labelOtimo})</p>
          {renderColuna(otimo, aggOtimo, "text-blue-700", thresholds.labelOtimo, true)}
        </div>
      </div>
      {!semMeses && (
        <p className="mt-1 text-[10px] leading-snug text-muted-foreground max-w-[400px]">
          {(bom?.dividePróximos || otimo?.dividePróximos)
            ? `Média dos ${periodoMeses} meses ≥ meta: como o mês atual não alcança sozinho (> 100%), o restante é dividido entre o mês atual e os próximos.`
            : "Média dos meses decorridos ≥ meta: o mês atual precisa cobrir sozinho a diferença; só se dividiria com os próximos se passasse de 100%."}
        </p>
      )}
    </div>
  );
};

// ── Card Meta do Quadrimestre — indicadores "menor é melhor" (B3) ─────────────
// Mesmo método da média mensal: média dos N meses < limite. Só dá para reduzir o
// % somando procedimentos (sem novas exodontias) ao denominador do mês atual.
const MetaQuadrimestreMenorMelhorCard = ({
  thresholds,
  meses,
}: {
  thresholds: NonNullable<(typeof META_THRESHOLDS)[string]>;
  meses?: { mes?: string; numerador: number; denominador: number }[];
}) => {
  const periodoMeses = useContext(PeriodoMesesContext);
  const mesesLista = (meses ?? []).map(m => ({ mes: m.mes, num: m.numerador ?? 0, den: m.denominador ?? 0 }));
  const bom   = calcFaltamMesAtualB3(mesesLista, periodoMeses, thresholds.thresholdBom);
  const otimo = calcFaltamMesAtualB3(mesesLista, periodoMeses, thresholds.thresholdOtimo);
  const mesAtual = bom ? mesesLista[bom.idxAberto] : undefined;
  const hoje = new Date();
  const ehMesCorrente = !!mesAtual && chaveMes(mesAtual.mes) === hoje.getFullYear() * 12 + hoje.getMonth();
  const diasNoMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate();
  const semanasRestantes = ehMesCorrente ? Math.max(1, diasNoMes - hoje.getDate() + 1) / 7 : 0;
  const pctFmt = (v: number) => (v * 100).toFixed(1).replace(".", ",");

  const coluna = (r: ReturnType<typeof calcFaltamMesAtualB3>, okClass: string) => {
    if (!r || !mesAtual) return <p className="text-xs text-muted-foreground">Sem dados mensais</p>;
    const dentro = r.faltam === 0 && r.faltamExo === 0;
    return (
      <>
        <p className="text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">Neste mês{r.mesAberto ? ` (${r.mesAberto})` : ""}:</span> {r.alvoMin > 0 ? `entre ${pctFmt(r.alvoMin)}% e ` : "até "}
          {r.faltam === null ? "—" : `${pctFmt(r.alvo)}%`}
        </p>
        {r.faltam === null ? (
          <p className="text-xs font-medium text-red-600">Inalcançável neste mês</p>
        ) : r.faltam > 0 ? (
          <>
            <p className="text-xs font-medium text-red-600">Acima do máximo: sem novas exodontias</p>
            <p className="text-xs font-medium text-red-600"><span className="whitespace-nowrap">Faltam NESTE MÊS{r.mesAberto ? ` (${r.mesAberto})` : ""}:</span> {r.faltam.toLocaleString("pt-BR")} proced. no denominador</p>
            <p className="text-xs text-red-600">Média/semana: {semanasRestantes > 0 ? (r.faltam / semanasRestantes).toFixed(1) : "—"}</p>
          </>
        ) : r.faltamExo > 0 ? (
          <p className="text-xs font-medium text-amber-700">Abaixo do mínimo neste mês: faltam {r.faltamExo.toLocaleString("pt-BR")} exodontia(s)</p>
        ) : dentro ? (
          <p className={`text-xs font-medium ${okClass}`}>✓ Meta atingida!</p>
        ) : null}
      </>
    );
  };

  return (
    <div className="flex flex-col justify-center bg-violet-50 border border-violet-200 rounded-lg px-4 py-2 shadow-sm">
      <div className="flex items-center gap-1.5 mb-2">
        <Target className="h-3.5 w-3.5 text-violet-600 shrink-0" />
        <span className="text-xs font-semibold text-violet-700 uppercase tracking-wide">
          {periodoMeses === 1 ? "Meta do Mês" : periodoMeses === 4 ? "Meta do Quadrimestre" : `Meta do Período (${periodoMeses} meses)`}
        </span>
        {mesAtual?.mes && <span className="text-xs text-muted-foreground ml-0.5">— {mesAtual.mes}</span>}
      </div>
      <div className="flex gap-6">
        <div className="w-[200px] break-words">
          <p className="text-xs font-semibold text-emerald-700">Bom ({thresholds.labelBom})</p>
          {coluna(bom, "text-emerald-700")}
        </div>
        <div className="w-[200px] break-words">
          <p className="text-xs font-semibold text-blue-700">Ótimo ({thresholds.labelOtimo})</p>
          {coluna(otimo, "text-blue-700")}
        </div>
      </div>
      <p className="mt-1.5 text-[10px] leading-snug text-muted-foreground max-w-[320px]">
        Faixa do B3: média dos {periodoMeses} meses ≥ 3% (abaixo é Regular) e abaixo do limite. Acima do máximo não se
        fazem mais exodontias: é preciso aumentar o denominador com outros procedimentos.
      </p>
    </div>
  );
};

// ── ProjecaoBloco ─────────────────────────────────────────────────────────────
const ProjecaoBloco = ({
  titulo,
  descricao,
  novoNum,
  novoDenom,
  novaPct,
  pctAtual,
  anyInput,
  conceitoInfo,
  rotuloMes,
}: {
  titulo: string;
  descricao: string;
  novoNum: number;
  novoDenom: number;
  novaPct: number;
  pctAtual: number;
  anyInput: boolean;
  conceitoInfo: ReturnType<typeof derivaConceito>;
  /** Mês a que se referem os números (ex.: "Nov/2026"); omitido = período inteiro. */
  rotuloMes?: string;
}) => {
  const ganho = novaPct - pctAtual;
  return (
    <div className="flex flex-col gap-1 flex-1 min-w-[120px] max-w-[200px]">
      <p className="text-[10px] font-bold text-orange-700 uppercase tracking-wide leading-tight">{titulo}</p>
      <p className="text-[9px] text-muted-foreground leading-snug whitespace-pre-line">{descricao}</p>
      {rotuloMes && <p className="text-[9px] font-semibold text-orange-700/80 uppercase mt-0.5">{rotuloMes}</p>}
      <p className="text-sm font-bold leading-tight">
        {Number.isInteger(novoNum) ? novoNum.toLocaleString("pt-BR") : novoNum.toFixed(1)}
        <span className="text-xs font-normal text-muted-foreground"> / {novoDenom.toLocaleString("pt-BR")}</span>
      </p>
      <p className="text-xs text-muted-foreground">
        {rotuloMes && <span className="block text-[9px] uppercase">média do período</span>}
        {novaPct.toFixed(1)}%
        {anyInput && (
          <span className={`ml-1 font-medium ${ganho >= 0 ? "text-emerald-600" : "text-red-600"}`}>
            ({ganho >= 0 ? "+" : ""}{ganho.toFixed(1)} pp)
          </span>
        )}
      </p>
      <div className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-bold w-fit ${conceitoInfo.bgBorder} ${conceitoInfo.textColor}`}>
        {conceitoInfo.label}
        <span className="font-normal opacity-60">({conceitoInfo.nota})</span>
      </div>
    </div>
  );
};

// ── InputStepper ──────────────────────────────────────────────────────────────
const InputStepper = ({
  label,
  sublabel,
  rawValue,
  onRawChange,
  onDecrement,
  onIncrement,
}: {
  label: string;
  sublabel: string;
  rawValue: string;
  onRawChange: (v: string) => void;
  onDecrement: () => void;
  onIncrement: () => void;
}) => (
  <div className="flex flex-col items-center gap-0.5">
    <span className="text-xs text-muted-foreground whitespace-nowrap">{label}</span>
    <div className="flex items-center gap-1">
      <button
        onMouseDown={(e) => { e.preventDefault(); onDecrement(); }}
        className="w-6 h-6 flex items-center justify-center rounded border border-orange-300 bg-white text-orange-700 font-bold text-sm hover:bg-orange-100 transition-colors select-none"
      >−</button>
      <input
        type="text"
        aria-label={`Adicionar ${sublabel}`}
        inputMode="numeric"
        value={rawValue}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, "");
          onRawChange(v === "" ? "0" : v);
        }}
        onFocus={(e) => e.target.select()}
        className="w-16 h-6 text-center text-sm font-bold border border-orange-300 rounded bg-white text-orange-800 focus:outline-none focus:ring-1 focus:ring-orange-400"
      />
      <button
        onMouseDown={(e) => { e.preventDefault(); onIncrement(); }}
        className="w-6 h-6 flex items-center justify-center rounded border border-orange-300 bg-white text-orange-700 font-bold text-sm hover:bg-orange-100 transition-colors select-none"
      >+</button>
    </div>
    <span className="text-[10px] text-muted-foreground">{sublabel}</span>
  </div>
);

// ── Card de Simulação ─────────────────────────────────────────────────────────
const SimulacaoCard = ({
  b1Numerador,
  b1Denominador,
  b2Numerador,
  b2Denominador,
  b3Numerador,
  b3Denominador,
  b5Numerador,
  b5Denominador,
  todosIndicadores,
}: {
  b1Numerador: number;
  b1Denominador: number;
  b2Numerador: number;
  b2Denominador: number;
  b3Numerador: number;
  b3Denominador: number;
  b5Numerador: number;
  b5Denominador: number;
  todosIndicadores?: IndicadorResult[];
}) => {
  const [rawConsultas,  setRawConsultas]  = useState("0");
  const [rawConclusoes, setRawConclusoes] = useState("0");

  const extraConsultas  = Math.max(0, parseInt(rawConsultas,  10) || 0);
  const extraConclusoes = Math.max(0, parseInt(rawConclusoes, 10) || 0);
  const [rawEscovacao, setRawEscovacao] = useState("0");
  const [rawPreventivos, setRawPreventivos] = useState("0");
  const [rawArt, setRawArt] = useState("0");
  const [rawExodontias, setRawExodontias] = useState("0");
  const extraExodontias = Math.max(0, parseInt(rawExodontias, 10) || 0);
  const exodontiaDeltas = exodontiaSimulationDeltas(extraExodontias);
  const extraEscovacao  = Math.max(0, parseInt(rawEscovacao,  10) || 0);
  const extraPreventivos = Math.max(0, parseInt(rawPreventivos, 10) || 0);
  const extraArt        = Math.max(0, parseInt(rawArt, 10) || 0);
  const anyInput = extraConsultas > 0 || extraConclusoes > 0 || extraEscovacao > 0 || extraPreventivos > 0 || extraArt > 0 || extraExodontias > 0;

  const b1Thresh = META_THRESHOLDS["1ª Consulta Odontológica"]!;
  const b2Thresh = META_THRESHOLDS["Tratamento Concluído"]!;
  const b5Thresh = META_THRESHOLDS["Proced. Odont. Preventivos"]!;

  const b1Ind = todosIndicadores?.find(i => i.indicador === "1ª Consulta Odontológica");
  const b2Ind = todosIndicadores?.find(i => i.indicador === "Tratamento Concluído");
  const b3Ind = todosIndicadores?.find(i => i.indicador === "Taxa de Exodontias");
  const b5Ind = todosIndicadores?.find(i => i.indicador === "Proced. Odont. Preventivos");

  // O percentual atual é a MÉDIA dos percentuais mensais (vinda do indicador).
  // A simulação aplica sobre ela o mesmo delta obtido no cálculo agregado.
  const pctBase = (ind: IndicadorResult | undefined, num: number, den: number) =>
    ind ? ind.porcentagem : (den > 0 ? (num / den) * 100 : 0);

  // Método do mês atual: o que for simulado entra no mês em andamento e a média
  // mensal é refeita (meses fechados ficam como estão).
  const mesesDe = (ind?: IndicadorResult) =>
    (ind?.mesesDetalhe ?? []).map(m => ({ mes: m.mes, num: m.numerador, den: m.denominador }));
  // Os meses que ainda não aconteceram entram com o mesmo desempenho do mês atual.
  const nMesesPeriodo = useContext(PeriodoMesesContext);
  const projeta = (ind: IndicadorResult | undefined, dNum: number, dDen: number, cap?: number): number | null =>
    projetaMediaMensal(mesesDe(ind), dNum, dDen, cap, new Date(), nMesesPeriodo);

  const mesAtualDe = (ind?: IndicadorResult) => {
    const ms = mesesDe(ind);
    return ms.length > 0 ? ms[indiceMesAberto(ms)] : null;
  };
  const b1Mes = mesAtualDe(b1Ind), b2Mes = mesAtualDe(b2Ind), b3Mes = mesAtualDe(b3Ind), b5Mes = mesAtualDe(b5Ind);
  const b4Ind = todosIndicadores?.find(i => i.indicador === "Escovação Supervisionada");
  const b6Ind = todosIndicadores?.find(i => i.indicador === "Trat. Restaurador Atraumático");
  const b4Mes = mesAtualDe(b4Ind), b6Mes = mesAtualDe(b6Ind);

  const b1NovoNum   = b1Numerador + extraConsultas;
  const b1NovaDenom = b1Denominador;
  const b1PctAtual  = pctBase(b1Ind, b1Numerador, b1Denominador);
  const b1Delta     = b1NovaDenom > 0 ? ((b1NovoNum - b1Numerador) / b1NovaDenom) * 100 : 0;
  const b1Ref       = projeta(b1Ind, 0, 0) ?? b1PctAtual;
  const b1NovaPct   = !anyInput ? b1PctAtual : (projeta(b1Ind, extraConsultas, 0) ?? (b1PctAtual + b1Delta));
  const b1Conceito  = derivaConceito(b1NovaPct, b1Thresh);

  const b2NovoNum   = b2Numerador + extraConsultas * 0.5 + extraConclusoes;
  const b2NovaDenom = b2Denominador + extraConsultas;
  const b2PctAtual  = limitarPercentualB2(pctBase(b2Ind, b2Numerador, b2Denominador));
  const b2AggAtual  = b2Denominador > 0 ? (b2Numerador / b2Denominador) * 100 : 0;
  const b2AggNova   = b2NovaDenom > 0 ? (b2NovoNum / b2NovaDenom) * 100 : 0;
  const b2Ref       = limitarPercentualB2(projeta(b2Ind, 0, 0, 1) ?? b2PctAtual);
  const b2NovaPct   = !anyInput ? b2PctAtual : limitarPercentualB2(
    projeta(b2Ind, extraConsultas * 0.5 + extraConclusoes, extraConsultas, 1) ?? (b2PctAtual + (b2AggNova - b2AggAtual)));
  const b2Conceito  = derivaConceito(b2NovaPct, b2Thresh);

  // B3: consulta ou trat. concluído → +2 den (entram no total de proced.
  // individuais, denominador de B3), sem mexer no numerador (exodontias)
  const extraB3Den  = (extraConsultas + extraConclusoes) * 2 + extraPreventivos + exodontiaDeltas.b3Denominador;
  const b3NovoNum   = b3Numerador + exodontiaDeltas.b3Numerador;
  const b3NovaDenom = b3Denominador + extraB3Den;
  const b3PctAtual  = pctBase(b3Ind, b3Numerador, b3Denominador);
  const b3AggAtual  = b3Denominador > 0 ? (b3Numerador / b3Denominador) * 100 : 0;
  const b3AggNova   = b3NovaDenom > 0 ? (b3NovoNum / b3NovaDenom) * 100 : 0;
  const b3Ref       = projeta(b3Ind, 0, 0) ?? b3PctAtual;
  const b3NovaPct   = !anyInput ? b3PctAtual : (projeta(b3Ind, exodontiaDeltas.b3Numerador, extraB3Den) ?? (b3PctAtual + (b3AggNova - b3AggAtual)));
  const b3Conceito  = derivaConceitoB3(b3NovaPct);

  const b5Extra = (extraConsultas + extraConclusoes) * 2 + extraPreventivos;
  const b5NovoNum   = b5Numerador + b5Extra;
  const b5ExtraDen = b5Extra + exodontiaDeltas.b5Denominador;
  const b5NovaDenom = b5Denominador + b5ExtraDen;
  const b5PctAtual  = pctBase(b5Ind, b5Numerador, b5Denominador);
  const b5AggAtual  = b5Denominador > 0 ? (b5Numerador / b5Denominador) * 100 : 0;
  const b5AggNova   = b5NovaDenom > 0 ? (b5NovoNum / b5NovaDenom) * 100 : 0;
  const b5Ref       = projeta(b5Ind, 0, 0) ?? b5PctAtual;
  const b5NovaPct   = !anyInput ? b5PctAtual : (projeta(b5Ind, b5Extra, b5ExtraDen) ?? (b5PctAtual + (b5AggNova - b5AggAtual)));
  const b5Conceito  = derivaConceito(b5NovaPct, b5Thresh);

  // B4: escovação supervisionada → +1 num (den fixo). B6: ART → +1 num / +1 den.
  const b4Thresh = META_THRESHOLDS["Escovação Supervisionada"]!;
  const b6Thresh = META_THRESHOLDS["Trat. Restaurador Atraumático"]!;
  const b4PctAtual = pctBase(b4Ind, b4Ind?.numerador ?? 0, b4Ind?.denominador ?? 0);
  const b6PctAtual = pctBase(b6Ind, b6Ind?.numerador ?? 0, b6Ind?.denominador ?? 0);
  const b4Ref       = projeta(b4Ind, 0, 0) ?? b4PctAtual;
  const b6Ref       = projeta(b6Ind, 0, 0) ?? b6PctAtual;
  const b4NovaPct   = !anyInput ? b4PctAtual : (projeta(b4Ind, extraEscovacao, 0) ?? b4PctAtual);
  const b6NovaPct   = !anyInput ? b6PctAtual : (projeta(b6Ind, extraArt, extraArt) ?? b6PctAtual);
  const b4Conceito  = derivaConceito(b4NovaPct, b4Thresh);
  const b6Conceito  = derivaConceito(b6NovaPct, b6Thresh);

  const mesesRef = mesesDe(b5Ind ?? b1Ind ?? b2Ind);
  const mesAtualSim = mesesRef.length > 0 ? mesesRef[indiceMesAberto(mesesRef)]?.mes : undefined;

  const notaFinalAtual = todosIndicadores?.reduce((s, i) => s + i.notaFinal, 0) ?? 0;

  const notaNum = (c: ReturnType<typeof derivaConceito>): number =>
    parseFloat(c.nota.replace(",", "."));

  const b1ConceitoAtual = derivaConceito(anyInput ? b1Ref : b1PctAtual, b1Thresh);
  const b2ConceitoAtual = derivaConceito(anyInput ? b2Ref : b2PctAtual, b2Thresh);
  const b3ConceitoAtual = derivaConceitoB3(anyInput ? b3Ref : b3PctAtual);
  const b5ConceitoAtual = derivaConceito(anyInput ? b5Ref : b5PctAtual, b5Thresh);
  const b4ConceitoAtual = derivaConceito(anyInput ? b4Ref : b4PctAtual, b4Thresh);
  const b6ConceitoAtual = derivaConceito(anyInput ? b6Ref : b6PctAtual, b6Thresh);


  const ajusteSeConceitoMudou = (
    ind: IndicadorResult | undefined,
    atual: ReturnType<typeof derivaConceito>,
    novo: ReturnType<typeof derivaConceito>,
  ): number => {
    if (!ind) return 0;
    if (atual.label === novo.label) return 0;
    return (notaNum(novo) - notaNum(atual)) * ind.peso;
  };

  const notaFinalProjetada = !todosIndicadores
    ? 0
    : !anyInput
      ? notaFinalAtual
      : notaFinalAtual
          + ajusteSeConceitoMudou(b1Ind, b1ConceitoAtual, b1Conceito)
          + ajusteSeConceitoMudou(b2Ind, b2ConceitoAtual, b2Conceito)
          + ajusteSeConceitoMudou(b3Ind, b3ConceitoAtual, b3Conceito)
          + ajusteSeConceitoMudou(b4Ind, b4ConceitoAtual, b4Conceito)
          + ajusteSeConceitoMudou(b5Ind, b5ConceitoAtual, b5Conceito)
          + ajusteSeConceitoMudou(b6Ind, b6ConceitoAtual, b6Conceito);

  const notaDelta = notaFinalProjetada - notaFinalAtual;
  const hasNota   = notaFinalAtual > 0;

  return (
    <div className="flex flex-col w-full min-w-[320px] bg-orange-50 border border-orange-200 rounded-lg px-3 py-2.5 shadow-sm">
      <div className="flex items-center gap-1.5 mb-2">
        <FlaskConical className="h-3.5 w-3.5 text-orange-600 shrink-0" />
        <span className="text-xs font-semibold text-orange-700 uppercase tracking-wide">Simulação</span>
      </div>

      <div className="flex items-center justify-between gap-4 mb-2 flex-wrap">
        <div className="flex items-start gap-5 flex-wrap">
          <InputStepper
            label="+ adicionar"
            sublabel="1ªs consultas"
            rawValue={rawConsultas}
            onRawChange={setRawConsultas}
            onDecrement={() => setRawConsultas(String(Math.max(0, extraConsultas - 1)))}
            onIncrement={() => setRawConsultas(String(extraConsultas + 1))}
          />
          <InputStepper
            label="+ adicionar"
            sublabel="trat. concluídos"
            rawValue={rawConclusoes}
            onRawChange={setRawConclusoes}
            onDecrement={() => setRawConclusoes(String(Math.max(0, extraConclusoes - 1)))}
            onIncrement={() => setRawConclusoes(String(extraConclusoes + 1))}
          />
          <InputStepper
            label="+ adicionar"
            sublabel="exodontias"
            rawValue={rawExodontias}
            onRawChange={setRawExodontias}
            onDecrement={() => setRawExodontias(String(Math.max(0, extraExodontias - 1)))}
            onIncrement={() => setRawExodontias(String(extraExodontias + 1))}
          />
          <InputStepper
            label="+ adicionar"
            sublabel="escovações"
            rawValue={rawEscovacao}
            onRawChange={setRawEscovacao}
            onDecrement={() => setRawEscovacao(String(Math.max(0, extraEscovacao - 1)))}
            onIncrement={() => setRawEscovacao(String(extraEscovacao + 1))}
          />
          <InputStepper
            label="+ adicionar"
            sublabel="proced. preventivos"
            rawValue={rawPreventivos}
            onRawChange={setRawPreventivos}
            onDecrement={() => setRawPreventivos(String(Math.max(0, extraPreventivos - 1)))}
            onIncrement={() => setRawPreventivos(String(extraPreventivos + 1))}
          />
          <InputStepper
            label="+ adicionar"
            sublabel="ART"
            rawValue={rawArt}
            onRawChange={setRawArt}
            onDecrement={() => setRawArt(String(Math.max(0, extraArt - 1)))}
            onIncrement={() => setRawArt(String(extraArt + 1))}
          />
        </div>

        {hasNota && (
          <div className="flex flex-col items-end gap-1 shrink-0">
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-muted-foreground uppercase tracking-wide">Nota atual</span>
              <span className={`text-lg font-bold ${getNotaFinalColor(notaFinalAtual)}`}>
                {notaFinalAtual.toFixed(2).replace(".", ",")}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-muted-foreground uppercase tracking-wide">Com simulação</span>
              <span className={`text-lg font-bold ${getNotaFinalColor(notaFinalProjetada)}`}>
                {notaFinalProjetada.toFixed(2).replace(".", ",")}
              </span>
              {anyInput && notaDelta !== 0 && (
                <span className={`text-xs font-medium ${notaDelta > 0 ? "text-emerald-600" : "text-red-600"}`}>
                  ({notaDelta > 0 ? "+" : ""}{notaDelta.toFixed(2).replace(".", ",")})
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="w-full h-px bg-orange-200 mb-2" />

      <p className="text-[10px] text-muted-foreground mb-2">
        Os valores simulados entram no mês atual{mesAtualSim ? ` (${mesAtualSim})` : ""}; os meses já fechados não mudam e os próximos meses são projetados com o mesmo desempenho do mês atual.
      </p>

      <div className="flex flex-wrap gap-x-3 gap-y-3 content-start">
        <ProjecaoBloco
          titulo="Projeção B1"
          descricao="consulta → +1 num (den fixo)"
          novoNum={b1Mes ? b1Mes.num + extraConsultas : b1NovoNum}
          novoDenom={b1Mes ? b1Mes.den : b1NovaDenom}
          rotuloMes={b1Mes?.mes}
          novaPct={b1NovaPct}
          pctAtual={anyInput ? b1Ref : b1PctAtual}
          anyInput={anyInput}
          conceitoInfo={b1Conceito}
        />
        <div className="w-px self-stretch bg-orange-200" />
        <ProjecaoBloco
          titulo="Projeção B2"
          descricao={"consulta → +0,5 num / +1 den\ntrat. → +1 num"}
          novoNum={b2Mes ? b2Mes.num + extraConsultas * 0.5 + extraConclusoes : b2NovoNum}
          novoDenom={b2Mes ? b2Mes.den + extraConsultas : b2NovaDenom}
          rotuloMes={b2Mes?.mes}
          novaPct={b2NovaPct}
          pctAtual={anyInput ? b2Ref : b2PctAtual}
          anyInput={anyInput}
          conceitoInfo={b2Conceito}
        />
        <div className="w-px self-stretch bg-orange-200" />
        <ProjecaoBloco
          titulo="Projeção B3"
          descricao={"consulta ou trat. → +2 den\nproced. prev. → +1 den\nexodontia → +1 num / +1 den"}
          novoNum={b3Mes ? b3Mes.num + exodontiaDeltas.b3Numerador : b3NovoNum}
          novoDenom={b3Mes ? b3Mes.den + extraB3Den : b3NovaDenom}
          rotuloMes={b3Mes?.mes}
          novaPct={b3NovaPct}
          pctAtual={anyInput ? b3Ref : b3PctAtual}
          anyInput={anyInput}
          conceitoInfo={b3Conceito}
        />
        {b4Ind && (
          <>
            <div className="w-px self-stretch bg-orange-200" />
            <ProjecaoBloco
              titulo="Projeção B4"
              descricao="escovação → +1 num (den fixo)"
              novoNum={b4Mes ? b4Mes.num + extraEscovacao : b4Ind.numerador + extraEscovacao}
              novoDenom={b4Mes ? b4Mes.den : b4Ind.denominador}
              rotuloMes={b4Mes?.mes}
              novaPct={b4NovaPct}
              pctAtual={anyInput ? b4Ref : b4PctAtual}
              anyInput={anyInput}
              conceitoInfo={b4Conceito}
            />
          </>
        )}
        <div className="w-px self-stretch bg-orange-200" />
        <ProjecaoBloco
          titulo="Projeção B5"
          descricao={"consulta ou trat. → +2 num / +2 den\nproced. prev. → +1 num / +1 den\nexodontia → +1 den"}
          novoNum={b5Mes ? b5Mes.num + b5Extra : b5NovoNum}
          novoDenom={b5Mes ? b5Mes.den + b5ExtraDen : b5NovaDenom}
          rotuloMes={b5Mes?.mes}
          novaPct={b5NovaPct}
          pctAtual={anyInput ? b5Ref : b5PctAtual}
          anyInput={anyInput}
          conceitoInfo={b5Conceito}
        />
        {b6Ind && (
          <>
            <div className="w-px self-stretch bg-orange-200" />
            <ProjecaoBloco
              titulo="Projeção B6"
              descricao="ART → +1 num / +1 den"
              novoNum={(b6Mes ? b6Mes.num : b6Ind.numerador) + extraArt}
              novoDenom={(b6Mes ? b6Mes.den : b6Ind.denominador) + extraArt}
              rotuloMes={b6Mes?.mes}
              novaPct={b6NovaPct}
              pctAtual={anyInput ? b6Ref : b6PctAtual}
              anyInput={anyInput}
              conceitoInfo={b6Conceito}
            />
          </>
        )}
      </div>
    </div>
  );
};

// ── Configuração dos cards de status relacionados ────────────────────────────
const STATUS_RELACIONADOS: Partial<Record<string, string[]>> = {
  "1ª Consulta Odontológica": ["Tratamento Concluído", "Proced. Odont. Preventivos"],
  "Tratamento Concluído":     ["1ª Consulta Odontológica", "Proced. Odont. Preventivos"],
  "Proced. Odont. Preventivos": ["1ª Consulta Odontológica", "Tratamento Concluído"],
};

// ── Correlação cruzada B3 / B5 / B6 ──────────────────────────────────────────
// Conforme as Notas Metodológicas (SIGTAP):
//  · ART (03.07.01.007-4) é numerador de B6 e, simultaneamente, compõe os
//    denominadores de B3 (proced. preventivos+curativos+exodontias) e B5
//    (total de proced. individuais).
//  · Restaurações convencionais (003-1, 008-2, 010-4, 011-2, 012-0) compõem
//    os denominadores de B3, B5 e B6 ao mesmo tempo, sem entrar em nenhum
//    numerador além do seu próprio indicador.
//  · Exodontia (013-8 / 014-6) é numerador de B3 e também compõe o
//    denominador de B5.
// Por isso B3 (menor-melhor) e B5/B6 (maior-melhor) tendem a se mover em
// direções opostas a partir do mesmo lançamento clínico — e essa correlação
// não é visível olhando cada indicador isoladamente.
const POLARIDADE: Partial<Record<string, "maior_melhor" | "menor_melhor">> = {
  "Taxa de Exodontias":             "menor_melhor",
  "Proced. Odont. Preventivos":     "maior_melhor",
  "Trat. Restaurador Atraumático":  "maior_melhor",
};

const CRUZADO_RELACIONADOS: Partial<Record<string, string[]>> = {
  "Taxa de Exodontias":            ["Proced. Odont. Preventivos", "Trat. Restaurador Atraumático"],
  "Proced. Odont. Preventivos":    ["Taxa de Exodontias", "Trat. Restaurador Atraumático"],
  "Trat. Restaurador Atraumático": ["Taxa de Exodontias", "Proced. Odont. Preventivos"],
};

// Conceito ordenado para permitir comparação de "subiu/caiu" entre indicadores
// com polaridades diferentes (B3 é menor-melhor; B5/B6 são maior-melhor).
const CONCEITO_RANK: Record<Conceito, number> = {
  regular: 0, suficiente: 1, bom: 2, otimo: 3, none: -1,
};

function direcaoConceito(c: Conceito): "favoravel" | "desfavoravel" | "neutro" {
  if (c === "none") return "neutro";
  if (CONCEITO_RANK[c] >= CONCEITO_RANK.bom) return "favoravel";
  if (CONCEITO_RANK[c] <= CONCEITO_RANK.regular) return "desfavoravel";
  return "neutro";
}

const STATUS_CONFIG: Record<string, { label: string; unit: string; deltaNum: number; deltaDenom: number }> = {
  "1ª Consulta Odontológica": { label: "B1",  unit: "atend.",    deltaNum: 1, deltaDenom: 0 },
  "Tratamento Concluído":     { label: "B2",  unit: "trat.",     deltaNum: 1, deltaDenom: 0 },
  "Proced. Odont. Preventivos": { label: "B5", unit: "1ª Cons/Trat. Conc.", deltaNum: 2, deltaDenom: 2 },
};

// ── Causa da divergência e ação recomendada, por indicador ──────────────────
// Texto fixo derivado das Notas Metodológicas B3/B5/B6 — explica POR QUE a
// divergência acontece (qual código SIGTAP é compartilhado) e O QUE fazer
// na rotina clínica para melhorar especificamente aquele indicador.
const CAUSA_E_ACAO: Partial<Record<string, { causa: string; acao: string }>> = {
  "Taxa de Exodontias": {
    causa: "Toda exodontia (04.14.02.013-8 / 014-6) soma no numerador de B3 e, ao mesmo tempo, entra no denominador de B5 — diluindo a % de preventivos sem mexer no numerador de B5.",
    acao: "Priorizar diagnóstico precoce e procedimentos preventivos/curativos antes da indicação de exodontia, quando clinicamente viável.",
  },
  "Proced. Odont. Preventivos": {
    causa: "Exodontias e restaurações convencionais entram no denominador de B5 sem entrar no numerador — cada uma dessas dilui a % de preventivos, mesmo que o número absoluto de preventivos não caia.",
    acao: "Aumentar o registro de procedimentos preventivos (flúor, selante, profilaxia, orientação de higiene) no mesmo volume de atendimentos, e considerar ART em vez de restauração convencional quando indicado.",
  },
  "Trat. Restaurador Atraumático": {
    causa: "Restaurações convencionais (resina/ionômero) competem pelo mesmo denominador do ART (total de procedimentos restauradores) sem entrar no numerador de B6.",
    acao: "Substituir restaurações convencionais por ART (03.07.01.007-4) quando clinicamente indicado — cada substituição soma no numerador de B6 sem aumentar o denominador.",
  },
};

// ── Efeito estimado de cada procedimento candidato sobre os 3 indicadores ───
// "unidade" é 1 lançamento do procedimento. Cada efeito descreve o delta no
// numerador e no denominador do indicador afetado (em unidades de
// procedimento), com base nas regras de cálculo das Notas Metodológicas.
// Isto é uma ESTIMATIVA PROPORCIONAL sobre os totais agregados já calculados
// (numerador/denominador atuais de cada indicador) — não uma contagem real
// de procedimentos individuais, que esta tela não possui por código SIGTAP.
type EfeitoIndicador = { indicador: string; deltaNum: number; deltaDenom: number };
const PROCEDIMENTO_CANDIDATOS: Record<
  string,
  { label: string; efeitos: EfeitoIndicador[] }
> = {
  art: {
    label: "ART (em vez de restauração convencional)",
    efeitos: [
      // B6: ART soma 1 no numerador (é o próprio ART) e 1 no denominador
      // (toda restauração, incluindo ART, compõe o denominador de B6).
      { indicador: "Trat. Restaurador Atraumático", deltaNum: 1, deltaDenom: 1 },
      // B3: ART não é exodontia (deltaNum 0), mas compõe o denominador de B3.
      { indicador: "Taxa de Exodontias",             deltaNum: 0, deltaDenom: 1 },
      // B5: ART não é "preventivo" (deltaNum 0), mas compõe o denominador de B5.
      { indicador: "Proced. Odont. Preventivos",     deltaNum: 0, deltaDenom: 1 },
    ],
  },
  preventivo: {
    label: "Procedimento preventivo (flúor, selante, profilaxia...)",
    efeitos: [
      // B5: soma 1 no numerador (é preventivo) e 1 no denominador.
      { indicador: "Proced. Odont. Preventivos",     deltaNum: 1, deltaDenom: 1 },
      // B3: a maior parte dos preventivos também compõe o denominador de B3.
      { indicador: "Taxa de Exodontias",             deltaNum: 0, deltaDenom: 1 },
    ],
  },
  restauracaoConvencional: {
    label: "Restauração convencional",
    efeitos: [
      // B6: compõe o denominador (é restauração) mas não o numerador (não é ART).
      { indicador: "Trat. Restaurador Atraumático", deltaNum: 0, deltaDenom: 1 },
      // B3 e B5: idem — só dilui o denominador.
      { indicador: "Taxa de Exodontias",             deltaNum: 0, deltaDenom: 1 },
      { indicador: "Proced. Odont. Preventivos",     deltaNum: 0, deltaDenom: 1 },
    ],
  },
};

// Sugere, por indicador em foco, qual procedimento-candidato é a "ação direta"
// que melhora aquele indicador especificamente — usado para pré-selecionar a
// opção recomendada no simulador. Para B3 (menor-melhor), aumentar preventivos
// dilui o denominador sem tocar o numerador de exodontias, o que já melhora
// a taxa — por isso a ação direta de B3 também é "preventivo".
const ACAO_DIRETA_POR_INDICADOR: Partial<Record<string, keyof typeof PROCEDIMENTO_CANDIDATOS>> = {
  "Trat. Restaurador Atraumático": "art",
  "Proced. Odont. Preventivos":    "preventivo",
  "Taxa de Exodontias":            "preventivo",
};

// ── Diagrama: correlação SIGTAP entre B3 / B5 / B6 ───────────────────────────
// Recriação compacta (em JSX/Tailwind, não imagem) do diagrama estrutural que
// mostra quais códigos SIGTAP são compartilhados entre os três indicadores —
// e se cada um entra no numerador, no denominador, ou em ambos.
const SigtapCorrelacaoDiagrama = () => (
  <div className="flex flex-col gap-2 text-[10px] min-w-0 w-full">
    <div className="grid grid-cols-3 gap-2">
      <div className="min-w-0 rounded border border-red-200 bg-red-50 px-2 py-1 text-center break-words">
        <p className="font-bold text-red-700">B3 — Taxa de Exodontia</p>
        <p className="text-red-600">menor-melhor</p>
      </div>
      <div className="min-w-0 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-center break-words">
        <p className="font-bold text-emerald-700">B5 — Preventivos</p>
        <p className="text-emerald-600">maior-melhor</p>
      </div>
      <div className="min-w-0 rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-center break-words">
        <p className="font-bold text-indigo-700">B6 — ART</p>
        <p className="text-indigo-600">maior-melhor</p>
      </div>
    </div>

    <div className="grid grid-cols-3 gap-2">
      <div className="min-w-0 rounded border border-red-200 bg-red-50/60 px-2 py-1 text-center text-red-700 break-words">
        Exodontia · 013-8 / 014-6
      </div>
      <div className="min-w-0 rounded border border-emerald-200 bg-emerald-50/60 px-2 py-1 text-center text-emerald-700 break-words">
        Preventivos · 005-8 … 012-0, 004-0
      </div>
      <div className="min-w-0 rounded border border-indigo-200 bg-indigo-50/60 px-2 py-1 text-center text-indigo-700 break-words">
        ART · 007-4
      </div>
    </div>
    <p className="text-center text-muted-foreground">↑ numerador de cada indicador (entrar aqui aumenta o %)</p>

    <div className="flex flex-col gap-1 rounded border border-dashed border-border px-2 py-1.5 min-w-0">
      <p className="text-muted-foreground break-words">denominador — códigos que entram no cálculo de cada indicador (entrar aqui dilui e diminui o %):</p>
      <div className="rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-indigo-700 break-words">
        <span className="font-bold">ART · 007-4</span> → denominador de B3, B5 e B6 (compartilhado pelos 3)
      </div>
      <div className="rounded border border-muted bg-muted/40 px-2 py-1 text-foreground break-words">
        <span className="font-bold">Restaurações convencionais</span> · 003-1, 008-2, 010-4, 011-2, 012-0 → denominador de B3, B5 e B6 (sem somar em numerador algum)
      </div>
      <div className="rounded border border-orange-200 bg-orange-50 px-2 py-1 text-orange-700 break-words">
        <span className="font-bold">Exodontia</span> · 013-8 / 014-6 → numerador de B3 e também denominador de B5
      </div>
      <div className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-rose-700 line-through decoration-rose-400 break-words">
        Amálgama · 009-0 e 013-9 — excluído do denominador de B3 e B6 (NM maio/2026)
      </div>
    </div>

    <p className="text-muted-foreground leading-snug break-words">
      Leitura: melhorar B6 (mais ART) e B5 (mais preventivos) tende a melhorar B3 também — mas qualquer
      restauração convencional dilui B5 sem ajudar B6, e exodontia piora B3 e dilui B5 ao mesmo tempo.
    </p>
  </div>
);

// ── Diagrama: árvore de decisão clínica (ART × restauração × exodontia) ─────
// Recriação compacta do fluxograma que resume o efeito de cada opção
// restauradora sobre os três indicadores simultaneamente.
const ArvoreDecisaoClinicaDiagrama = () => (
  <div className="flex flex-col gap-2 text-[10px]">
    <div className="rounded border border-border bg-muted/30 px-2 py-1 text-center font-semibold text-foreground">
      Dente cariado a tratar
    </div>
    <div className="grid grid-cols-3 gap-2">
      <div className="min-w-0 rounded border border-emerald-300 bg-emerald-50 px-2 py-1.5 text-center break-words">
        <p className="font-bold text-emerald-700">ART</p>
        <p className="text-emerald-600">007-4 — minimamente invasivo</p>
      </div>
      <div className="min-w-0 rounded border border-border bg-muted/40 px-2 py-1.5 text-center break-words">
        <p className="font-bold text-foreground">Restauração convencional</p>
        <p className="text-muted-foreground">003-1, 008-2, 010-4, 011-2, 012-0</p>
      </div>
      <div className="min-w-0 rounded border border-orange-300 bg-orange-50 px-2 py-1.5 text-center break-words">
        <p className="font-bold text-orange-700">Exodontia</p>
        <p className="text-orange-600">013-8 / 014-6 — extração</p>
      </div>
    </div>
    <div className="grid grid-cols-3 gap-2">
      <div className="min-w-0 flex flex-col gap-1">
        <div className="rounded border border-emerald-200 bg-emerald-50/70 px-2 py-1 text-center text-emerald-700 break-words">B6 ↑ favorável</div>
        <div className="rounded border border-muted bg-muted/30 px-2 py-1 text-center text-muted-foreground break-words">B3 neutro · B5 neutro</div>
      </div>
      <div className="min-w-0 flex flex-col gap-1">
        <div className="rounded border border-muted bg-muted/30 px-2 py-1 text-center text-muted-foreground break-words">B6 ↓ desfavorável</div>
        <div className="rounded border border-muted bg-muted/30 px-2 py-1 text-center text-muted-foreground break-words">B3 neutro · B5 neutro</div>
      </div>
      <div className="min-w-0 flex flex-col gap-1">
        <div className="rounded border border-orange-200 bg-orange-50/70 px-2 py-1 text-center text-orange-700 break-words">B3 ↑ desfavorável</div>
        <div className="rounded border border-orange-200 bg-orange-50/70 px-2 py-1 text-center text-orange-700 break-words">B5 ↓ desfavorável</div>
      </div>
    </div>
    <div className="rounded border border-emerald-300 bg-emerald-50 px-2 py-1.5 text-emerald-800 break-words">
      <span className="font-bold">ART é a única opção sem efeito desfavorável em nenhum dos três</span> — melhora B6
      diretamente e mantém B3/B5 neutros; a exodontia penaliza B3 e B5 ao mesmo tempo.
    </div>
    <p className="text-muted-foreground leading-snug break-words">
      Indicação clínica vem primeiro: ART não substitui exodontia quando há indicação real de extração — a meta
      é só evitar escolher restauração convencional ou exodontia por hábito quando ART seria adequado.
    </p>
  </div>
);

// Modal simples (sem dependência de Dialog) para o fluxograma de decisão clínica.
const AjudaDecisaoClinicaModal = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Como decidir entre ART, restauração e exodontia?"
        className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-current opacity-60 hover:opacity-100 shrink-0"
      >
        <HelpCircle className="h-3 w-3" />
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="max-w-lg w-full max-h-[85vh] overflow-y-auto overflow-x-hidden bg-background border rounded-xl shadow-xl p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3 gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <GitBranch className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span className="text-xs font-semibold uppercase tracking-wide text-foreground break-words">
                  Como decidir entre ART, restauração e exodontia?
                </span>
              </div>
              <button onClick={() => setOpen(false)} className="opacity-60 hover:opacity-100 shrink-0">
                <X className="h-4 w-4" />
              </button>
            </div>
            <ArvoreDecisaoClinicaDiagrama />
          </div>
        </div>
      )}
    </>
  );
};

// ── Card de correlação cruzada B3 / B5 / B6 ──────────────────────────────────
// Mostra, ao lado do indicador expandido, o estado dos indicadores que
// compartilham códigos SIGTAP no denominador — para sinalizar quando uma
// melhora em um decorre (ou ocorre às custas) de um movimento no outro, por
// que isso acontece, o que fazer, e o efeito quantitativo estimado.
const CorrelacaoCruzadaCard = ({
  ind,
  todosIndicadores,
}: {
  ind: IndicadorResult;
  todosIndicadores?: IndicadorResult[];
}) => {
  const [rawQtd, setRawQtd] = useState("0");
  const qtd = Math.max(0, parseInt(rawQtd, 10) || 0);
  const [mostrarDiagrama, setMostrarDiagrama] = useState(false);

  const relacionados = CRUZADO_RELACIONADOS[ind.indicador];
  if (!relacionados || !todosIndicadores) return null;

  const direcaoAtual = direcaoConceito(ind.conceito);

  const linhas = relacionados
    .map((nome) => todosIndicadores.find((i) => i.indicador === nome))
    .filter((rel): rel is IndicadorResult => !!rel)
    .map((rel) => ({
      rel,
      direcaoRel: direcaoConceito(rel.conceito),
    }));

  if (linhas.length === 0) return null;

  // Amostra baixa: com poucos casos no período (ex.: 3 ART em 147
  // procedimentos restauradores), uma queda de % costuma ser ruído
  // estatístico, não uma troca real com outro indicador — o percentual
  // sozinho não distingue isso. Esta checagem é aplicada tanto ao indicador
  // em foco quanto a cada relacionado individualmente, para que os dois
  // cards (ex.: B5 e B6) cheguem ao MESMO diagnóstico sobre o mesmo evento,
  // em vez de um dizer "ruído" e o outro "disputa real" sobre o mesmo dado.
  const AMOSTRA_MINIMA_DENOM = 20;
  const AMOSTRA_MINIMA_NUM = 5;
  const temAmostraBaixa = (i: IndicadorResult, direcao: "favoravel" | "desfavoravel" | "neutro") =>
    direcao === "desfavoravel" &&
    ((i.denominador > 0 && i.denominador < AMOSTRA_MINIMA_DENOM) || i.numerador < AMOSTRA_MINIMA_NUM);

  const amostraBaixa = temAmostraBaixa(ind, direcaoAtual);

  // Conflito = este indicador está favorável e algum relacionado está
  // desfavorável (ou vice-versa) — sinal de que o mesmo procedimento clínico
  // pode estar empurrando os dois indicadores em direções opostas. Um
  // relacionado com amostra baixa não conta como conflito real (é ruído
  // dele, não disputa com este indicador).
  const linhasEmConflito = linhas.filter(
    ({ rel, direcaoRel }) =>
      ((direcaoAtual === "favoravel" && direcaoRel === "desfavoravel") ||
        (direcaoAtual === "desfavoravel" && direcaoRel === "favoravel")) &&
      !temAmostraBaixa(rel, direcaoRel),
  );
  const temConflito = linhasEmConflito.length > 0;

  const estado: "conflito" | "amostra" | "ok" =
    amostraBaixa ? "amostra" : temConflito ? "conflito" : "ok";
  const corTitulo =
    estado === "conflito" ? "text-rose-700" : estado === "amostra" ? "text-amber-700" : "text-sky-700";
  const corCardBg =
    estado === "conflito"
      ? "bg-rose-50 border-rose-200"
      : estado === "amostra"
        ? "bg-amber-50 border-amber-200"
        : "bg-sky-50 border-sky-200";
  const corTextoVeredito =
    estado === "conflito" ? "text-rose-600" : estado === "amostra" ? "text-amber-700" : "text-sky-600";

  const infoCausal = CAUSA_E_ACAO[ind.indicador];
  const acaoKey = ACAO_DIRETA_POR_INDICADOR[ind.indicador];
  const candidato = acaoKey ? PROCEDIMENTO_CANDIDATOS[acaoKey] : undefined;

  // Para cada indicador da tríade (o próprio + relacionados), calcula a nova
  // % se "qtd" unidades do procedimento-candidato forem lançadas, a partir
  // dos totais agregados já calculados (numerador/denominador atuais).
  // É uma projeção proporcional — não uma contagem real por código SIGTAP.
  const todosTriade = [ind, ...linhas.map((l) => l.rel)];
  const projecoes = candidato
    ? todosTriade.map((indAlvo) => {
        const efeito = candidato.efeitos.find((e) => e.indicador === indAlvo.indicador);
        const dNum = (efeito?.deltaNum ?? 0) * qtd;
        const dDen = (efeito?.deltaDenom ?? 0) * qtd;
        const novoNum = indAlvo.numerador + dNum;
        const novoDenom = indAlvo.denominador + dDen;
        const pctAtual = indAlvo.porcentagem;
        const aggAtual = indAlvo.denominador > 0 ? (indAlvo.numerador / indAlvo.denominador) * 100 : 0;
        const aggNova = novoDenom > 0 ? (novoNum / novoDenom) * 100 : 0;
        const novaPct = pctAtual + (aggNova - aggAtual);
        return { indAlvo, pctAtual, novaPct, afetado: !!efeito };
      })
    : [];

  return (
    <div
      className={`flex flex-col gap-2.5 rounded-lg px-3 py-2.5 shadow-sm w-full border ${corCardBg}`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-col shrink-0">
          <p className={`text-[13px] font-bold uppercase tracking-wide ${corTitulo}`}>
            Correlação SIGTAP
          </p>
          <p className="text-[13px] text-muted-foreground leading-snug">
            Mesmos procedimentos no denominador de:
          </p>
          <p className="text-[11px] text-muted-foreground/80 leading-snug">
            (entrar no denominador dilui e diminui o %; entrar no numerador aumenta o %)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {linhas.map(({ rel, direcaoRel }) => {
            const relComAmostraBaixa = temAmostraBaixa(rel, direcaoRel);
            const conflitoLinha =
              ((direcaoAtual === "favoravel" && direcaoRel === "desfavoravel") ||
                (direcaoAtual === "desfavoravel" && direcaoRel === "favoravel")) &&
              !relComAmostraBaixa;
            return (
              <div key={rel.indicador} className="flex items-center gap-2">
                <span className="text-[13px] text-foreground" title={rel.indicador}>
                  {rel.indicador}
                  {relComAmostraBaixa && (
                    <span className="text-amber-600" title="Amostra baixa neste relacionado">
                      {" "}
                      (amostra baixa)
                    </span>
                  )}
                </span>
                <Badge
                  variant="outline"
                  className={`${CONCEITO_COLORS[rel.conceito]} text-[13px] shrink-0 ${conflitoLinha ? "ring-1 ring-rose-400" : ""}`}
                >
                  {CONCEITO_LABELS[rel.conceito]}
                </Badge>
              </div>
            );
          })}
        </div>

        {estado === "amostra" ? (
          <p className="text-[13px] font-medium text-amber-700 leading-snug flex-1 min-w-[200px]">
            Atenção: volume baixo, não necessariamente piora — são apenas {fmtNum(ind.numerador)} de{" "}
            {fmtNum(ind.denominador)} procedimentos no período ({ind.indicador} quase não está sendo realizado
            nesta equipe). Com tão poucos casos, o percentual oscila muito e não dá pra concluir que há disputa
            com os indicadores relacionados — o que precisa de atenção aqui é aumentar o volume de registros.
          </p>
        ) : estado === "conflito" ? (() => {
          const nomesConflito = linhasEmConflito.map(({ rel }) => rel.indicador);
          const verboRelacionado = nomesConflito.length > 1 ? "pioraram" : "piorou";
          const fraseEste = direcaoAtual === "favoravel" ? "melhorou" : "piorou";
          const fraseRelacionado = direcaoAtual === "favoravel" ? verboRelacionado : (nomesConflito.length > 1 ? "melhoraram" : "melhorou");
          return (
            <p className={`text-[13px] font-medium ${corTextoVeredito} leading-snug flex-1 min-w-[200px]`}>
              Atenção: este indicador {fraseEste}, mas {nomesConflito.join(" e ")} {fraseRelacionado} —
              provavelmente pelo mesmo procedimento. Confira antes de comemorar.
            </p>
          );
        })() : (
          <p className={`text-[13px] font-medium ${corTextoVeredito}`}>
            Sem divergência no momento.
          </p>
        )}
      </div>

      {infoCausal && (
        <div className="w-full h-px bg-current opacity-10" />
      )}

      {infoCausal && (
        <div className="flex flex-col gap-1">
          <p className="text-[13px] text-foreground leading-snug">
            <span className={`font-bold ${temConflito ? "text-rose-700" : "text-sky-700"}`}>Por quê: </span>
            {infoCausal.causa}
          </p>
          <p className="text-[13px] text-foreground leading-snug">
            <span className={`font-bold ${temConflito ? "text-rose-700" : "text-sky-700"}`}>O que fazer: </span>
            {infoCausal.acao}
          </p>
          <button
            type="button"
            onClick={() => setMostrarDiagrama((v) => !v)}
            className={`self-start flex items-center gap-1 text-[13px] font-medium mt-0.5 ${
              temConflito ? "text-rose-700" : "text-sky-700"
            } opacity-80 hover:opacity-100`}
          >
            {mostrarDiagrama ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            {mostrarDiagrama ? "Ocultar diagrama" : "Ver diagrama de correlação SIGTAP"}
          </button>
          {mostrarDiagrama && (
            <div className="mt-1 min-w-0 w-full overflow-x-hidden rounded-lg border border-current/20 bg-background/60 p-2">
              <SigtapCorrelacaoDiagrama />
            </div>
          )}
        </div>
      )}

      {candidato && (
        <>
          <div className="w-full h-px bg-current opacity-10" />
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-col items-center gap-0.5 shrink-0">
            <span className="flex items-start gap-1">
            <span className="text-[13px] text-muted-foreground text-center leading-snug whitespace-nowrap">
                  simular +N · {candidato.label}
                </span>
                <AjudaDecisaoClinicaModal />
              </span>
              <div className="flex items-center gap-1">
                <button
                  onMouseDown={(e) => { e.preventDefault(); setRawQtd(String(Math.max(0, qtd - 1))); }}
                  className="w-6 h-6 flex items-center justify-center rounded border border-current opacity-70 hover:opacity-100 font-bold text-[18px] select-none"
                >−</button>
                <input
                  type="text"
                  inputMode="numeric"
                  value={rawQtd}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, "");
                    setRawQtd(v === "" ? "0" : v);
                  }}
                  onFocus={(e) => e.target.select()}
                  className="w-14 h-6 text-center text-[18px] font-bold border border-current rounded bg-background focus:outline-none"
                />
                <button
                  onMouseDown={(e) => { e.preventDefault(); setRawQtd(String(qtd + 1)); }}
                  className="w-6 h-6 flex items-center justify-center rounded border border-current opacity-70 hover:opacity-100 font-bold text-[18px] select-none"
                >+</button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {projecoes.map(({ indAlvo, pctAtual, novaPct, afetado }) => {
                const ganho = novaPct - pctAtual;
                const polaridade = POLARIDADE[indAlvo.indicador];
                const isBomGanho = polaridade === "menor_melhor" ? ganho <= 0 : ganho >= 0;
                return (
                  <div key={indAlvo.indicador} className="flex items-baseline gap-1.5">
                    <span className="text-[13px] text-muted-foreground" title={indAlvo.indicador}>
                      {indAlvo.indicador}:
                    </span>
                    <span className="text-[14px] font-bold">
                      {novaPct.toFixed(1)}%
                    </span>
                    {qtd > 0 && afetado && ganho !== 0 && (
                      <span className={`text-[13px] font-medium ${isBomGanho ? "text-emerald-600" : "text-red-600"}`}>
                        ({ganho >= 0 ? "+" : ""}{ganho.toFixed(1)} pp)
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <p className="text-[12px] text-muted-foreground leading-snug">
            Estimativa proporcional sobre os totais atuais — não é uma contagem real por procedimento individual.
          </p>
        </>
      )}
    </div>
  );
};

// ── Card de status de um indicador relacionado ────────────────────────────────
const StatusRelacionadoCard = ({ ind }: { ind: IndicadorResult }) => {
  const thresholds = META_THRESHOLDS[ind.indicador];
  const cfg        = STATUS_CONFIG[ind.indicador];
  if (!thresholds || !cfg) return null;

  const pct = ind.porcentagem;
  const conceito = derivaConceito(pct, thresholds);

  const mesesRel = (ind.mesesDetalhe ?? []).map(m => ({ mes: m.mes, num: m.numerador ?? 0, den: m.denominador ?? 0 }));
  const capRel = ind.indicador === "Tratamento Concluído" ? 1 : undefined;
  const rotuloRel = mesesRel.length ? calcFaltamMesAtual(mesesRel, 4, thresholds.thresholdBom, cfg.deltaNum, cfg.deltaDenom, capRel)?.mesAberto : undefined;
  // Método do mês atual (null = inalcançável neste mês)
  const calcFaltam = (threshold: number): number => {
    if (mesesRel.length === 0) return calcFaltamShared(ind.numerador, ind.denominador, threshold, cfg.deltaNum, cfg.deltaDenom);
    const r = calcFaltamMesAtual(mesesRel, 4, threshold, cfg.deltaNum, cfg.deltaDenom, capRel);
    return r ? r.faltam ?? -1 : 0;
  };

  const isOtimo   = pct > thresholds.thresholdOtimo * 100;
  const isBom     = pct > thresholds.thresholdBom   * 100;
  const proximoLabel    = isOtimo ? null : isBom ? `Ótimo (${thresholds.labelOtimo})` : `Bom (${thresholds.labelBom})`;
  const proximoThresh   = isOtimo ? null : isBom ? thresholds.thresholdOtimo : thresholds.thresholdBom;
  const faltamProximo   = proximoThresh !== null ? calcFaltam(proximoThresh) : 0;

  return (
    <div className="flex flex-col justify-center bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 shadow-sm min-w-[140px]">
      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-0.5">{cfg.label}</p>
      <p className="text-[10px] text-muted-foreground leading-snug mb-1 truncate" title={ind.indicador}>
        {ind.indicador}
      </p>
      <p className="text-sm font-bold leading-tight">
        {fmtNum(ind.numerador)}
        <span className="text-xs font-normal text-muted-foreground"> / {fmtNum(ind.denominador)}</span>
      </p>
      <p className="text-xs text-muted-foreground mb-1">{pct.toFixed(1)}%</p>
      <div className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-bold w-fit mb-1 ${conceito.bgBorder} ${conceito.textColor}`}>
        {conceito.label}
      </div>
      {isOtimo ? (
        <p className="text-[10px] font-medium text-blue-600">✓ Ótimo atingido!</p>
      ) : faltamProximo < 0 ? (
        <p className="text-[10px] font-medium text-red-600 leading-snug">Inalcançável neste mês<br /><span className="text-muted-foreground">p/ {proximoLabel}</span></p>
      ) : faltamProximo > 0 ? (
        <p className="text-[10px] font-medium text-red-600 leading-snug">
          Faltam neste mês{rotuloRel ? ` (${rotuloRel})` : ""}: {faltamProximo.toLocaleString("pt-BR")} {cfg.unit}<br />
          <span className="text-muted-foreground">p/ {proximoLabel}</span>
        </p>
      ) : (
        <p className="text-[10px] font-medium text-emerald-600">✓ {proximoLabel} atingido!</p>
      )}
    </div>
  );
};

// ── Row de detalhe compartilhado ─────────────────────────────────────────────
const DetalheRow = ({
  ind,
  colSpan,
  cardMinWidth = "90px",
  todosIndicadores,
}: {
  ind: IndicadorResult;
  colSpan: number;
  cardMinWidth?: string;
  todosIndicadores?: IndicadorResult[];
}) => {
  const metaThresholds = META_THRESHOLDS[ind.indicador];
  const hasMeses       = ind.mesesDetalhe && ind.mesesDetalhe.length > 0;
  const hasSimCard     = INDICADORES_COM_SIMULACAO.has(ind.indicador);
  const hasCruzadoCard = !!CRUZADO_RELACIONADOS[ind.indicador];

  const b1 = todosIndicadores?.find(i => i.indicador === "1ª Consulta Odontológica");
  const b2 = todosIndicadores?.find(i => i.indicador === "Tratamento Concluído");
  const b5 = todosIndicadores?.find(i => i.indicador === "Proced. Odont. Preventivos");

  const hasLeftCol = metaThresholds || hasMeses;

  return (
    <TableRow className="bg-muted/20">
      <TableCell colSpan={colSpan} className="py-2 px-2">
        <div className="flex items-center justify-center">
          <div className="flex flex-col items-center gap-2 w-full">
            {hasLeftCol && (
              <div className="flex items-stretch justify-center gap-2 flex-wrap">
                {metaThresholds && (
                  <>
                    {metaThresholds.menorMelhor ? (
                    <MetaQuadrimestreMenorMelhorCard thresholds={metaThresholds} meses={ind.mesesDetalhe} />
                    ) : (
                    <MetaQuadrimestreCard
                      denominador={ind.denominador}
                      numerador={ind.numerador}
                      thresholds={metaThresholds}
                      meses={ind.mesesDetalhe}
                      mesesDecorridos={ind.mesesDetalhe?.filter(m => (m.denominador ?? 0) > 0 || (m.numerador ?? 0) > 0).length ?? 0}
                      {...(ind.indicador === "Proced. Odont. Preventivos" && {
                        deltaNum: 2,
                        deltaDenom: 2,
                        faltaUnit: "1ª Cons/Trat. Conc.",
                      })}
                      {...(ind.indicador === "Tratamento Concluído" && { capMensal: 1 })}
                    />
                    )}
                    <div className="flex items-stretch gap-2">
                      {(STATUS_RELACIONADOS[ind.indicador] ?? []).map((nomeRel) => {
                        const relInd = todosIndicadores?.find(i => i.indicador === nomeRel);
                        return relInd ? (
                          <StatusRelacionadoCard key={nomeRel} ind={relInd} />
                        ) : null;
                      })}
                    </div>
                  </>
                )}

                {hasMeses && (
                  <div className="flex flex-col items-center bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2 shadow-sm">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <Target className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                      <span className="text-xs font-semibold text-indigo-700 uppercase tracking-wide">
                        Detalhamento Mensal
                      </span>
                    </div>
                    <div className="flex flex-wrap items-stretch justify-center gap-2">
                      {ind.mesesDetalhe.map((mes) => (
                        <div
                          key={mes.mes}
                          className="flex flex-col items-center text-center bg-background border rounded-lg px-2.5 py-1.5 shadow-sm"
                          style={{ minWidth: cardMinWidth }}
                        >
                          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">
                            {mes.mes}
                          </span>
                          <span className="text-sm font-bold">{mes.numerador}</span>
                          <span className="text-xs text-muted-foreground">de {mes.denominador}</span>
                          <span className="text-xs font-medium text-primary mt-0.5">
                            {mes.porcentagem.toFixed(1)}%
                          </span>
                          {mes.fonte && (
                            <div className="mt-1">
                              <FonteBadge fonte={mes.fonte} />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {(hasSimCard || hasCruzadoCard) && (
              <div className="flex flex-col items-center gap-2 w-full">
                {hasCruzadoCard && (
                  <CorrelacaoCruzadaCard ind={ind} todosIndicadores={todosIndicadores} />
                )}
                {hasSimCard && (
                  <SimulacaoCard
                    b1Numerador={b1?.numerador ?? 0}
                    b1Denominador={b1?.denominador ?? 0}
                    b2Numerador={b2?.numerador ?? 0}
                    b2Denominador={b2?.denominador ?? 0}
                    b3Numerador={todosIndicadores?.find(i => i.indicador === "Taxa de Exodontias")?.numerador ?? 0}
                    b3Denominador={todosIndicadores?.find(i => i.indicador === "Taxa de Exodontias")?.denominador ?? 0}
                    b5Numerador={b5?.numerador ?? 0}
                    b5Denominador={b5?.denominador ?? 0}
                    todosIndicadores={todosIndicadores}
                  />
                )}
              </div>
            )}
          </div>
        </div>
      </TableCell>
    </TableRow>
  );
};

// ── Tabela completa por equipe ────────────────────────────────────────────────
/** id da tabela de resultado de uma equipe (alvo do clique no ranking). */
const idTabelaEquipe = (nome: string) =>
  "resultado-" + nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase();

const ResultTable = ({
  result,
  title,
  showMeses,
  id,
  destaque = false,
}: {
  result: EquipeResult;
  title: string;
  showMeses: boolean;
  /** id do elemento, para o clique no ranking rolar até esta tabela */
  id?: string;
  destaque?: boolean;
}) => {
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());

  const toggleRow = (idx: number) => {
    setExpandedRows(prev => {
      const next = new Set(prev);
      next.has(idx) ? next.delete(idx) : next.add(idx);
      return next;
    });
  };

  return (
    <Card id={id} className={`scroll-mt-4 border shadow-md transition-all hover:shadow-xl hover:-translate-y-0.5 ${destaque ? "ring-2 ring-primary ring-offset-2" : ""}`}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-4 text-lg">
          <Trophy className="h-5 w-5 text-primary" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                {showMeses && <TableHead className="w-8" />}
                <TableHead className="font-semibold">Indicador (A)</TableHead>
                <TableHead className="text-center font-semibold">Peso (B)</TableHead>
                <TableHead className="text-center font-semibold">Numerador</TableHead>
                <TableHead className="text-center font-semibold">Denominador</TableHead>
                <TableHead className="text-center font-semibold">% Obtido</TableHead>
                <TableHead className="text-center font-semibold">Conceito</TableHead>
                <TableHead className="text-center font-semibold">Nota</TableHead>
                <TableHead className="text-center font-semibold">A × B</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.indicadores.map((ind, idx) => {
                const isExpanded    = expandedRows.has(idx);
                const hasMeses      = showMeses && ind.mesesDetalhe && ind.mesesDetalhe.length > 0;
                const hasMetaCard   = showMeses && !!META_THRESHOLDS[ind.indicador];
                const hasCruzCard   = !!CRUZADO_RELACIONADOS[ind.indicador];
                const isExpandable  = hasMeses || hasMetaCard || hasCruzCard;

                return (
                  <>
                    <TableRow
                      key={idx}
                      className={isExpandable ? "cursor-pointer hover:bg-muted/40" : ""}
                      onClick={() => isExpandable && toggleRow(idx)}
                    >
                      {showMeses && (
                        <TableCell className="w-8 pr-0">
                          {isExpandable
                            ? (isExpanded
                                ? <ChevronDown className="h-4 w-4 text-muted-foreground" />
                                : <ChevronRight className="h-4 w-4 text-muted-foreground" />)
                            : null}
                        </TableCell>
                      )}
                      <TableCell className="font-medium">{ind.indicador}</TableCell>
                      <TableCell className="text-center">{ind.peso}</TableCell>
                      <TableCell className="text-center text-sm">{fmtNum(ind.numerador)}</TableCell>
                      <TableCell className="text-center text-sm">{fmtNum(ind.denominador)}</TableCell>
                      <TableCell className="text-center">{ind.porcentagem.toFixed(2)}%</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className={`${CONCEITO_COLORS[ind.conceito]} text-xs`}>
                          {CONCEITO_LABELS[ind.conceito]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">{NOTA_SCORE[ind.conceito]}</TableCell>
                      <TableCell className="text-center font-semibold">
                        {ind.notaFinal.toFixed(2).replace(".", ",")}
                        <div className="text-[10px] font-normal text-muted-foreground" title="Pontos de desempate deste indicador">
                          {formatDesempate(ind.desempatePontos)} pts
                        </div>
                      </TableCell>
                    </TableRow>

                    {isExpandable && isExpanded && (
                      <DetalheRow
                        key={`${idx}-detail`}
                        ind={ind}
                        colSpan={showMeses ? 9 : 8}
                        todosIndicadores={result.indicadores}
                      />
                    )}
                  </>
                );
              })}
              <TableRow className="bg-muted/30 font-bold">
                {showMeses && <TableCell />}
                <TableCell>Total</TableCell>
                <TableCell className="text-center">10</TableCell>
                <TableCell /><TableCell /><TableCell /><TableCell />
                <TableCell className="text-center">Nota Final</TableCell>
                <TableCell className={`text-center text-lg ${getNotaFinalColor(result.notaFinal)}`}>
                  {result.notaFinal.toFixed(2).replace(".", ",")}
                  <div className="text-[10px] font-normal text-muted-foreground" title="Pontuação de desempate (0–1000)">
                    {formatDesempate(result.desempate)} pts
                  </div>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
};

// ── Visão comparativa por indicador ──────────────────────────────────────────
const IndicadorComparativo = ({
  indicadorNome,
  geral,
  porEquipe,
  showMeses,
  geralPorUltimo = false,
  todasEquipes,
}: {
  indicadorNome: string;
  geral: EquipeResult;
  porEquipe: EquipeResult[];
  /** Todas as equipes, sem o filtro: base da posição real (#N) no indicador. */
  todasEquipes?: EquipeResult[];
  showMeses: boolean;
  /** Com uma equipe selecionada, a linha do município vai para o fim, como comparativo. */
  geralPorUltimo?: boolean;
}) => {
  const [expandedGeral, setExpandedGeral] = useState(false);
  const [expandedEquipes, setExpandedEquipes] = useState<Set<string>>(new Set());

  const toggleEquipe = (equipe: string) => {
    setExpandedEquipes(prev => {
      const next = new Set(prev);
      next.has(equipe) ? next.delete(equipe) : next.add(equipe);
      return next;
    });
  };

  const getInd = (result: EquipeResult): IndicadorResult | undefined =>
    result.indicadores.find(i => i.indicador === indicadorNome);

  const geralInd = getInd(geral);
  if (!geralInd) return null;

  const CONCEITO_ORDER: Record<string, number> = { otimo: 0, bom: 1, suficiente: 2, regular: 3, none: 4 };
  const ordenarLinhas = (lista: EquipeResult[]) => lista
    .map((eq) => ({ equipe: eq.equipe, ind: getInd(eq) }))
    .filter((r): r is { equipe: string; ind: IndicadorResult } => !!r.ind)
    .sort((a, b) => {
      const cc = (CONCEITO_ORDER[a.ind.conceito] ?? 4) - (CONCEITO_ORDER[b.ind.conceito] ?? 4);
      return cc !== 0 ? cc : b.ind.porcentagem - a.ind.porcentagem;
    });

  // Posição real no indicador, entre TODAS as equipes (não só as filtradas).
  const posicaoReal = new Map(
    ordenarLinhas(todasEquipes ?? porEquipe).map((r, i) => [r.equipe, i + 1]),
  );
  const equipeRows = ordenarLinhas(porEquipe).map((r, idx) => ({
    ...r,
    rank: posicaoReal.get(r.equipe) ?? idx + 1,
  }));

  const hasMetaCard = !!META_THRESHOLDS[indicadorNome];
  const hasCruzCard = !!CRUZADO_RELACIONADOS[indicadorNome];
  const geralExpandable = showMeses && (geralInd.mesesDetalhe?.length > 0 || hasMetaCard || hasCruzCard);

  const linhasGeral = (
    <>
              {/* ── Linha Geral ── */}
              <TableRow
                className={`bg-muted/30 font-semibold ${geralExpandable ? "cursor-pointer hover:bg-muted/40" : ""}`}
                onClick={() => geralExpandable && setExpandedGeral(v => !v)}
              >
                {showMeses && (
                  <TableCell className="w-8 pr-0">
                    {geralExpandable
                      ? (expandedGeral
                          ? <ChevronDown className="h-4 w-4 text-muted-foreground" />
                          : <ChevronRight className="h-4 w-4 text-muted-foreground" />)
                      : null}
                  </TableCell>
                )}
                <TableCell>🏆 {geralPorUltimo ? "Geral do município (comparativo)" : "Geral"}</TableCell>
                <TableCell className="text-center text-sm">{fmtNum(geralInd.numerador)}</TableCell>
                <TableCell className="text-center text-sm">{fmtNum(geralInd.denominador)}</TableCell>
                <TableCell className="text-center">{geralInd.porcentagem.toFixed(2)}%</TableCell>
                <TableCell className="text-center">
                  <Badge variant="outline" className={`${CONCEITO_COLORS[geralInd.conceito]} text-xs`}>
                    {CONCEITO_LABELS[geralInd.conceito]}
                  </Badge>
                </TableCell>
                <TableCell className="text-center">{NOTA_SCORE[geralInd.conceito]}</TableCell>
                <TableCell className="text-center font-semibold">
                  {geralInd.notaFinal.toFixed(2).replace(".", ",")}
                </TableCell>
              </TableRow>

              {geralExpandable && expandedGeral && (
                <DetalheRow
                  ind={geralInd}
                  colSpan={showMeses ? 8 : 7}
                  cardMinWidth="80px"
                  todosIndicadores={geral.indicadores}
                />
              )}
    </>
  );

  return (
    <Card className="border shadow-md transition-all hover:shadow-xl hover:-translate-y-0.5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <BarChart2 className="h-5 w-5 text-primary" />
          Comparativo por Equipe — {indicadorNome}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                {showMeses && <TableHead className="w-8" />}
                <TableHead className="font-semibold">Equipe</TableHead>
                <TableHead className="text-center font-semibold">Numerador</TableHead>
                <TableHead className="text-center font-semibold">Denominador</TableHead>
                <TableHead className="text-center font-semibold">% Obtido</TableHead>
                <TableHead className="text-center font-semibold">Conceito</TableHead>
                <TableHead className="text-center font-semibold">Nota</TableHead>
                <TableHead className="text-center font-semibold">A × B</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!geralPorUltimo && linhasGeral}

              {/* ── Linhas por equipe ── */}
              {equipeRows.map(({ equipe, ind, rank }) => {
                const isExpandable = showMeses && (ind.mesesDetalhe?.length > 0 || hasMetaCard || hasCruzCard);
                const isExpanded   = expandedEquipes.has(equipe);

                return (
                  <>
                    <TableRow
                      key={equipe}
                      className={isExpandable ? "cursor-pointer hover:bg-muted/40" : ""}
                      onClick={() => isExpandable && toggleEquipe(equipe)}
                    >
                      {showMeses && (
                        <TableCell className="w-8 pr-0">
                          {isExpandable
                            ? (isExpanded
                                ? <ChevronDown className="h-4 w-4 text-muted-foreground" />
                                : <ChevronRight className="h-4 w-4 text-muted-foreground" />)
                            : null}
                        </TableCell>
                      )}
                      <TableCell className="font-medium">#{rank} {equipe}</TableCell>
                      <TableCell className="text-center text-sm">{fmtNum(ind.numerador)}</TableCell>
                      <TableCell className="text-center text-sm">{fmtNum(ind.denominador)}</TableCell>
                      <TableCell className="text-center">{ind.porcentagem.toFixed(2)}%</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className={`${CONCEITO_COLORS[ind.conceito]} text-xs`}>
                          {CONCEITO_LABELS[ind.conceito]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">{NOTA_SCORE[ind.conceito]}</TableCell>
                      <TableCell className="text-center font-semibold">
                        {ind.notaFinal.toFixed(2).replace(".", ",")}
                      </TableCell>
                    </TableRow>

                    {isExpandable && isExpanded && (
                      <DetalheRow
                        key={`${equipe}-detail`}
                        ind={ind}
                        colSpan={showMeses ? 8 : 7}
                        cardMinWidth="80px"
                        todosIndicadores={porEquipe.find(e => e.equipe === equipe)?.indicadores}
                      />
                    )}
                  </>
                );
              })}
              {geralPorUltimo && linhasGeral}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
};

// ── Componente principal ──────────────────────────────────────────────────────
export const ResultadoFinalTab = ({
  geral,
  porEquipe,
  todasEquipes,
  quadrimestre,
  onQuadrimestreChange,
  equipe,
  onEquipeChange,
  equipeOptions,
  mesesFiltro = [],
  onMesesFiltroChange,
}: ResultadoFinalTabProps) => {
  const [indicadorFiltro, setIndicadorFiltro] = useState("todos");

  const mesesOptions = useMemo(() => {
    const m = quadrimestre.match(/Q(\d)-(\d{4})/);
    if (!m) return [];
    const q = parseInt(m[1], 10);
    const year = m[2];
    const base = q === 1 ? [1, 2, 3, 4] : q === 2 ? [5, 6, 7, 8] : [9, 10, 11, 12];
    return base.map(mm => `${String(mm).padStart(2, "0")}/${year}`);
  }, [quadrimestre]);

  const sortedEquipes = useMemo(
    () =>
      [...porEquipe].sort(
        (a, b) => b.notaFinal - a.notaFinal || b.desempate - a.desempate
      ),
    [porEquipe]
  );

  // Com uma equipe selecionada, a prioridade é o resultado dela: o Geral do
  // município vai para baixo, só como comparativo.
  const equipeSelecionada = equipe !== "all";

  // Posição real de cada equipe no ranking de TODAS as equipes. Com o filtro
  // de equipe, a selecionada mantém a posição dela (ex.: 4º), e não vira 1º.
  const posicaoReal = useMemo(() => {
    const base = [...(todasEquipes ?? porEquipe)].sort(
      (a, b) => b.notaFinal - a.notaFinal || b.desempate - a.desempate
    );
    return new Map(base.map((eq, i) => [eq.equipe, i + 1]));
  }, [todasEquipes, porEquipe]);
  const rankDe = (eq: EquipeResult, fallback: number) => posicaoReal.get(eq.equipe) ?? fallback;

  const podiumEquipes = useMemo(
    () => [3, 1, 0, 2, 4].flatMap((index) => {
      const equipe = sortedEquipes[index];
      return equipe ? [{ equipe, rank: posicaoReal.get(equipe.equipe) ?? index + 1 }] : [];
    }),
    [sortedEquipes, posicaoReal]
  );

  const showMeses = quadrimestre !== "todos";

  // ── Clique no ranking: leva à tabela de resultado da equipe ─────────────────
  // Se um indicador estiver selecionado, volta para "Todos os Indicadores" (onde
  // ficam as tabelas por equipe) e rola até a tabela, que fica destacada por 2,5 s.
  const [alvoEquipe, setAlvoEquipe] = useState<string | null>(null);
  const [destaqueEquipe, setDestaqueEquipe] = useState<string | null>(null);
  const irParaEquipe = (nomeEquipe: string) => {
    setIndicadorFiltro("todos");
    setAlvoEquipe(nomeEquipe);
  };
  useEffect(() => {
    if (!alvoEquipe) return;
    const el = document.getElementById(idTabelaEquipe(alvoEquipe));
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    setDestaqueEquipe(alvoEquipe);
    setAlvoEquipe(null);
    const t = window.setTimeout(() => setDestaqueEquipe(null), 2500);
    return () => window.clearTimeout(t);
  }, [alvoEquipe, indicadorFiltro]);
  const propsClique = (nomeEquipe: string) => ({
    role: "button" as const,
    tabIndex: 0,
    title: `Ver resultado de ${nomeEquipe} por indicador`,
    onClick: () => irParaEquipe(nomeEquipe),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); irParaEquipe(nomeEquipe); }
    },
  });

  // ── Geração de PDF ──────────────────────────────────────────────────────────
  const handleGeneratePDF = async () => {
    toast.info("Gerando PDF...");
    try {
      const { default: jsPDF } = await import("jspdf");
      const { default: autoTable } = await import("jspdf-autotable");

      const doc = new (jsPDF as any)({ orientation: "landscape", unit: "mm", format: "a4" });
      let y = 15;

      // ── Rótulos legíveis para cada filtro ──────────────────────────────────
      const labelQuad =
        quadrimestre !== "todos"
          ? QUADRIMESTRE_OPTIONS_SEM_TODOS.find(o => o.value === quadrimestre)?.label ?? quadrimestre
          : "Todos os quadrimestres";

      const labelEquipe = equipe !== "all" ? equipe : "Todas as equipes";

      const labelIndicador =
        indicadorFiltro !== "todos"
          ? INDICADOR_OPTIONS.find(o => o.value === indicadorFiltro)?.label ?? indicadorFiltro
          : "Todos os indicadores";

      const labelMeses =
        mesesFiltro && mesesFiltro.length > 0
          ? mesesFiltro.join(", ")
          : mesesOptions.length > 0
            ? "Todos os meses do quadrimestre"
            : null;

      const filtrosAtivos: { label: string; valor: string }[] = [
        { label: "Quadrimestre", valor: labelQuad },
        { label: "Unidade",      valor: labelEquipe },
        { label: "Indicador",    valor: labelIndicador },
        ...(labelMeses ? [{ label: "Meses", valor: labelMeses }] : []),
      ];

      // ── Cabeçalho ────────────────────────────────────────────────────────────
      doc.setFontSize(16);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(30);
      doc.text("Indicadores de Saúde Bucal de Varjota", 14, y);
      y += 8;

      doc.setFontSize(13);
      doc.setFont("helvetica", "bold");
      doc.text("Resultado Final", 14, y);
      y += 7;

      const rotuloUn = rotuloUnidade(equipe);
      if (rotuloUn) {
        doc.setFontSize(11);
        doc.setTextColor(2, 132, 199);
        const linhasUn = doc.splitTextToSize(rotuloUn, 297 - 28) as string[];
        doc.text(linhasUn, 14, y);
        y += linhasUn.length * 5 + 2;
        doc.setTextColor(30);
      } else {
        y += 1;
      }

      // ── Boxes de filtros ──────────────────────────────────────────────────────
      const filtroBoxH   = 7;
      const filtroBoxGap = 3;
      const pageW        = 297;
      const filtroX      = 14;
      const filtroBoxW   =
        (pageW - filtroX * 2 - filtroBoxGap * (filtrosAtivos.length - 1)) / filtrosAtivos.length;

      doc.setFontSize(7.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(80);
      doc.text("FILTROS APLICADOS", filtroX, y);
      y += 4;

      filtrosAtivos.forEach((f, i) => {
        const bx = filtroX + i * (filtroBoxW + filtroBoxGap);

        doc.setFillColor(245, 247, 255);
        doc.setDrawColor(180, 185, 220);
        doc.roundedRect(bx, y, filtroBoxW, filtroBoxH, 1.5, 1.5, "FD");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(5.5);
        doc.setTextColor(100, 100, 160);
        doc.text(f.label.toUpperCase(), bx + 2.5, y + 2.5);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(30);
        const maxChars = Math.floor(filtroBoxW / 1.55);
        const valor = f.valor.length > maxChars ? f.valor.slice(0, maxChars - 1) + "…" : f.valor;
        doc.text(valor, bx + 2.5, y + 5.5);
      });

      y += filtroBoxH + 6;

      // ── Cards de ranking ──────────────────────────────────────────────────────
      const rankEquipes = [
        { label: "Geral", nota: geral.notaFinal, isGeral: true, rank: 0 },
        ...[...porEquipe]
          .sort((a, b) => b.notaFinal - a.notaFinal)
          .map((eq, i) => ({ label: eq.equipe, nota: eq.notaFinal, isGeral: false, rank: rankDe(eq, i + 1) })),
      ];

      const gap    = 2;
      const cardH  = 19;
      const totalC = rankEquipes.length;
      const cardW  = (pageW - 14 * 2 - gap * (totalC - 1)) / totalC;

      rankEquipes.forEach((item, i) => {
        const x = 14 + i * (cardW + gap);

        if (item.isGeral) {
          doc.setFillColor(238, 242, 255); doc.setDrawColor(99, 102, 241);
        } else if (item.rank === 1) {
          doc.setFillColor(254, 252, 232); doc.setDrawColor(202, 138, 4);
        } else if (item.rank === 2) {
          doc.setFillColor(248, 250, 252); doc.setDrawColor(148, 163, 184);
        } else if (item.rank === 3) {
          doc.setFillColor(255, 247, 237); doc.setDrawColor(194, 120, 53);
        } else {
          doc.setFillColor(250, 250, 250); doc.setDrawColor(210, 210, 210);
        }
        doc.roundedRect(x, y, cardW, cardH, 2, 2, "FD");

        doc.setFontSize(6);
        doc.setFont("helvetica", "bold");
        if (item.isGeral) {
          doc.setTextColor(79, 70, 229);
          doc.text("GERAL", x + cardW / 2, y + 4.5, { align: "center" });
        } else {
          doc.setTextColor(120, 120, 120);
          doc.text(`#${item.rank}`, x + cardW / 2, y + 4.5, { align: "center" });
        }

        if (!item.isGeral) {
          const maxChars = Math.floor(cardW / 1.6);
          const nome = item.label.length > maxChars ? item.label.slice(0, maxChars) + "…" : item.label;
          doc.setFontSize(5.5);
          doc.setFont("helvetica", "normal");
          doc.setTextColor(60, 60, 60);
          doc.text(nome, x + cardW / 2, y + 9, { align: "center" });
        }

        const [nr, ng, nb] =
          item.nota > 7.5  ? [29, 78, 216]  :
          item.nota >= 5   ? [4, 120, 87]   :
          item.nota >= 2.6 ? [180, 83, 9]   : [185, 28, 28];
        doc.setTextColor(nr, ng, nb);
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text(
          item.nota.toFixed(2).replace(".", ","),
          x + cardW / 2,
          y + (item.isGeral ? 14 : 16),
          { align: "center" }
        );
      });

      y += cardH + 7.2;

      // ── Tabelas por equipe ────────────────────────────────────────────────────
      const equipesList =
        equipe !== "all"
          ? porEquipe.filter(e => e.equipe === equipe)
          : [...porEquipe].sort((a, b) => b.notaFinal - a.notaFinal);

      // Com uma equipe selecionada, a tabela dela vem primeiro e o Geral do
      // município fica no fim, como comparativo (mesma ordem da tela).
      const geralItem = {
        label: equipe !== "all" ? "Geral do município (comparativo)" : "Geral",
        result: geral,
      };
      const equipesItens = equipesList.map(e => ({ label: e.equipe, result: e }));
      const resultsList = equipe !== "all"
        ? [...equipesItens, geralItem]
        : [geralItem, ...equipesItens];

      for (const { label, result } of resultsList) {
        const pageH  = 210;
        const margin = 15;
        if (y > pageH - margin - 40) {
          doc.addPage();
          y = 15;
        }

        doc.setFontSize(11);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(30);
        doc.text(
          `${label} — Nota Final: ${result.notaFinal.toFixed(2).replace(".", ",")}  |  Desempate: ${formatDesempate(result.desempate)} / 1000`,
          14,
          y
        );
        y += 4;

        const rows = result.indicadores
          .filter(ind => indicadorFiltro === "todos" || ind.indicador === indicadorFiltro)
          .map(ind => ({
            indicador:   ind.indicador,
            peso:        String(ind.peso),
            numerador:   fmtNum(ind.numerador),
            denominador: fmtNum(ind.denominador),
            porcentagem: `${ind.porcentagem.toFixed(2)}%`,
            conceito:    CONCEITO_LABELS[ind.conceito],
            nota:        NOTA_SCORE[ind.conceito],
            axb:         ind.notaFinal.toFixed(2).replace(".", ","),
          }));

        autoTable(doc, {
          startY: y,
          columns: [
            { header: "Indicador (A)",  dataKey: "indicador" },
            { header: "Peso (B)",       dataKey: "peso" },
            { header: "Numerador",      dataKey: "numerador" },
            { header: "Denominador",    dataKey: "denominador" },
            { header: "% Obtido",       dataKey: "porcentagem" },
            { header: "Conceito",       dataKey: "conceito" },
            { header: "Nota",           dataKey: "nota" },
            { header: "A × B",          dataKey: "axb" },
          ],
          body: rows,
          theme: "grid",
          headStyles: {
            fillColor: [245, 245, 245],
            textColor: [30, 30, 30],
            fontStyle: "bold",
            fontSize: 8,
            halign: "center",
          },
          bodyStyles: { fontSize: 8, halign: "center" },
          columnStyles: { 0: { halign: "left" } },
          showHead: "everyPage",
          margin: { left: 14, right: 14 },
          alternateRowStyles: { fillColor: [250, 250, 250] },
          styles: { overflow: "linebreak", cellPadding: 2 },
          didParseCell: (data: any) => {
            if (data.section === "body" && data.column.dataKey === "conceito") {
              const c = data.cell.raw as string;
              if (c === "Ótimo")           data.cell.styles.textColor = [29, 78, 216];
              else if (c === "Bom")        data.cell.styles.textColor = [4, 120, 87];
              else if (c === "Suficiente") data.cell.styles.textColor = [180, 83, 9];
              else if (c === "Regular")    data.cell.styles.textColor = [185, 28, 28];
            }
          },
        });

        y = (doc as any).lastAutoTable.finalY + 8;
      }

      doc.save(`resultado-final${slugUnidade(equipe)}-${new Date().toISOString().split("T")[0]}.pdf`);
      toast.success("PDF gerado com sucesso!");
    } catch (error) {
      console.error("Erro ao gerar PDF:", error);
      toast.error("Erro ao gerar PDF");
    }
  };

  const periodoMeses = mesesFiltro && mesesFiltro.length > 0 ? mesesFiltro.length : 4;

  return (
    <PeriodoMesesContext.Provider value={periodoMeses}>
    <div className="space-y-8">
      {/* Filtros */}
      <div className="flex flex-wrap lg:flex-nowrap items-center gap-3 p-4 bg-card border-2 shadow-xl rounded-xl">
        <div className="flex items-center gap-2 shrink-0">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium text-muted-foreground">Filtros:</span>
        </div>
        <Select value={equipe} onValueChange={onEquipeChange}>
          <SelectTrigger className="w-full sm:w-[220px] lg:w-auto lg:flex-1 lg:min-w-0 h-9">
            <SelectValue placeholder="Selecione a equipe" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as Equipes</SelectItem>
            {equipeOptions.map((eq) => (
              <SelectItem key={eq} value={eq}>{eq}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={quadrimestre} onValueChange={(v) => onQuadrimestreChange(v as Quadrimestre)}>
          <SelectTrigger className="w-full sm:w-[220px] lg:w-auto lg:flex-1 lg:min-w-0 h-9">
            <SelectValue placeholder="Selecione o quadrimestre" />
          </SelectTrigger>
          <SelectContent>
            {QUADRIMESTRE_OPTIONS_SEM_TODOS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {onMesesFiltroChange && mesesOptions.length > 0 && (
          <MesReferenciaMultiSelect
            value={mesesFiltro}
            options={mesesOptions}
            onChange={onMesesFiltroChange}
            className="w-full sm:w-[200px] lg:w-auto lg:flex-1 lg:min-w-0"
          />
        )}
        <Select value={indicadorFiltro} onValueChange={setIndicadorFiltro}>
          <SelectTrigger className="w-full sm:w-[220px] lg:w-auto lg:flex-1 lg:min-w-0 h-9">
            <SelectValue placeholder="Selecione o indicador" />
          </SelectTrigger>
          <SelectContent>
            {INDICADOR_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-2 ml-auto shrink-0">
          <Button variant="outline" size="sm" onClick={handleGeneratePDF} className="h-9 gap-2">
            <FileDown className="h-4 w-4" />
            Gerar PDF
          </Button>
        </div>
      </div>

      {/* Ranking das Equipes */}
      <section className="overflow-hidden rounded-lg border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-primary/5 px-4 py-2.5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
            <Trophy className="h-4 w-4 text-warning" />
            Ranking das Equipes
          </h2>
          <p className="text-[10px] text-muted-foreground">Ordenado pela Nota Final · desempate por pontuação</p>
        </div>

        <div className="border-b px-4 py-3">
          <div {...propsClique(geral.equipe)} className="flex cursor-pointer items-center justify-between gap-4 rounded-md border border-primary/25 bg-primary/5 px-4 py-2.5 transition-all hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <div>
              <p className="text-[10px] font-bold uppercase text-primary">Resultado Geral</p>
              <p className="text-xs text-muted-foreground">Consolidado das equipes</p>
            </div>
            <div className="text-right">
              <p className={`text-2xl font-bold leading-none ${getNotaFinalColor(geral.notaFinal)}`}>
                {geral.notaFinal.toFixed(2).replace(".", ",")}
              </p>
              <p className="mt-1 text-[10px] text-muted-foreground">{formatDesempate(geral.desempate)} / 1000</p>
            </div>
          </div>
        </div>

        {podiumEquipes.length > 0 && (
          <div className="overflow-x-auto px-4 pt-5">
            <div className="mx-auto flex min-w-[980px] items-end gap-1.5">
              {podiumEquipes.map(({ equipe: eq, rank }) => {
                const conceito = getConceitoFinal(eq.notaFinal);
                const medal = rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : null;
                const cardClass = rank === 1
                  ? "border-warning/70 shadow-md"
                  : rank === 2
                    ? "border-muted shadow-sm"
                    : rank === 3
                      ? "border-orange-300 shadow-sm"
                      : "border-border";
                const podiumHeight = rank === 1 ? "h-28" : rank === 2 ? "h-24" : rank === 3 ? "h-20" : "h-16";

                return (
                  <div key={eq.equipe} className="flex min-w-0 flex-1 flex-col">
                    <div {...propsClique(eq.equipe)} className={`min-h-[138px] cursor-pointer rounded-md border bg-card px-3 py-3 text-center transition-all hover:-translate-y-1 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${cardClass}`}>
                      <div className="mb-1 flex h-7 items-center justify-center">
                        {medal ? <span className="text-xl leading-none">{medal}</span> : <span className="h-6 w-6 rounded-full bg-muted/30" />}
                      </div>
                      <p className="line-clamp-2 min-h-8 text-[10px] font-bold leading-4 text-foreground" title={eq.equipe}>{eq.equipe}</p>
                      <p className={`mt-1 text-xl font-bold leading-none ${getNotaFinalColor(eq.notaFinal)}`}>{eq.notaFinal.toFixed(2).replace(".", ",")}</p>
                      <p className="mt-1 text-[9px] text-muted-foreground">de 10,00</p>
                      <p className="mt-1 text-[10px] font-semibold text-primary">{formatDesempate(eq.desempate)} <span className="font-normal text-muted-foreground">/ 1000</span></p>
                      <Badge variant="outline" className={`mt-1 h-5 px-1.5 text-[9px] ${CONCEITO_COLORS[conceito]}`}>{CONCEITO_LABELS[conceito]}</Badge>
                    </div>
                    <div className={`mt-1 flex ${podiumHeight} items-center justify-center rounded-t-md bg-primary/80 text-2xl font-bold text-primary-foreground`}>
                      {rank}º
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 border-t p-4 sm:grid-cols-2 xl:grid-cols-5">
          {sortedEquipes.map((eq, idx) => {
            const rank = rankDe(eq, idx + 1);
            const conceito = getConceitoFinal(eq.notaFinal);
            const medal = rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : null;
            return (
              <div key={eq.equipe} {...propsClique(eq.equipe)} className="cursor-pointer rounded-md border bg-card p-3 transition-all hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <div className="flex min-h-8 items-start gap-2">
                  <span className="shrink-0 text-xs font-bold text-muted-foreground">{medal ?? `${rank}º`}</span>
                  <p className="line-clamp-2 text-[10px] font-bold leading-4 text-foreground" title={eq.equipe}>{eq.equipe}</p>
                </div>
                <Badge variant="outline" className={`mt-1 h-5 px-1.5 text-[9px] ${CONCEITO_COLORS[conceito]}`}>{CONCEITO_LABELS[conceito]}</Badge>
                <div className="mt-2 text-center">
                  <p className={`text-2xl font-bold leading-none ${getNotaFinalColor(eq.notaFinal)}`}>{eq.notaFinal.toFixed(2).replace(".", ",")}</p>
                  <p className="mt-1 text-[9px] text-muted-foreground">de 10,00</p>
                </div>
                <Progress value={Math.min(100, Math.max(0, eq.notaFinal * 10))} className="mt-2 h-1 bg-muted/30" />
                <p className="mt-2 text-center text-[10px] font-semibold text-primary">{formatDesempate(eq.desempate)} <span className="font-normal text-muted-foreground">/ 1000</span></p>
                <p className="text-center text-[9px] text-muted-foreground">Pontuação de desempate</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Conteúdo principal */}
      {indicadorFiltro !== "todos" ? (
        <IndicadorComparativo
          indicadorNome={indicadorFiltro}
          geral={geral}
          porEquipe={sortedEquipes}
          todasEquipes={todasEquipes}
          showMeses={showMeses}
          geralPorUltimo={equipeSelecionada}
        />
      ) : (
        <>
          {!equipeSelecionada && <ResultTable id={idTabelaEquipe(geral.equipe)} destaque={destaqueEquipe === geral.equipe} result={geral} title="Resultado Geral" showMeses={showMeses} />}
          <div className="space-y-6">
            <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <Award className="h-5 w-5" />
              Resultado por Equipe
            </h2>
            {sortedEquipes.map((eq) => (
              <ResultTable key={eq.equipe} id={idTabelaEquipe(eq.equipe)} destaque={destaqueEquipe === eq.equipe} result={eq} title={eq.equipe} showMeses={showMeses} />
            ))}
          </div>
          {equipeSelecionada && (
            <ResultTable id={idTabelaEquipe(geral.equipe)} destaque={destaqueEquipe === geral.equipe} result={geral} title="Resultado Geral do Município (comparativo)" showMeses={showMeses} />
          )}
        </>
      )}

      {/* Legendas */}
      <div className="gap-2 text-sm flex items-center justify-center flex-wrap">
        <span className="font-medium text-muted-foreground">Conceito no Indicador:</span>
        <div className="flex items-center gap-1 px-3 py-1.5 rounded border border-red-200 bg-red-50">
          <span className="text-red-700 font-medium">Regular</span><span className="text-red-600 text-xs">= 0,25</span>
        </div>
        <div className="flex items-center gap-1 px-3 py-1.5 rounded border border-amber-200 bg-amber-50">
          <span className="text-amber-700 font-medium">Suficiente</span><span className="text-amber-600 text-xs">= 0,50</span>
        </div>
        <div className="flex items-center gap-1 px-3 py-1.5 rounded border border-emerald-200 bg-emerald-50">
          <span className="text-emerald-700 font-medium">Bom</span><span className="text-emerald-600 text-xs">= 0,75</span>
        </div>
        <div className="flex items-center gap-1 px-3 py-1.5 rounded border border-blue-200 bg-blue-50">
          <span className="text-blue-700 font-medium">Ótimo</span><span className="text-blue-600 text-xs">= 1,00</span>
        </div>
        {showMeses && (
          <span className="text-muted-foreground text-xs ml-2">· Clique na linha para expandir detalhes</span>
        )}
      </div>

      <div className="gap-2 text-sm flex items-center justify-center flex-wrap">
        <span className="font-medium text-muted-foreground">Nota Final:</span>
        <div className="flex items-center gap-1 px-3 py-1.5 rounded border border-red-200 bg-red-50">
          <span className="text-red-700 font-medium">Regular</span><span className="text-red-600 text-xs">≥ 2,5</span>
        </div>
        <div className="flex items-center gap-1 px-3 py-1.5 rounded border border-amber-200 bg-amber-50">
          <span className="text-amber-700 font-medium">Suficiente</span><span className="text-amber-600 text-xs">2,6 a 4,9</span>
        </div>
        <div className="flex items-center gap-1 px-3 py-1.5 rounded border border-emerald-200 bg-emerald-50">
          <span className="text-emerald-700 font-medium">Bom</span><span className="text-emerald-600 text-xs">5 a 7,5</span>
        </div>
        <div className="flex items-center gap-1 px-3 py-1.5 rounded border border-blue-200 bg-blue-50">
          <span className="text-blue-700 font-medium">Ótimo</span><span className="text-blue-600 text-xs">&gt; 7,5</span>
        </div>
      </div>
    </div>
    </PeriodoMesesContext.Provider>
  );
};
