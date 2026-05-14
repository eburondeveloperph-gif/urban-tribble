from __future__ import annotations

from fastapi import FastAPI, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import Settings
from .hf_flux import FluxImageGenerator
from .schemas import HealthResponse, ImageGenerationRequest, ImageGenerationResponse


settings = Settings.from_env()
generator = FluxImageGenerator(settings)

app = FastAPI(
    title="Bea Hugging Face Image Backend",
    version="1.0.0",
    docs_url="/docs" if settings.debug else None,
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


def error_payload(code: str, message: str, details=None) -> dict:
    payload = {
        "error": {
            "code": code,
            "message": message,
        }
    }
    if details is not None:
        payload["error"]["details"] = details
    return payload


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content=error_payload("VALIDATION_ERROR", "Invalid request body.", jsonable_encoder(exc.errors())),
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(_: Request, exc: HTTPException):
    if isinstance(exc.detail, dict) and "error" in exc.detail:
        return JSONResponse(status_code=exc.status_code, content=exc.detail)
    return JSONResponse(
        status_code=exc.status_code,
        content=error_payload("HTTP_ERROR", str(exc.detail)),
    )


@app.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(
        ok=True,
        service="bea-huggingface-image-backend",
        hfConfigured=bool(settings.hf_token),
        model=settings.hf_image_model,
        provider=settings.hf_inference_provider or "auto",
    )


@app.post("/image/generate", response_model=ImageGenerationResponse)
async def generate_image(request: ImageGenerationRequest) -> ImageGenerationResponse:
    try:
        return generator.generate(request)
    except RuntimeError as exc:
        raise HTTPException(
            status_code=500,
            detail=error_payload("IMAGE_GENERATION_FAILED", str(exc)),
        ) from exc
