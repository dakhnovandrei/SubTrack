import csv
import hashlib
import io
import re
from collections import Counter, defaultdict
from datetime import datetime
from decimal import Decimal as D
from decimal import InvalidOperation
from difflib import SequenceMatcher

from .core import fail, today
from .models import DetectedSubscription, ImportHistory, Subscription, Transaction
from .repositories import Store
from .schemas import Upload, sensitive
from .services import advance, money


def parse_day(s):
    for fmt in ["%Y-%m-%d", "%d.%m.%Y", "%d/%m/%Y", "%Y/%m/%d"]:
        try:
            return datetime.strptime(s.strip().split()[0], fmt).date()
        except ValueError:
            pass
    raise ValueError()


def currency(s):
    return {"₽": "RUB", "РУБ": "RUB", "€": "EUR", "$": "USD", "RUR": "RUB"}.get(
        s.upper(), s.upper()
    )


def normalize(s):
    return re.sub(r"[\W_]+|\d{4,}", "", s.casefold())


def read_csv(raw: str):
    if not raw or sensitive(raw) or "\0" in raw or len(raw.encode()) > 2000000:
        fail("Нужен CSV до 2 МБ")
    try:
        delim = max(";,\t", key=raw.splitlines()[0].count)
        head, *rows = csv.reader(
            io.StringIO(raw.lstrip("\ufeff")), delimiter=delim, strict=True
        )
        if (
            not 3 <= len(head) <= 60
            or not 1 <= len(rows) <= 10000
            or any(len(row) != len(head) for row in rows)
        ):
            raise ValueError()
        return head, rows
    except (csv.Error, ValueError, IndexError):
        fail("Проверьте заголовок и строки CSV")


def ingest(r: Store, data: Upload):
    head, rows = read_csv(data.csv)
    a, b, c, d, e = data.mapping
    if (
        min(a, b, c) < 0
        or min(d, e) < -1
        or max(data.mapping) >= len(head)
        or len({a, b, c}) < 3
    ):
        fail("Укажите столбцы")
    known = {x.fingerprint for x in r.rows(Transaction)}
    batch = r.add(ImportHistory, day=today(r.u), count=0)
    r.s.flush()
    counts = Counter()
    for i, row in enumerate(rows, 2):
        try:
            day = parse_day(row[a])
            name = row[b].strip() or (row[e].strip() if e >= 0 else "")
            cur = currency(row[d].strip()) if d >= 0 else "RUB"
            value = D(re.sub(r"\s", "", row[c]).replace(",", ".")).copy_abs()
            if (
                not value.is_finite()
                or not 0 < value < D("1e12")
                or value != value.quantize(D(".01"))
                or not 1 <= len(name) <= 90
                or cur not in ("RUB", "EUR", "USD")
                or not 1900 <= day.year <= 2100
            ):
                raise ValueError()
        except (IndexError, ValueError, InvalidOperation):
            fail(f"Проверьте строку {i}")
        key = f"{day}|{name.casefold()}|{money(value)}|{cur}"
        counts[key] += 1
        fingerprint = hashlib.sha256(f"{key}|{counts[key]}".encode()).hexdigest()
        if fingerprint in known:
            continue
        r.add(
            Transaction,
            batch=batch.id,
            day=day,
            name=name,
            currency=cur,
            amount=value,
            fingerprint=fingerprint,
        )
        batch.count += 1
    if batch.count:
        detect(r)
    return batch.count


def detect(r: Store):
    groups = defaultdict(list)
    existing = {x.signature for x in r.rows(DetectedSubscription)}
    active = {(normalize(x.name), x.currency) for x in r.rows(Subscription)}
    for t in r.rows(Transaction).order_by(Transaction.day):
        name = normalize(t.name)
        if not name:
            continue
        bucket = groups[t.currency, name[0]]
        group = next(
            (
                g
                for g in reversed(bucket[-50:])
                if abs(g[-1].amount - t.amount) <= t.amount * D(".08")
                and SequenceMatcher(None, name, normalize(g[-1].name)).ratio() >= 0.82
            ),
            None,
        )
        if group is None:
            bucket.append([t])
        else:
            group.append(t)
    for bucket in groups.values():
        for g in bucket:
            if len(g) < 3:
                continue
            t = g[-1]
            if (normalize(t.name), t.currency) in active:
                continue
            for period, tol in [("week", 1), ("month", 3), ("quarter", 5), ("year", 7)]:
                hits = sum(
                    abs((advance(x.day, period, 1) - y.day).days) <= tol
                    for x, y in zip(g, g[1:])
                )
                if hits < 2 or hits * 4 < 3 * (len(g) - 1):
                    continue
                sig = f"{normalize(t.name)}:{t.currency}:{period}"
                if sig in existing:
                    break
                existing.add(sig)
                r.add(
                    DetectedSubscription,
                    signature=sig,
                    data=dict(
                        name=t.name,
                        period=period,
                        amount=money(t.amount),
                        currency=t.currency,
                        start=str(g[0].day),
                        due=str(advance(t.day, period, 1)),
                        confidence=min(
                            99, round(75 * hits / (len(g) - 1)) + 5 * len(g)
                        ),
                        history=[
                            dict(day=str(x.day), amount=money(x.amount)) for x in g
                        ],
                    ),
                )
                break


def receipt(text: str):
    if sensitive(text):
        fail("Удалите платёжные реквизиты")
    name = re.search(
        r"(?:сервис|получатель|подписка(?: на)?|service)\s*[:\-]?\s*([^\n,;]+)",
        text,
        re.I,
    )
    cost = re.search(
        r"(\d+(?:[ \xa0]\d{3})*(?:[.,]\d{1,2})?)\s*(₽|руб|RUB|USD|EUR|\$|€)", text, re.I
    )
    if not cost:
        fail("Не найдена сумма с валютой")
    result = dict(
        name=(name[1] if name else text.strip().splitlines()[0]).strip()[:90],
        amount=re.sub(r"\s", "", cost[1]).replace(",", "."),
        currency=currency(cost[2]),
    )
    for match in re.finditer(r"\b(?:\d{4}-\d\d-\d\d|\d\d[./]\d\d[./]\d{4})\b", text):
        try:
            day = str(parse_day(match[0]))
        except ValueError:
            continue
        prefix = text[: match.start()].split("\n")[-1].lower()
        if re.search("пробн|бесплат|trial", prefix):
            result.update(status="trial", trial=day)
            result.setdefault("due", day)
        elif re.search("след|продл|next|списани", prefix) or "start" in result:
            result["due"] = day
        else:
            result["start"] = day
    return result
