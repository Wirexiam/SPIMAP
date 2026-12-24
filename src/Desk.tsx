import "./account.css";
import { useState, useRef, useEffect } from "react";
import { motion } from "motion/react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  BookOpen,
  Gift,
  ContactRound,
  Search,
  X,
  Link2,
  Share2,
  MapPin,
  MapPinned,
  Eye,
  Compass,
} from "lucide-react";
import { norm, type World, type Simulation, type Place } from "./data";
import { layers } from "./data";
import type { Journal } from "./progress";
import "./desk.css";

type Props = {
  data: World;
  base: string;
  journal: Journal;
  active?: Place;
  step: number;
  route: string;
  initialQuery: string;
  go: (route: string) => void;
  close: () => void;
};

export function findCases(items: Simulation[], q: string) {
  const words = norm(q).split(" ");
  return items.filter((c) => {
    const haystack = norm(
      [
        c.title,
        c.english,
        c.summary,
        ...c.aliases,
        ...c.actions.map((a) => a.label),
        "Симуляция дел Case Simulation Cognito Imprint",
      ].join(" "),
    );
    return words.every((w) => haystack.includes(w));
  });
}

function Sharing({ title, url }: { title: string; url: string }) {
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Ссылка скопирована");
    } catch {
      window.prompt("Скопируйте ссылку", url);
    }
  }
  return (
    <div className="desk-share">
      <button onClick={copy}>
        <Link2 />
        Скопировать ссылку
      </button>
      {typeof navigator.share === "function" && (
        <button
          onClick={async () => {
            try {
              await navigator.share({ title, text: title, url });
            } catch (e) {
              if ((e as Error).name !== "AbortError")
                setStatus("Не удалось поделиться. Скопируйте ссылку.");
            }
          }}
        >
          <Share2 />
          Поделиться
        </button>
      )}
      {status && <small role="status">{status}</small>}
    </div>
  );
}
function Spoiler({ text }: { text: string }) {
  return (
    <details>
      <summary>
        <Eye />
        Последствия
        <ChevronRight />
      </summary>
      <p>{text}</p>
    </details>
  );
}
function EventCard({ item, journal }: { item: Simulation; journal: Journal }) {
  const seen = journal.stats.get(item.id)?.complete;
  return (
    <>
      <div className="desk-tag">
        {item.observed
          ? "Встречено в игре"
          : "По текстам клиента · доступность не подтверждена"}
      </div>
      <h2>{item.title}</h2>
      <small lang="en">{item.english}</small>
      <p className="desk-story">{item.summary}</p>
      <div className="case-guide">
        <Compass />
        <div>
          <b>Как встретить</b>
          <p>
            Откройте Agenda → Case Simulation и используйте Cognito Imprint.
            Событие выбирается случайно. Дополнительные условия и шансы
            неизвестны.
          </p>
        </div>
      </div>
      <h3>Варианты действий</h3>
      {item.actions.map((a, i) => (
        <div className="decision" key={i}>
          <strong>
            <i>{i + 1}</i>
            {a.label}
          </strong>
          {!item.shared && a.outcome && <Spoiler text={a.outcome} />}
        </div>
      ))}
      {item.shared && <Spoiler text={item.shared} />}
      <small>
        Исходы восстановлены по текстам сцены. Они могут отличаться в игре.
      </small>
      <div className="case-loot">
        <Gift />
        <div>
          <b>Награды</b>
          <p>
            {item.reward ??
              "Случайная награда. Состав и количество пока не подтверждены."}
          </p>
        </div>
      </div>
      <button
        className="desk-primary"
        aria-pressed={seen}
        onClick={() => journal.toggle(item)}
      >
        <Check />
        {seen ? "Отмечено как встреченное" : "Отметить как встреченное"}
      </button>
      <Sharing
        title={item.title}
        url={location.origin + location.pathname + "#" + item.id}
      />
    </>
  );
}

