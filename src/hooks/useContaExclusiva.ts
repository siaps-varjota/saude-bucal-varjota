import { useEffect, useState } from "react";

// Conta que vê os blocos ainda em avaliação. Fica como SHA-256 do e-mail porque o
// repositório é público. Isto só esconde o bloco na tela: quem protege os dados é a fetch-sheet.
const HASH_CONTA = "8b4246726b610b9c8ed068ea3505a03a36722ddfd48628b36f69066062e32c92";

export const ehContaExclusiva = async (email: string): Promise<boolean> => {
  const bytes = new TextEncoder().encode(email.trim().toLowerCase());
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  return hash === HASH_CONTA;
};

/** false até a conferência terminar, e também se ela falhar. */
export const useContaExclusiva = (email: string): boolean => {
  const [emailLiberado, setEmailLiberado] = useState<string | null>(null);
  useEffect(() => {
    let ativo = true;
    ehContaExclusiva(email)
      .then((ok) => { if (ativo) setEmailLiberado(ok ? email : null); })
      .catch(() => { if (ativo) setEmailLiberado(null); });
    return () => { ativo = false; };
  }, [email]);
  return !!email && emailLiberado === email;
};
