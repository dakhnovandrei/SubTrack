from sqlalchemy import (
    JSON,
    Date,
    DateTime,
    ForeignKey,
    Numeric,
    UniqueConstraint,
)
from sqlalchemy import Column as C
from sqlalchemy import Integer as I
from sqlalchemy import String as S
from sqlalchemy.orm import declarative_base, declared_attr

Base = declarative_base()


class User(Base):
    __tablename__ = "users"
    id = C(I, primary_key=True)
    email = C(S, unique=True, nullable=False)
    password = C(S, nullable=False)
    zone = C(S, default="Europe/Moscow")
    session = C(S)
    demo_until = C(DateTime(timezone=True), index=True)


class Owned:
    id = C(I, primary_key=True)

    @declared_attr
    def owner(cls):
        return C(
            I, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
        )


class Category(Owned, Base):
    __tablename__ = "categories"
    name = C(S, nullable=False)
    __table_args__ = (UniqueConstraint("owner", "name"),)


class Subscription(Owned, Base):
    __tablename__ = "subscriptions"
    name = C(S, nullable=False)
    category_id = C(I, ForeignKey("categories.id"), nullable=False)
    amount = C(Numeric(14, 2), nullable=False)
    currency = C(S(3), nullable=False)
    period = C(S, nullable=False)
    days = C(I)
    start = C(Date, nullable=False)
    due = C(Date, nullable=False, index=True)
    trial = C(Date)
    status = C(S, nullable=False)
    url = C(S)
    notes = C(S)
    icon = C(S)


class Reminder(Owned, Base):
    __tablename__ = "reminders"
    sub = C(
        I,
        ForeignKey("subscriptions.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    days = C(I, nullable=False)
    __table_args__ = (UniqueConstraint("sub", "days"),)


class ImportHistory(Owned, Base):
    __tablename__ = "imports"
    day = C(Date)
    count = C(I)


class Transaction(Owned, Base):
    __tablename__ = "transactions"
    batch = C(I, ForeignKey("imports.id"))
    name = C(S, nullable=False)
    amount = C(Numeric(14, 2), nullable=False)
    currency = C(S(3), nullable=False)
    day = C(Date, nullable=False, index=True)
    fingerprint = C(S, nullable=False)
    __table_args__ = (UniqueConstraint("owner", "fingerprint"),)


class DetectedSubscription(Owned, Base):
    __tablename__ = "suggestions"
    signature = C(S)
    data = C(JSON)
    state = C(S, default="pending")
    __table_args__ = (UniqueConstraint("owner", "signature"),)


class Notification(Owned, Base):
    __tablename__ = "notifications"
    key = C(S, nullable=False)
    day = C(Date)
    message = C(S)
    read = C(I, default=0)
    __table_args__ = (UniqueConstraint("owner", "key"),)


class AccountLink(Base):
    __tablename__ = "account_links"
    email = C(S, primary_key=True)
    digest = C(S(64), nullable=False, unique=True)
    action = C(S, nullable=False)
    created = C(DateTime(timezone=True), nullable=False)
    expires = C(DateTime(timezone=True), nullable=False, index=True)
