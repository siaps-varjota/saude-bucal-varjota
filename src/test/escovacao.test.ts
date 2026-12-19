import { describe, expect, it } from "vitest";
import { escovacaoDoMes, parseAbaEscovacao } from "@/lib/escovacao";
import { calcularResultadoFinal } from "@/hooks/useResultadoFinal";
import type { Tab4Patient } from "@/hooks/useTab4Data";

const CSV = [
  "Equipe,09/2026,10/2026,11/2026,12/2026",
  "ESB PEDREIRAS,0,31,43,0",
  "ESB CENTRO,0,11,113,20",
  "ESB CROATÁ/JATOBÁ,27,19,13,20",
].join("\n");

const crianca = (id: number, equipe: string, data = "-"): Tab4Patient => ({
  id, equipe, microarea: "1", nome: `C${id}`, dataNascimento: "01/01/2017", cpfCns: "", sexo: "F",
  idade: 9, primeiraConsulta: data, comPrimeiraConsulta: data === "-" ? "NÃO" : data,
});

describe("aba ESCOVAÇÃO (B4)", () => {
  it("lê o numerador por equipe e mês", () => {
    const d = parseAbaEscovacao(CSV);
    expect([...d.meses]).toEqual(["09/2026", "10/2026", "11/2026", "12/2026"]);
    expect(escovacaoDoMes(d, "11/2026", "ESB CENTRO")).toBe(113);
    expect(escovacaoDoMes(d, "09/2026", ["ESB CROATA/JATOBA"])).toBe(27);
    expect(escovacaoDoMes(d, "10/2026")).toBe(61);
    expect(escovacaoDoMes(d, "08/2026", "ESB CENTRO")).toBeNull();
  });

  it("calcB4 usa a aba nos meses dela e a B4 LISTA como denominador", () => {
    const d = parseAbaEscovacao(CSV);
    // 200 crianças na ESB CENTRO; a lista tem 1 escovação em 11/2026, mas a aba diz 113.
    const tab4 = Array.from({ length: 200 }, (_, i) => crianca(i + 1, "ESB CENTRO", i === 0 ? "10/11/2026" : "-"));
    const { porEquipe } = calcularResultadoFinal(
      [], [], [], tab4, [], [], "Q3-2026", "all", { porEquipe: {}, total: 0 }, undefined, [], undefined, d,
    );
    const b4 = porEquipe.find((e) => e.equipe === "ESB CENTRO")!.indicadores.find((i) => i.indicador === "Escovação Supervisionada")!;
    const nov = b4.mesesDetalhe?.find((m) => m.mes.toLowerCase().startsWith("nov"));
    expect(nov).toMatchObject({ numerador: 113, denominador: 200 });
  });
});
