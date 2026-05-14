import { generateFluxImage } from '../../lib/image-proxy.js';
import { sendError, sendJson, readJsonBody, requirePost } from '../../lib/http.js';

export default async function handler(req, res) {
  if (!requirePost(req, res)) return;

  try {
    const body = await readJsonBody(req);
    const result = await generateFluxImage(body);
    sendJson(res, 200, result);
  } catch (error) {
    sendError(
      res,
      error.statusCode || 500,
      error.code || 'IMAGE_GENERATION_PROXY_FAILED',
      error.message || 'Image generation proxy failed.',
      error.details
    );
  }
}
