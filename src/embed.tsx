import { useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Search,
  List,
  Map as Atlas,
  ChevronRight,
  Target,
  X,
  SlidersHorizontal,
} from "lucide-react";
import {
  index,
  norm,
  kinds,
  layers,
  load,
  type Place,
  type Plan,
} from "./data";
import { People } from "./Explore";
import { Filter } from "./Filter";
import { useDistrict, belongs } from "./districts";
import { MapView } from "./Map";
import "@fontsource/manrope/cyrillic-500.css";
import "@fontsource/manrope/latin-500.css";
import "@fontsource/manrope/cyrillic-700.css";
import "@fontsource/manrope/latin-700.css";
import "./style.css";
import "./embed.css";

const origin = "https://id.velnpay.ru";
const mode = new URLSearchParams(location.search).get("mode");
const nonce = location.hash.slice(1);
const root = createRoot(document.getElementById("root")!);
type Pointer = { id: string; spot: number; map: string; floor: string };
type Hit = { place: Place; spot: number };
type Bundle = Awaited<ReturnType<typeof load>>;
type Context = {
  tab: "map" | "saved" | "recent" | "preview";
  saved?: string[];
  recent?: Pointer[];
  point?: Pointer;
};
function tell(type: string, point?: Pointer) {
  window.parent.postMessage(
    { protocol: "spimap.1", nonce, type, point },
    origin,
  );
}
function pointer(hit: Hit, plan?: Plan): Pointer {
  return {
    id: hit.place.id,
    spot: hit.spot,
    map: plan?.parent ?? "world",
    floor: plan?.id ?? "surface",
  };
}
function valid(value: unknown): value is Pointer {
  if (!value || typeof value !== "object") return false;
  const p = value as Pointer;
  return (
    typeof p.id === "string" &&
    /^[a-z0-9-]{1,120}$/.test(p.id) &&
    Number.isSafeInteger(p.spot) &&
    p.spot >= 0 &&
    typeof p.map === "string" &&
    typeof p.floor === "string"
  );
}
function status(text: string) {
  root.render(
    <div className="loading" role="status">
      {text}
    </div>,
  );
}
function start() {
  if (
    window.parent === window ||
    (mode !== "picker" && mode !== "preview") ||
    !/^[a-f0-9-]{36}$/.test(nonce)
  ) {
    status("Откройте карту из сообщения VelnID");
    return;
  }
  status("Загружаем карту…");
  const world = load().catch(() => null);
  function receive(e: MessageEvent) {
    const cmd = e.data;
    if (
      e.origin !== origin ||
      e.source !== window.parent ||
      cmd?.protocol !== "spimap.1" ||
      cmd.nonce !== nonce ||
      cmd.type !== "init"
    )
      return;
    const payload: Context = cmd.payload;
    if (
      !payload ||
      (mode === "preview"
        ? payload.tab !== "preview" || !valid(payload.point)
        : !["map", "saved", "recent"].includes(payload.tab))
    )
      return;
    if (
      payload.tab === "recent" &&
      (!Array.isArray(payload.recent) ||
        payload.recent.length > 24 ||
        !payload.recent.every(valid))
    )
      return;
    if (
      payload.tab === "saved" &&
      (!Array.isArray(payload.saved) ||
        payload.saved.length > 15000 ||
        !payload.saved.every(
          (k) => typeof k === "string" && /^[a-z0-9-]{1,120}$/.test(k),
        ))
    )
      return;
    window.removeEventListener("message", receive);
    void world.then((bundle) => {
      if (!bundle) {
        tell("error");
        status("Не удалось загрузить карту");
        return;
      }
      root.render(<Widget bundle={bundle} context={payload} />);
      tell("loaded");
    });
  }
  window.addEventListener("message", receive);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !e.defaultPrevented) tell("close");
  });
  window.addEventListener("error", () => tell("error"));
  tell("ready");
}
start();

