import { useQuery } from "@tanstack/react-query";
import { DadosEscovacao, parseAbaEscovacao } from "@/lib/escovacao";

/** Aba "ESCOVAÇÃO": numerador mensal do B4 por equipe. */
const CSV_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vRmWTBTuo3l7yKebZuk-qJxQfpG_qvoKSHK6_DxSmaV0cT_iKHZQkZLAakrvYeDPh1oe20_vlOJJ7ex/pub?gid=155025387&single=true&output=csv";

export const fetchEscovacao = async (): Promise<DadosEscovacao> => {
  const res = await fetch(`${CSV_URL}&_=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Falha ao carregar aba ESCOVAÇÃO (${res.status})`);
  return parseAbaEscovacao(await res.text());
};

export const useEscovacao = () =>
  useQuery({
    queryKey: ["escovacao-b4"],
    queryFn: fetchEscovacao,
    staleTime: 0,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    retry: 2,
  });
