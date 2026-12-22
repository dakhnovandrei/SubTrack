import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:8000";
const inbox = "http://127.0.0.1:8025/api/v1";
const address = "check-" + randomUUID() + "@example.org";
const password = randomUUID();
const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(5000);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const health = await (await page.request.get(base + "/api/health")).json();
  assert(health.local_mail, "Mailpit required");
  async function request(mode) {
    await page.goto(base);
    if (mode === "reset") await click("Войти");
    await click(mode === "verify" ? "Создать аккаунт" : "Забыли пароль?");
    await page.locator("[name=email]").fill(address);
    await click("Отправить ссылку");
    await page.getByRole("status").waitFor();
    for (let i = 0; i < 20; i++) {
      const { messages } = await (
        await page.request.get(inbox + "/messages")
      ).json();
      const msg = messages.find(
        (x) =>
          x.To.some((t) => t.Address === address) &&
          x.Subject.includes(
            mode === "verify" ? "Подтверждение" : "Восстановление",
          ),
      );
      if (msg) {
        const { Text } = await (
          await page.request.get(inbox + "/message/" + msg.ID)
        ).json();
        const url = Text.split(/\s+/).find((s) =>
          s.startsWith(base + "/#" + mode + "="),
        );
        assert(url);
        await page.goto("about:blank");
        await page.goto(url);
        return;
      }
      await page.waitForTimeout(300);
    }
    throw Error("Email not received");
  }
  for (const mode of ["verify", "reset"]) {
    const value = password + mode;
    await request(mode);
    await page.locator("[name=password]").fill(value);
    await page.locator("[name=repeat]").fill(value);
    await click("Сохранить пароль");
    await page.locator("[name=email]").fill(address);
    await page.locator("[name=password]").fill(value);
    await click("Войти");
    await page.waitForSelector(".summary");
    await click("Настройки");
    await click("Выйти");
    await page
      .getByRole("button", { name: "Создать аккаунт", exact: true })
      .waitFor();
    console.log(mode, "ok");
  }
} finally {
  await browser.close();
}
