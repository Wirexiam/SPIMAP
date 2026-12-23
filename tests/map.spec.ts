import { test, expect } from "@playwright/test";

for (const width of [1440, 390]) {
  test(
    "Поиск, слои, закладки и обновление данных на ширине " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      let revision = "a".repeat(24);
      const points = [
        {
          id: "test-1",
          kind: "quest",
          title: "Синий фонарь",
          spots: [
            { x: 300, y: 400, label: "Начало", step: 1 },
            { x: 350, y: 390, label: "Финиш", step: 3 },
          ],
        },
        {
          id: "test-2",
          kind: "save",
          title: "Тихий угол",
          spots: [{ x: 420, y: 510 }],
        },
        {
          id: "test-3",
          kind: "npc",
          title: "Лётчик",
          spots: [{ x: 500, y: 510 }],
        },
      ];
      await page.route("**/atlas/**", async (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path === "/atlas/current.json")
          return route.fulfill({ json: { schema: 1, version: revision } });
        if (path.endsWith(".png"))
          return route.fulfill({
            contentType: "image/svg+xml",
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"/>',
          });
        if (path !== "/atlas/" + revision + "/atlas.json") return route.abort();
        return route.fulfill({
          json: {
            schema: 1,
            width: 1024,
            height: 1024,
            size: 1024,
            tiles: [{ x: 0, y: 0, file: "tile-1.png" }],
            points,
          },
        });
      });
      await page.goto("/");
      await expect(page.locator(".artwork")).toHaveCount(1);
      if (width < 760) await page.locator(".handle").click();
      await page.getByLabel("Открыть список: Точки сохранения").click();
      await expect(page.locator(".result")).toHaveCount(1);
      await page.getByRole("textbox").fill("летчик");
      await expect(page.locator(".result")).toHaveText(/Лётчик/);
      await page.getByText("Поиск по всем слоям").click();
      await expect(page.locator(".result")).toHaveCount(0);
      await page.getByText("Только выбранные слои").click();
      await page.getByRole("textbox").fill("фонарь");
      await page.locator(".result").click();
      await page.getByLabel("Следующая точка").click();
      await expect(page).toHaveURL(/#test-1~1$/);
      await expect(page.locator(".step")).toContainText("Финиш");
      await page.getByLabel("В закладки").click();
      revision = "b".repeat(24);
      points[0].title = "Красный фонарь";
      await page.reload();
      await expect(page.locator("h2")).toHaveText("Красный фонарь");
      await expect(page.locator(".step")).toContainText("Этап 3");
      await expect(page.getByLabel("В закладки")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(page.locator(".chosen")).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      expect(errors).toEqual([]);
    },
  );
}
test("Неверная версия не меняет путь загрузки", async ({ page }) => {
  await page.route("**/atlas/current.json", (route) =>
    route.fulfill({ json: { schema: 1, version: "../private" } }),
  );
  await page.goto("/");
  await expect(page.getByRole("alert")).toBeVisible();
});
