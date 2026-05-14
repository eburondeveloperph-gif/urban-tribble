import assert from 'node:assert/strict';
import { getTools } from '../lib/tool-definitions.js';
import { imageGenerateProxySchema, toolCallSchema, videoGenerateSchema } from '../lib/validation.js';

const tools = getTools('all');
assert.equal(tools.openai.length, 2);
assert.equal(tools.gemini[0].functionDeclarations.length, 2);

const video = videoGenerateSchema.parse({
  prompt: 'A cinematic dashboard comes alive with moving holograms.',
  duration: 5,
  resolution: '1280x720'
});
assert.equal(video.aspectRatio, '16:9');
assert.equal(video.model, undefined);

const image = imageGenerateProxySchema.parse({
  prompt: 'A clean product render of a voice assistant orb.'
});
assert.equal(image.width, 1024);
assert.equal(image.responseFormat, 'b64_json');

const toolCall = toolCallSchema.parse({
  name: 'generate_bytedance_video',
  arguments: { prompt: 'test' }
});
assert.equal(toolCall.name, 'generate_bytedance_video');

console.log('Node backend smoke checks passed.');
