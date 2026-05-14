import { z } from 'zod';

export const aspectRatioSchema = z.enum(['16:9', '4:3', '1:1', '3:4', '9:16', '21:9', 'adaptive']);
export const resolutionSchema = z.enum(['854x480', '1280x720', '1920x1080']);

const imageUrlSchema = z
  .string()
  .url()
  .refine((url) => /^https?:\/\//i.test(url), 'Only http(s) image URLs are supported.');

export const videoGenerateSchema = z.object({
  prompt: z.string().trim().min(3).max(4000),
  imageUrl: imageUrlSchema.optional(),
  lastFrameImage: imageUrlSchema.optional(),
  referenceImages: z.array(imageUrlSchema).min(1).max(4).optional(),
  model: z
    .enum([
      'bytedance/seedance-v1.5-pro',
      'bytedance/seedance-v1.0-pro',
      'bytedance/seedance-v1.0-pro-fast',
      'bytedance/seedance-v1.0-lite-t2v'
    ])
    .optional(),
  aspectRatio: aspectRatioSchema.default('16:9'),
  resolution: resolutionSchema.default('1280x720'),
  duration: z.coerce.number().int().min(2).max(12).default(5),
  generateAudio: z.boolean().default(false),
  watermark: z.boolean().default(false),
  cameraFixed: z.boolean().optional(),
  returnLastFrame: z.boolean().optional(),
  serviceTier: z.enum(['default', 'flex']).optional(),
  pollTimeoutMs: z.coerce.number().int().min(30000).max(1800000).optional(),
  pollIntervalMs: z.coerce.number().int().min(1000).max(30000).optional()
});

export const imageGenerateProxySchema = z.object({
  prompt: z.string().trim().min(3).max(4000),
  negativePrompt: z.string().trim().max(2000).optional(),
  width: z.coerce.number().int().min(256).max(2048).default(1024),
  height: z.coerce.number().int().min(256).max(2048).default(1024),
  numInferenceSteps: z.coerce.number().int().min(1).max(80).default(35),
  guidanceScale: z.coerce.number().min(0).max(20).default(3.5),
  seed: z.coerce.number().int().min(0).max(2147483647).optional(),
  model: z.string().trim().min(3).max(200).optional(),
  responseFormat: z.enum(['b64_json', 'file']).default('b64_json')
});

export const toolCallSchema = z.object({
  name: z.string().trim().min(1),
  arguments: z.record(z.string(), z.unknown()).default({})
});

export function zodDetails(error) {
  return error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message
  }));
}
