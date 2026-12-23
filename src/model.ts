export type Style = {
  font: string;
  small: boolean;
  wide: boolean;
  toc: boolean;
  backlinks: boolean;
  icon: string;
  cover: string;
  tint?: string;
  mono?: boolean;
  position: number;
};
export const style: Style = {
  font: "Default",
  small: false,
  wide: false,
  toc: true,
  backlinks: true,
  icon: "",
  cover: "",
  position: 50,
};
export const defaults = {
  appearance: {
    mode: "Dark",
    accent: "#2383e2",
    density: "Comfortable",
    size: 14,
    font: "Inter",
    radius: 7,
    bg: "Neutral",
  },
  sidebar: {
    width: 270,
    sections: ["Favorites", "Teamspaces", "Recent", "Tools"],
    hidden: [] as string[],
    start: "last",
    widgets: ["Recent pages", "Tasks", "Calendar"],
    off: [] as string[],
  },
  preferences: {
    lang: "en",
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    date: "Medium",
    week: "Sunday",
    notifications: false,
    reminders: true,
  },
  keys: {
    Search: "Mod+K",
    "New page": "Mod+N",
    Sidebar: "Mod+\\",
    Settings: "Mod+,",
  },
  page: style,
  showBannerIcons: true,
  bannerIconOverrides: {} as Record<string, boolean>,
  favorites: [] as string[],
  recent: [] as string[],
  last: {} as Record<string, string>,
};
export type Prefs = typeof defaults;
export type Field = {
  id: string;
  name: string;
  type: string;
  tags: Record<string, string>;
};
export type View = {
  id: string;
  name: string;
  icon: string;
  kind: string;
  filter: string;
  match: string;
  sort: string;
  desc: boolean;
  group: string;
  hidden: string[];
  order: string[];
  widths: Record<string, number>;
  size: string;
  preview: boolean;
  rule: string;
  value: string;
  color: string;
  open: string;
};
export type Database = {
  fields: Field[];
  views: View[];
  pinned: string[];
  hidden: string[];
};
export const eventKinds = [
  "Test",
  "Quiz",
  "Assignment",
  "Project",
  "Other",
] as const;
export type PageEvent = {
  id: string;
  title: string;
  date: string;
  kind: (typeof eventKinds)[number];
  notes: string;
};
export type Page = {
  id: string;
  parent: string;
  title: string;
  style: Style;
  locked: boolean;
  trash: boolean;
  blocks: any[];
  updated: number;
  db?: Database;
  values: Record<string, string>;
  reminder?: string;
  events?: PageEvent[];
};
export const uid = () => crypto.randomUUID() as string;
export function page(title = "", parent = "", look = style, id = uid()): Page {
  return {
    id,
    parent,
    title,
    style: { ...look },
    locked: false,
    trash: false,
    blocks: [],
    updated: Date.now(),
    values: {},
  };
}
export function view(kind = "Table", order: string[] = []): View {
  return {
    id: uid(),
    name: kind,
    kind,
    icon:
      (
        { Board: "▥", Gallery: "⊞", List: "☷", Calendar: "◫" } as Record<
          string,
          string
        >
      )[kind] || "▦",
    filter: "",
    match: "",
    sort: "",
    desc: false,
    group: kind === "Board" ? "status" : "",
    hidden: [],
    order,
    widths: {},
    size: "Medium",
    preview: true,
    rule: "",
    value: "",
    color: "blue",
    open: "Side panel",
  };
}
export function database(): Database {
  return {
    fields: [
      {
        id: "status",
        name: "Status",
        type: "Status",
        tags: { "Not started": "gray", "In progress": "blue", Done: "green" },
      },
      { id: "date", name: "Due", type: "Date", tags: {} },
    ],
    views: [view(), view("Board"), view("Gallery")],
    pinned: ["status"],
    hidden: [],
  };
}
export function ancestors(pages: Page[], id: string) {
  const path: Page[] = [];
  let cur = pages.find((p) => p.id === id);
  while (cur && !path.includes(cur)) {
    path.unshift(cur);
    const parent = cur.parent;
    cur = pages.find((p) => p.id === parent);
  }
  return path;
}
export function move(pages: Page[], id: string, parent: string, before = "") {
  const item = pages.find((p) => p.id === id);
  if (
    !item ||
    item.locked ||
    id === before ||
    ancestors(pages, parent).some((p) => p.id === id)
  )
    return pages;
  const left = pages.filter((p) => p !== item);
  const i = left.findIndex((p) => p.id === before);
  left.splice(i === -1 ? left.length : i, 0, { ...item, parent });
  return left;
}
export function equal(a: any, b: any): boolean {
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((k) => Object.hasOwn(b, k) && equal(a[k], b[k]))
  );
}
// Merge independent entries and page edits. Divergent edits to the same
// event use the normal conflict-copy path so neither version is lost.
function mergeCalendar(
  base: Page,
  local: Page,
  remote: Page,
): Page | undefined {
  const content = ({ events, updated, ...rest }: Page) => rest;
  const mine = content(local),
    theirs = content(remote),
    prior = content(base);
  const body = equal(mine, prior)
    ? theirs
    : equal(theirs, prior) || equal(mine, theirs)
      ? mine
      : undefined;
  if (!body) return;
  const index = (p: Page) => new Map((p.events ?? []).map((e) => [e.id, e]));
  const before = index(base),
    left = index(local),
    right = index(remote);
  const events: PageEvent[] = [];
  for (const id of new Set([...right.keys(), ...left.keys()])) {
    const a = left.get(id),
      b = right.get(id),
      old = before.get(id);
    if (!equal(a, old) && !equal(b, old) && !equal(a, b)) return;
    const chosen = equal(a, old) ? b : a;
    if (chosen) events.push(chosen);
  }
  return { ...body, events, updated: Math.max(local.updated, remote.updated) };
}
export function reconcile(base: Page[], local: Page[], remote: Page[]) {
  const map = (arr: Page[]) => new Map(arr.map((p) => [p.id, p]));
  const [b, l, r] = [base, local, remote].map(map);
  const order = equal(
    local.map((p) => p.id),
    base.map((p) => p.id),
  )
    ? remote
    : local;
  const result: Page[] = [];
  for (const id of new Set([...order, ...remote, ...local].map((p) => p.id))) {
    const prev = b.get(id),
      mine = l.get(id),
      theirs = r.get(id);
    if (equal(mine, prev) || equal(mine, theirs)) {
      if (theirs) result.push(theirs);
      continue;
    }
    if (equal(theirs, prev)) {
      if (mine) result.push(mine);
      continue;
    }
    if (
      prev &&
      mine &&
      theirs &&
      (mine.events || theirs.events || prev.events)
    ) {
      const merged = mergeCalendar(prev, mine, theirs);
      if (merged) {
        result.push(merged);
        continue;
      }
    }
    if (theirs) result.push(theirs);
    const copy = mine || theirs!;
    result.push({
      ...copy,
      id: uid(),
      title: (copy.title || "Untitled") + " (conflict copy)",
      trash: false,
    });
  }
  return result.map((p) =>
    (p.parent && !result.some((x) => x.id === p.parent)) ||
    ancestors(result, p.parent).some((x) => x.id === p.id)
      ? { ...p, parent: "" }
      : p,
  );
}
export function suggest(first: string, last: string) {
  return [first, last]
    .map((s) =>
      s
        .normalize("NFD")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, ""),
    )
    .filter(Boolean)
    .join(".")
    .slice(0, 30);
}
export function textOf(b: any): string {
  return typeof b === "string"
    ? b
    : Array.isArray(b)
      ? b.map(textOf).join("")
      : (b?.text ?? (b?.content ? textOf(b.content) : ""));
}
export function flatten(blocks: any[]): any[] {
  return blocks.flatMap((b) => [b, ...flatten(b.children || [])]);
}
export const noteText = (p: Page) => flatten(p.blocks).map(textOf).join("\n");
export const palettes = [
  "gray",
  "brown",
  "orange",
  "yellow",
  "green",
  "blue",
  "purple",
  "pink",
  "red",
];
export function reorder<T>(a: T[], i: number, j: number) {
  const b = [...a];
  if (j >= 0 && j < a.length) b.splice(j, 0, ...b.splice(i, 1));
  return b;
}
export const cleanUrl = (url: string) => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? u.href : "";
  } catch {
    return "";
  }
};
export const imageUrl = (url: string) =>
  /^data:image\/(png|webp|jpeg|gif);base64,/.test(url) ? url : cleanUrl(url);
export function dateLabel(date: number | Date, p: Prefs["preferences"]) {
  return new Intl.DateTimeFormat(p.lang, {
    timeZone: p.zone,
    ...(p.date === "Medium"
      ? { month: "short", day: "numeric" }
      : { dateStyle: p.date === "Long" ? "long" : "short" }),
  }).format(date);
}