const servers = ["Европа", "Америка", "Азия", "HK, MO, TW"];
const profileKey = "spimap.player.v1";
const fields = {
  nickname: "Никнейм",
  level: "Уровень",
  region: "Сервер",
  uid: "UID",
};
const names = Object.keys(fields) as (keyof typeof fields)[];
const blank = { nickname: "", level: "", region: "", uid: "" };
function readProfile() {
  const value = { ...blank };
  try {
    const fields = JSON.parse(localStorage.getItem(profileKey) ?? "{}");
    for (const name of names)
      if (typeof fields[name] === "string")
        value[name] = fields[name].slice(0, 40);
  } catch {}
  return value;
}
function Player({ data, journal, go }: Pick<Props, "data" | "journal" | "go">) {
  const { cloud, guest } = journal;
  const [profile, setProfile] = useState(readProfile);
  const uidValid = /^[A-Za-z0-9_-]{1,40}$/.test(profile.uid);
  const user = cloud.card ?? profile;
  const guestCount = guest.marks.length + guest.saved.length;
  const cloudMarks = new Set(cloud.data?.marks),
    cloudSaved = new Set(cloud.data?.saved);
  const pending =
    guestCount -
    [...guest.marks].filter((k) => cloudMarks.has(k)).length -
    guest.saved.filter((k) => cloudSaved.has(k)).length;

  const [status, setStatus] = useState("");
  function save(clear = false) {
    try {
      if (clear) {
        localStorage.removeItem(profileKey);
        setProfile(blank);
      } else localStorage.setItem(profileKey, JSON.stringify(profile));
      setStatus(
        clear
          ? "Данные игрока удалены. Отметки сохранены."
          : "Сохранено в этом браузере",
      );
    } catch {
      setStatus("Браузер запретил сохранение.");
    }
  }
  const totals = new Map<string, Set<string>>();
  const done = new Set<string>();
  for (const p of data.points) {
    if (p.legacy) continue;
    const group = p.kind;
    const ids = totals.get(group) ?? new Set<string>();
    journal.keys.get(p.id)?.forEach((key, i) => {
      ids.add(key);
      if (journal.isMarked(p, i)) done.add(key);
    });
    totals.set(group, ids);
  }
  const events = data.cases ?? [];
  const count = events.filter((c) => journal.stats.get(c.id)?.complete).length;
  return (
    <>
      <div className="desk-tag">
        Silver Palace · {cloud.card ? "VelnID" : "Гостевой режим"}
      </div>
      <h2>{user.nickname.trim() || "Моя карточка"}</h2>
      <small>
        {[
          user.region,
          user.level !== "" && user.level != null && "Уровень " + user.level,
        ]
          .filter(Boolean)
          .join(" · ") || "Профиль игрока"}
      </small>
      <div className="map-account">
        {!cloud.account ? (
          <button
            className="desk-primary"
            disabled={cloud.busy}
            onClick={() => void cloud.connect()}
          >
            Войти через VelnID
          </button>
        ) : (
          <>
            <label>
              Игровой профиль
              <select
                aria-label="Игровой профиль"
                value={cloud.card?.id ?? ""}
                disabled={cloud.busy}
                onChange={(e) =>
                  void cloud.choose(
                    cloud.account?.profiles.find(
                      (p) => p.id === e.target.value,
                    ),
                  )
                }
              >
                <option value="">Гость · на этом устройстве</option>
                {cloud.account.profiles.map((c, n) => (
                  <option key={c.id} value={c.id}>
                    {n + 1}. {c.nickname} {c.region}
                  </option>
                ))}
              </select>
            </label>
            {cloud.card ? (
              <>
                {pending > 0 && (
                  <>
                    <small>
                      На устройстве есть ещё {pending} отметок и закладок.
                      Гостевой журнал сохранится.
                    </small>
                    <button
                      className="desk-primary"
                      onClick={() => {
                        if (
                          window.confirm(
                            "Добавить гостевые отметки и закладки в профиль «" +
                              cloud.card?.nickname +
                              "»?",
                          )
                        )
                          cloud.merge(guest);
                      }}
                    >
                      Перенести гостевой прогресс
                    </button>
                  </>
                )}
                <button onClick={() => void cloud.sync()}>
                  Синхронизировать сейчас
                </button>
                <a
                  href="https://id.velnpay.ru/account/#games"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Профили и приватность в VelnID ↗
                </a>
              </>
            ) : (
              <small>
                Выберите профиль или заполните данные ниже, чтобы добавить
                новый. Перенос отметок можно подтвердить после выбора.
              </small>
            )}
            <div className="desk-share">
              <button
                disabled={cloud.busy}
                onClick={() => void cloud.connect()}
              >
                Обновить список
              </button>
              <button onClick={() => void cloud.logout()}>
                Выйти из VelnID
              </button>
            </div>
          </>
        )}
        <small role="status">
          {cloud.busy ? "Подключение…" : cloud.status}
        </small>
      </div>
      <h3>Мой прогресс</h3>
      {[...totals.keys()].map((group) => {
        const ids = totals.get(group);
        if (!ids) return null;
        const marked = [...ids].filter((k) => done.has(k)).length;
        return (
          <div className="desk-stat" key={group}>
            <span>{layers[group].name}</span>
            <b>
              {marked} / {ids.size}
            </b>
            <progress value={marked} max={ids.size} />
          </div>
        );
      })}
      {events.length > 0 && (
        <button className="player-events" onClick={() => go("cases")}>
          <BookOpen />
          Встречено событий{" "}
          <b>
            {count} / {events.length}
          </b>
          <ChevronRight />
        </button>
      )}
      <small>
        Считаем отмеченные цели на всех картах. Общую цель здания и улицы
        учитываем один раз.
      </small>
      {!cloud.card && (
        <>
          <h3>Данные игрока</h3>
          <form
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            {names.map((name) => (
              <label key={name}>
                {fields[name]}
                {name === "uid" ? " *" : ""}
                {name === "region" ? (
                  <select
                    value={profile.region}
                    onChange={(e) => {
                      setStatus("");
                      setProfile({ ...profile, region: e.target.value });
                    }}
                  >
                    <option value="">Не выбран</option>
                    {servers.map((server) => (
                      <option key={server}>{server}</option>
                    ))}
                    {profile.region && !servers.includes(profile.region) && (
                      <option value={profile.region}>
                        {profile.region} (ранее)
                      </option>
                    )}
                  </select>
                ) : (
                  <input
                    required={name === "uid"}
                    maxLength={name === "level" ? 4 : 40}
                    inputMode={name === "level" ? "numeric" : "text"}
                    pattern={
                      name === "level"
                        ? "[0-9]+"
                        : name === "uid"
                          ? "[A-Za-z0-9_\\-]+"
                          : undefined
                    }
                    value={profile[name]}
                    onChange={(e) => {
                      setStatus("");
                      setProfile({ ...profile, [name]: e.target.value });
                    }}
                  />
                )}
              </label>
            ))}
            <small>
              UID нужен для сохранения карточки. Он не проверяется в игре и не
              входит в ссылки и копии прогресса. Для профиля VelnID также
              укажите никнейм.
            </small>
            <button disabled={!uidValid} className="desk-primary">
              Сохранить на устройстве
            </button>
            {cloud.account && (
              <button
                type="button"
                className="desk-primary"
                disabled={!profile.nickname.trim() || !uidValid || cloud.busy}
                onClick={() =>
                  void cloud.create(
                    profile.nickname,
                    profile.region,
                    profile.uid,
                    profile.level,
                  )
                }
              >
                Создать закрытый профиль VelnID
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    "Удалить данные игрока из этого браузера? Отметки останутся.",
                  )
                )
                  save(true);
              }}
            >
              Удалить данные игрока
            </button>
            <small role="status">{status}</small>
          </form>
        </>
      )}
    </>
  );
}

