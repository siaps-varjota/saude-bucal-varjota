import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Loader2, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";

type Situacao = "aguardando" | "liberado" | "pausado" | "negado";
interface Conta {
  user_id: string;
  email: string;
  criada_em: string;
  confirmada: boolean;
  papel: "admin" | "staff" | null;
  situacao: Situacao;
}

const ROTULO: Record<Situacao, string> = {
  aguardando: "Aguardando",
  liberado: "Liberado",
  pausado: "Pausado",
  negado: "Negado",
};
const AVISO: Record<Situacao, string> = {
  aguardando: "voltou para aguardando.",
  liberado: "liberado.",
  pausado: "pausado.",
  negado: "negado.",
};
// O que o administrador pode fazer em cada situação; a primeira ação é a principal.
const ACOES: Record<Situacao, { texto: string; para: Situacao }[]> = {
  aguardando: [{ texto: "Liberar", para: "liberado" }, { texto: "Negar", para: "negado" }],
  liberado: [{ texto: "Pausar", para: "pausado" }, { texto: "Remover acesso", para: "aguardando" }],
  pausado: [{ texto: "Reativar", para: "liberado" }, { texto: "Negar", para: "negado" }],
  negado: [{ texto: "Liberar", para: "liberado" }],
};
const ORDEM: Situacao[] = ["aguardando", "liberado", "pausado", "negado"];

// As funções do banco ainda não estão nos tipos gerados do Supabase.
const db = supabase as unknown as SupabaseClient;

const listarContas = async (): Promise<Conta[]> => {
  const { data, error } = await db.rpc("listar_contas");
  if (error) throw new Error(error.message);
  return data ?? [];
};

const Lista = ({ meuEmail }: { meuEmail: string }) => {
  const queryClient = useQueryClient();
  const { data: contas, error, isLoading } = useQuery({
    queryKey: ["contas"],
    queryFn: listarContas,
    // Com a tela aberta, uma conta nova aparece sem precisar recarregar.
    refetchInterval: 30_000,
  });
  const mudar = useMutation({
    mutationFn: async ({ conta, para }: { conta: Conta; para: Situacao }) => {
      const { error } = await db.rpc("definir_situacao", { _user_id: conta.user_id, _situacao: para });
      if (error) throw new Error(error.message);
    },
    onSuccess: (_, { conta, para }) => {
      toast.success(`${conta.email} ${AVISO[para]}`);
      return queryClient.invalidateQueries({ queryKey: ["contas"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) return <Loader2 className="mx-auto h-5 w-5 animate-spin" />;
  if (error) return <p className="text-sm text-destructive">Não foi possível carregar as contas: {error.message}</p>;

  // Quem espera liberação aparece primeiro; em cada grupo, a conta mais nova no topo.
  const ordenadas = [...(contas ?? [])].sort(
    (a, b) =>
      ORDEM.indexOf(a.situacao) - ORDEM.indexOf(b.situacao) || Date.parse(b.criada_em) - Date.parse(a.criada_em),
  );
  return (
    <ul className="divide-y">
      {ordenadas.map((c) => (
        <li key={c.user_id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div className="min-w-0">
            <p className="break-all text-sm font-medium">{c.email}</p>
            <p className="text-xs text-muted-foreground">
              Criada em {new Date(c.criada_em).toLocaleDateString("pt-BR")}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={c.situacao === "liberado" ? "secondary" : c.situacao === "negado" ? "destructive" : "outline"}>
              {c.papel === "admin"
                ? "Administrador"
                : c.situacao === "aguardando" && !c.confirmada
                  ? "E-mail não confirmado"
                  : ROTULO[c.situacao]}
            </Badge>
            {c.email !== meuEmail &&
              ACOES[c.situacao]?.map(({ texto, para }, i) => (
                <Button
                  key={para}
                  size="sm"
                  variant={i === 0 && para === "liberado" ? "default" : "outline"}
                  disabled={mudar.isPending || (para === "liberado" && !c.confirmada)}
                  onClick={() => mudar.mutate({ conta: c, para })}
                >
                  {texto}
                </Button>
              ))}
          </div>
        </li>
      ))}
    </ul>
  );
};

/** Só aparece para administradores; quem protege de fato são as funções do banco. */
export const AcessosDialog = ({ meuEmail }: { meuEmail: string }) => {
  const [aberto, setAberto] = useState(false);
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button variant="outline" className="gap-2">
          <Users className="h-4 w-4" />
          Acessos
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Acessos ao painel</DialogTitle>
          <DialogDescription>
            Libere só quem você conhece: a conta liberada vê a lista de pacientes com CPF.
          </DialogDescription>
        </DialogHeader>
        {aberto && <Lista meuEmail={meuEmail} />}
      </DialogContent>
    </Dialog>
  );
};
