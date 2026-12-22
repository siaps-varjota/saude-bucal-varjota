import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const auth = vi.hoisted(() => ({ getSession: vi.fn(), resetPasswordForEmail: vi.fn(), updateUser: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));
import AuthPage from "@/pages/Auth";
import NovaSenha from "@/pages/NovaSenha";

const abrir = (pagina: JSX.Element) => render(<MemoryRouter>{pagina}</MemoryRouter>);
const sessao = (email: string | null) =>
  auth.getSession.mockResolvedValue({ data: { session: email ? { user: { email } } : null } });
const digitar = (campo: string, value: string) => fireEvent.change(screen.getByLabelText(campo), { target: { value } });

beforeEach(() => {
  vi.clearAllMocks();
  window.location.hash = "";
});

describe("esqueci minha senha", () => {
  it("pede só o e-mail e manda o link para /nova-senha", async () => {
    sessao(null);
    auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    abrir(<AuthPage />);
    fireEvent.click(screen.getByText("Esqueci minha senha"));
    expect(screen.queryByLabelText("Senha")).toBeNull();
    digitar("E-mail", "ana@x.com");
    fireEvent.click(screen.getByText("Enviar link"));
    await screen.findByText(/Se este e-mail tiver conta/);
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("ana@x.com", {
      redirectTo: `${window.location.origin}/nova-senha`,
    });
  });

  it("só salva quando as duas senhas são iguais", async () => {
    sessao("ana@x.com");
    auth.updateUser.mockResolvedValue({ error: { code: "same_password" } });
    abrir(<NovaSenha />);
    await screen.findByText("Conta: ana@x.com");
    digitar("Senha nova", "segredo1");
    digitar("Repita a senha nova", "segredo2");
    fireEvent.click(screen.getByText("Salvar e entrar"));
    await screen.findByText("As duas senhas não são iguais.");
    expect(auth.updateUser).not.toHaveBeenCalled();

    digitar("Repita a senha nova", "segredo1");
    fireEvent.click(screen.getByText("Salvar e entrar"));
    await waitFor(() => expect(auth.updateUser).toHaveBeenCalledWith({ password: "segredo1" }));
    await screen.findByText("A senha nova precisa ser diferente da anterior.");
  });

  it.each([["sem sessão", "", null], ["link com erro, mesmo com outra conta aberta", "#error=access_denied", "outra@x.com"]])(
    "oferece outro link: %s",
    async (_, hash, email) => {
      window.location.hash = hash;
      sessao(email);
      abrir(<NovaSenha />);
      await screen.findByText("Pedir outro link");
      expect(screen.queryByText("Salvar e entrar")).toBeNull();
    },
  );
});
