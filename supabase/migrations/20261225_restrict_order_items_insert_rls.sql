-- ============================================================================
-- Security Fix: Restrict direct INSERT on public.order_items
-- Previously "Allow insert for order items" allowed any caller with a non-null
-- order_id to insert items into any order. Checkout (create_checkout_order) and
-- item adjustments (adjust_order_items) run via SECURITY DEFINER RPCs.
-- ============================================================================

DROP POLICY IF EXISTS "Allow insert for order items" ON public.order_items;
DROP POLICY IF EXISTS "Admins can insert order items" ON public.order_items;

CREATE POLICY "Admins can insert order items" ON public.order_items
  FOR INSERT
  WITH CHECK (coalesce(public.check_is_admin(), false) = true);
