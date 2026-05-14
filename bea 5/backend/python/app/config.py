from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv


load_dotenv()


def _bool_env(name: str, default: bool = False) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    debug: bool
    hf_token: str | None
    hf_image_model: str
    hf_inference_provider: str | None
    hf_request_timeout_seconds: int
    image_output_dir: Path
    allowed_origins: list[str]

    @classmethod
    def from_env(cls) -> "Settings":
        provider = os.getenv("HF_INFERENCE_PROVIDER", "auto").strip()
        if provider.lower() in {"", "auto", "none"}:
            provider = None

        raw_origins = os.getenv("ALLOWED_ORIGINS", "*")
        origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]

        return cls(
            debug=_bool_env("DEBUG", False),
            hf_token=os.getenv("HF_TOKEN"),
            hf_image_model=os.getenv("HF_IMAGE_MODEL", "black-forest-labs/FLUX.1-dev"),
            hf_inference_provider=provider,
            hf_request_timeout_seconds=int(os.getenv("HF_REQUEST_TIMEOUT_SECONDS", "180")),
            image_output_dir=Path(os.getenv("IMAGE_OUTPUT_DIR", "./generated/images")),
            allowed_origins=origins or ["*"],
        )
