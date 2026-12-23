import "@fontsource-variable/inter";
import "@blocknote/mantine/style.css";
import "katex/dist/katex.min.css";
import "./style.css";
import { useState, useEffect, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  UserRound,
  LogIn,
  PanelLeft,
  Inbox as Mail,
  SquarePen,
  House,
  CalendarDays,
  CheckSquare,
  ChevronRight,
  ChevronDown,
  Plus,
  Settings as Gear,
  Trash2,
  SlidersHorizontal,
  CircleHelp,
  LayoutGrid,
  Ellipsis,
  Search,
  Table2,
  FileText,
  Check,
} from "lucide-react";
import { app, useApp, localSpace } from "./store";
import { Account, NewSpace, Spaces, People, Inbox } from "./Account";
import { Label, Icon, Modal, Btn, Row, drag } from "./ui";
import { WorkspaceForm, DeleteWorkspace, Settings, shortcut } from "./Settings";
import { Sheet, Home, Picker, Menu, menu } from "./Pages";
import { Page, ancestors, noteText } from "./model";
import { Calendar, PageCalendar, Tasks, tasks, day } from "./Calendar";

function Tree({
  p,
  n = 0,
  flat = false,
}: {
  p: Page;
  n?: number;
  flat?: boolean;
}) {
  const [open, O] = useState(false);
  const children = app.visible.filter((x) => x.parent === p.id);
  return (
    <>
      <div
        className={"row branch " + (app.active === p.id ? "selected" : "")}
        style={{ paddingLeft: (flat ? 2 : 10) + n * 17 }}
        onContextMenu={(e) => menu(e, p)}
        draggable
        onDragStart={(e) => e.dataTransfer.setData("page", p.id)}
        onDragOver={(e) => {
          e.preventDefault();
          const dy = e.clientY - e.currentTarget.getBoundingClientRect().top;
          e.currentTarget.dataset.drop = dy < 9 ? "before" : "inside";
        }}
        onDragLeave={(e) => delete e.currentTarget.dataset.drop}
        onDrop={(e) => {
          const id = e.dataTransfer.getData("page");
          const before =
            e.clientY - e.currentTarget.getBoundingClientRect().top < 9;
          delete e.currentTarget.dataset.drop;
          app.move(id, before ? p.parent : p.id, before ? p.id : "");
          if (!before) O(true);
        }}
      >
        <Btn
          title={open ? "Collapse" : "Expand"}
          className="treeIcon"
          onClick={() => (flat ? app.go(p.id) : O(!open))}
        >
          <Icon value={p.style.icon} size={16} />
          {!flat && (open ? <ChevronDown /> : <ChevronRight />)}
        </Btn>
        <button className="grow" onClick={() => app.go(p.id)}>
          <span className="cut">{p.title || "Untitled"}</span>
        </button>
        <div className="row reveal">
          <Btn title="More actions" onClick={(e) => menu(e, p)}>
            <Ellipsis />
          </Btn>
          {!p.locked && (
            <Btn
              title="Add subpage"
              onClick={() => {
                O(true);
                app.add(p.id);
              }}
            >
              <Plus />
            </Btn>
          )}
        </div>
      </div>
      {open &&
        !flat &&
        (children.length ? (
          children.map((x) => <Tree key={x.id} p={x} n={n + 1} />)
        ) : (
          <small style={{ paddingLeft: 45 + n * 17 }}>No pages inside</small>
        ))}
    </>
  );
}
function Sidebar({ toggle }: { toggle: () => void }) {
  const s = app.prefs.sidebar;
  const today = day(new Date());
  const upcoming = [
    ...tasks()
      .filter((t) => !t.done && t.date >= today)
      .map((t) => ({
        date: t.date,
        name: t.name,
        open: () => app.show("Calendar"),
      })),
    ...app.visible.flatMap((p) =>
      (p.events ?? [])
        .filter((e) => e.date >= today)
        .map((e) => ({
          date: e.date,
          name: e.kind + " · " + e.title,
          open: () => app.show("Page calendar", p.id, e.id),
        })),
    ),
  ].sort((a, b) => a.date.localeCompare(b.date))[0];
  const [fold, F] = useState<string[]>([]);
  const pending = app.account?.spaces.some((s) => !s.accepted);
  return (
    <aside style={{ width: s.width }}>
      <div className="row top">
        <Btn title="Hide sidebar" onClick={toggle}>
          <PanelLeft />
        </Btn>
        <i />
        <Btn
          title="Inbox"
          className={pending ? "accent" : ""}
          onClick={() => app.show("Inbox")}
        >
          <Mail />
        </Btn>
        <Btn title="New page" onClick={() => app.add()}>
          <SquarePen />
        </Btn>
      </div>
      <button className="search row" onClick={() => app.show("Search")}>
        Search
        <i />
        <kbd>
          {app.prefs.keys.Search.replace(
            "Mod+",
            navigator.platform.includes("Mac") ? "⌘" : "Ctrl+",
          )}
        </kbd>
      </button>
      <div className="row tabs">
        <button className="selected" onClick={() => app.go("")}>
          <House />
          Home
        </button>
        <Btn title="Tasks" onClick={() => app.show("Tasks")}>
          <CheckSquare />
        </Btn>
        <Btn title="Calendar" onClick={() => app.show("Calendar")}>
          <CalendarDays />
        </Btn>
      </div>
      <div className="tree">
        <small>Upcoming events</small>
        {upcoming ? (
          <button onClick={upcoming.open}>
            <CalendarDays />
            <span className="cut">{upcoming.name}</span>
            <i />
            <small>{upcoming.date.slice(5)}</small>
          </button>
        ) : (
          <button onClick={() => app.show("Calendar")}>
            📅　Open calendar
          </button>
        )}
        {s.sections
          .filter((x) => !s.hidden.includes(x))
          .map((section) => {
            const root = section === "Teamspaces",
              tools = section === "Tools";
            const pages = root
              ? app.visible.filter((x) => !x.parent)
              : tools
                ? []
                : (section === "Favorites"
                    ? app.prefs.favorites
                    : app.prefs.recent.slice(0, 5)
                  ).flatMap((id) => app.visible.filter((x) => x.id === id));
            if (!root && !tools && !pages.length) return null;
            return (
              <div key={section}>
                <button
                  className="caption"
                  onClick={() =>
                    F(
                      fold.includes(section)
                        ? fold.filter((t) => t !== section)
                        : [...fold, section],
                    )
                  }
                >
                  {section}
                </button>
                {!fold.includes(section) && (
                  <>
                    {root && (
                      <button
                        className="root"
                        onContextMenu={(e) => {
                          e.preventDefault();
                          app.show("Spaces");
                        }}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) =>
                          app.move(e.dataTransfer.getData("page"), "")
                        }
                        onClick={() => app.show("Spaces")}
                      >
                        <Icon value={app.space.icon} size={13} />
                        <span className="cut">{app.space.name}</span>
                      </button>
                    )}
                    {pages.map((x) => (
                      <Tree key={x.id} p={x} flat={!root} />
                    ))}
                    {root && (
                      <button className="muted add" onClick={() => app.add()}>
                        <Plus />
                        Add new
                      </button>
                    )}
                    {tools && (
                      <>
                        <button onClick={() => app.add("", true)}>
                          <Table2 />
                          New database
                        </button>
                        <button onClick={() => app.show("Settings", "General")}>
                          <Gear />
                          Workspace settings
                        </button>
                        <button onClick={() => app.show("Trash")}>
                          <Trash2 />
                          Trash
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>
            );
          })}
      </div>
      {app.space !== localSpace && !app.syncStatus && (
        <small className="sync">
          {app.pending ? "Saving changes…" : "Synced"}
        </small>
      )}
      {app.syncStatus && <small role="alert">{app.syncStatus}</small>}
      <button
        className="muted customize"
        onClick={() => app.show("Settings", "Sidebar")}
      >
        <SlidersHorizontal />
        Customize sidebar
      </button>
      <button
        className="accountLink"
        onClick={() => app.show("Profile")}
        title={app.user ? "Signed in as " + app.email : "Sign in to Motion"}
      >
        {app.user ? (
          <>
            {app.account?.avatar ? (
              <img className="avatar" src={app.account.avatar} alt="" />
            ) : (
              <UserRound />
            )}
            <span className="cut">
              {app.account ? "@" + app.account.handle : app.email}
              <small>
                {app.account ? "Signed in" : "Signed in · Finish profile"}
              </small>
            </span>
          </>
        ) : (
          <>
            <LogIn />
            Sign in
          </>
        )}
      </button>
      <footer
        className="row"
        onContextMenu={(e) => {
          e.preventDefault();
          app.show("Spaces");
        }}
      >
        <button className="grow" onClick={() => app.show("Spaces")}>
          <Icon value={app.space.icon} size={18} />
          <span className="cut">{app.space.name}</span>
          <ChevronDown size={14} />
        </button>
        <Btn title="Help" onClick={() => app.show("Help")}>
          <CircleHelp />
        </Btn>
        <Btn title="Library" onClick={() => app.show("Library")}>
          <LayoutGrid />
        </Btn>
      </footer>
      <div
        className="resize"
        onPointerDown={(e) =>
          drag(e, (dx) =>
            app.configure({
              sidebar: {
                ...s,
                width: Math.max(220, Math.min(440, s.width + dx)),
              },
            }),
          )
        }
      />
    </aside>
  );
}
function SearchBox({ p }: { p?: Page }) {
  const [q, Q] = useState(""),
    [index, I] = useState(0);
  const results = app.visible.filter(
    (x) =>
      (!p || !ancestors(app.pages, x.id).includes(p)) &&
      (x.title + " " + noteText(x)).toLowerCase().includes(q.toLowerCase()),
  );
  function choose(id: string) {
    if (!p) return app.go(id);
    app.move(p.id, id);
    app.show();
  }
  return (
    <Modal title={app.modal}>
      <div className="row search">
        <Search />
        <input
          autoFocus
          placeholder="Search pages or paste a page link"
          value={q}
          onChange={(e) => {
            Q(e.target.value);
            I(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              I(
                Math.max(
                  0,
                  Math.min(
                    results.length - 1,
                    index + (e.key === "ArrowDown" ? 1 : -1),
                  ),
                ),
              );
            }
            if (e.key === "Enter") {
              if (q.includes("#page=")) {
                app.show();
                location.hash = q.slice(q.indexOf("#page="));
                app.route();
              } else if (results[index]) choose(results[index].id);
            }
          }}
        />
      </div>
      {p && (
        <button onClick={() => choose("")}>
          <House />
          Workspace root
        </button>
      )}
      {results.map((x, i) => (
        <button
          key={x.id}
          className={index === i ? "selected" : ""}
          onClick={() => choose(x.id)}
        >
          <Label p={x} />
          <i />
          <small className="cut">{app.find(x.parent)?.title}</small>
        </button>
      ))}
      {!results.length && (
        <small>
          {q.includes("#page=")
            ? "Press Enter to open this link"
            : "No matching pages"}
        </small>
      )}
    </Modal>
  );
}
function Overlay() {
  const m = app.modal,
    p = app.find(app.target);
  if (!m) return null;
  if (
    [
      "Spaces",
      "Menu",
      "Banner icon",
      "Workspace pages",
      "Path",
      "Library",
    ].includes(m)
  )
    return (
      <div
        className="layer"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) app.show();
        }}
      >
        {m === "Spaces" ? (
          <Spaces />
        ) : (m === "Menu" || m === "Banner icon") && p ? (
          <Menu p={p} />
        ) : m === "Library" ? (
          <div className="pop library">
            {["Search", "Calendar", "Tasks", "Trash", "Settings"].map((s) => (
              <button
                key={s}
                onClick={() => app.show(s, s === "Settings" ? "General" : "")}
              >
                {s === "Settings" ? "Workspace settings" : s}
              </button>
            ))}
          </div>
        ) : (
          <div className="pop path">
            <button onClick={() => app.show("Spaces")}>
              <Icon value={app.space.icon} size={16} />
              {app.space.name}
              <i />
              <Check />
            </button>
            <hr />
            {(m === "Path" && p
              ? ancestors(app.pages, p.id)
              : app.visible.filter((p) => !p.parent)
            ).map((x) => (
              <button key={x.id} onClick={() => app.go(x.id)}>
                <Label p={x} />
              </button>
            ))}
          </div>
        )}
      </div>
    );
  if (m === "Rename workspace")
    return (
      <Modal title={m}>
        <WorkspaceForm quick />
      </Modal>
    );
  if (m === "Settings") return <Settings />;
  if (m === "Page calendar") {
    return p && app.visible.includes(p) ? (
      <PageCalendar key={p.id} page={p} />
    ) : (
      <Modal title="Page calendar">This page is no longer available.</Modal>
    );
  }
  if (m === "Delete workspace") return <DeleteWorkspace />;
  if (m === "Profile" || m === "Reset password") return <Account />;
  if (
    m === "New workspace" ||
    m === "Sync this workspace" ||
    (m === "Share" && app.space === localSpace)
  )
    return <NewSpace />;
  if (m === "Search" || m === "Move to") return <SearchBox p={p} />;
  if ((m === "Icon" || m === "Cover") && p) return <Picker p={p} />;
  return (
    <Modal title={m} wide={m === "Calendar" || m === "Tasks"}>
      {m === "Tasks" && <Tasks />}
      {m === "Calendar" && <Calendar />}
      {m === "Share" && <People />}
      {m === "Inbox" && <Inbox />}
      {m === "Help" && (
        <>
          <p>
            Type / on a new line to insert a block. Select text to format it.
            Drag the six dots beside a block to move it.
          </p>
          <p>
            Drag a page onto another page to nest it, or near the top edge to
            reorder. Drop on the workspace name to bring it back to the top
            level.
          </p>
          <button onClick={() => app.show("Settings", "Keyboard shortcuts")}>
            Keyboard shortcuts
          </button>
          <button onClick={() => app.show("Settings", "Updates")}>
            About this app
          </button>
        </>
      )}
      {p && m === "Rename" && (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            app.show();
          }}
        >
          <input
            autoFocus
            onFocus={(e) => e.target.select()}
            value={p.title}
            onChange={(e) => app.patch(p.id, { title: e.target.value })}
          />
          <button className="primary">Done</button>
        </form>
      )}
      {p && m === "Reminder" && (
        <>
          <input
            type="datetime-local"
            value={p.reminder || ""}
            onChange={(e) => app.patch(p.id, { reminder: e.target.value })}
          />
          <small>Reminders run on this device while this space is open.</small>
          <button onClick={() => app.show()}>Done</button>
        </>
      )}
      {m === "Trash" && (
        <>
          {!app.pages.some((x) => x.trash) && <small>Trash is empty</small>}
          {app.pages
            .filter((x) => x.trash)
            .map((x) => (
              <Row key={x.id} label={x.title || "Untitled"}>
                <button onClick={() => app.patch(x.id, { trash: false })}>
                  Restore
                </button>
                <button
                  onClick={() => {
                    if (
                      confirm("Permanently delete this page and its subpages?")
                    )
                      app.commit(
                        app.pages.filter(
                          (t) => !ancestors(app.pages, t.id).includes(x),
                        ),
                      );
                  }}
                >
                  Delete forever
                </button>
              </Row>
            ))}
        </>
      )}
    </Modal>
  );
}
function App() {
  useApp();
  const [hidden, H] = useState(innerWidth < 760);
  const { appearance: a, sidebar: b } = app.prefs;
  const toggle = () => H((v) => !v);
  const peek = app.find(app.peek);
  useLayoutEffect(() => {
    const el = document.documentElement;
    const media = matchMedia("(prefers-color-scheme: dark)");
    const theme = () => {
      el.dataset.theme =
        a.mode === "System" ? (media.matches ? "Dark" : "Light") : a.mode;
    };
    theme();
    media.addEventListener("change", theme);
    el.dataset.bg = a.bg;
    const style = {
      "--size": a.size + "px",
      "--accent": a.accent,
      "--r": a.radius + "px",
      "--font":
        a.font === "Inter"
          ? '"Inter Variable", system-ui'
          : a.font === "System"
            ? "system-ui"
            : a.font,
      "--height":
        (a.density === "Compact" ? 27 : a.density === "Spacious" ? 38 : 31) +
        "px",
      "--sidebar": hidden ? "0px" : b.width + "px",
    };
    for (const [k, v] of Object.entries(style)) el.style.setProperty(k, v);
    return () => media.removeEventListener("change", theme);
  }, [a, b, hidden]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") {
        const pop = document.querySelector<HTMLElement>(
          ".trailMenu:not([hidden])",
        );
        if (pop) {
          pop.hidden = true;
          return;
        }
        const dlg = document.querySelectorAll(".modalTitle button");
        if (dlg.length) (dlg[dlg.length - 1] as HTMLElement).click();
        else if (app.modal) app.show();
        else if (app.peek) {
          app.peek = "";
          app.emit();
        } else if (innerWidth < 760) H(true);
        return;
      }
      if (app.modal === "Delete workspace") return;
      const action = Object.entries(app.prefs.keys).find(
        ([, v]) => v === shortcut(e),
      )?.[0];
      if (action) {
        e.preventDefault();
        if (action === "New page") app.add();
        else if (action === "Sidebar") toggle();
        else app.show(action);
      }
    };
    window.addEventListener("keydown", key);
    const timer = setInterval(() => {
      const prefs = app.prefs.preferences;
      if (!prefs.reminders) return;
      for (const p of app.visible)
        if (p.reminder) {
          const delta = Date.now() - Date.parse(p.reminder),
            key = "remind-" + p.id + p.reminder;
          if (delta >= 0 && delta < 900000 && !localStorage.getItem(key)) {
            app.toast("Reminder · " + p.title);
            localStorage.setItem(key, "1");
            if (
              prefs.notifications &&
              "Notification" in window &&
              Notification.permission === "granted"
            )
              new Notification(p.title);
          }
        }
    }, 10000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    if (innerWidth < 760) H(true);
  }, [app.active]);
  return (
    <div className="app">
      {!hidden && (
        <>
          <div className="scrim" onClick={toggle} />
          <Sidebar toggle={toggle} key={app.space.id} />
        </>
      )}
      <main className={hidden ? "hiddenSide" : ""}>
        {hidden && (
          <Btn title="Show sidebar" className="expand" onClick={toggle}>
            <PanelLeft />
          </Btn>
        )}
        {app.current ? (
          <Sheet key={app.space.id + app.active} p={app.current} />
        ) : (
          <Home />
        )}
      </main>
      {peek && (
        <div
          className={"shade peek " + app.peekMode}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              app.peek = "";
              app.emit();
            }
          }}
        >
          <Sheet p={peek} key={peek.id} peek />
        </div>
      )}
      <Overlay key={app.modal} />
      {app.message && (
        <div role="status" className="toast">
          {app.message}
        </div>
      )}
    </div>
  );
}
const root = createRoot(document.getElementById("root")!);
app
  .boot()
  .then(() => root.render(<App />))
  .catch((e) => root.render(<p>Unable to open this workspace. {e.message}</p>));
