from tests.test_media import upload


def mk(client, auth, **over):
    body = {"title": "Proyecto", "technologies": ["Python"]}
    body.update(over)
    return client.post("/admin/projects", json=body, headers=auth)


def test_requires_auth(client):
    assert client.get("/admin/projects").status_code == 401
    assert client.post("/admin/projects", json={"title": "x"}).status_code == 401


def test_create_appends_sort_order(client, auth):
    a = mk(client, auth, title="A").json()
    b = mk(client, auth, title="B").json()
    assert b["sort_order"] > a["sort_order"]


def test_url_must_be_http(client, auth):
    assert mk(client, auth, demo_url="javascript:alert(1)").status_code == 422
    assert mk(client, auth, repo_url="https://github.com/x/y").status_code == 201


def test_patch_and_clear_url(client, auth):
    p = mk(client, auth, demo_url="https://ejemplo.com").json()
    r = client.patch(
        f"/admin/projects/{p['id']}", json={"demo_url": None, "title": "Nuevo"}, headers=auth
    )
    assert r.status_code == 200
    assert r.json()["demo_url"] is None and r.json()["title"] == "Nuevo"


def test_reorder(client, auth):
    ids = [mk(client, auth, title=t).json()["id"] for t in "ABC"]
    r = client.post("/admin/projects/reorder", json={"ids": ids[::-1]}, headers=auth)
    assert r.status_code == 204
    titles = [p["title"] for p in client.get("/public/projects").json()]
    assert titles == ["C", "B", "A"]


def test_reorder_rejects_duplicates_and_unknown(client, auth):
    a = mk(client, auth).json()["id"]
    assert (
        client.post("/admin/projects/reorder", json={"ids": [a, a]}, headers=auth).status_code
        == 422
    )
    other = "00000000-0000-0000-0000-000000000000"
    assert (
        client.post("/admin/projects/reorder", json={"ids": [a, other]}, headers=auth).status_code
        == 422
    )


def test_public_hides_invisible(client, auth):
    mk(client, auth, title="Visible")
    mk(client, auth, title="Oculto", visible=False)
    assert [p["title"] for p in client.get("/public/projects").json()] == ["Visible"]


def test_image_in_use_cannot_be_deleted(client, auth):
    media = upload(client, auth).json()
    p = mk(client, auth, image_media_id=media["id"])
    assert p.status_code == 201
    assert client.delete(f"/admin/media/{media['id']}", headers=auth).status_code == 409
    client.delete(f"/admin/projects/{p.json()['id']}", headers=auth)
    assert client.delete(f"/admin/media/{media['id']}", headers=auth).status_code == 204


def test_unknown_image_rejected(client, auth):
    r = mk(client, auth, image_media_id="00000000-0000-0000-0000-000000000000")
    assert r.status_code == 422


def test_delete_and_404(client, auth):
    p = mk(client, auth).json()
    assert client.delete(f"/admin/projects/{p['id']}", headers=auth).status_code == 204
    assert client.get(f"/admin/projects/{p['id']}", headers=auth).status_code == 404
