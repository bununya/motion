import { useEffect, useState } from "react";
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Plus,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import { app, cloud } from "./store";
import { Page, flatten, textOf, uid, page } from "./model";
import { Btn, Label, Row } from "./ui";

export const day = (d: Date) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
const shift = (d: string, n: number) => {
  const dt = new Date(d + "T12:00");
  dt.setDate(dt.getDate() + n);
  return day(dt);
};
function taskLink(name: string, d: string) {
  const dates = d
    ? "&dates=" + [d, shift(d, 1)].join("/").replaceAll("-", "")
    : "";
  return (
    "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" +
    encodeURIComponent(name) +
    dates
  );
}
export function tasks() {
  return app.visible.flatMap((p) =>
    flatten(p.blocks)
      .filter((b) => b.type === "checkListItem")
      .map((b) => ({
        p,
        b,
        name: textOf(b),
        date: b.props?.due || p.reminder?.slice(0, 10) || "",
        done: !!b.props?.checked,
      })),
  );
}
function change(p: Page, b: any, patch: any) {
  if (p.locked) return app.toast("Unlock the page first.");
  const update = (blocks: any[]): any[] =>
    blocks.map((x) =>
      x === b
        ? { ...b, props: { ...b.props, ...patch } }
        : x.children
          ? { ...x, children: update(x.children) }
          : x,
    );
  app.patch(p.id, { blocks: update(p.blocks) });
  app.remoteVersions[p.id] = (app.remoteVersions[p.id] || 0) + 1;
  app.emit();
}
export function addTask(name: string, d: string) {
  let p = app.visible.find((p) => p.title === "My tasks" && !p.locked && !p.db);
  if (!p) {
    p = app.add("", false, "My tasks", false);
    app.patch(p.id, { style: { ...p.style, icon: "✅" } });
  }
  app.patch(p.id, {
    blocks: [
      ...p.blocks,
      {
        id: uid(),
        type: "checkListItem",
        props: { checked: false, due: d },
        content: name,
      },
    ],
  });
  app.remoteVersions[p.id] = (app.remoteVersions[p.id] || 0) + 1;
  app.emit();
}
function TaskEntry({
  initialDate = "",
  close,
}: {
  initialDate?: string;
  close?: () => void;
}) {
  const [name, N] = useState(""),
    [date, D] = useState(initialDate);
  return (
    <form
      className="taskEntry"
      onKeyDown={(e) => {
        if (close && e.key === "Escape") {
          e.preventDefault();
          close();
        }
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) {
          addTask(name.trim(), date);
          N("");
          close?.();
        }
      }}
    >
      <input
        autoFocus={!!close}
        placeholder="Add a task"
        required
        value={name}
        onChange={(e) => N(e.target.value)}
      />
      <input
        aria-label="Due date"
        type="date"
        value={date}
        onChange={(e) => D(e.target.value)}
      />
      <button className="primary">
        <Plus />
        Add
      </button>
      {close && (
        <button className="cancelTask" type="button" onClick={close}>
          Cancel
        </button>
      )}
    </form>
  );
}
export function Tasks({ compact = false }: { compact?: boolean }) {
  const [all, A] = useState(false);
  const items = tasks()
    .filter((t) => all || !t.done)
    .sort(
      (a, b) =>
        Number(a.done) - Number(b.done) ||
        (a.date || "z").localeCompare(b.date || "z"),
    );
  return (
    <>
      <TaskEntry />
      {!compact && (
        <label className="row muted">
          <input
            type="checkbox"
            checked={all}
            onChange={(e) => A(e.target.checked)}
          />{" "}
          Show completed
        </label>
      )}
      {!items.length && (
        <small>Unchecked to-dos from your pages appear here.</small>
      )}
      {items
        .slice(0, compact ? 5 : undefined)
        .map(({ p, b, name, date, done }, i) => (
          <div className="row task" key={b.id || i}>
            <input
              aria-label={"Complete " + name}
              disabled={p.locked}
              type="checkbox"
              checked={done}
              onChange={() => change(p, b, { checked: !done })}
            />
            <button className="grow cut" onClick={() => app.go(p.id)}>
              <span
                className="cut"
                style={{ textDecoration: done ? "line-through" : "" }}
              >
                {name || "Untitled task"}
                <small>{p.title || "Untitled"}</small>
              </span>
            </button>
            <input
              type="date"
              aria-label="Reschedule"
              disabled={p.locked}
              value={date}
              onChange={(e) => change(p, b, { due: e.target.value })}
            />
            <a
              className="btn"
              title="Add to Google Calendar"
              target="_blank"
              rel="noreferrer"
              href={taskLink(name, date)}
            >
              <CalendarPlus />
            </a>
          </div>
        ))}
    </>
  );
}

