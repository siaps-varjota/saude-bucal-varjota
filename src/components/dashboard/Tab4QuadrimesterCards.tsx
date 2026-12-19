import { Card, CardContent } from "@/components/ui/card";
import { Tab4Patient } from "@/hooks/useTab4Data";
import { CalendarDays, Target } from "lucide-react";
import { isValid, getMonth, getYear, format } from "date-fns";
import { parse } from "@/lib/fastParse";
import { FonteBadge } from "@/components/dashboard/FonteBadge";
import { OficialData, makeOficialKey, normalizeMes } from "@/hooks/useOficialData";
import { FonteDado } from "@/hooks/useOficialMerge";
import { DadosEscovacao, escovacaoDoMes } from "@/lib/escovacao";
import { calcFaltamMediaMensal, calcFaltamPar } from "@/lib/metaThresholds";

interface Tab4QuadrimesterCardsProps {
  patients: Tab4Patient[];
  totalPatients: number;
  quadrimestres?: string[];
  equipe?: string;
  oficialData?: OficialData;
  /** Aba ESCOVAÇÃO (numerador mensal por equipe). Sem ela, conta pelas datas da B4 LISTA. */
  escovacao?: DadosEscovacao;
  /** Equipes filtradas (vazio = todas). */
  equipes?: string[];
}

const parseConsultaDate = (consulta: string): Date | null => {
  if (!consulta || consulta === "-" || consulta.trim() === "") return null;
  const formats = ["dd/MM/yyyy", "d/MM/yyyy", "dd/M/yyyy", "d/M/yyyy", "MM/yyyy", "yyyy-MM-dd"];
  for (const fmt of formats) {
    try {
      const parsed = parse(consulta.trim(), fmt, new Date());
      if (isValid(parsed)) return parsed;
    } catch { continue; }
  }
  return null;
};

type ScoreCategory = "regular" | "suficiente" | "bom" | "otimo" | "none";

const getScoreCategory = (percentage: number, total: number): ScoreCategory => {
  if (total === 0) return "none";
  if (percentage <= 0.25) return "regular";
  if (percentage <= 0.5)  return "suficiente";
  if (percentage <= 1)    return "bom";
  return "otimo";
};

const getScoreStyles = (category: ScoreCategory) => {
  switch (category) {
    case "regular":    return { bg: "bg-gradient-to-br from-red-100 to-red-50 border-l-4 border-l-red-500",             icon: "text-red-600",     label: "text-red-700",     count: "text-red-700"     };
    case "suficiente": return { bg: "bg-gradient-to-br from-amber-100 to-amber-50 border-l-4 border-l-amber-500",       icon: "text-amber-600",   label: "text-amber-700",   count: "text-amber-700"   };
    case "bom":        return { bg: "bg-gradient-to-br from-emerald-100 to-emerald-50 border-l-4 border-l-emerald-500", icon: "text-emerald-600", label: "text-emerald-700", count: "text-emerald-700" };
    case "otimo":      return { bg: "bg-gradient-to-br from-blue-100 to-blue-50 border-l-4 border-l-blue-500",           icon: "text-blue-600",    label: "text-blue-700",    count: "text-blue-700"    };
    default:           return { bg: "bg-muted/30", icon: "text-muted-foreground", label: "text-muted-foreground", count: "text-muted-foreground" };
  }
};

const getQuadrimesterForMonth = (month: number): number => {
  if (month <= 3) return 1;
  if (month <= 7) return 2;
  return 3;
};

const getQuadrimesterLabel  = (quadNum: number, year: number): string => `${quadNum}º Quad/${year}`;
const getQuadrimesterMonths = (quadNum: number): number[] => {
  switch (quadNum) {
    case 1: return [0, 1, 2, 3];
    case 2: return [4, 5, 6, 7];
    case 3: return [8, 9, 10, 11];
    default: return [];
  }
};

