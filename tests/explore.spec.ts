import { test, expect } from "@playwright/test";
test("Изменения списка и знаменателя без обновления приложения", async ({
  page,
}) => {
  let next = false;
  await page.route("**/atlas/**", (r) => {
    const url = r.request().url();
    if (url.endsWith(".png"))
      return r.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"/>',
      });
    if (url.endsWith("current.json"))
      return r.fulfill({
        json: { schema: 1, version: (next ? "b" : "a").repeat(24) },
      });
    return r.fulfill({
      json: {
        schema: 1,
        width: 1024,
        height: 1024,
        size: 1024,
        tiles: [{ x: 0, y: 0, file: "tile-1.png" }],
        points: [
          {
            id: "old",
            kind: "object",
            title: "Старое",
            spots: [{ x: 120, y: 230 }],
          },
        ],
        exploration: {
          updatedAt: "2026-01-01",
          layers: [
            { id: "parcel", name: "Посылки", initial: true },
            ...(next ? [{ id: "future", name: "Будущий слой" }] : []),
          ],
          patches: {
            old: { kind: "parcel", title: "Новое", aliases: ["Старое"] },
          },
          additions: next
            ? [
                {
                  id: "future-a",
                  kind: "future",
                  title: "А",
                  spots: [{ x: 100, y: 100 }],
                },
                {
                  id: "parcel-b",
                  kind: "parcel",
                  title: "Б",
                  spots: [{ x: 110, y: 111 }],
                },
              ]
            : [],
          labels: [],
          zones: [],
          collections: {},
        },
      },
    });
  });
  await page.goto("/");
  const counter = page
    .locator(".layer")
    .filter({ hasText: "Посылки" })
    .locator("small");
  await expect(counter).toHaveText("0/1");
  await page.getByLabel("Поиск по карте").fill("Старое");
  await page.locator(".result").click();
  await page.getByText("Отметить находку", { exact: true }).click();
  next = true;
  await page.goto("/#player");
  await page.reload();
  await expect(
    page.locator(".desk-stat").filter({ hasText: "Посылки" }).locator("b"),
  ).toHaveText("1 / 2");
  await expect(
    page.locator(".desk-stat").filter({ hasText: "Будущий слой" }).locator("b"),
  ).toHaveText("0 / 1");
  await expect(page.locator(".desk-stat")).toHaveCount(2);
});
