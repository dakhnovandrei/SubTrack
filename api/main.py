import os
import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated
from zoneinfo import available_timezones

from fastapi import BackgroundTasks, Depends, FastAPI, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .accounts import finish, request_link
from .auth import authenticate, current, issue, validate
from .core import db, fail, logger
from .demo import seed
from .imports import ingest, read_csv, receipt
from .models import DetectedSubscription, Notification, Subscription, User
from .repositories import Store
from .schemas import Address, Finish, Form, Login, Receipt, Upload
from .services import dashboard, record, savings

app = FastAPI(title="SubTrack")
R = Annotated[Store, Depends(current)]
DB = Annotated[Session, Depends(db)]


@app.middleware("http")
async def guard(req: Request, call_next):
    if req.method in ("POST", "PUT", "DELETE"):
        if req.headers.get("sec-fetch-site") == "cross-site":
            return JSONResponse({"detail": "Запрос отклонён"}, 403)
        if (
            int(req.headers.get("content-length", "0")) > 3000000
            or "transfer-encoding" in req.headers
        ):
            return JSONResponse({"detail": "Файл слишком большой"}, 413)
    try:
        return await call_next(req)
    except Exception as error:
        logger.error("Request failed %s", type(error).__name__)
        return JSONResponse({"detail": "Ошибка сервера"}, 500)


@app.exception_handler(RequestValidationError)
async def invalid(req, error):
    return JSONResponse({"detail": "Проверьте поля, даты, ссылку и сумму"}, 422)


@app.exception_handler(IntegrityError)
async def conflict(req, error):
    return JSONResponse({"detail": "Запись уже существует"}, 409)


@app.get("/api/health")
def health():
    return {
        "ok": True,
        "local_mail": os.getenv("SMTP_HOST") == "mailpit",
        "demo": os.getenv("DEMO", "1") == "1",
    }


@app.post("/api/register")
def register(data: Address, s: DB, tasks: BackgroundTasks):
    return request_link(s, data.email, "verify", tasks)


@app.post("/api/forgot")
def forgot(data: Address, s: DB, tasks: BackgroundTasks):
    return request_link(s, data.email, "reset", tasks)


@app.post("/api/finish")
def complete(data: Finish, s: DB):
    return finish(s, data)


@app.post("/api/login")
def login(data: Login, s: DB, res: Response):
    return issue(s, authenticate(s, data), res)


@app.post("/api/demo")
def demo(s: DB, res: Response):
    if not health()["demo"]:
        fail("Демо отключено")
    u = User(
        email=secrets.token_hex(8) + "@demo.invalid",
        password="!",
        demo_until=datetime.now(UTC)
        + timedelta(hours=max(1, int(os.getenv("DEMO_TTL_HOURS", "24")))),
    )
    s.add(u)
    s.flush()
    seed(Store(s, u))
    return issue(s, u, res)


@app.post("/api/refresh")
def refresh(req: Request, s: DB, res: Response):
    return issue(s, validate(req, s, "refresh").u, res)


@app.post("/api/logout")
def logout(r: R, res: Response):
    r.u.session = None
    r.s.commit()
    for key in ["access", "refresh"]:
        res.delete_cookie(key, path="/api")


@app.get("/api/dashboard")
def overview(r: R):
    return dashboard(r)


@app.get("/api/subscriptions")
def subscriptions(
    r: R,
    q: str = "",
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    desc: bool = False,
):
    return [
        record(x)
        for x in r.rows(Subscription)
        .filter(Subscription.name.icontains(q, autoescape=True))
        .order_by(Subscription.due.desc() if desc else Subscription.due)
        .offset(offset)
        .limit(limit)
    ]


@app.post("/api/subscriptions")
def create(data: Form, r: R):
    sub = r.save(data)
    r.s.commit()
    return sub.id


@app.put("/api/subscriptions/{i}")
def update(i: int, data: Form, r: R):
    r.save(data, i)
    r.s.commit()


@app.delete("/api/subscriptions/{i}")
def remove(i: int, r: R):
    r.s.delete(r.get(Subscription, i))
    r.s.commit()


@app.post("/api/preview")
def preview(data: Upload, r: R):
    head, rows = read_csv(data.csv)
    return dict(head=head, rows=rows[:5], count=len(rows))


@app.post("/api/import")
def upload(data: Upload, r: R):
    count = ingest(r, data)
    r.s.commit()
    return count


@app.post("/api/receipt")
def parse(data: Receipt, r: R):
    return receipt(data.text)


@app.post("/api/decision")
def decide(data: dict[int, bool], r: R):
    for i, accept in data.items():
        item = (
            r.rows(DetectedSubscription)
            .filter_by(id=i, state="pending")
            .with_for_update()
            .first()
        )
        if not item:
            fail("Предложение уже обработано", 409)
        if accept:
            r.save(Form(**item.data))
        item.state = "accepted" if accept else "rejected"
    r.s.commit()


@app.post("/api/read")
def read(r: R):
    r.rows(Notification).update({"read": 1})
    r.s.commit()


@app.post("/api/zone")
def zone(zone: str, r: R):
    if zone not in available_timezones():
        fail()
    r.u.zone = zone
    r.s.commit()


@app.post("/api/savings")
def calculate(ids: list[int], currency: str, r: R):
    return savings(r, ids, currency)


app.mount("/", StaticFiles(directory="dist", html=True, check_dir=False))
