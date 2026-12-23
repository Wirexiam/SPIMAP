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
const icons = new Map(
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
const xy = (s: Spot): L.LatLngTuple => [-s.y / 16, s.x / 16];
const small = () => matchMedia("(max-width:760px)").matches;
function home(map: L.Map, data: World, instant = false, plan?: Plan) {
  if (plan) {
    const [x, y, r, b] = plan.bounds;
    const bounds = L.latLngBounds([xy({ x, y }), xy({ x: r, y: b })]);
    map.fitBounds(bounds, {
      animate: !instant,
      paddingTopLeft: small() ? [16, 140] : [55, 95],
      paddingBottomRight: small() ? [28, 118] : [75, 94],
      maxZoom: 5.25,
    });
    return;
  }
  const bounds = L.latLngBounds([
    xy({ x: data.width * 0.218, y: data.height * 0.073 }),
    xy({ x: data.width * 0.955, y: data.height * 0.898 }),
  ]);
  const zoom = map.getBoundsZoom(bounds, false);
  map.setView(bounds.getCenter(), Math.max(0, zoom + (small() ? 1.72 : 0.19)), {
    animate: !instant,
  });
}
type Props = {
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
      minZoom: 0,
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
    ref.current = m;
    home(m, data, true, plan);
    for (const t of data.tiles) {
      if (t.map !== plan?.id) continue;
      L.imageOverlay(
        base + t.file,
        [xy(t), xy({ x: t.x + region.size, y: t.y + region.size })],
        { className: "artwork" },
      )
        .on("error", () => setFailed(true))
        .addTo(m);
    }
    const resize = new ResizeObserver(() => m.invalidateSize());
    resize.observe(node.current!);
    m.on("click", () => pick.current());
    return () => {
      resize.disconnect();
      m.remove();
      ref.current = null;
    };
  }, [data, base, plan]);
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
    const markers = visible
      .filter((p) => p.id !== active?.id)
      .map((p) => {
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
      });
    group.addTo(map);
    group.addLayers(markers);
    return () => {
      group.remove();
    };
  }, [visible, active, stats]);
  useEffect(() => {
    const map = ref.current!;
    if (!active) return;
    const spot = active.spots[step];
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
    const offset = small() ? Math.min(126, map.getSize().y * 0.135) : 0;
    map.setView(
      map.unproject(map.project(pos, zoom).add([0, offset]), zoom),
      zoom,
      { animate: !matchMedia("(prefers-reduced-motion: reduce)").matches },
    );
    return () => {
      marker.remove();
    };
  }, [active, step]);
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
          onClick={() => home(ref.current!, data, false, plan)}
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
