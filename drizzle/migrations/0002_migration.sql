-- Tela "Acessos": pausar e negar contas.
-- Quem está em user_roles entra no painel. Pausar ou negar tira a pessoa de user_roles e
-- anota o motivo aqui, então a função fetch-sheet para de responder na mesma hora.
CREATE TABLE IF NOT EXISTS public.acessos_bloqueados (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  situacao text NOT NULL CHECK (situacao IN ('pausado', 'negado')),
  desde timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.acessos_bloqueados ENABLE ROW LEVEL SECURITY;

-- Cada pessoa só lê a própria situação, para o painel explicar por que não abriu.
REVOKE ALL ON public.acessos_bloqueados FROM anon, authenticated;
GRANT SELECT ON public.acessos_bloqueados TO authenticated;
GRANT ALL ON public.acessos_bloqueados TO service_role;

DROP POLICY IF EXISTS "Users can view their own block" ON public.acessos_bloqueados;
CREATE POLICY "Users can view their own block"
ON public.acessos_bloqueados FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- Ganha a coluna "situacao": aguardando, liberado, pausado ou negado.
DROP FUNCTION IF EXISTS public.listar_contas();
CREATE FUNCTION public.listar_contas()
RETURNS TABLE (
  user_id uuid, email text, criada_em timestamptz, confirmada boolean, papel text, situacao text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Só o administrador pode ver as contas.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT c.id, c.email, c.created_at, c.confirmada, c.papel,
    CASE WHEN c.papel IS NOT NULL THEN 'liberado' ELSE COALESCE(b.situacao, 'aguardando') END
  FROM (
    SELECT u.id, u.email::text AS email, u.created_at, u.email_confirmed_at IS NOT NULL AS confirmada,
      -- 'admin' vem antes de 'staff' no enum
      (SELECT r.role::text FROM public.user_roles r WHERE r.user_id = u.id ORDER BY r.role LIMIT 1) AS papel
    FROM auth.users u
  ) c
  LEFT JOIN public.acessos_bloqueados b ON b.user_id = c.id
  ORDER BY c.created_at DESC;
END;
$$;

-- Substitui definir_acesso.
DROP FUNCTION IF EXISTS public.definir_acesso(uuid, public.app_role);
CREATE OR REPLACE FUNCTION public.definir_situacao(_user_id uuid, _situacao text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Só o administrador pode mudar acessos.' USING ERRCODE = '42501';
  END IF;
  IF _situacao IS NULL OR _situacao NOT IN ('aguardando', 'liberado', 'pausado', 'negado') THEN
    RAISE EXCEPTION 'Situação inválida.';
  END IF;
  -- Evita o painel ficar sem nenhum administrador.
  IF _user_id = auth.uid() THEN
    RAISE EXCEPTION 'Você não pode mudar o seu próprio acesso.';
  END IF;
  -- Sem confirmação, a conta pode ter sido criada com o e-mail de outra pessoa.
  IF _situacao = 'liberado' AND NOT EXISTS (
    SELECT 1 FROM auth.users u WHERE u.id = _user_id AND u.email_confirmed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Esta conta ainda não confirmou o e-mail.';
  END IF;

  DELETE FROM public.user_roles r WHERE r.user_id = _user_id;
  DELETE FROM public.acessos_bloqueados b WHERE b.user_id = _user_id;
  IF _situacao = 'liberado' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (_user_id, 'staff');
  ELSIF _situacao IN ('pausado', 'negado') THEN
    INSERT INTO public.acessos_bloqueados (user_id, situacao) VALUES (_user_id, _situacao);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.listar_contas() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.definir_situacao(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listar_contas() TO authenticated;
GRANT EXECUTE ON FUNCTION public.definir_situacao(uuid, text) TO authenticated;
