from datetime import UTC, datetime

import httpx
import pytest

from app.api.integrations_deps import get_generator, get_metrics
from app.core.errors import IntegrationError, IntegrationUnavailable, ValidationFailed
from app.integrations.metrics_navigation import HttpMetrics, Point, Traffic
from app.integrations.static_site_generator import (
    BuildInfo,
    HttpSiteGenerator,
    PageResult,
    build_payload,
)
from app.main import app
from tests.test_posts import future, make_post


class FakeGenerator:
    def __init__(self):
        self.calls, self.status, self.fail = [], "PENDING", False

    def create_page(self, payload):
        if self.fail:
            raise IntegrationUnavailable("No se pudo conectar con El generador de sitios")
        self.calls.append(payload)
        return PageResult("page-1", "build-1", self.status)

    def get_build(self, build_id):
        return BuildInfo(build_id, "COMPLETED")

    def health(self):
        return not self.fail


class FakeMetrics:
    def __init__(self):
        self.asked = []
        self.by_path = [("/", 5), ("/blog/mi-post", 4), ("/blog/borrado", 3), ("/blog/", 1)]

    def traffic(self, site, start, end, granularity, path=None):
        self.asked.append(
            {"site": site, "start": start, "end": end, "gran": granularity, "path": path}
        )
        bucket = datetime(2026, 12, 1, 6, tzinfo=UTC)
        return Traffic(
            pageviews=13,
            sessions=6,
            unique_visitors=4,
            by_path=self.by_path,
            by_referrer=[("(directo)", 9), ("google.com", 4)],
            series=[Point(bucket, 13, 6)],
            completeness="COMPLETA",
            data_until=bucket,
        )

    def health(self):
        return True


@pytest.fixture()
def gen(client):
    fake = FakeGenerator()
    app.dependency_overrides[get_generator] = lambda: fake
    return fake


@pytest.fixture()
def met(client):
    fake = FakeMetrics()
    app.dependency_overrides[get_metrics] = lambda: fake
    return fake


# ---------- endpoints de compilación ----------
def test_requires_auth(client, gen):
    assert (
        client.post("/admin/site/builds", json={"kind": "section", "ref": "about"}).status_code
        == 401
    )
    assert (
        client.get("/admin/metrics/posts/00000000-0000-0000-0000-000000000000").status_code == 401
    )


def test_build_published_post(client, auth, gen):
    post = make_post(client, auth, title="Hola", status="published", content_html="<p>x</p>").json()
    r = client.post("/admin/site/builds", json={"kind": "post", "ref": post["id"]}, headers=auth)
    assert r.status_code == 202
    d = r.json()
    assert d["status"] == "PENDING" and d["ref"] == "hola" and d["engine"] == "astro"
    assert gen.calls[0]["slug"] == "hola" and gen.calls[0]["document_id"] == "hola"
    assert gen.calls[0]["canvas_blocks"][0]["content_payload"]["text"] == "<p>x</p>"
    assert gen.calls[0]["canvas_blocks"][0]["block_type"] == "PARAGRAPH"


def test_cannot_build_draft_scheduled_or_deleted(client, auth, gen):
    for kw in ({"status": "draft"}, {"status": "scheduled", "published_at": future()}):
        p = make_post(client, auth, **kw).json()
        r = client.post("/admin/site/builds", json={"kind": "post", "ref": p["id"]}, headers=auth)
        assert r.status_code == 409
    p = make_post(client, auth, status="published").json()
    client.delete(f"/admin/posts/{p['id']}", headers=auth)
    assert (
        client.post(
            "/admin/site/builds", json={"kind": "post", "ref": p["id"]}, headers=auth
        ).status_code
        == 404
    )
    assert gen.calls == []


def test_invalid_refs(client, auth, gen):
    assert (
        client.post(
            "/admin/site/builds", json={"kind": "post", "ref": "no-uuid"}, headers=auth
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/admin/site/builds", json={"kind": "section", "ref": "secreto"}, headers=auth
        ).status_code
        == 422
    )


def test_build_sections_escape_html(client, auth, gen):
    client.post(
        "/admin/projects",
        json={"title": "<script>alert(1)</script>", "technologies": ["Py"]},
        headers=auth,
    )
    r = client.post("/admin/site/builds", json={"kind": "section", "ref": "projects"}, headers=auth)
    assert r.status_code == 202
    html = gen.calls[0]["canvas_blocks"][0]["content_payload"]["text"]
    assert gen.calls[0]["document_id"] == "section-projects"
    assert "<script>" not in html and "&lt;script&gt;" in html
    for name in ("about", "career"):
        assert (
            client.post(
                "/admin/site/builds", json={"kind": "section", "ref": name}, headers=auth
            ).status_code
            == 202
        )


