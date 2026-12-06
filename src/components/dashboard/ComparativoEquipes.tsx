import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Users2, CalendarDays, Trophy } from "lucide-react";
import { FonteBadge } from "@/components/dashboard/FonteBadge";
import { buildSimRow } from "@/components/dashboard/PendenciasReportButton";
import { Conceito, EquipeResult, IndicadorResult, conceitoPorIndicador } from "@/hooks/useResultadoFinal";
import { Quadrimestre } from "@/hooks/useQuadrimesterFilter";
import { META_THRESHOLDS } from "@/lib/metaThresholds";
import {
  VisaoEquipes, mesesDoQuadrimestre, mesesDecorridosDoQuadrimestre, ehMesAtual, rotuloQuadrimestre,
} from "@/lib/visaoEquipes";

// ── Seletor (vai dentro da barra de filtros da aba) ──────────────────────────
export const VisaoEquipesSelect = ({
  value, onChange, quad,
}: { value: VisaoEquipes; onChange: (v: VisaoEquipes) => void; quad: Quadrimestre }) => {
  const meses = mesesDecorridosDoQuadrimestre(quad);
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        className={`w-[230px] h-9 shrink-0 ${value !== "padrao" ? "border-violet-400 bg-violet-50 text-violet-800 font-medium" : ""}`}
      >
        <SelectValue placeholder="Visão por equipe" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="padrao">Visão padrão (cards)</SelectItem>
        <SelectItem value="quad">Por equipe — média do quadrimestre</SelectItem>
        {meses.map((m) => (
          <SelectItem key={m} value={m}>Por equipe — só {m}{ehMesAtual(m) ? " (atual)" : ""}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

// ── Estilos por conceito ─────────────────────────────────────────────────────
const CONCEITO_LABEL: Record<Conceito, string> = {
  otimo: "Ótimo", bom: "Bom", suficiente: "Suficiente", regular: "Regular", none: "Sem dados",
};
const CONCEITO_BADGE: Record<Conceito, string> = {
  otimo: "bg-blue-100 text-blue-700 border-blue-200",
  bom: "bg-emerald-100 text-emerald-700 border-emerald-200",
  suficiente: "bg-amber-100 text-amber-700 border-amber-200",
  regular: "bg-red-100 text-red-700 border-red-200",
  none: "bg-muted text-muted-foreground border-border",
};
const CONCEITO_TEXTO: Record<Conceito, string> = {
  otimo: "text-blue-700", bom: "text-emerald-700", suficiente: "text-amber-700", regular: "text-red-700", none: "text-muted-foreground",
};
const CONCEITO_BORDA: Record<Conceito, string> = {
  otimo: "border-l-blue-500", bom: "border-l-emerald-500", suficiente: "border-l-amber-500", regular: "border-l-red-500", none: "border-l-muted-foreground/30",
};
const CONCEITO_TILE: Record<Conceito, string> = {
  otimo: "bg-blue-50 border-blue-200", bom: "bg-emerald-50 border-emerald-200", suficiente: "bg-amber-50 border-amber-200",
  regular: "bg-red-50 border-red-200", none: "bg-muted/40 border-border",
};
const ORDEM: Record<Conceito, number> = { otimo: 0, bom: 1, suficiente: 2, regular: 3, none: 4 };

const CODIGO: Record<string, string> = {
  "1ª Consulta Odontológica": "B1", "Tratamento Concluído": "B2", "Taxa de Exodontias": "B3",
  "Escovação Supervisionada": "B4", "Proced. Odont. Preventivos": "B5", "Trat. Restaurador Atraumático": "B6",
};
const FAIXAS: Record<string, string> = {
  "Taxa de Exodontias": "Ótimo ≥ 3% e < 10% · Bom < 12% (menor é melhor)",
  "Proced. Odont. Preventivos": "Ótimo ≥ 65% e ≤ 85% · Bom ≥ 55%",
};

const decimais = (indicador: string) => (["1ª Consulta Odontológica", "Escovação Supervisionada"].includes(indicador) ? 2 : 1);
const fmtPct = (v: number, d: number) => `${v.toFixed(d).replace(".", ",")}%`;
const fmtN = (v: number) => Math.round(v).toLocaleString("pt-BR");

interface Linha {
  equipe: string;
  ind: IndicadorResult;
  pct: number;
  conceito: Conceito;
  num: number;
  den: number;
  fonte?: "oficial" | "preliminar";
}

// ── Componente principal ──────────────────────────────────────────────────────
export const ComparativoEquipes = ({
  indicador, resultado, visao, quad, destaque = [],
}: {
  indicador: string;
  resultado: { geral: EquipeResult; porEquipe: EquipeResult[] } | null;
  visao: VisaoEquipes;
  quad: Quadrimestre;
  /** equipes marcadas no filtro da aba: ganham destaque */
  destaque?: string[];
}) => {
  const modoMes = visao !== "quad" && visao !== "padrao";
  const d = decimais(indicador);
  const menorMelhor = indicador === "Taxa de Exodontias";
  const mesesQuad = mesesDoQuadrimestre(quad);
  const th = META_THRESHOLDS[indicador];
  // Pill de faixa escolhida (null = todas as equipes)
  const [filtroConceito, setFiltroConceito] = useState<Conceito | null>(null);
  const faixas = FAIXAS[indicador] ?? (th ? `Ótimo ${th.labelOtimo} · Bom ${th.labelBom}` : "");

  if (!resultado) {
    return <Card className="mb-8"><CardContent className="p-6 text-sm text-muted-foreground">Carregando dados das equipes…</CardContent></Card>;
  }

  const montaLinha = (equipe: string, r: EquipeResult): Linha | null => {
    const ind = r.indicadores.find((i) => i.indicador === indicador);
    if (!ind) return null;
    if (!modoMes) {
      return { equipe, ind, pct: ind.porcentagem, conceito: ind.conceito, num: ind.numerador, den: ind.denominador, fonte: ind.fonte };
    }
    const m = ind.mesesDetalhe.find((x) => x.mes === visao);
    const den = m?.denominador ?? 0;
    const pct = den > 0 ? m!.porcentagem : 0;
    return {
      equipe, ind, pct, num: m?.numerador ?? 0, den, fonte: m?.fonte,
      conceito: den > 0 ? conceitoPorIndicador(indicador, pct) : "none",
    };
  };

  const geral = montaLinha("Município (geral)", resultado.geral);
  const linhas = resultado.porEquipe
    .map((r) => montaLinha(r.equipe, r))
    .filter((l): l is Linha => !!l)
    .sort((a, b) => {
      const c = ORDEM[a.conceito] - ORDEM[b.conceito];
      if (c !== 0) return c;
      return menorMelhor ? a.pct - b.pct : b.pct - a.pct;
    });

  const contagem = (["otimo", "bom", "suficiente", "regular", "none"] as Conceito[])
    .map((c) => ({ c, n: linhas.filter((l) => l.conceito === c).length }))
    .filter((x) => x.n > 0);

  // Se a faixa escolhida ficou sem equipes (ex.: trocou de mês), volta para "Todas".
  const faixaAtiva = filtroConceito && contagem.some((x) => x.c === filtroConceito) ? filtroConceito : null;
  const linhasVisiveis = linhas
    .map((l, i) => ({ l, rank: i + 1 }))
    .filter(({ l }) => !faixaAtiva || l.conceito === faixaAtiva);

  const ehDestaque = (eq: string) => destaque.some((x) => x.replace(/^ESF\b/i, "ESB").trim() === eq);

  const tilesMeses = (ind: IndicadorResult) => (
    <div className="grid grid-cols-4 gap-1.5 mt-3">
      {mesesQuad.map((rot) => {
        const m = ind.mesesDetalhe.find((x) => x.mes === rot);
        const atual = ehMesAtual(rot);
        if (!m) {
          return (
            <div key={rot} className="rounded-md border border-dashed px-1 py-1.5 text-center text-muted-foreground/70">
              <div className="text-[10px] font-semibold uppercase">{rot.split("/")[0]}</div>
              <div className="text-xs mt-1">—</div>
              <div className="text-[9px]">a ocorrer</div>
            </div>
          );
        }
        const c = m.denominador > 0 ? conceitoPorIndicador(indicador, m.porcentagem) : "none";
        return (
          <div key={rot} className={`rounded-md border px-1 py-1.5 text-center ${CONCEITO_TILE[c]} ${atual ? "ring-2 ring-violet-400" : ""}`}>
            <div className="text-[10px] font-semibold uppercase text-muted-foreground">{rot.split("/")[0]}</div>
            <div className="text-sm font-bold leading-tight tabular-nums">{fmtN(m.numerador)}</div>
            <div className="text-[10px] text-muted-foreground leading-tight tabular-nums">de {fmtN(m.denominador)}</div>
            <div className={`text-[11px] font-semibold tabular-nums ${CONCEITO_TEXTO[c]}`}>
              {m.denominador > 0 ? fmtPct(m.porcentagem, d) : "—"}
            </div>
            {atual && <div className="text-[9px] font-medium text-violet-700">em andamento</div>}
          </div>
        );
      })}
    </div>
  );

  const proximaFaixa = (l: Linha) => {
    if (modoMes) return null;
    if (l.conceito === "otimo") return <p className="mt-2 text-xs font-semibold text-blue-700">✓ No Ótimo</p>;
    const row = buildSimRow(l.ind);
    if (!row.pendente || !row.mesCorrente) return null;
    return (
      <p className="mt-2 text-xs text-red-700">
        <span className="font-semibold">Para {row.proximo.split(" (")[0]}:</span> {row.faltamCurto} neste mês
      </p>
    );
  };

  const card = (l: Linha, rank: number | null) => (
    <Card
      key={l.equipe}
      className={`border-0 border-l-4 shadow-md transition-all hover:shadow-lg ${CONCEITO_BORDA[l.conceito]} ${rank === null ? "bg-gradient-to-br from-slate-100 to-white" : ""} ${rank !== null && ehDestaque(l.equipe) ? "ring-2 ring-primary" : ""}`}
    >
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {rank === null
              ? <Trophy className="h-4 w-4 text-slate-500 shrink-0" />
              : <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-bold">{rank}</span>}
            <span className="font-semibold text-sm truncate" title={l.equipe}>{l.equipe}</span>
          </div>
          <Badge variant="outline" className={`${CONCEITO_BADGE[l.conceito]} text-[11px] shrink-0`}>{CONCEITO_LABEL[l.conceito]}</Badge>
        </div>

        <div className="mt-3 flex items-end justify-between gap-2">
          <div>
            <div className={`text-3xl font-bold tabular-nums leading-none ${CONCEITO_TEXTO[l.conceito]}`}>
              {l.den > 0 || (!modoMes && l.ind.mesesDetalhe.some((m) => m.denominador > 0)) ? fmtPct(l.pct, d) : "—"}
            </div>
            <div className="mt-1 text-[11px] text-muted-foreground">
              {modoMes ? `no mês ${visao}` : "média do quadrimestre"}
            </div>
          </div>
          <div className="text-right">
            <div className="text-sm font-semibold tabular-nums">{fmtN(l.num)}</div>
            <div className="text-[11px] text-muted-foreground tabular-nums">de {fmtN(l.den)}</div>
            {!modoMes && <div className="text-[10px] text-muted-foreground">total no quadrimestre</div>}
            {l.fonte && <FonteBadge fonte={l.fonte} className="mt-1" />}
          </div>
        </div>

        {!modoMes && tilesMeses(l.ind)}
        {proximaFaixa(l)}
      </CardContent>
    </Card>
  );

  return (
    <div className="mb-8 space-y-4">
      <div className="rounded-xl border bg-gradient-to-r from-violet-50 to-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          {modoMes ? <CalendarDays className="h-5 w-5 text-violet-600" /> : <Users2 className="h-5 w-5 text-violet-600" />}
          <h2 className="text-lg font-semibold">
            {CODIGO[indicador]} — {indicador}: por equipe
          </h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {rotuloQuadrimestre(quad)} · {modoMes ? `somente ${visao}` : "média dos percentuais mensais (mesmo cálculo do Resultado Final)"}
          {faixas && <> · <span className="whitespace-nowrap">{faixas}</span></>}
        </p>
        {contagem.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filtrar equipes por faixa">
            <button
              type="button"
              onClick={() => setFiltroConceito(null)}
              aria-pressed={!faixaAtiva}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                !faixaAtiva
                  ? "bg-violet-600 border-violet-600 text-white shadow-sm"
                  : "bg-background border-border text-muted-foreground hover:bg-muted"
              }`}
            >
              Todas: {linhas.length}
            </button>
            {contagem.map(({ c, n }) => {
              const ativo = faixaAtiva === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setFiltroConceito(ativo ? null : c)}
                  aria-pressed={ativo}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition-all ${CONCEITO_BADGE[c]} ${
                    ativo ? "ring-2 ring-offset-1 ring-current shadow-sm scale-105" : faixaAtiva ? "opacity-50 hover:opacity-100" : "hover:shadow-sm"
                  }`}
                >
                  {CONCEITO_LABEL[c]}: {n} equipe{n > 1 ? "s" : ""}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
        {geral && !faixaAtiva && card(geral, null)}
        {linhasVisiveis.map(({ l, rank }) => card(l, rank))}
      </div>
    </div>
  );
};
