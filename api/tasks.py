import os
import smtplib
import ssl
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage

from celery import Celery
from sqlalchemy.exc import IntegrityError

from .core import Session, logger, today
from .models import AccountLink, Notification, Reminder, Subscription, User
from .repositories import Store
from .services import money, occurrences

celery = Celery("subtrack", broker=os.getenv("REDIS_URL", "redis://localhost:6379/0"))
celery.conf.beat_schedule = {
    "hourly": dict(task="alerts", schedule=3600),
    "cleanup": dict(task="cleanup", schedule=900),
}


def email(address, text, subject="SubTrack · Напоминание"):
    env = os.environ
    if not env.get("SMTP_HOST") or address.endswith("@demo.invalid"):
        return
    msg = EmailMessage()
    msg["From"] = env["SMTP_FROM"]
    msg["To"] = address
    msg["Subject"] = subject
    msg.set_content(text)
    with smtplib.SMTP(
        env["SMTP_HOST"], int(env.get("SMTP_PORT") or 587), timeout=10
    ) as smtp:
        if env["SMTP_HOST"] != "mailpit":
            smtp.starttls(context=ssl.create_default_context())
        if env["SMTP_HOST"] != "mailpit" and env.get("SMTP_USER"):
            smtp.login(env["SMTP_USER"], env["SMTP_PASSWORD"])
        smtp.send_message(msg)


def notify(r: Store):
    now = today(r.u)
    for sub in (
        r.rows(Subscription).filter(Subscription.status.in_(["active", "trial"])).all()
    ):
        if sub.status == "trial" and sub.trial < now:
            sub.status = "active"
            r.s.commit()
        dates = {
            day: "Списание" for day in occurrences(sub, now, now + timedelta(days=8))
        }
        if sub.status == "trial":
            dates[sub.trial] = "Закончится пробный период"
        offsets = {x.days for x in r.rows(Reminder).filter_by(sub=sub.id)}
        for day, label in dates.items():
            diff = (day - now).days
            key = f"{sub.id}/{day}/{diff}"
            if diff not in offsets or r.rows(Notification).filter_by(key=key).first():
                continue
            text = f"{sub.name} · {day:%d.%m.%Y}. {label}. Сумма {money(sub.amount)} {sub.currency}."
            r.add(Notification, day=now, key=key, message=text)
            try:
                r.s.commit()
            except IntegrityError:
                r.s.rollback()
                continue
            try:
                email(r.u.email, text)
            except Exception:
                logger.warning("SMTP delivery failed")


def purge(s):
    now = datetime.now(UTC)
    s.query(AccountLink).filter(AccountLink.expires <= now).delete(
        synchronize_session=False
    )
    count = (
        s.query(User)
        .filter(
            User.demo_until <= now,
            User.password == "!",
            User.email.like("%@demo.invalid"),
        )
        .delete(synchronize_session=False)
    )
    s.commit()
    return count


@celery.task(name="cleanup")
def cleanup():
    with Session() as s:
        return purge(s)


@celery.task(name="alerts")
def alerts():
    with Session() as s:
        for user in s.query(User).all():
            notify(Store(s, user))


if __name__ == "__main__":
    cleanup()
    alerts()
