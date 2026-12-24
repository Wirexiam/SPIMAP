import type L from "leaflet";
import type { World } from "./data";

export function mapLabels(map: L.Map, data: World) {
  const host = map.getContainer();
  const layer = document.createElement("div");
  layer.className = "map-text";
  layer.setAttribute("aria-hidden", "true");
  host.append(layer);
  let frame = 0;
  const names = (data.exploration?.labels ?? []).map((s) => ({
    ...s,
    region: true,
  }));
  const sites = data.points
    .filter(
      (p) => !p.map && !p.legacy && ["landmark", "building"].includes(p.kind),
    )
    .map((p) => ({ ...p.spots[0], name: p.title, region: false }));
  function paint() {
    frame = 0;
    layer.replaceChildren();
    const zoom = map.getZoom(),
      rect = host.getBoundingClientRect();
    const occupied = Array.from(
      host.querySelectorAll(".leaflet-marker-icon"),
      (el) => el.getBoundingClientRect(),
    );
    const candidates = [];
    for (const s of [...names, ...sites]) {
      if (s.region ? zoom > 4.5 : zoom < 3) continue;
      const { x, y } = map.latLngToContainerPoint([-s.y / 16, s.x / 16]);
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) continue;
      const element = document.createElement("span");
      element.textContent = s.name;
      if (s.region) element.className = "region-name";
      layer.append(element);
      candidates.push({ element, x, y, region: s.region });
    }
    const measured = candidates.map((c) => ({
      ...c,
      box: c.element.getBoundingClientRect(),
    }));
    for (const { element, x, y, box, region } of measured) {
      let placed = false;
      for (const offset of region ? [0, 32, -32] : [32, -32]) {
        const l = x - box.width / 2,
          t = y + offset - box.height / 2;
        if (
          l < 6 ||
          t < 6 ||
          l + box.width > rect.width - 6 ||
          t + box.height > rect.height - 6
        )
          continue;
        const b = new DOMRect(
          rect.left + l,
          rect.top + t,
          box.width,
          box.height,
        );
        if (
          occupied.some(
            (o) =>
              o.left < b.right + 6 &&
              o.right > b.left - 6 &&
              o.bottom > b.top - 5 &&
              o.top < b.bottom + 5,
          )
        )
          continue;
        occupied.push(b);
        element.style.transform = "translate(" + l + "px," + t + "px)";
        placed = true;
        break;
      }
      if (!placed) element.remove();
    }
    layer.style.visibility = "visible";
  }
  let moving = false;
  function schedule() {
    if (!frame && !moving) frame = requestAnimationFrame(paint);
  }
  function hide() {
    moving = true;
    cancelAnimationFrame(frame);
    frame = 0;
    layer.style.visibility = "hidden";
  }
  function end() {
    moving = false;
    schedule();
  }
  const events = {
    movestart: hide,
    zoomstart: hide,
    moveend: end,
    zoomend: end,
    resize: schedule,
    layeradd: schedule,
    layerremove: schedule,
  };
  map.on(events);
  const observer = new MutationObserver(schedule);
  observer.observe(map.getPane("markerPane")!, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["style", "class"],
  });
  schedule();
  return () => {
    observer.disconnect();
    map.off(events);
    cancelAnimationFrame(frame);
    layer.remove();
  };
}
