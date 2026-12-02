from tests.test_posts import make_post


def new_tag(client, auth, name="Python", **extra):
    return client.post("/admin/tags", json={"name": name, **extra}, headers=auth)


def test_create_tag_and_conflicts(client, auth):
    r = new_tag(client, auth, color="#FF0000")
    assert r.status_code == 201
    assert r.json()["slug"] == "python" and r.json()["color"] == "#ff0000"
    assert (
        new_tag(client, auth, name="python").status_code == 409
    )  # nombre repetido sin importar mayúsculas


def test_invalid_color_rejected(client, auth):
    assert new_tag(client, auth, color="rojo").status_code == 422


def test_usage_count_and_rename(client, auth):
    tag = new_tag(client, auth).json()
    make_post(client, auth, tag_ids=[tag["id"]])
    make_post(client, auth, title="Otro", tag_ids=[tag["id"]])
    items = client.get("/admin/tags", headers=auth).json()["items"]
    assert items[0]["posts_count"] == 2

    r = client.patch(f"/admin/tags/{tag['id']}", json={"name": "Python 3"}, headers=auth)
    assert r.json()["slug"] == "python-3"


def test_delete_tag_detaches_from_posts(client, auth):
    tag = new_tag(client, auth).json()
    post = make_post(client, auth, tag_ids=[tag["id"]]).json()
    assert client.delete(f"/admin/tags/{tag['id']}", headers=auth).status_code == 204
    assert client.get(f"/admin/posts/{post['id']}", headers=auth).json()["tags"] == []
    assert client.delete(f"/admin/tags/{tag['id']}", headers=auth).status_code == 404