export const Tab4QuadrimesterCards = ({
  patients,
  totalPatients,
  quadrimestres = [],
  equipe = "all",
  oficialData,
  escovacao,
  equipes = [],
}: Tab4QuadrimesterCardsProps) => {
  const now          = new Date();
  const currentMonth = getMonth(now);
  const currentYear  = getYear(now);
  const currentQuad  = getQuadrimesterForMonth(currentMonth);

  // Gera 2 últimos quadrimestres
  const quadrimesters: { label: string; months: number[]; year: number; quadKey: string }[] = [];
  let quad = currentQuad;
  let year = currentYear;
  for (let i = 0; i < 2; i++) {
    quadrimesters.push({
      label:   getQuadrimesterLabel(quad, year),
      months:  getQuadrimesterMonths(quad),
      year,
      quadKey: `Q${quad}-${year}`,
    });
    quad--;
    if (quad < 1) { quad = 3; year--; }
  }
  quadrimesters.reverse();

  // Para cada quadrimestre, agrega meses com merge oficial
  const quadCounts = quadrimesters.map(q => {
    let totalNum          = 0;
    let totalDen          = 0;
    let todosMesesOficiais = true;
    let monthsWithData    = 0;
    let somaPctMensal     = 0;
    let mesesComPct       = 0;
    const mesesLista: { num: number; den: number }[] = [];

    q.months.forEach(m => {
      const inPast = q.year < currentYear || (q.year === currentYear && m <= currentMonth);
      if (!inPast) return;
      monthsWithData++;

      const monthDate = new Date(q.year, m, 1);
      const mmyyyy    = format(monthDate, "MM/yyyy");
      const mesNorm   = normalizeMes(mmyyyy) ?? mmyyyy;
      const ofRow     = oficialData?.index.get(makeOficialKey(mesNorm, equipe));
      const isOficial = !!ofRow;

      let mesNum = 0;
      let mesDen = 0;

      if (isOficial) {
        mesNum = ofRow!.numB4;
        mesDen = ofRow!.denB4;
      } else {
        // Preliminar: aba ESCOVAÇÃO quando o mês tem coluna nela; senão, datas da B4 LISTA
        mesNum = escovacaoDoMes(escovacao, mmyyyy, equipes) ?? patients.filter(p => {
          const d = parseConsultaDate(p.primeiraConsulta);
          return d && getYear(d) === q.year && getMonth(d) === m;
        }).length;
        mesDen = totalPatients;
        todosMesesOficiais = false;
      }

      totalNum += mesNum;
      totalDen += mesDen;
      mesesLista.push({ num: mesNum, den: mesDen });
      if (mesDen > 0) {
        somaPctMensal += (mesNum / mesDen) * 100;
        mesesComPct++;
      }
    });

    if (monthsWithData === 0) monthsWithData = 1;

    // Denominador representativo para meta = média dos denominadores mensais
    const denRep    = monthsWithData > 0 ? Math.round(totalDen / monthsWithData) : totalPatients;
    const average   = totalNum / monthsWithData;
    const fonte: FonteDado = todosMesesOficiais ? "oficial" : "preliminar";

    // Percentual do período = média dos percentuais mensais
    const percentage = mesesComPct > 0 ? somaPctMensal / mesesComPct : 0;

    return { ...q, total: totalNum, den: totalDen, denRep, average, percentage, monthsWithData, mesesLista, fonte };
  });

  const visibleCards = quadrimestres.length > 0
    ? quadCounts.filter(q => quadrimestres.includes(q.quadKey))
    : quadCounts;

  // Meta baseada no quadrimestre atual (último visível)
  const currentQuadData  = visibleCards[visibleCards.length - 1];
  const mesesComDados    = currentQuadData?.monthsWithData ?? 1;
  const denRepresentativo = currentQuadData?.denRep ?? totalPatients;
  const denominadorMeta  = denRepresentativo * 4; // ×4 meses do quadrimestre

  const metaBom   = Math.ceil(denominadorMeta * 0.005) + 1;
  const metaOtimo = Math.ceil(denominadorMeta * 0.01)  + 1;
  const mediaMensalBom   = metaBom   / 4;
  const mediaMensalOtimo = metaOtimo / 4;

  const totalAtual   = currentQuadData?.total ?? 0;
  // "Faltam" pela regra do percentual médio mensal (soma no último mês com dado)
  const parB4 = calcFaltamPar(
    currentQuadData?.mesesLista ?? [], 0.005, 0.01, 1, 0,
    Math.max(0, metaBom - totalAtual), Math.max(0, metaOtimo - totalAtual),
  );
  const faltamBom    = parB4.bom;
  const faltamOtimo  = parB4.otimo;
  const atingiuBom   = faltamBom   === 0;
  const atingiuOtimo = faltamOtimo === 0;
  const fonteMeta    = currentQuadData?.fonte ?? "preliminar";
  const semanasRestantes = Math.max(0, (4 - mesesComDados)) * 4.33;
  const fmtSemanal = (faltam: number) =>
    semanasRestantes > 0 ? (faltam / semanasRestantes).toFixed(1) : "—";

  const metaCard = (
    <Card className="border-0 shadow-md bg-gradient-to-br from-purple-100 to-purple-50 border-l-4 border-l-purple-500 h-full col-span-2 transition-all hover:shadow-xl hover:-translate-y-0.5">
      <CardContent className="p-4 flex flex-col justify-center h-full">
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <Target className="h-4 w-4 text-purple-600" />
          <span className="text-sm font-medium text-purple-700">Meta do Quadrimestre</span>
          <span className="text-xs text-muted-foreground ml-1">de {denominadorMeta}</span>
          <FonteBadge fonte={fonteMeta} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="border-r pr-4">
            <p className="text-xs font-semibold text-emerald-700 mb-1">Bom (&gt; 0,5%)</p>
            <p className="text-2xl font-bold text-emerald-700">{metaBom} escov.</p>
            <p className="text-xs text-muted-foreground">Média/mês: {mediaMensalBom.toFixed(1)}</p>
            <p className="text-xs text-muted-foreground">Média/semana: {(mediaMensalBom / 4.33).toFixed(1)}</p>
            {atingiuBom
              ? <p className="text-xs font-semibold text-emerald-600 mt-1">✓ Meta atingida!</p>
              : <>
                  <p className="text-xs font-semibold text-red-600 mt-1">Faltam: {faltamBom} escov.</p>
                  <p className="text-xs text-red-600">Média/semana: {fmtSemanal(faltamBom)}</p>
                </>
            }
          </div>
          <div>
            <p className="text-xs font-semibold text-blue-700 mb-1">Ótimo (&gt; 1%)</p>
            <p className="text-2xl font-bold text-blue-700">{metaOtimo} escov.</p>
            <p className="text-xs text-muted-foreground">Média/mês: {mediaMensalOtimo.toFixed(1)}</p>
            <p className="text-xs text-muted-foreground">Média/semana: {(mediaMensalOtimo / 4.33).toFixed(1)}</p>
            {atingiuOtimo
              ? <p className="text-xs font-semibold text-emerald-600 mt-1">✓ Meta atingida!</p>
              : <>
                  <p className="text-xs font-semibold text-red-600 mt-1">Faltam: {faltamOtimo} escov.</p>
                  <p className="text-xs text-red-600">Média/semana: {fmtSemanal(faltamOtimo)}</p>
                </>
            }
          </div>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <>
      {visibleCards.map(q => {
        const percentage = q.percentage;
        const category   = getScoreCategory(percentage, q.total);
        const styles     = getScoreStyles(category);
        return (
          <Card key={q.label} className={`border-0 shadow-md transition-all hover:shadow-lg hover:-translate-y-0.5 h-full ${styles.bg}`}>
            <CardContent className="p-4 flex flex-col justify-center h-full">
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <CalendarDays className={`h-4 w-4 ${styles.icon}`} />
                <span className={`text-sm font-medium ${styles.label}`}>{q.label}</span>
                <FonteBadge fonte={q.fonte} />
              </div>
              <p className={`text-3xl font-bold ${styles.count}`}>{q.total}</p>
              <p className="text-xs text-muted-foreground mt-1">de {q.den > 0 ? q.den : q.denRep * q.monthsWithData}</p>
              <p className="text-xs text-muted-foreground mt-1">Média/mês: {q.average.toFixed(1)}</p>
              <p className="text-xs text-muted-foreground">Média/semana: {(q.average / 4.33).toFixed(1)}</p>
              <p className={`text-xs mt-0.5 ${styles.label}`}>{percentage.toFixed(1)}%</p>
            </CardContent>
          </Card>
        );
      })}
      {metaCard}
    </>
  );
};
