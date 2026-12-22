import { useOficialData } from "@/hooks/useOficialData";
import { useDataAtualizacao } from "@/hooks/useDataAtualizacao";
import { OficialData } from "@/hooks/useOficialData";
import { useState, useMemo, useEffect } from "react";
import { isValid } from "date-fns";
import { parse } from "@/lib/fastParse";
import { extractMesesFromDates, extractMesesFromMesAno } from "@/lib/mesReferenciaUtils";
import { usePatientData } from "@/hooks/usePatientData";
import { useTratamentoData } from "@/hooks/useTratamentoData";
import { useTab3Data } from "@/hooks/useTab3Data";
import { useTab4Data } from "@/hooks/useTab4Data";
import { useTab5Data } from "@/hooks/useTab5Data";
import { useTab6Data } from "@/hooks/useTab6Data";
import { useFilteredPatients, isConsultaPendente } from "@/hooks/useFilteredPatients";
import { useFilteredTratamento, isTratamentoPendente } from "@/hooks/useFilteredTratamento";
import { useFilteredTab3 } from "@/hooks/useFilteredTab3";
import { useFilteredTab4, isConsultaPendenteTab4 } from "@/hooks/useFilteredTab4";
import { useFilteredTab5 } from "@/hooks/useFilteredTab5";
import { useFilteredTab6 } from "@/hooks/useFilteredTab6";
import { useResultadoFinal, resultadoComTodosOsMeses, calcularResultadoFinal } from "@/hooks/useResultadoFinal";
import { PrioridadesIA } from "@/components/dashboard/PrioridadesIA";
import { ComparativoEquipes, VisaoEquipesSelect } from "@/components/dashboard/ComparativoEquipes";
import { VisaoEquipes, quadDaVisao, visaoEfetiva } from "@/lib/visaoEquipes";
import { useDenominadorB1 } from "@/hooks/useDenominadorB1";
import { useDadosMensais } from "@/hooks/useDadosMensais";
import { DadosMensais } from "@/lib/dadosMensais";
import { DadosEscovacao } from "@/lib/escovacao";
import { useEscovacao } from "@/hooks/useEscovacao";
import { useAuth } from "@/hooks/useAuth";
import { useContaExclusiva } from "@/hooks/useContaExclusiva";
import { AcessosDialog } from "@/components/AcessosDialog";
import { SemAcesso } from "@/components/SemAcesso";
import { Navigate } from "react-router-dom";
import { ResultadoFinalTab } from "@/components/dashboard/ResultadoFinalTab";
import { AnalisesTab } from "@/components/dashboard/AnalisesTab";
import { Quadrimestre, getQuadrimestreAtual } from "@/hooks/useQuadrimesterFilter";
import { StatsCard } from "@/components/dashboard/StatsCard";
import { PatientTable } from "@/components/dashboard/PatientTable";
import { Tab5Table } from "@/components/dashboard/Tab5Table";
import { Tab5MonthlyCards } from "@/components/dashboard/Tab5MonthlyCards";
import { Tab5QuadrimesterCards } from "@/components/dashboard/Tab5QuadrimesterCards";
import { TratamentoTable } from "@/components/dashboard/TratamentoTable";
import { Tab4Table } from "@/components/dashboard/Tab4Table";
import { Tab6Table } from "@/components/dashboard/Tab6Table";
import { MonthlyCards } from "@/components/dashboard/MonthlyCards";
import { TratamentoMonthlyCards } from "@/components/dashboard/TratamentoMonthlyCards";
import { Tab3MonthlyCards } from "@/components/dashboard/Tab3MonthlyCards";
import { Tab4MonthlyCards } from "@/components/dashboard/Tab4MonthlyCards";
import { Tab6MonthlyCards } from "@/components/dashboard/Tab6MonthlyCards";
import { QuadrimesterCards } from "@/components/dashboard/QuadrimesterCards";
import { TratamentoQuadrimesterCards } from "@/components/dashboard/TratamentoQuadrimesterCards";
import { TratamentoMetaCard } from "@/components/dashboard/TratamentoMetaCard";
import { Tab5MetaCard } from "@/components/dashboard/Tab5MetaCard";
import { Tab3QuadrimesterCards } from "@/components/dashboard/Tab3QuadrimesterCards";
import { Tab4QuadrimesterCards } from "@/components/dashboard/Tab4QuadrimesterCards";
import { Tab6QuadrimesterCards } from "@/components/dashboard/Tab6QuadrimesterCards";
import { Tab3Table } from "@/components/dashboard/Tab3Table";
import { PatientFilters, FilterState } from "@/components/dashboard/PatientFilters";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Users, UserCheck, RefreshCw, LogOut } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Patient } from "@/hooks/usePatientData";
import { TratamentoPatient } from "@/hooks/useTratamentoData";
import { Tab3Record } from "@/hooks/useTab3Data";
import { Tab4Patient } from "@/hooks/useTab4Data";
import { Tab5Record } from "@/hooks/useTab5Data";
import { Tab6Record } from "@/hooks/useTab6Data";

// Derive single equipe for oficial data lookup; "all" when 0 or >1 selected
const singleEquipe = (e: string[]): string => (e.length === 1 ? e[0] : "all");
const singleQuad = (q: string[]): string => (q.length === 1 ? q[0] : "todos");

// ── Ícone de dente SVG ────────────────────────────────────────────────────────
const ToothIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path
      d="M22 6C16 6 10 11 10 18C10 22 11.5 25.5 12 28C13 33 13 38 14 44C14.8 49 16 58 20 58C23 58 24 53 25 48C26 43 27 40 32 40C37 40 38 43 39 48C40 53 41 58 44 58C48 58 49.2 49 50 44C51 38 51 33 52 28C52.5 25.5 54 22 54 18C54 11 48 6 42 6C39 6 37 7.5 35 9C33.5 10.2 32 11 32 11C32 11 30.5 10.2 29 9C27 7.5 25 6 22 6Z"
      fill="currentColor" fillOpacity="0.15"
      stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round"
    />
    <path d="M22 6C25 6 28 9 32 9C36 9 39 6 42 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
  </svg>
);

