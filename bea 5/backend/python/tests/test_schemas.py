import pytest
from pydantic import ValidationError

from app.schemas import ImageGenerationRequest


def test_image_request_defaults():
    request = ImageGenerationRequest(prompt="A cinematic AI assistant console.")

    assert request.width == 1024
    assert request.height == 1024
    assert request.num_inference_steps == 35
    assert request.guidance_scale == 3.5
    assert request.response_format == "b64_json"


def test_image_request_accepts_camel_case_aliases():
    request = ImageGenerationRequest(
        prompt="A cinematic AI assistant console.",
        negativePrompt="blurry",
        numInferenceSteps=20,
        guidanceScale=4.0,
        responseFormat="file",
    )

    assert request.negative_prompt == "blurry"
    assert request.num_inference_steps == 20
    assert request.guidance_scale == 4.0
    assert request.response_format == "file"


def test_image_dimensions_must_be_divisible_by_eight():
    with pytest.raises(ValidationError):
        ImageGenerationRequest(prompt="A cinematic AI assistant console.", width=513)
