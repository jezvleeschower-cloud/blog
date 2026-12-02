"""Configuración centralizada: todo viene de variables de entorno (.env)."""

from functools import lru_cache

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Blog CMS"
    environment: str = "local"  # local | production

    database_url: str = "postgresql+psycopg://blog:blog@localhost:5432/blog"

    # Obligatorio: sin valor por defecto para no arrancar nunca con un secreto débil.
    jwt_secret: str
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 15
    refresh_token_days: int = 7

    cors_origins: list[str] = ["http://localhost:5173"]

    login_rate_limit: int = 5  # intentos...
    login_rate_window_seconds: int = 60  # ...por ventana, por IP

    upload_dir: str = "uploads"
    max_upload_bytes: int = 5 * 1024 * 1024  # 5 MB

    admin_email: str = "admin@example.com"
    admin_password: str = ""

    # Integraciones (fase 4)
    generator_url: str = "http://localhost:8001"
    metrics_url: str = "http://localhost:8000"
    metrics_admin_key: str = ""
    # URL del servicio de métricas visible desde el NAVEGADOR (el beacon envía los eventos directo)
    metrics_public_url: str = "http://localhost:8000"
    # Clave PÚBLICA del canal beacon (va en el HTML, no es secreta) y slug del sitio en métricas
    metrics_beacon_key: str = ""
    metrics_site: str = "blog"
    # Zona horaria en la que se interpretan las fechas del panel (la misma del sitio en métricas)
    metrics_timezone: str = "America/Mexico_City"
    site_engine: str = "astro"

    @model_validator(mode="after")
    def _check_production(self) -> "Settings":
        """En producción no se arranca con secretos débiles o de ejemplo."""
        if self.environment != "production":
            return self
        problems = []
        weak = ("cambia", "change", "secret", "dev")
        if len(self.jwt_secret) < 32 or any(w in self.jwt_secret.lower() for w in weak):
            problems.append("JWT_SECRET debe tener 32+ caracteres aleatorios")
        if any(w in self.database_url.lower() for w in ("cambia-esto", ":blog@")):
            problems.append("POSTGRES_PASSWORD/DATABASE_URL usan la contraseña de ejemplo")
        if self.admin_password and (
            len(self.admin_password) < 12 or "cambia" in self.admin_password.lower()
        ):
            problems.append("ADMIN_PASSWORD es débil o es la de ejemplo")
        if self.metrics_admin_key in ("", "dev-admin-key"):
            problems.append("METRICS_ADMIN_KEY es la de desarrollo")
        if any("localhost" in o or "127.0.0.1" in o for o in self.cors_origins):
            problems.append("CORS_ORIGINS no debe incluir localhost")
        if problems:
            raise ValueError("Configuración insegura para producción: " + "; ".join(problems))
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