function Widget({ bundle, context }: { bundle: Bundle; context: Context }) {
  const { data, base } = bundle;
  const preview = context.tab === "preview";
  const lookup = useMemo(() => {
    const plans = new Map(data.plans?.map((p) => [p.id, p]));
    const items = new Map(
      data.points.filter((p) => !p.legacy).map((p) => [p.id, p]),
    );
    const resolve = (q: Pointer): Hit[] => {
      const place = items.get(q.id);
      if (!place?.spots[q.spot]) return [];
      const hit = { place, spot: q.spot };
      const ptr = pointer(hit, plans.get(place.map ?? ""));
      return (ptr.map === q.map && ptr.floor === q.floor) ||
        (place.former && q.map === "world" && q.floor === "surface")
        ? [hit]
        : [];
    };
    const buildings = new Map(
      [...plans.values()].map((p) => [p.parent, p.title]),
    );
    const district = (p: Place) =>
      p.map ? items.get(plans.get(p.map)!.parent)?.area : p.area;
    const hits: Hit[] = preview
      ? resolve(context.point!)
      : context.tab === "recent"
        ? context.recent!.flatMap(resolve)
        : context.tab === "saved"
          ? context.saved!.flatMap((id) => {
              const place = items.get(id);
              return place ? [{ place, spot: 0 }] : [];
            })
          : [...items.values()].map((place) => ({ place, spot: 0 }));
    const entries = hits.map((hit) => {
      const plan = plans.get(hit.place.map ?? "");
      return {
        ...hit,
        plan,
        area: district(hit.place),
        search: preview
          ? ""
          : index(hit.place) +
            " " +
            norm([plan?.title, plan?.level, district(hit.place)].join(" ")),
      };
    });
    return { plans, items, entries, buildings };
  }, [data, context, preview]);
  const [active, pick] = useState<Hit | undefined>(
    preview ? lookup.entries[0] : undefined,
  );
  const [query, search] = useState("");
  const {
    district: area,
    districts,
    areaFilter: setArea,
    travel,
    flight,
  } = useDistrict(data);
  const [kind, category] = useState("");
  const [person, setPerson] = useState("");
  const [floor, change] = useState("");
  const [filters, expand] = useState(false);
  const [limit, more] = useState(40);
  const [list, show] = useState(
    context.tab === "saved" || context.tab === "recent",
  );
  const [reset, center] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const plan = lookup.plans.get(active?.place.map ?? floor);
  const floors = [...lookup.plans.values()]
    .filter((p) => p.parent === plan?.parent)
    .sort((a, b) => a.level.localeCompare(b.level, "ru", { numeric: true }));
  const found = useMemo(() => {
    const q = norm(query);
    const words = q.split(" ");
    const res = lookup.entries.filter(
      (e) =>
        (!kind || e.place.kind === kind) &&
        (kind !== "invite" || !person || !!e.place.guests?.[person]) &&
        (!floor || e.place.map === floor) &&
        belongs(e.area, area) &&
        (!q || words.every((word) => e.search.includes(word))),
    );
    if (!q) return res;
    return res
      .map((e) => {
        const i =
          context.tab === "recent"
            ? -1
            : e.place.spots.findIndex((s) =>
                words.every((w) => norm(s.label ?? "").includes(w)),
              );
        const name = norm(e.place.title);
        return {
          ...e,
          spot: i >= 0 ? i : e.spot,
          rank:
            name === q
              ? 0
              : name.startsWith(q)
                ? 1
                : name.includes(q)
                  ? 2
                  : i >= 0
                    ? 3
                    : 4,
        };
      })
      .sort((a, b) => a.rank - b.rank);
  }, [lookup, query, area, kind, floor, context, person]);
  const { visible, stats } = useMemo(() => {
    const places = new Map<string, Place>(),
      stats = new Map<
        string,
        { next: number; count: number; complete: boolean }
      >();
    if (!preview)
      for (const e of found)
        if (e.place.map === plan?.id && !places.has(e.place.id)) {
          places.set(e.place.id, e.place);
          stats.set(e.place.id, { next: e.spot, count: 0, complete: false });
        }
    return { visible: [...places.values()], stats };
  }, [found, plan, preview]);
  function clear() {
    pick(undefined);
    tell("clear");
    more(40);
    box.current?.scrollTo(0, 0);
  }
  function choose(place?: Place, spot = 0) {
    if (preview) return;
    if (!place) {
      clear();
      return;
    }
    const hit = { place, spot };
    pick(hit);
    show(false);
    expand(false);
    tell("select", pointer(hit, lookup.plans.get(place.map ?? "")));
  }
  function visit(id: string) {
    clear();
    change(id);
    show(false);
  }
  function resetAll() {
    setPerson("");
    clear();
    search("");
    if (area) travel("");
    category("");
    change("");
  }
  if (preview && !active)
    return (
      <div className="loading" role="alert">
        Точка недоступна на этом этаже
      </div>
    );
  const empty =
    context.tab === "saved" && !lookup.entries.length
      ? "В этом профиле пока нет закладок с координатами"
      : context.tab === "recent" && !lookup.entries.length
        ? "Здесь появятся точки, открытые или прикреплённые в этой вкладке"
        : "По этим условиям ничего не найдено";
  return (
    <div
      className={
        "embed-shell" +
        (preview ? " is-preview" : "") +
        (list ? " list-open" : "")
      }
    >
      {!preview && (
        <section className="finder">
          <div className="find-head">
            <label>
              <Search size={16} />
              <input
                aria-label="Поиск по карте"
                placeholder="Задание, объект, NPC…"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  clear();
                  show(true);
                }}
                onFocus={() => show(true)}
              />
              {query && (
                <button
                  aria-label="Очистить поиск"
                  onClick={() => {
                    search("");
                    clear();
                  }}
                >
                  <X size={15} />
                </button>
              )}
            </label>
            <button
              aria-label="Фильтры"
              aria-expanded={filters}
              className={filters || area || kind || floor ? "applied" : ""}
              onClick={() => expand(!filters)}
            >
              <SlidersHorizontal size={17} />
            </button>
            <button
              className="switch-view"
              aria-label={list ? "Карта" : "Результаты"}
              onClick={() => {
                show(!list);
                expand(false);
              }}
            >
              {list ? <Atlas size={17} /> : <List size={17} />}
            </button>
          </div>
          <div className={"map-filters" + (filters ? " expanded" : "")}>
            <Filter
              label="Категория"
              all="Все категории"
              value={kind}
              options={kinds.map((k) => ({ value: k, label: layers[k].name }))}
              change={(k) => {
                category(k);
                clear();
              }}
            />
            <Filter
              label="Район"
              all="Все районы"
              value={area}
              options={districts}
              change={(name) => {
                visit("");
                travel(name);
              }}
            />
            {kind === "invite" && (
              <People
                data={data}
                value={person}
                change={(v) => {
                  setPerson(v);
                  clear();
                }}
              />
            )}
            <select
              aria-label="Здание"
              value={plan?.parent ?? ""}
              onChange={(e) => {
                const id = e.target.value;
                if (id && !belongs(lookup.items.get(id)?.area, area))
                  setArea("");
                visit(
                  [...lookup.plans.values()].find((p) => p.parent === id)?.id ??
                    "",
                );
              }}
            >
              <option value="">Все здания</option>
              {[...lookup.buildings].map(([key, title]) => (
                <option value={key} key={key}>
                  {title}
                </option>
              ))}
            </select>
            <select
              disabled={!plan}
              aria-label="Этаж"
              value={plan?.id ?? ""}
              onChange={(e) => visit(e.target.value)}
            >
              <option disabled value="">
                Этаж
              </option>
              {floors.map((f) => (
                <option value={f.id} key={f.id}>
                  {f.level}
                </option>
              ))}
            </select>
            <button className="reset-embed" onClick={resetAll}>
              Сбросить
            </button>
            <button
              className="switch-view"
              onClick={() => {
                expand(false);
                show(true);
              }}
            >
              Найдено · {found.length}
            </button>
          </div>
          <div className="result-caption">
            <span>Найдено · {found.length}</span>
            {(kind || area || floor || query) && (
              <button onClick={resetAll}>Сбросить</button>
            )}
          </div>
          <div className="map-results" ref={box}>
            {!found.length && <p>{empty}</p>}
            {found.slice(0, limit).map(({ place, spot, plan: at }) => {
              const { icon: Icon, color, name } = layers[place.kind];
              return (
                <button
                  key={place.id + "~" + spot}
                  className="hit-row"
                  aria-pressed={active?.place === place && active.spot === spot}
                  onClick={() => choose(place, spot)}
                >
                  <Icon size={18} color={color} />
                  <span>
                    <b>{place.title}</b>
                    <small>
                      {[name, at ? at.title + " · " + at.level : place.area]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                    {(query || place.shape || context.tab === "recent") &&
                      place.spots[spot].label && (
                        <small>{place.spots[spot].label}</small>
                      )}
                  </span>
                  <ChevronRight size={14} />
                </button>
              );
            })}
            {limit < found.length && (
              <button className="more-embed" onClick={() => more(limit + 40)}>
                Ещё результаты
              </button>
            )}
          </div>
        </section>
      )}
      <div className="embed-map">
        <MapView
          key={reset}
          district={area}
          flight={flight}
          compact
          data={data}
          base={base}
          stats={stats}
          marked={false}
          active={active?.place}
          step={active?.spot ?? 0}
          choose={choose}
          plan={plan}
          visible={visible}
        />
        <div className="where">
          {plan
            ? plan.title + " · " + plan.level
            : active?.place.shape
              ? [active.place.area, active.place.spots[0].label]
                  .filter(Boolean)
                  .join(" · ")
              : "Открытый мир"}
        </div>
        {active && (
          <button
            className="recenter"
            aria-label="К выбранной точке"
            onClick={() => center(reset + 1)}
          >
            <Target size={18} />
          </button>
        )}
        {!preview && active && active.place.spots.length > 1 && (
          <select
            className="embed-stage"
            aria-label="Этап или позиция"
            value={active.spot}
            onChange={(e) => choose(active.place, Number(e.target.value))}
          >
            {active.place.spots.map((s, i) => (
              <option value={i} key={i}>
                {i + 1} / {active.place.spots.length} ·{" "}
                {s.label || "Позиция " + (i + 1)}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}
