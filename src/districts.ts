import { useMemo, useState } from "react";
import { norm, type World } from "./data";
export type Flight = { name: string };
export function useDistrict(data: World) {
  const districts = useMemo(() => {
    const names = new Set(Object.keys(data.districts ?? {}));
    for (const p of data.points)
      if (!p.legacy && !p.map && p.area && !p.area.includes(","))
        names.add(p.area);
    return [...names].sort((a, b) => a.localeCompare(b, "ru"));
  }, [data]);
  const [district, areaFilter] = useState("");
  const [flight, request] = useState<Flight>();
  function travel(name: string) {
    areaFilter(name);
    request({ name });
  }
  return { district, districts, areaFilter, travel, flight };
}
export const belongs = (area: string | undefined, name: string) =>
  !name || !!area?.split(",").some((part) => norm(part) === norm(name));

// У старых версий Atlas есть только точки. Их охват используется для камеры без отрисовки контура.
export function extent(data: World, name: string) {
  const rings = data.districts;
  const vertices = name ? rings?.[name] : Object.values(rings ?? {}).flat();
  if (vertices?.length) return vertices;
  return data.points.flatMap((p) =>
    !p.map && !p.legacy && belongs(p.area, name)
      ? p.spots.map(({ x, y }): [number, number] => [x, y])
      : [],
  );
}
