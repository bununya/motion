// The renderer can request a check or install, never supply a URL or executable.
function setupUpdates(updater, publish) {
  let status = "idle",
    lastPercent = -1;
  const busy = () =>
    ["checking", "downloading", "ready", "installing"].includes(status);
  function set(next, percent = 0) {
    if (status === next && percent === lastPercent) return;
    status = next;
    lastPercent = percent;
    publish(status, percent);
  }
  const fail = () => set("error");
  if (updater) {
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = false;
    updater.autoRunAppAfterInstall = false;
    updater.allowPrerelease = false;
    updater.on("error", fail);
    updater.on("update-available", () => set("downloading"));
    updater.on("update-not-available", () => set("current"));
    updater.on("download-progress", (p) => {
      if (status === "downloading")
        set(
          "downloading",
          Math.min(99, Math.max(0, Math.floor(p.percent || 0))),
        );
    });
    updater.on("update-downloaded", () => set("ready", 100));
  }
  return {
    async check() {
      if (!updater) return set("unsupported");
      if (busy()) return;
      set("checking");
      try {
        const result = await updater.checkForUpdates();
        if (!result) return fail();
        await result.downloadPromise;
      } catch {
        fail();
      }
    },
    install() {
      if (status !== "ready") return;
      set("installing");
      try {
        updater.quitAndInstall(false, false);
      } catch {
        fail();
      }
    },
  };
}
module.exports = setupUpdates;
