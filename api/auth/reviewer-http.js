function allowedOrigins() {
  const configuredOrigins = (process.env.REVIEWER_ALLOWED_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (process.env.NODE_ENV !== 'production') {
    configuredOrigins.push('http://localhost:5173', 'http://127.0.0.1:5173');
  }

  return new Set(configuredOrigins.map((origin) => {
    try {
      return new URL(origin).origin;
    } catch {
      return '';
    }
  }));
}

export function isAllowedReviewerOrigin(origin) {
  if (!origin) return false;
  try {
    return allowedOrigins().has(new URL(origin).origin);
  } catch {
    return false;
  }
}

export function applyReviewerCors(req, res) {
  const origin = req.headers.origin;
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '600');

  if (!origin) return true;
  if (!isAllowedReviewerOrigin(origin)) return false;

  res.setHeader('Access-Control-Allow-Origin', new URL(origin).origin);
  return true;
}
