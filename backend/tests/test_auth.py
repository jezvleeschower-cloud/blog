from tests.conftest import ADMIN_EMAIL, ADMIN_PASSWORD


def login(client, password=ADMIN_PASSWORD, email=ADMIN_EMAIL):
    return client.post("/auth/login", json={"email": email, "password": password})


def test_login_ok_and_me(client):
    r = login(client)
    assert r.status_code == 200
    tokens = r.json()
    me = client.get("/auth/me", headers={"Authorization": f"Bearer {tokens['access_token']}"})
    assert me.status_code == 200
    assert me.json()["email"] == ADMIN_EMAIL
    assert "password_hash" not in me.json()


def test_login_wrong_password_uniform_error(client):
    r = login(client, password="incorrecta")
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "unauthorized"
    r2 = login(client, email="nadie@example.com")
    assert r2.json() == r.json()  # misma respuesta: no revela si el correo existe


def test_me_requires_token(client):
    assert client.get("/auth/me").status_code == 401
    bad = client.get("/auth/me", headers={"Authorization": "Bearer basura"})
    assert bad.status_code == 401


def test_refresh_flow_and_token_types_not_interchangeable(client):
    tokens = login(client).json()
    ok = client.post("/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert ok.status_code == 200
    # un access token NO sirve como refresh, ni al revés
    assert (
        client.post("/auth/refresh", json={"refresh_token": tokens["access_token"]}).status_code
        == 401
    )
    r = client.get("/auth/me", headers={"Authorization": f"Bearer {tokens['refresh_token']}"})
    assert r.status_code == 401


def test_login_rate_limit(client):
    codes = [login(client, password="x").status_code for _ in range(6)]
    assert codes[:5] == [401] * 5
    assert codes[5] == 429


def test_validation_error_format(client):
    r = client.post("/auth/login", json={"email": "no-es-correo", "password": "x"})
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "validation_error"


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


# ---------- sesiones revocables ----------
def _auth(tokens):
    return {"Authorization": f"Bearer {tokens['access_token']}"}


def test_logout_revokes_access_and_refresh_tokens(client):
    t1 = login(client).json()
    t2 = login(client).json()  # otra sesión (otro dispositivo)
    assert client.post("/auth/logout").status_code == 401  # requiere sesión
    assert client.post("/auth/logout", headers=_auth(t1)).status_code == 204
    # ningún token emitido antes del logout sirve, de ninguna sesión
    for t in (t1, t2):
        assert client.get("/auth/me", headers=_auth(t)).status_code == 401
        assert (
            client.post("/auth/refresh", json={"refresh_token": t["refresh_token"]}).status_code
            == 401
        )
    # un login nuevo sí funciona
    t3 = login(client).json()
    assert client.get("/auth/me", headers=_auth(t3)).status_code == 200


def test_password_change_revokes_sessions(client):
    t = login(client).json()
    r = client.post(
        "/admin/settings/password",
        json={"current_password": ADMIN_PASSWORD, "new_password": "Otra-Clave-Muy-Larga-456"},
        headers=_auth(t),
    )
    assert r.status_code == 204
    assert client.get("/auth/me", headers=_auth(t)).status_code == 401
    assert (
        client.post("/auth/refresh", json={"refresh_token": t["refresh_token"]}).status_code == 401
    )
    assert login(client, password="Otra-Clave-Muy-Larga-456").status_code == 200


def test_tampered_token_version_rejected(client):
    import jwt as pyjwt

    t = login(client).json()
    payload = pyjwt.decode(t["access_token"], options={"verify_signature": False})
    payload["ver"] = 99  # sin la clave no se puede volver a firmar
    forged = pyjwt.encode(payload, "otra-clave-distinta-de-la-real-1234567", algorithm="HS256")
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


# ---------- configuración de producción ----------
def test_production_rejects_insecure_settings(monkeypatch):
    import pytest

    from app.core.config import Settings

    base = dict(
        environment="production",
        jwt_secret="x" * 48,
        database_url="postgresql+psycopg://blog:S3gura-y-larga@db:5432/blog",
        admin_password="Una-Clave-Larga-Real-789",
        metrics_admin_key="clave-de-metricas-real",
        cors_origins=["https://miblog.example"],
    )
    assert Settings(**base).environment == "production"
    for bad in (
        {"jwt_secret": "cambia-esto-por-un-secreto-largo"},
        {"jwt_secret": "corto"},
        {"database_url": "postgresql+psycopg://blog:cambia-esto@db:5432/blog"},
        {"admin_password": "Cambia-Esta-Clave-123"},
        {"metrics_admin_key": "dev-admin-key"},
        {"cors_origins": ["http://localhost:5173"]},
    ):
        with pytest.raises(ValueError):
            Settings(**{**base, **bad})
