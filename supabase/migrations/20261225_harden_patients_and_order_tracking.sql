-- ============================================================================
-- Security Hardening (2026-12-25):
-- 1. Prevent privilege escalation via INSERT on public.patients (is_admin = true)
-- 2. Require authenticated owner/admin check in get_order_tracking_details()
-- ============================================================================

-- 1. Harden public.patients INSERT RLS
DROP POLICY IF EXISTS "Allow insert for patient records" ON public.patients;
DROP POLICY IF EXISTS "Users can insert own patient profile" ON public.patients;

CREATE POLICY "Users can insert own patient profile" ON public.patients
  FOR INSERT TO authenticated
  WITH CHECK (
    coalesce(public.check_is_admin(), false) = true
    OR (auth.uid() = user_id AND coalesce(is_admin, false) = false)
  );

-- 2. Harden public.get_order_tracking_details(text)
CREATE OR REPLACE FUNCTION public.get_order_tracking_details(
  p_order_identifier text
) RETURNS jsonb AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := coalesce(public.check_is_admin(), false);
  v_order public.orders%rowtype;
  v_clean_code text := upper(trim(p_order_identifier));
  v_owns_patient boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Please log in to view order tracking details.'
    );
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE upper(order_code) = v_clean_code OR id::text = p_order_identifier
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Order not found.');
  END IF;

  IF v_order.patient_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.id = v_order.patient_id AND p.user_id = v_uid
    ) INTO v_owns_patient;
  END IF;

  IF NOT v_is_admin AND v_order.user_id IS DISTINCT FROM v_uid AND NOT v_owns_patient THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'You do not have permission to view this order.'
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'order_id', v_order.id,
    'order_code', v_order.order_code,
    'order_status', v_order.order_status,
    'payment_status', v_order.payment_status,
    'total_amount', v_order.total_amount,
    'currency', v_order.currency,
    'customer_name', v_order.customer_name,
    'delivery_address', coalesce(v_order.delivery_address, 'Bengaluru'),
    'landmark', v_order.landmark,
    'pincode', v_order.pincode,
    'scheduled_date', v_order.scheduled_date,
    'scheduled_slot', v_order.scheduled_slot,
    'items', v_order.items,
    'report_url', v_order.report_url,
    'report_file_name', v_order.report_file_name,
    'report_uploaded_at', v_order.report_uploaded_at,
    'created_at', v_order.created_at,
    'updated_at', v_order.updated_at
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE EXECUTE ON FUNCTION public.get_order_tracking_details(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_order_tracking_details(text) TO authenticated;
