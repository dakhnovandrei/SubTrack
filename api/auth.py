import os
import secrets
from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import Depends, Request, Response
from sqlalchemy.orm import Session

from .core import db, fail, secret
from .models import User
from .repositories import Store
from .schemas import Login

hasher = PasswordHasher()


def authenticate(s: Session, data: Login):
    u = (
        s.query(User)
        .filter_by(email=data.email.lower(), demo_until=None)
        .with_for_update()
        .first()
    )
    if not u:
        fail("Проверьте почту и пароль", 401)
    try:
        hasher.verify(u.password, data.password)
    except VerificationError:
        fail("Проверьте почту и пароль", 401)
    return u


def issue(s, u, res: Response):
    u.session = secrets.token_urlsafe(32)
    s.commit()
    for kind, ttl in [("access", 900), ("refresh", 2592000)]:
        token = jwt.encode(
            dict(
                sub=str(u.id),
                sid=u.session,
                kind=kind,
                exp=datetime.now(UTC) + timedelta(seconds=ttl),
            ),
            secret,
            algorithm="HS256",
        )
        res.set_cookie(
            kind,
            token,
            max_age=ttl,
            httponly=True,
            secure=os.getenv("SECURE_COOKIE") == "1",
            samesite="strict",
            path="/api",
        )
    return {"ok": True}


def validate(req, s, kind):
    try:
        p = jwt.decode(req.cookies.get(kind, ""), secret, algorithms=["HS256"])
    except jwt.InvalidTokenError:
        fail("Войдите в аккаунт", 401)
    u = s.get(User, int(p["sub"]), with_for_update=kind == "refresh")
    if u and u.demo_until and u.demo_until.replace(tzinfo=UTC) <= datetime.now(UTC):
        fail("Демо завершено", 401)
    if not u or not u.session or p["sid"] != u.session or p["kind"] != kind:
        fail("Сессия истекла", 401)
    return Store(s, u)


def current(req: Request, s: Session = Depends(db)) -> Store:
    return validate(req, s, "access")
