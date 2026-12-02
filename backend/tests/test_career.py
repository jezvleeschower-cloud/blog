def mk(client, auth, **over):
    body = {"type": "work", "organization": "ACME", "role": "Dev", "start_date": "2022-01-01"}
    body.update(over)
    return client.post("/admin/career", json=body, headers=auth)


def test_requires_auth(client):
    assert client.get("/admin/career").status_code == 401


def test_create_and_public_order(client, auth):
    mk(client, auth, role="Viejo", start_date="2018-01-01", end_date="2019-01-01")
    mk(client, auth, role="Nuevo", start_date="2023-01-01")
    roles = [c["role"] for c in client.get("/public/career").json()]
    assert roles == ["Nuevo", "Viejo"]  # más reciente primero


def test_end_before_start_rejected(client, auth):
    assert mk(client, auth, start_date="2022-05-01", end_date="2022-01-01").status_code == 422


def test_patch_revalidates_dates(client, auth):
    c = mk(client, auth, start_date="2022-05-01", end_date="2023-01-01").json()
    r = client.patch(f"/admin/career/{c['id']}", json={"end_date": "2022-01-01"}, headers=auth)
    assert r.status_code == 422
    # no se guardó nada
    assert client.get(f"/admin/career/{c['id']}", headers=auth).json()["end_date"] == "2023-01-01"
    r = client.patch(f"/admin/career/{c['id']}", json={"end_date": None}, headers=auth)
    assert r.status_code == 200 and r.json()["end_date"] is None


def test_filters(client, auth):
    mk(client, auth, type="work", role="Backend")
    mk(client, auth, type="education", role="Ingeniería", visible=False)
    assert client.get("/admin/career?type=education", headers=auth).json()["total"] == 1
    assert client.get("/admin/career?visible=true", headers=auth).json()["total"] == 1
    assert client.get("/admin/career?q=back", headers=auth).json()["total"] == 1
    assert client.get("/admin/career?type=nope", headers=auth).status_code == 422


def test_public_hides_invisible_and_delete(client, auth):
    c = mk(client, auth, visible=False).json()
    assert client.get("/public/career").json() == []
    assert client.delete(f"/admin/career/{c['id']}", headers=auth).status_code == 204
    assert client.get(f"/admin/career/{c['id']}", headers=auth).status_code == 404
