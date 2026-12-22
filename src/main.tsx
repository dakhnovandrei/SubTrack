import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  CalendarDays,
  WalletCards,
  ChartColumn,
  FileUp,
  Settings,
  Bell,
  Plus,
  ChevronRight,
  ArrowUpRight,
  LogOut,
  Clock3,
} from "lucide-react";
import {
  api,
  Arrows,
  Brand,
  cash,
  date,
  fmt,
  Graph,
  Logo,
  sum,
  type Data,
  type Draft,
  type Sub,
} from "./common";
import { Drawer, List, ImportPage } from "./manage";
import "@fontsource-variable/inter";
import "./style.css";
import "./welcome.css";
const pages = [
  "Обзор",
  "Подписки",
  "Календарь",
  "Расходы",
  "Импорт",
  "Настройки",
  "Уведомления",
];
const icons = [
  LayoutDashboard,
  WalletCards,
  CalendarDays,
  ChartColumn,
  FileUp,
  Settings,
  Bell,
];
const first = (s: string) => s.slice(0, 7) + "-01";
import { Auth } from "./Auth";
let link = location.hash.match(/^#(verify|reset)=([A-Za-z0-9_-]{43})$/);
if (link) history.replaceState(null, "", location.pathname);
function App() {
  const [data, set] = useState<Data>(),
    [loading, load] = useState(true),
    [error, err] = useState(""),
    [localMail, mail] = useState(false),
    [demo, allow] = useState(false),
    [page, go] = useState(0),
    [draft, open] = useState<Draft>(),
    [cur, currency] = useState("RUB"),
    [offset, shift] = useState(0),
    [month, monthTo] = useState(0),
    [day, choose] = useState(""),
    [selected, pick] = useState<number[]>([]),
    [dark, theme] = useState(localStorage.subtrackTheme !== "light"),
    [saving, save] = useState({ month: "0", year: "0" }),
    [busy, lock] = useState(false);
  const reload = async () => {
    set(await api("dashboard"));
    link = null;
  };
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    lock(true);
    err("");
    try {
      await fn();
    } catch (e) {
      err((e as Error).message);
    } finally {
      lock(false);
    }
  };
  function reset() {
    set(undefined);
    open(undefined);
    go(0);
    pick([]);
    currency("RUB");
    choose("");
    monthTo(0);
    shift(0);
  }
  useEffect(() => {
    window.addEventListener("expired", reset);
    api("health")
      .then((x) => {
        allow(x.demo);
        mail(x.local_mail);
      })
      .catch(() => err("Сервер недоступен"));
    if (link) {
      load(false);
      return;
    }
    reload()
      .catch((e) => {
        if (e.message !== "Войдите в аккаунт") err(e.message);
      })
      .finally(() => load(false));
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.subtrackTheme = dark ? "dark" : "light";
  }, [dark]);
  useEffect(() => {
    let active = true;
    if (data)
      api("savings?currency=" + cur, selected)
        .then((x) => {
          if (active) save(x);
        })
        .catch((e) => err(e.message));
    return () => {
      active = false;
    };
  }, [selected, cur, data]);
  function navigate(i: number) {
    go(i);
    choose("");
    shift(0);
    monthTo(0);
    err("");
    window.scrollTo(0, 0);
  }
  const alert = error && (
    <button className="alert" role="alert" onClick={() => err("")}>
      {error} ×
    </button>
  );
  if (loading) return <p>Загрузка…</p>;
  if (!data)
    return (
      <main className="auth">
        <Auth
          {...{ link, run, busy, demo, localMail, reload }}
          clear={() => err("")}
        />
        {alert}
      </main>
    );
  const { today, subs, email, transactions, notifications } = data;
  const isDemo = email.endsWith("@demo.invalid");
  const list = subs
    .filter((s) => s.currency === cur && s.next)
    .sort((a, b) => a.next!.localeCompare(b.next!));
  const total = Number(data.totals[cur].month),
    annual = data.totals[cur].year;
  const events = list
    .flatMap((s) => s.dates.map((day) => ({ s, day })))
    .sort((a, b) => a.day.localeCompare(b.day));
  const activeTrials = list.filter(
    (s) => s.status === "trial" && s.trial! >= today,
  );
  const current = date(first(today), 0, month);
  const days = Array.from(
    {
      length: Math.round(
        (Date.parse(date(current, 0, 1)) - Date.parse(current)) / 86400000,
      ),
    },
    (_, i) => date(current, i),
  );
  const monthEvents = events.filter((e) => first(e.day) === current);
  const visible = day
    ? events.filter((e) => e.day === day)
    : page === 2
      ? monthEvents
      : events.filter((e) => e.day >= date(today, offset)).slice(0, 6);
  const money = (v: string | number) => cash(v, cur);
  function series(future: boolean) {
    return Array.from({ length: future ? 12 : 6 }, (_, i) => {
      const m = date(first(today), 0, future ? i : i - 5);
      return {
        label: fmt(m, { month: "short" }).replace(".", ""),
        value: future
          ? sum(events.filter((x) => first(x.day) === m).map((e) => e.s.amount))
          : sum(
              transactions
                .filter((t) => t.currency === cur && first(t.day) === m)
                .map((t) => t.amount),
            ),
      };
    });
  }
  const chart = (
    <Graph title="Расходы за 6 месяцев" values={series(false)} cur={cur} />
  );
  const categories = [...new Set(list.map((s) => s.category))]
    .map((name) => ({
      name,
      value: sum(list.filter((s) => s.category === name).map((s) => s.monthly)),
    }))
    .sort((a, b) => b.value - a.value);
  const cats = (
    <section>
      <h2>По категориям</h2>
      <p>В среднем за месяц</p>
      {categories.map(({ name, value }, i) => (
        <div className="category" key={name}>
          <div className="between">
            <span>{name}</span>
            <b>{money(value)}</b>
          </div>
          <div className="track">
            <div
              style={{
                width: (value / total) * 100 + "%",
                background: [
                  "var(--bar)",
                  "var(--cyan)",
                  "#f5b760",
                  "#fd8081",
                  "#9e9af8",
                ][i % 5],
              }}
            />
          </div>
        </div>
      ))}
      {!list.length && <p>Нет подписок</p>}
    </section>
  );
  const endings = activeTrials.filter(
    (s) =>
      s.trial !== s.next &&
      (day ? s.trial === day : page === 2 && first(s.trial!) === current),
  );
  const payments = (
    <section className="payments">
      <div className="between">
        <h2>{day ? fmt(day) : "Ближайшие списания"}</h2>
        {day ? (
          <button onClick={() => choose("")}>Все даты</button>
        ) : (
          page === 0 && (
            <button className="link" onClick={() => navigate(2)}>
              Календарь <ChevronRight />
            </button>
          )
        )}
      </div>
      {day && <p>За день · {money(sum(visible.map((e) => e.s.amount)))}</p>}
      {endings.map((s) => (
        <button key={s.id} className="payment warn" onClick={() => open(s)}>
          {s.name} · пробный период до {fmt(s.trial!)}
        </button>
      ))}
      {visible.map(({ s, day: d }) => (
        <button
          className={
            "payment " +
            (s.status === "trial" &&
            s.trial! >= today &&
            s.trial! <= date(today, 7) &&
            s.next === d
              ? "upcomingTrial"
              : "")
          }
          key={s.id + d}
          onClick={() => open(s)}
        >
          <Logo name={s.icon || s.name} />
          <span className="grow">
            <b>{s.name}</b>
            <small>
              {d === today
                ? "Сегодня"
                : d === date(today, 1)
                  ? "Завтра"
                  : fmt(d)}
            </small>
            {s.status === "trial" && s.trial! >= today && s.next === d && (
              <small className="warn">Пробный период до {fmt(s.trial!)}</small>
            )}
          </span>
          <b>{money(s.amount)}</b>
          <ChevronRight />
        </button>
      ))}
      {!visible.length && <p>Нет запланированных списаний</p>}
    </section>
  );
  function cell(d: string) {
    const items = events.filter((e) => e.day === d);
    return (
      <button
        key={d}
        className={
          "cell " + (day === d || (!day && today === d) ? "chosen" : "")
        }
        onClick={() => choose(day === d ? "" : d)}
      >
        {page === 0 && <small>{fmt(d, { weekday: "short" })}</small>}
        <b>{Number(d.slice(-2))}</b>
        {page === 2 && items.length > 0 ? (
          <small>{money(sum(items.map((e) => e.s.amount)))}</small>
        ) : (
          <i
            className={
              items.length || activeTrials.some((s) => s.trial === d)
                ? "dot"
                : ""
            }
          />
        )}
      </button>
    );
  }
  const calc = (
    <section>
      <h2>Возможная экономия</h2>
      <strong className="green">{money(saving.month)} в месяц</strong>
      <p>{money(saving.year)} за год</p>
      {page === 3 ? (
        list.map((s) => (
          <label key={s.id} className="row check">
            <input
              type="checkbox"
              checked={selected.includes(s.id)}
              onChange={() =>
                pick(
                  selected.includes(s.id)
                    ? selected.filter((i) => i !== s.id)
                    : [...selected, s.id],
                )
              }
            />
            {s.name}
          </label>
        ))
      ) : (
        <button className="link" onClick={() => navigate(3)}>
          Выбрать подписки <ArrowUpRight />
        </button>
      )}
    </section>
  );
  function nav(i: number) {
    const Icon = icons[i];
    return (
      <button
        key={i}
        className={page === i ? "active" : ""}
        onClick={() => navigate(i)}
      >
        <Icon />
        {pages[i]}
      </button>
    );
  }
  return (
    <>
      <aside>
        <Brand />
        <nav>{[0, 1, 2, 3, 4].map(nav)}</nav>
        <div className="bottom">
          {nav(5)}
          <button className="profile" onClick={() => navigate(5)}>
            <span className="avatar">
              {isDemo ? "Д" : email[0].toUpperCase()}
            </span>
            <span>{isDemo ? "Демо-аккаунт" : email}</span>
          </button>
        </div>
      </aside>
      <main>
        <header className="between">
          <h1>{pages[page]}</h1>
          <div className="row actions">
            {[0, 2, 3].includes(page) &&
              (cur !== "RUB" ||
                [...subs, ...transactions].some(
                  (s) => s.currency !== "RUB",
                )) && (
                <select
                  aria-label="Валюта"
                  value={cur}
                  onChange={(e) => currency(e.target.value)}
                >
                  {["RUB", "USD", "EUR"].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              )}
            <button
              aria-label="Настройки"
              className="mobile"
              onClick={() => navigate(5)}
            >
              <Settings />
            </button>
            <button
              aria-label="Уведомления"
              className="bell"
              onClick={() => {
                navigate(6);
                run(reload);
              }}
            >
              <Bell />
              {notifications.some((n) => !n.read) && <i />}
            </button>
            <button
              className="primary"
              aria-label="Добавить подписку"
              onClick={() => open({ currency: cur })}
            >
              <Plus />
              <span>Добавить подписку</span>
            </button>
          </div>
        </header>
        {page === 0 && (
          <div className="columns">
            <div className="stack">
              <section className="summary">
                <div className="muted">Расходы за месяц</div>
                <div className="amount">{money(total)}</div>
                <div className="row stats">
                  <span>{money(annual)} в год</span>
                  <span>Активных {list.length - activeTrials.length}</span>
                  <span>Пробных {activeTrials.length}</span>
                </div>
                <div className="between striptitle">
                  <b>
                    {fmt(date(today, offset))} – {fmt(date(today, offset + 6))}
                  </b>
                  <Arrows
                    index={offset}
                    max={350}
                    move={(n) => {
                      shift(Math.min(350, Math.max(0, offset + 7 * n)));
                      choose("");
                    }}
                  />
                </div>
                <div className="week">
                  {Array.from({ length: 7 }, (_, i) =>
                    cell(date(today, i + offset)),
                  )}
                </div>
              </section>
              {payments}
            </div>
            <div className="stack">
              {activeTrials
                .filter((s) => s.trial! <= date(today, 7))
                .map((s) => (
                  <button key={s.id} className="trial" onClick={() => open(s)}>
                    <Clock3 />
                    <span>
                      <b>{s.name}</b> · пробный период до {fmt(s.trial!)}
                    </span>
                    <ChevronRight />
                  </button>
                ))}
              {chart}
              {cats}
              {calc}
            </div>
          </div>
        )}
        {page === 1 && <List subs={subs} open={open} />}
        {page === 2 && (
          <div className="columns">
            <section>
              <div className="between">
                <h2 className="capitalize">
                  {fmt(current, { month: "long", year: "numeric" })}
                </h2>
                <Arrows
                  index={month}
                  max={12}
                  move={(n) => {
                    monthTo(Math.min(12, Math.max(0, month + n)));
                    choose("");
                  }}
                />
              </div>
              <p>За месяц · {money(sum(monthEvents.map((e) => e.s.amount)))}</p>
              <div className="week calendar">
                {"Пн Вт Ср Чт Пт Сб Вс".split(" ").map((x) => (
                  <small key={x}>{x}</small>
                ))}
                {Array.from(
                  { length: (new Date(current).getUTCDay() + 6) % 7 },
                  (_, i) => (
                    <div key={i} />
                  ),
                )}
                {days.map(cell)}
              </div>
            </section>
            {payments}
          </div>
        )}
        {page === 3 && (
          <div className="columns">
            <div className="stack">
              {chart}
              <Graph
                title="Прогноз на 12 месяцев"
                values={series(true)}
                cur={cur}
              />
              <section>
                <h2>Самые дорогие за месяц</h2>
                {[...list]
                  .sort((a, b) => +b.monthly - +a.monthly)
                  .slice(0, 5)
                  .map((s) => (
                    <button
                      key={s.id}
                      className="payment"
                      onClick={() => open(s)}
                    >
                      <Logo name={s.name} />
                      <span className="grow">{s.name}</span>
                      {money(s.monthly)}
                    </button>
                  ))}
              </section>
            </div>
            <div className="stack">
              {cats}
              {calc}
            </div>
          </div>
        )}
        {page === 4 && <ImportPage {...{ data, run, reload, open }} />}
        {page === 5 && (
          <section className="stack narrow">
            <h2>{isDemo ? "Демо-аккаунт" : email}</h2>
            <label>
              Часовой пояс
              <select
                value={data.zone}
                onChange={(e) =>
                  run(async () => {
                    await api(
                      "zone?zone=" + encodeURIComponent(e.target.value),
                      {},
                    );
                    await reload();
                  })
                }
              >
                {Intl.supportedValuesOf("timeZone").map((z) => (
                  <option key={z}>{z}</option>
                ))}
              </select>
            </label>
            <label className="row">
              <input
                type="checkbox"
                checked={dark}
                onChange={() => theme(!dark)}
              />
              Тёмная тема
            </label>
            <button
              className="outline"
              onClick={() =>
                run(async () => {
                  await api("logout", {});
                  reset();
                })
              }
            >
              <LogOut />
              Выйти
            </button>
          </section>
        )}
        {page === 6 && (
          <section>
            {notifications.some((n) => !n.read) && (
              <button
                className="link"
                onClick={() =>
                  run(async () => {
                    await api("read", {});
                    await reload();
                  })
                }
              >
                Отметить все прочитанными
              </button>
            )}
            {notifications.map((n) => (
              <div className="payment" key={n.id}>
                {!n.read && <i className="dot" />}
                <span>
                  {n.message}
                  <small>{fmt(n.day)}</small>
                </span>
              </div>
            ))}
            {!notifications.length && <p>Новых уведомлений нет</p>}
          </section>
        )}
      </main>
      {draft && (
        <Drawer
          {...{ draft, run, data, reload, busy }}
          close={() => {
            open(undefined);
            err("");
          }}
        />
      )}
      {alert}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
