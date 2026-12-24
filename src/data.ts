import {
  Navigation,
  Building2,
  Waves,
  Wind,
  Route,
  Armchair,
  Box,
  DoorOpen,
  Flower,
  Gem,
  Landmark,
  MessagesSquare,
  Orbit,
  Puzzle,
  ScrollText,
  Waypoints,
} from "lucide-react";
export const layers = {
  quest: { name: "Задания", color: "#ffcc78", icon: ScrollText },
  poi: { name: "Точки интереса", color: "#e4aeef", icon: Puzzle },
  npc: { name: "Встречи с NPC", color: "#abbcff", icon: MessagesSquare },
  navigation: { name: "Цели навигации", color: "#93cbcb", icon: Navigation },
  teleport: { name: "Телепорты", color: "#74e7ed", icon: Orbit },
  save: { name: "Точки сохранения", color: "#9ae5b8", icon: Armchair },
  building: { name: "Здания", color: "#e5c595", icon: Building2 },
  sewer: { name: "Канализация", color: "#6ed2c2", icon: Waves },
  lift: { name: "Подъёмники", color: "#99d6ff", icon: Wind },
  circuit: { name: "Путевые контуры", color: "#d4b8ff", icon: Route },
  landmark: { name: "Достопримечательности", color: "#f2dcbc", icon: Landmark },
  passage: { name: "Проходы", color: "#a8c9f1", icon: DoorOpen },
  chest: { name: "Сундуки и сейфы", color: "#f6a269", icon: Gem },
  resource: { name: "Ресурсы", color: "#b3d381", icon: Flower },
  object: { name: "Предметы", color: "#86b8d7", icon: Box },
  prop: { name: "Объекты заданий", color: "#ef999b", icon: Waypoints },
};
export type Kind = keyof typeof layers;
export const kinds = Object.keys(layers) as Kind[];
export type Spot = {
  x: number;
  y: number;
  z?: number;
  label?: string;
  step?: number;
};
export type Plan = {
  id: string;
  parent: string;
  title: string;
  level: string;
  width: number;
  height: number;
  size: number;
  bounds: [number, number, number, number];
};
export type Place = {
  map?: string;
  legacy?: boolean;
  category?: string;
  id: string;
  kind: Kind;
  title: string;
  area?: string;
  text?: string;
  spots: Spot[];
  related?: string[];
  linkLabels?: Record<string, string>;
};
export type Simulation = {
  id: string;
  title: string;
  english: string;
  aliases: string[];
  observed: boolean;
  summary: string;
  actions: { label: string; outcome?: string }[];
  shared?: string;
  reward?: string;
};
export type World = {
  cases?: Simulation[];
  schema: 1;
  width: number;
  height: number;
  size: number;
  plans?: Plan[];
  tiles: { map?: string; file: string; x: number; y: number }[];
  points: Place[];
};
export const norm = (s: string) =>
  s
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/[^а-яa-z0-9]+/g, " ")
    .trim();