def test_status_refreshes_until_terminal(client, auth, gen):
    b = client.post(
        "/admin/site/builds", json={"kind": "section", "ref": "about"}, headers=auth
    ).json()
    r = client.get(f"/admin/site/builds/{b['id']}", headers=auth)
    assert r.json()["status"] == "COMPLETED"
    assert len(client.get("/admin/site/builds", headers=auth).json()) == 1
    assert (
        client.get(
            "/admin/site/builds/00000000-0000-0000-0000-000000000000", headers=auth
        ).status_code
        == 404
    )


def test_generator_down_records_failure(client, auth, gen, met):
    gen.fail = True
    r = client.post("/admin/site/builds", json={"kind": "section", "ref": "about"}, headers=auth)
    assert r.status_code == 503 and r.json()["error"]["code"] == "integration_unavailable"
    builds = client.get("/admin/site/builds", headers=auth).json()
    assert builds[0]["status"] == "FAILED" and builds[0]["error"]
    assert client.get("/admin/integrations/health", headers=auth).json()["generator"] is False


# ---------- métricas ----------
def test_metrics_overview_joins_posts(client, auth, met):
    p = make_post(client, auth, title="Mi post", status="published").json()
    r = client.get("/admin/metrics/overview?from=2026-11-01&to=2026-11-30", headers=auth)
    assert r.status_code == 200
    d = r.json()
    assert d["totals"] == {"pageviews": 13, "sessions": 6, "unique_visitors": 4}
    # solo posts que existen: "/blog/borrado" y "/blog/" no aparecen
    assert d["top_posts"] == [
        {"post_id": p["id"], "slug": "mi-post", "title": "Mi post", "views": 4}
    ]
    assert (
        d["top_pages"][0] == {"key": "/", "views": 5} and d["referrers"][1]["key"] == "google.com"
    )
    assert d["range"] == {"start": "2026-11-01", "end": "2026-11-30", "granularity": "day"}
    q = met.asked[0]
    # fechas inclusivas en la zona del sitio → [1 nov 00:00, 1 dic 00:00) hora de México
    assert q["site"] == "blog" and q["path"] is None
    assert (
        q["start"].isoformat() == "2026-11-01T00:00:00-06:00"
        and q["end"].isoformat() == "2026-12-01T00:00:00-06:00"
    )


def test_metrics_range_validation(client, auth, met):
    bad = [
        "from=2026-12-02&to=2026-12-01",
        "from=2025-01-01&to=2026-12-01",
        "from=2026-11-01&to=2026-11-30&granularity=hour",
        "granularity=week",
        "from=ayer",
    ]
    for qs in bad:
        assert client.get(f"/admin/metrics/overview?{qs}", headers=auth).status_code == 422, qs
    assert met.asked == []
    r = client.get("/admin/metrics/overview?granularity=hour", headers=auth).json()
    assert r["range"]["granularity"] == "hour"
    assert (met.asked[0]["end"] - met.asked[0]["start"]).days == 7


def test_post_metrics_filters_by_path(client, auth, met):
    p = make_post(client, auth, title="Mi post", status="published").json()
    r = client.get(f"/admin/metrics/posts/{p['id']}", headers=auth)
    assert r.status_code == 200
    d = r.json()
    assert d["path"] == "/blog/mi-post" and met.asked[0]["path"] == "/blog/mi-post"
    assert d["totals"]["pageviews"] == 13 and len(d["series"]) == 1
    assert (
        client.get(
            "/admin/metrics/posts/00000000-0000-0000-0000-000000000000", headers=auth
        ).status_code
        == 404
    )


def test_public_config_has_no_secrets(client):
    d = client.get("/public/config").json()
    assert set(d) == {"metrics_beacon_url", "metrics_beacon_key", "metrics_site"}


# ---------- clientes HTTP (con transporte simulado, sin red) ----------
def _client(handler, **kw):
    return httpx.Client(base_url="http://svc", transport=httpx.MockTransport(handler), **kw)


