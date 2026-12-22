import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { api, Brand, type Run } from "./common";

const titles = {
  login: "Вход",
  register: "Регистрация",
  forgot: "Восстановление пароля",
  verify: "Задайте пароль",
  reset: "Новый пароль",
};
type Mode = keyof typeof titles;
export function Auth({
  link,
  run,
  busy,
  demo,
  localMail,
  reload,
  clear,
}: {
  link: RegExpMatchArray | null;
  run: Run;
  busy: boolean;
  demo: boolean;
  localMail: boolean;
  reload: () => Promise<void>;
  clear: () => void;
}) {
  const [mode, setMode] = useState<Mode>((link?.[1] as Mode) || "login");
  const [notice, setNotice] = useState("");
  const [address, setAddress] = useState("");
  const [sent, setSent] = useState(false);
  const finish = mode === "verify" || mode === "reset";
  const request = mode === "register" || mode === "forgot";
  function change(next: Mode, message = "") {
    clear();
    setMode(next);
    setNotice(message);
    setSent(false);
  }
  async function submit(form: FormData) {
    const body = Object.fromEntries(form);
    if (finish) {
      if (body.password !== body.repeat) throw Error("Пароли не совпадают");
      await api("finish", {
        action: mode,
        token: link?.[2],
        password: body.password,
      });
      change(
        "login",
        mode === "verify"
          ? "Почта подтверждена. Теперь можно войти."
          : "Пароль изменён. Войдите с новым паролем.",
      );
    } else if (request) {
      await api(mode, body);
      setSent(true);
      setNotice(
        mode === "register"
          ? "Если адрес свободен, на него придёт ссылка для подтверждения. Она действует 1 час."
          : "Если аккаунт существует, письмо со ссылкой придёт на указанный адрес. Ссылка действует 15 минут.",
      );
    } else {
      await api("login", body);
      await reload();
    }
  }
  return (
    <section>
      <Brand />
      <h1>{titles[mode]}</h1>
      {notice && <p role="status">{notice}</p>}
      {sent && localMail && (
        <a href="http://127.0.0.1:8025" target="_blank" rel="noreferrer">
          Открыть локальную почту Mailpit
        </a>
      )}
      {request && !sent && (
        <p>
          {localMail
            ? "В локальном режиме письма доступны только в Mailpit."
            : mode === "register"
              ? "Отправим ссылку для подтверждения адреса."
              : "Отправим ссылку для смены пароля."}
        </p>
      )}
      {sent ? (
        <p>Повторный запрос доступен через минуту.</p>
      ) : (
        <form
          key={mode}
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            run(() => submit(form));
          }}
        >
          {!finish && (
            <label>
              Электронная почта
              <input
                type="email"
                name="email"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                autoComplete="email"
                required
              />
            </label>
          )}
          {!request && (
            <label>
              Пароль
              <input
                placeholder="От 8 символов"
                name="password"
                type="password"
                autoComplete={finish ? "new-password" : "current-password"}
                minLength={8}
                maxLength={128}
                required
              />
            </label>
          )}
          {finish && (
            <label>
              Повторите пароль
              <input
                name="repeat"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                required
              />
            </label>
          )}
          <button disabled={busy} className="primary">
            {finish
              ? "Сохранить пароль"
              : request
                ? "Отправить ссылку"
                : "Войти"}
          </button>
        </form>
      )}
      {sent && (
        <button disabled={busy} onClick={() => change(mode)}>
          Вернуться к вводу почты
        </button>
      )}
      {mode === "login" ? (
        <>
          <button onClick={() => change("forgot")}>Забыли пароль?</button>
          <button onClick={() => change("register")}>Создать аккаунт</button>
          {demo && (
            <button
              className="outline"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api("demo", {});
                  await reload();
                })
              }
            >
              Открыть демоверсию <ArrowRight />
            </button>
          )}
        </>
      ) : (
        <button onClick={() => change("login")}>Вернуться ко входу</button>
      )}
    </section>
  );
}