// В ссылку попадает только указатель на позицию в публичном наборе.
export function pointAttachment(place: Place, spot: number) {
  return {
    attachment_type: "point" as const,
    version: 1,
    game: "silver-palace",
    id: place.id,
    spot,
    url:
      location.origin + location.pathname + "#point~" + place.id + "~" + spot,
  };
}
function Point({ active, route, step, data, base, close }: Props) {
  const [failed, setFailed] = useState(false);
  if (!active || route !== "point~" + active.id + "~" + step)
    return <p>Точка недоступна в этой версии карты.</p>;
  const point = pointAttachment(active, step);
  const plan = data.plans?.find((f) => f.id === active.map);
  const { x, y, label } = active.spots[step];
  const scale = plan ? 1 : 0.65;
  const size = (plan ?? data).size * scale;
  const tiles = data.tiles.filter(
    (t) =>
      t.map === active.map &&
      (t.x - x) * scale < 300 &&
      (t.x - x) * scale + size > -300 &&
      (t.y - y) * scale < 100 &&
      (t.y - y) * scale + size > -100,
  );
  return (
    <>
      <div className="desk-tag">
        {[
          ...new Set([plan?.title, plan?.level, active.area].filter(Boolean)),
        ].join(" · ") || "Открытый мир"}
      </div>
      <h2>{active.title}</h2>
      {active.spots.length > 1 && (
        <small>
          Точка {step + 1} из {active.spots.length}
        </small>
      )}
      {label && <p>{label}</p>}
      <div className="point-view" data-attachment={point.attachment_type}>
        {active.shape ? (
          active.area || label
        ) : failed ? (
          "Предпросмотр недоступен"
        ) : (
          <>
            {tiles.map((t) => (
              <img
                key={[t.file, t.x, t.y].join("-")}
                src={base + t.file}
                alt=""
                onError={() => setFailed(true)}
                style={{
                  width: size,
                  height: size,
                  left: "calc(50% + " + (t.x - x) * scale + "px)",
                  top: "calc(50% + " + (t.y - y) * scale + "px)",
                }}
              />
            ))}
            <MapPin aria-label="Выбранная точка" />
          </>
        )}
      </div>
      <button className="desk-primary" onClick={close}>
        <MapPinned />
        Открыть на карте
      </button>
      <Sharing
        title={active.title + (label ? " · " + label : "")}
        url={point.url}
      />
      <small>
        По ссылке друг увидит эту область и выбранную точку. Ваши отметки
        останутся у вас.
      </small>
    </>
  );
}

