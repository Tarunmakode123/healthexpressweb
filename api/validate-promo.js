import { validateCartTotal } from '../src/services/catalogPriceValidator.js';
import { validatePromoCode } from '../src/services/promoService.js';
import { applyPaymentCors, createServiceRoleClient } from '../src/server/payment-utils.js';

/**
 * SERVER HANDLER: Validate Promo Code
 * Accepts: { promoCode, cartItems, cartSubtotal }
 * Returns: Structured promo validation response with server-verified discount
 */
export default async function handler(req, res) {
  if (!applyPaymentCors(req, res)) return;
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const { promoCode, cartItems } = req.body || {};
    if (!Array.isArray(cartItems) || cartItems.length === 0) {
      return res.status(400).json({
        valid: false,
        error_code: 'INVALID_CART',
        message: 'Your basket is empty or invalid.'
      });
    }

    if (!promoCode || typeof promoCode !== 'string' || promoCode.trim().length > 64) {
      return res.status(400).json({
        valid: false,
        error_code: 'EMPTY_CODE',
        message: 'Please enter a promo code.'
      });
    }

    const supabaseClient = createServiceRoleClient();
    const cartValidation = await validateCartTotal(
      cartItems,
      null,
      0,
      0,
      undefined,
      { supabaseClient, strictCatalog: true }
    );
    if (!cartValidation.isValid || cartValidation.error) {
      return res.status(400).json({
        valid: false,
        error_code: 'INVALID_CART',
        message: cartValidation.error || 'Your basket is invalid.'
      });
    }

    const result = await validatePromoCode({
      promoCode,
      cartSubtotal: cartValidation.verifiedSubtotal,
      cartItems: cartValidation.validatedItems,
      supabaseClient,
      serverSide: true
    });

    return res.status(200).json(result);

  } catch (err) {
    console.error('Validate promo API error:', err);
    return res.status(500).json({
      valid: false,
      error_code: 'SERVER_ERROR',
      message: 'Unable to validate promo code. Please try again.'
    });
  }
}
