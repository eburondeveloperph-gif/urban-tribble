import { sendJson, setCors } from '../lib/http.js';

export default function handler(req, res) {
  setCors(res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  sendJson(res, 200, {
    ok: true,
    service: 'bea-generation-backend',
    node: process.version,
    env: {
      aiGatewayConfigured: Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN),
      pythonImageBackendUrl: process.env.PYTHON_IMAGE_BACKEND_URL || 'http://127.0.0.1:8000',
      bytedanceModel: process.env.BYTEDANCE_VIDEO_MODEL || 'bytedance/seedance-v1.5-pro'
    }
  });
}
