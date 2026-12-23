import { useState } from "react";
import {
  Plus,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
  Search,
  ChevronDown,
  Trash2,
} from "lucide-react";
import Papa from "papaparse";
import { app } from "./store";
import {
  Page,
  Database,
  Field,
  view,
  page,
  palettes,
  uid,
  reorder,
  noteText,
} from "./model";
import { Select, Modal, Row, Btn, Switch, drag, Label, download } from "./ui";
import { Calendar } from "./Calendar";
export const kinds = ["Table", "Board", "Gallery", "List", "Calendar"];
const types = [
  "Text",
  "Number",
  "Select",
  "Multi-select",
  "Status",
  "Date",
  "Checkbox",
  "URL",
  "Email",
  "Phone",
  "Relation",
  "Last edited",
  "Unique ID",
];
const value = (p: Page, f?: Field) =>
  !f
    ? p.title
    : f.type === "Unique ID"
      ? p.id
      : f.type === "Last edited"
        ? new Date(p.updated).toLocaleString()
        : p.values[f.id] || "";
const assign = (p: Page, key: string, v: string) =>
  app.patch(p.id, { values: { ...p.values, [key]: v } });
export function FieldInput({
  p,
  f,
  disabled = false,
}: {
  p: Page;
  f: Field;
  disabled?: boolean;
}) {
  const v = value(p, f),
    edit = (s: string) => assign(p, f.id, s);
  if (disabled || p.locked || ["Unique ID", "Last edited"].includes(f.type))
    return <span className="cut">{v || "—"}</span>;
  if (f.type === "Checkbox")
    return (
      <input
        aria-label={f.name}
        type="checkbox"
        checked={v === "true"}
        onChange={(e) => edit(String(e.target.checked))}
      />
    );
  if (f.type === "Relation")
    return (
      <Select
        label={f.name}
        options={{
          "": "Empty",
          ...Object.fromEntries(
            app.visible.map((p) => [p.id, p.title || "Untitled"]),
          ),
        }}
        value={v}
        set={edit}
      />
    );
  if (["Status", "Select"].includes(f.type))
    return (
      <span className={"tag " + f.tags[v]}>
        <Select
          label={f.name}
          value={v}
          options={{
            "": "—",
            ...Object.fromEntries(Object.keys(f.tags).map((t) => [t, t])),
          }}
          set={edit}
        />
      </span>
    );
  if (f.type === "Multi-select")
    return (
      <details>
        <summary>{v || "Choose"}</summary>
        {Object.keys(f.tags).map((t) => (
          <label key={t} className={"row tag " + f.tags[t]}>
            <input
              type="checkbox"
              checked={v.split(", ").includes(t)}
              onChange={(e) =>
                edit(
                  (e.target.checked
                    ? [...v.split(", "), t]
                    : v.split(", ").filter((x) => x !== t)
                  )
                    .filter(Boolean)
                    .join(", "),
                )
              }
            />
            {t}
          </label>
        ))}
      </details>
    );
  return (
    <input
      type={f.type.toLowerCase()}
      aria-label={f.name}
      value={v}
      onChange={(e) => edit(e.target.value)}
    />
  );
}
export function Properties({ p, parent }: { p: Page; parent: Page }) {
  const db = parent.db!;
  const [more, M] = useState(false);
  return (
    <div className="props">
      {[...db.fields]
        .sort((a, b) => +db.pinned.includes(b.id) - +db.pinned.includes(a.id))
        .map(
          (f) =>
            (more || !db.hidden.includes(f.id)) && (
              <Row key={f.id} label={f.name}>
                <FieldInput p={p} f={f} disabled={parent.locked} />
              </Row>
            ),
        )}
      {!!db.hidden.length && (
        <button onClick={() => M(!more)}>
          {more ? "Show less" : "More properties"}
          <ChevronDown />
        </button>
      )}
    </div>
  );
}
const toggle = (a: string[], id: string) =>
  a.includes(id) ? a.filter((x) => x !== id) : [...a, id];
