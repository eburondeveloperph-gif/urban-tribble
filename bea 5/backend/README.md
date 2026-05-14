# Bea Generation Backend

Backend services for image and video generation:

- Python FastAPI service: Hugging Face `black-forest-labs/FLUX.1-dev` text-to-image.
- Node/Vercel API gateway: Vercel AI Gateway + ByteDance Seedance video generation.
- Tool endpoints: OpenAI-style and Gemini-style function declarations for agents.

## Prerequisites

- Node.js 20+
- Python 3.11+
- Hugging Face token with access to the selected FLUX model
- Vercel AI Gateway API key

## Setup

```bash
cd /Users/eburon/Downloads/bea/backend
cp .env.example .env
npm install

cd python
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example .env
```

Set real values in `backend/.env` and `backend/python/.env`:

- `HF_TOKEN`
- `HF_IMAGE_MODEL`
- `HF_INFERENCE_PROVIDER`
- `AI_GATEWAY_API_KEY`
- `PYTHON_IMAGE_BACKEND_URL`

## Run Locally

Terminal 1, Python image service:

```bash
cd /Users/eburon/Downloads/bea/backend/python
source .venv/bin/activate
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Terminal 2, Vercel API gateway:

```bash
cd /Users/eburon/Downloads/bea/backend
npm run dev
```

## Endpoints

```text
GET  http://127.0.0.1:3101/api/health
GET  http://127.0.0.1:3101/api/tools?format=all|openai|gemini
POST http://127.0.0.1:3101/api/tools/call
POST http://127.0.0.1:3101/api/image/generate
POST http://127.0.0.1:3101/api/video/generate
```

Python service:

```text
GET  http://127.0.0.1:8000/health
POST http://127.0.0.1:8000/image/generate
```

## Example Image Request

```bash
curl -X POST http://127.0.0.1:8000/image/generate \
  -H 'Content-Type: application/json' \
  -d '{
    "prompt": "cinematic portrait of a futuristic executive assistant, soft studio light",
    "width": 1024,
    "height": 1024,
    "numInferenceSteps": 35,
    "guidanceScale": 3.5,
    "responseFormat": "b64_json"
  }'
```

## Example Video Request

```bash
curl -X POST http://127.0.0.1:3101/api/video/generate \
  -H 'Content-Type: application/json' \
  -d '{
    "prompt": "A cinematic office desk turns into a holographic command center, smooth camera push-in",
    "duration": 5,
    "resolution": "1280x720",
    "aspectRatio": "16:9",
    "generateAudio": false,
    "watermark": false
  }'
```

The video response includes `base64` MP4 data. For production, upload that output to object storage and return a URL.

## Validation

```bash
cd /Users/eburon/Downloads/bea/backend
npm test

cd python
source .venv/bin/activate
python -m pytest -q
```

## Notes

- FLUX.1-dev is gated on Hugging Face. Accept the model terms in the Hugging Face account attached to `HF_TOKEN`.
- Video generation can take minutes. `VIDEO_POLL_TIMEOUT_MS` defaults to 10 minutes.
- The Node API gateway reads `AI_GATEWAY_API_KEY` server-side only.
- The Python service reads `HF_TOKEN` server-side only.
