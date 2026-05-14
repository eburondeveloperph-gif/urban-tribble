const imageParameters = {
  type: 'object',
  additionalProperties: false,
  required: ['prompt'],
  properties: {
    prompt: {
      type: 'string',
      description: 'Detailed prompt for the FLUX.1-dev image.'
    },
    negativePrompt: {
      type: 'string',
      description: 'Optional details to avoid.'
    },
    width: {
      type: 'integer',
      minimum: 256,
      maximum: 2048,
      default: 1024
    },
    height: {
      type: 'integer',
      minimum: 256,
      maximum: 2048,
      default: 1024
    },
    numInferenceSteps: {
      type: 'integer',
      minimum: 1,
      maximum: 80,
      default: 35
    },
    guidanceScale: {
      type: 'number',
      minimum: 0,
      maximum: 20,
      default: 3.5
    },
    seed: {
      type: 'integer',
      minimum: 0
    },
    responseFormat: {
      type: 'string',
      enum: ['b64_json', 'file'],
      default: 'b64_json'
    }
  }
};

const videoParameters = {
  type: 'object',
  additionalProperties: false,
  required: ['prompt'],
  properties: {
    prompt: {
      type: 'string',
      description: 'Text description of the video or motion.'
    },
    imageUrl: {
      type: 'string',
      description: 'Optional first-frame image URL for image-to-video.'
    },
    lastFrameImage: {
      type: 'string',
      description: 'Optional final-frame image URL for first-to-last frame generation.'
    },
    referenceImages: {
      type: 'array',
      minItems: 1,
      maxItems: 4,
      items: { type: 'string' }
    },
    model: {
      type: 'string',
      enum: [
        'bytedance/seedance-v1.5-pro',
        'bytedance/seedance-v1.0-pro',
        'bytedance/seedance-v1.0-pro-fast',
        'bytedance/seedance-v1.0-lite-t2v'
      ],
      default: 'bytedance/seedance-v1.5-pro'
    },
    aspectRatio: {
      type: 'string',
      enum: ['16:9', '4:3', '1:1', '3:4', '9:16', '21:9', 'adaptive'],
      default: '16:9'
    },
    resolution: {
      type: 'string',
      enum: ['854x480', '1280x720', '1920x1080'],
      default: '1280x720'
    },
    duration: {
      type: 'integer',
      minimum: 2,
      maximum: 12,
      default: 5
    },
    generateAudio: {
      type: 'boolean',
      default: false
    },
    watermark: {
      type: 'boolean',
      default: false
    },
    cameraFixed: {
      type: 'boolean'
    }
  }
};

export const openAiTools = [
  {
    type: 'function',
    function: {
      name: 'generate_flux_image',
      description: 'Generate an image with Hugging Face FLUX.1-dev through the Python image service.',
      parameters: imageParameters
    }
  },
  {
    type: 'function',
    function: {
      name: 'generate_bytedance_video',
      description: 'Generate a video with ByteDance Seedance through Vercel AI Gateway.',
      parameters: videoParameters
    }
  }
];

export const geminiTools = [
  {
    functionDeclarations: [
      {
        name: 'generate_flux_image',
        description: 'Generate an image with Hugging Face FLUX.1-dev through the Python image service.',
        parameters: imageParameters
      },
      {
        name: 'generate_bytedance_video',
        description: 'Generate a video with ByteDance Seedance through Vercel AI Gateway.',
        parameters: videoParameters
      }
    ]
  }
];

export function getTools(format = 'all') {
  if (format === 'openai') return { format, tools: openAiTools };
  if (format === 'gemini') return { format, tools: geminiTools };
  return {
    format: 'all',
    openai: openAiTools,
    gemini: geminiTools
  };
}
