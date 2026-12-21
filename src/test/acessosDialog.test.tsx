import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
import { AcessosDialog } from "@/components/AcessosDialog";

const conta = (id: string, papel: string | null, confirmada = true) => ({
  user_id: id, email: `${id}@x.com`, criada_em: "2026-12-21T12:00:00Z", confirmada, papel,
});

describe("AcessosDialog", () => {
  it("libera quem espera, bloqueia sem confirmação e não mostra ação na própria conta", async () => {
    rpc.mockImplementation(async (nome: string) =>
      nome === "listar_contas"
        ? { data: [conta("eu", "admin"), conta("ana", "staff"), conta("novo", null), conta("semconf", null, false)], error: null }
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
    expect(liberar.map((b) => b.disabled)).toEqual([false, true]);
    expect(screen.getAllByText("Remover acesso")).toHaveLength(1);

    fireEvent.click(liberar[0]);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("definir_acesso", { _user_id: "novo", _papel: "staff" }));
  });
});
