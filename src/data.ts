import {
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
  teleport: { name: "Телепорты", color: "#74e7ed", icon: Orbit },
  save: { name: "Точки сохранения", color: "#9ae5b8", icon: Armchair },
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
export type Place = {
  id: string;
  kind: Kind;
  title: string;
  area?: string;
  text?: string;
  spots: Spot[];
  related?: string[];
  linkLabels?: Record<string, string>;
};
export type World = {
  schema: 1;
  width: number;
  height: number;
  size: number;
  tiles: { file: string; x: number; y: number }[];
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
  const valid = (s: Spot) =>
    Number.isFinite(s.x) &&
    Number.isFinite(s.y) &&
    s.x >= 0 &&
    s.x < data.width &&
    s.y >= 0 &&
    s.y < data.height;
  const ids = new Set<string>();
  if (
    data.schema !== 1 ||
    ![data.width, data.height, data.size].every(
      (n) => Number.isSafeInteger(n) && n > 0 && n <= 65536,
    ) ||
    !data.tiles.length ||
    !data.tiles.every((t) => valid(t) && /^tile-\d+\.png$/.test(t.file)) ||
    !data.points.every((p) => {
      if (
        !kinds.includes(p.kind) ||
        !/^[-a-z0-9]+$/.test(p.id) ||
        ids.has(p.id) ||
        typeof p.title !== "string" ||
        [p.area, p.text].some(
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
        !p.spots.every(valid)
      )
        return false;
      ids.add(p.id);
      return true;
    })
  )
    throw Error("Повреждён набор карты");
  return { base, revision, data };
}
