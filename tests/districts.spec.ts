import { test, expect } from "@playwright/test";

for (const width of [390, 1280]) {
  test(
    "Перелёт к району без зависимости от слоя и категории · " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      const districts = {
        Парк: [
          [120, 80],
          [440, 80],
          [440, 420],
          [120, 420],
        ],
        Сад: [
          [580, 510],
          [970, 510],
          [920, 900],
          [580, 900],
        ],
      };
      const points = Object.keys(districts).map((area, i) => ({
        area,
        id: "quest-" + i,
        kind: "quest",
        category: i ? "Посылки" : "Загадки",
        title: "Задание " + i,
        spots: [{ x: 260 + i * 500, y: 160 + i * 480 }],
      }));
      await page.route("**/atlas/**", (r) => {
        const u = r.request().url();
        if (u.endsWith(".png"))
          return r.fulfill({
            contentType: "image/svg+xml",
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"/>',
          });
        return r.fulfill({
          json: u.endsWith("current.json")
            ? { schema: 1, version: "a".repeat(24) }
            : {
                schema: 1,
                width: 1024,
                height: 1024,
                size: 1024,
                tiles: [{ x: 0, y: 0, file: "tile-1.png" }],
                points,
                districts,
              },
        });
      });
      await page.goto("/");
      await page.locator(".artwork").waitFor();
      const open = async () => {
        if (width < 760 && !(await page.locator(".expanded").count()))
          await page.locator(".handle").click();
      };
      const area = page.getByRole("combobox", { name: "Район" });
      const category = page.getByRole("combobox", {
        name: "Категория задания",
      });
      const edge = page.locator(".district-outline path").last();
      await open();
      await page.getByText("Скрыть все").click();
      await area.press("End");
      await page.keyboard.press("Escape");
      await expect(area).toHaveText("Все районы");
      await area.press("ArrowDown");
      await page.keyboard.press("Enter");
      await expect(edge).toBeVisible();
      await expect(page.locator(".leaflet-marker-icon")).toHaveCount(0);
      await expect
        .poll(async () => (await edge.boundingBox())!.x)
        .toBeGreaterThan(width < 760 ? 5 : 360);
      await expect
        .poll(async () => (await edge.boundingBox())!.y)
        .toBeGreaterThan(70);
      const frame = await edge.boundingBox();
      await open();
      await category.click();
      await page.getByRole("option", { name: "Посылки" }).click();
      await expect(page.locator(".leaflet-marker-icon")).toHaveCount(0);
      await category.click();
      await page.getByRole("option", { name: "Загадки" }).click();
      await expect(page.locator(".leaflet-marker-icon")).toHaveCount(1);
      await area.click();
      await page.getByRole("option", { name: "Парк" }).click();
      await expect.poll(() => edge.boundingBox()).toEqual(frame);
      await open();
      await area.click();
      await page.getByRole("option", { name: "Сад" }).click();
      await expect(page.locator(".leaflet-marker-icon")).toHaveCount(0);
      await expect(edge).toHaveAttribute("d", /^M580 510/);
      await open();
      await area.press("Home");
      await page.keyboard.press("Enter");
      await expect(edge).toHaveCount(0);
      await open();
      await expect(category).toHaveText("Загадки");
      await expect(page.locator(".leaflet-marker-icon")).toHaveCount(1);
    },
  );
}
