from datetime import UTC, datetime, timedelta

HTML = "<p>Hola <strong>mundo</strong></p>"


def make_post(client, auth, **over):
    body = {"title": "Hola Mundo", "content_html": HTML}
    body.update(over)
    return client.post("/admin/posts", json=body, headers=auth)


def future(days=1):
    return (datetime.now(UTC) + timedelta(days=days)).isoformat()


def test_create_generates_slug_and_defaults(client, auth):
    r = make_post(client, auth)
    assert r.status_code == 201
    d = r.json()
    assert d["slug"] == "hola-mundo"
    assert d["status"] == "draft"
    assert d["published_at"] is None
    assert d["reading_minutes"] == 1
    assert d["tags"] == [] and d["cover"] is None


def test_auto_slug_gets_suffix_but_explicit_duplicate_conflicts(client, auth):
    make_post(client, auth)
    assert make_post(client, auth).json()["slug"] == "hola-mundo-2"
    assert make_post(client, auth, slug="mio").status_code == 201
    r = make_post(client, auth, slug="mio")
    assert r.status_code == 409
    assert r.json()["error"]["code"] == "conflict"


def test_html_is_sanitized(client, auth):
    evil = (
        '<p onclick="x()">a</p><script>alert(1)</script>'
        '<img src="/media/x.png" onerror="alert(1)">'
        '<a href="javascript:alert(1)">l</a><iframe src="https://evil"></iframe>'
        '<a href="https://ok.com" target="_blank">ok</a>'
    )
    html = make_post(client, auth, content_html=evil).json()["content_html"]
    for bad in ("<script", "onerror", "onclick", "javascript:", "<iframe", "alert(1)"):
        assert bad not in html
    assert 'href="https://ok.com"' in html
    assert "noopener" in html


def test_scheduled_requires_future_date(client, auth):
    r = make_post(client, auth, status="scheduled")
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "validation_error"
    past = (datetime.now(UTC) - timedelta(days=1)).isoformat()
    assert make_post(client, auth, status="scheduled", published_at=past).status_code == 422
    ok = make_post(client, auth, status="scheduled", published_at=future())
    assert ok.status_code == 201 and ok.json()["status"] == "scheduled"


def test_publish_sets_published_at(client, auth):
    d = make_post(client, auth, status="published").json()
    assert d["status"] == "published" and d["published_at"] is not None


def test_partial_update(client, auth):
    d = make_post(client, auth).json()
    r = client.patch(
        f"/admin/posts/{d['id']}",
        json={"title": "Nuevo título", "content_html": "<p>" + "palabra " * 450 + "</p>"},
        headers=auth,
    )
    assert r.status_code == 200
    out = r.json()
    assert out["title"] == "Nuevo título"
    assert out["slug"] == "hola-mundo"  # el slug no cambia solo
    assert out["reading_minutes"] == 3  # 450 palabras / 200 wpm


def test_duplicate_endpoint(client, auth):
    d = make_post(client, auth, status="published").json()
    r = client.post(f"/admin/posts/{d['id']}/duplicate", headers=auth)
    assert r.status_code == 201
    copy = r.json()
    assert copy["title"].endswith("(copia)")
    assert copy["status"] == "draft" and copy["published_at"] is None
    assert copy["slug"] != d["slug"] and copy["id"] != d["id"]


def test_soft_delete(client, auth):
    d = make_post(client, auth).json()
    assert client.delete(f"/admin/posts/{d['id']}", headers=auth).status_code == 204
    assert client.get(f"/admin/posts/{d['id']}", headers=auth).status_code == 404
    assert client.get("/admin/posts", headers=auth).json()["total"] == 0
    # el slug sigue ocupado: uno nuevo con el mismo título recibe sufijo, sin romper el índice único
    assert make_post(client, auth).json()["slug"] == "hola-mundo-2"


def test_list_pagination_search_filter(client, auth):
    for t in ("Alfa", "Beta", "Gamma"):
        make_post(client, auth, title=t)
    page = client.get("/admin/posts?page_size=2&sort=title&order=asc", headers=auth).json()
    assert page["total"] == 3 and page["pages"] == 2
    assert [p["title"] for p in page["items"]] == ["Alfa", "Beta"]
    assert client.get("/admin/posts?q=gam", headers=auth).json()["total"] == 1
    assert client.get("/admin/posts?q=100%25", headers=auth).json()["total"] == 0  # % se escapa
    assert client.get("/admin/posts?status=published", headers=auth).json()["total"] == 0
    assert client.get("/admin/posts?page_size=1000", headers=auth).status_code == 422


def test_unknown_tag_or_cover_rejected(client, auth):
    fake = "00000000-0000-0000-0000-000000000001"
    assert make_post(client, auth, tag_ids=[fake]).status_code == 422
    assert make_post(client, auth, cover_media_id=fake).status_code == 422


def test_admin_endpoints_require_auth(client):
    for method, url in (
        ("get", "/admin/posts"),
        ("post", "/admin/posts"),
        ("get", "/admin/tags"),
        ("get", "/admin/media"),
    ):
        assert getattr(client, method)(url).status_code == 401
