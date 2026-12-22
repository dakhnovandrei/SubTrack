import {
  siSpotify,
  siTelegram,
  siVk,
  siNetflix,
  siIcloud,
  siGoogle,
  siNotion,
  siYoutube,
} from "simple-icons";
import { ShieldCheck, ChevronLeft, ChevronRight } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  Tooltip,
  CartesianGrid,
  YAxis,
} from "recharts";
export type Tx = {
  name: string;
  amount: string;
  currency: string;
  day: string;
};
export type Sub = {
  id: number;
  name: string;
  amount: string;
  currency: string;
  category: string;
  start: string;
  due: string;
  status: string;
  period: string;
  days: number;
  trial: string | null;
  reminders: number[];
  url: string;
  notes: string;
  icon: string;
  dates: string[];
  monthly: string;
  annual: string;
  next: string | null;
};
export type Data = {
  totals: Record<string, { month: string; year: string }>;
  email: string;
  today: string;
  zone: string;
  subs: Sub[];
  transactions: Tx[];
  notifications: { id: number; message: string; day: string; read: number }[];
  suggestions: (Sub & { confidence: number; history: Tx[] })[];
};
export type Draft = Partial<Sub>;
export type Run = (fn: () => Promise<void>) => void;
export const periods: Record<string, string> = {
  month: "Ежемесячно",
  week: "Еженедельно",
  quarter: "Ежеквартально",
  year: "Ежегодно",
  custom: "Свой интервал",
};
export const statuses: Record<string, string> = {
  active: "Активная",
  trial: "Пробный период",
  paused: "Приостановлена",
  cancelled: "Отменённая",
};
export const catalog: Record<string, string> = {
  "Яндекс Плюс": "Развлечения",
  "VK Музыка": "Музыка",
  Кинопоиск: "Развлечения",
  Иви: "Развлечения",
  Okko: "Развлечения",
  START: "Развлечения",
  Wink: "Развлечения",
  "Telegram Premium": "Связь",
  Spotify: "Музыка",
  ChatGPT: "Работа",
  iCloud: "Облако",
  "Google One": "Облако",
  Netflix: "Развлечения",
  Notion: "Работа",
  "YouTube Premium": "Развлечения",
};
const logos: Record<string, typeof siSpotify> = {
  Spotify: siSpotify,
  "Telegram Premium": siTelegram,
  "VK Музыка": siVk,
  iCloud: siIcloud,
  "Google One": siGoogle,
  Netflix: siNetflix,
  Notion: siNotion,
  "YouTube Premium": siYoutube,
};
const labels: Record<string, string[]> = {
  "Яндекс Плюс": ["Я", "#fc432b"],
  Кинопоиск: ["К", "#ff6700"],
  Иви: ["иви", "#e62364"],
  Okko: ["Okko", "#5526cb"],
  START: ["S", "#e1232e"],
  Wink: ["W", "#ff5900"],
  ChatGPT: ["GPT", "#152520"],
};
export function Logo({ name }: { name: string }) {
  const l = logos[name],
    [letters, bg] = labels[name] || [name[0]?.toUpperCase(), "#55766a"];
  return (
    <span
      className={"logo " + (l ? "official" : "")}
      style={{
        background: l ? (name === "Netflix" ? "#111" : "white") : bg,
        fontSize: letters?.length > 1 ? 12 : 23,
      }}
    >
      {l ? (
        <svg width="28" viewBox="0 0 24 24" fill={"#" + l.hex}>
          <path d={l.path} />
        </svg>
      ) : (
        letters
      )}
    </span>
  );
}
export function Brand() {
  return (
    <div className="brand">
      <ShieldCheck strokeWidth={2.5} />
      <span>
        Sub<em>Track</em>
      </span>
    </div>
  );
}
let renewing: Promise<Response> | undefined;
export async function api(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
  retry = true,
): Promise<any> {
  let res = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.status === 401 && retry && !["login", "register"].includes(path)) {
    renewing ??= fetch("/api/refresh", { method: "POST" }).finally(
      () => (renewing = undefined),
    );
    if ((await renewing).ok) return api(path, body, method, false);
    window.dispatchEvent(new Event("expired"));
  }
  let data = await res.json();
  if (!res.ok) throw Error(data.detail || "Не удалось выполнить запрос");
  return data;
}
export function date(s: string, days = 0, months = 0) {
  let d = new Date(s + "T12:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + months);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export const fmt = (
  s: string,
  opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" },
) => new Date(s).toLocaleDateString("ru", { ...opts, timeZone: "UTC" });
export const cash = (v: number | string, c = "RUB") =>
  Number(v).toLocaleString("ru", { maximumFractionDigits: 2 }) +
  " " +
  ({ RUB: "₽", EUR: "€", USD: "$" }[c] || c);
export const sum = (arr: (string | number)[]) =>
  arr.reduce<number>((a, v) => a + Math.round(Number(v) * 100), 0) / 100;
export function Arrows({
  move,
  index,
  max,
}: {
  index: number;
  max: number;
  move: (v: number) => void;
}) {
  return (
    <div className="row arrows">
      {[-1, 1].map((n) => (
        <button
          key={n}
          disabled={n === 1 ? index >= max : index <= 0}
          aria-label={n === 1 ? "Вперёд" : "Назад"}
          onClick={() => move(n)}
        >
          {n === 1 ? <ChevronRight /> : <ChevronLeft />}
        </button>
      ))}
    </div>
  );
}
export function Graph({
  values,
  cur,
  title,
}: {
  values: { label: string; value: number }[];
  cur: string;
  title: string;
}) {
  return (
    <section>
      <h2>{title}</h2>
      {values.some((x) => x.value) ? (
        <div style={{ height: 190 }}>
          <ResponsiveContainer>
            <BarChart
              data={values}
              margin={{ top: 16, right: 0, left: 0, bottom: 0 }}
            >
              <CartesianGrid
                vertical={false}
                stroke="var(--line)"
                strokeDasharray="3 3"
              />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tickMargin={10}
                tick={{ fill: "var(--muted)" }}
                fontSize={12}
              />
              <YAxis
                width={47}
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted)" }}
                fontSize={11}
                tickFormatter={(v) =>
                  Number(v).toLocaleString("ru", { notation: "compact" })
                }
              />
              <Tooltip
                cursor={{ fill: "var(--soft)" }}
                formatter={(v) => [cash(Number(v), cur), "Сумма"]}
                contentStyle={{
                  background: "var(--paper)",
                  border: "1px solid var(--line)",
                  borderRadius: 8,
                }}
              />
              <Bar
                dataKey="value"
                fill="var(--bar)"
                radius={[4, 4, 0, 0]}
                maxBarSize={40}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p>Пока нет данных за этот период</p>
      )}
    </section>
  );
}
