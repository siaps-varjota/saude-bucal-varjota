import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/**
 * verificando → sair (sem login) | bloqueado (conta sem liberação) | erro | liberado.
 * Isto só decide a tela; quem protege os dados é a função fetch-sheet.
 */
export type EstadoAcesso = "verificando" | "sair" | "bloqueado" | "erro" | "liberado";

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
    // user_roles ainda não está nos tipos gerados do Supabase.
    (supabase as unknown as SupabaseClient)
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .limit(2)
      .then(({ data, error }) => {
        if (!ativo) return;
        setEhAdmin(!!data?.some((p) => p.role === "admin"));
        setEstado(error ? "erro" : data?.length ? "liberado" : "bloqueado");
      });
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
