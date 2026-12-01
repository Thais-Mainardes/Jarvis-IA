/*
 * Jarvis · Núcleo
 * Configuração vinda do perfil, estado global, utilitários, telas de boot/ativação e estados visuais.
 */
"use strict";

/* ═══════════════ CONSTANTES (perfil) ═══════════════ */
// voz: preferências do seletor no ⚙ (padrão = estilo mordomo: um pouco mais grave e pausado)
window.JV_VOICE = (() => { try { return JSON.parse(localStorage.getItem("jarvis_voice") || "null"); } catch (e) { return null; } })() || { name: "", rate: 0.96, pitch: 0.88 };

const PROFILE = window.JARVIS_PROFILE || {};
const CONFIG = Object.assign({
  name: "Jarvis", owner: "o usuário", address: "senhor", themeColor: "#a855f7",
  persona: "formal britânico", wakeWord: "ei jarvis", voiceGender: "masculina", model: "claude-sonnet-5-5"
}, PROFILE.config || {});

const AREA = {
  metas:       { label: "Metas",       color: "#fbbf24" },
  trabalho:    { label: "Carreira",    color: "#ff5547" },
  projetos:    { label: "Projetos",    color: "#8b7cff" },
  financas:    { label: "Finanças",    color: "#f7931a" },
  aprendizado: { label: "Aprendizado", color: "#2dd4ff" },
  saude:       { label: "Saúde",       color: "#10b981" },
  relacoes:    { label: "Relações",    color: "#ec4899" },
  meta:        { label: "Você",        color: "#8a90a6" }
};
const AREA_KEYS = Object.keys(AREA);

const DEFAULT_NOTES = (PROFILE.notes || []).map(n => Object.assign({}, n));

const REL = PROFILE.rel || [];

/* ═══════════════ ESTADO ═══════════════ */
const LS_KEY = "anthropic_key", LS_NOTES = "jarvis_notes";
const $ = id => document.getElementById(id);
function lsGet(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }
function lsSet(k,v){ try { localStorage.setItem(k,v); } catch(e){} }

let NOTES = loadNotes();
function loadNotes(){
  try {
    const raw = lsGet(LS_NOTES);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr) && arr.every(n => n && n.id && n.title)) return arr;
    }
  } catch(e){}
  return DEFAULT_NOTES.map(n => Object.assign({}, n));
}
function saveNotes(){ lsSet(LS_NOTES, JSON.stringify(NOTES)); }

const chatHistory = [];
let busy = false, micOn = false, awake = false, awakeTimer = null, recRunning = false;
let rec = null, voice = null, voiceIsMale = false, currentUtter = null, abortCtl = null, audioCtx = null;

const norm = s => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const f1 = n => n.toFixed(1);

/* ═══════════════ NOMES NA TELA ═══════════════ */
["bootName","actName","tbName","appName","botTag"].forEach(id => $(id).textContent = CONFIG.name.toUpperCase());
document.title = CONFIG.name;
$("injText").textContent = "✓ contexto injetado em todos os comandos do " + CONFIG.name;

/* ═══════════════ BOOT → ATIVAÇÃO → APP ═══════════════ */
setTimeout(() => {
  $("boot").classList.add("fade");
  setTimeout(() => { $("boot").classList.add("hidden"); $("activate").classList.remove("hidden"); }, 700);
}, 2200);

$("activateBtn").addEventListener("click", () => {
  try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch(e){}
  $("activate").classList.add("fade");
  $("app").classList.remove("hidden");
  requestAnimationFrame(() => $("app").classList.add("on"));
  setTimeout(() => $("activate").classList.add("hidden"), 700);
  renderAll();
  micOn = true;
  initRec();
  updateMicBtn();
  speak("Sistemas online. Estou ouvindo, " + CONFIG.address + ".", { followUp: 15000 });
});

/* ═══════════════ ESTADOS VISUAIS ═══════════════ */
let curState = "idle";
function setState(s){
  curState = s;
  document.body.className = "s-" + s;
  const st = $("status");
  if (s === "thinking") st.textContent = "Pensando…";
  else if (s === "speaking") st.textContent = "Falando…";
  else if (s === "listening") st.textContent = awake ? "Ouvindo… pode falar" : "Aguardando";
  else st.textContent = micOn ? "Pronto" : "Microfone desligado";
}
function showNotice(msg){ const n = $("notice"); n.textContent = msg; n.classList.add("show"); }
function hideNotice(){ $("notice").classList.remove("show"); }

function chime(){
  if (!audioCtx) return;
  try {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime;
    o.type = "sine"; o.frequency.setValueAtTime(660, t); o.frequency.exponentialRampToValueAtTime(990, t + .12);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.12, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .22);
    o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + .25);
  } catch(e){}
}

function setAwake(ms){
  awake = true; clearTimeout(awakeTimer);
  awakeTimer = setTimeout(() => { awake = false; if (!busy && micOn) setState("listening"); }, ms || 10000);
  if (!busy) setState(micOn ? "listening" : "idle");
}
function clearAwake(){ awake = false; clearTimeout(awakeTimer); }
