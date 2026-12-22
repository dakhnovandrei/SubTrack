import { useEffect, useState } from "react";
import { ChevronRight, X, Trash2, ExternalLink } from "lucide-react";
import {
  api,
  Logo,
  catalog,
  statuses,
  periods,
  cash,
  fmt,
  type Run,
  type Data,
  type Draft,
  type Sub,
} from "./common";
type Open = (x: Draft) => void;
type Props = { run: Run; data: Data; reload: () => Promise<void> };
function options(o: Record<string, string>) {
  return Object.entries(o).map(([v, t]) => (
    <option key={v} value={v}>
      {t}
    </option>
  ));
}
export function List({ subs, open }: { subs: Sub[]; open: Open }) {
  const [q, query] = useState(""),
    [tab, filter] = useState(""),
    [cat, category] = useState(""),
    [sort, order] = useState("date");
  const items = subs
    .filter(
      (s) =>
        (!tab || s.status === tab) &&
        (!cat || s.category === cat) &&
        s.name.toLowerCase().includes(q.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "date"
        ? (a.next || "z").localeCompare(b.next || "z")
        : sort === "price"
          ? a.currency.localeCompare(b.currency) || +b.amount - +a.amount
          : a.name.localeCompare(b.name),
    );
  return (
    <section>
      <div className="row tabs">
        {Object.entries({
          "": "Все",
          active: "Активные",
          trial: "Пробные",
          cancelled: "Отменённые",
        }).map(([k, v]) => (
          <button
            key={k}
            className={k === tab ? "active" : ""}
            onClick={() => filter(k)}
          >
            {v}
          </button>
        ))}
      </div>
      <div className="row filters">
        <input
          placeholder="Поиск по названию"
          onChange={(e) => query(e.target.value)}
        />
        <select onChange={(e) => category(e.target.value)}>
          <option value="">Все категории</option>
          {[...new Set(subs.map((s) => s.category))].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select onChange={(e) => order(e.target.value)}>
          {options({
            date: "По дате",
            name: "По названию",
            price: "Сначала дорогие",
          })}
        </select>
      </div>
      <div className="tableRow heading">
        <span>Сервис</span>
        <span>Категория</span>
        <span>Стоимость</span>
        <span>Период</span>
        <span>Списание</span>
        <span>Статус</span>
      </div>
      {items.map((s) => (
        <button className="tableRow" key={s.id} onClick={() => open(s)}>
          <span className="row">
            <Logo name={s.icon || s.name} />
            <b>{s.name}</b>
          </span>
          <span>{s.category}</span>
          <b>{cash(s.amount, s.currency)}</b>
          <span>
            {s.period === "custom" ? s.days + " дн." : periods[s.period]}
          </span>
          <span>{s.next ? fmt(s.next) : "—"}</span>
          <span className={s.status === "trial" ? "warn" : ""}>
            {statuses[s.status]}
          </span>
          <ChevronRight />
        </button>
      ))}
      {!items.length && <p>Подписок не найдено</p>}
    </section>
  );
}
export function Drawer({
  draft,
  run,
  data,
  reload,
  close,
  busy,
}: Props & { draft: Draft; close: () => void; busy: boolean }) {
  const [f, set] = useState({
    name: "",
    category: "Другое",
    currency: "RUB",
    period: "month",
    amount: "",
    status: "active",
    days: 30,
    start: data.today,
    due: data.today,
    trial: null,
    reminders: [3, 1],
    url: "",
    notes: "",
    ...draft,
  });
  const [step, next] = useState(!f.name),
    [confirm, ask] = useState("");
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  const field = (k: keyof Sub) => ({
    value: String(f[k] ?? ""),
    onChange: (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) => set({ ...f, [k]: e.target.value }),
  });
  const history = data.transactions.filter(
    (t) =>
      t.name.toLowerCase() === draft.name?.toLowerCase() &&
      t.currency === draft.currency,
  );
  function submit(action = "save") {
    run(async () => {
      const path = "subscriptions" + (f.id ? "/" + f.id : "");
      if (action === "delete") await api(path, {}, "DELETE");
      else
        await api(
          path,
          action === "cancel"
            ? { ...draft, status: "cancelled" }
            : { ...f, trial: f.trial || null },
          f.id ? "PUT" : "POST",
        );
      await reload();
      close();
    });
  }
  return (
    <div
      className="shade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="drawer" role="dialog" aria-modal="true">
        <div className="between">
          <h2>{f.id ? "Подписка" : "Добавить подписку"}</h2>
          <button aria-label="Закрыть" onClick={close}>
            <X />
          </button>
        </div>
        {step ? (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                next(false);
              }}
            >
              <input
                placeholder="Название сервиса"
                required
                {...field("name")}
              />
              {f.name && <button className="primary">Продолжить</button>}
            </form>
            {Object.keys(catalog)
              .filter((n) => n.toLowerCase().includes(f.name.toLowerCase()))
              .map((n) => (
                <button
                  className="payment"
                  key={n}
                  onClick={() => {
                    set({ ...f, name: n, category: catalog[n], icon: n });
                    next(false);
                  }}
                >
                  <Logo name={n} />
                  {n}
                  <ChevronRight className="ml-auto" />
                </button>
              ))}
          </>
        ) : (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <div className="row">
                <Logo name={f.icon || f.name} />
                <input aria-label="Сервис" required {...field("name")} />
              </div>
              <label>
                Статус<select {...field("status")}>{options(statuses)}</select>
              </label>
              <div className="row">
                <label className="grow">
                  {f.status === "trial"
                    ? "Цена после пробного периода"
                    : "Стоимость"}
                  <input
                    type="number"
                    step=".01"
                    min=".01"
                    required
                    {...field("amount")}
                  />
                </label>
                <label>
                  Валюта
                  <select {...field("currency")}>
                    {["RUB", "USD", "EUR"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                Периодичность
                <select {...field("period")}>{options(periods)}</select>
              </label>
              {f.period === "custom" && (
                <label>
                  Интервал в днях
                  <input type="number" required min={1} {...field("days")} />
                </label>
              )}
              {f.status === "trial" && (
                <label>
                  Конец пробного периода
                  <input
                    type="date"
                    required
                    value={f.trial || ""}
                    onChange={(e) =>
                      set({ ...f, trial: e.target.value, due: e.target.value })
                    }
                  />
                </label>
              )}
              <label>
                Дата списания
                <input required type="date" {...field("due")} />
                {draft.next && draft.next !== draft.due && (
                  <small>Следующее списание {fmt(draft.next)}</small>
                )}
              </label>
              <div>
                Напомнить
                <div className="row tabs">
                  {[7, 3, 1, 0].map((n) => (
                    <button
                      type="button"
                      className={f.reminders.includes(n) ? "active" : "outline"}
                      key={n}
                      onClick={() =>
                        set({
                          ...f,
                          reminders: f.reminders.includes(n)
                            ? f.reminders.filter((x) => x !== n)
                            : [...f.reminders, n],
                        })
                      }
                    >
                      {n ? "За " + n + " дн." : "В день"}
                    </button>
                  ))}
                </div>
              </div>
              <details open={!!f.id}>
                <summary>Параметры подписки</summary>
                <label>
                  Категория
                  <input {...field("category")} required />
                </label>
                <label>
                  Дата начала
                  <input type="date" required {...field("start")} />
                </label>
                <label>
                  Значок
                  <select {...field("icon")}>
                    <option value="">По названию</option>
                    {Object.keys(catalog).map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Ссылка на управление
                  <input type="url" {...field("url")} />
                </label>
                <label>
                  Заметки
                  <textarea {...field("notes")} />
                </label>
              </details>
              <button disabled={busy} className="primary">
                {f.id ? "Сохранить" : "Добавить"}
              </button>
            </form>
            {draft.url && (
              <a href={draft.url} target="_blank" rel="noreferrer">
                Управлять на сайте <ExternalLink size={16} />
              </a>
            )}
            {f.id && (
              <>
                <h2>История платежей</h2>
                {history.map((t, i) => (
                  <p key={i} className="between">
                    {fmt(t.day, { dateStyle: "medium" })}
                    <b>{cash(t.amount, t.currency)}</b>
                  </p>
                ))}
                {!history.length && <p>Нет операций с таким названием</p>}
                {confirm ? (
                  <div className="stack">
                    <p>
                      {confirm === "delete"
                        ? "Удалить запись без возможности восстановления?"
                        : "Исключить из прогноза? Отмените подписку отдельно на сайте сервиса."}
                    </p>
                    <button className="primary" onClick={() => submit(confirm)}>
                      Подтвердить
                    </button>
                    <button onClick={() => ask("")}>Назад</button>
                  </div>
                ) : (
                  <div className="between">
                    {draft.status !== "cancelled" && (
                      <button className="outline" onClick={() => ask("cancel")}>
                        Отметить отменённой
                      </button>
                    )}
                    <button
                      aria-label="Удалить"
                      className="red"
                      onClick={() => ask("delete")}
                    >
                      <Trash2 />
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
export function ImportPage({
  data,
  run,
  reload,
  open,
}: Props & { open: Open }) {
  const [csv, raw] = useState(""),
    [preview, show] = useState<{
      head: string[];
      rows: string[][];
      count: number;
    }>(),
    [mapping, map] = useState([0, 1, 2, 3, 4]),
    [text, write] = useState(""),
    [message, say] = useState(""),
    [ids, select] = useState<number[]>([]);
  return (
    <div className="stack">
      <section className="stack">
        <h2>Банковская выписка</h2>
        <p>
          Только списания без платёжных реквизитов · CSV до 2 МБ ·{" "}
          <a href="/example.csv" download>
            Скачать пример
          </a>
        </p>
        <input
          type="file"
          accept=".csv"
          onChange={(e) => {
            const file = e.target.files?.[0];
            show(undefined);
            say("");
            if (file)
              run(async () => {
                if (
                  file.size > 2000000 ||
                  !file.name.toLowerCase().endsWith(".csv")
                )
                  throw Error("Выберите CSV до 2 МБ");
                const csv = await file.text();
                raw(csv);
                const result = await api("preview", { csv, mapping });
                show(result);
                map(
                  [
                    /дата|date/i,
                    /получатель|merchant|название/i,
                    /сумма|amount/i,
                    /валюта|currency/i,
                    /описание|description/i,
                  ].map((re) =>
                    result.head.findIndex((s: string) => re.test(s)),
                  ),
                );
              });
          }}
        />
        {preview && (
          <>
            <h2>Предпросмотр · {preview.count} операций</h2>
            <div className="overflow-auto">
              <table>
                <tbody>
                  {[preview.head, ...preview.rows].map((row, i) => (
                    <tr key={i}>
                      {row.map((v, j) => (
                        <td key={j}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="row flex-wrap">
              {["Дата", "Получатель", "Сумма", "Валюта", "Описание"].map(
                (l, i) => (
                  <label key={l}>
                    {l}
                    <select
                      value={mapping[i]}
                      onChange={(e) =>
                        map(
                          mapping.map((v, j) =>
                            j === i ? +e.target.value : v,
                          ),
                        )
                      }
                    >
                      <option value={-1}>
                        {i === 3 ? "RUB" : i === 4 ? "Пропустить" : "Выберите"}
                      </option>
                      {preview.head.map((s, j) => (
                        <option key={j} value={j}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>
                ),
              )}
            </div>
            <button
              className="primary"
              onClick={() =>
                run(async () => {
                  const count = await api("import", { csv, mapping });
                  say("Добавлено операций: " + count);
                  show(undefined);
                  await reload();
                })
              }
            >
              Найти регулярные платежи
            </button>
          </>
        )}
        {message}
      </section>
      <section>
        <h2>Возможные подписки</h2>
        {data.suggestions.map((s) => (
          <div key={s.id} className="candidate">
            <label className="row">
              <input
                type="checkbox"
                checked={ids.includes(s.id)}
                onChange={() =>
                  select(
                    ids.includes(s.id)
                      ? ids.filter((i) => i !== s.id)
                      : [...ids, s.id],
                  )
                }
              />
              <b>{s.name}</b>
              {cash(s.amount, s.currency)} · {periods[s.period]} ·{" "}
              {s.confidence}%
            </label>
            <details>
              <summary>Совпадения</summary>
              {s.history.map((x, i) => (
                <p key={i}>
                  {x.day} · {cash(x.amount, s.currency)}
                </p>
              ))}
            </details>
          </div>
        ))}
        {!data.suggestions.length ? (
          <p>Нет предложений</p>
        ) : (
          <div className="row">
            {[true, false].map((flag) => (
              <button
                key={String(flag)}
                disabled={!ids.length}
                className={flag ? "primary" : "outline"}
                onClick={() =>
                  run(async () => {
                    await api(
                      "decision",
                      Object.fromEntries(ids.map((i) => [i, flag])),
                    );
                    select([]);
                    await reload();
                  })
                }
              >
                {flag ? "Добавить выбранные" : "Отклонить"}
              </button>
            ))}
          </div>
        )}
      </section>
      <section className="stack">
        <h2>Электронный чек</h2>
        <textarea
          rows={4}
          placeholder="Вставьте текст без реквизитов карты"
          value={text}
          onChange={(e) => write(e.target.value)}
        />
        <button
          className="outline"
          disabled={!text}
          onClick={() => run(async () => open(await api("receipt", { text })))}
        >
          Распознать чек
        </button>
      </section>
    </div>
  );
}
