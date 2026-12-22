import models
from models.users import UserRoles, UserStatus

EMAIL = "asha@example.com"
PASSWORD = "test-password-123"


def register(client):
    response = client.post("/register", json={
        "name": "Asha",
        "email": EMAIL,
        "password": PASSWORD,
        "requested_role": "author",
    })
    assert response.status_code == 200, response.text


def approve(db_session, role):
    user = db_session.query(models.User).filter_by(email=EMAIL).one()
    user.role = role
    user.status = UserStatus.APPROVED
    db_session.commit()


def login(client, password=PASSWORD):
    return client.post("/login", data={"username": EMAIL, "password": password})


def test_protected_route_needs_login(client):
    assert client.get("/users/pending").status_code == 401


def test_unapproved_user_cannot_log_in(client):
    register(client)
    assert login(client).status_code == 401


def test_wrong_password_is_rejected(client, db_session):
    register(client)
    approve(db_session, UserRoles.AUTHOR)
    assert login(client, "wrong").status_code == 403


def test_author_cannot_use_admin_route(client, db_session):
    register(client)
    approve(db_session, UserRoles.AUTHOR)
    assert login(client).status_code == 200
    assert "access_token" in client.cookies
    assert client.get("/users/pending").status_code == 403


def test_admin_can_use_admin_route(client, db_session):
    register(client)
    approve(db_session, UserRoles.ADMIN)
    assert login(client).status_code == 200
    assert client.get("/users/pending").status_code == 200
