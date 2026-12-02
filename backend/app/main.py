import logging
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
    if len(settings.jwt_secret) < 32:
        # En producción la configuración ya lo rechaza; en desarrollo solo se avisa.
        logging.getLogger("app").warning(
            "JWT_SECRET tiene menos de 32 caracteres. Genera uno con: "
            'python -c "import secrets; print(secrets.token_urlsafe(48))"'
        )
    prod = settings.environment == "production"
    # En producción no se publica la documentación interactiva ni el esquema OpenAPI.
    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        docs_url=None if prod else "/docs",
        redoc_url=None if prod else "/redoc",
        openapi_url=None if prod else "/openapi.json",
    )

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
        response.headers.setdefault("X-Frame-Options", "DENY")
        if request.url.path.startswith(("/admin", "/auth")):
            response.headers.setdefault("Cache-Control", "no-store")  # datos privados
        return response

    register_exception_handlers(app)
    for router in (
        auth.router,
        admin_posts.router,
        admin_tags.router,
        admin_media.router,
        admin_projects.router,
        admin_career.router,
        admin_settings.router,
        admin_integrations.router,
        public.router,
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