export function index(p: Place) {
  return norm(
    [
      p.id,
      p.title,
      p.category,
      layers[p.kind].name,
      p.area,
      p.text,
      ...p.spots.map((s) => s.label),
    ].join(" "),
  );
}
async function request(path: string) {
  const response = await fetch(path, { cache: "no-cache" });
  if (!response.ok) throw Error("Не удалось получить данные карты");
  return response.json();
}
export async function version() {
  const info = await request("/atlas/current.json");
  if (
    info.schema !== 1 ||
    typeof info.version !== "string" ||
    !/^[a-f0-9]{24}$/.test(info.version)
  )
    throw Error("Неизвестный формат карты");
  return info.version as string;
}
export async function load() {
  const revision = await version();
  const base = "/atlas/" + revision + "/";
  const data: World = await request(base + "atlas.json");
  const plans = new Map<string, Plan>();
  const key = (id: string) => typeof id === "string" && /^[-a-z0-9]+$/.test(id);
  const dims = (p: World | Plan) =>
    [p.width, p.height, p.size].every(
      (n) => Number.isSafeInteger(n) && n > 0 && n <= 65536,
    );
  for (const p of data.plans ?? []) {
    const [l, t, r, b] = p.bounds;
    if (
      !key(p.id) ||
      plans.has(p.id) ||
      !dims(p) ||
      !key(p.parent) ||
      ![p.title, p.level].every((v) => typeof v === "string" && v) ||
      p.bounds.length !== 4 ||
      !p.bounds.every(Number.isFinite) ||
      l < 0 ||
      t < 0 ||
      r > p.width ||
      b > p.height ||
      l >= r ||
      t >= b
    )
      throw Error("Некорректный план");
    plans.set(p.id, p);
  }
  const cells = new Set<string>();
  const valid = (s: Spot, map?: string, add = false) => {
    const area = map === undefined ? data : plans.get(map);
    if (
      !area ||
      ![s.x, s.y].every((n) => Number.isFinite(n) && n >= 0) ||
      s.x >= area.width ||
      s.y >= area.height
    )
      return false;
    const size = area.size;
    const cell = [map, Math.floor(s.x / size), Math.floor(s.y / size)].join(
      "/",
    );
    if (!add) return cells.has(cell);
    if (
      s.x % size ||
      s.y % size ||
      s.x + size > area.width ||
      s.y + size > area.height ||
      cells.has(cell)
    )
      return false;
    cells.add(cell);
    return true;
  };
  const ids = new Set<string>();
  if (
    data.schema !== 1 ||
    ![data.width, data.height, data.size].every(
      (n) => Number.isSafeInteger(n) && n > 0 && n <= 65536,
    ) ||
    !data.tiles.length ||
    !data.tiles.every(
      (t) => valid(t, t.map, true) && /^tile-\d+\.png$/.test(t.file),
    ) ||
    !data.points.every((p) => {
      if (
        !kinds.includes(p.kind) ||
        !/^[-a-z0-9]+$/.test(p.id) ||
        ids.has(p.id) ||
        typeof p.title !== "string" ||
        [p.area, p.text, p.category].some(
          (v) => v !== undefined && typeof v !== "string",
        ) ||
        (p.related !== undefined &&
          (!Array.isArray(p.related) ||
            p.related.some((i) => typeof i !== "string"))) ||
        (p.linkLabels !== undefined &&
          Object.values(p.linkLabels).some((v) => typeof v !== "string")) ||
        !Array.isArray(p.spots) ||
        p.spots.some(
          (s) =>
            (s.label !== undefined && typeof s.label !== "string") ||
            (s.step !== undefined && !Number.isSafeInteger(s.step)),
        ) ||
        !p.spots.length ||
        !p.spots.every((s) => valid(s, p.map))
      )
        return false;
      ids.add(p.id);
      return true;
    })
  )
    throw Error("Повреждён набор карты");
  const nonempty = (s: unknown) => typeof s === "string" && s.trim().length > 0;
  for (const item of data.cases ?? []) {
    if (
      !key(item.id) ||
      !item.id.startsWith("case-") ||
      ids.has(item.id) ||
      typeof item.observed !== "boolean" ||
      ![item.title, item.summary, item.english].every(nonempty) ||
      !Array.isArray(item.aliases) ||
      !item.aliases.every(nonempty) ||
      !Array.isArray(item.actions) ||
      item.actions.length < 2 ||
      item.actions.some(
        (a) =>
          !nonempty(a.label) ||
          (!nonempty(item.shared) && !nonempty(a.outcome)),
      ) ||
      (item.shared !== undefined && !nonempty(item.shared)) ||
      (item.reward !== undefined && (!item.observed || !nonempty(item.reward)))
    )
      throw Error("Некорректная симуляция");
    ids.add(item.id);
  }
  for (const plan of plans.values())
    if (
      !data.tiles.some((t) => t.map === plan.id) ||
      !data.points.some((p) => p.id === plan.parent && !p.map)
    )
      throw Error("Нет привязки плана");
  for (const p of data.points)
    if (p.kind === "npc" && p.category === "Цель навигации")
      p.kind = "navigation";
  return { base, revision, data };
}
