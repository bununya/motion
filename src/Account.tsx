import { useState, useEffect } from "react";
import { app, cloud, rpc, localSpace, Space, endpoint } from "./store";
import { suggest, ancestors, uid } from "./model";
import { Modal, Row, Switch, Icon } from "./ui";
import { Check, Users, Settings, Plus, UserRound, PenLine } from "lucide-react";

const redirectTo = window.desktop
  ? "http://localhost:3000/"
  : location.origin + "/";
const check = (res: { error: any }) => {
  if (res.error) throw res.error;
};
export function Account() {
  const [mode, setMode] = useState(
    app.modal === "Reset password"
      ? "Reset password"
      : app.user
        ? "Profile"
        : "Log in",
  );
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [busy, wait] = useState(false);
  const [first, F] = useState(app.account?.first || ""),
    [last, L] = useState(app.account?.last || ""),
    [custom, C] = useState<string | undefined>(app.account?.handle);
  const handle = custom ?? suggest(first, last);
  const [error, err] = useState("");
  const personal = mode === "Profile" || mode === "Sign up";
  useEffect(() => {
    if (app.user && !app.account)
      cloud?.auth.getUser().then(({ data }) => {
        const n = data.user?.user_metadata || {};
        F(n.first || n.full_name?.split(" ")[0] || "");
        L(n.last || n.full_name?.split(" ").slice(1).join(" ") || "");
        C(n.handle);
      });
  }, []);
  async function submit(google = false) {
    if (!cloud) return err("This build needs a Supabase connection.");
    wait(true);
    err("");
    try {
      if (google) {
        const { data, error } = await cloud.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo, skipBrowserRedirect: true },
        });
        if (error) throw error;
        if (window.desktop)
          check(
            await cloud.auth.exchangeCodeForSession(
              await window.desktop.login(data.url),
            ),
          );
        else location.assign(data.url);
      } else if (mode === "Profile") {
        await rpc("profile", { first, last, handle });
        app.loadAccount(await rpc("account"));
        app.show(app.account?.spaces.length ? "Spaces" : "New workspace");
      } else if (mode === "Sign up") {
        const result = await cloud.auth.signUp({
          email,
          password,
          options: {
            data: { first, last, handle },
            emailRedirectTo: redirectTo,
          },
        });
        check(result);
        if (!result.data.session) {
          setMode("Log in");
          err("Check your email to confirm your account. Then log in here.");
          if (window.desktop)
            window.desktop
              .login("email")
              .then(async (code) =>
                check(await cloud!.auth.exchangeCodeForSession(code)),
              )
              .catch(app.error);
        }
      } else if (mode === "Forgot password") {
        sessionStorage.setItem("reset", "1");
        check(await cloud.auth.resetPasswordForEmail(email, { redirectTo }));
        err("Open the reset link on this device with the app open.");
        if (window.desktop)
          check(
            await cloud.auth.exchangeCodeForSession(
              await window.desktop.login("email"),
            ),
          );
      } else if (mode === "Reset password") {
        check(await cloud.auth.updateUser({ password }));
        sessionStorage.removeItem("reset");
        app.show();
        app.toast("Password updated");
      } else check(await cloud.auth.signInWithPassword({ email, password }));
    } catch (e: any) {
      err(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <Modal
      title={mode === "Profile" && !app.account ? "Finish your profile" : mode}
    >
      {mode === "Profile" && (
        <div className="accountStatus">
          <div className="row">
            <Check /> Signed in as {app.email}
          </div>
          {!app.account && (
            <small>
              Save your profile to create or join a synced workspace. Your local
              pages stay on this device.
            </small>
          )}
        </div>
      )}
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {["Log in", "Sign up"].includes(mode) && (
          <>
            <p className="muted">
              Sign in to Motion, an independent school workspace.
            </p>
            <button
              type="button"
              disabled={busy}
              className="outline center"
              onClick={() => submit(true)}
            >
              <b aria-hidden="true" style={{ color: "#4285f4" }}>
                G
              </b>{" "}
              Continue with Google
            </button>
            <hr />
          </>
        )}
        {personal && (
          <>
            <div className="row">
              <input
                required
                maxLength={64}
                value={first}
                onChange={(e) => F(e.target.value)}
                placeholder="First name"
              />
              <input
                required
                maxLength={64}
                value={last}
                onChange={(e) => L(e.target.value)}
                placeholder="Last name"
              />
            </div>
            <label>
              Username
              <div className="row">
                @
                <input
                  required
                  placeholder="first.last"
                  maxLength={30}
                  pattern="[a-z0-9][a-z0-9_.]{2,29}"
                  title="Use 3–30 letters, numbers, dots or underscores."
                  value={handle}
                  onChange={(e) =>
                    C(e.target.value.toLowerCase().replace(/^@/, ""))
                  }
                />
              </div>
            </label>
            <small>Friends can invite you using this handle.</small>
          </>
        )}
        {!["Profile", "Reset password"].includes(mode) && (
          <input
            required
            type="email"
            autoComplete="email"
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        )}
        {!["Profile", "Forgot password"].includes(mode) && (
          <input
            required
            minLength={8}
            type="password"
            placeholder="Password · 8 characters or more"
            autoComplete={
              mode === "Log in" ? "current-password" : "new-password"
            }
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
        {error && <p role="status">{error}</p>}
        <button className="primary center" disabled={busy}>
          {busy
            ? "Please wait…"
            : mode === "Profile"
              ? "Save profile"
              : mode === "Forgot password"
                ? "Send reset link"
                : mode}
        </button>
      </form>
      {!app.user && (
        <div className="row">
          <button
            onClick={() => {
              setMode(mode === "Log in" ? "Sign up" : "Log in");
              err("");
            }}
          >
            {mode === "Log in" ? "Sign up" : "Log in"}
          </button>
          <i />
          {mode === "Log in" && (
            <button
              onClick={() => {
                setMode("Forgot password");
                err("");
              }}
            >
              Forgot password?
            </button>
          )}
        </div>
      )}
      {app.user && (
        <button onClick={() => cloud?.auth.signOut({ scope: "local" })}>
          Log out
        </button>
      )}
    </Modal>
  );
}
export function Spaces() {
  return (
    <div className="pop workspace">
      <div className="row">
        <Icon value={app.space.icon} size={30} />
        <div>
          <b>{app.space.name}</b>
          <small>
            {app.space === localSpace
              ? "On this device"
              : "@" +
                app.space.from +
                " · " +
                (app.space.owner ? "Owner" : "Member")}
          </small>
        </div>
      </div>
      <hr />
      {app.space.owner && (
        <button onClick={() => app.show("Rename workspace")}>
          <PenLine /> Rename workspace
        </button>
      )}
      <button onClick={() => app.show("Settings")}>
        <Settings />
        Settings
      </button>
      <button onClick={() => app.show("Share")}>
        <Users />
        Invite members
      </button>
      <button onClick={() => app.show("Profile")}>
        <UserRound />
        {app.user ? "My profile" : "Log in or sign up"}
      </button>
      <hr />
      <small>{app.email || "Workspaces"}</small>
      {[
        localSpace,
        ...(app.account?.spaces.filter((s) => s.accepted) || []),
      ].map((s) => (
        <button key={s.id} onClick={() => app.switchSpace(s).catch(app.error)}>
          <Icon value={s.icon} /> <span className="cut">{s.name}</span>
          <i />
          {app.space.id === s.id && <Check />}
        </button>
      ))}
      <button className="accent" onClick={() => app.show("New workspace")}>
        <Plus /> New workspace
      </button>
      {app.user && (
        <>
          <hr />
          <button onClick={() => cloud?.auth.signOut({ scope: "local" })}>
            Log out
          </button>
        </>
      )}
    </div>
  );
}
export function NewSpace() {
  const [name, N] = useState(""),
    [copy, C] = useState(app.modal === "Share" && !!app.current),
    [busy, B] = useState(false);
  if (!app.account) return <Account />;
  async function create() {
    B(true);
    try {
      const root = app.active;
      const branch = copy
        ? app.visible.filter((p) =>
            ancestors(app.pages, p.id).some((a) => a.id === root),
          )
        : [];
      const ids = new Map(branch.map((p) => [p.id, uid()]));
      const pages = branch.map((p) => ({
        ...p,
        id: ids.get(p.id),
        parent: ids.get(p.parent) || "",
      }));
      const id = await rpc("create", { name, pages });
      const acct = await rpc("account");
      app.loadAccount(acct);
      await app.switchSpace(acct.spaces.find((s: Space) => s.id === id));
      if (pages.length) app.go(ids.get(root)!);
      app.show("Share");
    } catch (e) {
      app.error(e);
    } finally {
      B(false);
    }
  }
  return (
    <Modal title="New workspace">
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          create();
        }}
      >
        <small>
          Create a synced space. Only you have access until you invite someone.
        </small>
        <input
          autoFocus
          required
          maxLength={65}
          placeholder="Workspace name"
          value={name}
          onChange={(e) => N(e.target.value)}
        />
        {app.current && (
          <label>
            <input
              type="checkbox"
              checked={copy}
              onChange={(e) => C(e.target.checked)}
            />{" "}
            Copy this page and its subpages
          </label>
        )}
        <button className="primary center" disabled={busy || !name.trim()}>
          Create workspace
        </button>
      </form>
    </Modal>
  );
}
type Member = { me: boolean; handle: string; name: string; accepted: boolean };
export function People() {
  const [members, M] = useState<Member[]>([]),
    [handle, H] = useState("");
  const space = app.space.id;
  const refresh = () => rpc("members", { space }).then(M).catch(app.error);
  useEffect(() => {
    if (app.space !== localSpace) {
      refresh();
      const t = setInterval(refresh, 10000);
      return () => clearInterval(t);
    }
  }, [space]);
  if (app.space === localSpace)
    return (
      <>
        <p>
          This workspace lives on this device. Create a synced workspace to
          invite people.
        </p>
        <button className="primary" onClick={() => app.show("New workspace")}>
          {app.user ? "New workspace" : "Log in or sign up"}
        </button>
      </>
    );
  return (
    <>
      <p>Members can read and edit all pages in {app.space.name}.</p>
      {app.space.owner && (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            rpc("invite", { space, handle: handle.trim().replace(/^@/, "") })
              .then(() => {
                H("");
                app.toast("Invitation added to their inbox");
                refresh();
              })
              .catch(app.error);
          }}
        >
          <input
            required
            value={handle}
            placeholder="@username"
            onChange={(e) => H(e.target.value)}
          />
          <button className="primary">Invite</button>
        </form>
      )}
      {app.space.owner && (
        <>
          <Switch
            label="Add members via link"
            value={!!app.space.invite}
            set={(enabled) =>
              rpc("link", { space, enabled })
                .then(() => app.sync())
                .catch(app.error)
            }
          />
          {app.space.invite && (
            <div className="row">
              <small>Anyone with this link can join. Paste it in Inbox.</small>
              <button
                className="outline"
                onClick={() =>
                  navigator.clipboard
                    .writeText("motion-notes://join/" + app.space.invite)
                    .then(() => app.toast("Invite link copied"))
                    .catch(app.error)
                }
              >
                Copy link
              </button>
            </div>
          )}
        </>
      )}
      <h3>Members · {members.filter((m) => m.accepted).length}</h3>
      {members.map((m) => (
        <Row
          key={m.handle}
          label={
            <>
              {m.name}
              <small>@{m.handle}</small>
            </>
          }
        >
          <small>
            {m.handle === app.space.from
              ? "Owner"
              : m.accepted
                ? "Member"
                : "Invited"}
          </small>
          {app.space.owner && !m.me && (
            <button
              onClick={() => {
                if (confirm("Remove @" + m.handle + " from this workspace?"))
                  rpc("remove", { space, handle: m.handle })
                    .then(refresh)
                    .catch(app.error);
              }}
            >
              Remove
            </button>
          )}
        </Row>
      ))}
      {!app.space.owner && (
        <button
          onClick={() => {
            if (confirm("Leave this workspace?"))
              rpc("leave", { space })
                .then(() => app.sync())
                .catch(app.error);
          }}
        >
          Leave workspace
        </button>
      )}
    </>
  );
}
export function Inbox() {
  const [link, L] = useState("");
  const pending = app.account?.spaces.filter((s) => !s.accepted) || [];
  return (
    <>
      <h3>Invitations</h3>
      {app.account ? (
        <form
          className="row"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const id = await rpc("join", {
                invite: link.trim().split("/").pop(),
              });
              const a = await rpc("account");
              app.loadAccount(a);
              await app.switchSpace(a.spaces.find((s: Space) => s.id === id));
            } catch (e) {
              app.error(e);
            }
          }}
        >
          <input
            placeholder="Paste invitation link"
            required
            value={link}
            onChange={(e) => L(e.target.value)}
          />
          <button className="primary">Join</button>
        </form>
      ) : (
        <button onClick={() => app.show("Profile")}>Log in or sign up</button>
      )}
      {!pending.length && <small>No pending invitations</small>}
      {pending.map((s) => (
        <Row
          label={
            <>
              {s.name}
              <small>From @{s.from}</small>
            </>
          }
          key={s.id}
        >
          <button
            onClick={() =>
              rpc("leave", { space: s.id })
                .then(() => app.sync())
                .catch(app.error)
            }
          >
            Decline
          </button>
          <button
            className="primary"
            onClick={() =>
              rpc("accept", { space: s.id })
                .then(() => app.switchSpace({ ...s, accepted: true }))
                .catch(app.error)
            }
          >
            Join
          </button>
        </Row>
      ))}
    </>
  );
}
