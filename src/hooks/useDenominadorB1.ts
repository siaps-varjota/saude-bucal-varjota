import { useQuery } from "@tanstack/react-query";
import { buscarAba, GID } from "@/lib/planilha";

export interface DenominadorB1Data {
  porEquipe: Record<string, number>;
  total: number;
}

const fetchDenominadorB1 = async (): Promise<DenominadorB1Data> => {
  const text = await buscarAba(GID.b1Denominador);
  const lines = text.trim().split("\n");
  const porEquipe: Record<string, number> = {};
  let total = 0;
  lines.slice(1).forEach(line => {
    const separator = line.includes(";") ? ";" : ",";
    const parts = line.split(separator).map(s => s.trim().replace(/\r/g, ""));
    const equipe = parts[0];
    const val = parseInt(parts[1], 10);
    if (equipe && !isNaN(val)) {
      porEquipe[equipe] = val;
      total += val;
    }
  });
  return { porEquipe, total };
};

export function useDenominadorB1() {
  return useQuery({
    queryKey: ["denominadorB1"],
    queryFn: fetchDenominadorB1,
    staleTime: 0,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
  });
}
