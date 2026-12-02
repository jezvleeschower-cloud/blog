from tests.test_posts import future, make_post


def test_public_shows_only_visible_posts(client, auth):
    make_post(client, auth, title="Borrador")
    make_post(client, auth, title="Publicado", status="published")
    make_post(client, auth, title="Programado", status="scheduled", published_at=future())

    lst = client.get("/public/posts").json()  # sin autenticación
    assert [p["title"] for p in lst["items"]] == ["Publicado"]

    assert client.get("/public/posts/publicado").status_code == 200
    assert client.get("/public/posts/borrador").status_code == 404
    assert client.get("/public/posts/programado").status_code == 404


def test_public_payload_hides_internal_fields(client, auth):
    make_post(client, auth, title="Publicado", status="published")
    d = client.get("/public/posts/publicado").json()
    assert "content_html" in d
    for private in ("id", "content", "status", "author_id", "deleted_at"):
        assert private not in d


def test_public_search_and_tag_filter(client, auth):
    tag = client.post("/admin/tags", json={"name": "FastAPI"}, headers=auth).json()
    make_post(client, auth, title="Con tag", status="published", tag_ids=[tag["id"]])
    make_post(client, auth, title="Sin tag", status="published")
    assert client.get("/public/posts?tag=fastapi").json()["total"] == 1
    assert client.get("/public/posts?q=sin").json()["total"] == 1
    assert client.get("/public/posts?tag=nada").json()["total"] == 0


def test_deleted_post_disappears_from_public(client, auth):
    d = make_post(client, auth, title="Publicado", status="published").json()
    client.delete(f"/admin/posts/{d['id']}", headers=auth)
    assert client.get("/public/posts/publicado").status_code == 404
