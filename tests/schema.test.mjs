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
