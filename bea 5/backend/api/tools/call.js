import { generateFluxImage } from '../../lib/image-proxy.js';
import { sendError, sendJson, readJsonBody, requirePost } from '../../lib/http.js';
import { toolCallSchema, zodDetails } from '../../lib/validation.js';
import { generateSeedanceVideo } from '../../lib/video-generator.js';

function normalizeToolCall(body) {
  if (body?.function?.name) {
    return {
      name: body.function.name,
      arguments:
        typeof body.function.arguments === 'string'
          ? JSON.parse(body.function.arguments || '{}')
          : body.function.arguments || {}
    };
  }

  if (body?.toolCall?.function?.name) {
    return {
      name: body.toolCall.function.name,
      arguments:
        typeof body.toolCall.function.arguments === 'string'
          ? JSON.parse(body.toolCall.function.arguments || '{}')
          : body.toolCall.function.arguments || {}
    };
  }

  return body;
}

export default async function handler(req, res) {
  if (!requirePost(req, res)) return;

  try {
    const rawBody = await readJsonBody(req);
    const normalized = normalizeToolCall(rawBody);
    const parsed = toolCallSchema.safeParse(normalized);
    if (!parsed.success) {
      sendError(res, 400, 'VALIDATION_ERROR', 'Invalid tool call request.', zodDetails(parsed.error));
      return;
    }

    const { name, arguments: args } = parsed.data;
    const output =
      name === 'generate_flux_image'
        ? await generateFluxImage(args)
        : name === 'generate_bytedance_video'
          ? await generateSeedanceVideo(args)
          : null;

    if (!output) {
      sendError(res, 404, 'UNKNOWN_TOOL', `Unknown tool: ${name}`);
      return;
    }

    sendJson(res, 200, {
      ok: true,
      name,
      output
    });
  } catch (error) {
    sendError(
      res,
      error.statusCode || 500,
      error.code || 'TOOL_CALL_FAILED',
      error.message || 'Tool call failed.',
      error.details
    );
  }
}
