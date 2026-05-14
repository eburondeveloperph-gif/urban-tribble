import { createGateway, experimental_generateVideo as generateVideo } from 'ai';
import { Agent } from 'undici';
import { videoGenerateSchema, zodDetails } from './validation.js';

const DEFAULT_MODEL = process.env.BYTEDANCE_VIDEO_MODEL || 'bytedance/seedance-v1.5-pro';

function parseVideoBuffer(video) {
  if (!video) {
    throw new Error('Vercel AI Gateway returned no video payload.');
  }

  if (video.uint8Array) return Buffer.from(video.uint8Array);
  if (video.base64) return Buffer.from(video.base64, 'base64');
  if (video.arrayBuffer) return Buffer.from(video.arrayBuffer);

  throw new Error('Unsupported video payload returned by AI SDK.');
}

function getPollTimeoutMs(input) {
  return input.pollTimeoutMs || Number(process.env.VIDEO_POLL_TIMEOUT_MS || 600000);
}

function getPollIntervalMs(input) {
  return input.pollIntervalMs || Number(process.env.VIDEO_POLL_INTERVAL_MS || 3000);
}

export async function generateSeedanceVideo(input) {
  const parsed = videoGenerateSchema.safeParse(input);
  if (!parsed.success) {
    const error = new Error('Invalid video generation input.');
    error.statusCode = 400;
    error.code = 'VALIDATION_ERROR';
    error.details = zodDetails(parsed.error);
    throw error;
  }

  if (!process.env.AI_GATEWAY_API_KEY && !process.env.VERCEL_OIDC_TOKEN) {
    const error = new Error('Missing AI_GATEWAY_API_KEY for Vercel AI Gateway.');
    error.statusCode = 500;
    error.code = 'MISSING_AI_GATEWAY_API_KEY';
    throw error;
  }

  const request = parsed.data;
  const prompt = request.imageUrl
    ? {
        image: request.imageUrl,
        text: request.prompt
      }
    : request.prompt;

  const bytedanceOptions = {
    pollTimeoutMs: getPollTimeoutMs(request),
    pollIntervalMs: getPollIntervalMs(request),
    generateAudio: request.generateAudio,
    watermark: request.watermark,
    ...(request.cameraFixed === undefined ? {} : { cameraFixed: request.cameraFixed }),
    ...(request.returnLastFrame === undefined ? {} : { returnLastFrame: request.returnLastFrame }),
    ...(request.lastFrameImage ? { lastFrameImage: request.lastFrameImage } : {}),
    ...(request.referenceImages?.length ? { referenceImages: request.referenceImages } : {}),
    ...(request.serviceTier ? { serviceTier: request.serviceTier } : {})
  };

  const gateway = createGateway({
    fetch: (url, init) =>
      fetch(url, {
        ...init,
        dispatcher: new Agent({
          headersTimeout: bytedanceOptions.pollTimeoutMs,
          bodyTimeout: bytedanceOptions.pollTimeoutMs
        })
      })
  });

  const result = await generateVideo({
    model: gateway.video(request.model || DEFAULT_MODEL),
    prompt,
    aspectRatio: request.aspectRatio,
    resolution: request.resolution,
    duration: request.duration,
    providerOptions: {
      bytedance: bytedanceOptions
    }
  });

  const firstVideo = result.videos?.[0];
  const buffer = parseVideoBuffer(firstVideo);

  return {
    ok: true,
    data: {
      model: request.model || DEFAULT_MODEL,
      mimeType: firstVideo?.mediaType || 'video/mp4',
      sizeBytes: buffer.byteLength,
      base64: buffer.toString('base64'),
      request: {
        prompt: request.prompt,
        imageUrl: request.imageUrl || null,
        aspectRatio: request.aspectRatio,
        resolution: request.resolution,
        duration: request.duration,
        generateAudio: request.generateAudio,
        watermark: request.watermark
      }
    }
  };
}
