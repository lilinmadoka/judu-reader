"use strict";

const readerSettingsKey = "judu-reader.settings.v1";
const reviewRangeLabels = {all:"全部标记",cet4:"四级范围",cet6:"六级范围（含四级）",cet6extra:"六级新增词"};
const reviewIntensityLimits = {
  light:{new:5,due:12,quick:8},normal:{new:12,due:30,quick:15},
  intensive:{new:30,due:60,quick:30},unlimited:{new:Infinity,due:Infinity,quick:Infinity},
};
const customReviewFields = {new:"reviewNewLimit",due:"reviewDueLimit",quick:"reviewQuickLimit"};
const reviewShortcutDefaults = {
  keyRemember:"1",keyForgot:"2",keyCorrect:"1",keyWrong:"2",keyNext:"1",keyUndo:"u",
  keyQuick1:"1",keyQuick2:"2",keyQuick3:"3",keyQuick4:"4",keyQuickForgot:"5",
};
const shortcutGroups = [
  ["keyRemember","keyForgot","keyUndo"],["keyCorrect","keyWrong","keyUndo"],
  ["keyNext","keyUndo"],["keyQuick1","keyQuick2","keyQuick3","keyQuick4","keyQuickForgot","keyUndo"],
];
const defaultReaderSettings = {
  autoPronounce:false,reviewPronounce:true,idleEnabled:true,idleMinutes:5,insertDiscrimination:true,
  recallSeconds:5,meaningSeconds:5,quickAnswerSeconds:5,quickFeedbackSeconds:5,order:"source",
  reviewRange:"all",reviewIntensity:"normal",reviewNewLimit:12,reviewDueLimit:30,reviewQuickLimit:15,
  ...reviewShortcutDefaults,
};

function reviewShortcut(value) {
  const key = typeof value === "string" ? value.toLowerCase() : "";
  return /^(?:[a-z0-9]|arrow(?:up|down|left|right))$/.test(key) ? key : "";
}
function reviewKeyLabel(key) {
  return ({arrowup:"↑",arrowdown:"↓",arrowleft:"←",arrowright:"→"})[key] || key.toUpperCase();
}
function conflictingReviewKeys(values) {
  return shortcutGroups.some((group) => {
    const enabled = group.map((name) => values[name]).filter(Boolean);
    return new Set(enabled).size !== enabled.length;
  });
}
function reviewRoundLimit(mode, settings = readerSettings) {
  if (mode === "consolidate") mode = "new";
  return settings.reviewIntensity === "custom" ? settings[customReviewFields[mode]] : reviewIntensityLimits[settings.reviewIntensity][mode];
}

function decodeReaderSettings(raw) {
  const settings = {...defaultReaderSettings};
  for (const key of ["autoPronounce","reviewPronounce","idleEnabled","insertDiscrimination"]) {
    if (typeof raw?.[key] === "boolean") settings[key] = raw[key];
  }
  for (const key of ["idleMinutes","recallSeconds","meaningSeconds","quickAnswerSeconds","quickFeedbackSeconds"]) {
    const value = raw?.[key];
    if (Number.isInteger(value) && value >= 1 && value <= 120) settings[key] = value;
  }
  if (raw?.order === "shuffle") settings.order = "shuffle";
  if (Object.hasOwn(reviewRangeLabels,raw?.reviewRange)) settings.reviewRange = raw.reviewRange;
  if (Object.hasOwn(reviewIntensityLimits,raw?.reviewIntensity) || raw?.reviewIntensity === "custom") settings.reviewIntensity = raw.reviewIntensity;
  for (const key of Object.values(customReviewFields)) {
    const value = raw?.[key];
    if (Number.isInteger(value) && value >= 1 && value <= 500) settings[key] = value;
  }
  const shortcuts = {};
  for (const [key,fallback] of Object.entries(reviewShortcutDefaults)) {
    shortcuts[key] = raw?.[key] === "" ? "" : reviewShortcut(raw?.[key]) || fallback;
  }
  if (!conflictingReviewKeys(shortcuts)) Object.assign(settings,shortcuts);
  return settings;
}