export function Desk(props: Props) {
  const { route, go, close, data, journal } = props;
  const [query, search] = useState(props.initialQuery);
  const [onlySeen, filter] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    ref.current!.scrollTop = 0;
    ref.current!.focus({ preventScroll: true });
  }, [route]);
  const player = route === "player",
    point = route.startsWith("point~"),
    list = route === "cases";
  const title = player
    ? "Моя карточка"
    : point
      ? "Точка на карте"
      : "Симуляция дел";
  const Icon = player ? ContactRound : point ? MapPin : BookOpen;
  const items = data.cases ?? [];
  const item = items.find((c) => c.id === route);
  const results = findCases(items, query).filter(
    (c) => !onlySeen || journal.stats.get(c.id)?.complete,
  );
  const rows = (observed: boolean) =>
    results
      .filter((c) => c.observed === observed)
      .map((c) => (
        <button className="desk-row" key={c.id} onClick={() => go(c.id)}>
          <span>
            <b>{c.title}</b>
            <small lang="en">{c.english}</small>
          </span>
          {journal.stats.get(c.id)?.complete && (
            <Check aria-label="Встречено" />
          )}
          <ChevronRight />
        </button>
      ));
  const known = rows(true),
    unverified = rows(false);
  return (
    <dialog
      className="desk"
      tabIndex={-1}
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="desk-bar">
        {item ? (
          <button
            onClick={() => {
              search("");
              filter(false);
              go("cases");
            }}
          >
            <ArrowLeft />
            Все события
          </button>
        ) : (
          <>
            <Icon />
            {title}
          </>
        )}
        <button aria-label="Закрыть окно" onClick={close}>
          <X />
        </button>
      </div>
      <motion.div
        key={route}
        initial={{ opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16 }}
        className="desk-body"
      >
        {player ? (
          <Player {...props} />
        ) : point ? (
          <Point {...props} />
        ) : item ? (
          <EventCard item={item} journal={journal} />
        ) : list ? (
          <>
            <div className="desk-tag">Agenda · Case Simulation</div>
            <h2>Симуляция дел</h2>
            <p>
              Используйте Cognito Imprint, чтобы запустить случайное событие.
              Последствия каждого выбора скрыты до нажатия.
            </p>
            <label className="desk-search">
              <Search />
              <input
                aria-label="Поиск событий"
                placeholder="Название или действие"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {query && (
                <button aria-label="Очистить поиск" onClick={() => search("")}>
                  <X />
                </button>
              )}
            </label>
            <button
              className="seen-filter"
              aria-pressed={onlySeen}
              onClick={() => filter(!onlySeen)}
            >
              <Check />
              Только встреченные мной
            </button>
            {known.length > 0 && (
              <>
                <h3>Встречены в игре · {known.length}</h3>
                {known}
              </>
            )}
            {unverified.length > 0 && (
              <details className="unverified" open={!!query || onlySeen}>
                <summary>
                  По текстам клиента · {unverified.length}
                  <ChevronRight />
                </summary>
                <small>
                  Доступность в игре не подтверждена. Русские названия даны
                  редакцией.
                </small>
                {unverified}
              </details>
            )}
            {!results.length && <p>Событий по этому фильтру нет.</p>}
          </>
        ) : (
          <>
            <p>Событие пока недоступно.</p>
            <button onClick={() => go("cases")}>Все события</button>
          </>
        )}
      </motion.div>
    </dialog>
  );
}
