import { useQuery } from "@tanstack/react-query";
import { DadosMensais, LinhaMensal, chaveMes, montarDadosMensais, parseAbaMensal } from "@/lib/dadosMensais";

const BASE =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vRmWTBTuo3l7yKebZuk-qJxQfpG_qvoKSHK6_DxSmaV0cT_iKHZQkZLAakrvYeDPh1oe20_vlOJJ7ex/pub?gid=";

/** Ano a que pertencem as abas MARÇO … DEZEMBRO da planilha. */
export const ANO_DAS_ABAS = 2026;

/** Abas mensais (mês 0–11 → gid). */
export const ABAS_MENSAIS: { mes: number; gid: string }[] = [
  { mes: 2, gid: "645080147" },   // MARÇO
  { mes: 3, gid: "2122957753" },  // ABRIL
  { mes: 4, gid: "300918085" },   // MAIO
  { mes: 5, gid: "2120414249" },  // JUNHO
  { mes: 6, gid: "789702773" },   // JULHO
  { mes: 7, gid: "1863916880" },  // AGOSTO
  { mes: 8, gid: "1275522351" },  // SETEMBRO
  { mes: 9, gid: "485720590" },   // OUTUBRO
  { mes: 10, gid: "1129364055" }, // NOVEMBRO
  { mes: 11, gid: "878538494" },  // DEZEMBRO
];

/** Aba "ATUAL": dados do mês em andamento. */
export const GID_ATUAL = "1300316699";

const baixar = async (gid: string): Promise<string> => {
  const res = await fetch(`${BASE}${gid}&single=true&output=csv&_=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Falha ao carregar aba mensal (${res.status})`);
  return res.text();
};

export const fetchDadosMensais = async (agora = new Date()): Promise<DadosMensais> => {
  const mesAtual = chaveMes(agora.getMonth(), agora.getFullYear());
  const [atualCsv, ...abasCsv] = await Promise.all([
    baixar(GID_ATUAL),
    ...ABAS_MENSAIS.map((a) => baixar(a.gid)),
  ]);

  const porMes = new Map<string, LinhaMensal[]>();
  ABAS_MENSAIS.forEach((a, i) => {
    const mes = chaveMes(a.mes, ANO_DAS_ABAS);
    const linhas = parseAbaMensal(abasCsv[i], mes);
    if (linhas.length > 0) porMes.set(mes, linhas);
  });

  // O mês em andamento vem da aba ATUAL.
  const atual = parseAbaMensal(atualCsv, mesAtual);
  if (atual.length > 0) porMes.set(mesAtual, atual);

  return montarDadosMensais(Array.from(porMes.values()).flat());
};

export const useDadosMensais = () =>
  useQuery({
    queryKey: ["dados-mensais-b1-b2"],
    queryFn: () => fetchDadosMensais(),
    staleTime: 0,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    retry: 2,
  });
