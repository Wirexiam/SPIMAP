import { useAccount } from "./account";
import { useEffect, useMemo, useState } from "react";
import type { Place, Simulation } from "./data";

const marksKey = "atlas.done",
  savedKey = "atlas.saved",
  filterKey = "atlas.hideDone";
const validId = /^[-a-z0-9]+$/;
const validMark = /^[-a-z0-9]+(?:~(?:0|[1-9]\d*))?$/;
function stored(key: string) {
  try {
    const values = JSON.parse(localStorage.getItem(key) ?? "[]");
    return new Set<string>(
      Array.isArray(values)
        ? values.filter(
            (s) =>
              typeof s === "string" &&
              (key === savedKey ? validId : validMark).test(s),
          )
        : [],
    );
  } catch {
    return new Set<string>();
  }
}
function hidden() {
  try {
    return localStorage.getItem(filterKey) === "1";
  } catch {
    return false;
  }
}

// У совпадающих целей на поверхности и внутри здания одна отметка.
// Разные этапы связанного задания в подземелье остаются независимыми.
export function positions(points: Place[]) {
  const keys = new Map(
    points.map((p) => [p.id, p.spots.map((_, i) => p.id + "~" + i)]),
  );
  const byId = new Map(points.map((p) => [p.id, p]));
  for (const p of points) {
    if (!p.map || p.legacy || !(p.kind === "quest" || p.kind === "poi"))
      continue;
    const parents = (p.related ?? [])
      .map((id) => byId.get(id))
      .filter(
        (q): q is Place =>
          !!q &&
          !q.map &&
          !q.legacy &&
          q.title === p.title &&
          q.kind === p.kind &&
          !!q.related?.includes(p.id),
      );
    if (parents.length !== 1) continue;
    const parent = parents[0];
    p.spots.forEach((s, i) => {
      if (!s.step || !s.label) return;
      const same = (v: typeof s) => v.step === s.step && v.label === s.label;
      if (
        p.spots.filter(same).length !== 1 ||
        parent.spots.filter(same).length !== 1
      )
        return;
      keys.get(p.id)![i] = keys.get(parent.id)![parent.spots.findIndex(same)];
    });
  }
  return keys;
}

function expand(values: Set<string>, keys: Map<string, string[]>) {
  const result = new Set<string>();
  for (const value of values) {
    const [id, n] = value.split("~"),
      group = keys.get(id);
    if (group && n === undefined) group.forEach((k) => result.add(k));
    else result.add(group?.[Number(n)] ?? value);
  }
  return result;
}