def test_generator_client_maps_response_and_build():
    def handler(req):
        if req.url.path == "/api/v1/pages":
            body = req.read()
            assert b'"document_id"' in body and b'"async_mode":true' in body.replace(b" ", b"")
            return httpx.Response(
                200, json={"page_id": "p7", "build_id": "b9", "status": "pending"}
            )
        assert req.url.path == "/api/v1/builds/b9"
        return httpx.Response(
            200, json={"build_id": "b9", "status": "failed", "error_message": "boom"}
        )

    g = HttpSiteGenerator("http://svc", client=_client(handler))
    res = g.create_page(
        build_payload(engine="astro", template="post", title="t", slug="s", html="<p>")
    )
    assert (res.page_id, res.build_id, res.status) == ("p7", "b9", "PENDING")
    info = g.get_build("b9")
    assert info.status == "FAILED" and info.error == "boom"


def test_generator_client_error_mapping():
    g = HttpSiteGenerator(
        "http://svc", client=_client(lambda r: httpx.Response(500, text="traceback interno"))
    )
    with pytest.raises(Exception) as e:
        g.create_page({})
    assert e.value.status_code == 502 and "traceback" not in e.value.message

    def boom(req):
        raise httpx.ConnectError("refused")

    g = HttpSiteGenerator("http://svc", client=_client(boom))
    with pytest.raises(IntegrationUnavailable):
        g.create_page({})
    assert g.health() is False

    g = HttpSiteGenerator(
        "http://svc", client=_client(lambda r: httpx.Response(200, text="no json"))
    )
    with pytest.raises(Exception) as e:
        g.create_page({})
    assert e.value.status_code == 502


def test_metrics_client_graphql_query_and_parsing():
    seen = {}

    def handler(req):
        import json

        seen["path"] = req.url.path
        seen["key"] = req.headers.get("x-admin-key")
        seen["body"] = json.loads(req.read())
        return httpx.Response(
            200,
            json={
                "data": {
                    "trafico": {
                        "pageviews": 7,
                        "sesiones": 2,
                        "visitantesUnicosEstimados": 2,
                        "porRuta": [{"clave": "/blog/x", "valor": 2}],
                        "porReferrer": [{"clave": "(directo)", "valor": 7}],
                        "serie": [
                            {"cubo": "2026-12-01T06:00:00+00:00", "pageviews": 7, "sesiones": 2}
                        ],
                        "procedencia": {
                            "completitud": "COMPLETA",
                            "datosHasta": "2026-12-02T00:41:52.737000",
                        },
                    }
                }
            },
        )

    m = HttpMetrics("http://svc", "k", client=_client(handler, headers={"X-Admin-Key": "k"}))
    start = datetime(2026, 11, 1, tzinfo=UTC)
    out = m.traffic("blog", start, datetime(2026, 12, 1, tzinfo=UTC), "hour", path="/blog/x")
    assert seen["path"] == "/v1/query" and seen["key"] == "k"
    v = seen["body"]["variables"]
    # los valores van como variables, nunca concatenados en la consulta (sin inyección GraphQL)
    assert v == {
        "sitio": "blog",
        "desde": start.isoformat(),
        "hasta": "2026-12-01T00:00:00+00:00",
        "grano": "HORA",
        "ruta": "/blog/x",
    }
    assert "/blog/x" not in seen["body"]["query"]
    assert (out.pageviews, out.sessions, out.unique_visitors) == (7, 2, 2)
    assert (
        out.by_path == [("/blog/x", 2)]
        and out.series[0].pageviews == 7
        and out.completeness == "COMPLETA"
    )


def test_metrics_client_maps_graphql_errors():
    def err(code):
        return lambda r: httpx.Response(
            200,
            json={
                "data": None,
                "errors": [{"message": "detalle interno", "extensions": {"code": code}}],
            },
        )

    now = datetime(2026, 11, 1, tzinfo=UTC)
    with pytest.raises(ValidationFailed):
        HttpMetrics("http://svc", client=_client(err("RANGO_INVALIDO"))).traffic(
            "blog", now, now, "day"
        )
    for code in ("SITIO_NO_ENCONTRADO", "OTRO"):
        with pytest.raises(IntegrationError) as e:
            HttpMetrics("http://svc", client=_client(err(code))).traffic("blog", now, now, "day")
        assert "detalle interno" not in e.value.message
    bad = HttpMetrics(
        "http://svc",
        client=_client(lambda r: httpx.Response(200, json={"data": {"trafico": {"serie": [{}]}}})),
    )
    with pytest.raises(IntegrationError):
        bad.traffic("blog", now, now, "day")
