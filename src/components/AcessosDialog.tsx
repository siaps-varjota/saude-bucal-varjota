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

type Papel = "admin" | "staff" | null;
interface Conta {
  user_id: string;
  email: string;
  criada_em: string;
  confirmada: boolean;
  papel: Papel;
}

// As funções do banco ainda não estão nos tipos gerados do Supabase.
const db = supabase as unknown as SupabaseClient;

const listarContas = async (): Promise<Conta[]> => {
  const { data, error } = await db.rpc("listar_contas");
  if (error) throw new Error(error.message);
  return data ?? [];
};

const Lista = ({ meuEmail }: { meuEmail: string }) => {
  const queryClient = useQueryClient();
  const { data: contas, error, isLoading } = useQuery({ queryKey: ["contas"], queryFn: listarContas });
  const mudar = useMutation({
    mutationFn: async ({ conta, papel }: { conta: Conta; papel: Papel }) => {
      const { error } = await db.rpc("definir_acesso", { _user_id: conta.user_id, _papel: papel });
      if (error) throw new Error(error.message);
    },
    onSuccess: (_, { conta, papel }) => {
      toast.success(papel ? `${conta.email} liberado.` : `Acesso de ${conta.email} removido.`);
      return queryClient.invalidateQueries({ queryKey: ["contas"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) return <Loader2 className="mx-auto h-5 w-5 animate-spin" />;
  if (error) return <p className="text-sm text-destructive">Não foi possível carregar as contas: {error.message}</p>;

  // Quem espera liberação aparece primeiro.
  const ordenadas = [...(contas ?? [])].sort((a, b) => Number(!!a.papel) - Number(!!b.papel));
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
            {c.papel ? (
              <Badge variant="secondary">{c.papel === "admin" ? "Administrador" : "Liberado"}</Badge>
            ) : (
              <Badge variant="outline">{c.confirmada ? "Aguardando" : "E-mail não confirmado"}</Badge>
            )}
            {c.email !== meuEmail &&
              (c.papel ? (
                <Button
                  size="sm" variant="outline" disabled={mudar.isPending}
                  onClick={() => mudar.mutate({ conta: c, papel: null })}
                >
                  Remover acesso
                </Button>
              ) : (
                <Button
                  size="sm" disabled={mudar.isPending || !c.confirmada}
                  onClick={() => mudar.mutate({ conta: c, papel: "staff" })}
                >
                  Liberar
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
