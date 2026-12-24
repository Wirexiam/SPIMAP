import { useRef } from "react";
import { Check, ChevronRight, Download, Upload } from "lucide-react";
import { motion } from "motion/react";
import { kinds, layers, type Place } from "./data";
import type { Journal } from "./progress";

function action(p: Place) {
  switch (p.kind) {
    case "resource":
      return ["Отметить сбор", "Собрано"];
    case "chest":
      return p.title.toLowerCase().includes("почтов")
        ? ["Проверить ящик", "Проверено"]
        : ["Отметить открытие", "Открыто"];
    case "parcel":
    case "document":
    case "object":
      return ["Отметить находку", "Найдено"];
    case "quest":
    case "poi":
      return ["Отметить выполненным", "Выполнено"];
    case "teleport":
    case "save":
      return ["Отметить активацию", "Активировано"];
    default:
      return ["Отметить посещение", "Отмечено"];
  }
}

export function Controls({
  p,
  i,
  journal,
  choose,
}: {
  p: Place;
  i: number;
  journal: Journal;
  choose: (p: Place, n: number) => void;
}) {
  const { stats, isMarked, toggle } = journal;
  const { count, complete } = stats.get(p.id)!;
  const single = p.spots.length === 1;
  const step = p.spots[i].step;
  const group = step
    ? p.spots.flatMap((s, n) => (s.step === step ? [n] : []))
    : [];
  const multi = group.length > 1;
  const checked = isMarked(p, i);
  const label = single
    ? action(p)[Number(checked)]
    : step && !multi
      ? checked
        ? "Этап пройден"
        : "Отметить этап"
      : checked
        ? "Цель найдена"
        : "Отметить цель";
  const next = p.spots
    .map((_, n) => (i + 1 + n) % p.spots.length)
    .find((n) => n !== i && !isMarked(p, n));
  return (
    <section className="tracking" aria-label="Прогресс карточки">
      {!single && (
        <div className="meter">
          <div>
            <motion.div
              initial={false}
              animate={{ width: (100 * count) / p.spots.length + "%" }}
            />
          </div>
          <span aria-live="polite">
            {count} из {p.spots.length} целей
          </span>
        </div>
      )}
      <div className="row">
        <button
          className="mark-goal"
          aria-pressed={checked}
          onClick={() => toggle(p, [i])}
        >
          <span>{checked && <Check size={16} />}</span>
          {label}
        </button>
        {next !== undefined && (
          <button
            className="resume"
            aria-label="Следующая неотмеченная цель"
            onClick={() => choose(p, next)}
          >
            Дальше
            <ChevronRight size={16} />
          </button>
        )}
      </div>
      {!single && (
        <div className="row batch">
          {multi && group.length < p.spots.length && (
            <button
              aria-pressed={group.every((n) => isMarked(p, n))}
              onClick={() => toggle(p, group)}
            >
              {group.every((n) => isMarked(p, n))
                ? "Снять отметки этапа"
                : "Весь этап " + step}
            </button>
          )}
          <button
            aria-pressed={complete}
            aria-label="Отметить как пройденное"
            onClick={() => toggle(p)}
          >
            {complete ? "Снять все отметки" : "Отметить все цели"}
          </button>
        </div>
      )}
    </section>
  );
}

export type Section = "saved" | "partial" | "done";
export function MyPlaces({
  journal,
  points,
  section,
  select,
  filter,
  setFilter,
}: {
  journal: Journal;
  points: Place[];
  section: Section;
  select: (s: Section) => void;
  filter: string;
  setFilter: (s: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const { stats, saved } = journal;
  const totals = { saved: 0, partial: 0, done: 0 };
  const present = new Set<string>();
  for (const p of points) {
    const status = stats.get(p.id)!;
    if (saved.has(p.id)) totals.saved++;
    if (!p.legacy && status.count)
      totals[status.complete ? "done" : "partial"]++;
    if (inSection(p, section, journal)) present.add(p.kind);
  }
  return (
    <div className="journal">
      <div className="journal-tabs">
        {(
          [
            ["saved", "Закладки"],
            ["partial", "В процессе"],
            ["done", "Готово"],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            aria-pressed={v === section}
            onClick={() => {
              select(v);
              setFilter("");
            }}
          >
            {label}
            <b>{totals[v]}</b>
          </button>
        ))}
      </div>
      <div className="row">
        <select
          aria-label="Тип в моих местах"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">Все типы</option>
          {kinds
            .filter((k) => present.has(k) || k === filter)
            .map((k) => (
              <option key={k} value={k}>
                {layers[k].name}
              </option>
            ))}
        </select>
        <button
          onClick={journal.download}
          title="Скачать прогресс и закладки"
          aria-label="Скачать прогресс и закладки"
        >
          <Download size={18} />
        </button>
        <button
          onClick={() => input.current?.click()}
          title="Загрузить копию"
          aria-label="Загрузить копию"
        >
          <Upload size={18} />
        </button>
        <input
          hidden
          ref={input}
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void journal.restore(file);
          }}
        />
      </div>
      <small>На этом устройстве · Перенос через файл</small>
    </div>
  );
}
export function inSection(p: Place, section: Section, journal: Journal) {
  if (section === "saved") return journal.saved.has(p.id);
  const status = journal.stats.get(p.id)!;
  return (
    !p.legacy && status.count > 0 && status.complete === (section === "done")
  );
}
