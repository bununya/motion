import { del, get, set } from "idb-keyval";
import { useSyncExternalStore } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  Page,
  PageEvent,
  Prefs,
  defaults,
  page,
  reconcile,
  equal,
  ancestors,
  move,
  database,
  uid,
} from "./model";
import { removeExamples } from "./cleanup";

declare global {
  interface Window {
    desktop?: {
      login: (url: string) => Promise<string>;
      reloadSession: () => Promise<void>;
      update: (action: string) => Promise<string>;
      print: () => void;
    };
  }
}
export const endpoint =
  import.meta.env.VITE_SUPABASE_URL || localStorage.getItem("server") || "";
const key =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  localStorage.getItem("publicKey") ||
  "";
export const cloud =
  endpoint && key
    ? createClient(endpoint, key, {
        auth: {
          flowType: "pkce",
          detectSessionInUrl: true,
          storage: {
            getItem: (key) => localStorage.getItem(key),
            removeItem: (key) => localStorage.removeItem(key),
            setItem(key, raw) {
              // Keep Google access tokens out of the persisted Supabase session.
              if (raw.startsWith("{")) {
                const data = JSON.parse(raw);
                if (data.provider_token) {
                  if (
                    !window.desktop &&
                    sessionStorage.getItem("calendar-connect") === data.user?.id
                  )
                    sessionStorage.setItem(
                      "calendar-return",
                      data.provider_token,
                    );
                  delete data.provider_token;
                  delete data.provider_refresh_token;
                  raw = JSON.stringify(data);
                }
              }
              localStorage.setItem(key, raw);
            },
          },
        },
      })
    : null;
