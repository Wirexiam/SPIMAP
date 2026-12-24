import { useEffect, useRef, useState } from "react";
export type Marks = { marks: string[]; saved: string[] };
type Snapshot = { revision: number; data: Marks };
type Profile = {
  id: string;
  nickname: string;
  region: string;
  level: number | null;
  uid: string;
};
type Account = { profiles: Profile[]; revision: number };
type Cache = { base: Snapshot; local: Marks };
const last = "spimap.connected";
const prefix = "spimap.journal.";
function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
async function json(path: string, token?: string, body?: object) {
  const response = await fetch("/api/account/" + path, {
    method: token ? "POST" : "GET",
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    headers: token
      ? { "x-csrf-token": token, "Content-Type": "application/json" }
      : {},
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw response.status;
  return response.json();
}
export function mergeJournal(base: Marks, local: Marks, remote: Marks) {
  function apply(field: keyof Marks) {
    const before = new Set(base[field]),
      mine = new Set(local[field]),
      server = new Set(remote[field]);
    for (const key of before) if (!mine.has(key)) server.delete(key);
    for (const key of mine) if (!before.has(key)) server.add(key);
    return [...server].sort();
  }
  return { marks: apply("marks"), saved: apply("saved") };
}
const empty: Marks = { marks: [], saved: [] };
function same(a: Marks, b: Marks) {
  return JSON.stringify(a) === JSON.stringify(b);
}
function canonical(data: Marks) {
  return {
    marks: [...new Set(data.marks)].sort(),
    saved: [...new Set(data.saved)].sort(),
  };
}
export function useAccount() {
  const [account, setAccount] = useState<Account>();
  const [card, setCard] = useState<Profile>();
  const [data, setData] = useState<Marks>();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const csrf = useRef("");
  const epoch = useRef(0);
  const state = useRef<Cache | undefined>(undefined);
  const active = useRef("");
  const saving = useRef(false);
  const timer = useRef(0);
  const request = async (body: object) => json("spimap", csrf.current, body);
  function reset(clear = true) {
    ++epoch.current;
    clearTimeout(timer.current);
    active.current = "";
    state.current = undefined;
    saving.current = false;
    setCard(undefined);
    setData(undefined);
    setBusy(false);
    setStatus("");
    if (clear) {
      setAccount(undefined);
      remember(last, "");
    }
  }
  function fail(error: unknown) {
    if (error === 422 || error === 413) {
      setStatus(
        "Проверьте размер и формат журнала. Скачайте резервную копию в разделе «Мои».",
      );
      return;
    }
    if (error === 401 || error === 403 || error === 404) {
      reset();
      setStatus("Проверьте вход в VelnID и доступность профиля.");
      return;
    }
    setStatus("Нет связи с VelnID. Изменения ожидают синхронизации.");
  }
  function update(value: Cache) {
    state.current = value;
    setData(value.local);
    // Храним только ожидающие отправки изменения для конкретного профиля.
    const key = prefix + active.current;
    if (same(value.base.data, value.local)) {
      try {
        localStorage.removeItem(key);
      } catch {}
      return;
    }
    const ok = remember(key, JSON.stringify(value));
    if (!ok)
      setStatus(
        "Браузер не сохранил копию. Скачайте прогресс в разделе «Мои».",
      );
  }
  function schedule() {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void sync(), 900);
  }
  function change(next: Partial<Marks>) {
    const prev = state.current;
    if (!prev || active.current !== card?.id) return;
    setStatus("Сохраняем…");
    update({ ...prev, local: canonical({ ...prev.local, ...next }) });
    schedule();
  }
  async function sync() {
    if (saving.current || !state.current) return;
    saving.current = true;
    const id = active.current,
      run = epoch.current;
    try {
      for (let attempt = 0; attempt < 4; attempt++) {
        const sent: Cache = state.current;
        let remote: Snapshot;
        try {
          remote = await request(
            same(sent.base.data, sent.local)
              ? { action: "read", card: id }
              : {
                  action: "write",
                  card: id,
                  revision: sent.base.revision,
                  data: sent.local,
                },
          );
        } catch (e) {
          if (e !== 409 || run !== epoch.current) throw e;
          remote = await request({ action: "read", card: id });
        }
        if (run !== epoch.current) return;
        remote.data = canonical(remote.data);
        const local = mergeJournal(
          sent.base.data,
          state.current.local,
          remote.data,
        );
        // При успешной записи сохраняем изменения, сделанные во время запроса.
        const pending =
          remote.revision === sent.base.revision + 1 &&
          same(remote.data, sent.local)
            ? mergeJournal(sent.local, state.current.local, remote.data)
            : local;
        update({ base: remote, local: pending });
        if (same(pending, remote.data)) {
          setStatus("Синхронизировано с VelnID");
          return;
        }
      }
      setStatus(
        "Карта менялась на другом устройстве. Повторите синхронизацию.",
      );
    } catch (e) {
      if (run === epoch.current) fail(e);
    } finally {
      if (run === epoch.current) saving.current = false;
    }
  }
  async function flush() {
    const run = epoch.current;
    clearTimeout(timer.current);
    if (state.current && !same(state.current.base.data, state.current.local)) {
      setBusy(true);
      if (!saving.current) await sync();
      for (let n = 0; saving.current && n < 150; n++)
        await new Promise((resolve) => setTimeout(resolve, 100));
      if (run !== epoch.current) return false;
      setBusy(false);
      if (
        state.current &&
        !same(state.current.base.data, state.current.local) &&
        !window.confirm(
          "Изменения ещё не отправлены. До синхронизации они останутся только в этом браузере. Продолжить?",
        )
      )
        return false;
    }
    return run === epoch.current;
  }
  async function choose(profile?: Profile) {
    if (!(await flush())) return;
    reset(false);
    if (!profile) {
      remember(last, "guest");
      return;
    }
    const run = epoch.current;
    setBusy(true);
    try {
      const remote: Snapshot = await request({
        action: "read",
        card: profile.id,
      });
      if (run !== epoch.current) return;
      remote.data = canonical(remote.data);
      let local = remote.data;
      try {
        const cache: Cache = JSON.parse(read(prefix + profile.id) ?? "null");
        if (cache)
          local = mergeJournal(cache.base.data, cache.local, remote.data);
      } catch {}
      active.current = profile.id;
      remember(last, profile.id);
      update({ base: remote, local });
      setCard(profile);
      if (!same(local, remote.data)) schedule();
      else setStatus("Синхронизировано с VelnID");
    } catch (e) {
      if (run === epoch.current) fail(e);
    } finally {
      if (run === epoch.current) setBusy(false);
    }
  }
  async function connect(interactive = true) {
    if (!(await flush())) return;
    reset(false);
    setAccount(undefined);
    const run = epoch.current;
    setBusy(true);
    try {
      const init = await json("");
      if (run !== epoch.current) return;
      if (typeof init.csrf !== "string" || !init.csrf) throw Error();
      csrf.current = init.csrf;
      let info: Account;
      try {
        info = await request({ action: "list" });
      } catch (e) {
        if (e !== 401 || !interactive || run !== epoch.current) throw e;
        const res = await json("start", init.csrf);
        const url = new URL(res.authorization_url);
        if (
          url.origin !== "https://id.velnpay.ru" ||
          url.pathname !== "/login" ||
          url.username ||
          url.password ||
          url.searchParams.get("redirect_uri") !==
            location.origin + "/api/account/callback" ||
          url.searchParams.get("client_id") !== "spimap"
        )
          throw Error();
        remember(last, "login");
        location.assign(url.href);
        return;
      }
      if (run !== epoch.current) return;
      setAccount(info);
      setStatus("");
      const selected = info.profiles.find((p) => p.id === read(last));
      if (selected) await choose(selected);
      else remember(last, "guest");
    } catch {
      if (run === epoch.current) {
        setStatus(
          "Вход в VelnID недоступен. Можно продолжить в гостевом режиме.",
        );
      }
    } finally {
      if (run === epoch.current) setBusy(false);
    }
  }
  async function create(
    nickname: string,
    region: string,
    uid: string,
    level: string,
  ) {
    if (!account) return;
    const run = epoch.current;
    setBusy(true);
    try {
      // Счётчики карты и другие устройства могли изменить ревизию профиля.
      const current: Account = await request({ action: "list" });
      if (run !== epoch.current) return;
      setAccount(current);
      const info: Account = await request({
        action: "create",
        profile: {
          nickname,
          region,
          uid,
          level: level ? Number(level) : null,
          revision: current.revision,
        },
      });
      if (run !== epoch.current) return;
      setAccount(info);
      await choose(
        info.profiles.find((p) => !current.profiles.some((a) => a.id === p.id)),
      );
    } catch (e) {
      if (run === epoch.current)
        setStatus(
          e === 409
            ? "Профили обновились. Обновите список."
            : "Не удалось создать профиль. Проверьте поля и подключение.",
        );
    } finally {
      if (run === epoch.current) setBusy(false);
    }
  }
  async function logout() {
    if (!(await flush())) return;
    const token = csrf.current;
    reset();
    try {
      await json("logout", token);
    } catch {
      setStatus("Не удалось подтвердить выход. Проверьте сессии VelnID.");
    }
  }
  useEffect(() => {
    if (read(last)) void connect(false);
    const refresh = () => {
      if (!document.hidden) void sync();
    };
    const session = (e: StorageEvent) => {
      if (e.key === last && !e.newValue) {
        reset(false);
        setAccount(undefined);
      }
    };
    const id = setInterval(refresh, 60000);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("storage", session);
    return () => {
      ++epoch.current;
      clearTimeout(timer.current);
      clearInterval(id);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("storage", session);
    };
  }, []);
  return {
    account,
    card,
    status,
    data,
    busy,
    connect,
    logout,
    choose,
    change,
    create,
    sync,
    merge: (guest: Marks) => {
      if (state.current)
        change(mergeJournal(empty, guest, state.current.local));
    },
  };
}
