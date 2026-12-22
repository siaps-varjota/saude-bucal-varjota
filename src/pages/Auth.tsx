import { useEffect, useState, FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { mensagemDeErro } from "@/lib/authErros";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertCircle, Loader2 } from "lucide-react";

// Aceita apenas caminhos relativos da mesma origem.
export const safeNext = (value: string | null) =>
  value && value.startsWith("/") && !value.startsWith("//") ? value : "/";

type Modo = "signin" | "signup" | "esqueci";
const TITULO: Record<Modo, string> = {
  signin: "Entrar",
  signup: "Criar conta",
  esqueci: "Esqueci minha senha",
};

const AuthPage = () => {
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const pediuLink = params.get("modo") === "esqueci";

  const [mode, setMode] = useState<Modo>(pediuLink ? "esqueci" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (pediuLink) return; // pede outro link mesmo com uma conta aberta no navegador
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) window.location.replace(next);
    });
  }, [next, pediuLink]);

  const trocarModo = (novo: Modo) => {
    setMode(novo);
    setError(null);
    setInfo(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        window.location.replace(next);
      } else if (mode === "esqueci") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/nova-senha`,
        });
        if (error) throw error;
        // Não diz se a conta existe, para ninguém descobrir quem usa o painel.
        setInfo(
          "Se este e-mail tiver conta, vai chegar uma mensagem em inglês sobre redefinir a senha (“Reset your password”). Abra e clique no botão para criar a senha nova. Veja também o spam.",
        );
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}${next}` },
        });
        if (error) throw error;
        setInfo(
          "Conta criada. Você vai receber um e-mail em inglês, com o assunto “Confirm your signup”. Abra e clique em “Verify Email” para confirmar (veja também o spam). Depois peça ao administrador para liberar seu acesso.",
        );
        setMode("signin");
      }
    } catch (err) {
      setError(mensagemDeErro(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{TITULO[mode]}</CardTitle>
          <p className="text-sm text-muted-foreground">
            Conta de acesso do painel de Saúde Bucal de Varjota
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>
            {mode !== "esqueci" && (
              <div className="space-y-2">
                <Label htmlFor="password">Senha</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                />
              </div>
            )}
            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {info && <p className="text-sm text-muted-foreground">{info}</p>}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {mode === "esqueci" ? "Enviar link" : TITULO[mode]}
            </Button>
          </form>

          {mode === "signin" && (
            <button
              type="button"
              className="mt-4 w-full text-center text-sm text-muted-foreground underline"
              onClick={() => trocarModo("esqueci")}
            >
              Esqueci minha senha
            </button>
          )}
          <button
            type="button"
            className="mt-4 w-full text-center text-sm text-muted-foreground underline"
            onClick={() => trocarModo(mode === "signin" ? "signup" : "signin")}
          >
            {mode === "signin" ? "Não tem conta? Criar conta" : mode === "signup" ? "Já tem conta? Entrar" : "Voltar para entrar"}
          </button>
        </CardContent>
      </Card>
    </div>
  );
};

export default AuthPage;