// ── Wrapper ResultadoFinal ────────────────────────────────────────────────────
const ResultadoFinalWrapper = ({
  patients, tratamentoPatients, tab3Patients, tab4Patients,
  tab5Patients, tab6Patients, quadrimestre, equipeResultado,
  denominadorB1Data, equipeOptions, oficialData, dadosMensais, escovacao,
  onQuadrimestreChange, onEquipeChange,
}: {
  patients: Patient[];
  tratamentoPatients: TratamentoPatient[];
  tab3Patients: Tab3Record[];
  tab4Patients: Tab4Patient[];
  tab5Patients: Tab5Record[];
  tab6Patients: Tab6Record[];
  quadrimestre: Quadrimestre;
  equipeResultado: string;
  denominadorB1Data: { porEquipe: Record<string, number>; total: number };
  equipeOptions: string[];
  oficialData?: OficialData;
  dadosMensais?: DadosMensais;
  escovacao?: DadosEscovacao;
  onQuadrimestreChange: (q: Quadrimestre) => void;
  onEquipeChange: (e: string) => void;
}) => {
  const [mesesFiltro, setMesesFiltro] = useState<string[]>([]);
  // Reset months filter when quadrimestre changes
  useEffect(() => { setMesesFiltro([]); }, [quadrimestre]);

  const resultadoFinal = useResultadoFinal(
    patients, tratamentoPatients, tab3Patients,
    tab4Patients, tab5Patients, tab6Patients,
    // Calcula sempre todas as equipes: o filtro de equipe só restringe o que
    // aparece, e assim a posição no ranking continua sendo a real.
    quadrimestre, "all", denominadorB1Data,
    oficialData, mesesFiltro, dadosMensais, escovacao,
  );

  // Inclui todas as equipes encontradas nas fontes, inclusive as que ainda
  // não têm dados suficientes para serem retornadas pela lógica de resultados.
  const chaveEquipe = (nome: string) =>
    nome.replace(/^ESF\b/i, "ESB").trim().toLocaleUpperCase("pt-BR");
  const porEquipeTodas = useMemo(() => {
    const resultadosPorEquipe = new Map(
      resultadoFinal.porEquipe.map((resultado) => [chaveEquipe(resultado.equipe), resultado]),
    );
    const indicadoresSemDados = resultadoFinal.geral.indicadores.map((indicador) => ({
      ...indicador,
      numerador: 0,
      denominador: 0,
      porcentagem: 0,
      conceito: "none" as const,
      nota: 0,
      notaFinal: 0,
      desempateNormalizado: 0,
      desempatePontos: 0,
      mesesDetalhe: [],
      fonte: "preliminar" as const,
    }));

    return equipeOptions
      .map((equipe) => resultadosPorEquipe.get(chaveEquipe(equipe)) ?? ({
        equipe,
        indicadores: indicadoresSemDados,
        notaFinal: 0,
        desempate: 0,
      }))
      .sort((a, b) => a.equipe.localeCompare(b.equipe, "pt-BR"));
  }, [resultadoFinal.porEquipe, resultadoFinal.geral.indicadores, equipeOptions]);

  const porEquipeCompleto = useMemo(
    () => equipeResultado === "all"
      ? porEquipeTodas
      : porEquipeTodas.filter((r) => chaveEquipe(r.equipe) === chaveEquipe(equipeResultado)),
    [porEquipeTodas, equipeResultado],
  );

  return (
    <ResultadoFinalTab
      geral={resultadoFinal.geral}
      porEquipe={porEquipeCompleto}
      todasEquipes={porEquipeTodas}
      quadrimestre={quadrimestre}
      onQuadrimestreChange={onQuadrimestreChange}
      equipe={equipeResultado}
      onEquipeChange={onEquipeChange}
      equipeOptions={equipeOptions}
      mesesFiltro={mesesFiltro}
      onMesesFiltroChange={setMesesFiltro}
    />
  );
};

// ── Helpers ───────────────────────────────────────────────────────────────────
const parseDateFlexible = (str: string): Date | null => {
  if (!str || str === "-" || str.trim() === "") return null;
  const formats = ["dd/MM/yyyy", "d/MM/yyyy", "dd/M/yyyy", "d/M/yyyy", "MM/yyyy", "yyyy-MM-dd"];
  for (const fmt of formats) {
    try {
      const parsed = parse(str.trim(), fmt, new Date());
      if (isValid(parsed)) return parsed;
    } catch { continue; }
  }
  return null;
};

const getCurrentQuadKey = (): string => {
  const now = new Date();
  const m = now.getMonth();
  const y = now.getFullYear();
  if (m <= 3) return `Q1-${y}`;
  if (m <= 7) return `Q2-${y}`;
  return `Q3-${y}`;
};

// Resultado Final: nos primeiros 15 dias do novo quadrimestre (jan/mai/set),
// abre por padrão com o resultado do quadrimestre anterior.
const getDefaultQuadKeyResultado = (): string => {
  const now = new Date();
  const m = now.getMonth();
  const y = now.getFullYear();
  const primeirosQuinzeDias = now.getDate() <= 15;
  if (m === 0 && primeirosQuinzeDias) return `Q3-${y - 1}`;
  if (m <= 3) return `Q1-${y}`;
  if (m === 4 && primeirosQuinzeDias) return `Q1-${y}`;
  if (m <= 7) return `Q2-${y}`;
  if (m === 8 && primeirosQuinzeDias) return `Q2-${y}`;
  return `Q3-${y}`;
};

const getQuadRangeFromKey = (quadKey: string): { start: Date; end: Date } | null => {
  const match = quadKey.match(/Q(\d)-(\d{4})/);
  if (!match) return null;
  const q = parseInt(match[1]);
  const y = parseInt(match[2]);
  const startMonth = q === 1 ? 0 : q === 2 ? 4 : 8;
  const now = new Date();
  const isCurrentQuad = quadKey === getCurrentQuadKey();
  const endMonth = isCurrentQuad ? now.getMonth() : startMonth + 3;
  return {
    start: new Date(y, startMonth, 1),
    end: new Date(y, endMonth + 1, 0, 23, 59, 59),
  };
};

