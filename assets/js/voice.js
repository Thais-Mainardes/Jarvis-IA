/*
 * Jarvis · Voz
 * Reconhecimento de fala contínuo (wake word) e síntese de voz em pt-BR (Web Speech API).
 */
"use strict";

/* ═══════════════ VOZ — RECONHECIMENTO (STT) ═══════════════ */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function initRec(){
  if (rec) { startRec(); return; }
  if (!SR) {
    micOn = false;
    showNotice("Reconhecimento de voz não é suportado neste navegador. Use o Google Chrome ou o Edge — ou digite seus comandos.");
    return;
  }
  rec = new SR();
  rec.lang = "pt-BR";
  rec.continuous = true;
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.onstart = () => { recRunning = true; if (!busy) setState("listening"); };
  rec.onresult = e => {
    if (busy) return;                                   // enquanto pensa/fala, ignora tudo
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) {
        const t = (e.results[i][0].transcript || "").trim();
        if (t) onHeard(t);
      }
    }
  };
  rec.onerror = e => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed") {
      micOn = false; updateMicBtn(); setState("idle");
      showNotice("🎙️ Permissão do microfone negada. Clique no ícone de cadeado/câmera na barra de endereço, permita o microfone e recarregue a página. Enquanto isso, você pode digitar.");
    } else if (e.error === "audio-capture") {
      showNotice("Nenhum microfone encontrado. Conecte um microfone ou digite seus comandos.");
    } else if (e.error === "network") {
      showNotice("O reconhecimento de voz precisa de internet. Verifique sua conexão.");
    }
  };
  rec.onend = () => {
    recRunning = false;
    if (micOn && !busy) setTimeout(startRec, 250);     // reinicia só quando não está ocupado
  };
  startRec();
}
function startRec(){
  if (!rec || !micOn || busy || recRunning) return;
  try { rec.start(); } catch(err) { /* "already started" → ignora */ }
}
function stopRec(){
  if (!rec) return;
  try { rec.abort(); } catch(e){}
}

function onHeard(text){
  const n = norm(text);
  if (!awake) {
    const nameN = norm(CONFIG.name);
    const hasWake = n.includes(norm(CONFIG.wakeWord)) || n.split(" ").includes(nameN);
    if (!hasWake) return;                               // sem wake word, nada acontece
    const idx = text.toLowerCase().lastIndexOf(CONFIG.name.toLowerCase());
    let rest = idx >= 0 ? text.slice(idx + CONFIG.name.length) : "";
    rest = rest.replace(/^[\s,.!?:;-]+/, "").trim();
    if (rest.length > 2) { handleCommand(rest); }
    else { chime(); setAwake(10000); logUser(text); }
    return;
  }
  handleCommand(text);
}

/* ═══════════════ VOZ — SÍNTESE (TTS) ═══════════════ */
const MALE_RE = /daniel|antonio|ant[oô]nio|ricardo|felipe|f[aá]bio|j[uú]lio|donato|humberto|nicolau|val[eé]rio|luciano|duarte|cristiano|male|masculin|homem/i;
const FEMALE_RE = /maria|francisca|thalita|luciana|helena|joana|let[ií]cia|brenda|elza|giovanna|yara|manuela|leila|raquel|vit[oó]ria|camila|fernanda|female|feminin|mulher|google/i;
function pickVoice(){
  if (!("speechSynthesis" in window)) return;
  const vs = speechSynthesis.getVoices();
  if (!vs.length) return;
  const pref = window.JV_VOICE && JV_VOICE.name;
  if (pref) { const pv = vs.find(v => v.name === pref); if (pv) { voice = pv; voiceIsMale = true; return; } }
  let pool = vs.filter(v => /^pt[-_]BR/i.test(v.lang));
  if (!pool.length) pool = vs.filter(v => /^pt/i.test(v.lang));
  if (!pool.length) { voice = null; return; }
  const score = v => (/natural|online|neural/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1);
  pool.sort((a, b) => score(b) - score(a));
  const wantMale = CONFIG.voiceGender === "masculina";
  const match = pool.find(v => wantMale ? MALE_RE.test(v.name) : (FEMALE_RE.test(v.name) && !MALE_RE.test(v.name)));
  voice = match || pool[0];
  voiceIsMale = MALE_RE.test(voice.name);
}
if ("speechSynthesis" in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }

function cleanForSpeech(t){
  return t.replace(/[*_#`>~]/g, "").replace(/\[(.*?)\]\(.*?\)/g, "$1")
          .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "").replace(/\s+/g, " ").trim();
}

function speak(text, opts){
  opts = opts || {};
  logBot(text);
  if (!("speechSynthesis" in window)) { endBusy(opts.followUp); return; }
  busy = true; stopRec(); setState("speaking");
  speechSynthesis.cancel();
  // falas longas (ex.: digest) viram vários trechos curtos — o Chrome corta utterances muito longas
  const chunks = [];
  cleanForSpeech(text).split(/(?<=[.!?;])\s+/).forEach(s => {
    if (chunks.length && (chunks[chunks.length - 1] + " " + s).length < 220) chunks[chunks.length - 1] += " " + s;
    else if (s) chunks.push(s);
  });
  if (!chunks.length) chunks.push(" ");
  let done = false, guard = null;
  const fin = () => { if (done) return; done = true; clearTimeout(guard); currentUtter = null; endBusy(opts.followUp); };
  const arm = ms => { guard = setTimeout(() => { if (speechSynthesis.speaking || speechSynthesis.pending) arm(1000); else fin(); }, ms); };
  const utts = chunks.map((c, i) => {
    const u = new SpeechSynthesisUtterance(c);
    u.lang = "pt-BR";
    if (voice) u.voice = voice;
    u.rate = JV_VOICE.rate || 1;
    u.pitch = CONFIG.voiceGender === "masculina" ? (JV_VOICE.pitch || 1) * (voiceIsMale ? 1 : 0.85) : 1.08;
    if (i === chunks.length - 1) { u.onend = fin; u.onerror = fin; }
    return u;
  });
  currentUtter = utts;                                  // evita coleta de lixo antes do onend (Chrome)
  utts.forEach(u => speechSynthesis.speak(u));
  arm(Math.max(3500, text.length * 90));
}

function endBusy(followUp){
  busy = false;
  if (micOn) {
    setAwake(followUp || 8000);                         // janela de conversa: responde sem repetir a wake word
    setTimeout(startRec, 350);                          // pequena pausa pra não captar o fim da própria fala
  } else setState("idle");
}

function interrupt(){
  if (abortCtl) { try { abortCtl.abort(); } catch(e){} }
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  if (busy && !currentUtter) endBusy();
}
