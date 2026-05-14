import { sendError, sendJson, readJsonBody, requirePost } from '../../lib/http.js';
import { generateSeedanceVideo } from '../../lib/video-generator.js';

export const config = {
  maxDuration: 900
};

export default async function handler(req, res) {
  if (!requirePost(req, res)) return;

  try {
    const body = await readJsonBody(req);
    const result = await generateSeedanceVideo(body);
    sendJson(res, 200, result);
  } catch (error) {
    sendError(
      res,
      error.statusCode || 500,
      error.code || 'VIDEO_GENERATION_FAILED',
      error.message || 'Video generation failed.',
      error.details
    );
  }
}
