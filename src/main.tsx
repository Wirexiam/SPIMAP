import { createRoot } from "react-dom/client";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import {
  Search,
  Bookmark,
  Layers3,
  ChevronRight,
  ChevronLeft,
  Check,
  X,
  Link2,
  Share2,
  BookOpen,
  ContactRound,
  ArrowLeft,
  MapPin,
  RotateCcw,
  Eye,
  EyeOff,
  ListFilter,
  Info,
  Send,
  ChevronUp,
  ChevronDown,
  RefreshCw,
} from "lucide-react";
import {
  layers,
  kinds,
  load,
  version,
  index,
  norm,
  type Place,
  type Kind,
} from "./data";
import { Filter } from "./Filter";
import { useDistrict, belongs } from "./districts";
import { Navigator } from "./Navigator";
import type { Plan } from "./data";
import { useJournal } from "./progress";
import { Controls, MyPlaces, inSection, type Section } from "./Journal";
import { Desk, findCases } from "./Desk";
import mark from "../mark.svg";
import { lazy, Suspense } from "react";
const MapView = lazy(() =>
  import("./Map").then((m) => ({ default: m.MapView })),
);
import "@fontsource/manrope/cyrillic-500.css";
import "@fontsource/manrope/latin-500.css";
import "@fontsource/manrope/cyrillic-700.css";
import "@fontsource/manrope/latin-700.css";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/cormorant-garamond/cyrillic-600.css";
import "./style.css";

const root = createRoot(document.getElementById("root")!);
import { Details, Coverage, People } from "./Explore";
const fallback: Kind[] = ["quest", "teleport", "landmark", "building", "sewer"];

function Badge({ kind }: { kind: Kind }) {
  const { color, icon: Icon } = layers[kind];
  return (
    <span className="badge" style={{ "--tint": color } as CSSProperties}>
      <Icon size={18} />
    </span>
  );
}
function TelegramLink({ caption = false }: { caption?: boolean }) {
  const label = "Новости и гайды по Silver Palace — VELN в Telegram";
  return (
    <a
      className={caption ? "telegram telegram-caption" : "telegram"}
      href="https://t.me/velnpaystore"
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
    >
      <Send size={19} aria-hidden="true" />
      {caption && label}
    </a>
  );
}

