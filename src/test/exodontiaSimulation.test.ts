import { describe, expect, it } from "vitest";
import { exodontiaSimulationDeltas } from "@/lib/exodontiaSimulation";

describe("exodontias na simulação", () => {
  it("soma cada exodontia ao numerador e denominador de B3 e somente ao denominador de B5", () => {
    expect(exodontiaSimulationDeltas(3)).toEqual({ b3Numerador: 3, b3Denominador: 3, b5Denominador: 3 });
  });
  it("não altera os resultados sem exodontias adicionadas", () => {
    expect(exodontiaSimulationDeltas(0)).toEqual({ b3Numerador: 0, b3Denominador: 0, b5Denominador: 0 });
  });
});