const legacyReviewSettings = readLocal("judu-reader.article-review",null);
const readerSettings = decodeReaderSettings(readLocal(readerSettingsKey,{
  quickAnswerSeconds:legacyReviewSettings?.answer,
  quickFeedbackSeconds:legacyReviewSettings?.feedback,
  order:legacyReviewSettings?.order,
}));

function bindReaderSettings({onOpen,onClose}) {
  const dialog = get("reader-settings"), form = get("reader-settings-form");
  const status = get("reader-settings-status");
  let saved = false;

  function showLimits(settings) {
    const custom = settings.reviewIntensity === "custom";
    get("reader-custom-limits").hidden = !custom;
    for (const key of Object.values(customReviewFields)) form.elements[key].disabled = !custom;
    const limits = ["new","due","quick"].map((mode) => reviewRoundLimit(mode,settings));
    get("reader-limit-help").textContent = custom ? "每项可设 1–500 张。" :
      Number.isFinite(limits[0]) ? `每批巩固和新词 ${limits[0]} 张 · 到期 ${limits[1]} 张 · 快测 ${limits[2]} 张` : "一批复习本篇所有符合条件的卡片。";
  }

  function fill(settings) {
    for (const [key,value] of Object.entries(settings)) {
      const field = form.elements.namedItem(key);
      if (field.type === "checkbox") field.checked = value;
      else field.value = field.hasAttribute("data-review-key") ? reviewKeyLabel(value) : value;
      if (field.hasAttribute("data-review-key")) field.dataset.key = value;
    }
    form.elements.idleMinutes.disabled = !settings.idleEnabled;
    showLimits(settings);
  }

  get("reader-settings-toggle").onclick = () => {
    fill(readerSettings);
    saved = false;
    dialog.showModal();
    onOpen();
  };
  form.elements.idleEnabled.onchange = () => {
    form.elements.idleMinutes.disabled = !form.elements.idleEnabled.checked;
  };
  form.elements.reviewIntensity.onchange = () => showLimits({...readerSettings,reviewIntensity:form.elements.reviewIntensity.value});
  form.addEventListener("keydown",(event) => {
    const field = event.target.closest("[data-review-key]");
    if (!field || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const clear = event.key === "Backspace" || event.key === "Delete";
    const key = reviewShortcut(event.key);
    if (!clear && !key) return;
    event.preventDefault();
    field.dataset.key = key;
    field.value = reviewKeyLabel(key);
    status.textContent = "";
  });
  get("reader-settings-defaults").onclick = () => fill(defaultReaderSettings);
  get("reader-settings-cancel").onclick = () => dialog.close();
  form.addEventListener("invalid",(event) => {
    const group = event.target.closest("details");
    if (group) group.open = true;
  },true);
  form.onsubmit = (event) => {
    event.preventDefault();
    const values = Object.fromEntries(Object.keys(defaultReaderSettings).map((key) => {
      const field = form.elements.namedItem(key);
      const value = field.hasAttribute("data-review-key") ? field.dataset.key :
        field.type === "checkbox" ? field.checked :
        field.type === "number" ? (Number.isFinite(field.valueAsNumber) ? field.valueAsNumber : readerSettings[key]) : field.value;
      return [key,value];
    }));
    if (conflictingReviewKeys(values)) {
      status.textContent = "同一阶段的操作请使用不同的键。回想和核对可以共用键位。";
      return;
    }
    const next = decodeReaderSettings(values);
    try {
      localStorage.setItem(readerSettingsKey,JSON.stringify(next));
    } catch {
      status.textContent = "浏览器暂时无法保存设置。";
      return;
    }
    Object.assign(readerSettings,next);
    saved = true;
    dialog.close();
  };
  dialog.onclose = () => {
    status.textContent = "";
    onClose(saved);
    if (saved) flash("设置已保存");
  };
}
