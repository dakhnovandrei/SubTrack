from datetime import timedelta

from .core import today
from .imports import detect
from .models import Transaction
from .schemas import Form
from .services import advance
from .tasks import notify


def seed(r):
    now = today(r.u)
    for index, (name, cost, cat, offset) in enumerate(
        [
            ("Яндекс Плюс", 399, "Развлечения", 1),
            ("Spotify", 599, "Музыка", 3),
            ("Telegram Premium", 299, "Связь", 4),
            ("Кинопоиск", 499, "Развлечения", 6),
            ("iCloud", 149, "Облако", 8),
            ("Netflix", 899, "Развлечения", 9),
            ("VK Музыка", 199, "Музыка", 12),
            ("Notion", 750, "Работа", 15),
            ("YouTube Premium", 349, "Развлечения", 18),
            ("Google One", 199, "Облако", 21),
            ("Иви", 399, "Развлечения", 24),
            ("Okko", 499, "Развлечения", 26),
            ("Wink", 250, "Другое", 28),
            ("Литрес", 329, "Книги", 19),
            ("Fitmost", 990, "Спорт", 20),
        ]
    ):
        due = now + timedelta(days=offset)
        trial = index in (1, 5)
        start = advance(due, "month", -8)
        if index < 13:
            r.save(
                Form(
                    name=name,
                    category=cat,
                    start=now if trial else start,
                    due=due,
                    status="trial"
                    if trial
                    else "cancelled"
                    if index == 12
                    else "active",
                    amount=cost,
                    trial=due if trial else None,
                    reminders=[0, 1, 3, 7],
                )
            )
        if not trial:
            for n in range(1, [9, 8, 7, 5, 8, 7, 4, 3, 6, 9, 2, 7, 5, 4, 5][index]):
                day = advance(due, "month", -n)
                if day <= now:
                    r.add(
                        Transaction,
                        day=day,
                        name=name,
                        currency="RUB",
                        amount=cost,
                        fingerprint=f"demo/{index}/{n}",
                    )
    detect(r)
    r.s.commit()
    notify(r)
