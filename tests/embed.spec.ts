import { test, expect } from "@playwright/test";

const point = { id: "window", spot: 0, map: "hall", floor: "second" };
const origin = "https://sp.velngames.ru";
const parent = "https://id.velnpay.ru";
const nonce = "00000000-0000-4000-8000-000000000001";
for (const mode of ["picker", "preview"]) {
  test("Вложение на телефоне · " + mode, async ({ page, baseURL }) => {
    await page.setViewportSize({ width: 390, height: 770 });
    await page.route(parent + "/**", (r) =>
      r.fulfill({
        contentType: "text/html",
        body: `<iframe style="border:0;width:370px;height:690px" src="${origin}/embed?mode=${mode}#${nonce}"></iframe><output></output><script>
 addEventListener('message',e=>{
 if(e.origin!=='${origin}'||e.source!==frames[0])return
 if(e.data.type==='select') document.querySelector("output").textContent=JSON.stringify(e.data.point)
 })
 </script>`,
      }),
    );
    await page.route(origin + "/**", async (r) => {
      const url = new URL(r.request().url());
      if (!url.pathname.startsWith("/atlas/")) {
        return r.fulfill({
          response: await r.fetch({ url: baseURL + url.pathname + url.search }),
        });
      }
      if (url.pathname.endsWith(".png"))
        return r.fulfill({
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"/>',
        });
      const dims = { width: 512, height: 512, size: 512 };
      return r.fulfill({
        json: url.pathname.endsWith("current.json")
          ? { schema: 1, version: "a".repeat(24) }
          : {
              schema: 1,
              ...dims,
              plans: [
                {
                  id: "second",
                  parent: "hall",
                  level: "Этаж 2",
                  title: "Зал",
                  bounds: [10, 10, 502, 502],
                  ...dims,
                },
              ],
              tiles: [
                { file: "tile-1.png", x: 0, y: 0 },
                { file: "tile-2.png", x: 0, y: 0, map: "second" },
              ],
              points: [
                {
                  id: "hall",
                  kind: "building",
                  title: "Зал",
                  area: "Центр",
                  spots: [{ x: 380, y: 400 }],
                },
                {
                  id: "window",
                  kind: "quest",
                  title: "Письмо",
                  map: "second",
                  spots: [{ x: 60, y: 300, label: "Окно" }],
                },
                {
                  id: "old",
                  kind: "quest",
                  legacy: true,
                  title: "Письмо",
                  spots: [{ x: 300, y: 150 }],
                },
              ],
            },
      });
    });
    await page.goto(parent + "/");
    const frame = page.frameLocator("iframe");
    await expect(frame.getByRole("status")).toBeVisible();
    const message = {
      protocol: "spimap.1",
      type: "init",
      nonce,
      payload: mode === "picker" ? { tab: "map" } : { tab: "preview", point },
    };
    await frame.locator("body").evaluate((_, data) => {
      for (const [source, origin] of [
        [window, "https://id.velnpay.ru"],
        [window.parent, "https://other.invalid"],
      ] as const) {
        window.dispatchEvent(
          new MessageEvent("message", {
            source,
            origin,
            data: {
              ...data,
              payload:
                data.payload.tab === "map"
                  ? { tab: "saved", saved: [] }
                  : {
                      tab: "preview",
                      point: { ...data.payload.point, floor: "wrong" },
                    },
            },
          }),
        );
      }
    }, message);
    await page.evaluate(
      ({ origin, message }) => window.frames[0].postMessage(message, origin),
      { origin, message },
    );
    if (mode === "picker") {
      await frame.getByLabel("Фильтры", { exact: true }).click();
      await frame.getByRole("combobox", { name: "Район" }).click();
      await frame.getByRole("option", { name: "Центр" }).click();
      await frame.getByRole("combobox", { name: "Категория" }).click();
      await frame.getByRole("option", { name: "Задания", exact: true }).click();
      await expect(frame.locator(".district-outline")).toHaveCount(0);
      await frame.getByLabel("Поиск по карте").fill("Письмо");
      await expect(frame.locator(".hit-row")).toHaveCount(1);
      await frame.locator(".hit-row").click();
      await expect(page.locator("output")).toHaveText(JSON.stringify(point));
    } else await expect(frame.locator("input")).toHaveCount(0);
    await expect(frame.locator(".chosen")).toBeVisible();
    await expect(frame.locator(".artwork")).toHaveAttribute(
      "src",
      /tile-2.png$/,
    );
    await frame.getByLabel("Приблизить").click();
    await expect(frame.locator(".where")).toContainText("Этаж 2");
  });
}
