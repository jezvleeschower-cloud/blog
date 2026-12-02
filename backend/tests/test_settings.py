from tests.conftest import ADMIN_EMAIL, ADMIN_PASSWORD
from tests.test_media import upload


def test_requires_auth(client):
    assert client.get("/admin/settings").status_code == 401
    assert client.put("/admin/settings/site", json={}).status_code == 401


def test_defaults_and_update(client, auth):
    d = client.get("/admin/settings", headers=auth).json()
    assert set(d) == {"site", "about", "social", "seo"}
    r = client.put(
        "/admin/settings/site", json={"title": "Mi sitio", "tagline": "hola"}, headers=auth
    )
    assert r.status_code == 200
    assert client.get("/admin/settings", headers=auth).json()["site"]["title"] == "Mi sitio"


def test_social_urls_validated(client, auth):
    assert (
        client.put(
            "/admin/settings/social", json={"github": "javascript:alert(1)"}, headers=auth
        ).status_code
        == 422
    )
    assert (
        client.put(
            "/admin/settings/social", json={"github": "https://github.com/x"}, headers=auth
        ).status_code
        == 200
    )


def test_public_about_resolves_photo(client, auth):
    media = upload(client, auth).json()
    client.put(
        "/admin/settings/about",
        json={"display_name": "Ana", "photo_media_id": media["id"]},
        headers=auth,
    )
    d = client.get("/public/about").json()
    assert d["about"]["display_name"] == "Ana"
    assert d["about"]["photo"]["url"].startswith("/media/")
    assert "filename" not in d["about"]["photo"]
    # la foto está en uso → no se puede borrar
    assert client.delete(f"/admin/media/{media['id']}", headers=auth).status_code == 409


def test_unknown_photo_rejected(client, auth):
    r = client.put(
        "/admin/settings/about",
        json={"photo_media_id": "00000000-0000-0000-0000-000000000000"},
        headers=auth,
    )
    assert r.status_code == 422


def test_public_about_defaults(client):
    d = client.get("/public/about").json()
    assert d["about"]["photo"] is None and d["seo"]["og_image"] is None


def test_change_password(client, auth):
    new = "Otra-Clave-Larga-456"
    bad = client.post(
        "/admin/settings/password",
        json={"current_password": "mala", "new_password": new},
        headers=auth,
    )
    assert bad.status_code == 422
    same = client.post(
        "/admin/settings/password",
        json={"current_password": ADMIN_PASSWORD, "new_password": ADMIN_PASSWORD},
        headers=auth,
    )
    assert same.status_code == 422
    ok = client.post(
        "/admin/settings/password",
        json={"current_password": ADMIN_PASSWORD, "new_password": new},
        headers=auth,
    )
    assert ok.status_code == 204
    assert (
        client.post(
            "/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}
        ).status_code
        == 401
    )
    assert (
        client.post("/auth/login", json={"email": ADMIN_EMAIL, "password": new}).status_code == 200
    )


def test_short_new_password_rejected(client, auth):
    r = client.post(
        "/admin/settings/password",
        json={"current_password": ADMIN_PASSWORD, "new_password": "corta"},
        headers=auth,
    )
    assert r.status_code == 422


def test_change_email(client, auth):
    r = client.patch(
        "/admin/settings/profile",
        json={"email": "Nuevo@Example.com", "current_password": ADMIN_PASSWORD},
        headers=auth,
    )
    assert r.status_code == 200 and r.json()["email"] == "nuevo@example.com"
    assert (
        client.post(
            "/auth/login", json={"email": "nuevo@example.com", "password": ADMIN_PASSWORD}
        ).status_code
        == 200
    )


def test_change_email_needs_current_password(client, auth):
    r = client.patch(
        "/admin/settings/profile",
        json={"email": "x@example.com", "current_password": "mala"},
        headers=auth,
    )
    assert r.status_code == 422


def test_account_rate_limit_is_separate_from_login(client, auth):
    for _ in range(5):
        client.post(
            "/admin/settings/password",
            json={"current_password": "mala", "new_password": "Otra-Clave-Larga-456"},
            headers=auth,
        )
    r = client.post(
        "/admin/settings/password",
        json={"current_password": "mala", "new_password": "Otra-Clave-Larga-456"},
        headers=auth,
    )
    assert r.status_code == 429
    # el login sigue disponible (cubo distinto)
    assert (
        client.post(
            "/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}
        ).status_code
        == 200
    )
