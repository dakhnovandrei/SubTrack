import hashlib
import os
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import BackgroundTasks
from sqlalchemy import delete
from sqlalchemy.orm import Session

from .auth import hasher
from .core import fail, logger
from .models import AccountLink, User
from .schemas import Finish
from .tasks import email


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def send_link(address: str, action: str, token: str, minutes: int):
    title = "Подтверждение почты" if action == "verify" else "Восстановление пароля"
    base = os.getenv("APP_URL", "http://127.0.0.1:8000").rstrip("/")
    link = f"{base}/#{action}={token}"
    try:
        email(
            address,
            f"{title} в SubTrack\n\nПерейдите по ссылке и задайте пароль в течение {minutes} мин.\n{link}\n\nЕсли вы не запрашивали письмо, проигнорируйте его.",
            f"SubTrack · {title}",
        )
    except Exception:
        logger.warning("Account email delivery failed")


def request_link(s: Session, address: str, action: str, tasks: BackgroundTasks):
    if not os.getenv("SMTP_HOST"):
        fail("Почта не настроена. Проверьте параметры SMTP.", 503)
    address = address.lower()
    result = {"ok": True}
    user = s.query(User).filter_by(email=address).first()
    if (action == "verify") != (user is None) or (user and user.demo_until):
        return result
    now = datetime.now(UTC)
    existing = s.query(AccountLink).filter_by(email=address).with_for_update().first()
    if existing and existing.created.replace(tzinfo=UTC) > now - timedelta(seconds=60):
        return result
    minutes = 60 if action == "verify" else 15
    token = secrets.token_urlsafe(32)
    row = existing or AccountLink(email=address)
    row.action = action
    row.digest = digest(token)
    row.created = now
    row.expires = now + timedelta(minutes=minutes)
    s.add(row)
    s.commit()
    tasks.add_task(send_link, address, action, token, minutes)
    return result


def finish(s: Session, form: Finish):
    address = s.scalar(
        delete(AccountLink)
        .where(
            AccountLink.digest == digest(form.token),
            AccountLink.expires > datetime.now(UTC),
            AccountLink.action == form.action,
        )
        .returning(AccountLink.email)
    )
    if not address:
        fail("Ссылка недействительна или устарела. Запросите новое письмо.")
    password = hasher.hash(form.password)
    if form.action == "verify":
        s.add(User(email=address, password=password))
    else:
        user = (
            s.query(User)
            .filter_by(email=address, demo_until=None)
            .with_for_update()
            .first()
        )
        if not user:
            fail()
        user.password = password
        user.session = None
    s.commit()
    return {"ok": True}
