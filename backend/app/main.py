from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api import (
    admin_career,
    admin_integrations,
    admin_media,
    admin_posts,
    admin_projects,
    admin_settings,
    admin_tags,
    auth,
    public,
)
from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.core.logging import setup_logging


def create_app() -> FastAPI:
    settings = get_settings()
    setup_logging()
    app = FastAPI(title=settings.app_name, version="0.4.0")

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,  # lista explícita, nunca "*"
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        return response

    register_exception_handlers(app)
    for router in (
        auth.router, admin_posts.router, admin_tags.router, admin_media.router,
        admin_projects.router, admin_career.router, admin_settings.router,
        admin_integrations.router, public.router,
    ):
        app.include_router(router)

    upload_dir = Path(settings.upload_dir)
    upload_dir.mkdir(parents=True, exist_ok=True)
    app.mount("/media", StaticFiles(directory=upload_dir), name="media")

    @app.get("/health", tags=["system"])
    def health():
        return {"status": "ok"}

    return app


app = create_app()
