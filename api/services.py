from datetime import date, timedelta
from decimal import ROUND_HALF_UP
from decimal import Decimal as D

from dateutil.relativedelta import relativedelta

from .core import today
from .models import (
    Category,
    DetectedSubscription,
    Notification,
    Reminder,
    Subscription,
    Transaction,
)
from .repositories import Store


def advance(anchor: date, period: str, n: int, days=30) -> date:
    if period in ("week", "custom"):
        return anchor + timedelta(days=(7 if period == "week" else days) * n)
    return anchor + relativedelta(
        months={"month": 1, "quarter": 3, "year": 12}[period] * n
    )


def occurrences(sub, start, end):
    if sub.status not in ("active", "trial"):
        return
    delta = (start - sub.due).days
    n = max(
        0,
        delta
        // {"week": 7, "custom": sub.days, "month": 31, "quarter": 92, "year": 366}[
            sub.period
        ],
    )
    while (day := advance(sub.due, sub.period, n, sub.days)) < end:
        if day >= start:
            yield day
        n += 1


def monthly(sub):
    return (
        sub.amount
        * {
            "month": D(1),
            "quarter": D(1) / 3,
            "week": D(365) / 84,
            "year": D(1) / 12,
            "custom": D(365) / (12 * sub.days),
        }[sub.period]
    )


def money(value):
    return str(D(value).quantize(D(".01"), rounding=ROUND_HALF_UP))


def record(row):
    return {
        c.name: money(row.amount) if c.name == "amount" else getattr(row, c.name)
        for c in row.__table__.columns
        if c.name != "owner"
    }


def dashboard(r: Store):
    now = today(r.u)
    cats = {c.id: c.name for c in r.rows(Category)}
    reminders = list(r.rows(Reminder))
    subs = []
    totals = dict.fromkeys(["RUB", "USD", "EUR"], D(0))
    for s in r.rows(Subscription).order_by(Subscription.id):
        dates = list(occurrences(s, now, now + relativedelta(months=14)))
        rate = monthly(s) if s.status in ("active", "trial") else D(0)
        totals[s.currency] += rate
        subs.append(
            dict(
                record(s),
                category=cats[s.category_id],
                reminders=[x.days for x in reminders if x.sub == s.id],
                dates=dates,
                monthly=money(rate),
                annual=money(rate * 12),
                next=dates[0]
                if dates
                else s.due
                if s.status in ("active", "trial")
                else None,
            )
        )
    return dict(
        today=now,
        totals={
            cur: dict(month=money(v), year=money(v * 12)) for cur, v in totals.items()
        },
        email=r.u.email,
        zone=r.u.zone,
        subs=subs,
        transactions=[
            dict(name=t.name, day=t.day, amount=money(t.amount), currency=t.currency)
            for t in r.rows(Transaction).order_by(Transaction.day.desc())
        ],
        suggestions=[
            dict(d.data, id=d.id)
            for d in r.rows(DetectedSubscription).filter_by(state="pending")
        ],
        notifications=[
            record(n)
            for n in r.rows(Notification).order_by(Notification.id.desc()).limit(100)
        ],
    )


def savings(r: Store, ids: list[int], currency: str):
    value = sum(
        (
            monthly(s)
            for s in r.rows(Subscription).filter(
                Subscription.id.in_(ids),
                Subscription.currency == currency,
                Subscription.status.in_(["active", "trial"]),
            )
        ),
        D(0),
    )
    return dict(month=money(value), year=money(value * 12))
