from tests.test_posts import future, make_post


def search(client, q):
    return client.get("/public/search", params={"q": q})


def test_min_length(client):
    assert search(client, "a").status_code == 422


def test_empty_result_shape(client):
    d = search(client, "zzzz").json()
    assert d["total"] == 0 and d["sections"] == {"posts": [], "projects": [], "career": []}


def test_post_hit_in_body_has_valid_offsets(client, auth):
    make_post(
        client,
        auth,
        title="Sobre FastAPI",
        status="published",
        content_html="<p>Aprendiendo a usar Dependencias en el backend.</p>",
    )
    d = search(client, "dependencias").json()
    hit = d["sections"]["posts"][0]
    assert hit["field"] == "content" and hit["ref"] == "sobre-fastapi"
    s, e = hit["matches"][0]
    assert hit["snippet"][s:e].lower() == "dependencias"


def test_html_tags_are_not_matched(client, auth):
    make_post(client, auth, title="Otro", status="published", content_html="<strong>texto</strong>")
    assert search(client, "strong").json()["total"] == 0


def test_drafts_and_scheduled_not_searchable(client, auth):
    make_post(client, auth, title="Secreto borrador", status="draft")
    make_post(client, auth, title="Secreto futuro", status="scheduled", published_at=future())
    assert search(client, "secreto").json()["total"] == 0


def test_special_characters_are_literal(client, auth):
    make_post(client, auth, title="100% real", status="published", content_html="<p>a_b</p>")
    assert search(client, "100%").json()["total"] == 1
    assert search(client, "a_b").json()["total"] == 1
    assert search(client, "a.b").json()["total"] == 0


def test_projects_and_career_sections(client, auth):
    client.post("/admin/projects", json={"title": "Bot", "technologies": ["Rust"]}, headers=auth)
    client.post("/admin/projects", json={"title": "Oculto Rust", "visible": False}, headers=auth)
    client.post(
        "/admin/career",
        json={
            "type": "work",
            "organization": "ACME",
            "role": "Dev",
            "start_date": "2022-01-01",
            "description": "Trabajé con Rust",
        },
        headers=auth,
    )
    d = search(client, "rust").json()
    assert d["total"] == 2
    assert d["sections"]["projects"][0]["field"] == "technologies"
    assert d["sections"]["career"][0]["kind"] == "career"
