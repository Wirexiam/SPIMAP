import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  Map as MapIcon,
  ChevronDown,
  ChevronRight,
  Building2,
  Waves,
  Globe2,
  X,
  ArrowUpLeft,
  Search,
  Check,
  Link2,
} from "lucide-react";
import { norm, type Plan, type Place } from "./data";

type Props = {
  plans: Plan[];
  places: Place[];
  current?: Plan;
  visit: (plan?: Plan) => void;
  parent: () => void;
  share: () => void;
};

export function Navigator({
  plans,
  places,
  current,
  visit,
  parent,
  share,
}: Props) {
  const [group, select] = useState("");
  const [query, filter] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, show] = useState(false);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);
  function go(p?: Plan) {
    show(false);
    visit(p);
  }
  const siblings = plans
    .filter((p) => p.parent === current?.parent)
    .sort((a, b) => a.level.localeCompare(b.level, "ru", { numeric: true }));
  const groups = places.filter((p) => plans.some((f) => f.parent === p.id));
  const label = (p: Plan) =>
    p.level.replace("Этаж ", "").replace("Уровень ", "");
  return (
    <>
      <nav className="atlas-nav" aria-label="Выбор карты">
        {current && (
          <button
            aria-label="Показать на поверхности"
            title="На поверхность"
            onClick={parent}
          >
            <ArrowUpLeft />
          </button>
        )}
        <button
          className="choose-map"
          aria-haspopup="dialog"
          aria-label="Выбрать карту"
          onClick={() => {
            filter("");
            select("");
            show(true);
          }}
        >
          <MapIcon size={18} />
          <span>
            {current?.title || "Открытый мир"}
            {current && siblings.length === 1 && <small>{current.level}</small>}
          </span>
          <ChevronDown size={16} />
        </button>
        {current && (
          <button aria-label="Ссылка на план" onClick={share}>
            <Link2 size={18} />
          </button>
        )}
      </nav>
      {siblings.length > 1 && (
        <div className="levels" aria-label="Уровни">
          <span>
            {current?.level.startsWith("Уровень") ? "Уровень" : "Этаж"}
          </span>
          {siblings.map((p) => (
            <button
              key={p.id}
              aria-label={p.level}
              aria-pressed={p === current}
              onClick={() => go(p)}
            >
              {p === current && (
                <motion.span layoutId="active-floor" className="active-floor" />
              )}
              <b>{label(p)}</b>
            </button>
          ))}
        </div>
      )}
      <dialog
        ref={dialog}
        className="picker"
        aria-label="Карты и планы"
        onClose={() => show(false)}
        onClick={(e) => {
          if (e.target === dialog.current) show(false);
        }}
      >
        {open && (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className="row">
              <h2>Карты и планы</h2>
              <button
                aria-label="Закрыть выбор карты"
                onClick={() => show(false)}
              >
                <X />
              </button>
            </div>
            <label className="search">
              <Search size={18} />
              <input
                aria-label="Найти план"
                value={query}
                onChange={(e) => filter(e.target.value)}
                placeholder="Название или район"
              />
            </label>
            <div className="quick">
              {[
                ["", "Все"],
                ["building", "Здания"],
                ["sewer", "Канализация"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  aria-pressed={group === value}
                  onClick={() => select(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="scroll" key={group + query}>
              <button className="row result surface-row" onClick={() => go()}>
                <Globe2 />
                <span className="title">Открытый мир</span>
                {!current ? <Check /> : <ChevronRight />}
              </button>
              {["building", "sewer"].map((kind) => {
                if (group && kind !== group) return null;
                const list = groups
                  .filter(
                    (g) =>
                      g.kind === kind &&
                      norm(g.title + " " + g.area).includes(norm(query)),
                  )
                  .sort((a, b) => a.title.localeCompare(b.title, "ru"));
                const Icon = kind === "building" ? Building2 : Waves;
                return list.length ? (
                  <div key={kind}>
                    <h3>
                      {kind === "building" ? "Здания" : "Канализация"} ·{" "}
                      {list.length}
                    </h3>
                    {list.map((g) => {
                      const floors = plans
                        .filter((p) => p.parent === g.id)
                        .sort((a, b) =>
                          a.level.localeCompare(b.level, "ru", {
                            numeric: true,
                          }),
                        );
                      return (
                        <div key={g.id} className="row location">
                          <button
                            className="row"
                            onClick={() =>
                              go(
                                floors.find((p) => p.level.endsWith(" 1")) ??
                                  floors[0],
                              )
                            }
                          >
                            <Icon size={20} />
                            <span className="title">
                              {kind === "sewer" ? g.area : g.title}
                              {kind === "building" && <small>{g.area}</small>}
                            </span>
                          </button>
                          {floors.map((p) => (
                            <button
                              className="floor"
                              title={p.level}
                              aria-label={g.title + " · " + p.level}
                              aria-pressed={p === current}
                              key={p.id}
                              onClick={() => go(p)}
                            >
                              {label(p)}
                            </button>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                ) : null;
              })}
              {query &&
                !groups.some(
                  (g) =>
                    (!group || g.kind === group) &&
                    norm(g.title + " " + g.area).includes(norm(query)),
                ) && <p className="empty">По этому запросу планов нет</p>}
            </div>
          </motion.section>
        )}
      </dialog>
    </>
  );
}
