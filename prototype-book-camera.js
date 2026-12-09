"use strict";

function createBookCamera({reader,workspace,onMove,onForward,onUserMove,adjacent,openAdjacent}) {
  const frame = get("book-viewport"), camera = get("book-camera"), stock = get("book-stocks");
  const flow = reader.querySelector(".paper"), controls = get("book-controls"), status = get("book-folio");
  const buttons = [...controls.querySelectorAll("button[data-book-camera]")];
  const words = new Map();
  const markedPaper = createTapeLayer(get("book-tapes"));
  let enabled = false, layout, sheet = 0, overview = false, pose, motion, scheduled = 0, ready, drag;

  function unproject(read) {
    const transform = camera.style.transform;
    camera.style.setProperty("transform","none","important");
    try { return read(); }
    finally { camera.style.transform = transform; }
  }

  function displayPose(position) {
    pose = position;
    const {width,height} = layout;
    camera.style.transform = "translate3d(" + width/2 + "px," + height/2 + "px,0) " +
      "scale(" + pose.zoom + ") perspective(2600px) rotateX(" + pose.pitch + "deg) " +
      "rotateY(" + pose.yaw + "deg) translate3d(" + -pose.center + "px," + -height/2 + "px,0)";
  }

  function targetPose(index = sheet,wide = overview) {
    const {width,leaf,step} = layout;
    if (wide) return {center:Math.floor(index/2)*step*2+(step+leaf)/2,
      zoom:Math.min(.96,(width-18)/(step+leaf+18)),pitch:5,yaw:0};
    return {center:index*step+leaf/2,zoom:1,pitch:0,yaw:0};
  }

  function visibleSpreads(from = sheet,to = sheet) {
    const low = Math.floor(Math.min(from,to)/2)*2*layout.step;
    const high = (Math.floor(Math.max(from,to)/2)*2+1)*layout.step + layout.leaf;
    camera.style.setProperty("--spread-start",(low-9)+"px");
    camera.style.setProperty("--spread-end",(high+9)+"px");
  }

  function columnAt(x,start,step) {
    return Math.max(0,Math.floor((x-start+4)/step));
  }

  function sheetFor(element) {
    if (!element || !layout) return null;
    const rects = layout.columns.get(element);
    if (rects) return rects[0];
    return unproject(() => {
      const block = [...element.getClientRects()].find((rect) => rect.width > 0 && rect.height > 0);
      const start = flow.getBoundingClientRect().left;
      return block ? Math.min(layout.count-1,columnAt(block.left,start,layout.step)) : null;
    });
  }

  function renderStocks() {
    const spreadCount = Math.ceil(layout.count/2);
    stock.innerHTML = Array.from({length:spreadCount},(_,index) =>
      '<div class="book-spread" style="--spread:' + index + '">' +
      '<i class="book-leaf"></i><i class="book-leaf"></i><i class="book-binding"></i>' +
      (index === Math.floor(sheet/2) ? '<i class="book-tail"></i>' : '') + '</div>').join("");
  }

  function updateControls() {
    if (!layout) return;
    const left = sheet - sheet%2, right = left + 1;
    const canGoLeft = sheet > 0 || Boolean(adjacent(-1));
    const canGoRight = sheet < layout.count-1 || Boolean(adjacent(1));
    status.textContent = overview ? (left+1) + (right < layout.count ? "–" + (right+1) : "") + " / " + layout.count :
      (sheet+1) + " / " + layout.count;
    for (const button of buttons) {
      const action = button.dataset.bookCamera;
      button.disabled = {
        previous:!canGoLeft,
        next:!canGoRight,
        right:right >= layout.count,
      }[action] ?? false;
      if (["left","right","overview"].includes(action)) {
        button.setAttribute("aria-pressed",String(action === (overview ? "overview" : sheet%2 === 0 ? "left" : "right")));
      }
    }
  }

  function stopMotion() {
    if (!motion) return;
    cancelAnimationFrame(motion.frame);
    motion.leaf?.remove();
    const finish = motion.resolve;
    motion = null;
    finish(false);
  }

  function movingLeaf(from,to) {
    if (Math.floor(from/2) === Math.floor(to/2)) return null;
    const forward = to > from, faceIndex = forward ? from - from%2 + 1 : from - from%2;
    if (faceIndex >= layout.count) return null;
    const leaf = document.createElement("div");
    leaf.className = "book-turned-leaf";
    leaf.dataset.direction = forward ? "forward" : "back";
    leaf.style.left = (faceIndex*layout.step) + "px";
    const face = document.createElement("div");
    face.className = "book-turn-face";
    const copy = flow.cloneNode(true);
    copy.inert = true;
    copy.removeAttribute("id");
    for (const element of copy.querySelectorAll("[id],[name],[data-token],[data-sentence],[data-question],[data-question-note]")) {
      for (const attribute of ["id","name","data-token","data-sentence","data-question","data-question-note"]) {
        element.removeAttribute(attribute);
      }
    }
    copy.style.left = (layout.padding-faceIndex*layout.step) + "px";
    face.append(copy);
    const reverse = document.createElement("div");
    reverse.className = "book-turn-back";
    leaf.append(face,reverse);
    leaf.setAttribute("aria-hidden","true");
    camera.append(leaf);
    return leaf;
  }

  function tween(start,to,{duration,turn,fromAngle = 0,toAngle = 0,arcAmount = 0,settle}) {
    const sign = Math.sign(to.center-start.center);
    const begin = performance.now();
    return new Promise((resolve) => {
      const tick = (time) => {
        const elapsed = Math.min(1,(time-begin)/duration);
        const t = elapsed*tEase(elapsed);
        const arc = Math.sin(t*Math.PI)*arcAmount;
        displayPose({center:start.center+(to.center-start.center)*t,
          zoom:start.zoom+(to.zoom-start.zoom)*t - .055*arc,
          pitch:start.pitch+(to.pitch-start.pitch)*t+2.5*arc,
          yaw:start.yaw+(to.yaw-start.yaw)*t+3.4*sign*arc});
        if (turn) turn.style.transform = "rotateY(" + (fromAngle+(toAngle-fromAngle)*t) + "deg)";
        if (elapsed < 1) {
          motion.frame = requestAnimationFrame(tick);
          return;
        }
        turn?.remove();
        motion = null;
        settle();
        resolve(true);
      };
      motion = {resolve,leaf:turn,frame:requestAnimationFrame(tick)};
    });
  }

  function tEase(t) { return t*(3-2*t); }

  function navigate(value,{wide = false,animate = true,track = false,prepared = null} = {}) {
    if (!layout) return Promise.resolve(false);
    const dest = Math.max(0,Math.min(layout.count-1,value));
    if (dest === sheet && wide === overview && motion && !animate) {
      stopMotion();
      displayPose(targetPose());
      visibleSpreads();
      return Promise.resolve(true);
    }
    if (dest === sheet && wide === overview) return ready ?? Promise.resolve(true);
    const from = sheet, start = pose ?? targetPose();
    stopMotion();
    sheet = dest;
    overview = wide;
    if (Math.floor(from/2) !== Math.floor(dest/2)) renderStocks();
    updateControls();
    onMove(sheet);
    const to = targetPose();
    function settle() {
      displayPose(to);
      visibleSpreads();
      if (track && dest > from) onForward(words.get(dest) || null);
    }
    if (!animate || reduceMotion.matches) {
      prepared?.leaf?.remove();
      settle();
      return ready = Promise.resolve(true);
    }
    const turn = prepared?.leaf || movingLeaf(from,dest);
    visibleSpreads(from,dest);
    ready = tween(start,to,{duration:prepared ? 275 : turn ? 570 : 380,turn,
      fromAngle:prepared?.angle || 0,toAngle:dest > from ? -178 : 178,arcAmount:prepared ? .2 : 1,settle});
    return ready;
  }

  function layoutBook(anchor = words.get(sheet)) {
    if (!enabled || reader.closest("[hidden]")) return;
    const {width,height} = frame.getBoundingClientRect();
    if (width < 100 || height < 110) return;
    stopMotion();
    drag?.leaf?.remove();
    drag = null;
    workspace.removeAttribute("data-turn-drag");
    const limit = parseFloat(reader.style.getPropertyValue("--reading-width")) || 790;
    const pageRatio = {620:.96,790:1.12,940:1.27}[limit] || 1.12;
    const leaf = Math.floor(Math.min(width-22,limit+64,Math.max(400,height*pageRatio)));
    const padding = width < 535 ? 28 : 48;
    const step = leaf + 14;
    const contentHeight = Math.max(76,Math.floor(height)-120);
    Object.assign(camera.style,{"width":width+"px","height":height+"px"});
    const dimensions = {"--leaf-size":leaf,"--leaf-step":step,"--leaf-inset":padding,
      "--leaf-content":leaf-padding*2,"--leaf-body":contentHeight,"--leaf-height":contentHeight+62};
    for (const [name,value] of Object.entries(dimensions)) camera.style.setProperty(name,value+"px");
    const columns = new WeakMap();
    words.clear();
    const count = unproject(() => {
      const origin = flow.getBoundingClientRect().left;
      let highest = 0;
      for (const element of flow.querySelectorAll(".word, .sentence, .paragraph, .paragraph-translation, fieldset, .finish, .source, .paper-head, .questions, button, select")) {
        if (element.closest("[hidden]")) continue;
        const indices = [];
        for (const rect of element.getClientRects()) {
          if (!rect.width || !rect.height) continue;
          const index = columnAt(rect.left,origin,step);
          if (indices.at(-1) !== index) indices.push(index);
          if (index > highest) highest = index;
          if (element.matches("#passage .word") && !words.has(index)) words.set(index,element);
        }
        if (indices.length) columns.set(element,indices);
      }
      return highest+1;
    });
    layout = {width,height,leaf,step,padding,count,columns};
    sheet = sheetFor(anchor) ?? Math.min(sheet,count-1);
    renderStocks();
    updateControls();
    displayPose(targetPose());
    visibleSpreads();
    ready = Promise.resolve(true);
    onMove(sheet);
  }

  function schedule() {
    if (!enabled || scheduled) return;
    scheduled = requestAnimationFrame(() => {
      scheduled = 0;
      layoutBook();
      refreshTapes();
    });
  }

  function focus(element,animate = true) {
    if (!enabled) return null;
    if (!layout) layoutBook();
    const target = sheetFor(element);
    return target === null ? Promise.resolve(false) : navigate(target,{animate});
  }

  function command(action) {
    if (!layout) return;
    const first = sheet-sheet%2;
    const target = {left:first,right:first+1,previous:sheet-1,next:sheet+1,overview:sheet}[action];
    if (target < 0 || target >= layout.count) {
      if (action === "previous" || action === "next") {
        const direction = action === "previous" ? -1 : 1;
        const chapter = adjacent(direction);
        if (chapter) openAdjacent(chapter,direction);
      }
      return;
    }
    onUserMove();
    navigate(target,{wide:action === "overview",track:action !== "overview"});
  }

  controls.addEventListener("click",(event) => {
    const action = event.target.closest("[data-book-camera]")?.dataset.bookCamera;
    if (action) command(action);
  });
  reader.addEventListener("click",(event) => {
    if (!enabled || event.target.closest("button,input,select,summary,a,[data-token], .sentence[role=button]") ||
        !window.getSelection()?.isCollapsed) return;
    const hit = event.target.closest(".sentence, .paragraph, .paper-head");
    const index = sheetFor(hit);
    if (index !== null && (index !== sheet || overview)) navigate(index,{track:true});
  });
  reader.addEventListener("focusin",(event) => {
    if (!enabled || controls.contains(event.target)) return;
    const target = sheetFor(event.target);
    const visible = target === sheet || overview && Math.floor(target/2) === Math.floor(sheet/2);
    if (target !== null && !visible) focus(event.target,false);
  });
  document.addEventListener("keydown",(event) => {
    if (!enabled || workspace.hidden || get("idle-dialog").open || document.querySelector("dialog[open]") ||
        event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        event.target.closest("input,textarea,select,[contenteditable=true],#inspector")) return;
    const action = {ArrowLeft:"previous",ArrowRight:"next",PageUp:"previous",PageDown:"next"}[event.key];
    if (!action) return;
    event.preventDefault();
    command(action);
  });
  frame.addEventListener("pointerdown",(event) => {
    if (event.button !== 0 || !enabled || !layout || motion || reduceMotion.matches ||
        event.target.closest("button,input,select,summary,a,.sentence")) return;
    const bounds = frame.getBoundingClientRect();
    const paper = stock.children[Math.floor(sheet/2)]?.children[sheet%2]?.getBoundingClientRect();
    const outer = Math.min(event.clientX-bounds.left,bounds.right-event.clientX) < 34;
    const corner = paper && Math.min(Math.abs(event.clientX-paper.left),Math.abs(event.clientX-paper.right)) < 28 &&
      Math.min(Math.abs(event.clientY-paper.top),Math.abs(event.clientY-paper.bottom)) < 68;
    if (!(outer || corner || event.target.closest("[data-book-corner]"))) return;
    if (event.pointerType === "mouse") event.preventDefault();
    frame.setPointerCapture(event.pointerId);
    drag = {x:event.clientX,y:event.clientY,id:event.pointerId,initial:pose,
      angle:0,progress:0,started:performance.now()};
  });
  frame.addEventListener("pointermove",(event) => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX-drag.x, dy = event.clientY-drag.y;
    if (!drag.captured && (Math.abs(dx) < 12 || Math.abs(dx) < 1.5*Math.abs(dy))) return;
    const target = sheet + (dx < 0 ? 1 : -1);
    if (target < 0 || target >= layout.count) return;
    if (!drag.captured) {
      onUserMove();
      onMove(sheet);
      drag.captured = true;
      workspace.setAttribute("data-turn-drag","");
    }
    if (target !== drag.target) {
      drag.leaf?.remove();
      drag.leaf = movingLeaf(sheet,target);
      drag.target = target;
      visibleSpreads(sheet,target);
    }
    const next = targetPose(target,false);
    const fraction = drag.progress = Math.min(.92,Math.abs(dx)/(layout.width*.70));
    drag.angle = Math.sign(dx)*178*fraction;
    if (drag.leaf) drag.leaf.style.transform = "rotateY(" + drag.angle + "deg)";
    const initial = drag.initial;
    displayPose({center:initial.center+(next.center-initial.center)*fraction,
      zoom:initial.zoom+(next.zoom-initial.zoom)*fraction,
      pitch:initial.pitch+(next.pitch-initial.pitch)*fraction,
      yaw:Math.sign(target-sheet)*Math.sin(Math.PI*fraction)*3.4});
  },{passive:true});
  function release(event,canCommit) {
    if (drag?.id !== event.pointerId) return;
    const pending = drag;
    drag = null;
    workspace.removeAttribute("data-turn-drag");
    if (!pending.captured) return;
    if (canCommit && (pending.progress > .45 || (pending.progress > .14 && performance.now()-pending.started < 290))) {
      navigate(pending.target,{track:true,prepared:pending});
    } else {
      ready = tween(pose,pending.initial,{duration:205,turn:pending.leaf,fromAngle:pending.angle,
        settle:() => { displayPose(pending.initial); visibleSpreads(); }});
    }
  }
  frame.addEventListener("pointerup",(event) => release(event,true));
  frame.addEventListener("pointercancel",(event) => release(event,false));
  frame.addEventListener("lostpointercapture",(event) => release(event,false));
  if (typeof ResizeObserver === "function") new ResizeObserver(schedule).observe(frame);
  window.addEventListener("resize",schedule,{passive:true});
  if (document.fonts) void document.fonts.ready.then(schedule);

  return {
    active:() => enabled,
    setEnabled(value) {
      if (value === enabled) return;
      enabled = value;
      workspace.toggleAttribute("data-book-paging",value);
      controls.hidden = !value;
      if (value) {
        sheet = 0;
        overview = false;
        reader.scrollTop = 0;
        layoutBook(null);
      } else {
        stopMotion();
        layout = null;
        words.clear();
        camera.style.transform = "";
        stock.textContent = "";
      }
    },
    reset() {
      if (!enabled) return;
      sheet = 0;
      overview = false;
      layoutBook(null);
    },
    layout:layoutBook,
    schedule, focus,
    line:() => words.get(sheet),
    position:() => layout ? {sheet,overview} : null,
    restore(value) { if (value) return navigate(value.sheet,{wide:value.overview,animate:false}); },
    first() { if (enabled) return navigate(0,{animate:false}); },
    last() { if (enabled && layout) return navigate(layout.count-1,{animate:false}); },
    tapes(targets,key,peel) { if (layout) unproject(() => markedPaper(targets,key,peel)); },
  };
}
