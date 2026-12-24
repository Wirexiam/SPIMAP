import type { World, Place } from "./data";
import type { Journal } from "./progress";
import { Filter } from "./Filter";
import { useMemo } from "react";
import "./explore.css";

export function People({
  data,
  value,
  change,
}: {
  data: World;
  value: string;
  change: (v: string) => void;
}) {
  const options = useMemo(
    () =>
      Array.from(
        new Map(
          data.points.flatMap((p) =>
            Object.entries(p.guests ?? {}).map(
              ([id, v]) => [id, v.name] as const,
            ),
          ),
        ),
        ([value, label]) => ({ value, label }),
      ).sort((a, b) => a.label.localeCompare(b.label, "ru")),
    [data],
  );
  return options.length ? (
    <Filter
      label="Персонаж"
      all="Все персонажи"
      options={options}
      value={value}
      change={change}
    />
  ) : null;
}
export function Coverage({ data }: { data: World }) {
  const objects = new Set(),
    positions = new Set(),
    stages = new Set();
  for (const p of data.points) {
    if (p.legacy) continue;
    const id = p.map ? p.id.replace(p.map + "-", "") : p.id;
    objects.add(id);
    for (const s of p.spots) {
      if (!p.shape) positions.add([p.map, s.x, s.y, s.z].join("/"));
      if ((p.kind === "quest" || p.kind === "poi") && s.step)
        stages.add(id + "/" + s.step);
    }
  }
  return (
    <div className="coverage">
      <b>Покрытие карты</b>
      <span>
        Уникальные объекты <strong>{objects.size.toLocaleString("ru")}</strong>
      </span>
      <span>
        Физические точки <strong>{positions.size.toLocaleString("ru")}</strong>
      </span>
      <span>
        Этапы заданий <strong>{stages.size.toLocaleString("ru")}</strong>
      </span>
      {data.exploration && (
        <small>
          Данные обновлены{" "}
          {new Date(data.exploration.updatedAt).toLocaleDateString("ru", {
            timeZone: "UTC",
          })}
        </small>
      )}
    </div>
  );
}
export function Details({
  data,
  p,
  i,
  journal,
  choose,
  person,
}: {
  data: World;
  p: Place;
  i: number;
  journal: Journal;
  choose: (p: Place, i?: number) => void;
  person: string;
}) {
  const collection = data.exploration?.collections[p.collection ?? ""];
  const group = collection
    ? data.points.filter((q) => !q.legacy && q.collection === p.collection)
    : [];
  const found = group.filter((q) => journal.stats.get(q.id)?.complete).length;
  const site = p.site && data.points.find((q) => q.id === p.site);
  const zone = data.exploration?.zones.find((z) => z.ids.includes(p.id));
  if (!collection && !p.guests && !p.links && !p.condition && !site && !zone)
    return null;
  return (
    <section className="discover">
      {site && (
        <button onClick={() => choose(site)}>К сети · {site.title} →</button>
      )}
      {zone && <small>Зона обогащения · {zone.name}</small>}
      {p.condition && <strong>{p.condition}</strong>}
      {p.links
        ?.filter((l) => l.at === i)
        .map((l) => {
          const q = data.points.find((v) => v.id === l.id)!;
          return (
            <button key={q.id + l.spot} onClick={() => choose(q, l.spot)}>
              {journal.isMarked(q, l.spot) ? "✓ Отмечено" : "○ Не отмечено"} ·{" "}
              {q.title}{" "}
              {q.spots[l.spot].step ? "· этап " + q.spots[l.spot].step : ""} →
            </button>
          );
        })}
      {collection && (
        <>
          <strong>
            {collection.name} · {found}/{group.length}
          </strong>
          <progress value={found} max={group.length} />
          <small>
            Передавайте находки в игре, чтобы получать опыт и награды. За сдачу
            предмета +{collection.exp} опыта. На карте отмечаются только
            находки.
          </small>
          <details>
            <summary>Уровни и награды</summary>
            {collection.levels.map((l) => (
              <div key={l.level}>
                <b>
                  Ур. {l.level} · {l.exp} опыта
                </b>
                <br />
                {l.rewards.join(" · ")}
              </div>
            ))}
          </details>
        </>
      )}
      {Object.entries(p.guests ?? {})
        .sort(([a], [b]) => Number(b === person) - Number(a === person))
        .map(([k, g]) => (
          <details key={k} open={k === person}>
            <summary>{g.name}</summary>
            <small>
              {[
                g.first && "Первая встреча №" + g.first,
                g.repeat && "Повторная №" + g.repeat,
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
            {data.points
              .filter((q) => q.id !== p.id && q.guests?.[k])
              .map((q) => (
                <button key={q.id} onClick={() => choose(q)}>
                  {q.title} →
                </button>
              ))}
          </details>
        ))}
    </section>
  );
}
