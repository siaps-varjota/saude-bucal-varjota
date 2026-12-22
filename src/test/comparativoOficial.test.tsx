import { describe, it, expect, beforeAll } from "vitest";
import { webcrypto } from "node:crypto";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { ComparativoOficialPreliminar } from "@/components/dashboard/ComparativoOficialPreliminar";
import { ehContaExclusiva } from "@/hooks/useContaExclusiva";
import { type FontesPreliminares, mesesDoComparativo, montarComparativo, preliminarDoMes } from "@/lib/comparativoOficial";
import { makeOficialKey, type OficialData, type OficialRow } from "@/hooks/useOficialData";
import { montarDadosMensais } from "@/lib/dadosMensais";
import type { Tab4Patient } from "@/hooks/useTab4Data";

const linhaOficial = (mes: string, equipe: string, v: Partial<OficialRow> = {}): OficialRow => ({
  mes, equipe,
  numB1: 10, denB1: 1000, numB2: 8, denB2: 10, numB3: 11, denB3: 100,
  numB4: 2, denB4: 100, numB5: 70, denB5: 100, numB6: 9, denB6: 100, ...v,
});
const oficial = (...rows: OficialRow[]): OficialData => ({
  rows, index: new Map(rows.map((r) => [makeOficialKey(r.mes, r.equipe), r])),
});

const CENTRO = "ESB CENTRO";
const ARARINHA = "ESB ARARINHA";
const crianca = (equipe: string) => ({ equipe, primeiraConsulta: "" }) as Tab4Patient;

const fontes: FontesPreliminares = {
  patients: [], tratamentoPatients: [],
  tab3Patients: [
    { equipe: CENTRO, exodontias: 5, totalAtendimentos: 100, porcentagem: 5, mesAno: "março/2026" },
    { equipe: ARARINHA, exodontias: 50, totalAtendimentos: 100, porcentagem: 50, mesAno: "março/2026" },
  ],
  tab4Patients: [...Array(100)].map(() => crianca(CENTRO)),
  tab5Patients: [{ equipe: CENTRO, preventivos: 70, totalIndividuais: 100, porcentagem: 70, mesAno: "março/2026" }],
  tab6Patients: [{ equipe: CENTRO, exodontias: 7, totalProcedimentos: 100, porcentagem: 7, mesAno: "março/2026" }],
  denominadorB1Data: { porEquipe: { "ESB SEDE 1": 1000 }, total: 1000 },
  dadosMensais: montarDadosMensais([{ mes: "03/2026", equipe: CENTRO, numB1: 20, numB2: 12, denB2: 10 }]),
};
const comparar = (of: OficialData, equipe?: string, mes = "03/2026") =>
  Object.fromEntries(montarComparativo(preliminarDoMes(fontes, mes), of, mes, equipe).map((l) => [l.codigo, l]));

describe("comparativo oficial × preliminar", () => {
  it("lê os dois lados separados nos 6 indicadores", () => {
    const l = comparar(oficial(linhaOficial("03/2026", "ESF SEDE 1")), CENTRO);
    expect(Object.keys(l)).toEqual(["B1", "B2", "B3", "B4", "B5", "B6"]);
    expect(l.B1.preliminar?.porcentagem).toBeCloseTo(2);
    expect(l.B1.oficial?.porcentagem).toBeCloseTo(1);
    expect(l.B1.diferenca).toBeCloseTo(-1);
    expect(l.B2.preliminar?.porcentagem).toBe(100); // teto do B2
    expect(l.B2.preliminar?.numerador).toBe(12);
    expect([l.B3.preliminar?.conceito, l.B3.oficial?.conceito]).toEqual(["otimo", "bom"]);
    expect(l.B3.mesmoConceito).toBe(false);
    expect(l.B5.diferenca).toBe(0);
    expect(l.B5.mesmoConceito).toBe(true);
    expect([l.B6.preliminar?.conceito, l.B6.oficial?.conceito]).toEqual(["bom", "otimo"]);
  });

  it("no município, soma só as equipes que têm os dois lados", () => {
    const l = comparar(oficial(linhaOficial("03/2026", CENTRO)));
    expect(l.B3.preliminar).toMatchObject({ numerador: 5, denominador: 100 });
    expect(l.B3.equipes).toBe(1);
  });

  it("falta de dado vira null, não zero", () => {
    const l = comparar(oficial(linhaOficial("03/2026", CENTRO, { numB6: 0, denB6: 0 })), CENTRO);
    expect(l.B6.oficial).toBeNull();
    expect(l.B6.diferenca).toBeNull();
    expect(l.B4.preliminar).toBeNull(); // mês sem coluna na aba ESCOVAÇÃO e sem datas
  });

  it("lista os meses até o atual e marca os que não têm oficial", () => {
    expect(mesesDoComparativo(oficial(linhaOficial("12/2025", CENTRO)), new Date(2026, 1, 10))).toEqual([
      { mes: "02/2026", temOficial: false }, { mes: "01/2026", temOficial: false }, { mes: "12/2025", temOficial: true },
    ]);
  });
});

describe("card do comparativo", () => {
  it("abre no último mês com oficial e troca de mês", () => {
    render(<ComparativoOficialPreliminar {...fontes} equipeOptions={[CENTRO, ARARINHA]}
      oficialData={oficial(linhaOficial("02/2026", CENTRO, { numB1: 5 }), linhaOficial("03/2026", CENTRO))} />);
    const linhaB1 = () => screen.getByText(/B1 · /).closest("tr")!;
    expect(screen.getAllByRole("row")).toHaveLength(7);
    expect(within(linhaB1()).getByText("−1,00 p.p.")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Mês anterior"));
    expect(within(linhaB1()).getByText("0,50%")).toBeInTheDocument();
    expect(within(linhaB1()).getByText("Sem dado")).toBeInTheDocument();
    expect(screen.getByLabelText("Mês anterior")).toBeDisabled();
  });

  it("não quebra sem nenhum dado oficial", () => {
    render(<ComparativoOficialPreliminar {...fontes} equipeOptions={[]} />);
    expect(screen.getByText(/ainda não está na planilha/)).toBeInTheDocument();
  });
});

describe("conta que vê o comparativo", () => {
  beforeAll(() => {
    if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, "crypto", { value: webcrypto });
  });
  it("recusa outras contas", async () => {
    expect(await ehContaExclusiva("outra@exemplo.com")).toBe(false);
    expect(await ehContaExclusiva("")).toBe(false);
  });
});
