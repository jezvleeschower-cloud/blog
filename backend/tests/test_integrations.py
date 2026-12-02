import httpx
import pytest

from app.api.integrations_deps import get_generator, get_metrics
from app.core.errors import IntegrationUnavailable
from app.integrations.metrics_navigation import DocumentMetrics, HttpMetrics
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

    def document_metrics(self, document_id):
        self.asked.append(document_id)
        return DocumentMetrics(views_total=10, unique_visitors=4, avg_dwell_time_sec=12.5, bounce_rate_bp=2550)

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
    assert client.post("/admin/site/builds", json={"kind": "section", "ref": "about"}).status_code == 401
    assert client.get("/admin/metrics/posts/00000000-0000-0000-0000-000000000000").status_code == 401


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
    assert client.post("/admin/site/builds", json={"kind": "post", "ref": p["id"]}, headers=auth).status_code == 404
    assert gen.calls == []


def test_invalid_refs(client, auth, gen):
    assert client.post("/admin/site/builds", json={"kind": "post", "ref": "no-uuid"}, headers=auth).status_code == 422
    assert client.post("/admin/site/builds", json={"kind": "section", "ref": "secreto"}, headers=auth).status_code == 422


def test_build_sections_escape_html(client, auth, gen):
    client.post("/admin/projects", json={"title": "<script>alert(1)</script>", "technologies": ["Py"]}, headers=auth)
    r = client.post("/admin/site/builds", json={"kind": "section", "ref": "projects"}, headers=auth)
    assert r.status_code == 202
    html = gen.calls[0]["canvas_blocks"][0]["content_payload"]["text"]
    assert gen.calls[0]["document_id"] == "section-projects"
    assert "<script>" not in html and "&lt;script&gt;" in html
    for name in ("about", "career"):
        assert client.post("/admin/site/builds", json={"kind": "section", "ref": name}, headers=auth).status_code == 202


def test_status_refreshes_until_terminal(client, auth, gen):
    b = client.post("/admin/site/builds", json={"kind": "section", "ref": "about"}, headers=auth).json()
    r = client.get(f"/admin/site/builds/{b['id']}", headers=auth)
    assert r.json()["status"] == "COMPLETED"
    assert len(client.get("/admin/site/builds", headers=auth).json()) == 1
    assert client.get("/admin/site/builds/00000000-0000-0000-0000-000000000000", headers=auth).status_code == 404


def test_generator_down_records_failure(client, auth, gen, met):
    gen.fail = True
    r = client.post("/admin/site/builds", json={"kind": "section", "ref": "about"}, headers=auth)
    assert r.status_code == 503 and r.json()["error"]["code"] == "integration_unavailable"
    builds = client.get("/admin/site/builds", headers=auth).json()
    assert builds[0]["status"] == "FAILED" and builds[0]["error"]
    assert client.get("/admin/integrations/health", headers=auth).json()["generator"] is False


# ---------- métricas ----------
def test_post_metrics_uses_slug(client, auth, met):
    p = make_post(client, auth, title="Mi post", status="published").json()
    r = client.get(f"/admin/metrics/posts/{p['id']}", headers=auth)
    assert r.status_code == 200
    d = r.json()
    assert met.asked == ["mi-post"] and d["views_total"] == 10 and d["bounce_rate_percent"] == 25.5
    assert client.get("/admin/metrics/posts/00000000-0000-0000-0000-000000000000", headers=auth).status_code == 404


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
            return httpx.Response(200, json={"page_id": "p7", "build_id": "b9", "status": "pending"})
        assert req.url.path == "/api/v1/builds/b9"
        return httpx.Response(200, json={"build_id": "b9", "status": "failed", "error_message": "boom"})
    g = HttpSiteGenerator("http://svc", client=_client(handler))
    res = g.create_page(build_payload(engine="astro", template="post", title="t", slug="s", html="<p>"))
    assert (res.page_id, res.build_id, res.status) == ("p7", "b9", "PENDING")
    info = g.get_build("b9")
    assert info.status == "FAILED" and info.error == "boom"


def test_generator_client_error_mapping():
    g = HttpSiteGenerator("http://svc", client=_client(lambda r: httpx.Response(500, text="traceback interno")))
    with pytest.raises(Exception) as e:
        g.create_page({})
    assert e.value.status_code == 502 and "traceback" not in e.value.message

    def boom(req):
        raise httpx.ConnectError("refused")
    g = HttpSiteGenerator("http://svc", client=_client(boom))
    with pytest.raises(IntegrationUnavailable):
        g.create_page({})
    assert g.health() is False

    g = HttpSiteGenerator("http://svc", client=_client(lambda r: httpx.Response(200, text="no json")))
    with pytest.raises(Exception) as e:
        g.create_page({})
    assert e.value.status_code == 502


def test_metrics_client_sends_admin_key_and_quotes_slug():
    seen = {}

    def handler(req):
        seen["path"] = req.url.raw_path.decode()
        seen["key"] = req.headers.get("x-admin-key")
        return httpx.Response(200, json={"views_total": 3, "unique_visitors": 2,
                                         "avg_dwell_time_sec": 1.5, "bounce_rate_bp": 5000})
    m = HttpMetrics("http://svc", "k", client=_client(handler, headers={"X-Admin-Key": "k"}))
    out = m.document_metrics("../admin")
    assert seen["path"] == "/api/v1/documents/..%2Fadmin/metrics" and seen["key"] == "k"
    assert out.views_total == 3 and out.as_dict()["bounce_rate_percent"] == 50.0
