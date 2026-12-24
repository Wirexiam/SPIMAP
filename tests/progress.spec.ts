import { test, expect, type Page } from "@playwright/test";

async function setup(page: Page) {
  const points = [
    {
      id: "quest-a",
      title: "Путешествие",
      kind: "quest",
      related: ["floor-a"],
      spots: [
        { x: 100, y: 120, step: 1, label: "Дом" },
        { x: 120, y: 130, step: 1, label: "Двор" },
        { x: 140, y: 150, step: 3, label: "Окно" },
      ],
    },
    {
      id: "floor-a",
      map: "upper",
      title: "Путешествие",
      kind: "quest",
      related: ["quest-a"],
      spots: [{ x: 200, y: 200, step: 3, label: "Окно" }],
    },
    {
      id: "building",
      title: "Дом",
      kind: "building",
      spots: [{ x: 100, y: 120 }],
    },
    {
      id: "chest-a",
      title: "Ларец",
      kind: "chest",
      spots: [{ x: 500, y: 500 }],
    },
    {
      id: "herb-a",
      title: "Трава",
      kind: "resource",
      spots: [{ x: 260, y: 310 }],
    },
    {
      id: "herb-b",
      title: "Трава",
      kind: "resource",
      spots: [{ x: 850, y: 770 }],
    },
    {
      id: "herb-c",
      title: "Ягоды",
      kind: "resource",
      spots: [{ x: 650, y: 440 }],
    },
  ];
  const plans = [
    {
      id: "upper",
      parent: "building",
      title: "Дом",
      level: "Этаж 1",
      width: 1024,
      height: 1024,
      size: 1024,
      bounds: [0, 0, 1024, 1024],
    },
  ];
  const tiles = [
    { file: "tile-1.png", x: 0, y: 0 },
    { file: "tile-2.png", x: 0, y: 0, map: "upper" },
  ];
  await page.route("**/atlas/**", (route) => {
    const url = route.request().url();
    if (url.endsWith(".png"))
      return route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"/>',
      });
    return route.fulfill({
      json: url.endsWith("current.json")
        ? { schema: 1, version: "e".repeat(24) }
        : {
            schema: 1,
            cases: [
              {
                id: "case-a",
                title: "Красная дверь",
                english: "Red Door",
                aliases: ["secret passage"],
                summary: "Две двери",
                observed: true,
                actions: [
                  { label: "Войти", outcome: "Нашли ключ" },
                  { label: "Остаться", outcome: "Начался дождь" },
                ],
                reward: "Приз",
              },
              {
                id: "case-b",
                title: "Синий зал",
                english: "Blue Hall",
                aliases: [],
                summary: "Окно",
                observed: false,
                actions: [{ label: "Открыть" }, { label: "Закрыть" }],
                shared: "Два исхода",
              },
            ],
            plans,
            points,
            tiles,
            width: 1024,
            height: 1024,
            size: 1024,
          },
    });
  });
}
for (const width of [390, 1280]) {
  test(
    "Поэтапное прохождение, общий этаж и сбор на ширине " + width,
    async ({ page }) => {
      await setup(page);
      await page.setViewportSize({ width, height: 844 });
      const errors: string[] = [];
      page.on("pageerror", (err) => errors.push(err.message));
      const my = () =>
        page.getByRole("button", { name: "Мои", exact: true }).click();
      const back = () =>
        page.getByRole("button", { name: "Назад", exact: true }).click();
      const goal = page.locator(".mark-goal");
      await page.goto("/#quest-a~0");
      await goal.click();
      await expect(page.locator(".meter")).toContainText("1 из 3");
      await page.reload();
      await expect(goal).toHaveAttribute("aria-pressed", "true");
      await page.getByText("Весь этап 1").click();
      await expect(page.locator(".meter")).toContainText("2 из 3");
      await back();
      await my();
      await page.getByText("В процессе").click();
      await page.locator(".result").click();
      await expect(page).toHaveURL(/#quest-a~2$/);
      await goal.click();
      await expect(page.locator(".meter")).toContainText("3 из 3");
      await page.locator(".card .result").click();
      await expect(goal).toHaveAttribute("aria-pressed", "true");
      await goal.click();
      await page.locator(".card .result").click();
      await expect(page.locator(".meter")).toContainText("2 из 3");
      await back();
      await page.getByRole("button", { name: "Слои", exact: true }).click();
      await page.getByLabel("Открыть список: Ресурсы").click();
      await page.getByLabel("Вид находки").selectOption("Трава");
      await expect(page.locator(".result")).toHaveCount(2);
      await page.locator(".result").first().click();
      await goal.click();
      await expect(goal).toHaveText("Собрано");
      await back();
      await expect(
        page.locator(".result").filter({ hasText: "✓" }),
      ).toHaveCount(1);
      await page.getByRole("button", { name: "Слои", exact: true }).click();
      await page.getByText("Скрыть отмеченные").click();
      await page.getByLabel("Открыть список: Ресурсы").click();
      await expect(page.locator(".result")).toHaveCount(2);
      await my();
      await page.getByRole("button", { name: /^Готово/ }).click();
      await page.locator(".result").click();
      await expect(goal).toHaveText("Собрано");
      await goal.click();
      await expect(goal).toHaveAttribute("aria-pressed", "false");
      expect(errors).toEqual([]);
    },
  );
}
test("Старые отметки, вкладки и перенос с объединением", async ({
  page,
  context,
}) => {
  await setup(page);
  await page.goto("/#quest-a~1");
  await page.evaluate(() => localStorage.setItem("atlas.done", '["quest-a"]'));
  await page.reload();
  await expect(page.locator(".meter")).toContainText("3 из 3");
  const other = await context.newPage();
  await setup(other);
  await other.goto("/#quest-a~1");
  await other.locator(".mark-goal").click();
  await expect(page.locator(".meter")).toContainText("2 из 3");
  await page.getByLabel("В закладки").click();
  await page.getByText("Назад", { exact: true }).click();
  await page.getByRole("button", { name: "Мои", exact: true }).click();
  const event = page.waitForEvent("download");
  await page.getByLabel("Скачать прогресс и закладки").click();
  const stream = await (await event).createReadStream();
  const parts: Buffer[] = [];
  for await (const part of stream) parts.push(part);
  const buffer = Buffer.concat(parts);
  expect(JSON.parse(buffer.toString()).marks).toEqual([
    "quest-a~0",
    "quest-a~2",
  ]);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("atlas.done", '["chest-a"]');
  });
  await page.reload();
  await page.getByRole("button", { name: "Мои", exact: true }).click();
  const input = page.locator('input[type="file"]');
  await input.setInputFiles({
    name: "file.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.getByRole("status")).toContainText("Не удалось");
  page.once("dialog", (d) => d.accept());
  await input.setInputFiles({
    name: "file.json",
    mimeType: "application/json",
    buffer,
  });
  await expect(page.getByRole("status")).toContainText("объединены");
  await page.reload();
  await page.getByRole("button", { name: "Мои", exact: true }).click();
  await expect(page.locator(".result")).toContainText("Путешествие");
  await page.getByRole("button", { name: /^Готово/ }).click();
  await expect(page.locator(".result")).toHaveCount(2);
  await page.locator(".result").filter({ hasText: "Ларец" }).click();
  await expect(page.locator(".mark-goal")).toHaveText("Открыто");
});
for (const width of [360, 1280]) {
  test(
    "События, карточка игрока и ссылка на этаж " + width,
    async ({ page, context }) => {
      await setup(page);
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.setViewportSize({ width, height: 760 });
      await page.goto("/");
      const desk = page.locator("dialog.desk");
      await page.getByRole("button", { name: "Симуляция дел" }).click();
      await expect(desk.getByText("Синий зал")).toBeHidden();
      await desk.getByText("По текстам клиента", { exact: false }).click();
      await desk.getByText("Синий зал").click();
      await expect(desk.locator("details")).toHaveCount(1);
      await expect(desk.getByText("Два исхода")).toBeHidden();
      await desk.getByText("Все события").click();
      await desk.getByText("Красная дверь").click();
      await expect(page).toHaveURL(/#case-a$/);
      await expect(desk.getByText("Нашли ключ")).toBeHidden();
      await desk.getByText("Последствия").first().click();
      await expect(desk.getByText("Нашли ключ")).toBeVisible();
      await expect(desk.getByText("Приз")).toBeVisible();
      await desk.getByText("Отметить как встреченное").click();
      await page.reload();
      await expect(desk.getByText("Нашли ключ")).toBeHidden();
      await expect(desk.getByText("Отмечено как встреченное")).toBeVisible();
      await page.keyboard.press("Escape");
      await page.getByLabel("Поиск по карте").fill("secret passage");
      await page.locator(".case-hit").click();
      await expect(desk.locator("h2")).toHaveText("Красная дверь");
      await desk.getByLabel("Закрыть окно").click();
      await page.getByRole("button", { name: "Моя карточка" }).click();
      await expect(desk.locator(".player-events b")).toHaveText("1 / 2");
      await desk.getByLabel("Никнейм").fill("Лиса");
      await expect(desk.getByText("Сохранить на устройстве")).toBeDisabled();
      await expect(desk.getByLabel("Сервер").locator("option")).toHaveText([
        "Не выбран",
        "Европа",
        "Америка",
        "Азия",
        "HK, MO, TW",
      ]);
      await desk.getByLabel("Сервер").selectOption("Азия");
      await desk.getByLabel("UID").fill("09712345");
      await desk.getByText("Сохранить на устройстве").click();
      await page.reload();
      await expect(desk.locator("h2")).toHaveText("Лиса");
      await expect(desk.getByLabel("Сервер")).toHaveValue("Азия");
      await expect(desk.getByLabel("UID")).toHaveValue("09712345");
      await page.goto("/#floor-a~0");
      await page.getByLabel("Поделиться точкой").click();
      await expect(desk.locator(".point-view img")).toHaveAttribute(
        "src",
        /tile-2.png$/,
      );
      await desk.getByText("Скопировать ссылку").click();
      const url = await page.evaluate(() => navigator.clipboard.readText());
      expect(url).toBe("http://127.0.0.1:4189/#point~floor-a~0");
      await page.reload();
      await desk.getByText("Открыть на карте").click();
      await expect(page).toHaveURL(/#floor-a~0$/);
      await expect(page.locator(".card h2")).toHaveText("Путешествие");
    },
  );
}
test("Гостевые отметки, два профиля, конфликт и выход", async ({ page }) => {
  await setup(page);
  let revision = 0,
    conflict = false;
  let server = { marks: ["chest-a~0"], saved: [] as string[] };
  await page.route("**/api/account/**", (route) => {
    const req = route.request();
    if (req.method() === "GET")
      return route.fulfill({ json: { csrf: "test" } });
    expect(req.headers()["x-csrf-token"]).toBe("test");
    if (req.url().endsWith("/logout")) return route.fulfill({ json: {} });
    const body = req.postDataJSON();
    if (body.action === "list")
      return route.fulfill({
        json: {
          revision: 1 + revision,
          profiles: [
            { id: "a", nickname: "Север" },
            { id: "b", nickname: "Юг" },
          ],
        },
      });
    if (body.action === "create") {
      expect(body.profile.revision).toBe(3);
      expect(body.profile.uid).toBe("0007");
      expect(body.profile.region).toBe("Европа");
      return route.fulfill({
        json: {
          revision: 4,
          profiles: [
            { id: "a", nickname: "Север" },
            { id: "b", nickname: "Юг" },
            { id: "c", nickname: body.profile.nickname },
          ],
        },
      });
    }
    if (body.card === "b" || body.card === "c")
      return route.fulfill({
        json: { revision: 0, data: { marks: [], saved: [] } },
      });
    if (body.action === "write") {
      if (!conflict) {
        revision++;
        conflict = true;
        server = { marks: ["herb-a~0"], saved: ["building"] };
        return route.fulfill({ status: 409, json: {} });
      }
      expect(body.revision).toBe(revision);
      revision++;
      server = body.data;
    }
    return route.fulfill({ json: { revision, data: server } });
  });
  await page.addInitScript(() => {
    if (!localStorage.getItem("atlas.done")) {
      localStorage.setItem("atlas.done", JSON.stringify(["case-a"]));
      localStorage.setItem("atlas.saved", JSON.stringify(["herb-c"]));
    }
  });
  await page.goto("/#player");
  const desk = page.locator("dialog.desk");
  await desk.getByText("Войти через VelnID").click();
  const select = desk.getByLabel("Игровой профиль");
  await select.selectOption("a");
  await expect(
    desk
      .locator(".desk-stat")
      .filter({ hasText: "Сундуки и сейфы" })
      .locator("b"),
  ).toHaveText("1 / 1");
  await expect(desk.locator(".player-events b")).toHaveText("0 / 2");
  page.once("dialog", (d) => d.accept());
  await desk.getByText("Перенести гостевой прогресс").click();
  await expect.poll(() => revision).toBe(2);
  expect(server).toEqual({
    marks: ["case-a~0", "herb-a~0"],
    saved: ["building", "herb-c"],
  });
  await select.selectOption("");
  await desk.getByLabel("Никнейм").fill("Восток");
  await expect(
    desk.getByText("Создать закрытый профиль VelnID"),
  ).toBeDisabled();
  await desk.getByLabel("Сервер").selectOption("Европа");
  await desk.getByLabel("UID").fill("0007");
  await desk.getByText("Создать закрытый профиль VelnID").click();
  await expect(desk.locator("h2")).toHaveText("Восток");
  await select.selectOption("b");
  await expect(desk.locator("h2")).toHaveText("Юг");
  await expect(desk.locator(".player-events b")).toHaveText("0 / 2");
  await select.selectOption("a");
  await expect(desk.locator(".player-events b")).toHaveText("1 / 2");
  await page.reload();
  await expect(desk.locator("h2")).toHaveText("Север");
  await desk.getByText("Выйти из VelnID").click();
  await expect(desk.getByText("Войти через VelnID")).toBeVisible();
  expect(
    await page.evaluate(() => [
      localStorage.getItem("atlas.done"),
      localStorage.getItem("atlas.saved"),
    ]),
  ).toEqual(['["case-a"]', '["herb-c"]']);
});
