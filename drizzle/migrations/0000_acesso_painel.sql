-- Acesso ao painel de Saúde Bucal: só contas liberadas leem a planilha.
-- Criar a conta (tela /auth) não dá acesso; a liberação é feita aqui, pessoa a pessoa.
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin', 'staff');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Cada pessoa só enxerga a própria liberação; ninguém grava pelo navegador.
REVOKE ALL ON public.user_roles FROM anon, authenticated;
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;

DROP POLICY IF EXISTS "Users can view their own roles" ON public.user_roles;
CREATE POLICY "Users can view their own roles"
ON public.user_roles FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- Para liberar alguém (SQL Editor, depois que a pessoa criou a conta):
--   INSERT INTO public.user_roles (user_id, role)
--   SELECT id, 'staff'::public.app_role FROM auth.users WHERE email = 'pessoa@exemplo.com'
--   ON CONFLICT (user_id, role) DO NOTHING;
--
-- Para retirar o acesso:
--   DELETE FROM public.user_roles
--   WHERE user_id = (SELECT id FROM auth.users WHERE email = 'pessoa@exemplo.com');
