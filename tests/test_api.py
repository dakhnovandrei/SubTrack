from datetime import UTC, date, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from api.core import db
from api.main import app
from api.models import AccountLink, Base, User
from api.repositories import Store
from api.services import advance
from api.tasks import notify, purge

credentials = {"email": "test@example.org", "password": "Strong-786"}
form = dict(name="Кино", start="2024-01-31", due="2024-01-31", amount="199.99")


@pytest.fixture
def client(tmp_path, monkeypatch):
    messages = []
    monkeypatch.setenv("SMTP_HOST", "test")
    monkeypatch.setattr(
        "api.accounts.email",
        lambda address, text, subject: messages.append(
            text.split("#")[1].splitlines()[0].split("=")[1]
        ),
    )
    engine = create_engine("sqlite:///" + str(tmp_path / "test.db"))

    @event.listens_for(engine, "connect")
    def keys(conn, _):
        conn.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(engine)
    session = sessionmaker(engine, expire_on_commit=False)

    def local():
        with session() as s:
            yield s

    app.dependency_overrides[db] = local
    with TestClient(app) as c:
        c.session_factory = session
        c.messages = messages
        signup(c, credentials)
        yield c
    app.dependency_overrides.clear()
    engine.dispose()


def signup(c, account):
    assert c.post("/api/register", json={"email": account["email"]}).is_success
    assert c.post("/api/login", json=account).status_code == 401
    assert c.post(
        "/api/finish",
        json=dict(action="verify", token=c.messages[-1], password=account["password"]),
    ).is_success
    assert c.post("/api/login", json=account).is_success


def dashboard(c):
    return c.get("/api/dashboard").json()


def test_auth(client):
    assert client.post("/api/register", json=credentials).is_success
    assert len(client.messages) == 1
    old = client.cookies["refresh"]
    assert client.post("/api/refresh").status_code == 200
    assert old != client.cookies["refresh"]
    client.post("/api/logout")
    assert client.get("/api/dashboard").status_code == 401
    assert client.post("/api/login", json=credentials).status_code == 200


def test_crud(client):
    i = client.post("/api/subscriptions", json=form).json()
    path = f"/api/subscriptions/{i}"
    sub = dashboard(client)["subs"][0]
    assert sub["monthly"] == "199.99" and sub["annual"] == "2399.88"
    assert (
        client.post("/api/savings?currency=RUB", json=[i]).json()["year"] == "2399.88"
    )
    assert client.post("/api/savings?currency=USD", json=[i]).json()["year"] == "0.00"
    assert client.put(path, json=dict(form, status="cancelled")).is_success
    assert dashboard(client)["subs"][0]["dates"] == []
    assert client.delete(path).is_success
    assert not dashboard(client)["subs"]


def test_isolation(client):
    i = client.post("/api/subscriptions", json=form).json()
    signup(client, dict(credentials, email="second@example.org"))
    assert not dashboard(client)["subs"]
    assert client.delete(f"/api/subscriptions/{i}").status_code == 404
    assert client.put(f"/api/subscriptions/{i}", json=form).status_code == 404


@pytest.mark.parametrize(
    "period,n,expected",
    [
        ("month", 1, "2024-02-29"),
        ("month", 2, "2024-03-31"),
        ("quarter", 1, "2024-04-30"),
        ("custom", 1, "2024-03-01"),
        ("week", 1, "2024-02-07"),
    ],
)
def test_date(period, n, expected):
    assert str(advance(date(2024, 1, 31), period, n)) == expected
    assert advance(date(2024, 2, 29), "year", 1) == date(2025, 2, 28)


def upload(c, raw):
    return c.post("/api/import", json={"csv": raw, "mapping": [0, 1, 2, -1, -1]})


@pytest.mark.parametrize("period", ["week", "month", "quarter", "year"])
def test_detection(client, period):
    raw = "d;n;a" + "".join(
        f"\n{advance(date(2022, 1, 1), period, i)};ABC;{100 + i}" for i in range(4)
    )
    assert upload(client, raw).json() == 4
    assert upload(client, raw).json() == 0
    data = dashboard(client)
    assert len(data["transactions"]) == 4 and not data["subs"]
    item = data["suggestions"][0]
    assert item["period"] == period
    assert client.post("/api/decision", json={str(item["id"]): True}).is_success
    assert len(dashboard(client)["subs"]) == 1


@pytest.mark.parametrize(
    "raw", ["", "a;b;c\n1;2", "d;n;a\n2026-03-01;ABC;NaN", "bad\x00"]
)
def test_invalid(client, raw):
    assert upload(client, raw).status_code == 400


