import { describe, it, expect } from "vitest";
import { mesesDoQuadrimestre, mesesDecorridosDoQuadrimestre, quadDaVisao, visaoEfetiva, ehMesAtual } from "@/lib/visaoEquipes";

const hoje = new Date(2026, 11, 6); // 06/dez/2026

describe("visão por equipe", () => {
  it("lista os meses do quadrimestre no formato do Resultado Final", () => {
    expect(mesesDoQuadrimestre("Q3-2026")).toEqual(["Set/2026", "Out/2026", "Nov/2026", "Dez/2026"]);
    expect(mesesDoQuadrimestre("Q1-2027")).toEqual(["Jan/2027", "Fev/2027", "Mar/2027", "Abr/2027"]);
  });

  it("só oferece meses que já começaram", () => {
    expect(mesesDecorridosDoQuadrimestre("Q3-2026", new Date(2026, 9, 20))).toEqual(["Set/2026", "Out/2026"]);
    expect(mesesDecorridosDoQuadrimestre("Q3-2026", hoje)).toHaveLength(4);
  });

  it("usa o quadrimestre do filtro quando há um só; senão o atual", () => {
    expect(quadDaVisao(["Q2-2026"], hoje)).toBe("Q2-2026");
    expect(quadDaVisao([], hoje)).toBe("Q3-2026");
    expect(quadDaVisao(["Q1-2026", "Q2-2026"], hoje)).toBe("Q3-2026");
  });

  it("mês fora do quadrimestre volta para a média do quadrimestre", () => {
    expect(visaoEfetiva("Dez/2026", "Q3-2026", hoje)).toBe("Dez/2026");
    expect(visaoEfetiva("Dez/2026", "Q2-2026", hoje)).toBe("quad");
    expect(visaoEfetiva("padrao", "Q2-2026", hoje)).toBe("padrao");
  });

  it("identifica o mês atual", () => {
    expect(ehMesAtual("Dez/2026", hoje)).toBe(true);
    expect(ehMesAtual("Nov/2026", hoje)).toBe(false);
  });
});
