import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { ResultadoFinalTab } from "@/components/dashboard/ResultadoFinalTab";
import type { EquipeResult } from "@/hooks/useResultadoFinal";

const equipe = (nome: string, nota: number): EquipeResult => ({
  equipe: nome,
  indicadores: [],
  notaFinal: nota,
  desempate: nota * 100,
});

describe("Ranking do Resultado Final: clique no card da equipe", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("rola até a tabela da equipe e a destaca", () => {
    const porEquipe = [equipe("ESB CENTRO", 9.5), equipe("ESB ARARINHA", 9.5), equipe("ESB PEDREIRAS", 8)];
    render(
      <ResultadoFinalTab
        geral={equipe("Geral", 9)}
        porEquipe={porEquipe}
        quadrimestre="Q3-2026"
        onQuadrimestreChange={() => {}}
        equipe="all"
        onEquipeChange={() => {}}
        equipeOptions={porEquipe.map((e) => e.equipe)}
      />,
    );

    const tabela = document.getElementById("resultado-esb-pedreiras");
    expect(tabela).not.toBeNull();

    // O card do ranking é um botão acessível com o nome da equipe
    const cards = screen.getAllByTitle("Ver resultado de ESB PEDREIRAS por indicador");
    expect(cards.length).toBeGreaterThan(0);
    act(() => { fireEvent.click(cards[cards.length - 1]); });

    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    const chamado = (Element.prototype.scrollIntoView as ReturnType<typeof vi.fn>).mock.contexts[0] as Element;
    expect(chamado.id).toBe("resultado-esb-pedreiras");
    expect(tabela!.className).toContain("ring-2");
  });
});
