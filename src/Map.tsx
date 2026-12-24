import { extent, type Flight } from "./districts";
import type { Status } from "./progress";
import L from "leaflet";
import "leaflet.markercluster";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
function markup(element: React.ReactNode) {
  const container = document.createElement("div");
  const root = createRoot(container);
  flushSync(() => root.render(element));
  const html = container.innerHTML;
  root.unmount();
  return html;
}
import { Plus, Minus, Scan, Compass, RotateCcw } from "lucide-react";
import {
  kinds,
  layers,
  type Place,
  type Spot,
  type Plan,
  type World,
} from "./data";
import { mapLabels } from "./labels";
const buildIcons = () =>
  new Map(
    kinds.map((kind) => {
      const { icon: Icon, color } = layers[kind];
      return [
        kind,
        L.divIcon({
          className: "poi-icon",
          iconSize: [32, 32],
          html: markup(
            <span className="pin" style={{ color }}>
              <Icon size={18} />
            </span>,
          ),
        }),
      ];
    }),
  );
let icons = buildIcons();
window.addEventListener("atlas-layers", () => {
  icons = buildIcons();
});
const xy = (s: Spot): L.LatLngTuple => [-s.y / 16, s.x / 16];
const small = () => matchMedia("(max-width:760px)").matches;
function home(
  map: L.Map,
  data: World,
  instant = false,
  plan?: Plan,
  compact = false,
) {
  if (plan) {
    const [x, y, r, b] = plan.bounds;
    const bounds = L.latLngBounds([xy({ x, y }), xy({ x: r, y: b })]);
    map.fitBounds(bounds, {
      animate: !instant,
      paddingTopLeft: compact ? [14, 22] : small() ? [16, 140] : [55, 95],
      paddingBottomRight: compact ? [42, 24] : small() ? [28, 118] : [75, 94],
      maxZoom: 5.25,
    });
    return;
  }
  const bounds = L.latLngBounds([
    xy({ x: data.width * 0.218, y: data.height * 0.073 }),
    xy({ x: data.width * 0.955, y: data.height * 0.898 }),
  ]);
  const zoom = map.getBoundsZoom(bounds, false);
  map.setView(
    bounds.getCenter(),
    Math.max(0, zoom + (compact ? 0.25 : small() ? 1.72 : 0.19)),
    {
      animate: !instant,
    },
  );
}
// Боковая панель и панель виджета занимают собственные колонки сетки.
// Вычитаем только элементы, перекрывающие саму поверхность карты.
function cameraLimits(map: L.Map, data: World, zoom: number) {
  // Центр видимой области может доходить до края города даже на вытянутом экране.
  const half = map.getSize().multiplyBy(map.getZoomScale(0, zoom) / 2);
  map.options.maxBounds = L.latLngBounds([
    [-data.height / 16 - half.y, -half.x],
    [half.y, data.width / 16 + half.x],
  ]);
}
function fly(map: L.Map, data: World, name: string, compact: boolean) {
  const points = extent(data, name);
  if (!points.length) return;
  const bounds = L.latLngBounds(points.map(([x, y]) => xy({ x, y })));
  const el = map.getContainer();
  const root = el.closest(".app");
  const box = el.getBoundingClientRect();
  const sheet = root?.querySelector(".sheet")?.getBoundingClientRect();
  const nav = root?.querySelector(".atlas-nav")?.getBoundingClientRect();
  const mobile = !compact && small();
  const top = compact
    ? 52
    : Math.max(mobile ? 73 : 65, (nav?.bottom ?? 0) - box.top + 15);
  const bottom =
    mobile && sheet ? box.bottom - sheet.top + 18 : compact ? 24 : 46;
  map.stop();
  const paddingTopLeft = L.point(
    compact || mobile ? 18 : 32,
    Math.min(top, box.height * 0.35),
  );
  const paddingBottomRight = L.point(
    compact ? 54 : mobile ? 62 : 84,
    Math.min(bottom, box.height * 0.37),
  );
  const zoom = map.getBoundsZoom(
    bounds,
    false,
    paddingTopLeft.add(paddingBottomRight),
  );
  cameraLimits(map, data, Math.min(zoom, 4));
  map.flyToBounds(bounds, {
    paddingTopLeft,
    paddingBottomRight,
    maxZoom: 4,
    duration: 0.85,
    animate: !matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
}
function highlight(map: L.Map, data: World, ring: [number, number][]) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const { width: w, height: h } = data;
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  const outline = "M" + ring.map(([x, y]) => x + " " + y).join("L") + "Z";
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", `M0 0H${w}V${h}H0Z` + outline);
  path.setAttribute("fill-rule", "evenodd");
  path.setAttribute("fill", "#05131e");
  path.setAttribute("fill-opacity", "0.33");
  const edge = document.createElementNS(svg.namespaceURI, "path");
  edge.setAttribute("d", outline);
  edge.setAttribute("fill", "none");
  edge.setAttribute("stroke", "#ffda8b");
  edge.setAttribute("stroke-linejoin", "round");
  edge.setAttribute("stroke-opacity", "0.9");
  edge.setAttribute("vector-effect", "non-scaling-stroke");
  edge.setAttribute("stroke-width", "1.8");
  svg.append(path, edge);
  return L.svgOverlay(
    svg,
    L.latLngBounds([xy({ x: 0, y: 0 }), xy({ x: w, y: h })]),
    { className: "district-outline", interactive: false, zIndex: 2 },
  ).addTo(map);
}
type Props = {
  district?: string;
  flight?: Flight;
  compact?: boolean;
  zones?: boolean;
  labels?: boolean;
  stats: Map<string, Status>;
  marked: boolean;
  plan?: Plan;
  data: World;
  base: string;
  visible: Place[];
  active?: Place;
  step: number;
  choose: (p?: Place, n?: number) => void;
};
export function MapView({
  compact = false,
  zones = true,
  labels = true,
  district = "",
  flight,
  stats,
  marked,
  plan,
  data,
  base,
  visible,
  active,
  step,
  choose,
}: Props) {
  const node = useRef<HTMLDivElement>(null);
  const ref = useRef<L.Map | null>(null);
  const pick = useRef(choose);
  pick.current = choose;
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const region = plan ?? data;
    const m = L.map(node.current!, {
      crs: L.CRS.Simple,
      // Отложенное завершение масштабирования может сработать уже после смены плана.
      zoomAnimation: false,
      minZoom: plan ? 0 : -1,
      maxZoom: 6,
      zoomSnap: 0.25,
      zoomDelta: 0.75,
      attributionControl: false,
      zoomControl: false,
      preferCanvas: true,
      maxBounds: [
        [-region.height / 16 - 52, -52],
        [52, region.width / 16 + 52],
      ],
      maxBoundsViscosity: 0.85,
    });
    if (!plan) m.on("zoomend resize", () => cameraLimits(m, data, m.getZoom()));
    ref.current = m;
    home(m, data, true, plan, compact);
    const overlays: L.ImageOverlay[] = [];
    for (const t of data.tiles) {
      if (t.map !== plan?.id) continue;
      const overlay = L.imageOverlay(
        base + t.file,
        [xy(t), xy({ x: t.x + region.size, y: t.y + region.size })],
        { className: "artwork" },
      ).on("error", () => setFailed(true));
      if (compact) overlays.push(overlay);
      else overlay.addTo(m);
    }
    if (compact) {
      const update = () => {
        const view = m.getBounds().pad(0.12);
        for (const overlay of overlays) {
          if (!m.hasLayer(overlay) && view.intersects(overlay.getBounds()))
            overlay.addTo(m);
        }
      };
      m.on("moveend", update);
      requestAnimationFrame(() => {
        if (ref.current === m) update();
      });
    }
    const resize = new ResizeObserver(() => {
      m.invalidateSize({ pan: true, animate: false });
    });
    resize.observe(node.current!);
    m.on("click", () => pick.current());
    return () => {
      resize.disconnect();
      m.remove();
      ref.current = null;
    };
  }, [data, base, plan, compact]);
  useEffect(() => {
    const map = ref.current!;
    const group = L.markerClusterGroup({
      maxClusterRadius: small() ? 70 : 54,
      showCoverageOnHover: false,
      animate: false,
      spiderfyDistanceMultiplier: 1.55,

      iconCreateFunction: (c) =>
        L.divIcon({
          className: "cluster",
          iconSize: [38, 38],
          html: "<span>" + c.getChildCount() + "</span>",
        }),
    });
    const queue = visible.filter((p) => !p.shape && p.id !== active?.id);
    const create = (p: Place) => {
      const status = stats.get(p.id)!;
      const baseIcon = icons.get(p.kind)!;
      const icon = status.count
        ? L.divIcon({
            ...baseIcon.options,
            className:
              "poi-icon " + (status.complete ? "collected" : "started"),
          })
        : baseIcon;
      const title =
        p.title +
        (status.complete
          ? " · Готово"
          : status.count
            ? " · " + status.count + " из " + p.spots.length
            : "");
      const marker = L.marker(xy(p.spots[status.next]), {
        icon,
        title,
        alt: p.title,
        riseOnHover: true,
        keyboard: true,
      });
      const label = document.createElement("span");
      label.textContent = title;
      marker.bindTooltip(label, { direction: "top", offset: [0, -16] });
      marker.on("click", () => pick.current(p, status.next));
      return marker;
    };
    group.addTo(map);
    let frame = 0,
      offset = 0;
    // Отменяем незавершённое добавление при смене фильтров или карты.
    function drawBatch() {
      const end = Math.min(queue.length, offset + (small() ? 240 : 640));
      group.addLayers(queue.slice(offset, end).map(create));
      offset = end;
      if (offset < queue.length) frame = requestAnimationFrame(drawBatch);
    }
    drawBatch();
    return () => {
      cancelAnimationFrame(frame);
      group.remove();
    };
  }, [visible, active, stats]);
  useEffect(() => {
    const map = ref.current!;
    if (!active) return;
    map.stop();
    const spot = active.spots[step];
    if (active.shape) {
      if (active.shape === "range") {
        map.fitBounds(
          L.latLngBounds([
            xy({ x: spot.x - active.radius!, y: spot.y - active.radius! }),
            xy({ x: spot.x + active.radius!, y: spot.y + active.radius! }),
          ]),
          { maxZoom: 5, padding: [45, 45] },
        );
      } else if (active.area && data.districts?.[active.area])
        fly(map, data, active.area, compact);
      return;
    }
    const pos = xy(spot);
    const icon = L.divIcon({
      className: "chosen",
      iconSize: [46, 46],
      html: icons.get(active.kind)!.options.html,
    });
    const marker = L.marker(pos, {
      icon,
      zIndexOffset: 2000,
      title: active.title,
    }).addTo(map);
    const zoom = Math.max(map.getZoom(), plan ? 4.5 : 4);
    const offset =
      !compact && small() ? Math.min(126, map.getSize().y * 0.135) : 0;
    map.setView(
      map.unproject(map.project(pos, zoom).add([0, offset]), zoom),
      zoom,
      { animate: !matchMedia("(prefers-reduced-motion: reduce)").matches },
    );
    return () => {
      marker.remove();
    };
  }, [active, step, compact, plan]);
  useEffect(() => {
    if (!plan && labels && data.exploration)
      return mapLabels(ref.current!, data);
  }, [labels, plan, data]);
  useEffect(() => {
    if (plan || !data.exploration) return;
    const map = ref.current!,
      group = L.layerGroup().addTo(map);
    const byId = new Map(visible.map((p) => [p.id, p]));
    if (active) byId.set(active.id, active);
    if (zones)
      for (const z of data.exploration.zones) {
        if (!z.ids.some((id) => byId.has(id))) continue;
        L.circle(xy(z), {
          radius: z.radius / 16,
          color: "#cee997",
          weight: 1,
          fillOpacity: 0.15,
          opacity: 0.6,
          interactive: false,
        }).addTo(group);
      }
    if (!active) {
      const areas = new Map<string, Place[]>();
      for (const p of visible) {
        if (p.shape !== "district" || !p.area) continue;
        const hits = areas.get(p.area) ?? [];
        hits.push(p);
        areas.set(p.area, hits);
      }
      for (const [area, hits] of areas) {
        const ring = data.districts?.[area];
        if (!ring) continue;
        const outline = L.polygon(
          ring.map(([x, y]) => xy({ x, y })),
          {
            color: layers[hits[0].kind].color,
            weight: 1,
            opacity: 0.5,
            fillOpacity: 0.07,
            bubblingMouseEvents: false,
          },
        );
        const tip = document.createElement("span");
        tip.textContent = area + " · " + hits.length;
        outline.bindTooltip(tip, { sticky: true });
        outline
          .on("click", (event) => {
            const box = document.createElement("div");
            box.className = "area-items";
            const title = document.createElement("strong");
            title.textContent = tip.textContent;
            box.append(title);
            hits.forEach((p) => {
              const button = document.createElement("button");
              button.textContent =
                (stats.get(p.id)?.complete ? "✓ " : "") + p.title;
              button.onclick = () => {
                map.closePopup();
                pick.current(p, 0);
              };
              box.append(button);
            });
            L.popup({ className: "area-dialog", maxWidth: 245 })
              .setLatLng(event.latlng)
              .setContent(box)
              .openOn(map);
          })
          .addTo(group);
      }
    }
    for (const p of byId.values()) {
      if (p.shape !== "range") continue;
      const chosen = active?.id === p.id;
      const ring = L.circle(xy(p.spots[0]), {
        radius: p.radius! / 16,
        color: layers[p.kind].color,
        weight: chosen ? 3 : 1.5,
        fillOpacity: chosen ? 0.32 : 0.16,
        bubblingMouseEvents: false,
      });
      const caption = document.createElement("span");
      caption.textContent = p.title;
      ring
        .bindTooltip(caption)
        .on("click", () => pick.current(p, 0))
        .addTo(group);
    }
    return () => {
      map.closePopup();
      group.remove();
    };
  }, [plan, data, visible, zones, active, stats]);
  const focus = active?.shape && active.area ? active.area : district;
  useEffect(() => {
    const ring = data.districts?.[focus];
    if (plan || !focus || !Array.isArray(ring)) return;
    const overlay = highlight(ref.current!, data, ring);
    return () => {
      overlay.remove();
    };
  }, [focus, plan, data]);
  // Команда привязана к явному выбору, последующие действия пользователя не возвращают камеру.
  useEffect(() => {
    if (!flight || plan || active || district !== flight.name) return;
    const map = ref.current!;
    const frame = requestAnimationFrame(() => {
      map.invalidateSize({ pan: false, animate: false });
      fly(map, data, flight.name, compact);
    });
    return () => cancelAnimationFrame(frame);
  }, [flight]);
  return (
    <main
      className={marked ? "world marked" : "world"}
      aria-label={plan?.title ?? "Карта открытого мира"}
    >
      <div ref={node} className="surface" />

      <div className="north">
        <b>С</b>
        <Compass size={39} strokeWidth={1.2} />
      </div>
      <div className="tools">
        <button aria-label="Приблизить" onClick={() => ref.current?.zoomIn()}>
          <Plus />
        </button>
        <button aria-label="Отдалить" onClick={() => ref.current?.zoomOut()}>
          <Minus />
        </button>
        <button
          aria-label="Обзор карты"
          onClick={() => home(ref.current!, data, false, plan, compact)}
        >
          <Scan />
        </button>
      </div>
      {failed && (
        <button className="notice" onClick={() => location.reload()}>
          <RotateCcw size={16} /> Загрузить плитки заново
        </button>
      )}
    </main>
  );
}
