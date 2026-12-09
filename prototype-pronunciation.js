"use strict";

let currentPronunciation;
let pendingPronunciation;
let offlineSpeechEngine;
let speechAudioContext;
window.speechSynthesis?.getVoices();

function pronunciationButton(text,language = "en") {
  const label = "播放 " + text + " 的发音";
  return '<button type="button" class="plain pronounce-button" data-pronounce="' + esc(text) +
    '" data-voice-language="' + esc(language) + '" title="' + esc(label) + '" aria-label="' + esc(label) + '">' +
    '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">' +
    '<path stroke-linejoin="round" d="M8.5 4.5 5 7H3v6h2l3.5 2.5z"/><path stroke-linecap="round" d="M11.5 7a4 4 0 0 1 0 6m2.5-8a7 7 0 0 1 0 10"/></svg></button>';
}

function cancelPendingPronunciation() {
  clearTimeout(pendingPronunciation);
  pendingPronunciation = undefined;
}

function queueLookupPronunciation(text,stillCurrent,language = "en") {
  cancelPendingPronunciation();
  pendingPronunciation = setTimeout(() => {
    pendingPronunciation = undefined;
    if (stillCurrent()) playPronunciation(text,{automatic:true,language});
  },500);
}

function loadOfflineSpeechEngine() {
  offlineSpeechEngine ??= new Promise((resolve,reject) => {
    // A classic script also loads from the Windows reader's file:// address.
    const script = document.createElement("script");
    script.src = "./prototype-flite-0-1-1.js";
    script.onload = () => {
      if (window.JuDuFlite) window.JuDuFlite.compile().then(resolve,reject);
      else reject(new Error("Offline voice unavailable"));
    };
    script.onerror = () => reject(new Error("Offline voice file could not load"));
    document.head.append(script);
  }).catch((error) => {
    offlineSpeechEngine = undefined;
    throw error;
  });
  return offlineSpeechEngine;
}

async function offlineSpeechWave(module,text) {
  const {WASI,File,OpenFile,PreopenDirectory} = window.JuDuFlite;
  const output = new File([]);
  const wasi = new WASI(["flite","-voice","slt","-t",text,"speech.wav"],[],[
    new OpenFile(new File([])),new OpenFile(new File([])),new OpenFile(new File([])),
    new PreopenDirectory(".",[["speech.wav",output]]),
  ],{debug:false});
  const instance = await WebAssembly.instantiate(module,{wasi_snapshot_preview1:wasi.wasiImport});
  if (wasi.start(instance) !== 0 || output.data.length <= 44) throw new Error("Offline voice failed");
  return output.data.slice().buffer;
}

async function playOfflinePronunciation(text,playback,automatic) {
  try {
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    speechAudioContext ??= new AudioEngine();
    const context = speechAudioContext;
    const [module] = await Promise.all([loadOfflineSpeechEngine(),context.resume()]);
    if (currentPronunciation !== playback) return;
    const phrase = text.trim().replace(/[‘’]/g,"'").slice(0,160);
    const wave = await offlineSpeechWave(module,phrase);
    if (currentPronunciation !== playback) return;
    const buffer = await context.decodeAudioData(wave);
    if (currentPronunciation !== playback) return;
    const source = playback.source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.onended = () => {
      playback.source = null;
      source.disconnect();
    };
    source.start();
  } catch {
    if (!automatic && currentPronunciation === playback) flash("离线语音未能播放。请确认句读已完整安装，再点一次喇叭。");
  }
}

function playWithSystemVoice(text,playback,automatic,language) {
  if (currentPronunciation !== playback) return;
  const offline = () => {
    if (isEnglishLanguage(language)) void playOfflinePronunciation(text,playback,automatic);
    else if (!automatic) flash("设备暂未提供" + languageLabel(language) + "语音，可在系统语言设置中添加。");
  };
  const synth = window.speechSynthesis;
  const primary = language.split("-")[0].toLowerCase();
  const standard = (lang) => lang.toLowerCase().replaceAll("_","-");
  const voices = synth?.getVoices().filter((voice) => voice.localService && standard(voice.lang).split("-")[0] === primary) || [];
  const preferred = language === "en" ? "en-us" : standard(language);
  const voice = voices.find((item) => standard(item.lang) === preferred) || voices[0];
  if (!voice || typeof SpeechSynthesisUtterance !== "function") { offline(); return; }
  const utterance = playback.utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = voice.lang;
  utterance.voice = voice;
  utterance.rate = .9;
  const stopWaiting = () => clearTimeout(playback.startTimer);
  const fallback = () => {
    if (currentPronunciation !== playback || playback.utterance !== utterance) return;
    stopWaiting();
    playback.utterance = null;
    synth.cancel();
    offline();
  };
  utterance.onstart = utterance.onend = stopWaiting;
  utterance.onerror = (event) => {
    stopWaiting();
    if (event.error !== "canceled" && event.error !== "interrupted") fallback();
  };
  playback.startTimer = setTimeout(fallback,1500);
  try { synth.speak(utterance); } catch { fallback(); }
}

function stopPronunciation(playback = currentPronunciation) {
  if (!playback || currentPronunciation !== playback) return;
  currentPronunciation = undefined;
  clearTimeout(playback.startTimer);
  playback.audio?.pause();
  if (playback.source) playback.source.stop();
  if (playback.utterance) window.speechSynthesis.cancel();
}

function playPronunciation(text,{automatic = false,language = "en"} = {}) {
  cancelPendingPronunciation();
  stopPronunciation();
  const playback = currentPronunciation = {};
  const useSystemVoice = () => playWithSystemVoice(text,playback,automatic,language);
  if (isEnglishLanguage(language) && location.protocol === "http:" && location.hostname === "127.0.0.1" && location.port === "18766") {
    playback.audio = new Audio("/pronounce?text=" + encodeURIComponent(text));
    void playback.audio.play().catch(useSystemVoice);
  } else useSystemVoice();
  return playback;
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-pronounce]");
  if (button) playPronunciation(button.dataset.pronounce,{language:button.dataset.voiceLanguage || "en"});
});
