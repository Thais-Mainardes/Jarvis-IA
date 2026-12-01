/*
 * Jarvis · Controles
 * Botões de microfone/interromper, comando por texto e chave da API.
 */
"use strict";

/* ═══════════════ CONTROLES ═══════════════ */
function updateMicBtn(){
  const b = $("micBtn");
  b.classList.toggle("on", micOn); b.classList.toggle("off", !micOn);
  b.title = micOn ? "Microfone ligado (clique para desligar)" : "Microfone desligado (clique para ligar)";
}
$("micBtn").onclick = () => {
  if (micOn) { micOn = false; clearAwake(); stopRec(); updateMicBtn(); if (!busy) setState("idle"); }
  else { micOn = true; updateMicBtn(); hideNotice(); initRec(); if (!busy) { chime(); setAwake(10000); } }
};
$("stopBtn").onclick = interrupt;
$("orb").addEventListener("click", () => {
  if (busy) interrupt();
  if (!micOn) { micOn = true; updateMicBtn(); hideNotice(); initRec(); }
  chime();
  setAwake(10000);
  setTimeout(startRec, 400);
});
$("textInput").addEventListener("keydown", e => {
  if (e.key === "Enter") { const v = e.target.value; e.target.value = ""; handleCommand(v); }
});

function refreshKeyState(){
  const k = getKey(), st = $("keyState");
  st.textContent = k ? "chave salva ✓" : "sem chave";
  st.classList.toggle("ok", !!k);
}
function saveKey(){
  const v = $("keyInput").value.trim();
  if (!v) return;
  lsSet(LS_KEY, v); refreshKeyState(); hideNotice();
}
$("keyInput").value = getKey();
$("keySave").onclick = saveKey;
$("keyInput").addEventListener("keydown", e => { if (e.key === "Enter") saveKey(); });
$("keyInput").addEventListener("change", saveKey);
refreshKeyState();
