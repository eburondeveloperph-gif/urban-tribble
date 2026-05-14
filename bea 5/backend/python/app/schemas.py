from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator


class ImageGenerationRequest(BaseModel):
    prompt: str = Field(..., min_length=3, max_length=4000)
    negative_prompt: str | None = Field(default=None, alias="negativePrompt", max_length=2000)
    width: int = Field(default=1024, ge=256, le=2048)
    height: int = Field(default=1024, ge=256, le=2048)
    num_inference_steps: int = Field(default=35, alias="numInferenceSteps", ge=1, le=80)
    guidance_scale: float = Field(default=3.5, alias="guidanceScale", ge=0, le=20)
    seed: int | None = Field(default=None, ge=0, le=2147483647)
    model: str | None = Field(default=None, min_length=3, max_length=200)
    response_format: Literal["b64_json", "file"] = Field(default="b64_json", alias="responseFormat")

    @field_validator("width", "height")
    @classmethod
    def dimensions_must_align(cls, value: int) -> int:
        if value % 8 != 0:
            raise ValueError("Dimension must be divisible by 8.")
        return value

    model_config = {
        "populate_by_name": True,
        "extra": "forbid",
    }


class ImageGenerationData(BaseModel):
    model: str
    prompt: str
    width: int
    height: int
    seed: int | None
    mime_type: str = Field(alias="mimeType")
    file_path: str | None = Field(default=None, alias="filePath")
    b64_json: str | None = Field(default=None, alias="b64Json")

    model_config = {
        "populate_by_name": True,
    }


class ImageGenerationResponse(BaseModel):
    ok: bool
    data: ImageGenerationData


class HealthResponse(BaseModel):
    ok: bool
    service: str
    hf_configured: bool = Field(alias="hfConfigured")
    model: str
    provider: str

    model_config = {
        "populate_by_name": True,
    }
