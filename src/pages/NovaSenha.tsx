import { useEffect, useState, FormEvent } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { mensagemDeErro } from "@/lib/authErros";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2 } from "lucide-react";

/** Destino do link de "Esqueci minha senha": o link já entra na conta e aqui a pessoa cria a senha nova. */
const NovaSenha = () => {
  // Link vencido ou já usado volta com "#error=...". Nesse caso não vale uma sessão antiga do navegador.
  const [linkComErro] = useState(() => new URLSearchParams(window.location.hash.slice(1)).has("error"));
  // undefined = conferindo o link; null = link sem validade
  const [email, setEmail] = useState<string | null | undefined>(linkComErro ? null : undefined);
  const [senha, setSenha] = useState("");
  const [repetida, setRepetida] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (linkComErro) return;
    // getSession espera o Supabase terminar de ler o link.
    supabase.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? null));
  }, [linkComErro]);

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (senha !== repetida) {
      setErro("As duas senhas não são iguais.");
      return;
    }
    setErro(null);
    setSalvando(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    if (error) {
      setErro(mensagemDeErro(error));
      setSalvando(false);
      return;
    }
    window.location.replace("/");
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{email === null ? "Link vencido" : "Criar senha nova"}</CardTitle>
          {email && <p className="break-all text-sm text-muted-foreground">Conta: {email}</p>}
        </CardHeader>
        <CardContent>
          {email === undefined && <Loader2 className="mx-auto h-5 w-5 animate-spin" />}
          {email === null && (
            <div className="space-y-4 text-sm text-muted-foreground">
              <p>Este link já foi usado ou passou do prazo. Peça outro para criar a senha nova.</p>
              <Button asChild className="w-full">
                <Link to="/auth?modo=esqueci">Pedir outro link</Link>
              </Button>
            </div>
          )}
          {email && (
            <form onSubmit={salvar} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="senha">Senha nova</Label>
                <Input
                  id="senha"
                  type="password"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  required
                  minLength={6}
                  autoComplete="new-password"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="repetida">Repita a senha nova</Label>
                <Input
                  id="repetida"
                  type="password"
                  value={repetida}
                  onChange={(e) => setRepetida(e.target.value)}
                  required
                  minLength={6}
                  autoComplete="new-password"
                />
              </div>
              {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
              <Button type="submit" className="w-full" disabled={salvando}>
                {salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Salvar e entrar
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default NovaSenha;
