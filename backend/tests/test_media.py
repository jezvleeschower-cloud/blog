from pathlib import Path

from app.core.config import get_settings
from tests.test_posts import make_post

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 32


def upload(client, auth, data=PNG, name="foto.png", ctype="image/png"):
    return client.post("/admin/media", files={"file": (name, data, ctype)}, headers=auth)


def test_upload_serve_and_list(client, auth):
    r = upload(client, auth)
    assert r.status_code == 201
    m = r.json()
    assert m["mime"] == "image/png" and m["url"].startswith("/media/")
    assert "filename" not in m
    served = client.get(m["url"])
    assert served.status_code == 200 and served.headers["content-type"] == "image/png"
    assert served.headers["x-content-type-options"] == "nosniff"
    assert client.get("/admin/media?q=foto", headers=auth).json()["total"] == 1


def test_rejects_non_images_even_if_disguised(client, auth):
    assert upload(client, auth, data=b"<script>alert(1)</script>", name="x.png").status_code == 415
    svg = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    assert upload(client, auth, data=svg, name="x.svg", ctype="image/svg+xml").status_code == 415


def test_rejects_empty_and_oversized(client, auth, monkeypatch):
    assert upload(client, auth, data=b"").status_code == 422
    monkeypatch.setattr(get_settings(), "max_upload_bytes", 10)
    assert upload(client, auth).status_code == 413


def test_path_traversal_in_filename_is_harmless(client, auth):
    m = upload(client, auth, name="../../etc/passwd.png").json()
    assert m["original_name"] == "passwd.png"
    assert ".." not in m["url"]


def test_delete_removes_file_but_not_if_used_as_cover(client, auth):
    m = upload(client, auth).json()
    post = make_post(client, auth, cover_media_id=m["id"]).json()
    assert post["cover"]["url"] == m["url"]
    assert client.delete(f"/admin/media/{m['id']}", headers=auth).status_code == 409

    client.patch(f"/admin/posts/{post['id']}", json={"cover_media_id": None}, headers=auth)
    assert client.delete(f"/admin/media/{m['id']}", headers=auth).status_code == 204
    assert client.get(m["url"]).status_code == 404
    assert not (Path(get_settings().upload_dir) / m["url"].split("/")[-1]).exists()


def test_update_alt_text(client, auth):
    m = upload(client, auth).json()
    r = client.patch(f"/admin/media/{m['id']}", json={"alt_text": "Mi foto"}, headers=auth)
    assert r.json()["alt_text"] == "Mi foto"
