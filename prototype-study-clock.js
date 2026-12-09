"use strict";

const STUDY_IDLE_MS = 5 * 60_000;

function createStudyClock(idleLimit = () => STUDY_IDLE_MS) {
  let phase = "idle", elapsed = 0, runningSince = null, lastInput = 0;

  function stopCounting(now) {
    if (runningSince === null) return;
    elapsed += Math.max(0,now-runningSince);
    runningSince = null;
  }

  function update(now,visible) {
    const limit = idleLimit();
    if (phase === "running" && now-lastInput >= limit) {
      stopCounting(lastInput+limit);
      phase = "confirm";
    }
    if (phase === "running" && visible) runningSince ??= now;
    else stopCounting(now);
    return {phase,visible,elapsed:elapsed+(runningSince === null ? 0 : Math.max(0,now-runningSince))};
  }

  function activity(now,visible,start = false) {
    update(now,visible);
    if (visible && (phase === "running" || (phase === "idle" && start))) {
      phase = "running";
      lastInput = now;
    }
    return update(now,visible);
  }

  function setRunning(running,now,visible) {
    update(now,visible);
    phase = running ? "running" : "paused";
    if (running) lastInput = now;
    return update(now,visible);
  }

  return {update,activity,setRunning};
}

function bindRelaxationScenes(dialog) {
  const sceneStorage = "judu-reader.relax-scene";
  const scenes = [...get("relax-scenes").content.querySelectorAll("img[data-scene]")];
  const panorama = get("relax-panorama"), label = get("relax-scene-name");
  const setScene = bindRelaxationView(dialog,panorama);
  let index = Math.max(0,scenes.findIndex((image)=>image.dataset.scene === readLocal(sceneStorage,"courtyard")));
  let request = 0;

  async function show(indexToShow) {
    index = (indexToShow + scenes.length) % scenes.length;
    const ticket = ++request;
    const source = scenes[index];
    const image = new Image();
    image.alt = "";
    image.dataset.scene = source.dataset.scene;
    image.dataset.relief = source.dataset.relief;
    image.decoding = "async";
    image.src = source.getAttribute("src");
    try { await image.decode(); }
    catch { if (ticket !== request || !dialog.open) return; }
    if (ticket !== request || !dialog.open) return;
    dialog.dataset.scene = image.dataset.scene;
    label.textContent = source.dataset.title;
    try { localStorage.setItem(sceneStorage,JSON.stringify(image.dataset.scene)); } catch {}
    if (!image.naturalWidth) return;
    // Keep the visible frame in place until the new image and its mesh are both ready.
    setScene(image);
    panorama.replaceChildren(image);
  }

  get("relax-previous").onclick = () => show(index-1);
  get("relax-next").onclick = () => show(index+1);
  dialog.addEventListener("keydown",event=>{
    if (!["ArrowLeft","ArrowRight"].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    show(index+(event.key === "ArrowLeft" ? -1 : 1));
  });
  dialog.addEventListener("close",()=>{
    if (dialog.open) return;
    const closed = ++request;
    const clear = () => {
      if (dialog.open || closed !== request) return;
      for (const image of panorama.children) stopEffect(image);
      panorama.replaceChildren();
    };
    if (reduceMotion.matches) clear();
    else setTimeout(clear,200);
  });
  return () => {
    const scene = scenes[index];
    dialog.dataset.scene = scene.dataset.scene;
    label.textContent = scene.dataset.title;
    show(index);
  };
}

function createStudyClockControls({studyClock,isReading,idleMinutes,idleDialog,onIdle,onRest,onDialogChange}) {
  const openRelaxationScene = bindRelaxationScenes(idleDialog);
  let manualRelax = false;
  function activity(start) {
    const state = studyClock.activity(Date.now(),!document.hidden,start);
    renderClock(state);
    return state;
  }
  function renderClock({phase,visible,elapsed}) {
    const seconds = Math.floor(elapsed/1000);
    const pad = (value) => String(value).padStart(2,"0");
    const hours = Math.floor(seconds/3600);
    const time = (hours ? pad(hours)+":" : "") + pad(Math.floor(seconds/60)%60) + ":" + pad(seconds%60);
    if (get("clock-time").textContent !== time) get("clock-time").textContent = time;
    get("study-clock").dataset.clock = phase === "running" && visible ? "running" : phase === "idle" ? "idle" : "paused";
    const label = {idle:"开始",paused:"继续",running:"暂停",confirm:"继续"}[phase];
    if (get("clock-toggle").textContent !== label) get("clock-toggle").textContent = label;
    get("clock-toggle").title = label+"计时 · "+time;
    const relaxing = phase === "confirm" || manualRelax;
    if (relaxing && visible && !idleDialog.open) {
      if (document.querySelector("dialog[open]")) return;
      onIdle();
      get("idle-description").textContent = manualRelax ? "计时已暂停。" :
        "连续 " + idleMinutes() + " 分钟没有操作，计时已暂停。";
      idleDialog.showModal();
      openRelaxationScene();
      onDialogChange();
    } else if (!relaxing && idleDialog.open) {
      idleDialog.close();
      onDialogChange();
    }
  }
  function sync() {
    renderClock(studyClock.update(Date.now(),!document.hidden && isReading()));
  }
  function setClockRunning(running) {
    manualRelax = false;
    renderClock(studyClock.setRunning(running,Date.now(),!document.hidden));
  }
  get("clock-relax").onclick = () => {
    manualRelax = true;
    renderClock(studyClock.setRunning(false,Date.now(),!document.hidden));
  };
  get("idle-continue").onclick = () => setClockRunning(true);
  get("idle-rest").onclick = () => {
    onRest();
    setClockRunning(false);
  };
  idleDialog.addEventListener("cancel",(event) => {
    event.preventDefault();
    setClockRunning(false);
  });
  get("clock-toggle").onclick = () => {
    const state = studyClock.update(Date.now(),!document.hidden);
    if (state.phase === "confirm") renderClock(state);
    else setClockRunning(state.phase !== "running");
  };
  setInterval(sync,300);
  return {sync,activity,setRunning:setClockRunning};
}
