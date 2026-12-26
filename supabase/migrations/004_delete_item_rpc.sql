-- Applied to production 2026-04-26 (recorded here so the repo matches the database).
CREATE OR REPLACE FUNCTION public.delete_item_for_user(item_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_role TEXT;
  v_business_id UUID;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT role, business_id INTO v_role, v_business_id
  FROM profiles WHERE id = v_user_id;

  IF v_role != 'admin' THEN
    RAISE EXCEPTION 'Only admins can delete items';
  END IF;

  DELETE FROM items
  WHERE id = item_id AND business_id = v_business_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Item not found or not in your business';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_item_for_user(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_item_for_user(UUID) TO authenticated;
