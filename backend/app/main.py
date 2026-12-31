"""FastAPI entrypoint for the Battery-geek AI backend."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.incidents import router as incidents_router
from app.services import load_config


def create_app() -> FastAPI:
    config = load_config()
    app = FastAPI(
        title="Battery-geek AI Backend",
        version="0.1.0",
        description="Diagnostic & safe recovery agent API for battery swapping stations.",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(config.cors_origins),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health", tags=["health"])
    def health_check() -> dict[str, str]:
        return {"status": "ok"}

    app.include_router(incidents_router)
    return app


app = create_app()