@pytest.mark.parametrize(
    "fields",
    [
        dict(amount="1.001"),
        dict(amount="-5"),
        dict(currency="ZZZ"),
        dict(url="javascript:alert(1)"),
    ],
)
def test_fields(client, fields):
    assert client.post("/api/subscriptions", json={**form, **fields}).status_code == 422


def test_notify(client, monkeypatch):
    monkeypatch.delenv("SMTP_HOST", raising=False)
    due = date.fromisoformat(dashboard(client)["today"]) + timedelta(days=1)
    client.post(
        "/api/subscriptions",
        json=dict(form, due=str(due), trial=str(due), status="trial"),
    )
    with client.session_factory() as s:
        r = Store(s, s.query(User).one())
        notify(r)
        notify(r)
    assert len(dashboard(client)["notifications"]) == 1


def test_receipt(client):
    res = client.post(
        "/api/receipt",
        json={
            "text": "Сервис: Иви\n299,90 ₽\nОплата 01.05.2026\nПробный период до 01.06.2026"
        },
    )
    assert res.json() == dict(
        name="Иви",
        amount="299.90",
        currency="RUB",
        start="2026-05-01",
        trial="2026-06-01",
        due="2026-06-01",
        status="trial",
    )


def test_rejection_and_similarity(client):
    raw = "d;n;a\n2026-01-02;Music;100\n2026-02-01;Musicx;102\n2026-03-03;Music;100"
    assert upload(client, raw).json() == 3
    item = dashboard(client)["suggestions"][0]
    assert client.post("/api/decision", json={str(item["id"]): False}).is_success
    assert upload(client, raw + "\n2026-04-02;Music;100").json() == 1
    assert dashboard(client)["suggestions"] == []
    assert dashboard(client)["subs"] == []


def test_totals(client):
    for name in "abc":
        assert client.post(
            "/api/subscriptions",
            json=dict(form, name=name, period="quarter", amount="100"),
        ).is_success
    assert dashboard(client)["totals"]["RUB"] == {"month": "100.00", "year": "1200.00"}


def test_demo(client):
    assert client.post("/api/demo").is_success
    d = dashboard(client)
    assert (
        len(d["subs"]) >= 10
        and len(d["suggestions"]) >= 2
        and len(d["notifications"]) >= 2
    )
    assert len({x["day"][:7] for x in d["transactions"]}) >= 6


def test_reset(client):
    assert client.post("/api/forgot", json={"email": "unknown@example.org"}).json() == {
        "ok": True
    }
    assert len(client.messages) == 1
    for _ in range(2):
        assert client.post("/api/forgot", json=credentials).is_success
    assert len(client.messages) == 2
    body = dict(token=client.messages[-1], action="reset", password="NewPassword-2")
    assert (
        client.post("/api/finish", json=dict(body, action="verify")).status_code == 400
    )
    assert client.post("/api/finish", json=body).is_success
    assert client.post("/api/finish", json=body).status_code == 400
    assert client.get("/api/dashboard").status_code == 401
    assert client.post("/api/refresh").status_code == 401
    assert client.post("/api/login", json=credentials).status_code == 401
    assert client.post(
        "/api/login", json=dict(credentials, password=body["password"])
    ).is_success


def test_expired_link(client):
    client.post("/api/register", json=dict(email="expire@example.org"))
    with client.session_factory() as s:
        row = s.query(AccountLink).one()
        assert row.digest != client.messages[-1]
        row.expires = datetime.now(UTC) - timedelta(seconds=1)
        s.commit()
    body = dict(token=client.messages[-1], action="verify", password="NewPassword-2")
    assert client.post("/api/finish", json=body).status_code == 400
    with client.session_factory() as s:
        purge(s)
        assert not s.query(AccountLink).count()


def test_demo_cleanup(client):
    assert client.post("/api/demo").is_success
    with client.session_factory() as s:
        assert purge(s) == 0
        user = s.query(User).filter(User.demo_until.isnot(None)).one()
        user.demo_until = datetime.now(UTC) - timedelta(minutes=1)
        s.commit()
    assert client.get("/api/dashboard").status_code == 401
    with client.session_factory() as s:
        assert purge(s) == 1
        assert purge(s) == 0
        assert s.query(User).one().email == credentials["email"]
        for table in Base.metadata.sorted_tables:
            if "owner" in table.c:
                assert not s.query(table).count()
