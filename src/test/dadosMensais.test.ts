import { describe, expect, it } from "vitest";
import { montarDadosMensais, parseAbaMensal, somarMes } from "@/lib/dadosMensais";
import { calcularResultadoFinal } from "@/hooks/useResultadoFinal";
import type { Patient } from "@/hooks/usePatientData";
import type { TratamentoPatient } from "@/hooks/useTratamentoData";

const CSV_NOV = [
  "INE,B1 Numerador,B1 Denominador,B1 (%),,B2 Numerador,B2 Denominador,B2 (%),,B3 Numerador",
  "0001951963 - ESB - PEDREIRA,107,0,0,,236,107,\"220,56\",,21",
  "0001951157 - ESB - CENTRO,51,0,0,,24,51,\"47,06\",,20",
  "0001951823 - ESB - EMPRESTIMO,22,0,0,,23,22,\"104,55\",,3",
].join("\n");

const CSV_SET = [
  "INE,B1 Numerador,B1 Denominador,B1 (%),,B2 Numerador,B2 Denominador,B2 (%)",
  "0001951963 - ESB - PEDREIRA,40,0,0,,20,40,50",
  "0001951157 - ESB - CENTRO,10,0,0,,5,10,50",
].join("\n");

const dados = montarDadosMensais([
  ...parseAbaMensal(CSV_NOV, "11/2026"),
  ...parseAbaMensal(CSV_SET, "09/2026"),
]);

describe("abas mensais de B1/B2", () => {
  it("lê a aba e troca o INE pelo nome da equipe do painel", () => {
    const linhas = parseAbaMensal(CSV_NOV, "11/2026");
    expect(linhas.map((l) => l.equipe)).toEqual(["ESB PEDREIRAS", "ESB CENTRO", "ESB EMPRÉSTIMOS"]);
    expect(linhas[0]).toMatchObject({ numB1: 107, numB2: 236, denB2: 107 });
  });

  it("soma por equipe (com ESF/sem acento) e o município inteiro", () => {
    expect(somarMes(dados, "11/2026", ["ESF EMPRESTIMOS"]).numB1).toBe(22);
    expect(somarMes(dados, "11/2026", ["ESB PEDREIRAS", "ESB CENTRO"])).toMatchObject({ numB1: 158, numB2: 260, denB2: 158 });
    expect(somarMes(dados, "11/2026")).toMatchObject({ numB1: 180, temDado: true });
    expect(somarMes(dados, "10/2026").temDado).toBe(false);
  });
});

describe("resultado final usa as abas mensais e não as listas", () => {
  // Lista B1/B2 com contagens diferentes das abas: não pode influenciar o resultado.
  const paciente = {
    id: 1, equipe: "ESB PEDREIRAS", microarea: "1", nome: "", dataNascimento: "",
    cpfCns: "", sexo: "", idade: 0, primeiraConsulta: "05/11/2026",
  };
  const patients: Patient[] = [{ ...paciente, comPrimeiraConsulta: "SIM" }];
  const tratamento: TratamentoPatient[] = [{ ...paciente, tratamentoConcluido: "06/11/2026", comTratamentoConcluido: "Concluído" }];

  it("B1: numerador da aba do mês; B2: numerador e denominador da aba do mês", () => {
    const { porEquipe } = calcularResultadoFinal(
      patients, tratamento, [], [], [], [], "Q3-2026", "all",
      { porEquipe: { "ESB PEDREIRAS": 2000 }, total: 2000 }, undefined, ["09/2026", "11/2026"], dados,
    );
    const ped = porEquipe.find((e) => e.equipe === "ESB PEDREIRAS")!;
    const b1 = ped.indicadores.find((i) => i.indicador === "1ª Consulta Odontológica")!;
    const b2 = ped.indicadores.find((i) => i.indicador === "Tratamento Concluído")!;

    expect(b1.mesesDetalhe.map((m) => m.numerador)).toEqual([40, 107]);
    expect(b1.mesesDetalhe.map((m) => m.denominador)).toEqual([2000, 2000]);
    expect(b2.mesesDetalhe.map((m) => [m.numerador, m.denominador])).toEqual([[20, 40], [236, 107]]);
    expect(b2.mesesDetalhe[1].porcentagem).toBe(100); // teto do B2
  });
});
