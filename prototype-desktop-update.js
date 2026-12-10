(() => {
  if (document.querySelector('meta[name="judu-preview"]')) {
    const button = document.getElementById("desktop-update-toggle");
    button.setAttribute("aria-label","句读词典预览");
    button.setAttribute("title","句读词典预览");
    button.removeAttribute("aria-haspopup");
    button.removeAttribute("aria-controls");
    return;
  }
  const toggle = document.getElementById("desktop-update-toggle");
  const dialog = document.getElementById("desktop-update-dialog");
  const logoCurrent = document.getElementById("desktop-logo-current");
  const logoLatest = document.getElementById("desktop-logo-latest");
  const dialogVersion = document.getElementById("desktop-update-version");
  const dialogMessage = document.getElementById("desktop-update-message");
  const dialogTime = document.getElementById("desktop-update-time");
  const progress = document.getElementById("desktop-update-progress");
  const action = document.getElementById("desktop-update-action");
  const native = window.webkit?.messageHandlers?.juduUpdate;
  const labels = {
    checking:"正在连接 GitHub 检查新版本。",
    downloading:"正在下载并校验签名。你可以继续阅读。",
    ready:native ? "新版已经下载并校验，可以现在安装。" : "新版已经下载并校验。从原来的桌面「句读」图标再打开一次即可安装。",
    applying:"正在更新程序并保留本机资料。",
    installed:"更新已安装。新版已生效，可以接着学习。",
    current:"已检查，当前使用的是最新版。",
    error:native ? "联网检查或签名校验未完成。你可以继续使用当前版本，或点下方重试。" :
      "联网检查或签名校验未完成。你可以继续阅读，稍后从原桌面图标打开重试。",
  };
  const releaseEndpoint = "https://api.github.com/repos/lilinmadoka/judu-reader/releases/latest";
  const releaseCheckInterval = 15 * 60 * 1000;
  let lastReleaseCheck = 0;
  let publishedVersion = "";
  let checkedVersion = "";
  let lastStatus = null;

  function version(value) {
    return typeof value === "string" && /^\d+\.\d+\.\d+$/.test(value) ? value : "";
  }

  function isNewer(candidate, reference) {
    if (!candidate) return false;
    if (!reference) return true;
    const candidateParts = candidate.split(".").map(Number);
    const referenceParts = reference.split(".").map(Number);
    const change = candidateParts.findIndex((part, index) => part !== referenceParts[index]);
    return change >= 0 && candidateParts[change] > referenceParts[change];
  }

  const pageVersion = version(document.querySelector('meta[name="judu-version"]')?.content);

  function render() {
    const currentVersion = version(lastStatus?.current) || pageVersion;
    const latestVersion = isNewer(publishedVersion, checkedVersion) ? publishedVersion : checkedVersion;
    const updateAvailable = Boolean(currentVersion) && isNewer(latestVersion, currentVersion);
    const phase = lastStatus?.phase;
    logoCurrent.textContent = currentVersion ? "v" + currentVersion : "—";
    logoLatest.textContent = latestVersion ? "v" + latestVersion : "尚未检查";
    toggle.toggleAttribute("data-update-available", updateAvailable);
    toggle.setAttribute("aria-label", updateAvailable ? "句读程序更新，有新版可用" : "句读程序更新");
    dialogVersion.textContent = "当前 " + logoCurrent.textContent + " · 最新 " + logoLatest.textContent;

    let message = labels[phase] || (latestVersion ? "当前使用的是最新版。" : "尚未查到最新版本。");
    if (updateAvailable && [undefined,"current","installed"].includes(phase)) {
      const instructions = native ? "可以检查并下载更新。" :
        lastStatus ? "从原来的桌面「句读」图标再次打开即可检查和下载。也可以前往下载页面。" : "可前往下载页面获取。";
      message = "发现新版。" + instructions;
    }
    if (dialogMessage.textContent !== message) dialogMessage.textContent = message;

    const percent = Number.isFinite(lastStatus?.percent) ? Math.max(0,Math.min(100,Math.round(lastStatus.percent))) : null;
    progress.hidden = phase !== "downloading";
    if (percent === null) progress.removeAttribute("value");
    else progress.value = percent;
    const time = Number.isFinite(lastStatus?.at) && lastStatus.at > 0 ? new Date(lastStatus.at) : null;
    dialogTime.textContent = time ? "状态更新时间 " + time.toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}) : "";
    action.hidden = !native || ["checking","downloading","applying"].includes(phase);
    action.textContent = phase === "ready" ? "安装并重载" : phase === "error" ? "重试" : "检查更新";
  }

  window.renderJuDuDesktopUpdate = (status) => {
    if (!status || !Object.hasOwn(labels,status.phase)) return;
    lastStatus = status;
    const next = version(status.next);
    if (next) checkedVersion = next;
    else if (["current","installed"].includes(status.phase)) checkedVersion = version(status.current) || pageVersion;
    render();
  };

  // The release tag only drives the notice. The desktop launchers still verify the signed installer.
  async function checkPublishedVersion() {
    if (document.hidden || Date.now() - lastReleaseCheck < releaseCheckInterval) return;
    lastReleaseCheck = Date.now();
    try {
      const response = await fetch(releaseEndpoint, {cache:"no-cache"});
      if (!response.ok) return;
      const release = await response.json();
      const next = /^windows-program-v(\d+\.\d+\.\d+)$/.exec(release.tag_name)?.[1];
      if (!next) return;
      publishedVersion = next;
      render();
    } catch {
      // Keep the last known versions when the release page is unavailable.
    }
  }

  toggle.onclick = () => {
    dialog.showModal();
    checkPublishedVersion();
  };
  toggle.onkeydown = (event) => {
    if (event.key === "Escape") toggle.setAttribute("data-tooltip-dismissed", "");
  };
  for (const event of ["pointerenter","focus"]) {
    toggle.addEventListener(event, () => toggle.removeAttribute("data-tooltip-dismissed"));
  }
  action.onclick = () => {
    if (!native) return;
    const apply = lastStatus?.phase === "ready";
    window.renderJuDuDesktopUpdate({...lastStatus,phase:apply ? "applying" : "checking",at:Date.now()});
    native.postMessage(apply ? "apply" : "check");
  };

  render();
  window.addEventListener("focus", checkPublishedVersion);
  document.addEventListener("visibilitychange", checkPublishedVersion);
  setInterval(checkPublishedVersion, releaseCheckInterval);
  checkPublishedVersion();

  if (location.protocol !== "file:" || native) return;
  function refresh() {
    if (document.hidden) return;
    const status = document.createElement("script");
    status.src = "./judu-update-status.js?" + Date.now();
    status.onload = status.onerror = () => status.remove();
    document.head.append(status);
  }
  refresh();
  setInterval(refresh,3000);
})();
