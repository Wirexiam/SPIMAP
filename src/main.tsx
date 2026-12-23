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
const initial: Kind[] = ["quest", "teleport", "landmark"];

function stored() {
  try {
    const items = JSON.parse(localStorage.getItem("atlas.saved") || "[]");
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
  const entries = useMemo(
    () => data.points.map((p) => [p, index(p)] as const),
    [data],
  );
  const counts = useMemo(
    () =>
      Object.fromEntries(
        kinds.map((k) => [k, data.points.filter((p) => p.kind === k).length]),
      ),
    [data],
  );
  const [saved, setSaved] = useState(stored);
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
  const step =
    active && Number.isInteger(+s) && +s >= 0 && +s < active.spots.length
      ? +s
      : 0;
  function choose(p?: Place, n = 0) {
    const hash = p ? p.id + "~" + n : "";
    if (hash !== selection)
      history.pushState(null, "", hash ? "#" + hash : location.pathname);
    select(hash);
    setExpanded(false);
    setInfo(false);
  }
  useEffect(() => {
    const change = () => {
      select(location.hash.slice(1));
      setExpanded(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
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
  }, [tab, query, enabled]);
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => setMessage(""), 2600);
      return () => clearTimeout(t);
    }
  }, [message]);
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
            : (!scoped && query.trim()) || enabled.includes(p.kind)) &&
          words.every((w) => line.includes(w)),
      )
      .map(([p]) => p)
      .sort(
        (a, b) =>
          Number(norm(b.title).startsWith(norm(query))) -
            Number(norm(a.title).startsWith(norm(query))) ||
          a.title.localeCompare(b.title, "ru"),
      );
  }, [entries, query, enabled, saved, tab, scoped]);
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
  const link = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      setMessage("Ссылка скопирована");
    } catch {
      window.prompt("Ссылка на точку", location.href);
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
            "Показывать на карте"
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
        {filters ? (
          <button onClick={() => setEnabled(enabled.length ? [] : kinds)}>
            {enabled.length ? <EyeOff /> : <Eye />}
            {enabled.length ? "Скрыть все" : "Показать все"}
          </button>
        ) : (
          <span>{visible.length}</span>
        )}
      </div>
      <div className="scroll" key={tab + filters}>
        {filters ? (
          kinds.map((k) => (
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
                <small>{counts[k]}</small>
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
                  {p.title}
                  <small>
                    {p.area || layers[p.kind].name} · №{p.id.split("-").pop()}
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
        "app " + (expanded ? "expanded " : "") + (active ? "detail" : "")
      }
    >
      <Suspense
        fallback={<div className="loading world">Открываем карту…</div>}
      >
        <MapView
          data={data}
          base={base}
          visible={visible}
          active={active}
          step={step}
          choose={(p) => {
            if (p || active) choose(p);
            else setExpanded(false);
          }}
        />
      </Suspense>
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
              {filters ? "Слои карты" : "Результаты"}
              <small>{visible.length}</small>
              {expanded ? <ChevronDown /> : <ChevronUp />}
            </button>
          )}
          <AnimatePresence mode="wait" initial={false}>
            {active && spot ? (
              <motion.div
                key={active.id}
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
                  <button aria-label="Скопировать ссылку" onClick={link}>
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
                <h2>{active.title}</h2>
                {active.area && (
                  <p className="area">
                    <MapPin size={15} />
                    {active.area}
                  </p>
                )}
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
                {active.text && <p className="copy">{active.text}</p>}
                {active.related?.map((i) => {
                  const target = byId.get(i);
                  return (
                    target && (
                      <button
                        key={i}
                        className="row result"
                        onClick={() => {
                          const match =
                            active.kind === "npc"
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
            {visible.length.toLocaleString("ru")} на карте
          </span>
          <button
            onClick={() => {
              setEnabled(initial);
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
              Неофициальная карта открытого мира Silver Palace. Выберите слой
              или найдите задание по названию и тексту цели. Цифры на карте
              объединяют соседние метки.
            </p>
            <p>
              Встречи с NPC зависят от хода задания. Часть меток основана только
              на ссылке навигации. Положение маркеров и доступность объектов
              могут отличаться в вашей версии игры. Закладки хранятся на этом
              устройстве.
            </p>
            <small>
              Редакция {revision.slice(0, 8)} · {data.points.length} записей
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
