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
    assert client.post("/auth/refresh", json={"refresh_token": tokens["access_token"]}).status_code == 401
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
