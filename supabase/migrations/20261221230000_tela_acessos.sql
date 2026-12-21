-- Tela "Acessos" do painel: o administrador vê as contas e libera ou remove com um clique.
-- As duas funções rodam com permissão elevada, por isso conferem primeiro se quem chama é admin.

CREATE OR REPLACE FUNCTION public.listar_contas()
RETURNS TABLE (user_id uuid, email text, criada_em timestamptz, confirmada boolean, papel text)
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
  SELECT u.id, u.email::text, u.created_at, u.email_confirmed_at IS NOT NULL,
    -- 'admin' vem antes de 'staff' no enum
    (SELECT r.role::text FROM public.user_roles r WHERE r.user_id = u.id ORDER BY r.role LIMIT 1)
  FROM auth.users u
  ORDER BY u.created_at DESC;
END;
$$;

-- _papel: 'staff' (usa o painel), 'admin' (também libera contas) ou NULL (sem acesso).
CREATE OR REPLACE FUNCTION public.definir_acesso(_user_id uuid, _papel public.app_role)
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
  -- Evita o painel ficar sem nenhum administrador.
  IF _user_id = auth.uid() THEN
    RAISE EXCEPTION 'Você não pode mudar o seu próprio acesso.';
  END IF;
  -- Sem confirmação, a conta pode ter sido criada com o e-mail de outra pessoa.
  IF _papel IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM auth.users u WHERE u.id = _user_id AND u.email_confirmed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Esta conta ainda não confirmou o e-mail.';
  END IF;

  DELETE FROM public.user_roles r WHERE r.user_id = _user_id;
  IF _papel IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (_user_id, _papel);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.listar_contas() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.definir_acesso(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listar_contas() TO authenticated;
GRANT EXECUTE ON FUNCTION public.definir_acesso(uuid, public.app_role) TO authenticated;
