import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { page, reconcile, move, suggest } from "../src/model.ts";
test("profiles, personal settings, invitations, access revocation and conflicting writes", async () => {
  const db = new PGlite();
  await db.exec(
    "create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid')::uuid $$;",
  );
  await db.exec(readFileSync("supabase/schema.sql", "utf8"));
  const a = crypto.randomUUID(),
    b = crypto.randomUUID();
  await db.exec(
    `insert into auth.users values ('${a}'),('${b}'); set role authenticated`,
  );
  const as = (id) => db.exec(`set test.uid='${id}'`);
  const rpc = async (action, args = {}) =>
    (
      await db.query("select public.notebook($1,$2) as data", [
        action,
        JSON.stringify(args),
      ])
    ).rows[0].data;
  await as(a);
  await assert.rejects(db.exec("select * from notebook.people"));
  await rpc("profile", { first: "A", last: "B", handle: "a.b" });
  const space = await rpc("create", { name: "Class" });
  await rpc("settings", { rev: 0, prefs: { theme: "dark" } });
  await as(b);
  await assert.rejects(
    rpc("profile", { first: "B", last: "C", handle: "a.b" }),
    /taken/,
  );
  await rpc("profile", { first: "B", last: "C", handle: "b.c" });
  await assert.rejects(rpc("read", { space }));
  await assert.rejects(rpc("accept", { space }));
  await as(a);
  await rpc("invite", { space, handle: "b.c" });
  await as(b);
  assert.equal((await rpc("account")).spaces[0].accepted, false);
  assert.deepEqual((await rpc("account")).prefs, {});
  await assert.rejects(rpc("read", { space }));
  await rpc("accept", { space });
  const profile = {
    first: "B",
    last: "C",
    handle: "b.c",
    bio: "Biology",
    avatar: "data:image/webp;base64,AAAA",
  };
  await rpc("profile", profile);
  const me = await rpc("account");
  assert.equal(me.avatar, profile.avatar);
  assert.equal(
    (await rpc("account", { profileRev: me.profileRev })).avatar,
    null,
  );
  await assert.rejects(
    rpc("profile", { ...profile, avatar: "https://example.com/picture" }),
  );
  await assert.rejects(rpc("profile", { ...profile, bio: "a".repeat(241) }));
  const member = async () =>
    (await rpc("members", { space })).find((m) => m.handle === "b.c");
  await as(a);
  assert.equal((await member()).bio, null);
  assert.equal((await member()).avatar, null);
  await as(b);
  await rpc("profile", { ...profile, shareProfile: true });
  await as(a);
  assert.equal((await member()).bio, profile.bio);
  assert.equal((await member()).avatar, profile.avatar);
  await as(b);
  await assert.rejects(rpc("invite", { space, handle: "a.b" }));
  assert.equal(
    await rpc("save", { space, rev: 0, pages: [{ title: "Hello" }] }),
    1,
  );
  await as(a);
  assert.equal(await rpc("save", { space, rev: 0, pages: [] }), null);
  assert.equal((await rpc("read", { space })).pages[0].title, "Hello");
  await rpc("remove", { space, handle: "b.c" });
  await as(b);
  await assert.rejects(rpc("save", { space, rev: 1, pages: [] }));
  await assert.rejects(rpc("link", { space, enabled: true }));
  await as(a);
  const invite = await rpc("link", { space, enabled: true });
  await as(b);
  assert.equal(await rpc("join", { invite }), space);
  assert.equal((await rpc("account")).spaces[0].invite, null);
  await rpc("leave", { space });
  await as(a);
  await rpc("link", { space, enabled: false });
  await as(b);
  await assert.rejects(rpc("join", { invite }));
  const deletion = { space, confirmation: "Class" };
  await assert.rejects(rpc("delete_workspace", deletion), /denied/);
  await as(a);
  const other = await rpc("create", { name: "Class" });
  const link = await rpc("link", { space, enabled: true });
  await as(b);
  await rpc("join", { invite: link });
  await assert.rejects(rpc("delete_workspace", deletion), /owner/);
  await as(a);
  await assert.rejects(rpc("delete_workspace", { space }), /match/);
  await rpc("rename", { space, name: "Renamed", icon: "📚" });
  await assert.rejects(rpc("delete_workspace", deletion), /match/);
  assert.equal((await rpc("read", { space })).pages[0].title, "Hello");
  assert.equal(
    await rpc("delete_workspace", { space, confirmation: "Renamed" }),
    true,
  );
  assert.deepEqual(
    (await rpc("account")).spaces.map((s) => s.id),
    [other],
  );
  await assert.rejects(rpc("read", { space }));
  await as(b);
  assert.deepEqual((await rpc("account")).spaces, []);
  await assert.rejects(rpc("join", { invite: link }));
  await assert.rejects(rpc("save", { space, rev: 1, pages: [] }));
  await db.exec("reset role");
  assert.equal(
    (await db.query("select * from notebook.members where space=$1", [space]))
      .rows.length,
    0,
  );
  await db.close();
});
test("trees, conflict copies and usernames", () => {
  const a = page("one"),
    b = page("two", a.id);
  assert.deepEqual(move([a, b], a.id, b.id), [a, b]);
  assert.equal(
    reconcile([a], [{ ...a, title: "mine" }], [{ ...a, title: "friend" }])
      .length,
    2,
  );
  assert.equal(suggest("José", "Smith"), "jose.smith");
});

test("page calendars merge independently of notes and unrelated shared dates", () => {
  const p = page("Physics");
  const event = {
    id: "one",
    title: "Midterm",
    date: "2027-03-11",
    kind: "Test",
    notes: "",
  };
  const second = { ...event, id: "two", title: "Lab" };
  const withDate = { ...p, events: [event], updated: p.updated + 2 };
  const edited = {
    ...p,
    blocks: [{ type: "paragraph", content: "Class notes" }],
    updated: p.updated + 1,
  };
  assert.deepEqual(reconcile([p], [edited], [withDate]), [
    { ...withDate, blocks: edited.blocks },
  ]);
  const merged = reconcile([p], [withDate], [{ ...p, events: [second] }]);
  assert.deepEqual(merged[0].events, [second, event]);
  assert.equal(merged.length, 1);
  const deleted = { ...withDate, events: [] };
  const added = { ...withDate, events: [event, second] };
  assert.deepEqual(reconcile([withDate], [deleted], [added])[0].events, [
    second,
  ]);
  const conflict = reconcile(
    [withDate],
    [deleted],
    [{ ...withDate, events: [{ ...event, title: "Change" }] }],
  );
  assert.equal(conflict.length, 2);
  assert.match(conflict[1].title, /conflict copy/);
});
