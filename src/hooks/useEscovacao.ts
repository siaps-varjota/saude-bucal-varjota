import { useQuery } from "@tanstack/react-query";
import { buscarAba, GID } from "@/lib/planilha";
import { DadosEscovacao, parseAbaEscovacao } from "@/lib/escovacao";

/** Aba "ESCOVAÇÃO": numerador mensal do B4 por equipe. */
export const fetchEscovacao = async (): Promise<DadosEscovacao> =>
  parseAbaEscovacao(await buscarAba(GID.escovacao));

export const useEscovacao = () =>
  useQuery({
    queryKey: ["escovacao-b4"],
    queryFn: fetchEscovacao,
    staleTime: 0,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    retry: 2,
  });
