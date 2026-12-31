-- Applied to production 2026-04-25 (recorded here so the repo matches the database).
CREATE OR REPLACE FUNCTION public.create_business_for_user(business_name TEXT)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_business_id UUID;
  v_result json;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  INSERT INTO public.businesses (name, owner_id)
  VALUES (business_name, v_user_id)
  RETURNING id INTO v_business_id;

  UPDATE public.profiles
  SET business_id = v_business_id, role = 'admin'
  WHERE id = v_user_id;

  IF NOT FOUND THEN
    INSERT INTO public.profiles (id, email, role, business_id)
    SELECT v_user_id, email, 'admin', v_business_id
    FROM auth.users WHERE id = v_user_id;
  END IF;

  SELECT row_to_json(b) INTO v_result
  FROM public.businesses b WHERE b.id = v_business_id;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.create_business_for_user(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_business_for_user(TEXT) TO authenticated;
