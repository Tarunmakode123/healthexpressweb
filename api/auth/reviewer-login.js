import { handleReviewerLogin } from './reviewer-auth.js';
import { applyReviewerCors } from './reviewer-http.js';

export default async function handler(req, res) {
  if (!applyReviewerCors(req, res)) {
    return res.status(403).json({ error: 'Origin not allowed.' });
  }

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const result = await handleReviewerLogin(req.body, req.headers);
    if (result.headers) {
      Object.entries(result.headers).forEach(([k, v]) => res.setHeader(k, v));
    }
    return res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Reviewer login API exception:', err);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}
