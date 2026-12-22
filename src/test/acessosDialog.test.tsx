import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
import { AcessosDialog } from "@/components/AcessosDialog";

const conta = (id: string, papel: string | null, confirmada = true, situacao?: string) => ({
  user_id: id, email: `${id}@x.com`, criada_em: "2026-12-21T12:00:00Z", confirmada, papel,
  situacao: situacao ?? (papel ? "liberado" : "aguardando"),
});

describe("AcessosDialog", () => {
  it("libera quem espera, bloqueia sem confirmação e não mostra ação na própria conta", async () => {
    rpc.mockImplementation(async (nome: string) =>
      nome === "listar_contas"
        ? { data: [conta("eu", "admin"), conta("ana", "staff"), conta("novo", null), conta("semconf", null, false), conta("bia", null, true, "pausado"), conta("ze", null, true, "negado")], error: null }
        : { data: null, error: null },
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AcessosDialog meuEmail="eu@x.com" />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByText("Acessos"));
    await screen.findByText("novo@x.com");

    const liberar = screen.getAllByText("Liberar") as HTMLButtonElement[];
    expect(liberar.map((b) => b.disabled)).toEqual([false, true, false]);
    expect(screen.getAllByText("Remover acesso")).toHaveLength(1);

    fireEvent.click(liberar[0]);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("definir_situacao", { _user_id: "novo", _situacao: "liberado" }));

    for (const [texto, id, situacao] of [["Pausar", "ana", "pausado"], ["Reativar", "bia", "liberado"], ["Negar", "novo", "negado"]]) {
      await waitFor(() => expect((screen.getAllByText(texto)[0] as HTMLButtonElement).disabled).toBe(false));
      fireEvent.click(screen.getAllByText(texto)[0]);
      await waitFor(() => expect(rpc).toHaveBeenCalledWith("definir_situacao", { _user_id: id, _situacao: situacao }));
    }
  });

  it("mostra a conta nova no topo, da mais recente para a mais antiga", async () => {
    const em = (c: ReturnType<typeof conta>, dia: string) => ({ ...c, criada_em: `2026-12-${dia}T12:00:00Z` });
    rpc.mockResolvedValue({
      data: [em(conta("ana", "staff"), "23"), em(conta("antiga", null), "20"), em(conta("nova", null), "22")],
      error: null,
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AcessosDialog meuEmail="eu@x.com" />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByText("Acessos"));
    await screen.findByText("nova@x.com");
    expect(screen.getAllByText(/@x\.com$/).map((e) => e.textContent)).toEqual(["nova@x.com", "antiga@x.com", "ana@x.com"]);
  });
});
