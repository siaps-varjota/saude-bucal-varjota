import { useQuery } from "@tanstack/react-query";
import { buscarAba, GID } from "@/lib/planilha";
import { carregarComGuarda } from "@/lib/cargaCompleta";

export interface Tab4Patient {
  id: number;
  equipe: string;
  microarea: string;
  nome: string;
  dataNascimento: string;
  cpfCns: string;
  sexo: string;
  idade: number;
  primeiraConsulta: string;
  comPrimeiraConsulta: string;
}

const parseCSV = (csv: string): Tab4Patient[] => {
  const lines = csv.split("\n");
  const dataLines = lines.slice(4);

  return dataLines
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const fields: string[] = [];
      let current = "";
      let inQuotes = false;

      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if (char === "," && !inQuotes) {
          fields.push(current.trim());
          current = "";
        } else {
          current += char;
        }
      }
      fields.push(current.trim());

      const idade = parseInt(fields[7]) || 0;

      return {
        id: parseInt(fields[0]) || 0,
        equipe: fields[1] || "",
        microarea: fields[2] || "",
        nome: fields[3] || "",
        dataNascimento: fields[4] || "",
        cpfCns: fields[5] || "",
        sexo: fields[6] || "",
        idade,
        primeiraConsulta: fields[8] || "-",
        comPrimeiraConsulta: fields[9] || "NÃO",
      };
    })
    .filter((patient) => patient.id > 0);
};

const fetchTab4DataBruto = async (semCache: boolean): Promise<Tab4Patient[]> => {
  return parseCSV(await buscarAba(GID.b4Lista, { semCache }));
};

const fetchTab4Data = (): Promise<Tab4Patient[]> => carregarComGuarda("b4-escovacao", fetchTab4DataBruto);

export const useTab4Data = () => {
  return useQuery({
    queryKey: ["tab4-patients"],
    queryFn: fetchTab4Data,
    staleTime: 0,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
  });
};
