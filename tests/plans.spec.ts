import { test, expect } from "@playwright/test";

for (const width of [390, 1280]) {
  test(
    "Планы, старые адреса и закладки на ширине " + width,
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.setViewportSize({ width, height: 844 });
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const plans = ["first", "second"].map((id, i) => ({
        id,
        parent: "hall",
        level: "Этаж " + (i + 1),
        title: "Зал",
        width: 512,
        height: 512,
        size: 512,
        bounds: [10, 10, 502, 502],
      }));
      const points = [
        {
          id: "hall",
          kind: "building",
          title: "Зал",
          area: "Центр",
          spots: [{ x: 380, y: 400 }],
        },
        {
          id: "letter",
          kind: "quest",
          title: "Письмо",
          category: "Расследования",
          area: "Центр",
          spots: [
            { x: 120, y: 410 },
            { x: 440, y: 460, step: 4, label: "Окно" },
          ],
          related: ["window"],
        },
        {
          id: "window",
          kind: "quest",
          title: "Письмо",
          map: "second",
          spots: [{ x: 60, y: 300, step: 4, label: "Окно" }],
          related: ["letter"],
        },
        {
          id: "old",
          kind: "quest",
          title: "Скрытая запись",
          legacy: true,
          spots: [{ x: 120, y: 300 }],
        },
      ];
      const tiles = [
        { file: "tile-1.png", x: 0, y: 0 },
        ...plans.map((p, i) => ({
          map: p.id,
          file: "tile-" + (i + 2) + ".png",
          x: 0,
          y: 0,
        })),
      ];
      await page.route("**/atlas/**", (route) => {
        const url = route.request().url();
        if (url.endsWith(".png"))
          return route.fulfill({
            contentType: "image/svg+xml",
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"/>',
          });
        return route.fulfill({
          json: url.endsWith("current.json")
            ? { schema: 1, version: "a".repeat(24) }
            : {
                schema: 1,
                plans,
                points,
                tiles,
                width: 1024,
                height: 1024,
                size: 1024,
              },
        });
      });
      await page.addInitScript(() =>
        localStorage.setItem("atlas.saved", JSON.stringify(["letter", "old"])),
      );
      await page.goto("/#letter~1");
      await expect(page.getByLabel("В закладки")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(page.locator(".step")).toContainText("Окно");
      await page.getByLabel("Отметить как пройденное").click();
      await page.reload();
      await expect(page.getByLabel("Отметить как пройденное")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await page.locator(".card .result").click();
      await expect(page.locator(".artwork")).toHaveCount(1);
      await expect(page.locator(".artwork")).toHaveAttribute(
        "src",
        /tile-3.png$/,
      );
      await page.locator(".card .result").click();
      await expect(page).toHaveURL(/#letter~1$/);
      await page.goBack();
      await expect(page.locator(".choose-map")).toContainText("Зал");
      await page.getByRole("button", { name: "Этаж 1", exact: true }).click();
      await expect(page).toHaveURL(/#map~first$/);
      await expect(page.locator(".leaflet-marker-icon")).toHaveCount(0);
      await page.reload();
      await expect(page.locator(".artwork")).toHaveAttribute(
        "src",
        /tile-2.png$/,
      );
      await page.getByLabel("Выбрать карту").click();
      await page.getByLabel("Найти план").fill("центр");
      await page.getByLabel("Зал · Этаж 2").click();
      await expect(page.locator(".poi-icon")).toHaveCount(1);
      await page.getByLabel("Показать на поверхности").click();
      await expect(page).toHaveURL(/#hall~0$/);
      await page.locator(".search input").first().fill("скрытая запись");
      await expect(page.locator(".empty")).toBeVisible();
      await page.getByRole("button", { name: "Мои", exact: true }).click();
      await page
        .locator(".result")
        .filter({ hasText: "Скрытая запись" })
        .click();
      await expect(page.locator(".warning")).toBeVisible();
      await expect(page.locator(".chosen")).toBeVisible();
      await page.evaluate(async () => {
        for (const hash of [
          "letter~1",
          "window~0",
          "map~first",
          "letter~1",
          "window~0",
          "map~second",
        ]) {
          location.hash = hash;
          await new Promise((resolve) => setTimeout(resolve, 65));
        }
      });
      await expect(page.locator(".artwork")).toHaveAttribute(
        "src",
        /tile-3.png$/,
      );
      await page.waitForTimeout(300);
      expect(errors).toEqual([]);
    },
  );
}
