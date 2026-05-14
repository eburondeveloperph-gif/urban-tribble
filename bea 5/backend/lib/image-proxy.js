import { imageGenerateProxySchema, zodDetails } from './validation.js';

export async function generateFluxImage(input) {
  const parsed = imageGenerateProxySchema.safeParse(input);
  if (!parsed.success) {
    const error = new Error('Invalid image generation input.');
    error.statusCode = 400;
    error.code = 'VALIDATION_ERROR';
    error.details = zodDetails(parsed.error);
    throw error;
  }

  const baseUrl = (process.env.PYTHON_IMAGE_BACKEND_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/image/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(parsed.data)
  });

  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { raw: text };
  }

  if (!response.ok) {
    const message = payload?.error?.message || payload?.detail || 'Python image service request failed.';
    const error = new Error(message);
    error.statusCode = response.status;
    error.code = payload?.error?.code || 'IMAGE_BACKEND_ERROR';
    error.details = payload;
    throw error;
  }

  return payload;
}
