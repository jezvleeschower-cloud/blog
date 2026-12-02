"""Fábricas de los clientes externos. Los tests las reemplazan con dependency_overrides."""

from typing import Annotated

from fastapi import Depends

from app.core.config import get_settings
from app.integrations.metrics_navigation import HttpMetrics, MetricsProvider
from app.integrations.static_site_generator import HttpSiteGenerator, SiteGenerator


def get_generator() -> SiteGenerator:
    return HttpSiteGenerator(get_settings().generator_url)


def get_metrics() -> MetricsProvider:
    s = get_settings()
    return HttpMetrics(s.metrics_url, s.metrics_admin_key)


Generator = Annotated[SiteGenerator, Depends(get_generator)]
Metrics = Annotated[MetricsProvider, Depends(get_metrics)]
