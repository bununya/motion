import { useEffect, useState } from "react";
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Plus,
  ExternalLink,
  RefreshCw,
  Users,
  Monitor,
  Trash2,
} from "lucide-react";
import { app, cloud, localSpace } from "./store";
import { Page, PageEvent, eventKinds, flatten, textOf, uid } from "./model";
import { Btn, Modal, Row, Label } from "./ui";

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
  kind?: PageEvent["kind"];
  key?: string;
};
function eventEntry(page: Page, event: PageEvent): Entry {
  return {
    key: page.id + "/" + event.id,
    name: event.kind + " · " + event.title + " · " + (page.title || "Untitled"),
    date: event.date,
    kind: event.kind,
    open: () => app.show("Page calendar", page.id, event.id),
  };
}

export function PageCalendar({ page }: { page: Page }) {
  const events = [...(page.events ?? [])].sort(
    (a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title),
  );
  const initial = events.find((e) => e.id === app.calendarEvent);
  const [focus, setFocus] = useState(initial?.date ?? day(new Date()));
  const [editing, setEditing] = useState<{
    original?: PageEvent;
    draft: PageEvent;
  } | null>(initial ? { original: initial, draft: initial } : null);
  const [deleting, setDeleting] = useState(false);
  const closeEditor = () => {
    setEditing(null);
    setDeleting(false);
  };
  const open = (event: PageEvent) =>
    setEditing({ original: event, draft: event });
  const add = (date: string) =>
    setEditing({
      draft: { id: uid(), title: "", kind: "Test", date, notes: "" },
    });
  const shared = app.space !== localSpace;
  const today = day(new Date());
  const pageLabel = (
    <div className="row calendarPage">
      <Label p={page} />
    </div>
  );
  const access = (
    <small className="calendarAccess">
      {shared ? <Users /> : <Monitor />}
      {shared
        ? "Everyone with access to this page can edit these dates."
        : "Saved on this device. Sync the workspace to share dates."}
    </small>
  );
  if (editing) {
    const { original, draft } = editing;
    const change = (patch: Partial<PageEvent>) =>
      setEditing({ ...editing, draft: { ...draft, ...patch } });
    return (
      <Modal title={original ? "Edit event" : "New event"} close={closeEditor}>
        {pageLabel}
        <form
          className="pageEventForm"
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.title.trim() || !draft.date || deleting) return;
            if (
              app.updateEvent(page.id, original, {
                ...draft,
                title: draft.title.trim(),
                notes: draft.notes.trim(),
              })
            ) {
              setFocus(draft.date);
              closeEditor();
            }
          }}
        >
          <label>
            Event name
            <input
              autoFocus
              required
              maxLength={160}
              placeholder="e.g. Chapter 4 quiz"
              value={draft.title}
              onChange={(e) => change({ title: e.target.value })}
            />
          </label>
          <div className="eventFields">
            <label>
              Type
              <select
                value={draft.kind}
                onChange={(e) =>
                  change({ kind: e.target.value as PageEvent["kind"] })
                }
              >
                {eventKinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Date
              <input
                type="date"
                min="1000-01-01"
                max="9999-12-31"
                required
                value={draft.date}
                onChange={(e) => change({ date: e.target.value })}
              />
            </label>
          </div>
          <label>
            Notes
            <textarea
              rows={3}
              maxLength={2000}
              placeholder="Topics, room or materials to bring"
              value={draft.notes}
              onChange={(e) => change({ notes: e.target.value })}
            />
          </label>
          {access}
          {deleting ? (
            <>
              <strong>
                Remove this event from the page calendar
                {shared ? " for everyone" : ""}?
              </strong>
              <div className="row">
                <i />
                <button type="button" onClick={() => setDeleting(false)}>
                  Keep event
                </button>
                <button
                  type="button"
                  className="destructive"
                  onClick={() => {
                    if (app.updateEvent(page.id, original)) closeEditor();
                  }}
                >
                  Confirm delete
                </button>
              </div>
            </>
          ) : (
            <div className="row">
              {original && (
                <Btn
                  type="button"
                  className="destructive"
                  title="Delete event"
                  onClick={() => setDeleting(true)}
                >
                  <Trash2 /> Delete
                </Btn>
              )}
              <i />
              <button type="button" onClick={closeEditor}>
                Cancel
              </button>
              <button
                className="primary"
                disabled={!draft.title.trim() || !draft.date}
              >
                {original ? "Save changes" : "Add event"}
              </button>
            </div>
          )}
        </form>
      </Modal>
    );
  }
  const upcoming = events.filter((e) => e.date >= today);
  const rows = events.map((event) => ({
    ...eventEntry(page, event),
    name: event.kind + " · " + event.title,
    open: () => open(event),
    move: (date: string) => app.updateEvent(page.id, event, { ...event, date }),
  }));
  return (
    <Modal title="Page calendar" wide>
      <div className="row">
        <div className="grow">
          {pageLabel}
          {access}
        </div>
        <button className="primary" onClick={() => add(focus)}>
          <Plus />
          New event
        </button>
      </div>
      <div className="pageSchedule">
        <Calendar
          rows={rows}
          create={add}
          initialDate={focus}
          onMonth={setFocus}
        />
        <div className="agenda">
          <strong>Upcoming</strong>
          {!upcoming.length && (
            <small>Pick a day to add a test, quiz or deadline.</small>
          )}
          {upcoming.map((event) => (
            <button
              key={event.id}
              data-kind={event.kind}
              onClick={() => open(event)}
            >
              <small>
                {new Date(event.date + "T12:00").toLocaleDateString(
                  app.prefs.preferences.lang,
                  { month: "short", day: "numeric", year: "numeric" },
                )}{" "}
                · {event.kind}
              </small>
              <span>{event.title}</span>
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
export function Calendar({
  rows,
  create,
  initialDate,
  onMonth,
}: {
  rows?: Entry[];
  create?: (date: string) => void;
  initialDate?: string;
  onMonth?: (date: string) => void;
}) {
  const [date, setDate] = useState(() =>
      initialDate ? new Date(initialDate + "T12:00") : new Date(),
    ),
    [adding, setAdding] = useState(""),
    [events, E] = useState<Entry[]>([]),
    [error, err] = useState(""),
    [refresh, R] = useState(0);
  function D(next: Date) {
    setDate(next);
    onMonth?.(day(next));
  }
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
    ...app.visible.flatMap((p) =>
      (p.events ?? []).map((event) => eventEntry(p, event)),
    ),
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
              onClick={
                create
                  ? (e) => {
                      if (e.target === e.currentTarget) create(key);
                    }
                  : undefined
              }
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const i = e.dataTransfer.getData("entry");
                if (i)
                  entries
                    .find((t, index) => (t.key ?? String(index)) === i)
                    ?.move?.(key);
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
                      key={t.key ?? i}
                      data-kind={t.kind}
                      draggable={!!t.move}
                      onDragStart={(e) =>
                        e.dataTransfer.setData("entry", t.key ?? String(i))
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
