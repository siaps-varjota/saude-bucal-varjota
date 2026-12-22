import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

type Sessao = { access_token: string; user: { id: string; email: string } } | null;
const mock = vi.hoisted(() => ({
  sessao: null as unknown,
  papeis: { data: [] as unknown[] | null, error: null as unknown },
  bloqueio: [] as unknown[],
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: mock.sessao } }),
      onAuthStateChange: (cb: (e: string, s: unknown) => void) => {
        cb("INITIAL_SESSION", mock.sessao);
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      signOut: async () => ({}),
    },
    from: (tabela: string) => ({
      select: () => ({
        eq: () => ({
          limit: async () => (tabela === "user_roles" ? mock.papeis : { data: mock.bloqueio, error: null }),
        }),
      }),
    }),
  },
}));

import { useAuth } from "@/hooks/useAuth";
import { buscarAbas } from "@/lib/planilha";

const logado: Sessao = { access_token: "tok", user: { id: "u1", email: "a@b.c" } };

describe("useAuth", () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
  );
  it.each([
    ["sair", null, { data: [], error: null }],
    ["aguardando", logado, { data: [], error: null }],
    ["pausado", logado, { data: [], error: null }, [{ situacao: "pausado" }]],
    ["negado", logado, { data: [], error: null }, [{ situacao: "negado" }]],
    ["erro", logado, { data: null, error: { message: "x" } }],
    ["liberado", logado, { data: [{ role: "staff" }], error: null }],
  ])("%s", async (esperado, sessao, papeis, bloqueio = []) => {
    mock.bloqueio = bloqueio;
    mock.sessao = sessao;
    mock.papeis = papeis;
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.estado).toBe(esperado));
  });
});

describe("buscarAbas", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubEnv("VITE_SUPABASE_URL", "https://x.supabase.co");
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    mock.sessao = logado;
  });

  it("não chama o servidor sem login", async () => {
    mock.sessao = null;
    await expect(buscarAbas(["1"])).rejects.toThrow("Entre de novo");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("manda o token, respeita a ordem e divide pedidos iguais simultâneos", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ abas: { "1": "um", "2": "dois" } })));
    const [a, b] = await Promise.all([buscarAbas(["2", "1"]), buscarAbas(["2", "1"])]);
    expect(a).toEqual(["dois", "um"]);
    expect(b).toEqual(a);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer tok");
  });

  it("mostra o motivo devolvido pelo servidor", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: "Conta ainda não liberada." }), { status: 403 }));
    await expect(buscarAbas(["1"])).rejects.toThrow("Conta ainda não liberada.");
  });
});