export type Status = { count: number; next: number; complete: boolean };
export function useJournal(
  points: Place[],
  notify: (text: string) => void,
  cases?: Simulation[],
) {
  const keys = useMemo(() => {
    const groups = positions(points);
    for (const c of cases ?? []) groups.set(c.id, [c.id + "~0"]);
    return groups;
  }, [points, cases]);
  const cloud = useAccount();
  const [guestSaved, setGuestSaved] = useState(() => stored(savedKey));
  const [guestMarks, setGuestMarks] = useState(() =>
    expand(stored(marksKey), keys),
  );
  const saved = useMemo(
    () => (cloud.data ? new Set(cloud.data.saved) : guestSaved),
    [cloud.data, guestSaved],
  );
  const marks = useMemo(
    () => (cloud.data ? expand(new Set(cloud.data.marks), keys) : guestMarks),
    [cloud.data, guestMarks, keys],
  );
  const [hideDone, setHidden] = useState(hidden);
  useEffect(() => {
    const change = (e: StorageEvent) => {
      if (e.key === null || e.key === marksKey)
        setGuestMarks(expand(stored(marksKey), keys));
      if (e.key === null || e.key === savedKey) setGuestSaved(stored(savedKey));
      if (e.key === null || e.key === filterKey) setHidden(hidden());
    };
    window.addEventListener("storage", change);
    return () => window.removeEventListener("storage", change);
  }, [keys]);
  const stats = useMemo(() => {
    const progress = new Map<string, Status>();
    for (const [id, group] of keys) {
      const next = group.findIndex((k) => !marks.has(k));
      progress.set(id, {
        count: group.filter((k) => marks.has(k)).length,
        next: Math.max(0, next),
        complete: next === -1,
      });
    }
    return progress;
  }, [marks, keys]);
  const isMarked = (p: Place, i: number) => marks.has(keys.get(p.id)![i]);
  function write(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      notify("Браузер не сохранил изменения. Скачайте копию в разделе «Мои».");
      return false;
    }
  }
  function hide(value: boolean) {
    setHidden(value);
    write(filterKey, value ? "1" : "0");
  }
  function saveMarks(next: Set<string>) {
    if (cloud.card) {
      cloud.change({ marks: [...next] });
      return true;
    }
    setGuestMarks(next);
    // Для полностью отмеченных карточек сохраняем прежний формат идентификаторов.
    const packed = new Set(next);
    for (const [id, group] of keys) {
      if (group.every((k) => k.startsWith(id + "~") && next.has(k))) {
        group.forEach((k) => packed.delete(k));
        packed.add(id);
      }
    }
    return write(marksKey, JSON.stringify([...packed]));
  }
  function toggle(p: Pick<Place, "id" | "legacy">, indices?: number[]) {
    if (p.legacy) return;
    const group = keys.get(p.id)!;
    const selection = indices ? indices.map((i) => group[i]) : group;
    const clear = selection.every((k) => marks.has(k));
    const next = new Set(marks);
    for (const key of selection)
      if (clear) next.delete(key);
      else next.add(key);
    saveMarks(next);
  }
  function bookmark(p: Place) {
    const copy = new Set(saved);
    if (copy.has(p.id)) copy.delete(p.id);
    else copy.add(p.id);
    if (cloud.card) {
      cloud.change({ saved: [...copy] });
      return;
    }
    setGuestSaved(copy);
    write(savedKey, JSON.stringify([...copy]));
  }
  function download() {
    const data = {
      format: "spimap-progress",
      version: 1,
      marks: [...marks],
      saved: [...saved],
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "spimap-" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  async function restore(file: File) {
    try {
      if (file.size > 2_000_000) throw Error();
      const data = JSON.parse(await file.text());
      const valid = (xs: unknown, pattern: RegExp) =>
        Array.isArray(xs) &&
        xs.length <= 50000 &&
        xs.every(
          (x) => typeof x === "string" && x.length <= 160 && pattern.test(x),
        );
      if (
        data?.format !== "spimap-progress" ||
        data.version !== 1 ||
        !valid(data.marks, validMark) ||
        !valid(data.saved, validId)
      )
        throw Error();
      const additions = expand(new Set<string>(data.marks), keys);
      const next = new Set([...marks, ...additions]);
      const bookmarks = new Set<string>([...saved, ...data.saved]);
      if (
        !window.confirm(
          "Объединить копию с текущим прогрессом? Новых отметок — " +
            (next.size - marks.size) +
            ", закладок — " +
            (bookmarks.size - saved.size) +
            ". Текущие записи сохранятся.",
        )
      )
        return;
      const ok = saveMarks(next);
      if (cloud.card) {
        cloud.change({ saved: [...bookmarks] });
        notify("Копия добавлена в профиль");
        return;
      }
      setGuestSaved(bookmarks);
      if (write(savedKey, JSON.stringify([...bookmarks])) && ok)
        notify("Прогресс и закладки объединены");
    } catch {
      notify("Не удалось прочитать копию SPIMAP");
    }
  }
  return {
    keys,
    cloud,
    guest: { marks: [...guestMarks], saved: [...guestSaved] },
    saved,
    bookmark,
    stats,
    isMarked,
    toggle,
    hideDone,
    hide,
    download,
    restore,
  };
}
export type Journal = ReturnType<typeof useJournal>;