const scope = "https://www.googleapis.com/auth/calendar.events.readonly";
let token = "",
  expires = 0;
export function clearCalendar() {
  token = "";
  expires = 0;
  sessionStorage.removeItem("calendar-connect");
}
export function captureCalendar(session: any) {
  if (
    session?.provider_token &&
    sessionStorage.getItem("calendar-connect") === session.user.id
  ) {
    token = session.provider_token;
    expires = Date.now() + 3500000;
    sessionStorage.removeItem("calendar-connect");
  }
}
export function Connect() {
  const [waiting, W] = useState(false);
  async function connect() {
    if (!cloud || !app.user) return app.show("Profile");
    W(true);
    try {
      sessionStorage.setItem("calendar-connect", app.user);
      const { data, error } = await cloud.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.desktop
            ? "http://localhost:3000/"
            : location.origin + "/",
          skipBrowserRedirect: true,
          scopes: scope,
          queryParams: { login_hint: app.email, prompt: "consent" },
        },
      });
      if (error) throw error;
      if (!window.desktop) return location.assign(data.url);
      const result = await cloud.auth.exchangeCodeForSession(
        await window.desktop.login(data.url),
      );
      if (result.error) throw result.error;
      captureCalendar(result.data.session);
      app.show("Calendar");
    } catch (e) {
      clearCalendar();
      app.error(e);
    } finally {
      W(false);
    }
  }
  return (
    <div>
      <Row
        label={
          <>
            Google Calendar
            <small>
              {token && expires > Date.now()
                ? "Primary calendar · connected this session"
                : "Show events from your primary calendar. Choose the same Google account you use for Motion."}
            </small>
          </>
        }
      >
        {token && expires > Date.now() ? (
          <button
            className="outline"
            onClick={() => {
              clearCalendar();
              app.emit();
            }}
          >
            Disconnect
          </button>
        ) : (
          <button className="outline" disabled={waiting} onClick={connect}>
            {waiting ? "Connecting…" : "Connect Google Calendar"}
          </button>
        )}
      </Row>
      <small>
        Use the calendar plus icon on a task to open a Google event draft. Save
        in Google to add it.
      </small>
    </div>
  );
}
type Entry = {
  name: string;
  date: string;
  open: () => void;
  move?: (date: string) => void;
  end?: string;
};
export function Calendar({
  rows,
  create,
}: {
  rows?: Entry[];
  create?: (date: string) => void;
}) {
  const [date, D] = useState(new Date()),
    [adding, setAdding] = useState(""),
    [events, E] = useState<Entry[]>([]),
    [error, err] = useState(""),
    [refresh, R] = useState(0);
  const y = date.getFullYear(),
    m = date.getMonth(),
    pref = app.prefs.preferences,
    first = new Date(y, m, 1),
    offset = (first.getDay() + (pref.week === "Sunday" ? 0 : 6)) % 7;
  const days = Array.from(
    { length: 42 },
    (_, i) => new Date(y, m, 1 + i - offset),
  );
  const from = day(days[0]),
    until = shift(day(days[41]), 1);
  const entries: Entry[] = rows || [
    ...tasks()
      .filter((t) => !t.done && t.date)
      .map((t) => ({
        name: "☐ " + t.name,
        date: t.date,
        open: () => app.go(t.p.id),
        move: (date: string) => change(t.p, t.b, { due: date }),
      })),
    ...app.visible.flatMap((p) => {
      const field = app
        .find(p.parent)
        ?.db?.fields.find((f) => f.type === "Date");
      const d = p.reminder?.slice(0, 10) || (field && p.values[field.id]);
      return d
        ? [{ date: d, name: p.title || "Untitled", open: () => app.go(p.id) }]
        : [];
    }),
    ...events,
  ];
  useEffect(() => {
    E([]);
    err("");
    if (rows || !token) return;
    const cancel = new AbortController();
    async function read() {
      const query = new URLSearchParams({
        singleEvents: "true",
        orderBy: "startTime",
        timeMin: new Date(from + "T00:00").toISOString(),
        timeMax: new Date(until + "T00:00").toISOString(),
        maxResults: "2500",
      });
      const res = await fetch(
        "https://www.googleapis.com/calendar/v3/calendars/primary/events?" +
          query,
        {
          headers: { Authorization: "Bearer " + token },
          signal: cancel.signal,
        },
      );
      if (!res.ok) {
        if (res.status === 401) clearCalendar();
        throw Error(
          "Could not read events. Check calendar permission and reconnect.",
        );
      }
      const data = await res.json();
      E(
        data.items.map((e: any) => ({
          date: e.start.date || day(new Date(e.start.dateTime)),
          end:
            e.end.date ||
            shift(day(new Date(new Date(e.end.dateTime).getTime() - 1)), 1),
          name:
            "G · " +
            (e.start.dateTime
              ? new Date(e.start.dateTime).toLocaleTimeString([], {
                  hour: "numeric",
                  minute: "2-digit",
                }) + " "
              : "") +
            (e.summary || "Busy"),
          open: () => window.open(e.htmlLink, "_blank", "noopener"),
        })),
      );
    }
    read().catch((e) => {
      if (!cancel.signal.aborted) err(e.message);
    });
    return () => cancel.abort();
  }, [from, until, token, refresh]);
  return (
    <div className="calendar">
      <div className="row">
        <strong>
          {date.toLocaleDateString(pref.lang, {
            month: "long",
            year: "numeric",
          })}
        </strong>
        <i />
        {!rows && token && (
          <Btn title="Refresh" onClick={() => R(refresh + 1)}>
            <RefreshCw />
          </Btn>
        )}
        <Btn title="Previous month" onClick={() => D(new Date(y, m - 1, 1))}>
          <ChevronLeft />
        </Btn>
        <button onClick={() => D(new Date())}>Today</button>
        <Btn title="Next month" onClick={() => D(new Date(y, m + 1, 1))}>
          <ChevronRight />
        </Btn>
      </div>
      {adding && (
        <TaskEntry
          key={adding}
          initialDate={adding}
          close={() => setAdding("")}
        />
      )}
      <div className="grid">
        {days.slice(0, 7).map((d) => (
          <small key={day(d)}>
            {d.toLocaleDateString(pref.lang, { weekday: "short" })}
          </small>
        ))}
        {days.map((d) => {
          const key = day(d);
          return (
            <div
              className={"day " + (d.getMonth() !== m ? "dim" : "")}
              key={key}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const i = e.dataTransfer.getData("entry");
                if (i) entries[+i]?.move?.(key);
              }}
            >
              <button
                className={key === day(new Date()) ? "today" : ""}
                title={"Add on " + key}
                onClick={() => {
                  if (create) return create(key);
                  setAdding(key);
                }}
              >
                {d.getDate()}
              </button>
              {entries.map(
                (t, i) =>
                  (key === t.date ||
                    (t.end && key > t.date && key < t.end)) && (
                    <button
                      key={i}
                      draggable={!!t.move}
                      onDragStart={(e) =>
                        e.dataTransfer.setData("entry", String(i))
                      }
                      className="event"
                      title={t.name}
                      onClick={t.open}
                    >
                      <span className="cut">{t.name}</span>
                    </button>
                  ),
              )}
            </div>
          );
        })}
      </div>
      {!rows && (
        <>
          {error && <p>{error}</p>}
          <Connect />
        </>
      )}
    </div>
  );
}
