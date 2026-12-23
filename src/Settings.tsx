import { useState, useEffect } from "react";
import {
  Bell,
  Users,
  Settings2,
  PanelLeft,
  SlidersHorizontal,
  CalendarDays,
  Keyboard,
  Search,
  X,
  ArrowUp,
  ArrowDown,
  FileText,
  UserRound,
  CloudDownload,
  Inbox as Mail,
  Home,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { app, rpc, localSpace } from "./store";
import { defaults, reorder, Style } from "./model";
import { IconLibrary } from "./Decor";
import { Switch, Select, Color, Row, Btn, Modal, Icon } from "./ui";
import { People, Inbox } from "./Account";
import { Connect } from "./Calendar";
export function PageStyle({
  s,
  change,
}: {
  s: Style;
  change: (s: Partial<Style>) => void;
}) {
  return (
    <>
      <div className="row fonts">
        {["Default", "Serif", "Mono"].map((font) => (
          <button
            key={font}
            onClick={() => change({ font })}
            className={font + (font === s.font ? " accent" : "")}
          >
            <strong>Ag</strong>
            <small>{font}</small>
          </button>
        ))}
      </div>
      <Switch
        label="Small text"
        value={s.small}
        set={(small) => change({ small })}
      />
      <Switch
        label="Full width"
        value={s.wide}
        set={(wide) => change({ wide })}
      />
      <Switch
        label="Table of contents"
        value={s.toc}
        set={(toc) => change({ toc })}
      />
      <Switch
        label="Backlinks"
        value={s.backlinks}
        set={(backlinks) => change({ backlinks })}
      />
    </>
  );
}
export function shortcut(e: KeyboardEvent | React.KeyboardEvent) {
  return [
    e.metaKey || e.ctrlKey ? "Mod" : "",
    e.altKey ? "Alt" : "",
    e.shiftKey ? "Shift" : "",
    e.key.length === 1 ? e.key.toUpperCase() : e.key,
  ]
    .filter(Boolean)
    .join("+");
}
function Updates() {
  const [status, S] = useState("");
  useEffect(() => {
    const timer = setInterval(
      () => window.desktop?.update("status").then(S),
      1500,
    );
    return () => clearInterval(timer);
  }, []);
  return (
    <>
      <h3>Motion · v0.1.0</h3>
      <p>An independent school notebook by Bununya.</p>
      <p className="muted">
        Windows Setup builds can download published releases from GitHub.
      </p>
      {window.desktop && (
        <Row label={status}>
          <button
            className="outline"
            onClick={() =>
              window.desktop
                ?.update(status === "ready" ? "install" : "check")
                .then(S)
            }
          >
            {status === "ready" ? "Install update" : "Check for updates"}
          </button>
        </Row>
      )}
      <a
        href="https://github.com/bununya/motion/releases"
        target="_blank"
        rel="noreferrer"
      >
        Release history ↗
      </a>
    </>
  );
}
export function WorkspaceForm({ quick = false }: { quick?: boolean }) {
  const [name, N] = useState(app.space.name),
    [icon, I] = useState(app.space.icon || "📚");

  const [picking, pick] = useState(false);
  const [saving, setSaving] = useState(false);
  async function save() {
    const space = app.space;
    const trimmed = name.trim();
    if (!space.owner || !trimmed || saving) return;
    setSaving(true);
    try {
      if (space === localSpace) {
        localStorage.setItem("localName", trimmed);
        localStorage.setItem("localIcon", icon);
        localSpace.name = trimmed;
        localSpace.icon = icon;
      } else {
        await rpc("rename", { name: trimmed, icon, space: space.id });
        app.loadAccount(await rpc("account"));
      }
      N(trimmed);
      if (quick && app.modal === "Rename workspace") app.show();
      app.toast("Workspace updated");
    } catch (e) {
      app.error(e);
    } finally {
      setSaving(false);
    }
  }
  return (
    <form
      className={quick ? "stack" : undefined}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label htmlFor="workspace-name">
        {quick ? "Workspace name" : <h3>Workspace name</h3>}
      </label>
      {!app.space.owner && (
        <p className="muted">
          Only the workspace owner can change its name or icon.
        </p>
      )}
      <input
        id="workspace-name"
        autoFocus={quick}
        onFocus={(e) => {
          if (quick) e.target.select();
        }}
        required
        maxLength={65}
        disabled={!app.space.owner || saving}
        value={name}
        onChange={(e) => N(e.target.value)}
      />
      {!quick && (
        <>
          <h3>Icon</h3>
          <p className="muted">Choose an emoji for your workspace.</p>
          <button
            type="button"
            className="outline"
            aria-label="Workspace icon"
            disabled={!app.space.owner || saving}
            onClick={() => pick(!picking)}
          >
            <Icon value={icon} size={36} />
            {picking ? "Cancel" : "Change icon"}
          </button>
          {picking && (
            <div className="workspaceEmoji">
              <IconLibrary
                workspace
                initial={icon}
                save={(v) => {
                  I(v);
                  pick(false);
                }}
              />
            </div>
          )}
          <p />
        </>
      )}
      <button
        className="primary center"
        disabled={!name.trim() || !app.space.owner || saving}
      >
        {saving ? "Saving…" : quick ? "Rename" : "Save changes"}
      </button>
    </form>
  );
}
export function DeleteWorkspace() {
  const [workspace] = useState(() => ({ ...app.space }));
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const close = () => {
    if (!app.deleting) app.show("Settings", "General");
  };
  const valid =
    workspace.owner &&
    workspace.id === app.space.id &&
    workspace.name === app.space.name &&
    confirmation === workspace.name;
  return (
    <Modal title="Delete workspace?" close={close}>
      <p className="deleteWarning">
        {workspace.id === localSpace.id
          ? "This permanently deletes all local pages, tasks and items in Trash for everyone using this device profile. Motion will create an empty local workspace. Synced workspaces are unaffected."
          : "This permanently deletes all pages, tasks and items in Trash for every member. All invitations will stop working. Your other workspaces are unaffected."}
      </p>
      <label htmlFor="confirmSpace" className="deleteWarning">
        Type <strong>{workspace.name}</strong> to confirm. This cannot be
        undone.
      </label>
      <input
        autoFocus
        id="confirmSpace"
        aria-label="Confirm workspace name"
        autoComplete="off"
        spellCheck={false}
        value={confirmation}
        disabled={app.deleting}
        onChange={(e) => {
          setConfirmation(e.target.value);
          setError("");
        }}
      />
      {error && <p role="alert">{error}</p>}
      <div className="row wrap">
        <i />
        <button className="outline" disabled={app.deleting} onClick={close}>
          Cancel
        </button>
        <button
          className="deleteConfirm"
          disabled={!valid || app.deleting}
          onClick={() =>
            app
              .deleteWorkspace(workspace.id, confirmation)
              .catch((e) => setError(e.message))
          }
        >
          <Trash2 />
          {app.deleting ? "Deleting…" : "Delete workspace"}
        </button>
      </div>
    </Modal>
  );
}
export function Settings() {
  const [tab, T] = useState(app.target || "Preferences"),
    [q, Q] = useState("");
  const { appearance: a, preferences: p, sidebar: b, keys, page } = app.prefs;
  const openPage = app.find(app.peek) ?? app.current;
  const A = (o: Partial<typeof a>) =>
    app.configure({ appearance: { ...a, ...o } });
  const P = (o: Partial<typeof p>) =>
    app.configure({ preferences: { ...p, ...o } });
  const B = (o: Partial<typeof b>) =>
    app.configure({ sidebar: { ...b, ...o } });
  const nav: Record<string, Record<string, typeof Bell>>[] = [
    {
      Account: {
        Profile: UserRound,
        Preferences: SlidersHorizontal,
        Notifications: Bell,
        Calendar: CalendarDays,
        "Keyboard shortcuts": Keyboard,
      },
    },
    {
      Workspace: {
        General: Settings2,
        Requests: Mail,
        People: Users,
        Sidebar: PanelLeft,
        Home,
        Pages: FileText,
        Updates: CloudDownload,
      },
    },
  ];
  function order(home = false) {
    const list = home ? b.widgets : b.sections,
      hidden = home ? b.off : b.hidden;
    return list.map((key, i) => (
      <div className="row setting" key={key}>
        <input
          type="checkbox"
          aria-label={key}
          checked={!hidden.includes(key)}
          onChange={() =>
            B({
              [home ? "off" : "hidden"]: hidden.includes(key)
                ? hidden.filter((x) => x !== key)
                : [...hidden, key],
            })
          }
        />
        {key}
        <i />
        {[-1, 1].map((n) => (
          <Btn
            key={n}
            title={n === 1 ? "Move down" : "Move up"}
            disabled={!list[i + n]}
            onClick={() =>
              B({ [home ? "widgets" : "sections"]: reorder(list, i, i + n) })
            }
          >
            {n === 1 ? <ArrowDown /> : <ArrowUp />}
          </Btn>
        ))}
      </div>
    ));
  }
  const reset = (fn: () => void) => (
    <button className="muted" onClick={fn}>
      <RotateCcw />
      Reset to defaults
    </button>
  );
  return (
    <div
      className="shade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) app.show();
      }}
    >
      <div className="settings" role="dialog" aria-label="Settings">
        <nav>
          <div className="row search">
            <Search />
            <input
              placeholder="Search settings"
              value={q}
              onChange={(e) => Q(e.target.value)}
            />
          </div>
          {nav.map((group) =>
            Object.entries(group).map(([name, items]) => (
              <div key={name}>
                <small>{name}</small>
                {Object.entries(items).map(
                  ([text, I]) =>
                    text.toLowerCase().includes(q.toLowerCase()) && (
                      <button
                        key={text}
                        className={tab === text ? "selected" : ""}
                        onClick={() =>
                          text === "Profile" ? app.show("Profile") : T(text)
                        }
                      >
                        <I />
                        {text === "Profile"
                          ? app.account?.first
                            ? app.account.first + " " + app.account.last
                            : app.user
                              ? "Finish profile"
                              : "Log in or sign up"
                          : text}
                      </button>
                    ),
                )}
              </div>
            )),
          )}
        </nav>
        <Btn
          title="Close settings"
          className="close"
          onClick={() => app.show()}
        >
          <X />
        </Btn>
        <div className="settingsBody" key={tab}>
          <section>
            <h2>{tab === "General" ? "Workspace settings" : tab}</h2>
            {tab === "Preferences" && (
              <>
                <p>Personalize your workspace across devices.</p>
                <h3>Appearance</h3>
                <Row label="Theme">
                  <Select
                    options={["Dark", "Light", "System"]}
                    value={a.mode}
                    set={(mode) => A({ mode })}
                  />
                </Row>
                <Row label="Background">
                  <Select
                    options={["Neutral", "Slate", "Warm", "High contrast"]}
                    value={a.bg}
                    set={(bg) => A({ bg })}
                  />
                </Row>
                <Row label="Accent color">
                  <Color value={a.accent} set={(accent) => A({ accent })} />
                </Row>
                <Row label="Interface font">
                  <Select
                    value={a.font}
                    options={[
                      "Inter",
                      "System",
                      "Arial",
                      "Georgia",
                      "Monospace",
                    ]}
                    set={(font) => A({ font })}
                  />
                </Row>
                <Row label="Density">
                  <Select
                    options={["Compact", "Comfortable", "Spacious"]}
                    value={a.density}
                    set={(density) => A({ density })}
                  />
                </Row>
                {(["size", "radius"] as const).map((k) => (
                  <Row
                    key={k}
                    label={k === "size" ? "Interface text" : "Corner radius"}
                  >
                    <input
                      type="range"
                      min={k === "size" ? 12 : 0}
                      max={k === "size" ? 18 : 16}
                      value={a[k]}
                      onChange={(e) => A({ [k]: +e.target.value })}
                    />
                    {a[k]}px
                  </Row>
                ))}
                {reset(() =>
                  app.configure({ appearance: defaults.appearance }),
                )}
                <h3>Language & time</h3>
                <Row label="Editor language">
                  <Select
                    value={p.lang}
                    options={{ en: "English", es: "Español" }}
                    set={(lang) => P({ lang })}
                  />
                </Row>
                <Row label="Start week on">
                  <Select
                    value={p.week}
                    options={["Sunday", "Monday"]}
                    set={(week) => P({ week })}
                  />
                </Row>
                <Row label="Date format">
                  <Select
                    value={p.date}
                    options={["Short", "Medium", "Long"]}
                    set={(date) => P({ date })}
                  />
                </Row>
                <Row label="Time zone for edit dates">
                  <Select
                    value={p.zone}
                    options={Array.from(
                      new Set([
                        p.zone,
                        "UTC",
                        ...Intl.supportedValuesOf("timeZone"),
                      ]),
                    )}
                    set={(zone) => P({ zone })}
                  />
                </Row>
                {reset(() =>
                  app.configure({ preferences: defaults.preferences }),
                )}
              </>
            )}
            {tab === "General" && (
              <>
                <WorkspaceForm key={app.space.id} />
                <h3>Storage</h3>
                <p>
                  {app.space === localSpace
                    ? "This notebook is stored on this device. Anyone using this device profile can open it."
                    : "All members can edit this workspace. Changes sync when connected."}
                </p>
                {app.space === localSpace && (
                  <button
                    className="primary"
                    onClick={() => app.show("Sync this workspace")}
                  >
                    Sync this workspace
                  </button>
                )}
                <button
                  className="outline"
                  onClick={() => app.show("New workspace")}
                >
                  Create a synced workspace
                </button>
                {app.space.owner && (
                  <div className="deleteSection row wrap">
                    <div className="grow deleteWarning">
                      <b>{app.space.name}</b>
                      <small>
                        {app.space === localSpace
                          ? "Permanently remove this workspace from this device."
                          : "Permanently remove this workspace for all members."}
                      </small>
                    </div>
                    <button
                      className="outline destructive"
                      onClick={() => app.show("Delete workspace")}
                    >
                      <Trash2 /> Delete workspace
                    </button>
                  </div>
                )}
              </>
            )}
            {tab === "People" && <People />}
            {tab === "Requests" && <Inbox />}
            {tab === "Calendar" && <Connect />}
            {tab === "Sidebar" && (
              <>
                <p>Choose what appears in the sidebar and how it behaves.</p>
                <h3>Sections</h3>
                {order()}
                <Row label="Width">
                  <input
                    type="range"
                    min="220"
                    max="440"
                    value={b.width}
                    onChange={(e) => B({ width: +e.target.value })}
                  />
                  {b.width}px
                </Row>
                {reset(() =>
                  B({
                    sections: defaults.sidebar.sections,
                    hidden: [],
                    width: 270,
                  }),
                )}
              </>
            )}
            {tab === "Home" && (
              <>
                <Row label="On startup">
                  <Select
                    options={{
                      last: "Last page",
                      home: "Home",
                      ...Object.fromEntries(
                        app.visible.map((x) => [x.id, x.title || "Untitled"]),
                      ),
                    }}
                    value={b.start}
                    set={(start) => B({ start })}
                  />
                </Row>
                <h3>Home widgets</h3>
                {order(true)}
                {reset(() =>
                  B({
                    widgets: defaults.sidebar.widgets,
                    off: [],
                    start: "last",
                  }),
                )}
              </>
            )}
            {tab === "Pages" && (
              <>
                <h3>Banner icons</h3>
                <p className="muted">
                  Show the large icon above page titles. This only changes your
                  view. Sidebar icons stay visible.
                </p>
                <Switch
                  label="Show banner icons by default"
                  value={app.prefs.showBannerIcons}
                  set={(showBannerIcons) => app.configure({ showBannerIcons })}
                />
                {openPage?.style.icon && (
                  <Switch
                    label="Show banner icon on this page"
                    value={app.bannerIconVisible(openPage.id)}
                    set={(visible) => app.setBannerIcon(openPage.id, visible)}
                  />
                )}
                {Object.keys(app.prefs.bannerIconOverrides).length > 0 && (
                  <button
                    className="outline"
                    onClick={() => app.configure({ bannerIconOverrides: {} })}
                  >
                    Use default on all pages
                  </button>
                )}
                <h3>Default style for new pages</h3>
                <PageStyle
                  s={page}
                  change={(o) => app.configure({ page: { ...page, ...o } })}
                />
                {reset(() => app.configure({ page: defaults.page }))}
                <button
                  className="outline"
                  onClick={() => {
                    if (
                      confirm(
                        "Apply these defaults to every unlocked page in this workspace?",
                      )
                    ) {
                      const { font, wide, small, toc, backlinks } = page;
                      app.commit(
                        app.pages.map((x) =>
                          x.locked
                            ? x
                            : {
                                ...x,
                                style: {
                                  ...x.style,
                                  font,
                                  wide,
                                  small,
                                  toc,
                                  backlinks,
                                },
                              },
                        ),
                      );
                      app.toast("Page styles applied");
                    }
                  }}
                >
                  Apply to all pages
                </button>
              </>
            )}
            {tab === "Keyboard shortcuts" && (
              <>
                <p>
                  Focus a shortcut and press a new key combination with Ctrl or
                  ⌘.
                </p>
                {Object.entries(keys).map(([name, key]) => (
                  <Row key={name} label={name}>
                    <input
                      className="short"
                      readOnly
                      value={key.replace(
                        "Mod",
                        navigator.platform.includes("Mac") ? "⌘" : "Ctrl",
                      )}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key.length === 1) {
                          e.preventDefault();
                          e.stopPropagation();
                          const k = shortcut(e);
                          if (Object.values(keys).includes(k))
                            return app.toast("Shortcut already assigned");
                          app.configure({ keys: { ...keys, [name]: k } });
                        }
                      }}
                    />
                  </Row>
                ))}
                {reset(() => app.configure({ keys: defaults.keys }))}
              </>
            )}
            {tab === "Notifications" && (
              <>
                <p>Decide when and how you want to be notified.</p>
                <h3>In-app notifications</h3>
                <Switch
                  label="Page reminders while the app is open"
                  value={p.reminders}
                  set={(reminders) => P({ reminders })}
                />
                <Switch
                  label="Desktop notifications for reminders"
                  value={p.notifications}
                  set={async (v) => {
                    const notifications =
                      v &&
                      "Notification" in window &&
                      (await Notification.requestPermission()) === "granted";
                    P({ notifications });
                    if (v && !notifications)
                      app.toast("Notifications are disabled on this device.");
                  }}
                />
              </>
            )}
            {tab === "Updates" && <Updates />}
          </section>
        </div>
      </div>
    </div>
  );
}
