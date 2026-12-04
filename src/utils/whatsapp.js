/**
 * Health Express WhatsApp Integration Utility
 * Configurable via environment variables.
 * Formatted with warm, professional Indian healthcare messaging lingo.
 */

export const WHATSAPP_NUMBER = (typeof import.meta !== 'undefined' && import.meta.env ? 
  (import.meta.env.VITE_HEALTH_EXPRESS_WHATSAPP_NUMBER ||
   import.meta.env.VITE_HEALTHeXpress_WHATSAPP_NUMBER || 
   import.meta.env.VITE_WHATSAPP_NUMBER) : null) || "917676558809"; // Dedicated Health Express WhatsApp & Contact number: +91 76765 58809

export const DEFAULT_MESSAGES = {
  general: "Namaste Health Express! I would like help coordinating healthcare services for myself / my family.",
  prescription: "Namaste Health Express! I would like to share my prescription / medical order for coordination.",
  preventive: "Namaste Health Express! I am interested in exploring Preventive Health Packages.",
  service: (serviceName) => `Namaste Health Express! I am interested in ${serviceName}. Please share available options and booking details.`,
  test: (testName) => `Namaste Health Express! I am interested in ${testName}. Please share test details, pricing, and home sample collection availability.`,
  city: (cityName) => `Namaste Health Express! I am looking for available healthcare services in ${cityName}.`,
  provider: "Namaste Health Express! I am a healthcare / diagnostic provider interested in partnering with Health Express."
};

/**
 * Open WhatsApp with a prefilled message
 * Accepts either single message string or (category, message) pair for backward compatibility.
 * @param {string} categoryOrMessage - Text message or message category
 * @param {string} [maybeMessage] - Optional message if first param was category
 */
export const openWhatsApp = (categoryOrMessage = DEFAULT_MESSAGES.general, maybeMessage = null) => {
  const message = (typeof maybeMessage === 'string' && maybeMessage.trim()) 
    ? maybeMessage 
    : (typeof categoryOrMessage === 'string' && categoryOrMessage.trim() ? categoryOrMessage : DEFAULT_MESSAGES.general);
  const cleanNumber = WHATSAPP_NUMBER.replace(/[^0-9]/g, '');
  const encodedMsg = encodeURIComponent(message);
  const whatsappUrl = `https://wa.me/${cleanNumber}?text=${encodedMsg}`;
  
  // Open in new tab/window or native WhatsApp app on mobile
  window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
};

/**
 * Open WhatsApp directly to a specific patient/customer phone number with a prefilled message.
 * Normalizes 10-digit Indian numbers to 91XXXXXXXXXX.
 * @param {string} phone - Patient phone number
 * @param {string} message - Prefilled WhatsApp message
 * @returns {boolean} true if opened, false if phone number is missing/invalid
 */
export const openWhatsAppToNumber = (phone, message = '') => {
  let digits = String(phone || '').replace(/[^0-9]/g, '');
  if (!digits || digits.length < 10) return false;
  if (digits.length === 10) {
    digits = `91${digits}`;
  }
  const encodedMsg = encodeURIComponent(String(message || '').trim());
  const whatsappUrl = `https://wa.me/${digits}${encodedMsg ? `?text=${encodedMsg}` : ''}`;
  window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  return true;
};