// ── Dashboard ─────────────────────────────────────────────────────────────────
const Dashboard = ({ userName, ehAdmin, onLogout }: { userName: string; ehAdmin: boolean; onLogout: () => void }) => {
  const mostrarComparativo = useContaExclusiva(userName);
  const [activeTab, setActiveTab] = useState("consulta");
  const [quadrimestre, setQuadrimestre] = useState<Quadrimestre>(getDefaultQuadKeyResultado() as Quadrimestre);
  const [equipeResultado, setEquipeResultado] = useState<string>("all");

  const { data: patients,           isLoading: isLoadingPatients,   error: errorPatients,   refetch: refetchPatients,   isFetching: isFetchingPatients   } = usePatientData();
  const { data: tratamentoPatients, isLoading: isLoadingTratamento, error: errorTratamento, refetch: refetchTratamento, isFetching: isFetchingTratamento } = useTratamentoData();
  const { data: tab3Patients,       isLoading: isLoadingTab3,       error: errorTab3,       refetch: refetchTab3,       isFetching: isFetchingTab3       } = useTab3Data();
  const { data: tab4Patients,       isLoading: isLoadingTab4,       error: errorTab4,       refetch: refetchTab4,       isFetching: isFetchingTab4       } = useTab4Data();
  const { data: tab5Patients,       isLoading: isLoadingTab5,       error: errorTab5,       refetch: refetchTab5,       isFetching: isFetchingTab5       } = useTab5Data();
  const { data: tab6Patients,       isLoading: isLoadingTab6,       error: errorTab6,       refetch: refetchTab6,       isFetching: isFetchingTab6       } = useTab6Data();
  const { data: denominadorB1Data,  isLoading: isLoadingDenominadorB1 } = useDenominadorB1();
  const { data: oficialData, refetch: refetchOficial } = useOficialData();
  const { data: dadosMensais, isLoading: isLoadingDadosMensais, refetch: refetchDadosMensais } = useDadosMensais();
  const { data: escovacao, refetch: refetchEscovacao } = useEscovacao();
  const { data: dataAtualizacao, refetch: refetchDataAtualizacao } = useDataAtualizacao();

  const initialFilter: FilterState = { equipes: [], microareas: [], status: "all", quadrimestres: [], mesReferencia: [] };
  const [filtersConsulta,   setFiltersConsulta]   = useState<FilterState>(initialFilter);
  const [filtersTratamento, setFiltersTratamento] = useState<FilterState>(initialFilter);
  const [filtersTab3,       setFiltersTab3]       = useState<FilterState>(initialFilter);
  const [filtersTab4,       setFiltersTab4]       = useState<FilterState>(initialFilter);
  const [filtersTab5,       setFiltersTab5]       = useState<FilterState>(initialFilter);
  const [filtersTab6,       setFiltersTab6]       = useState<FilterState>(initialFilter);

  const mesRefOptionsConsulta   = useMemo(() => !patients           ? [] : extractMesesFromDates(patients.map(p => p.primeiraConsulta)),           [patients]);
  const mesRefOptionsTratamento = useMemo(() => !tratamentoPatients  ? [] : extractMesesFromDates(tratamentoPatients.map(p => p.primeiraConsulta)),  [tratamentoPatients]);
  const mesRefOptionsTab3       = useMemo(() => !tab3Patients        ? [] : extractMesesFromMesAno(tab3Patients.map(r => r.mesAno)),                [tab3Patients]);
  const mesRefOptionsTab4       = useMemo(() => !tab4Patients        ? [] : extractMesesFromDates(tab4Patients.map(p => p.primeiraConsulta)),       [tab4Patients]);
  const mesRefOptionsTab5       = useMemo(() => !tab5Patients        ? [] : extractMesesFromMesAno(tab5Patients.map(r => r.mesAno)),                [tab5Patients]);
  const mesRefOptionsTab6       = useMemo(() => !tab6Patients        ? [] : extractMesesFromMesAno(tab6Patients.map(r => r.mesAno)),                [tab6Patients]);

  // Arrays/objetos estáveis: evita recalcular filtros a cada render.
  const patientsSafe   = useMemo(() => patients || [], [patients]);
  const tratamentoSafe = useMemo(() => tratamentoPatients || [], [tratamentoPatients]);
  const tab3Safe       = useMemo(() => tab3Patients || [], [tab3Patients]);
  const tab4Safe       = useMemo(() => tab4Patients || [], [tab4Patients]);
  const tab5Safe       = useMemo(() => tab5Patients || [], [tab5Patients]);
  const tab6Safe       = useMemo(() => tab6Patients || [], [tab6Patients]);

  const filtersConsultaNoQuad     = useMemo<FilterState>(() => ({ ...filtersConsulta, quadrimestres: [] }), [filtersConsulta]);
  const filtersTratamentoNoQuad   = useMemo<FilterState>(() => ({ ...filtersTratamento, quadrimestres: [] }), [filtersTratamento]);
  const filtersTratamentoSemMes   = useMemo<FilterState>(() => ({ ...filtersTratamento, quadrimestres: [], mesReferencia: [] }), [filtersTratamento]);
  const filtersTab4NoQuad         = useMemo<FilterState>(() => ({ ...filtersTab4, quadrimestres: [] }), [filtersTab4]);
  const filtersTratamentoByTab5   = useMemo<FilterState>(() => ({ equipes: filtersTab5.equipes, microareas: [], status: "all", quadrimestres: [], mesReferencia: [] }), [filtersTab5.equipes]);

  const filteredPatients         = useFilteredPatients(patientsSafe, filtersConsulta);
  const filteredPatientsNoQuad   = useFilteredPatients(patientsSafe, filtersConsultaNoQuad);
  const filteredTratamento       = useFilteredTratamento(tratamentoSafe, filtersTratamento);
  const filteredTratamentoNoQuad = useFilteredTratamento(tratamentoSafe, filtersTratamentoNoQuad);
  const filteredTratamentoSemMes = useFilteredTratamento(tratamentoSafe, filtersTratamentoSemMes);
  const filteredTab3             = useFilteredTab3(tab3Safe, filtersTab3);
  const filteredTab4             = useFilteredTab4(tab4Safe, filtersTab4);
  const filteredTab4NoQuad       = useFilteredTab4(tab4Safe, filtersTab4NoQuad);
  // A aba ESCOVAÇÃO não tem microárea: com filtro de microárea, os cards do B4 contam pela B4 LISTA.
  const escovacaoTab4 = filtersTab4.microareas.length > 0 ? undefined : escovacao;
  const filteredTab5             = useFilteredTab5(tab5Safe, filtersTab5);
  const filteredTratamentoByTab5 = useFilteredTratamento(tratamentoSafe, filtersTratamentoByTab5);
  const filteredTab6             = useFilteredTab6(tab6Safe, filtersTab6);

  const patientsByEquipe = useMemo(() =>
    (patients || []).filter(p => filtersConsulta.equipes.length === 0 || filtersConsulta.equipes.includes(p.equipe)),
    [patients, filtersConsulta.equipes]
  );

  const equipeOptions = useMemo(() => {
    const norm = (name: string) => name.replace(/^ESF\b/i, "ESB").trim();
    const set = new Set<string>();
    (patients || []).forEach(p => p.equipe && set.add(norm(p.equipe)));
    (tratamentoPatients || []).forEach(p => p.equipe && set.add(norm(p.equipe)));
    (tab4Patients || []).forEach(p => p.equipe && set.add(norm(p.equipe)));
    (tab3Patients || []).forEach(r => r.equipe && set.add(norm(r.equipe)));
    (tab5Patients || []).forEach(r => r.equipe && set.add(norm(r.equipe)));
    (tab6Patients || []).forEach(r => r.equipe && set.add(norm(r.equipe)));
    return Array.from(set).sort();
  }, [patients, tratamentoPatients, tab3Patients, tab4Patients, tab5Patients, tab6Patients]);

  const resolverDenominadorPorEquipe = (equipes: string[]): number => {
    if (!denominadorB1Data) return 0;
    if (equipes.length === 0) return denominadorB1Data.total;
    return equipes.reduce((sum, equipe) => {
      const v = denominadorB1Data.porEquipe[equipe]
        ?? denominadorB1Data.porEquipe[equipe.replace("ESB CENTRO", "ESB SEDE 1")]
        ?? denominadorB1Data.porEquipe[equipe.replace(/^ESB\b/i, "ESF")]
        ?? 0;
      return sum + v;
    }, 0);
  };

  // For Tratamento meta - use first quadrimestre selected, else current
  const consultasAba1Quad = useMemo(() => {
    const quadKey = filtersTratamento.quadrimestres[0] || getCurrentQuadKey();
    const range = getQuadRangeFromKey(quadKey);
    if (!range) return 0;
    return (patients || []).filter(p => {
      if (filtersTratamento.equipes.length > 0 && !filtersTratamento.equipes.includes(p.equipe)) return false;
      const d = parseDateFlexible(p.primeiraConsulta);
      return d ? d >= range.start && d <= range.end : false;
    }).length;
  }, [patients, filtersTratamento.quadrimestres, filtersTratamento.equipes]);

  const consultasAba1QuadTab5 = useMemo(() => {
    const quadKey = filtersTab5.quadrimestres[0] || getCurrentQuadKey();
    const range = getQuadRangeFromKey(quadKey);
    if (!range) return 0;
    return (patients || []).filter(p => {
      if (filtersTab5.equipes.length > 0 && !filtersTab5.equipes.includes(p.equipe)) return false;
      const d = parseDateFlexible(p.primeiraConsulta);
      return d ? d >= range.start && d <= range.end : false;
    }).length;
  }, [patients, filtersTab5.quadrimestres, filtersTab5.equipes]);

  const refetchAll = () => {
    refetchPatients();
    refetchTratamento();
    refetchTab3();
    refetchTab4();
    refetchTab5();
    refetchTab6();
    refetchOficial();
    refetchDadosMensais();
    refetchEscovacao();
    refetchDataAtualizacao();
  };

  const getTabState = () => {
    switch (activeTab) {
      case "consulta":   return { error: errorPatients,   isFetching: isFetchingPatients,   refetch: refetchPatients   };
      case "tratamento": return { error: errorTratamento, isFetching: isFetchingTratamento, refetch: refetchTratamento };
      case "tab3":       return { error: errorTab3,       isFetching: isFetchingTab3,       refetch: refetchTab3       };
      case "tab4":       return { error: errorTab4,       isFetching: isFetchingTab4,       refetch: refetchTab4       };
      case "tab5":       return { error: errorTab5,       isFetching: isFetchingTab5,       refetch: refetchTab5       };
      case "tab6":       return { error: errorTab6,       isFetching: isFetchingTab6,       refetch: refetchTab6       };
      case "resultado":  return {
        error: errorPatients || errorTratamento || errorTab3 || errorTab4 || errorTab5 || errorTab6,
        isFetching: isFetchingPatients || isFetchingTratamento || isFetchingTab3 || isFetchingTab4 || isFetchingTab5 || isFetchingTab6,
        refetch: refetchAll,
      };
      default: return { error: null, isFetching: false, refetch: () => {} };
    }
  };

  const { error, isFetching, refetch } = getTabState();

  const totalPatients          = resolverDenominadorPorEquipe(filtersConsulta.equipes) || patientsByEquipe.length;
  const withConsultation       = filteredPatients.filter(p => !isConsultaPendente(p.primeiraConsulta)).length;
  const totalTratamento        = filteredTratamento.filter(p => !isTratamentoPendente(p.primeiraConsulta)).length;
  const withTratamento         = filteredTratamento.filter(p => !isTratamentoPendente(p.tratamentoConcluido)).length;
  const totalExodontiasTab3    = filteredTab3.reduce((s, r) => s + r.exodontias, 0);
  const totalAtendimentosTab3  = filteredTab3.reduce((s, r) => s + r.totalAtendimentos, 0);
  const totalTab4              = filteredTab4NoQuad.length;
  const withConsultaTab4       = filteredTab4NoQuad.filter(p => !isConsultaPendenteTab4(p.primeiraConsulta)).length;
  const totalPreventivosTab5   = filteredTab5.reduce((s, r) => s + r.preventivos, 0);
  const totalIndividuaisTab5   = filteredTab5.reduce((s, r) => s + r.totalIndividuais, 0);
  const totalExodontiasTab6    = filteredTab6.reduce((s, r) => s + r.exodontias, 0);
  const totalProcedimentosTab6 = filteredTab6.reduce((s, r) => s + r.totalProcedimentos, 0);

  const pendentesTab1ForTab5 = useMemo(() =>
    (patients || []).filter(p => {
      if (filtersTab5.equipes.length > 0 && !filtersTab5.equipes.includes(p.equipe)) return false;
      return isConsultaPendente(p.primeiraConsulta);
    }).length,
    [patients, filtersTab5.equipes]
  );

  const resultadoPronto =
    !isLoadingPatients && !isLoadingTratamento && !isLoadingTab3 &&
    !isLoadingTab4 && !isLoadingTab5 && !isLoadingTab6 &&
    !isLoadingDenominadorB1 && !!denominadorB1Data && !!patients?.length &&
    !isLoadingDadosMensais;

  // Prioridades (IA) aparecem nas abas B1 a B6: não calcula nas demais.
  const precisaResultadosIA = ["consulta", "tratamento", "tab3", "tab4", "tab5", "tab6"].includes(activeTab);
  const resultadosIA = useMemo(
    () => !precisaResultadosIA || !denominadorB1Data ? [] : resultadoComTodosOsMeses(
      patients ?? [], tratamentoPatients ?? [], tab3Patients ?? [],
      tab4Patients ?? [], tab5Patients ?? [], tab6Patients ?? [],
      "todos", "all", denominadorB1Data, oficialData, [], dadosMensais, escovacao,
    ),
    [precisaResultadosIA, patients, tratamentoPatients, tab3Patients, tab4Patients, tab5Patients, tab6Patients, denominadorB1Data, oficialData, dadosMensais, escovacao],
  );

  // Quadrimestre em andamento (pendências + estratégia de fim de mês na análise por IA)
  const resultadosQuadAtualIA = useMemo(
    () => !precisaResultadosIA || !denominadorB1Data ? [] : calcularResultadoFinal(
      patients ?? [], tratamentoPatients ?? [], tab3Patients ?? [],
      tab4Patients ?? [], tab5Patients ?? [], tab6Patients ?? [],
      getQuadrimestreAtual(), "all", denominadorB1Data, oficialData, [], dadosMensais, escovacao,
    ).porEquipe,
    [precisaResultadosIA, patients, tratamentoPatients, tab3Patients, tab4Patients, tab5Patients, tab6Patients, denominadorB1Data, oficialData, dadosMensais, escovacao],
  );

  // ── Visão por equipe (B1–B6): troca os cards da aba por cards de todas as equipes ──
  const [visaoEquipes, setVisaoEquipes] = useState<VisaoEquipes>("padrao");
  const filtrosPorAba: Record<string, FilterState> = {
    consulta: filtersConsulta, tratamento: filtersTratamento, tab3: filtersTab3,
    tab4: filtersTab4, tab5: filtersTab5, tab6: filtersTab6,
  };
  const filtrosAbaAtiva = filtrosPorAba[activeTab];
  const quadVisao = quadDaVisao(filtrosAbaAtiva?.quadrimestres ?? []);
  const visaoAtiva = visaoEfetiva(visaoEquipes, quadVisao);
  const visaoLigada = visaoAtiva !== "padrao";
  const resultadoVisao = useMemo(
    () => !visaoLigada || !precisaResultadosIA || !denominadorB1Data ? null : calcularResultadoFinal(
      patients ?? [], tratamentoPatients ?? [], tab3Patients ?? [],
      tab4Patients ?? [], tab5Patients ?? [], tab6Patients ?? [],
      quadVisao, "all", denominadorB1Data, oficialData, [], dadosMensais, escovacao,
    ),
    [visaoLigada, precisaResultadosIA, quadVisao, patients, tratamentoPatients, tab3Patients, tab4Patients, tab5Patients, tab6Patients, denominadorB1Data, oficialData, dadosMensais, escovacao],
  );
  const seletorVisao = <VisaoEquipesSelect value={visaoAtiva} onChange={setVisaoEquipes} quad={quadVisao} />;

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <h1 className="mb-4 text-2xl font-bold text-destructive">Erro ao carregar dados</h1>
          <p className="text-muted-foreground">Não foi possível carregar os dados da planilha.</p>
          <Button onClick={() => refetch()} className="mt-4">Tentar novamente</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/50 bg-card shadow-sm sticky top-0 z-50">
        <div className="container mx-auto px-[14px] py-[14px]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <ToothIcon className="h-9 w-9 text-primary shrink-0" />
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  Indicadores de Saúde Bucal de Varjota
                </h1>
                <p className="mt-1 text-muted-foreground">Painel de Monitoramento da Saúde Bucal</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              {userName && (
                <span className="hidden sm:flex h-10 items-center text-sm text-muted-foreground">
                  Olá, <strong>{userName}</strong>
                </span>
              )}
              {ehAdmin && <AcessosDialog meuEmail={userName} />}
              <div className="flex flex-col items-center gap-1">
                <Button variant="outline" onClick={refetchAll} disabled={isFetching} className="gap-2">
                  <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
                  Atualizar dados
                </Button>
                {dataAtualizacao && (
                  <span className="text-[11px] leading-none text-muted-foreground whitespace-nowrap">
                    {/atualiz/i.test(dataAtualizacao) ? dataAtualizacao : `Atualizado em ${dataAtualizacao}`}
                  </span>
                )}
              </div>
              <Button variant="ghost" size="icon" onClick={onLogout} title="Sair">
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 rounded-none py-[18px]">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="mb-6">
          <TabsList className="flex w-full flex-wrap gap-1 h-auto p-1 mx-auto justify-center">
            <TabsTrigger value="consulta"   className="text-xs px-2 py-1.5 flex-1 min-w-fit">1ª Consulta Odontológica</TabsTrigger>
            <TabsTrigger value="tratamento" className="text-xs px-2 py-1.5 flex-1 min-w-fit">Tratamento Concluído</TabsTrigger>
            <TabsTrigger value="tab3"       className="text-xs px-2 py-1.5 flex-1 min-w-fit">Taxa Exodontias</TabsTrigger>
            <TabsTrigger value="tab4"       className="text-xs px-2 py-1.5 flex-1 min-w-fit">Escovação Supervisionada</TabsTrigger>
            <TabsTrigger value="tab5"       className="text-xs px-2 py-1.5 flex-1 min-w-fit">Proced. Odont. Preventivos</TabsTrigger>
            <TabsTrigger value="tab6"       className="text-xs px-2 py-1.5 flex-1 min-w-fit">Trat. Restaurador Atraumático</TabsTrigger>
            <TabsTrigger value="resultado"  className="text-xs px-2 py-1.5 flex-1 min-w-fit font-semibold">📊 Resultado Final</TabsTrigger>
            <TabsTrigger value="analises"   className="text-xs px-2 py-1.5 flex-1 min-w-fit font-semibold">📈 Análises</TabsTrigger>
          </TabsList>

          {/* ── Tab 1 ─────────────────────────────────────────────────────── */}
          <TabsContent value="consulta" className="mt-6">
            {activeTab === "consulta" && (<>
            {!isLoadingPatients && patients && (
              <div className="mb-6">
                <PatientFilters
                  patients={patients}
                  filters={filtersConsulta}
                  onFiltersChange={setFiltersConsulta}
                  contentId="dashboard-content-consulta"
                  extra={seletorVisao}
                  showMesReferencia={true}
                  mesReferenciaOptions={mesRefOptionsConsulta}
                  pdfTitle="1ª Consulta Odontológica"
                  pdfFileName="1a-consulta-odontologica"
                  pdfSummaryCards={[
                    { label: "Total de Pacientes", value: totalPatients.toLocaleString("pt-BR") },
                    { label: "Com 1ª Consulta", value: withConsultation.toLocaleString("pt-BR"), percentage: `${totalPatients > 0 ? ((withConsultation / totalPatients) * 100).toFixed(1) : 0}%` },
                  ]}
                  pdfColumns={[
                    { key: "num", header: "Nº" }, { key: "equipe", header: "Equipe" }, { key: "microarea", header: "Microárea" },
                    { key: "nome", header: "Nome" }, { key: "cpfCns", header: "CPF/CNS" }, { key: "idade", header: "Idade" },
                    { key: "sexo", header: "Sexo" }, { key: "primeiraConsulta", header: "1ª Consulta" }, { key: "status", header: "Status" },
                  ]}
                  pdfData={filteredPatientsNoQuad.map((p, i) => ({
                    num: i + 1, equipe: p.equipe || "-", microarea: p.microarea, nome: p.nome,
                    cpfCns: p.cpfCns || "-", idade: `${p.idade} anos`, sexo: p.sexo === "Feminino" ? "F" : "M",
                    primeiraConsulta: p.primeiraConsulta === "-" ? "Sem registro" : p.primeiraConsulta,
                    status: isConsultaPendente(p.primeiraConsulta) ? "Pendente" : "Concluído",
                  }))}
                />
              </div>
            )}
            <div id="dashboard-content-consulta">
              {visaoLigada ? (
                <ComparativoEquipes indicador="1ª Consulta Odontológica" resultado={resultadoVisao} visao={visaoAtiva} quad={quadVisao} destaque={filtersConsulta.equipes} />
              ) : (<>
              <div className="mb-8 grid gap-4 grid-cols-2 lg:grid-cols-6">
                {isLoadingPatients ? (
                  <>{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-32 rounded-xl" />)}</>
                ) : (
                  <>
                    <StatsCard title="Total de Pacientes" value={totalPatients.toLocaleString("pt-BR")} icon={Users} variant="primary" />
                    <StatsCard title="Com 1ª Consulta" value={withConsultation.toLocaleString("pt-BR")} icon={UserCheck} variant="success" />
                    <QuadrimesterCards
                      dadosMensais={dadosMensais}
                      equipes={filtersConsulta.equipes}
                      totalPatients={totalPatients}
                      quadrimestres={filtersConsulta.quadrimestres}
                      equipe={singleEquipe(filtersConsulta.equipes)}
                      oficialData={oficialData}
                    />
                  </>
                )}
              </div>
              <div className="mb-8">
                <h2 className="mb-4 text-lg font-semibold text-foreground">Consultas por Mês (Últimos 12 meses)</h2>
                {isLoadingPatients
                  ? <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12">{[...Array(12)].map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
                  : <MonthlyCards
                      dadosMensais={dadosMensais}
                      equipes={filtersConsulta.equipes}
                      totalPatients={totalPatients}
                      quadrimestre={singleQuad(filtersConsulta.quadrimestres)}
                      mesReferencia={filtersConsulta.mesReferencia}
                      equipe={singleEquipe(filtersConsulta.equipes)}
                      oficialData={oficialData}
                    />}
              </div>
              </>)}
              {resultadosIA.length > 0 && <div className="mb-8"><PrioridadesIA resultados={resultadosIA} resultadosQuadAtual={resultadosQuadAtualIA} indicador="1ª Consulta Odontológica" /></div>}
              {isLoadingPatients ? <Skeleton className="h-96 rounded-xl" /> : <PatientTable patients={filteredPatients} />}
            </div>
          </>)}
          </TabsContent>

          {/* ── Tab 2 ─────────────────────────────────────────────────────── */}
          <TabsContent value="tratamento" className="mt-6">
            {activeTab === "tratamento" && (<>
            {!isLoadingTratamento && tratamentoPatients && (
              <div className="mb-6">
                <PatientFilters
                  patients={tratamentoPatients as any}
                  filters={filtersTratamento}
                  onFiltersChange={setFiltersTratamento}
                  showMesReferencia={true}
                  mesReferenciaOptions={mesRefOptionsTratamento}
                  statusOptions={[
                    { value: "PENDENTE",        label: "PENDENTE" },
                    { value: "SEM 1ª CONSULTA", label: "SEM 1ª CONSULTA" },
                    { value: "CONCLUÍDO",       label: "CONCLUÍDO" },
                  ]}
                  contentId="dashboard-content-tratamento"
                  extra={seletorVisao}
                  pdfTitle="Tratamento Concluído"
                  pdfFileName="tratamento-concluido"
                  pdfSummaryCards={[
                    { label: "Total de Pacientes", value: totalTratamento.toLocaleString("pt-BR") },
                    { label: "Com Tratamento", value: withTratamento.toLocaleString("pt-BR"), percentage: `${totalTratamento > 0 ? ((withTratamento / totalTratamento) * 100).toFixed(1) : 0}%` },
                  ]}
                  pdfColumns={[
                    { key: "num", header: "Nº" }, { key: "equipe", header: "Equipe" }, { key: "microarea", header: "Microárea" },
                    { key: "nome", header: "Nome" }, { key: "cpfCns", header: "CPF/CNS" }, { key: "idade", header: "Idade" },
                    { key: "sexo", header: "Sexo" }, { key: "primeiraConsulta", header: "1ª Consulta" },
                    { key: "tratamentoConcluido", header: "Tratamento Concluído" }, { key: "status", header: "Status" },
                  ]}
                  pdfData={filteredTratamentoNoQuad.map((p, i) => ({
                    num: i + 1, equipe: p.equipe || "-", microarea: p.microarea, nome: p.nome,
                    cpfCns: p.cpfCns || "-", idade: `${p.idade} anos`, sexo: p.sexo === "Masculino" ? "M" : "F",
                    primeiraConsulta: p.primeiraConsulta, tratamentoConcluido: p.tratamentoConcluido,
                    status: p.comTratamentoConcluido || "-",
                  }))}
                />
              </div>
            )}
            <div id="dashboard-content-tratamento">
              {visaoLigada ? (
                <ComparativoEquipes indicador="Tratamento Concluído" resultado={resultadoVisao} visao={visaoAtiva} quad={quadVisao} destaque={filtersTratamento.equipes} />
              ) : (<>
              <div className="mb-8 grid gap-4 grid-cols-2 lg:grid-cols-5">
                {isLoadingTratamento ? (
                  <>{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-32 rounded-xl" />)}</>
                ) : (
                  <>
                    <StatsCard title="Pacientes com 1ª Consulta" value={totalTratamento.toLocaleString("pt-BR")} icon={Users} variant="primary" />
                    <StatsCard title="Com Tratamento" value={withTratamento.toLocaleString("pt-BR")} icon={UserCheck} variant="success" />
                    <TratamentoQuadrimesterCards
                      dadosMensais={dadosMensais}
                      equipes={filtersTratamento.equipes}
                      quadrimestres={filtersTratamento.quadrimestres}
                      mesReferencia={filtersTratamento.mesReferencia}
                      equipe={singleEquipe(filtersTratamento.equipes)}
                      oficialData={oficialData}
                    />
                    <TratamentoMetaCard
                      patients={filteredTratamentoSemMes}
                      dadosMensais={dadosMensais}
                      equipes={filtersTratamento.equipes}
                      quadrimestre={singleQuad(filtersTratamento.quadrimestres)}
                      denominadorB1={resolverDenominadorPorEquipe(filtersTratamento.equipes)}
                      consultasAba1Quad={consultasAba1Quad}
                      mesReferencia={filtersTratamento.mesReferencia}
                      equipe={singleEquipe(filtersTratamento.equipes)}
                      oficialData={oficialData}
                    />
                  </>
                )}
              </div>
              <div className="mb-8">
                <h2 className="mb-4 text-lg font-semibold text-foreground">Tratamentos Odontológicos Concluídos por Mês (Últimos 12 meses)</h2>
                {isLoadingTratamento
                  ? <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12">{[...Array(12)].map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
                  : <TratamentoMonthlyCards
                      dadosMensais={dadosMensais}
                      equipes={filtersTratamento.equipes}
                      quadrimestre={singleQuad(filtersTratamento.quadrimestres)}
                      mesReferencia={filtersTratamento.mesReferencia}
                      equipe={singleEquipe(filtersTratamento.equipes)}
                      oficialData={oficialData}
                    />}
              </div>
              </>)}
              {resultadosIA.length > 0 && <div className="mb-8"><PrioridadesIA resultados={resultadosIA} resultadosQuadAtual={resultadosQuadAtualIA} indicador="Tratamento Concluído" /></div>}
              {isLoadingTratamento ? <Skeleton className="h-96 rounded-xl" /> : <TratamentoTable patients={filteredTratamento} />}
            </div>
          </>)}
          </TabsContent>

          {/* ── Tab 3 ─────────────────────────────────────────────────────── */}
          <TabsContent value="tab3" className="mt-6">
            {activeTab === "tab3" && (<>
            {!isLoadingTab3 && tab3Patients && (
              <div className="mb-6">
                <PatientFilters
                  patients={tab3Patients as any}
                  filters={filtersTab3}
                  onFiltersChange={setFiltersTab3}
                  contentId="dashboard-content-tab3"
                  extra={seletorVisao}
                  showMesReferencia={true}
                  mesReferenciaOptions={mesRefOptionsTab3}
                  pdfTitle="Taxa de Exodontias"
                  pdfFileName="taxa-exodontias"
                  pdfSummaryCards={[
                    { label: "Total de Registros", value: totalAtendimentosTab3.toLocaleString("pt-BR") },
                    { label: "Exodontias", value: totalExodontiasTab3.toLocaleString("pt-BR"), percentage: `${totalAtendimentosTab3 > 0 ? ((totalExodontiasTab3 / totalAtendimentosTab3) * 100).toFixed(1) : 0}%` },
                  ]}
                  pdfColumns={[
                    { key: "num", header: "Nº" }, { key: "mesAno", header: "Mês/Ano" }, { key: "equipe", header: "Equipe" },
                    { key: "exodontias", header: "Exodontias" }, { key: "totalAtendimentos", header: "Total Atendimentos" }, { key: "porcentagem", header: "Pontuação" },
                  ]}
                  pdfData={filteredTab3.map((r, i) => ({
                    num: i + 1, mesAno: r.mesAno, equipe: r.equipe,
                    exodontias: r.exodontias, totalAtendimentos: r.totalAtendimentos, porcentagem: `${r.porcentagem.toFixed(2)}%`,
                  }))}
                />
              </div>
            )}
            <div id="dashboard-content-tab3">
              {visaoLigada ? (
                <ComparativoEquipes indicador="Taxa de Exodontias" resultado={resultadoVisao} visao={visaoAtiva} quad={quadVisao} destaque={filtersTab3.equipes} />
              ) : (<>
              <div className="mb-8 grid gap-4 grid-cols-2 lg:grid-cols-5">
                {isLoadingTab3 ? (
                  <>{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-32 rounded-xl" />)}</>
                ) : (
                  <>
                    <StatsCard title="Total de Registros" value={totalAtendimentosTab3.toLocaleString("pt-BR")} icon={Users} variant="primary" />
                    <StatsCard title="Exodontias" value={totalExodontiasTab3.toLocaleString("pt-BR")} icon={UserCheck} variant="success" />
                    <Tab3QuadrimesterCards
                      records={filteredTab3}
                      quadrimestres={filtersTab3.quadrimestres}
                      equipe={singleEquipe(filtersTab3.equipes)}
                      oficialData={oficialData}
                    />
                  </>
                )}
              </div>
              <div className="mb-8">
                <h2 className="mb-4 text-lg font-semibold text-foreground">Exodontias por Mês</h2>
                {isLoadingTab3
                  ? <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12">{[...Array(12)].map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
                  : <Tab3MonthlyCards
                      records={filteredTab3}
                      quadrimestre={singleQuad(filtersTab3.quadrimestres)}
                      mesReferencia={filtersTab3.mesReferencia}
                      equipe={singleEquipe(filtersTab3.equipes)}
                      oficialData={oficialData}
                    />}
              </div>
              </>)}
              {resultadosIA.length > 0 && <div className="mb-8"><PrioridadesIA resultados={resultadosIA} resultadosQuadAtual={resultadosQuadAtualIA} indicador="Taxa de Exodontias" /></div>}
              {isLoadingTab3 ? <Skeleton className="h-96 rounded-xl" /> : <Tab3Table records={filteredTab3} />}
            </div>
          </>)}
          </TabsContent>

          {/* ── Tab 4 ─────────────────────────────────────────────────────── */}
          <TabsContent value="tab4" className="mt-6">
            {activeTab === "tab4" && (<>
            {!isLoadingTab4 && tab4Patients && (
              <div className="mb-6">
                <PatientFilters
                  patients={tab4Patients as any}
                  filters={filtersTab4}
                  onFiltersChange={setFiltersTab4}
                  contentId="dashboard-content-tab4"
                  extra={seletorVisao}
                  showMesReferencia={true}
                  mesReferenciaOptions={mesRefOptionsTab4}
                  pdfTitle="Escovação Supervisionada"
                  pdfFileName="escovacao-supervisionada"
                  pdfSummaryCards={[
                    { label: "Total de Pacientes", value: totalTab4.toLocaleString("pt-BR") },
                    { label: "Com Escovação", value: withConsultaTab4.toLocaleString("pt-BR"), percentage: `${totalTab4 > 0 ? ((withConsultaTab4 / totalTab4) * 100).toFixed(1) : 0}%` },
                  ]}
                  pdfColumns={[
                    { key: "num", header: "Nº" }, { key: "equipe", header: "Equipe" }, { key: "microarea", header: "Microárea" },
                    { key: "nome", header: "Nome" }, { key: "cpfCns", header: "CPF/CNS" }, { key: "idade", header: "Idade" },
                    { key: "sexo", header: "Sexo" }, { key: "primeiraConsulta", header: "Escovação Supervisionada" }, { key: "status", header: "Status" },
                  ]}
                  pdfData={filteredTab4.map((p, i) => ({
                    num: i + 1, equipe: p.equipe || "-", microarea: p.microarea, nome: p.nome,
                    cpfCns: p.cpfCns || "-", idade: `${p.idade} anos`, sexo: p.sexo === "Feminino" ? "F" : "M",
                    primeiraConsulta: p.primeiraConsulta === "-" ? "Sem registro" : p.primeiraConsulta,
                    status: isConsultaPendenteTab4(p.primeiraConsulta) ? "Pendente" : "Concluído",
                  }))}
                />
              </div>
            )}
            <div id="dashboard-content-tab4">
              {visaoLigada ? (
                <ComparativoEquipes indicador="Escovação Supervisionada" resultado={resultadoVisao} visao={visaoAtiva} quad={quadVisao} destaque={filtersTab4.equipes} />
              ) : (<>
              <div className="mb-8 grid gap-4 grid-cols-2 lg:grid-cols-6">
                {isLoadingTab4 ? (
                  <>{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-32 rounded-xl" />)}</>
                ) : (
                  <>
                    <StatsCard title="Total de Pacientes" value={totalTab4.toLocaleString("pt-BR")} icon={Users} variant="primary" />
                    <StatsCard title="Crianças de 6 a 12 anos participante" value={withConsultaTab4.toLocaleString("pt-BR")} icon={UserCheck} variant="success" />
                    <Tab4QuadrimesterCards
                      patients={filteredTab4}
                      totalPatients={filteredTab4NoQuad.length}
                      quadrimestres={filtersTab4.quadrimestres}
                      equipe={singleEquipe(filtersTab4.equipes)}
                      oficialData={oficialData}
                      escovacao={escovacaoTab4}
                      equipes={filtersTab4.equipes}
                    />
                  </>
                )}
              </div>
              <div className="mb-8">
                <h2 className="mb-4 text-lg font-semibold text-foreground">Consultas por Mês (Últimos 12 meses)</h2>
                {isLoadingTab4
                  ? <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12">{[...Array(12)].map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
                  : <Tab4MonthlyCards
                      patients={filteredTab4}
                      totalPatients={filteredTab4NoQuad.length}
                      quadrimestre={singleQuad(filtersTab4.quadrimestres)}
                      mesReferencia={filtersTab4.mesReferencia}
                      equipe={singleEquipe(filtersTab4.equipes)}
                      oficialData={oficialData}
                      escovacao={escovacaoTab4}
                      equipes={filtersTab4.equipes}
                    />}
              </div>
              </>)}
              {resultadosIA.length > 0 && <div className="mb-8"><PrioridadesIA resultados={resultadosIA} resultadosQuadAtual={resultadosQuadAtualIA} indicador="Escovação Supervisionada" /></div>}
              {isLoadingTab4 ? <Skeleton className="h-96 rounded-xl" /> : <Tab4Table patients={filteredTab4} />}
            </div>
          </>)}
          </TabsContent>

          {/* ── Tab 5 ─────────────────────────────────────────────────────── */}
          <TabsContent value="tab5" className="mt-6">
            {activeTab === "tab5" && (<>
            {!isLoadingTab5 && tab5Patients && (
              <div className="mb-6">
                <PatientFilters
                  patients={tab5Patients as any}
                  filters={filtersTab5}
                  onFiltersChange={setFiltersTab5}
                  contentId="dashboard-content-tab5"
                  extra={seletorVisao}
                  showMesReferencia={true}
                  mesReferenciaOptions={mesRefOptionsTab5}
                  pdfTitle="Procedimentos Odontológicos Preventivos"
                  pdfFileName="procedimentos-preventivos"
                  pdfSummaryCards={[
                    { label: "Total de Registros", value: filteredTab5.length.toLocaleString("pt-BR") },
                    { label: "Preventivos", value: totalPreventivosTab5.toLocaleString("pt-BR"), percentage: `${totalIndividuaisTab5 > 0 ? ((totalPreventivosTab5 / totalIndividuaisTab5) * 100).toFixed(1) : 0}%` },
                  ]}
                  pdfColumns={[
                    { key: "num", header: "Nº" }, { key: "mesAno", header: "Mês/Ano" }, { key: "equipe", header: "Equipe" },
                    { key: "preventivos", header: "Preventivos" }, { key: "totalIndividuais", header: "Total Individuais" }, { key: "porcentagem", header: "Pontuação" },
                  ]}
                  pdfData={filteredTab5.map((r, i) => ({
                    num: i + 1, mesAno: r.mesAno, equipe: r.equipe,
                    preventivos: r.preventivos, totalIndividuais: r.totalIndividuais, porcentagem: `${r.porcentagem.toFixed(2)}%`,
                  }))}
                />
              </div>
            )}
            <div id="dashboard-content-tab5">
              {visaoLigada ? (
                <ComparativoEquipes indicador="Proced. Odont. Preventivos" resultado={resultadoVisao} visao={visaoAtiva} quad={quadVisao} destaque={filtersTab5.equipes} />
              ) : (<>
              <div className="mb-8 grid gap-4 grid-cols-2 lg:grid-cols-5">
                {isLoadingTab5 ? (
                  <>{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-32 rounded-xl" />)}</>
                ) : (
                  <>
                    <StatsCard title="Total de Registros" value={totalIndividuaisTab5.toLocaleString("pt-BR")} icon={Users} variant="primary" />
                    <StatsCard title="Preventivos" value={totalPreventivosTab5.toLocaleString("pt-BR")} icon={UserCheck} variant="success" />
                    <Tab5QuadrimesterCards
                      records={filteredTab5}
                      quadrimestres={filtersTab5.quadrimestres}
                      equipe={singleEquipe(filtersTab5.equipes)}
                      oficialData={oficialData}
                    />
                    {!isLoadingPatients && !isLoadingTratamento && (
                      <Tab5MetaCard
                        records={filteredTab5}
                        allTratamentoPatients={filteredTratamentoByTab5}
                        quadrimestre={singleQuad(filtersTab5.quadrimestres)}
                        pendentesTab1={pendentesTab1ForTab5}
                        denominadorB1={resolverDenominadorPorEquipe(filtersTab5.equipes)}
                        consultasAba1Quad={consultasAba1QuadTab5}
                        dadosMensais={dadosMensais}
                        equipes={filtersTab5.equipes}
                        equipe={singleEquipe(filtersTab5.equipes)}
                        oficialData={oficialData}
                      />
                    )}
                  </>
                )}
              </div>
              <div className="mb-8">
                <h2 className="mb-4 text-lg font-semibold text-foreground">Procedimentos Preventivos por Mês</h2>
                {isLoadingTab5
                  ? <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12">{[...Array(12)].map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
                  : <Tab5MonthlyCards
                      records={filteredTab5}
                      quadrimestre={singleQuad(filtersTab5.quadrimestres)}
                      mesReferencia={filtersTab5.mesReferencia}
                      equipe={singleEquipe(filtersTab5.equipes)}
                      oficialData={oficialData}
                    />}
              </div>
              </>)}
              {resultadosIA.length > 0 && <div className="mb-8"><PrioridadesIA resultados={resultadosIA} resultadosQuadAtual={resultadosQuadAtualIA} indicador="Proced. Odont. Preventivos" /></div>}
              {isLoadingTab5 ? <Skeleton className="h-96 rounded-xl" /> : <Tab5Table records={filteredTab5} />}
            </div>
          </>)}
          </TabsContent>

          {/* ── Tab 6 ─────────────────────────────────────────────────────── */}
          <TabsContent value="tab6" className="mt-6">
            {activeTab === "tab6" && (<>
            {!isLoadingTab6 && tab6Patients && (
              <div className="mb-6">
                <PatientFilters
                  patients={tab6Patients as any}
                  filters={filtersTab6}
                  onFiltersChange={setFiltersTab6}
                  contentId="dashboard-content-tab6"
                  extra={seletorVisao}
                  showMesReferencia={true}
                  mesReferenciaOptions={mesRefOptionsTab6}
                  pdfTitle="Tratamento Restaurador Atraumático"
                  pdfFileName="tratamento-restaurador"
                  pdfSummaryCards={[
                    { label: "Total de Registros", value: totalProcedimentosTab6.toLocaleString("pt-BR") },
                    { label: "Exodontias", value: totalExodontiasTab6.toLocaleString("pt-BR"), percentage: `${totalProcedimentosTab6 > 0 ? ((totalExodontiasTab6 / totalProcedimentosTab6) * 100).toFixed(1) : 0}%` },
                  ]}
                  pdfColumns={[
                    { key: "num", header: "Nº" }, { key: "mesAno", header: "Mês/Ano" }, { key: "equipe", header: "Equipe" },
                    { key: "exodontias", header: "Exodontias" }, { key: "totalProcedimentos", header: "Total Procedimentos" }, { key: "porcentagem", header: "Pontuação" },
                  ]}
                  pdfData={filteredTab6.map((r, i) => ({
                    num: i + 1, mesAno: r.mesAno, equipe: r.equipe,
                    exodontias: r.exodontias, totalProcedimentos: r.totalProcedimentos, porcentagem: `${r.porcentagem.toFixed(2)}%`,
                  }))}
                />
              </div>
            )}
            <div id="dashboard-content-tab6">
              {visaoLigada ? (
                <ComparativoEquipes indicador="Trat. Restaurador Atraumático" resultado={resultadoVisao} visao={visaoAtiva} quad={quadVisao} destaque={filtersTab6.equipes} />
              ) : (<>
              <div className="mb-8 grid gap-4 grid-cols-2 lg:grid-cols-5">
                {isLoadingTab6 ? (
                  <>{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-32 rounded-xl" />)}</>
                ) : (
                  <>
                    <StatsCard title="Total Procedimentos" value={totalProcedimentosTab6.toLocaleString("pt-BR")} icon={Users} variant="primary" />
                    <StatsCard title="TRA" value={totalExodontiasTab6.toLocaleString("pt-BR")} icon={UserCheck} variant="success" />
                    <Tab6QuadrimesterCards
                      records={filteredTab6}
                      quadrimestres={filtersTab6.quadrimestres}
                      equipe={singleEquipe(filtersTab6.equipes)}
                      oficialData={oficialData}
                    />
                  </>
                )}
              </div>
              <div className="mb-8">
                <h2 className="mb-4 text-lg font-semibold text-foreground">Exodontias por Mês</h2>
                {isLoadingTab6
                  ? <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12">{[...Array(12)].map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
                  : <Tab6MonthlyCards
                      records={filteredTab6}
                      quadrimestre={singleQuad(filtersTab6.quadrimestres)}
                      mesReferencia={filtersTab6.mesReferencia}
                      equipe={singleEquipe(filtersTab6.equipes)}
                      oficialData={oficialData}
                    />}
              </div>
              </>)}
              {resultadosIA.length > 0 && <div className="mb-8"><PrioridadesIA resultados={resultadosIA} resultadosQuadAtual={resultadosQuadAtualIA} indicador="Trat. Restaurador Atraumático" /></div>}
              {isLoadingTab6 ? <Skeleton className="h-96 rounded-xl" /> : <Tab6Table records={filteredTab6} />}
            </div>
          </>)}
          </TabsContent>

          {/* ── Tab 7 ─────────────────────────────────────────────────────── */}
          <TabsContent value="resultado" className="mt-6">
            {activeTab === "resultado" && (<>
            {!resultadoPronto ? (
              <div className="space-y-4">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-48 rounded-xl" />)}</div>
            ) : (
              <ResultadoFinalWrapper
                patients={patients!}
                tratamentoPatients={tratamentoPatients ?? []}
                tab3Patients={tab3Patients ?? []}
                tab4Patients={tab4Patients ?? []}
                tab5Patients={tab5Patients ?? []}
                tab6Patients={tab6Patients ?? []}
                quadrimestre={quadrimestre}
                equipeResultado={equipeResultado}
                denominadorB1Data={denominadorB1Data!}
                equipeOptions={equipeOptions}
                oficialData={oficialData}
                dadosMensais={dadosMensais}
                escovacao={escovacao}
                onQuadrimestreChange={setQuadrimestre}
                onEquipeChange={setEquipeResultado}
              />
            )}
          </>)}
          </TabsContent>

          {/* ── Tab 8: Análises ───────────────────────────────────────────── */}
          <TabsContent value="analises" className="mt-6">
            {activeTab === "analises" && (<>
            {!resultadoPronto ? (
              <div className="space-y-4">{[...Array(2)].map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>
            ) : (
              <AnalisesTab
                patients={patients!}
                tratamentoPatients={tratamentoPatients ?? []}
                tab3Patients={tab3Patients ?? []}
                tab4Patients={tab4Patients ?? []}
                tab5Patients={tab5Patients ?? []}
                tab6Patients={tab6Patients ?? []}
                denominadorB1Data={denominadorB1Data!}
                equipeOptions={equipeOptions}
                oficialData={oficialData}
                dadosMensais={dadosMensais}
                escovacao={escovacao}
                mostrarComparativo={mostrarComparativo}
              />
            )}
          </>)}
          </TabsContent>
        </Tabs>
      </main>

      <footer className="border-t border-border/50 bg-card py-6">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
          <p>Secretaria Municipal de Saúde de Varjota - 2026 • Desenvolvido por Alidemberg Araújo - Coordenador do e-SUS Municipal</p>
        </div>
      </footer>
    </div>
  );
};

const Index = () => {
  const { estado, email, ehAdmin, logout, verificarDeNovo } = useAuth();

  if (estado === "verificando") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (estado === "sair") return <Navigate to="/auth" replace />;
  if (estado !== "liberado") {
    return <SemAcesso motivo={estado} email={email} onTentar={verificarDeNovo} onSair={logout} />;
  }

  return <Dashboard userName={email} ehAdmin={ehAdmin} onLogout={logout} />;
};

export default Index;
