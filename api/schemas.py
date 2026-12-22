import re
from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, HttpUrl, model_validator


def sensitive(value: str) -> bool:
    return bool(
        re.search(
            r"(?<!\d)(?:\d[ -]?){13,19}(?!\d)|\b(?:cvv|cvc)\s*[:=]?\s*\d{3,4}\b",
            value,
            re.I,
        )
    )


class Login(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class Form(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=90)
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    currency: Literal["RUB", "USD", "EUR"] = "RUB"
    category: str = Field(default="Другое", min_length=1, max_length=45)
    period: Literal["month", "year", "week", "quarter", "custom"] = "month"
    days: int = Field(default=30, ge=1, le=3650)
    status: Literal["active", "trial", "paused", "cancelled"] = "active"
    start: date
    due: date
    trial: date | None = None
    url: str = Field(default="", max_length=500)
    notes: str = Field(default="", max_length=1500)
    icon: str = Field(default="", max_length=50)
    reminders: set[Literal[0, 1, 3, 7]] = {1, 3}

    @model_validator(mode="after")
    def check(self):
        if any(
            sensitive(v)
            for v in (self.name, self.category, self.notes, self.url, self.icon)
        ):
            raise ValueError("payment details")
        if self.url:
            HttpUrl(self.url)
        if self.status == "trial" and (
            not self.trial or self.trial < self.start or self.trial > self.due
        ):
            raise ValueError("trial")
        if self.due < self.start or self.due.year > 2100 or self.start.year < 1900:
            raise ValueError("date")
        return self


class Upload(BaseModel):
    csv: str = Field(max_length=2000000)
    mapping: list[int] = Field(min_length=5, max_length=5)


class Receipt(BaseModel):
    text: str = Field(max_length=20000)


class Address(BaseModel):
    email: EmailStr


class Finish(BaseModel):
    token: str = Field(min_length=43, max_length=43)
    action: Literal["verify", "reset"]
    password: str = Field(min_length=8, max_length=128)
