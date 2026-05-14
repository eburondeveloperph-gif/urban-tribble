from __future__ import annotations

import base64
import re
from io import BytesIO
from pathlib import Path
from uuid import uuid4

from huggingface_hub import InferenceClient, InferenceTimeoutError
from huggingface_hub.utils import HfHubHTTPError

from .config import Settings
from .schemas import ImageGenerationRequest, ImageGenerationResponse


def _slugify(text: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", text.strip().lower()).strip("-")
    return (slug[:48] or "flux-image").strip("-")


class FluxImageGenerator:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.settings.image_output_dir.mkdir(parents=True, exist_ok=True)
        client_kwargs = {
            "api_key": settings.hf_token,
            "timeout": settings.hf_request_timeout_seconds,
        }
        if settings.hf_inference_provider:
            client_kwargs["provider"] = settings.hf_inference_provider
        self.client = InferenceClient(**client_kwargs)

    def generate(self, request: ImageGenerationRequest) -> ImageGenerationResponse:
        if not self.settings.hf_token:
            raise RuntimeError("Missing HF_TOKEN for Hugging Face image generation.")

        model = request.model or self.settings.hf_image_model

        try:
            image = self.client.text_to_image(
                request.prompt,
                negative_prompt=request.negative_prompt,
                height=request.height,
                width=request.width,
                num_inference_steps=request.num_inference_steps,
                guidance_scale=request.guidance_scale,
                seed=request.seed,
                model=model,
            )
        except InferenceTimeoutError as exc:
            raise RuntimeError("Hugging Face image generation timed out.") from exc
        except HfHubHTTPError as exc:
            message = getattr(exc.response, "text", None) or str(exc)
            raise RuntimeError(f"Hugging Face image generation failed: {message}") from exc

        buffer = BytesIO()
        image.save(buffer, format="PNG")
        image_bytes = buffer.getvalue()

        filename = f"{_slugify(request.prompt)}-{uuid4().hex[:10]}.png"
        file_path = Path(self.settings.image_output_dir) / filename
        file_path.write_bytes(image_bytes)

        b64_json = None
        if request.response_format == "b64_json":
            b64_json = base64.b64encode(image_bytes).decode("ascii")

        return ImageGenerationResponse(
            ok=True,
            data={
                "model": model,
                "prompt": request.prompt,
                "width": request.width,
                "height": request.height,
                "seed": request.seed,
                "mimeType": "image/png",
                "filePath": str(file_path.resolve()),
                "b64Json": b64_json,
            },
        )
