-- توسيع حماية المشرف الأعلى ليشمل الحساب الثاني (رتبة shahin shah).
-- 1) ضمان دور admin للحسابين.
-- 2) منع إزالة دور admin أو حذف البروفايل للحسابين.

DO $$
DECLARE
  v_emails text[] := ARRAY[
    'abdalrahmanjarrah94@gmail.com',
    'abdalrhmanmaaith24@gmail.com'
  ];
  v_email text;
  v_uid uuid;
BEGIN
  FOREACH v_email IN ARRAY v_emails LOOP
    SELECT id INTO v_uid FROM auth.users WHERE lower(email) = lower(v_email) LIMIT 1;
    IF v_uid IS NOT NULL THEN
      INSERT INTO public.user_roles (user_id, role)
      VALUES (v_uid, 'admin'::public.app_role)
      ON CONFLICT (user_id, role) DO NOTHING;
    END IF;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.protect_super_admin_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
BEGIN
  SELECT lower(u.email) INTO v_email
  FROM auth.users u
  WHERE u.id = OLD.user_id;

  IF v_email IN ('abdalrahmanjarrah94@gmail.com', 'abdalrhmanmaaith24@gmail.com')
     AND OLD.role = 'admin'::public.app_role THEN
    RAISE EXCEPTION 'لا يمكن إزالة صلاحية المسؤول عن المشرف الأعلى';
  END IF;

  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_super_admin_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
BEGIN
  SELECT lower(u.email) INTO v_email
  FROM auth.users u
  WHERE u.id = OLD.user_id;

  IF v_email IN ('abdalrahmanjarrah94@gmail.com', 'abdalrhmanmaaith24@gmail.com') THEN
    RAISE EXCEPTION 'لا يمكن حذف حساب المشرف الأعلى';
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_super_admin_role ON public.user_roles;
CREATE TRIGGER trg_protect_super_admin_role
BEFORE DELETE ON public.user_roles
FOR EACH ROW
EXECUTE FUNCTION public.protect_super_admin_role();

DROP TRIGGER IF EXISTS trg_protect_super_admin_profile ON public.profiles;
CREATE TRIGGER trg_protect_super_admin_profile
BEFORE DELETE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.protect_super_admin_profile();
