// O Supabase devolve os erros em inglês; aqui ficam os mais comuns em português.
const ERROS: Record<string, string> = {
  invalid_credentials: "E-mail ou senha incorretos.",
  email_not_confirmed: "Falta confirmar o e-mail. Abra a mensagem “Confirm your signup” e clique em “Verify Email”.",
  user_already_exists: "Este e-mail já tem conta. Clique em “Já tem conta? Entrar”.",
  weak_password: "Senha fraca. Use uma senha mais longa, com letras e números.",
  same_password: "A senha nova precisa ser diferente da anterior.",
  over_email_send_rate_limit: "Muitos e-mails enviados. Espere alguns minutos e tente de novo.",
  over_request_rate_limit: "Muitas tentativas. Espere alguns minutos e tente de novo.",
};

export const mensagemDeErro = (err: unknown): string => {
  const codigo = (err as { code?: string } | null)?.code;
  if (codigo && ERROS[codigo]) return ERROS[codigo];
  return err instanceof Error ? err.message : "Falha na autenticação.";
};
