import { getTools } from '../lib/tool-definitions.js';
import { sendJson, setCors } from '../lib/http.js';

export default function handler(req, res) {
  setCors(res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'GET') {
    sendJson(res, 405, {
      error: {
        code: 'METHOD_NOT_ALLOWED',
        message: 'Use GET for this endpoint.'
      }
    });
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const format = url.searchParams.get('format') || 'all';
  sendJson(res, 200, getTools(format));
}
