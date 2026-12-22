import { useState } from "react";
import {
  ArrowRight,
  BellRing,
  Calculator,
  CalendarDays,
  Check,
  Clock3,
  ShieldCheck,
  WalletCards,
} from "lucide-react";
import { Brand, cash, Logo } from "./common";

const example = [
  { name: "Netflix", price: 899, label: "Пробный период закончится завтра" },
  { name: "Яндекс Плюс", price: 399, label: "Списание через 3 дня" },
  { name: "Telegram Premium", price: 299, label: "Списание через 6 дней" },
];
const features = [
  [BellRing, "Напоминания", "За 7, 3 или 1 день до оплаты"],
  [CalendarDays, "Календарь", "Все списания по датам"],
  [WalletCards, "Расходы", "Прогноз на 12 месяцев"],
] as const;

export function Preview() {
  return (
    <div className="preview">
      <div className="between">
        <div>
          <small>Пример подписок</small>
          <strong>
            3 сервиса ·{" "}
            <em>{cash(example.reduce((a, s) => a + s.price, 0))} / мес.</em>
          </strong>
        </div>
        <span className="urgent">
          <Clock3 />1 пробный период
        </span>
      </div>
      {example.map(({ name, price, label }) => (
        <div key={name} className="sample row">
          <Logo name={name} />
          <div className="grow">
            <b>{name}</b>
            <small>{label}</small>
          </div>
          <b>{cash(price)}</b>
        </div>
      ))}
    </div>
  );
}
type Props = {
  login: () => void;
  register: () => void;
  demo?: () => void;
  busy: boolean;
};
export function Welcome({ login, register, demo, busy }: Props) {
  const [cost, setCost] = useState(1000);
  return (
    <div className="welcome">
      <header className="between">
        <Brand />
        <div className="row shortcuts">
          <a href="#features">Возможности</a>
          <a href="#calculator">Калькулятор</a>
        </div>
        <div className="row">
          <button onClick={login}>Войти</button>
          <button className="primary" onClick={register}>
            Регистрация
          </button>
        </div>
      </header>
      <div className="hero">
        <span className="eyebrow">
          <ShieldCheck />
          Без подключения к банку
        </span>
        <h1>
          Забудьте о случайных
          <br />
          списаниях за{" "}
          <em>
            пробные
            <br />
            подписки
          </em>
        </h1>
        <p>
          Соберите подписки в одном месте. SubTrack покажет расходы и напомнит,
          когда закончится пробный период.
        </p>
        <div className="row ctas">
          <button className="primary" onClick={register}>
            Создать аккаунт <ArrowRight />
          </button>
          {demo && (
            <button className="outline" onClick={demo} disabled={busy}>
              Открыть демоверсию
            </button>
          )}
        </div>
        <Preview />
      </div>
      <div id="features">
        {features.map(([Icon, title, note]) => (
          <div key={title}>
            <Icon />
            <h2>{title}</h2>
            <small>{note}</small>
          </div>
        ))}
      </div>
      <section id="calculator">
        <Calculator />
        <h2>Сколько можно сэкономить за год?</h2>
        <label htmlFor="unused" className="between">
          Ненужные подписки в месяц <b>{cash(cost)}</b>
        </label>
        <input
          id="unused"
          type="range"
          min={0}
          step={50}
          max={5000}
          value={cost}
          onChange={(e) => setCost(+e.target.value)}
        />
        <output htmlFor="unused">{cash(cost * 12)} за год</output>
        <button className="primary" onClick={register}>
          Начать учёт <ArrowRight />
        </button>
      </section>
      <footer className="between">
        <Brand />
        <button onClick={login}>Войти в аккаунт</button>
      </footer>
    </div>
  );
}
export function AuthPreview() {
  return (
    <div className="authPreview">
      <div>
        <div className="eyebrow">
          <BellRing />
          Напоминания
        </div>
        <Preview />
        <h2>Узнайте о списании заранее</h2>
        <p>
          Выберите, за сколько дней напомнить об оплате. Если сервис больше не
          нужен, у вас будет время отменить подписку.
        </p>
        <div className="row">
          <Check />
          Уведомления в приложении и по почте
        </div>
      </div>
    </div>
  );
}