export function Db({ p }: { p: Page }) {
  const db = p.db!,
    { fields, views } = db;
  const [id, V] = useState(""),
    [dialog, D] = useState(""),
    [q, Q] = useState(""),
    [tag, T] = useState("");
  const v = views.find((x) => x.id === id) || views[0],
    field = (id: string) => fields.find((f) => f.id === id),
    cf = field(dialog);
  const update = (delta: Partial<Database>) =>
    app.patch(p.id, { db: { ...db, ...delta } });
  function config(delta: Partial<typeof v>) {
    update({ views: views.map((x) => (x === v ? { ...v, ...delta } : x)) });
  }
  const edit = (delta: Partial<Field>) =>
    update({ fields: fields.map((f) => (f === cf ? { ...f, ...delta } : f)) });
  const opts = {
    "": "None",
    ...Object.fromEntries(fields.map((f) => [f.id, f.name])),
  };
  const order = [...new Set([...v.order, ...fields.map((f) => f.id)])].filter(
    (i) => field(i),
  );
  const shown = order
    .filter((i) => !v.hidden.includes(i))
    .map((i) => field(i)!);
  const date = fields.find((f) => f.type === "Date");
  const get = (r: Page, key: string) => value(r, field(key));
  const rows = app.visible.filter(
    (r) =>
      r.parent === p.id &&
      r.title.toLowerCase().includes(q.toLowerCase()) &&
      (!v.filter ||
        get(r, v.filter).toLowerCase().includes(v.match.toLowerCase())),
  );
  if (v.sort)
    rows.sort(
      (a, b) =>
        (v.desc ? -1 : 1) *
        get(a, v.sort).localeCompare(get(b, v.sort), undefined, {
          numeric: true,
        }),
    );
  const group = field(v.group) || (v.kind === "Board" ? fields[0] : undefined);
  const groups = group
    ? [
        ...new Set([
          ...Object.keys(group.tags),
          ...rows.map((r) => value(r, group)),
          "",
        ]),
      ]
    : [""];
  const open = (r: Page) => {
    if (v.open === "Full page") return app.go(r.id);
    app.peek = r.id;
    app.peekMode = v.open;
    app.emit();
  };
  function create(val = "", d = "") {
    if (p.locked) return;
    const r = app.add(p.id, false, "", false);
    app.patch(r.id, {
      values: {
        ...(group ? { [group.id]: val } : {}),
        ...(date && d ? { [date.id]: d } : {}),
      },
    });
    open(r);
  }
  function addField() {
    const f = { name: "Property", type: "Text", id: uid(), tags: {} };
    update({ fields: [...fields, f] });
    D(f.id);
  }
  function csv(file: File) {
    const space = app.space.id;
    Papa.parse<string[]>(file, {
      skipEmptyLines: true,
      complete: ({ data }) => {
        const [header, ...body] = data;
        if (!header || app.space.id !== space) return;
        const cols = header.slice(1).map(
          (name) =>
            fields.find((f) => f.name === name) || {
              name,
              type: "Text",
              tags: {},
              id: uid(),
            },
        );
        update({ fields: [...fields, ...cols.filter((c) => !field(c.id))] });
        app.commit([
          ...app.pages,
          ...body.map((r) => ({
            ...page(r[0], p.id),
            values: Object.fromEntries(
              cols.map((c, i) => [c.id, r[i + 1] || ""]),
            ),
          })),
        ]);
        D("");
      },
    });
  }
  const controls = (
    <>
      <Row label="View name">
        <input
          value={v.name}
          onChange={(e) => config({ name: e.target.value })}
        />
      </Row>
      <Row label="Icon">
        <input
          className="short"
          value={v.icon}
          onChange={(e) => config({ icon: e.target.value })}
        />
      </Row>
      <Row label="Layout">
        <Select
          value={v.kind}
          options={kinds}
          set={(kind) => config({ kind })}
        />
      </Row>
      <Row label="Open pages in">
        <Select
          value={v.open}
          options={["Side panel", "Center", "Full page"]}
          set={(open) => config({ open })}
        />
      </Row>
      <Row label="Group by">
        <Select
          value={v.group}
          options={opts}
          set={(group) => config({ group })}
        />
      </Row>
      <Row label="Sort">
        <Select
          value={v.sort}
          options={{ ...opts, title: "Name" }}
          set={(sort) => config({ sort })}
        />
      </Row>
      <Switch
        label="Descending"
        value={v.desc}
        set={(desc) => config({ desc })}
      />
      <Row label="Filter">
        <Select
          value={v.filter}
          options={opts}
          set={(filter) => config({ filter })}
        />
      </Row>
      {v.filter && (
        <input
          placeholder="Contains"
          value={v.match}
          onChange={(e) => config({ match: e.target.value })}
        />
      )}
      <Row label="Color rows when">
        <Select
          value={v.rule}
          options={opts}
          set={(rule) => config({ rule })}
        />
      </Row>
      {v.rule && (
        <div className="row">
          <input
            placeholder="Equals"
            value={v.value}
            onChange={(e) => config({ value: e.target.value })}
          />
          <Select
            options={palettes}
            value={v.color}
            set={(color) => config({ color })}
          />
        </div>
      )}
      <Row label="Card size">
        <Select
          value={v.size}
          options={["Small", "Medium", "Large"]}
          set={(size) => config({ size })}
        />
      </Row>
      <Switch
        label="Card preview"
        value={v.preview}
        set={(preview) => config({ preview })}
      />
      <h3>Properties</h3>
      {order.map((i, n) => (
        <div key={i} className="row">
          <input
            aria-label={"Show " + field(i)!.name}
            type="checkbox"
            checked={!v.hidden.includes(i)}
            onChange={() => config({ hidden: toggle(v.hidden, i) })}
          />
          <button onClick={() => D(i)}>{field(i)!.name}</button>
          <i />
          <button onClick={() => config({ order: reorder(order, n, n - 1) })}>
            <ArrowUp />
          </button>
          <button onClick={() => config({ order: reorder(order, n, n + 1) })}>
            <ArrowDown />
          </button>
        </div>
      ))}
      <button onClick={addField}>
        <Plus />
        Add property
      </button>
      <hr />
      <div className="row">
        <label className="upload">
          Import CSV
          <input
            hidden
            type="file"
            accept=".csv"
            onChange={(e) => {
              if (e.target.files?.[0]) csv(e.target.files[0]);
            }}
          />
        </label>
        <button
          onClick={() =>
            download(
              p.title + ".csv",
              Papa.unparse(
                [
                  ["Name", ...shown.map((f) => f.name)],
                  ...rows.map((r) => [
                    r.title,
                    ...shown.map((f) => value(r, f)),
                  ]),
                ],
                { escapeFormulae: true },
              ),
            )
          }
        >
          Export CSV
        </button>
        {views.length > 1 && (
          <button
            onClick={() => {
              update({ views: views.filter((x) => x !== v) });
              D("");
            }}
          >
            Delete view
          </button>
        )}
      </div>
    </>
  );
  function card(r: Page) {
    const tint = v.rule && get(r, v.rule) === v.value ? v.color : "";
    const table = v.kind === "Table";
    return (
      <div
        key={r.id}
        className={
          (table ? "tr" : v.kind === "List" ? "tr list" : "card") + " " + tint
        }
        draggable={!p.locked}
        onDragStart={(e) => e.dataTransfer.setData("record", r.id)}
      >
        {v.preview &&
          !table &&
          v.kind !== "List" &&
          (r.style.cover ? (
            <div
              className={"preview " + r.style.cover.slice(0, 8)}
              style={{
                backgroundImage:
                  r.style.cover.startsWith("data:") ||
                  r.style.cover.startsWith("https:")
                    ? 'url("' + r.style.cover + '")'
                    : undefined,
              }}
            />
          ) : (
            <small className="cut">{noteText(r).slice(0, 90)}</small>
          ))}
        <button onClick={() => open(r)}>
          <Label p={r} />
        </button>
        {shown.map((f) => (
          <div
            className="cell"
            key={f.id}
            style={{ width: table ? v.widths[f.id] || 168 : undefined }}
          >
            <FieldInput p={r} f={f} disabled={p.locked} />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="database">
      <div className="row wrap">
        {views.map((x) => (
          <button
            key={x.id}
            className={v === x ? "selected" : ""}
            onClick={() => V(x.id)}
          >
            {x.icon} {x.name}
          </button>
        ))}
        {!p.locked && (
          <Btn title="Add view" onClick={() => D("add")}>
            <Plus />
          </Btn>
        )}
        <i />
        <Search />
        <input
          className="short"
          placeholder="Search"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        {!p.locked && (
          <>
            <Btn title="View options" onClick={() => D("options")}>
              <SlidersHorizontal />
            </Btn>
            <button className="primary" onClick={() => create()}>
              New
            </button>
          </>
        )}
      </div>
      {v.kind === "Calendar" ? (
        date ? (
          <>
            <Calendar
              create={(d) => create("", d)}
              rows={rows.map((r) => ({
                name: r.title || "Untitled",
                date: r.values[date.id],
                open: () => open(r),
                move: (d) => {
                  if (!p.locked) assign(r, date.id, d);
                },
              }))}
            />
            <small>Unscheduled</small>
            {rows.filter((r) => !r.values[date.id]).map(card)}
          </>
        ) : (
          <p>Add a Date property to schedule records.</p>
        )
      ) : (
        <div className={"scrollX " + v.kind + " " + v.size}>
          {groups.map((g) => (
            <section
              key={g}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const r = app.find(e.dataTransfer.getData("record"));
                if (!p.locked && group && r?.parent === p.id)
                  assign(r, group.id, g);
              }}
            >
              {group && (
                <b className={"tag " + group.tags[g]}>{g || "Empty"}</b>
              )}
              {v.kind === "Table" && (
                <div className="tr th">
                  <button disabled>Name</button>
                  {shown.map((f) => (
                    <div
                      className="cell row"
                      key={f.id}
                      style={{ width: v.widths[f.id] || 168 }}
                    >
                      <button disabled={p.locked} onClick={() => D(f.id)}>
                        {f.name}
                        <ChevronDown />
                      </button>
                      <i />
                      <span
                        className="resize"
                        onPointerDown={(e) =>
                          drag(e, (dx) =>
                            config({
                              widths: {
                                ...v.widths,
                                [f.id]: Math.max(
                                  90,
                                  (v.widths[f.id] || 168) + dx,
                                ),
                              },
                            }),
                          )
                        }
                      />
                    </div>
                  ))}
                  <Btn
                    title="Add property"
                    disabled={p.locked}
                    onClick={addField}
                  >
                    <Plus />
                  </Btn>
                </div>
              )}
              <div className="cards">
                {rows.filter((r) => !group || value(r, group) === g).map(card)}
              </div>
              {!p.locked && (
                <button className="muted" onClick={() => create(g)}>
                  <Plus />
                  New page
                </button>
              )}
            </section>
          ))}
        </div>
      )}
      {dialog && (
        <Modal
          title={
            cf
              ? "Edit property"
              : dialog === "add"
                ? "Add view"
                : "View options"
          }
          close={() => D("")}
        >
          {dialog === "add" ? (
            kinds.map((k) => (
              <button
                key={k}
                onClick={() => {
                  const x = view(k);
                  update({ views: [...views, x] });
                  V(x.id);
                  D("");
                }}
              >
                {k}
              </button>
            ))
          ) : cf ? (
            <>
              <input
                value={cf.name}
                onChange={(e) => edit({ name: e.target.value })}
              />
              <Row label="Type">
                <Select
                  value={cf.type}
                  options={types}
                  set={(type) => edit({ type })}
                />
              </Row>
              {["Select", "Multi-select", "Status"].includes(cf.type) && (
                <>
                  {Object.entries(cf.tags).map(([t, c]) => (
                    <Row label={t} key={t}>
                      <Select
                        value={c}
                        set={(color) =>
                          edit({ tags: { ...cf.tags, [t]: color } })
                        }
                        options={palettes}
                      />
                      <button
                        onClick={() =>
                          edit({
                            tags: Object.fromEntries(
                              Object.entries(cf.tags).filter(([x]) => x !== t),
                            ),
                          })
                        }
                      >
                        <Trash2 />
                      </button>
                    </Row>
                  ))}
                  <form
                    className="row"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (tag) edit({ tags: { ...cf.tags, [tag]: "blue" } });
                      T("");
                    }}
                  >
                    <input
                      placeholder="New option"
                      value={tag}
                      onChange={(e) => T(e.target.value)}
                    />
                    <button>Add</button>
                  </form>
                </>
              )}
              <Switch
                label="Pin to top of record"
                value={db.pinned.includes(cf.id)}
                set={() => update({ pinned: toggle(db.pinned, cf.id) })}
              />
              <Switch
                label="Hide on record"
                value={db.hidden.includes(cf.id)}
                set={() => update({ hidden: toggle(db.hidden, cf.id) })}
              />
              <button
                onClick={() => {
                  if (confirm("Remove this property?")) {
                    update({ fields: fields.filter((f) => f !== cf) });
                    D("");
                  }
                }}
              >
                Remove property
              </button>
              <button onClick={() => D("options")}>View options</button>
            </>
          ) : (
            controls
          )}
        </Modal>
      )}
    </div>
  );
}