function App({ data, base, revision }: Awaited<ReturnType<typeof load>>) {
  const byId = useMemo(
    () => new Map(data.points.map((p) => [p.id, p])),
    [data],
  );
  const plans = data.plans ?? [];
  const entries = useMemo(
    () =>
      data.points.map(
        (p) =>
          [
            p,
            index(p) +
              " " +
              norm(plans.find((f) => f.id === p.map)?.level ?? ""),
          ] as const,
      ),
    [data],
  );
  const { district, districts, areaFilter, travel, flight } = useDistrict(data);
  const [category, categoryFilter] = useState("");
  const [message, setMessage] = useState("");
  const journal = useJournal(data.points, setMessage, data.cases);
  const { saved, bookmark, stats, hideDone, hide } = journal;
  const [section, changeSection] = useState<Section>("saved");
  const [myKind, selectKind] = useState("");
  const [subtype, setSubtype] = useState("");
  const initial = useMemo(
    () =>
      data.exploration?.layers.filter((l) => l.initial).map((l) => l.id) ??
      fallback,
    [data],
  );
  const [person, setPerson] = useState("");
  const [zones, setZones] = useState(true);
  const [labels, setLabels] = useState(true);
  const [enabled, setEnabled] = useState(initial);
  const [query, setQuery] = useState("");
  const [scoped, setScoped] = useState(false);
  const [tab, setTab] = useState<"layers" | "list" | "saved">("layers");
  const [limit, setLimit] = useState(60);
  const [expanded, setExpanded] = useState(false);

  const [newData, setNewData] = useState(false);
  const [info, setInfo] = useState(false);
  const [selection, select] = useState(() => location.hash.slice(1));
  const overlay =
    selection === "cases" ||
    selection === "player" ||
    selection.startsWith("case-") ||
    selection.startsWith("point~");
  const mapRoute = overlay
    ? selection.startsWith("point~")
      ? selection.slice(6)
      : (history.state?.mapRoute ?? "")
    : selection;
  const [id, s] = mapRoute.split("~");
  const matches =
    !scoped && query.trim() ? findCases(data.cases ?? [], query) : [];
  function openDesk(route: string) {
    history.pushState({ mapRoute }, "", "#" + route);
    select(route);
  }
  function closeDesk() {
    history.replaceState(
      null,
      "",
      mapRoute ? "#" + mapRoute : location.pathname,
    );
    select(mapRoute);
  }
  const active = byId.get(id);
  const current = plans.find(
    (f) => f.id === (active?.map ?? (id === "map" ? s : undefined)),
  );
  const scope = current?.id;
  const local = useMemo(
    () => data.points.filter((p) => p.map === scope && !p.legacy),
    [data, scope],
  );
  const counts = useMemo(
    () =>
      Object.fromEntries(
        kinds.map((k) => [k, local.filter((p) => p.kind === k).length]),
      ),
    [local],
  );
  const inDistrict = (p: Place) => belongs(p.area, district);
  const categories = useMemo(
    () =>
      [
        ...new Set(
          local
            .filter((p) => p.kind === "quest" || p.kind === "poi")
            .map((p) => p.category)
            .filter((a): a is string => !!a),
        ),
      ].sort((a, b) => a.localeCompare(b, "ru")),
    [local],
  );
  const loot =
    enabled.length === 1 &&
    (data.exploration?.layers.find((l) => l.id === enabled[0])?.filter ??
      ["resource", "object", "chest"].includes(enabled[0]))
      ? enabled[0]
      : undefined;
  const options = useMemo(
    () =>
      loot
        ? [
            ...new Set(
              local
                .filter(
                  (p) =>
                    p.kind === loot && (inDistrict(p) || p.title === subtype),
                )
                .map((p) => p.title),
            ),
          ].sort((a, b) => a.localeCompare(b, "ru"))
        : [],
    [loot, local, district, subtype],
  );
  const typeFilter = options.includes(subtype) ? subtype : "";
  const tally = useMemo(() => {
    const result = new Map<Kind, { finished: number; total: number }>();
    for (const k of kinds) result.set(k, { finished: 0, total: 0 });
    for (const p of local) {
      if (
        !inDistrict(p) ||
        (p.guests && person && !p.guests[person]) ||
        (category && p.category !== category) ||
        (typeFilter && p.kind === loot && p.title !== typeFilter)
      )
        continue;
      const t = result.get(p.kind)!;
      t.total++;
      if (stats.get(p.id)!.complete) t.finished++;
    }
    return result;
  }, [stats, local, district, category, typeFilter, loot, person]);
  const step =
    active && Number.isInteger(+s) && +s >= 0 && +s < active.spots.length
      ? +s
      : 0;
  function choose(
    p?: Place,
    n = p ? stats.get(p.id)!.next : 0,
    plan = current,
  ) {
    const hash = p ? p.id + "~" + n : plan ? "map~" + plan.id : "";
    if (hash !== selection)
      history.pushState(null, "", hash ? "#" + hash : location.pathname);
    select(hash);
    setExpanded(false);
    setInfo(false);
  }
  function reset() {
    setPerson("");
    setSubtype("");
    setQuery("");
    setScoped(false);
    setTab("layers");
    setEnabled(initial);
    areaFilter("");
    categoryFilter("");
  }
  function visit(plan?: Plan) {
    reset();
    if (plan) setEnabled(kinds);
    if (plan) choose(undefined, 0, plan);
    else {
      if (selection) history.pushState(null, "", location.pathname);
      select("");
      setExpanded(false);
    }
  }
  useEffect(() => {
    areaFilter("");
    categoryFilter("");
    setEnabled(scope ? kinds : initial);
  }, [scope]);
  useEffect(() => {
    const change = () => {
      select(location.hash.slice(1));
      setExpanded(false);
    };
    window.addEventListener("popstate", change);
    window.addEventListener("hashchange", change);
    // Адрес мог измениться между первым рендером и подпиской на события.
    change();
    return () => {
      window.removeEventListener("popstate", change);
      window.removeEventListener("hashchange", change);
    };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
        choose();
        setExpanded(false);
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
    };
  }, [selection]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden)
        version()
          .then((v) => setNewData(v !== revision))
          .catch(() => {});
    }, 60000);
    return () => clearInterval(timer);
  }, [revision]);
  useEffect(() => {
    setLimit(60);
  }, [
    tab,
    query,
    enabled,
    scope,
    district,
    category,
    section,
    myKind,
    typeFilter,
  ]);
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => setMessage(""), 2600);
      return () => clearTimeout(t);
    }
  }, [message]);
  const visible = useMemo(() => {
    const term = norm(query);
    const words = term.split(" ").filter(Boolean);
    const hits = entries
      .filter(
        ([p, line]) =>
          (tab === "saved"
            ? inSection(p, section, journal) && (!myKind || myKind === p.kind)
            : !p.legacy &&
              (!hideDone || !stats.get(p.id)!.complete) &&
              ((!scoped && query.trim()) ||
                (p.map === scope &&
                  enabled.includes(p.kind) &&
                  (!p.guests || !person || p.guests[person]) &&
                  (!typeFilter || p.title === typeFilter) &&
                  inDistrict(p) &&
                  (!category || p.category === category)))) &&
          words.every((w) => line.includes(w)),
      )
      .map(([p]) => p);
    if (tab === "layers" && !term) return hits;
    const prefix = new Set(
      term ? hits.filter((p) => norm(p.title).startsWith(term)) : [],
    );
    return hits.sort(
      (a, b) =>
        Number(!!a.legacy) - Number(!!b.legacy) ||
        Number(b.map === scope) - Number(a.map === scope) ||
        Number(prefix.has(b)) - Number(prefix.has(a)) ||
        a.title.localeCompare(b.title, "ru"),
    );
  }, [
    entries,
    person,
    query,
    enabled,
    saved,
    stats,
    myKind,
    section,
    typeFilter,
    hideDone,
    tab,
    scoped,
    scope,
    district,
    category,
  ]);
  const markers = useMemo(
    () =>
      active?.legacy ? [] : visible.filter((p) => p.map === scope && !p.legacy),
    [visible, scope, active?.legacy],
  );
  const floors = plans.filter((f) => f.parent === id);
  const layerKinds = kinds.filter((k) => counts[k]);
  const hasLayers = layerKinds.some((k) => enabled.includes(k));
  const planOnly = !!current && !local.length;
  const filters = tab === "layers" && !query.trim();
  const toggle = (k: Kind) => {
    setSubtype("");
    setEnabled((prev) =>
      prev.includes(k) ? prev.filter((a) => a !== k) : prev.concat(k),
    );
  };
  function changeTab(next: typeof tab) {
    if (next === "saved") {
      changeSection("saved");
      selectKind("");
    }
    setQuery("");
    setScoped(false);
    setTab(next);
    choose();
    setExpanded(true);
  }
  const spot = active?.spots[step];
  const link = async (url = location.href) => {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Ссылка скопирована");
    } catch {
      window.prompt("Ссылка на точку", url);
    }
  };
  const list = (
    <>
      <div className="tabs">
        <button
          className={filters ? "on" : ""}
          onClick={() => changeTab("layers")}
        >
          <Layers3 />
          Слои
        </button>
        <button
          className={!filters && tab !== "saved" ? "on" : ""}
          onClick={() => changeTab("list")}
        >
          <ListFilter />
          Список
        </button>
        <button
          className={tab === "saved" ? "on" : ""}
          onClick={() => changeTab("saved")}
        >
          <Bookmark />
          Мои
        </button>
      </div>
      {tab === "saved" ? (
        <MyPlaces
          points={data.points}
          journal={journal}
          section={section}
          select={changeSection}
          filter={myKind}
          setFilter={selectKind}
        />
      ) : (
        <div className="row head">
          <span>
            {filters ? (
              planOnly ? (
                "План без меток"
              ) : (
                "Показывать на карте"
              )
            ) : query ? (
              <button onClick={() => setScoped(!scoped)}>
                <ListFilter />
                {scoped ? "Только выбранные слои" : "Поиск по всем слоям"}
              </button>
            ) : (
              "Видимые метки"
            )}
          </span>
          {filters && !planOnly ? (
            <button onClick={() => setEnabled(hasLayers ? [] : kinds)}>
              {hasLayers ? <EyeOff /> : <Eye />}
              {hasLayers ? "Скрыть все" : "Показать все"}
            </button>
          ) : (
            <span>{visible.length}</span>
          )}
        </div>
      )}
      {filters && !current && districts.length > 1 && (
        <div className="criteria">
          <Filter
            label="Район"
            all="Все районы"
            value={district}
            options={districts}
            change={(name) => {
              travel(name);
              if (matchMedia("(max-width:760px)").matches) setExpanded(false);
            }}
          />
          {categories.length > 0 && (
            <Filter
              label="Категория задания"
              all="Все категории"
              value={category}
              options={categories}
              change={(name) => {
                categoryFilter(name);
                if (name) {
                  setEnabled(["quest", "poi"]);
                  setSubtype("");
                }
              }}
            />
          )}
          {(category || district || person) && (
            <button
              aria-label="Очистить фильтры"
              onClick={() => {
                if (district) travel("");
                setPerson("");
                categoryFilter("");
                setEnabled(initial);
              }}
            >
              <X size={15} />
            </button>
          )}
        </div>
      )}
      {(filters ||
        (tab === "list" &&
          !query &&
          (enabled.includes("invite") || enabled.includes("resource")))) &&
        !current &&
        data.exploration && (
          <div className="extras">
            {enabled.includes("invite") && (
              <People data={data} value={person} change={setPerson} />
            )}
            {filters && !!data.exploration.labels.length && (
              <label>
                <input
                  type="checkbox"
                  checked={labels}
                  onChange={() => setLabels(!labels)}
                />
                Подписи
              </label>
            )}
            {!!data.exploration.zones.length &&
              enabled.includes("resource") && (
                <label>
                  <input
                    type="checkbox"
                    checked={zones}
                    onChange={() => setZones(!zones)}
                  />
                  Зоны обогащения
                </label>
              )}
          </div>
        )}
      {tab !== "saved" && !query && options.length > 0 && (
        <div className="subtype">
          <select
            aria-label="Вид находки"
            value={typeFilter}
            onChange={(e) => setSubtype(e.target.value)}
          >
            <option value="">Все виды</option>
            {options.map((title) => (
              <option key={title}>{title}</option>
            ))}
          </select>
        </div>
      )}
      {tab !== "saved" &&
        (hideDone || local.some((p) => stats.get(p.id)!.complete)) &&
        !planOnly && (
          <button
            className="progress"
            aria-pressed={hideDone}
            onClick={() => hide(!hideDone)}
          >
            <Check size={16} />{" "}
            {hideDone ? "Показать отмеченные" : "Скрыть отмеченные"} ·{" "}
            {local.filter((p) => stats.get(p.id)!.complete).length}
          </button>
        )}
      <div
        className="scroll"
        key={tab + filters + scope + query + section + myKind + typeFilter}
      >
        {matches.length > 0 && tab !== "saved" && (
          <button
            className="case-hit"
            onClick={() =>
              openDesk(matches.length === 1 ? matches[0].id : "cases")
            }
          >
            <BookOpen size={19} />
            <span>
              {matches.length === 1
                ? matches[0].title
                : "Симуляция дел · " + matches.length}
              <small>
                {matches.length === 1
                  ? matches[0].observed
                    ? "Событие симуляции"
                    : "Из текстов клиента · доступность неизвестна"
                  : "Показать события по запросу"}
              </small>
            </span>
            <ChevronRight size={17} />
          </button>
        )}
        {filters && current && (
          <div className="intro">
            <h2>{current.title}</h2>
            <p>{current.level}</p>
            {planOnly && (
              <p className="fine">
                Показан план этажа. Для этого уровня нет меток с подтверждённой
                привязкой.
              </p>
            )}
            <button onClick={() => choose(byId.get(current.parent))}>
              <ArrowLeft size={16} />К месту на поверхности
            </button>
          </div>
        )}
        {filters ? (
          layerKinds.map((k) => (
            <div
              key={k}
              className={"layer " + (enabled.includes(k) ? "enabled" : "")}
            >
              <button
                className="row"
                aria-pressed={enabled.includes(k)}
                onClick={() => toggle(k)}
              >
                <Badge kind={k} />
                <span className="title">{layers[k].name}</span>
                <small
                  title="Отмечено из доступных"
                  style={
                    tally.get(k)!.finished ? { color: "#a6f2d0" } : undefined
                  }
                >
                  {tally.get(k)!.finished + "/"}
                  {tally.get(k)!.total}
                </small>
                <span className="tick">
                  {enabled.includes(k) && (
                    <motion.span
                      style={{ display: "flex" }}
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                    >
                      <Check size={14} />
                    </motion.span>
                  )}
                </span>
              </button>
              <button
                className="only"
                aria-label={"Открыть список: " + layers[k].name}
                onClick={() => {
                  setSubtype("");
                  if (!tally.get(k)!.total || (k !== "quest" && k !== "poi"))
                    categoryFilter("");
                  setEnabled([k]);
                  changeTab("list");
                }}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          ))
        ) : visible.length ? (
          <>
            {visible.slice(0, limit).map((p) => (
              <button
                key={p.id}
                className="row result"
                onClick={() => {
                  const match =
                    query.trim() &&
                    p.spots.findIndex((s) =>
                      norm(s.label || "").includes(norm(query)),
                    );
                  choose(
                    p,
                    typeof match === "number" && match >= 0 ? match : undefined,
                  );
                }}
              >
                <Badge kind={p.kind} />
                <span className="title">
                  {stats.get(p.id)!.complete ? "✓ " : ""}
                  {p.title}
                  {!p.legacy &&
                    !!stats.get(p.id)!.count &&
                    p.spots.length > 1 && (
                      <b className="part">
                        {stats.get(p.id)!.count}/{p.spots.length}
                      </b>
                    )}
                  <small>
                    {p.legacy
                      ? "Архив · "
                      : p.map
                        ? plans.find((f) => f.id === p.map)?.level + " · "
                        : ""}
                    {p.shape && p.spots[0].label
                      ? p.shape === "network"
                        ? "Под землёй · "
                        : p.shape === "district"
                          ? "Район · "
                          : p.shape === "range"
                            ? "Зона · "
                            : ""
                      : ""}
                    {p.area || p.category || layers[p.kind].name} · №
                    {p.id.split("-").pop()}
                  </small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
            {visible.length > limit && (
              <button className="more" onClick={() => setLimit(limit + 80)}>
                Показать ещё
              </button>
            )}
          </>
        ) : matches.length && tab !== "saved" ? null : (
          <div className="empty">
            <MapPin />
            {tab === "saved" && !query
              ? myKind
                ? "В этом разделе нет мест выбранного типа."
                : section === "saved"
                  ? "Добавьте место в закладки, чтобы вернуться к нему позже."
                  : section === "partial"
                    ? "Здесь появятся задания и места с частично отмеченными целями."
                    : "Здесь появятся пройденные задания и собранные находки."
              : "Метки не найдены. Проверьте запрос или выберите другие слои."}
          </div>
        )}
      </div>
    </>
  );
  return (
    <div
      className={
        "app " +
        (expanded ? "expanded " : "") +
        (active ? "detail " : "") +
        (current ? "inside " : "") +
        (planOnly ? "plan-only" : "")
      }
    >
      <Suspense
        fallback={<div className="loading world">Открываем карту…</div>}
      >
        <MapView
          key={scope || "surface"}
          district={district}
          flight={flight}
          plan={current}
          data={data}
          base={base}
          visible={markers}
          zones={zones}
          labels={labels}
          stats={stats}
          marked={!!active && journal.isMarked(active, step)}
          active={active}
          step={step}
          choose={(p, n) => {
            if (p || active) choose(p, n);
            else setExpanded(false);
          }}
        />
      </Suspense>
      {plans.length > 0 && (
        <Navigator
          plans={plans}
          current={current}
          places={data.points}
          visit={visit}
          parent={() => {
            reset();
            if (current) choose(byId.get(current.parent));
          }}
          share={() => link(location.href.split("#")[0] + "#map~" + scope)}
        />
      )}
      <aside>
        <header>
          <img src={mark} alt="" width="50" height="50" />
          <div>
            <h1>Silver Palace</h1>
            <p>Интерактивная карта</p>
          </div>
          <TelegramLink />
          <button aria-label="О карте" onClick={() => setInfo(true)}>
            <Info size={18} />
          </button>
        </header>
        <label className="search">
          <Search size={19} />
          <input
            aria-label="Поиск по карте"
            value={query}
            placeholder="Задание, место, NPC или дело"
            onFocus={() => {
              if (active) choose();
              setExpanded(true);
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!e.target.value) setScoped(false);
              if (tab === "saved") setTab("list");
              setExpanded(true);
            }}
          />
          {query && (
            <button
              aria-label="Очистить"
              onClick={() => {
                setQuery("");
                setScoped(false);
              }}
            >
              <X size={18} />
            </button>
          )}
        </label>
        <div className="sheet">
          {!active && (
            <div className="sheet-actions">
              <button
                className="handle row"
                onClick={() => setExpanded(!expanded)}
              >
                <Layers3 size={18} />
                {filters
                  ? planOnly
                    ? "План этажа"
                    : district || "Слои карты"
                  : "Результаты"}
                <small>
                  {planOnly && filters ? "Без меток" : visible.length}
                </small>
                {expanded ? <ChevronDown /> : <ChevronUp />}
              </button>
              <TelegramLink />
            </div>
          )}
          {!active && (
            <div className="desk-links">
              {!!data.cases?.length && (
                <button onClick={() => openDesk("cases")}>
                  <BookOpen size={17} />
                  Симуляция дел{matches.length > 0 && <b>{matches.length}</b>}
                </button>
              )}
              <button
                aria-label="Моя карточка"
                title={journal.cloud.card?.nickname}
                onClick={() => openDesk("player")}
              >
                <ContactRound size={17} />
                {journal.cloud.card ? (
                  <span className="active-profile">
                    {journal.cloud.card.nickname}
                  </span>
                ) : (
                  "Моя карточка"
                )}
              </button>
            </div>
          )}
          <AnimatePresence mode="wait" initial={false}>
            {active && spot ? (
              <motion.div
                key={active.id + "~" + step}
                className="card scroll"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <div className="row actions">
                  <button
                    onClick={() => {
                      choose();
                      setExpanded(true);
                    }}
                  >
                    <ArrowLeft />
                    Назад
                  </button>
                  <button
                    aria-label="Поделиться точкой"
                    onClick={() => openDesk("point~" + active.id + "~" + step)}
                  >
                    <Share2 />
                  </button>
                  <button
                    aria-label="Скопировать ссылку"
                    onClick={() => link()}
                  >
                    <Link2 />
                  </button>
                  <button
                    aria-pressed={saved.has(id)}
                    aria-label="В закладки"
                    onClick={() => bookmark(active)}
                  >
                    <Bookmark fill={saved.has(id) ? "currentColor" : "none"} />
                  </button>
                  <button aria-label="Закрыть" onClick={() => choose()}>
                    <X />
                  </button>
                </div>
                <div className="row type">
                  <Badge kind={active.kind} />
                  {layers[active.kind].name}
                  <small>№{active.id.split("-").pop()}</small>
                </div>
                {active.legacy && (
                  <p className="warning">
                    Архивная запись. Доступность или привязка не подтверждена.
                    {!active.shape && "Старая позиция показана отдельно."}
                  </p>
                )}
                <h2>{active.title}</h2>
                {active.category && (
                  <p className="category">{active.category}</p>
                )}
                {active.area && (
                  <p className="area">
                    <MapPin size={15} />
                    {active.area}
                  </p>
                )}
                {!active.legacy && active.spots.length === 1 && (
                  <Controls
                    p={active}
                    i={step}
                    journal={journal}
                    choose={choose}
                  />
                )}
                <Details
                  data={data}
                  p={active}
                  i={step}
                  person={person}
                  journal={journal}
                  choose={choose}
                />
                {!!floors.length && (
                  <div className="open-plan">
                    <strong>Открыть план</strong>
                    {floors.map((f) => (
                      <button key={f.id} onClick={() => visit(f)}>
                        <Layers3 size={16} />
                        {f.level}
                        <ChevronRight size={16} />
                      </button>
                    ))}
                  </div>
                )}
                {!floors.length &&
                  (active.spots.length > 1 || spot.step || spot.label) && (
                    <div className="step">
                      <div className="row">
                        <strong>
                          {spot.step ? "Этап " + spot.step : "Точка на карте"}
                        </strong>
                        {active.spots.length > 1 && (
                          <>
                            <button
                              aria-label="Предыдущая точка"
                              disabled={!step}
                              onClick={() => choose(active, step - 1)}
                            >
                              <ChevronLeft />
                            </button>
                            <small>
                              {step + 1} / {active.spots.length}
                            </small>
                            <button
                              aria-label="Следующая точка"
                              disabled={step + 1 >= active.spots.length}
                              onClick={() => choose(active, step + 1)}
                            >
                              <ChevronRight />
                            </button>
                          </>
                        )}
                      </div>
                      {spot.label && <p>{spot.label}</p>}
                      {!active.legacy && active.spots.length > 1 && (
                        <Controls
                          p={active}
                          i={step}
                          journal={journal}
                          choose={choose}
                        />
                      )}
                      {active.spots.length > 2 && (
                        <select
                          aria-label="Перейти к точке"
                          value={step}
                          onChange={(e) =>
                            choose(active, Number(e.target.value))
                          }
                        >
                          {active.spots.map((v, n) => (
                            <option key={n} value={n}>
                              {journal.isMarked(active, n) ? "✓ " : ""}
                              {v.step
                                ? "Этап " + v.step + " · "
                                : "Точка " + (n + 1)}
                              {v.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                {active.related
                  ?.slice()
                  .sort(
                    (a, b) =>
                      Number(byId.get(b)?.map !== scope) -
                      Number(byId.get(a)?.map !== scope),
                  )
                  .map((i) => {
                    const target = byId.get(i);
                    return (
                      target && (
                        <button
                          key={i}
                          className="row result"
                          onClick={() => {
                            const match =
                              target.map !== active.map && spot.step
                                ? target.spots.findIndex(
                                    (v) =>
                                      v.step === spot.step &&
                                      v.label === spot.label,
                                  )
                                : active.kind === "npc" ||
                                    active.kind === "navigation"
                                  ? target.spots.findIndex(
                                      (v) =>
                                        v.step === spot.step &&
                                        v.x === spot.x &&
                                        v.y === spot.y,
                                    )
                                  : 0;
                            choose(target, match >= 0 ? match : undefined);
                          }}
                        >
                          <Badge kind={target.kind} />
                          <span className="title">
                            {target.title}
                            <small>
                              {active.linkLabels?.[i] ||
                                "Связано · " + layers[target.kind].name}
                            </small>
                          </span>
                          <ChevronRight />
                        </button>
                      )
                    );
                  })}
                {active.text && <p className="copy">{active.text}</p>}
                {spot.step && (
                  <p className="fine">
                    Метка указывает на цель этапа. Место получения задания может
                    отличаться.
                  </p>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="layers"
                className="browse"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.13 }}
              >
                {list}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <footer>
          <span>
            <i />
            {markers.length.toLocaleString("ru")} на карте
          </span>
          <button
            onClick={() => {
              reset();
              if (district) travel("");
              setPerson("");
              if (current) setEnabled(kinds);
              changeTab("layers");
              setExpanded(false);
            }}
          >
            <RotateCcw />
            Сбросить
          </button>
        </footer>
      </aside>
      {overlay && (
        <Desk
          {...{ data, base, journal, active, step }}
          route={selection}
          initialQuery={matches.length ? query : ""}
          go={openDesk}
          close={closeDesk}
        />
      )}
      {newData && (
        <button className="notice" onClick={() => location.reload()}>
          <RefreshCw size={17} />
          Обновить карту
        </button>
      )}
      {message && (
        <div role="status" className="notice">
          {message}
        </div>
      )}
      {info && (
        <div className="backdrop" onClick={() => setInfo(false)}>
          <div
            className="about"
            role="dialog"
            aria-label="О карте"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              autoFocus
              aria-label="Закрыть"
              onClick={() => setInfo(false)}
            >
              <X />
            </button>
            <h2>О карте</h2>
            <Coverage data={data} />
            <p>
              Неофициальная карта Silver Palace. Нажмите на название карты,
              чтобы открыть здание или канализацию. Стрелка возвращает к месту
              на поверхности. Выберите слой или найдите задание по названию и
              тексту цели. Цифры на карте объединяют соседние метки.
            </p>
            <p>
              Встречи с NPC зависят от хода задания. Часть меток основана только
              на ссылке навигации. Положение маркеров и доступность объектов
              могут отличаться в вашей версии игры. Закладки и отметки о
              прохождении хранятся на этом устройстве. В «Мои» можно скачать
              копию прогресса и объединить её с отметками в другом браузере. На
              карте остаётся первая неотмеченная цель. Указанные этапы
              охватывают только известные позиции этой карты.
            </p>
            <TelegramLink caption />
            <small>
              Редакция {revision.slice(0, 8)} ·{" "}
              {data.points.filter((p) => !p.legacy).length} записей
            </small>
          </div>
        </div>
      )}
    </div>
  );
}
root.render(
  <div className="loading">
    <img src={mark} width="64" alt="" />
    Загружаем карту…
  </div>,
);
load()
  .then((props) =>
    root.render(
      <MotionConfig reducedMotion="user">
        <App {...props} />
      </MotionConfig>,
    ),
  )
  .catch(() =>
    root.render(
      <div className="loading" role="alert">
        Карта временно недоступна
        <button onClick={() => location.reload()}>Повторить</button>
      </div>,
    ),
  );
