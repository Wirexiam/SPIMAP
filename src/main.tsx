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
  ArrowLeft,
  MapPin,
  RotateCcw,
  Eye,
  EyeOff,
  ListFilter,
  Info,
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
import { Navigator } from "./Navigator";
import type { Plan } from "./data";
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
const initial: Kind[] = ["quest", "teleport", "landmark", "building", "sewer"];

function stored(key = "atlas.saved") {
  try {
    const items = JSON.parse(localStorage.getItem(key) || "[]");
    return new Set<string>(Array.isArray(items) ? items : []);
  } catch {
    return new Set<string>();
  }
}
function Badge({ kind }: { kind: Kind }) {
  const { color, icon: Icon } = layers[kind];
  return (
    <span className="badge" style={{ "--tint": color } as CSSProperties}>
      <Icon size={18} />
    </span>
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
  const [district, areaFilter] = useState("");
  const [category, categoryFilter] = useState("");
  const [saved, setSaved] = useState(() => stored());
  const [done, setDone] = useState(() => stored("atlas.done"));
  const [hideDone, hide] = useState(false);
  const [enabled, setEnabled] = useState(initial);
  const [query, setQuery] = useState("");
  const [scoped, setScoped] = useState(false);
  const [tab, setTab] = useState<"layers" | "list" | "saved">("layers");
  const [limit, setLimit] = useState(60);
  const [expanded, setExpanded] = useState(false);
  const [message, setMessage] = useState("");
  const [newData, setNewData] = useState(false);
  const [info, setInfo] = useState(false);
  const [selection, select] = useState(() => location.hash.slice(1));
  const [id, s] = selection.split("~");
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
  const inDistrict = (p: Place) =>
    !district || p.area?.split(",").some((s) => norm(s) === norm(district));
  const districts = useMemo(
    () =>
      [
        ...new Set(
          local
            .map((p) => p.area)
            .filter((a): a is string => !!a && !a.includes(",")),
        ),
      ].sort((a, b) => a.localeCompare(b, "ru")),
    [local],
  );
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
  const step =
    active && Number.isInteger(+s) && +s >= 0 && +s < active.spots.length
      ? +s
      : 0;
  function choose(p?: Place, n = 0, plan = current) {
    const hash = p ? p.id + "~" + n : plan ? "map~" + plan.id : "";
    if (hash !== selection)
      history.pushState(null, "", hash ? "#" + hash : location.pathname);
    select(hash);
    setExpanded(false);
    setInfo(false);
  }
  function reset() {
    hide(false);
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
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
        choose();
        setExpanded(false);
      }
    };
    window.addEventListener("popstate", change);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("popstate", change);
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
  }, [tab, query, enabled, scope, district, category]);
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => setMessage(""), 2600);
      return () => clearTimeout(t);
    }
  }, [message]);
  function markDone(p: Place) {
    const copy = new Set(done);
    if (copy.has(p.id)) copy.delete(p.id);
    else copy.add(p.id);
    setDone(copy);
    try {
      localStorage.setItem("atlas.done", JSON.stringify([...copy]));
    } catch {
      setMessage("Отметки доступны до перезагрузки");
    }
  }
  function bookmark(p: Place) {
    const copy = new Set(saved);
    if (copy.has(p.id)) copy.delete(p.id);
    else copy.add(p.id);
    setSaved(copy);
    try {
      localStorage.setItem("atlas.saved", JSON.stringify([...copy]));
    } catch {
      setMessage("Закладки доступны до перезагрузки");
    }
  }
  const visible = useMemo(() => {
    const words = norm(query).split(" ").filter(Boolean);
    return entries
      .filter(
        ([p, line]) =>
          (tab === "saved"
            ? saved.has(p.id)
            : !p.legacy &&
              (!hideDone || !done.has(p.id)) &&
              ((!scoped && query.trim()) ||
                (p.map === scope &&
                  enabled.includes(p.kind) &&
                  inDistrict(p) &&
                  (!category || p.category === category)))) &&
          words.every((w) => line.includes(w)),
      )
      .map(([p]) => p)
      .sort(
        (a, b) =>
          Number(!!a.legacy) - Number(!!b.legacy) ||
          Number(b.map === scope) - Number(a.map === scope) ||
          Number(norm(b.title).startsWith(norm(query))) -
            Number(norm(a.title).startsWith(norm(query))) ||
          a.title.localeCompare(b.title, "ru"),
      );
  }, [
    entries,
    query,
    enabled,
    saved,
    done,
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
  const toggle = (k: Kind) =>
    setEnabled((prev) =>
      prev.includes(k) ? prev.filter((a) => a !== k) : prev.concat(k),
    );
  function changeTab(next: typeof tab) {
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
      <div className="row head">
        <span>
          {filters ? (
            planOnly ? (
              "План без меток"
            ) : (
              "Показывать на карте"
            )
          ) : query && tab !== "saved" ? (
            <button onClick={() => setScoped(!scoped)}>
              <ListFilter />
              {scoped ? "Только выбранные слои" : "Поиск по всем слоям"}
            </button>
          ) : tab === "saved" ? (
            "Закладки"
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
      {filters && !current && districts.length > 1 && (
        <div className="criteria">
          <select
            aria-label="Район"
            value={district}
            onChange={(e) => areaFilter(e.target.value)}
          >
            <option value="">Все районы</option>
            {districts.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
          {categories.length > 0 && (
            <select
              aria-label="Категория задания"
              value={category}
              onChange={(e) => {
                categoryFilter(e.target.value);
                if (e.target.value) setEnabled(["quest", "poi"]);
              }}
            >
              <option value="">Все категории</option>
              {categories.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          )}
          {(category || district) && (
            <button
              aria-label="Очистить фильтры"
              onClick={() => {
                areaFilter("");
                categoryFilter("");
                setEnabled(initial);
              }}
            >
              <X size={15} />
            </button>
          )}
        </div>
      )}
      {filters && done.size > 0 && !planOnly && (
        <button
          className="progress"
          aria-pressed={hideDone}
          onClick={() => hide(!hideDone)}
        >
          <Check size={16} />{" "}
          {hideDone ? "Показать отмеченные" : "Скрыть отмеченные"} ·{" "}
          {local.filter((p) => done.has(p.id)).length}
        </button>
      )}
      <div className="scroll" key={tab + filters + scope + query}>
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
                <small>
                  {district || category
                    ? local.filter(
                        (p) =>
                          p.kind === k &&
                          inDistrict(p) &&
                          (!category || p.category === category),
                      ).length
                    : counts[k]}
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
                  choose(p, match && match > 0 ? match : 0);
                }}
              >
                <Badge kind={p.kind} />
                <span className="title">
                  {done.has(p.id) ? "✓ " : ""}
                  {p.title}
                  <small>
                    {p.legacy
                      ? "Архив · "
                      : p.map
                        ? plans.find((f) => f.id === p.map)?.level + " · "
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
        ) : (
          <div className="empty">
            <MapPin />
            {tab === "saved" && !query
              ? "Добавьте место в закладки, чтобы вернуться к нему позже."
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
          plan={current}
          data={data}
          base={base}
          visible={markers}
          active={active}
          step={step}
          choose={(p) => {
            if (p || active) choose(p);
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
          <button aria-label="О карте" onClick={() => setInfo(true)}>
            <Info size={18} />
          </button>
        </header>
        <label className="search">
          <Search size={19} />
          <input
            aria-label="Поиск по карте"
            value={query}
            placeholder="Задание, место или NPC"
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
            <button
              className="handle row"
              onClick={() => setExpanded(!expanded)}
            >
              <Layers3 size={18} />
              {filters
                ? planOnly
                  ? "План этажа"
                  : "Слои карты"
                : "Результаты"}
              <small>
                {planOnly && filters ? "Без меток" : visible.length}
              </small>
              {expanded ? <ChevronDown /> : <ChevronUp />}
            </button>
          )}
          <AnimatePresence mode="wait" initial={false}>
            {active && spot ? (
              <motion.div
                key={active.id + step}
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
                  {!active.legacy && (
                    <button
                      aria-label="Отметить как пройденное"
                      title="Отметить как пройденное"
                      aria-pressed={done.has(id)}
                      onClick={() => markDone(active)}
                    >
                      <Check />
                    </button>
                  )}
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
                    Старая позиция показана отдельно.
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
                {!floors.length && (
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
                    {active.spots.length > 2 && (
                      <select
                        aria-label="Перейти к точке"
                        value={step}
                        onChange={(e) => choose(active, Number(e.target.value))}
                      >
                        {active.spots.map((v, n) => (
                          <option key={n} value={n}>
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
                            choose(target, Math.max(0, match));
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
              прохождении хранятся на этом устройстве. Галочка отмечает всю
              карточку.
            </p>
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
