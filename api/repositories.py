from sqlalchemy.orm import Session

from .core import fail
from .models import Category, Owned, Reminder, Subscription, User
from .schemas import Form


class Store:
    def __init__(self, s: Session, u: User):
        self.s = s
        self.u = u

    def rows(self, m: type[Owned]):
        return self.s.query(m).filter_by(owner=self.u.id)

    def get(self, m, i: int):
        row = self.rows(m).filter_by(id=i).first()
        if not row:
            fail("Запись не найдена", 404)
        return row

    def add(self, m, **fields):
        obj = m(owner=self.u.id, **fields)
        self.s.add(obj)
        return obj

    def save(self, f: Form, i=None):
        cat = self.rows(Category).filter_by(name=f.category).first() or self.add(
            Category, name=f.category
        )
        self.s.flush()
        sub = self.get(Subscription, i) if i else self.add(Subscription)
        sub.category_id = cat.id
        for k, v in f.model_dump(exclude={"category", "reminders"}).items():
            setattr(sub, k, v)
        self.s.flush()
        self.rows(Reminder).filter_by(sub=sub.id).delete()
        for d in f.reminders:
            self.add(Reminder, sub=sub.id, days=d)
        return sub
