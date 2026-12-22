import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/**
 * verificando → sair (sem login) | aguardando | pausado | negado | erro | liberado.
 * Isto só decide a tela; quem protege os dados é a função fetch-sheet.
 */
export type EstadoAcesso = "verificando" | "sair" | "aguardando" | "pausado" | "negado" | "erro" | "liberado";

export const useAuth = () => {
  const queryClient = useQueryClient();
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [email, setEmail] = useState("");
  const [estado, setEstado] = useState<EstadoAcesso>("verificando");
  const [ehAdmin, setEhAdmin] = useState(false);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    // Dispara também com a sessão inicial (INITIAL_SESSION).
    const { data } = supabase.auth.onAuthStateChange((_evento, session) => {
      setUserId(session?.user.id ?? null);
      setEmail(session?.user.email ?? "");
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (userId === undefined) return;
    if (userId === null) {
      queryClient.clear(); // não deixa lista de pacientes na memória depois de sair
      setEhAdmin(false);
      setEstado("sair");
      return;
    }
    let ativo = true;
    setEstado("verificando");
    // As tabelas de acesso podem não estar nos tipos gerados do Supabase.
    const db = supabase as unknown as SupabaseClient;
    (async () => {
      const papeis = await db.from("user_roles").select("role").eq("user_id", userId).limit(2);
      let novo: EstadoAcesso = papeis.error ? "erro" : "liberado";
      if (!papeis.error && !papeis.data.length) {
        const bloqueio = await db.from("acessos_bloqueados").select("situacao").eq("user_id", userId).limit(1);
        novo = bloqueio.data?.[0]?.situacao ?? "aguardando";
      }
      if (!ativo) return;
      setEhAdmin(!!papeis.data?.some((p) => p.role === "admin"));
      setEstado(novo);
    })();
    return () => {
      ativo = false;
    };
  }, [userId, tentativa, queryClient]);

  const logout = useCallback(() => {
    supabase.auth.signOut();
  }, []);
  const verificarDeNovo = useCallback(() => setTentativa((t) => t + 1), []);

  return { estado, email, ehAdmin, logout, verificarDeNovo };
};
