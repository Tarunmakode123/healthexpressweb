import { handleReviewerStatus } from './reviewer-auth.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(455).json({ error: 'Method Not Allowed' });
  }

  try {
    const result = await handleReviewerStatus();
    if (result.headers) {
      Object.entries(result.headers).forEach(([k, v]) => res.setHeader(k, v));
    }
    return res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Reviewer status API exception:', err);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}
