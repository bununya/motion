const {
  app,
  BrowserWindow,
  ipcMain,
  shell,
  session,
  dialog,
} = require("electron");
const path = require("node:path"),
  fs = require("node:fs"),
  http = require("node:http");
const setupUpdates = require("./updates.cjs");
const smoke = process.argv.includes("--smoke");
// Retain the local workspace for people who opened the first preview.
const legacyProfile = path.join(app.getPath("appData"), "Bununya Notion");
const currentProfile = path.join(app.getPath("appData"), "Bununya Motion");
const profile = smoke
  ? fs.mkdtempSync(path.join(app.getPath("temp"), "notebook-smoke-"))
  : fs.existsSync(legacyProfile) && !fs.existsSync(currentProfile)
    ? legacyProfile
    : currentProfile;
app.setPath("userData", profile);
app.setName("Motion");
let win,
  activeLogin,
  updates,
  status = "idle";
if (!smoke && !app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => {
  if (win) {
    win.restore();
    win.focus();
  }
});
function login(url) {
  if (activeLogin) activeLogin();
  if (url !== "email") {
    const u = new URL(url);
    if (
      u.origin !== "https://rxlobtvmifzbdfdisqox.supabase.co" ||
      u.pathname !== "/auth/v1/authorize" ||
      u.searchParams.get("provider") !== "google" ||
      u.searchParams.get("redirect_to") !== "http://localhost:3000/"
    )
      throw Error("Invalid sign-in request");
  }
  return new Promise((resolve, reject) => {
    const servers = [];
    let timer,
      closed = false;
    function end(err, code) {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      activeLogin = null;
      for (const s of servers) s.close();
      if (err) reject(Error(err));
      else {
        win?.focus();
        resolve(code);
      }
    }
    activeLogin = () => end("Login cancelled");
    timer = setTimeout(
      () => end("Sign-in timed out. Please try again."),
      300000,
    );
    const callback = (req, res) => {
      let u;
      try {
        u = new URL(req.url, "http://localhost:3000");
      } catch {
        res.writeHead(400);
        res.end();
        return;
      }
      const code = u.searchParams.get("code");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      if (
        req.method !== "GET" ||
        req.headers.host !== "localhost:3000" ||
        u.pathname !== "/" ||
        (!code && !u.searchParams.has("error"))
      ) {
        res.writeHead(404);
        res.end();
        return;
      }
      const ok = code && !u.searchParams.has("error");
      res.end(
        ok
          ? "Return to Motion to finish signing in. You can close this tab."
          : "Sign-in did not finish. Return to Motion to try again.",
      );
      end(ok ? null : "Sign-in did not finish. Please try again.", code);
    };
    let ready = 0;
    for (const host of ["127.0.0.1", "::1"]) {
      const server = http.createServer(callback);
      servers.push(server);
      server.on("error", (e) => {
        if (e.code === "EADDRNOTAVAIL") listening();
        else
          end("Close the other app using localhost port 3000 and try again.");
      });
      server.listen(3000, host, listening);
    }
    function listening() {
      if (!closed && ++ready === 2 && url !== "email")
        shell.openExternal(url).catch((e) => end(e.message));
    }
  });
}
function external(url) {
  try {
    const u = new URL(url);
    if (u.protocol === "https:" && !u.username && !u.password)
      shell.openExternal(u.href).catch(() => {});
  } catch {}
}
app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler(
    (wc, permission, done, details) =>
      done(
        permission === "notifications" &&
          details.isMainFrame &&
          wc === win?.webContents,
      ),
  );
  session.defaultSession.setPermissionCheckHandler(
    (wc, permission) =>
      permission === "notifications" && wc === win?.webContents,
  );
  win = new BrowserWindow({
    title: "Motion",
    width: 1440,
    height: 940,
    minWidth: 520,
    minHeight: 460,
    backgroundColor: "#191919",
    show: !smoke,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webviewTag: false,
    },
  });
  const wc = win.webContents;
  wc.setWindowOpenHandler(({ url }) => {
    external(url);
    return { action: "deny" };
  });
  wc.on("will-navigate", (e, url) => {
    e.preventDefault();
    external(url);
  });
  const allowed = process.platform === "win32" && app.isPackaged && !smoke;
  updates = setupUpdates(
    allowed ? require("electron-updater").autoUpdater : null,
    (s, n) => (status = s + (s === "downloading" ? " " + n + "%" : "")),
  );
  function handle(name, fn) {
    ipcMain.handle(name, (e, arg) => {
      if (e.senderFrame !== wc.mainFrame) throw Error("Not permitted");
      return fn(arg);
    });
  }
  handle("login", login);
  // Renderer navigation is blocked, including location.reload(). Only reload
  // our own window here, without accepting a URL from the renderer.
  handle("reload-session", () => wc.reload());
  handle("update", (action) => {
    if (action === "check") updates.check();
    if (action === "install") updates.install();
    return allowed ? status : "Windows only";
  });
  handle("print", () => wc.print());
  if (smoke) {
    const timeout = setTimeout(() => app.exit(2), 30000);
    wc.on("console-message", (_, d) => {
      if (d.level === "error") console.error(d.message.slice(0, 300));
    });
    wc.once("did-finish-load", async () => {
      try {
        await wc.executeJavaScript(
          'new Promise(resolve=>{const timer=setInterval(()=>{if(document.querySelector(".home")&&document.querySelector("aside")&&!document.querySelector(".branch,.task")){clearInterval(timer);resolve(true)}},150)})',
        );
        await new Promise((resolve) => setTimeout(resolve, 900));
        if (wc.getTitle() !== "Motion" || app.getName() !== "Motion")
          throw Error("Incorrect application name");
        const shot = await wc.capturePage();
        fs.writeFileSync(
          path.join(app.getPath("temp"), "notebook-smoke.png"),
          shot.toPNG(),
        );
        clearTimeout(timeout);
        app.exit(shot.isEmpty() ? 3 : 0);
      } catch (e) {
        console.error(e);
        app.exit(1);
      }
    });
  }
  win.on("closed", () => {
    activeLogin?.();
    win = null;
    app.quit();
  });
  win.loadFile(path.join(__dirname, "../dist/index.html"));
});