export async function rpc(action: string, args: object = {}) {
  if (!cloud) throw Error("Connect a Supabase project to use shared spaces.");
  const { data, error } = await cloud.rpc("notebook", { action, args });
  if (error) throw Error(error.message);
  return data;
}
export type Space = {
  id: string;
  name: string;
  icon?: string;
  invite?: string;
  owner: boolean;
  accepted: boolean;
  from: string;
};
type Account = {
  avatar: string | null;
  profileRev: number;
  bio: string;
  shareProfile: boolean;
  first: string;
  last: string;
  handle: string;
  rev: number;
  prefs: Prefs | null;
  spaces: Space[];
};
type Cache = { pages: Page[]; base: Page[]; rev: number };
type SettingsCache = { prefs: Prefs; base: Prefs; rev: number };
const local: Space = {
  id: "device",
  name: localStorage.getItem("localName") || "My workspace",
  icon: localStorage.getItem("localIcon") || "📚",
  accepted: true,
  owner: true,
  from: "",
};
class Workspace {
  pages: Page[] = [];
  prefs = structuredClone(defaults);
  space = local;
  user = "";
  email = "";
  account: Account | null = null;
  active = "";
  peek = "";
  peekMode = "Side panel";
  modal = "";
  target = "";
  calendarEvent = "";
  message = "";
  syncStatus = "";
  version = 0;
  generation = 0;
  remoteVersions: Record<string, number> = {};
  private syncing?: Promise<void>;
  deleting = false;
  private rev = -1;
  private base: Page[] = [];
  private prefRev = -1;
  private prefBase = defaults;
  private listeners = new Set<() => void>();
  private toastTimer = 0;
  private lastChange = 0;
  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => {
      this.listeners.delete(f);
    };
  };
  emit = () => {
    this.version++;
    this.listeners.forEach((fn) => fn());
  };
  toast = (s: string) => {
    this.message = s;
    this.emit();
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.message = "";
      this.emit();
    }, 4200);
  };
  error = (e: any) => this.toast(e?.message || String(e));
  show = (name = "", target = "", eventId = "") => {
    this.modal = name;
    this.target = target;
    this.calendarEvent = eventId;
    this.emit();
  };
  get prefKey() {
    return "settings-" + (this.user || "device");
  }
  get cacheKey() {
    return (
      "data-" +
      this.space.id +
      "-" +
      (this.space === local ? "guest" : this.user)
    );
  }
  find = (id: string) => this.pages.find((p) => p.id === id);
  get visible() {
    return this.pages.filter(
      (p) => !ancestors(this.pages, p.id).some((x) => x.trash),
    );
  }
  get current() {
    return this.visible.find((p) => p.id === this.active);
  }
  async boot() {
    const session = cloud ? (await cloud.auth.getSession()).data.session : null;
    if (session)
      (await import("./Calendar")).captureCalendar({
        ...session,
        provider_token: sessionStorage.getItem("calendar-return"),
      });
    sessionStorage.removeItem("calendar-return");
    this.user = session?.user.id || "";
    this.email = session?.user.email || "";
    const cache = await get<SettingsCache>(this.prefKey);
    if (cache) {
      this.prefs = { ...defaults, ...cache.prefs };
      this.prefBase = { ...defaults, ...cache.base };
      this.prefRev = cache.rev;
    }
    let needsProfile = false;
    if (this.user) {
      try {
        const acct = (await rpc("account")) as Account | null;
        if (acct) this.loadAccount(acct);
        else needsProfile = true;
      } catch (e) {
        this.error(e);
      }
    }
    const prev = localStorage.getItem("current-" + this.user);
    const dest = this.account?.spaces.find((s) => s.id === prev && s.accepted);
    await this.switchSpace(dest || local, true);
    if (location.hash.startsWith("#page=")) this.route();
    if (needsProfile) this.modal = "Profile";
    if (this.user && sessionStorage.getItem("reset"))
      this.modal = "Reset password";
    window.addEventListener("hashchange", () => this.route());
    cloud?.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") this.show("Reset password");
      else if ((session?.user.id || "") !== this.user) {
        if (window.desktop) window.desktop.reloadSession().catch(this.error);
        else location.reload();
      }
    });
    setInterval(() => this.sync(), 3500);
  }
  route() {
    if (this.deleting) return;
    const [, space, id] =
      location.hash.match(/^#page=([\w-]+)\/([\w-]+)/) || [];
    if (id === "home" || !location.hash) {
      this.go("", false);
      return;
    }
    if (space === this.space.id && this.visible.some((p) => p.id === id))
      this.go(id, false);
    else if (space && id) {
      const s = this.account?.spaces.find((s) => s.id === space && s.accepted);
      if (s) this.switchSpace(s).then(() => this.go(id, false));
      else this.toast("This page is unavailable in your spaces.");
    }
  }
  loadAccount(a: Account) {
    if (a.avatar === null && a.profileRev === this.account?.profileRev)
      a.avatar = this.account?.avatar ?? "";
    this.account = a;
    this.space =
      a.spaces.find((s) => s.id === this.space.id && s.accepted) || this.space;
    if (a.prefs) {
      const merged = { ...defaults, ...a.prefs };
      const dirty = Object.keys(defaults).filter(
        (k) =>
          !equal(this.prefs[k as keyof Prefs], this.prefBase[k as keyof Prefs]),
      );
      this.prefBase = merged;
      this.prefRev = a.rev;
      this.prefs = {
        ...merged,
        ...Object.fromEntries(
          dirty.map((k) => [k, this.prefs[k as keyof Prefs]]),
        ),
      };
      this.savePrefs();
    }
  }
  async switchSpace(space: Space, initial = false) {
    if (this.deleting) return;
    if (!initial && this.space !== local) {
      await this.sync();
      if (!equal(this.pages, this.base))
        throw Error("Wait for this space to finish syncing first.");
    }
    await this.openSpace(space, initial);
  }
  private async openSpace(space: Space, initial = false) {
    const cache = await get<Cache>(
      "data-" + space.id + "-" + (space === local ? "guest" : this.user),
    );
    this.space = space;
    this.lastChange = 0;
    this.generation++;
    this.pages = cache?.pages ?? [];
    this.rev = cache?.rev ?? -1;
    this.base = cache?.base ?? [];
    if (space === local && cache) {
      const cleaned = await removeExamples(this.pages);
      if (cleaned !== this.pages) {
        this.pages = cleaned;
        this.persist();
      }
    }
    this.active = "";
    this.peek = "";
    if (!initial) this.modal = "";
    localStorage.setItem("current-" + this.user, space.id);
    if (space !== local) await this.sync();
    const start = initial ? this.prefs.sidebar.start : "last";
    const wanted = start === "last" ? (this.prefs.last[space.id] ?? "") : start;
    this.active = this.visible.some((p) => p.id === wanted) ? wanted : "";
    if (!initial) history.replaceState(null, "", location.href.split("#")[0]);
    this.emit();
  }
  async deleteWorkspace(id: string, confirmation: string) {
    if (this.deleting) return;
    this.deleting = true;
    this.emit();
    try {
      // Drain the last sync so it cannot write deleted pages back to the cache.
      await this.syncing;
      const space = this.space;
      if (
        space.id !== id ||
        !space.owner ||
        !confirmation ||
        confirmation !== space.name
      )
        throw Error(
          "Workspace changed. Reopen settings and confirm its current name.",
        );
      const cache = this.cacheKey;
      let cacheFailed = false;
      if (space === local) {
        await del(cache);
        local.name =
          space.name === "My workspace" ? "Local workspace" : "My workspace";
        local.icon = "📚";
        localStorage.setItem("localName", local.name);
        localStorage.removeItem("localIcon");
      } else {
        if (
          (await rpc("delete_workspace", { space: id, confirmation })) !== true
        )
          throw Error(
            "Motion could not confirm deletion. Check your connection.",
          );
        if (this.account)
          this.account.spaces = this.account.spaces.filter((s) => s.id !== id);
        await del(cache).catch(() => {
          cacheFailed = true;
        });
      }
      const removed = new Set(this.pages.map((p) => p.id));
      const bannerIconOverrides = { ...this.prefs.bannerIconOverrides };
      for (const pageId of removed) delete bannerIconOverrides[pageId];
      const last = { ...this.prefs.last };
      delete last[id];
      this.prefs = {
        ...this.prefs,
        last,
        bannerIconOverrides,
        recent: this.prefs.recent.filter((p) => !removed.has(p)),
        favorites: this.prefs.favorites.filter((p) => !removed.has(p)),
      };
      this.savePrefs();
      this.syncStatus = "";
      await this.openSpace(local);
      this.toast(
        cacheFailed
          ? "Workspace deleted. The local cache could not be cleared."
          : "Workspace deleted",
      );
    } finally {
      this.deleting = false;
      this.emit();
    }
  }
  savePrefs() {
    set(this.prefKey, {
      prefs: this.prefs,
      base: this.prefBase,
      rev: this.prefRev,
    }).catch(this.error);
  }
  configure = (delta: Partial<Prefs>) => {
    this.prefs = { ...this.prefs, ...delta };
    this.savePrefs();
    this.emit();
  };
  bannerIconVisible(id: string) {
    return this.prefs.bannerIconOverrides[id] ?? this.prefs.showBannerIcons;
  }
  setBannerIcon(id: string, visible: boolean) {
    const bannerIconOverrides = { ...this.prefs.bannerIconOverrides };
    if (visible === this.prefs.showBannerIcons) delete bannerIconOverrides[id];
    else bannerIconOverrides[id] = visible;
    this.configure({ bannerIconOverrides });
  }
  persist() {
    set(this.cacheKey, {
      pages: this.pages,
      base: this.base,
      rev: this.rev,
    }).catch(this.error);
  }
  commit = (pages: Page[]) => {
    this.pages = pages;
    this.lastChange = Date.now();
    this.persist();
    this.emit();
  };
  patch = (id: string, delta: Partial<Page>) => {
    this.commit(
      this.pages.map((p) =>
        p.id === id && (!p.locked || delta.locked === false)
          ? { ...p, ...delta, updated: Date.now() }
          : p,
      ),
    );
  };
  // Page locks protect the document. The calendar stays editable by members.
  updateEvent(pageId: string, original?: PageEvent, next?: PageEvent) {
    const p = this.visible.find((x) => x.id === pageId);
    if (!p) return false;
    const events = [...(p.events ?? [])];
    if (original) {
      const index = events.findIndex((e) => e.id === original.id);
      if (index < 0 || !equal(events[index], original)) {
        this.toast("This event changed. Reopen it to see the latest version.");
        return false;
      }
      if (next) events[index] = next;
      else events.splice(index, 1);
    } else if (next) events.push(next);
    else return false;
    this.commit(
      this.pages.map((x) =>
        x === p ? { ...x, events, updated: Date.now() } : x,
      ),
    );
    return true;
  }
  go = (id: string, route = true) => {
    if (id && !this.visible.some((p) => p.id === id)) return;
    this.active = id;
    this.peek = "";
    this.modal = "";
    if (route)
      history.pushState(
        null,
        "",
        "#page=" + this.space.id + "/" + (id || "home"),
      );
    this.configure({
      last: { ...this.prefs.last, [this.space.id]: id },
      recent: id
        ? [id, ...this.prefs.recent.filter((x) => x !== id)].slice(0, 32)
        : this.prefs.recent,
    });
  };
  add = (parent = "", db = false, title = "", open = true) => {
    const p = page(title, parent, this.prefs.page);
    if (db) {
      p.db = database();
      p.style.wide = true;
    }
    this.commit([...this.pages, p]);
    if (open) this.go(p.id);
    return p;
  };
  duplicate = (id: string) => {
    const branch = this.visible.filter((p) =>
      ancestors(this.pages, p.id).some((x) => x.id === id),
    );
    const ids = new Map(branch.map((p) => [p.id, uid()]));
    this.commit([
      ...this.pages,
      ...branch.map((p) => ({
        ...p,
        id: ids.get(p.id)!,
        parent: ids.get(p.parent) || p.parent,
        locked: false,
        title: p.title + (p.id === id ? " (copy)" : ""),
      })),
    ]);
    this.go(ids.get(id)!);
  };
  trash = (id: string) => {
    if (this.find(id)?.locked) return this.toast("Unlock this page first.");
    this.patch(id, { trash: true });
    if (!this.visible.some((p) => p.id === this.active)) this.go("");
    this.peek = "";
    this.show();
    this.toast("Moved to Trash");
  };
  move = (id: string, parent: string, before = "") =>
    this.commit(move(this.pages, id, parent, before));
  favorite = (id: string) => {
    const f = this.prefs.favorites;
    this.configure({
      favorites: f.includes(id) ? f.filter((x) => x !== id) : [...f, id],
    });
  };
  get pending() {
    return this.space !== local && !equal(this.pages, this.base);
  }
  sync() {
    if (!this.user || this.deleting) return;
    return (this.syncing ??= this.syncOnce().finally(() => {
      this.syncing = undefined;
    }));
  }
  private async syncOnce() {
    const generation = this.generation;
    try {
      const a: Account = await rpc("account", {
        rev: this.prefRev,
        profileRev: this.account?.profileRev,
      });
      if (!a) return;
      this.loadAccount(a);
      if (!equal(this.prefs, this.prefBase) || this.prefRev === 0) {
        const prefs = this.prefs,
          rev = await rpc("settings", { prefs, rev: this.prefRev });
        if (rev !== null) {
          this.prefBase = prefs;
          this.prefRev = rev;
          this.savePrefs();
        }
      }
      if (generation !== this.generation) return;
      if (this.space !== local) {
        const space = this.space.id;
        if (!a.spaces.some((s) => s.id === space && s.accepted)) {
          await del(this.cacheKey).catch(this.error);
          await this.openSpace(local);
          this.toast("Space access ended.");
          return;
        }
        if (Date.now() - this.lastChange < 650 && !this.pending) return;
        const data = await rpc("read", { space, rev: this.rev });
        if (generation !== this.generation) return;
        if (data.pages) {
          const merged = reconcile(this.base, this.pages, data.pages);
          for (const p of merged)
            if (!equal(this.find(p.id)?.blocks, p.blocks))
              this.remoteVersions[p.id] = (this.remoteVersions[p.id] || 0) + 1;
          if (
            merged.some(
              (p) => p.title.endsWith("(conflict copy)") && !this.find(p.id),
            )
          )
            this.toast(
              "Two versions were saved. Review the conflict copy in the sidebar.",
            );
          this.pages = merged;
          this.base = data.pages;
          this.rev = data.rev;
          this.persist();
        }
        if (!equal(this.pages, this.base)) {
          const pages = this.pages,
            rev = await rpc("save", { space, pages, rev: this.rev });
          if (rev !== null && generation === this.generation) {
            this.base = pages;
            this.rev = rev;
            this.persist();
          }
        }
      }
      this.syncStatus = "";
    } catch (e: any) {
      this.syncStatus = "Sync paused · " + e.message;
    } finally {
      this.emit();
    }
  }
}
export const app = new Workspace();
export const useApp = () => {
  useSyncExternalStore(app.subscribe, () => app.version);
  return app;
};
export const localSpace = local;
