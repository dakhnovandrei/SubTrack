import { chromium } from "playwright";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => console.log(e.message));
  await p.goto(process.env.APP_URL || "http://127.0.0.1:8000");
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  for (const [width, height] of [
    [1440, 900],
    [1280, 800],
    [768, 1024],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForSelector(".hero");
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({
      path: "screens/" + width + "-welcome.png",
      fullPage: true,
    });
    if (
      await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    )
      throw Error("Landing overflow at " + width);
    await click("Создать аккаунт");
    await p.locator("input[type=email]").waitFor();
    await p.screenshot({ path: "screens/" + width + "-register.png" });
    await click("На главную");
  }
  await p.locator("#unused").fill("2000");
  await p.getByText("24 000 ₽ за год").waitFor();
  await click("Открыть демоверсию");
  await p.waitForSelector(".summary");
  for (const [width, height] of [
    [1440, 900],
    [1280, 800],
    [768, 1024],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    for (const [i, name] of [
      "Обзор",
      "Подписки",
      "Календарь",
      "Расходы",
      "Импорт",
      "Настройки",
      "Уведомления",
      "Добавить подписку",
    ].entries()) {
      await click(name);
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(120);
      if (
        await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )
      )
        throw Error("Overflow at " + width + " on " + name);
      await p.screenshot({ path: "screens/" + width + "-" + i + ".png" });
      if (i === 7) await click("Закрыть");
    }
  }
  await click("Добавить подписку");
  await click("Spotify");
  await p.locator("input[type=number]").fill("123.45");
  await click("Добавить");
  await p.waitForSelector(".drawer", { state: "hidden" });
  await click("Подписки");
  await p.getByText("123,45 ₽").first().click();
  await click("Отметить отменённой");
  await click("Подтвердить");
  await click("Отменённые");
  await p.getByText("123,45 ₽").waitFor();
  await click("Импорт");
  await p.locator("input[type=file]").setInputFiles("public/example.csv");
  await click("Найти регулярные платежи");
  await p.locator(".candidate").getByText("Boosty", { exact: true }).waitFor();
  await p
    .locator(".candidate")
    .filter({ hasText: "Boosty" })
    .locator("input")
    .check();
  await click("Добавить выбранные");
  await click("Подписки");
  await p.getByText("Boosty", { exact: true }).waitFor();
  await click("Настройки");
  await p.getByLabel("Тёмная тема").check();
  await click("Обзор");
  await p.screenshot({ path: "screens/dark.png" });
  await click("Настройки");
  await p.getByLabel("Тёмная тема").uncheck();
  await click("Обзор");
  await p.screenshot({ path: "screens/light.png" });
  console.log("smoke ok");
} finally {
  await browser.close();
}
