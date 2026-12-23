import { CoverArt, CoverLibrary, IconLibrary } from "./Decor";
import { useState, useRef, useLayoutEffect, useEffect } from "react";
import {
  Eye,
  EyeOff,
  Smile,
  Image,
  Lock,
  Star,
  Link,
  Copy,
  ArrowRight,
  Trash2,
  Download,
  Printer,
  PanelRight,
  GripVertical,
  Plus,
  Ellipsis,
  Building2,
  CalendarDays,
  PenLine,
  MoreHorizontal,
  Maximize2,
  X,
  Bell,
  FileText,
  Table2,
  Search,
} from "lucide-react";
import {
  Page,
  Style,
  ancestors,
  flatten,
  textOf,
  noteText,
  dateLabel,
} from "./model";
import { Btn, Icon, Label, Modal, Switch, download, drag } from "./ui";
import { app } from "./store";
import { PageStyle } from "./Settings";
import { Editor, editors } from "./Editor";
import { Db, Properties } from "./Database";
import { Tasks, Calendar } from "./Calendar";
export function copyLink(p: Page) {
  navigator.clipboard
    .writeText("motion-notes://open/#page=" + app.space.id + "/" + p.id)
    .then(() => app.toast("Page link copied · paste into Search"))
    .catch(app.error);
}
function apply(p: Page, patch: Partial<Style>) {
  app.patch(p.id, { style: { ...p.style, ...patch } });
}
export function Picker({ p }: { p: Page }) {
  if (app.modal === "Cover") return <CoverLibrary p={p} />;
  return (
    <Modal title="Icon">
      <IconLibrary
        initial={p.style.icon}
        save={(icon) => {
          apply(p, { icon });
          app.show();
        }}
      />
    </Modal>
  );
}
export function Menu({ p }: { p: Page }) {
  const [q, Q] = useState("");
  const visible = app.bannerIconVisible(p.id);
  if (app.modal === "Banner icon") {
    return (
      <div className="pop" style={{ top: anchor.y, left: anchor.x }}>
        <button
          autoFocus
          aria-pressed={visible}
          onClick={() => {
            app.setBannerIcon(p.id, !visible);
            app.show();
          }}
        >
          {visible ? <EyeOff /> : <Eye />}
          Toggle banner icon
        </button>
        {!p.locked && (
          <button onClick={() => app.show("Icon", p.id)}>
            <Smile /> Edit icon
          </button>
        )}
      </div>
    );
  }
  const editor = editors.get(p.id);
  const actions: [string, any, () => void][] = [
    ["Copy link", Link, () => copyLink(p)],
    ["Duplicate", Copy, () => app.duplicate(p.id)],
    [
      "Open in side panel",
      PanelRight,
      () => {
        if (app.active === p.id) return app.toast("This page is already open.");
        app.peekMode = "Side panel";
        app.peek = p.id;
        app.emit();
      },
    ],
    [
      app.prefs.favorites.includes(p.id)
        ? "Remove from favorites"
        : "Add to favorites",
      Star,
      () => app.favorite(p.id),
    ],
    [
      "Export Markdown",
      Download,
      async () =>
        download(
          (p.title || "Untitled") + ".md",
          "# " +
            p.title +
            "\n\n" +
            (editor ? await editor.blocksToMarkdownLossy() : noteText(p)),
        ),
    ],
    [
      "Print or save PDF",
      Printer,
      () => {
        if ((app.peek || app.active) !== p.id) app.go(p.id);
        window.setTimeout(
          () => (window.desktop ? window.desktop.print() : window.print()),
          250,
        );
      },
    ],
  ];
  if (!p.locked)
    actions.splice(
      0,
      0,
      ["Rename", PenLine, () => app.show("Rename", p.id)],
      ["Edit icon", Smile, () => app.show("Icon", p.id)],
      ["Change cover", Image, () => app.show("Cover", p.id)],
      ["Add subpage", Plus, () => app.add(p.id)],
      ["Move to", ArrowRight, () => app.show("Move to", p.id)],
      ["Reminder", Bell, () => app.show("Reminder", p.id)],
    );
  if (!p.locked) actions.push(["Move to Trash", Trash2, () => app.trash(p.id)]);
  actions.unshift([
    "Page calendar",
    CalendarDays,
    () => app.show("Page calendar", p.id),
  ]);
  return (
    <div className="pop actions" style={{ top: anchor.y, left: anchor.x }}>
      <div className="search row">
        <Search />
        <input
          placeholder="Search actions"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
      </div>
      {!q && (
        <>
          {p.style.icon && (
            <Switch
              label="Show banner icon"
              value={visible}
              set={(value) => app.setBannerIcon(p.id, value)}
            />
          )}
          {!p.locked && <PageStyle s={p.style} change={(o) => apply(p, o)} />}
          <Switch
            label="Lock page"
            value={p.locked}
            set={(locked) => app.patch(p.id, { locked })}
          />
          <hr />
        </>
      )}
      {actions
        .filter(([text]) => text.toLowerCase().includes(q.toLowerCase()))
        .map(([text, I, action]) => (
          <button
            key={text}
            className={I === Trash2 ? "destructive" : undefined}
            onClick={() => {
              app.show();
              action();
            }}
          >
            <I />
            {text}
          </button>
        ))}
      <hr />
      <small>
        {noteText(p).trim().split(/\s+/).filter(Boolean).length} words · Edited{" "}
        {dateLabel(p.updated, app.prefs.preferences)}
      </small>
    </div>
  );
}
let anchor = { x: 0, y: 0 };
export function menu(e: React.MouseEvent, p: Page, banner = false) {
  e.preventDefault();
  e.stopPropagation();
  const rect = e.currentTarget.getBoundingClientRect();
  anchor = {
    x: Math.max(
      6,
      Math.min(
        innerWidth - 276,
        e.type === "contextmenu" ? e.clientX : rect.left,
      ),
    ),
    y: Math.max(
      6,
      Math.min(
        innerHeight - (banner ? 110 : 690),
        e.type === "contextmenu" ? e.clientY : rect.bottom + 4,
      ),
    ),
  };
  app.show(banner ? "Banner icon" : "Menu", p.id);
}
function WorkspaceTrail() {
  const [hover, show] = useState(false);
  const timer = useRef(0);
  function later(v: boolean) {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => show(v), v ? 320 : 160);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <div
      className="trail"
      onMouseEnter={() => later(true)}
      onMouseLeave={() => later(false)}
    >
      <button
        onClick={() => {
          clearTimeout(timer.current);
          show(false);
          app.show("Workspace pages");
        }}
      >
        <Icon value={app.space.icon} size={14} />
        <span className="cut">{app.space.name}</span>
      </button>
      {hover && !app.modal && (
        <div className="pop trailMenu" onMouseEnter={() => later(true)}>
          <button onClick={() => app.show("Spaces")}>
            <Icon value={app.space.icon} size={16} />
            <b>{app.space.name}</b>
          </button>
          {app.visible
            .filter((x) => !x.parent)
            .map((x) => (
              <button
                key={x.id}
                onClick={() => {
                  show(false);
                  app.go(x.id);
                }}
              >
                <Label p={x} />
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
export function Header({ p, peek = false }: { p?: Page; peek?: boolean }) {
  const path = p ? ancestors(app.pages, p.id) : [];
  const favorite = p && app.prefs.favorites.includes(p.id);
  return (
    <header className="row">
      {peek && p && (
        <>
          <Btn
            title="Close panel"
            onClick={() => {
              app.peek = "";
              app.emit();
            }}
          >
            <X />
          </Btn>
          <Btn title="Open full page" onClick={() => app.go(p.id)}>
            <Maximize2 />
          </Btn>
        </>
      )}
      <div className="row crumbs">
        <WorkspaceTrail />
        {path.map((x, i) =>
          path.length > 3 && i < path.length - 2 ? (
            i === 0 ? (
              <button key={i} onClick={() => app.show("Path", p!.id)}>
                <Ellipsis />
              </button>
            ) : null
          ) : (
            <div className="row" key={x.id}>
              /
              <button
                onClick={() =>
                  x === p && !x.locked ? app.show("Rename", x.id) : app.go(x.id)
                }
              >
                {x.style.icon && <Icon value={x.style.icon} size={14} />}
                <span className="cut">{x.title || "Untitled"}</span>
              </button>
            </div>
          ),
        )}
      </div>
      <i />
      {p && (
        <>
          {p.locked && (
            <Btn
              title="Unlock page"
              onClick={() => app.patch(p.id, { locked: false })}
            >
              <Lock />
            </Btn>
          )}
          <small className="edited">
            Edited {dateLabel(p.updated, app.prefs.preferences)}
          </small>
          <Btn
            title="Page calendar"
            onClick={() => app.show("Page calendar", p.id)}
          >
            <CalendarDays />
          </Btn>
          <button onClick={() => app.show("Share")}>
            <Building2 />
            Share
          </button>
          <Btn title="Copy link" onClick={() => copyLink(p)}>
            <Link />
          </Btn>
          <Btn
            title={favorite ? "Remove from favorites" : "Add to favorites"}
            onClick={() => app.favorite(p.id)}
          >
            <Star
              fill={favorite ? "#f7bf48" : "none"}
              color={favorite ? "#f7bf48" : undefined}
            />
          </Btn>
          <Btn title="Page menu" onClick={(e) => menu(e, p)}>
            <MoreHorizontal />
          </Btn>
        </>
      )}
    </header>
  );
}
function Outline({ p }: { p: Page }) {
  const headings = flatten(p.blocks).filter((b) => b.type === "heading");
  if (!headings.length) return null;
  return (
    <div className="toc">
      {headings.map((b, i) => (
        <button
          key={i}
          onClick={(e) =>
            e.currentTarget
              .closest(".sheet")
              ?.querySelectorAll(
                '.bn-block-content[data-content-type="heading"]',
              )
              [i]?.scrollIntoView({ behavior: "smooth", block: "center" })
          }
        >
          <b />
          <span>{textOf(b)}</span>
        </button>
      ))}
    </div>
  );
}
export function Sheet({ p, peek = false }: { p: Page; peek?: boolean }) {
  const title = useRef<HTMLTextAreaElement>(null);
  const [positioning, R] = useState(false);
  const s = p.style,
    parent = app.find(p.parent);
  const showIcon = app.bannerIconVisible(p.id);
  const children = app.visible.filter((x) => x.parent === p.id);
  const back = app.visible.filter((x) =>
    flatten(x.blocks).some((b) => b.type === "tool" && b.props.data === p.id),
  );
  useLayoutEffect(() => {
    const el = title.current!;
    el.style.height = "0";
    el.style.height = el.scrollHeight + "px";
  }, [p.title, s.wide, s.font]);
  useEffect(() => {
    if (!p.title && !p.locked) title.current?.focus();
  }, [p.id]);
  return (
    <div className="sheet">
      <Header p={p} peek={peek} />
      <div className="paper">
        {s.cover && (
          <div
            className="cover"
            onContextMenu={s.icon ? (e) => menu(e, p, true) : undefined}
            style={{
              cursor: positioning ? "grab" : "auto",
            }}
            onPointerDown={(e) => {
              if (positioning && e.button === 0)
                drag(e, (_, dy) =>
                  apply(p, {
                    position: Math.max(0, Math.min(100, s.position - dy / 2)),
                  }),
                );
            }}
          >
            <CoverArt look={s} />
            {!p.locked && (
              <div className={"row " + (positioning ? "shown" : "")}>
                <button onClick={() => app.show("Cover", p.id)}>
                  Change cover
                </button>
                <button onClick={() => R(!positioning)}>
                  {positioning ? "Done" : "Reposition"}
                </button>
              </div>
            )}
          </div>
        )}
        <article
          className={
            (s.wide ? "wide " : "") +
            (s.cover ? "covered " : "") +
            (s.small ? "small " : "") +
            s.font
          }
        >
          <div className="pageTitle">
            {s.icon && showIcon && (
              <Btn
                title={p.locked ? "Banner icon" : "Edit icon"}
                className="pageIcon"
                onContextMenu={(e) => menu(e, p, true)}
                onClick={(e) =>
                  p.locked ? menu(e, p, true) : app.show("Icon", p.id)
                }
              >
                <Icon value={s.icon} size={72} />
              </Btn>
            )}
            <div className="row hover">
              {s.icon && !showIcon && (
                <button onClick={() => app.setBannerIcon(p.id, true)}>
                  <Eye /> Show banner icon
                </button>
              )}
              {!p.locked && (
                <>
                  {!s.icon && (
                    <button onClick={() => app.show("Icon", p.id)}>
                      <Smile />
                      Add icon
                    </button>
                  )}
                  {!s.cover && (
                    <button onClick={() => app.show("Cover", p.id)}>
                      <Image />
                      Add cover
                    </button>
                  )}
                </>
              )}
            </div>
            <textarea
              rows={1}
              placeholder="Untitled"
              aria-label="Page title"
              ref={title}
              disabled={p.locked}
              value={p.title}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  editors.get(p.id)?.focus();
                }
              }}
              onChange={(e) => app.patch(p.id, { title: e.target.value })}
            />
          </div>
          {p.reminder && (
            <button
              className="muted"
              onClick={() => app.show("Reminder", p.id)}
            >
              <Bell />
              {new Date(p.reminder).toLocaleString()}
            </button>
          )}
          {parent?.db && <Properties p={p} parent={parent} />}
          {s.backlinks && !!back.length && (
            <details>
              <summary>Linked from {back.length} pages</summary>
              {back.map((r) => (
                <button key={r.id} onClick={() => app.go(r.id)}>
                  <Label p={r} />
                </button>
              ))}
            </details>
          )}
          {p.db ? (
            <Db p={p} />
          ) : (
            <>
              <Editor p={p} />
              {children.map((x) => (
                <div
                  key={x.id}
                  className="child row"
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData("page", x.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) =>
                    app.move(e.dataTransfer.getData("page"), p.id, x.id)
                  }
                  onContextMenu={(e) => menu(e, x)}
                >
                  <Btn title="Subpage menu" onClick={(e) => menu(e, x)}>
                    <GripVertical />
                  </Btn>
                  <button className="grow" onClick={() => app.go(x.id)}>
                    <Label p={x} />
                  </button>
                </div>
              ))}
              {!p.locked && (
                <div className="row hover">
                  <button onClick={() => app.add(p.id)}>
                    <Plus />
                    New subpage
                  </button>
                  <button onClick={() => app.add(p.id, true)}>
                    <Table2 />
                    Database
                  </button>
                </div>
              )}
            </>
          )}
        </article>
      </div>
      {s.toc && !s.wide && <Outline p={p} />}
    </div>
  );
}
export function Home() {
  const b = app.prefs.sidebar;
  return (
    <div className="sheet">
      <Header />
      <div className="paper">
        <article className="home">
          <h1>Home</h1>
          <div className="row">
            <button className="outline" onClick={() => app.add()}>
              <FileText />
              New page
            </button>
            <button className="outline" onClick={() => app.add("", true)}>
              <Table2 />
              New database
            </button>
            <i />
            <button
              className="muted"
              onClick={() => app.show("Settings", "Home")}
            >
              Customize
            </button>
          </div>
          {b.widgets
            .filter(
              (w) =>
                !b.off.includes(w) &&
                (w !== "Recent pages" || app.visible.length > 0),
            )
            .map((w) => (
              <section className="stack" key={w}>
                <h3>{w}</h3>
                {w === "Tasks" ? (
                  <Tasks compact />
                ) : w === "Calendar" ? (
                  <Calendar />
                ) : (
                  <div className="row wrap">
                    {(app.prefs.recent.length
                      ? app.prefs.recent
                      : app.visible.map((x) => x.id)
                    )
                      .slice(0, 8)
                      .map((id) => {
                        const x = app.visible.find((x) => x.id === id);
                        return (
                          x && (
                            <button key={id} onClick={() => app.go(id)}>
                              <Label p={x} />
                            </button>
                          )
                        );
                      })}
                  </div>
                )}
              </section>
            ))}
        </article>
      </div>
    </div>
  );
}
