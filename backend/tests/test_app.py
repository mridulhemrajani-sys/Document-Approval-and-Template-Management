from app import app


def test_main_routes_are_registered():
    paths = app.openapi()["paths"]
    for path in ("/register", "/login", "/logout", "/users/pending"):
        assert path in paths


def test_celery_worker_module_imports():
    from tasks.bulk_tasks import process_batch

    assert process_batch
