/* ═══════════════════════════════════════════════════════════════════════════════
   PARTE 3 — VISUAL HUD · JARVIS LOG · ESFERA DE PARTÍCULAS · TAREFAS · SPOTIFY
   Mesma regra de ouro: handleCommand e buildSystem são ENVELOPADAS de novo.
   ═══════════════════════════════════════════════════════════════════════════════ */
"use strict";

/* ───────── Jarvis Log (global: usado pelas Partes 1 e 2) ───────── */
function logAdd(role, text, noSave) {
  const box = document.getElementById("logList");
  if (!box || !text) return;
  const empty = box.querySelector(".log-empty");
  if (empty) empty.remove();
  const el = document.createElement("div");
  el.className = "msg " + role;
  const who = document.createElement("div");
  who.className = "who";
  who.textContent = role === "user" ? "USUÁRIO" : role === "bot" ? CONFIG.name.toUpperCase() : "SISTEMA";
  const tx = document.createElement("div");
  tx.className = "txt";
  tx.textContent = text;
  el.append(who, tx);
  box.appendChild(el);
  while (box.children.length > 80) box.firstChild.remove();
  box.scrollTop = box.scrollHeight;
  if (!noSave) {
    try {
      const h = JSON.parse(localStorage.getItem("jarvis_log") || "[]");
      h.push({ r: role, t: text });
      localStorage.setItem("jarvis_log", JSON.stringify(h.slice(-40)));
    } catch (e) {}
  }
}
function logUser(t) { logAdd("user", t); }
function logBot(t) { logAdd("bot", t); }
function logSys(t) { logAdd("sys", t); }

(() => {
const ls = {
  get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} },
  del: k => { try { localStorage.removeItem(k); } catch (e) {} }
};
const jget = (k, d) => { try { const v = ls.get(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const jset = (k, v) => ls.set(k, JSON.stringify(v));
const A = () => CONFIG.address;
const wait = ms => new Promise(r => setTimeout(r, ms));
const showTab = n => { try { JarvisP2.showTab(n); } catch (e) {} };

$("wwText").textContent = CONFIG.name.toUpperCase();

/* ───────── log: restaura as últimas mensagens ───────── */
(jget("jarvis_log", []) || []).forEach(m => logAdd(m.r, m.t, true));
$("clearLog").onclick = () => { $("logList").innerHTML = '<div class="log-empty">Log limpo.</div>'; ls.del("jarvis_log"); };

/* ───────── saudação, relógio ───────── */
function greet() {
  const h = new Date().getHours();
  $("greet").textContent = (h >= 5 && h < 12 ? "Bom dia" : h >= 12 && h < 18 ? "Boa tarde" : "Boa noite") + ", " + A() + ".";
}
greet(); setInterval(greet, 60000);
const DOW = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
const MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
function tick() {
  const d = new Date(), p = n => String(n).padStart(2, "0");
  $("clkH").textContent = p(d.getHours()); $("clkM").textContent = p(d.getMinutes()); $("clkS").textContent = p(d.getSeconds());
  $("clkDow").textContent = DOW[d.getDay()]; $("clkDate").textContent = d.getDate() + " " + MES[d.getMonth()];
}
tick(); setInterval(tick, 1000);

/* ───────── clima (reaproveita o Open-Meteo da Parte 2) ───────── */
const WI = {
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  cloud: '<svg viewBox="0 0 24 24"><path d="M7 18h10a4 4 0 0 0 .6-8 6 6 0 0 0-11.6 1.6A3.3 3.3 0 0 0 7 18z"/></svg>',
  rain: '<svg viewBox="0 0 24 24"><path d="M7 15h10a4 4 0 0 0 .6-8 6 6 0 0 0-11.6 1.6A3.3 3.3 0 0 0 7 15z"/><path d="M8.5 18l-1 3M12.5 18l-1 3M16.5 18l-1 3"/></svg>',
  storm: '<svg viewBox="0 0 24 24"><path d="M7 15h10a4 4 0 0 0 .6-8 6 6 0 0 0-11.6 1.6A3.3 3.3 0 0 0 7 15z"/><path d="M12.5 15l-2 3.5h3l-2 3.5"/></svg>',
  fog: '<svg viewBox="0 0 24 24"><path d="M4 10h16M3 14h18M5 18h14"/></svg>'
};
async function weather() {
  try {
    const w = await JarvisP2.getWeather();
    const d = w.desc.replace(/^com /, "");
    const k = /trovoad/.test(d) ? "storm" : /chuva|garoa|pancada/.test(d) ? "rain" : /limpo/.test(d) ? "sun" : /neblina/.test(d) ? "fog" : "cloud";
    $("wIco").innerHTML = WI[k];
    $("wTemp").textContent = w.agora + "°";
    $("wCity").textContent = w.cidade;
    $("wDesc").textContent = d.charAt(0).toUpperCase() + d.slice(1);
    $("weather").title = "Máx " + w.max + "° · Mín " + w.min + "°" + (w.chuva != null ? " · chuva " + w.chuva + "%" : "");
  } catch (e) { $("wDesc").textContent = "sem dados"; }
}
weather(); setInterval(weather, 30 * 60000);


/* ───────── dock / overlays ───────── */
const closeBrain = () => { $("brainModal").classList.remove("open"); $("brainBtn").classList.remove("active"); };
$("brainBtn").onclick = () => { $("brainModal").classList.add("open"); $("brainBtn").classList.add("active"); renderAll(); };
$("brainClose").onclick = closeBrain;
$("brainModal").addEventListener("click", e => { if (e.target === $("brainModal")) closeBrain(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("modal").classList.contains("open")) closeBrain(); });
$("newNoteBtn").onclick = () => openEditor(null);
$("chatBtn").onclick = () => {
  const bar = $("chatBar"), open = bar.classList.toggle("hidden") === false;
  $("chatBtn").classList.toggle("active", open);
  if (open) $("textInput").focus();
};
$("chatSend").onclick = () => { const v = $("textInput").value; $("textInput").value = ""; handleCommand(v); };

/* ═══════════════ TAREFAS ═══════════════ */
const TK = { list: jget("jarvis_tasks", []) || [], showDone: false };
const saveTasks = () => jset("jarvis_tasks", TK.list);
function addTask(text) {
  text = String(text || "").trim().replace(/[.!]+$/, "");
  if (!text) return null;
  const t = { id: "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), text: text.charAt(0).toUpperCase() + text.slice(1), done: false, created: Date.now() };
  TK.list.unshift(t); saveTasks(); renderTasks();
  return t;
}
function renderTasks() {
  const pend = TK.list.filter(t => !t.done), done = TK.list.filter(t => t.done);
  const item = (t, i) => '<div class="tk' + (t.done ? " done" : "") + '" data-id="' + esc(t.id) + '" style="animation-delay:' + (i * 30) + 'ms"><button class="chk" data-tk="toggle" title="' + (t.done ? "Reabrir" : "Concluir") + '">✓</button><span class="tx">' + esc(t.text) + '</span><button class="del" data-tk="del" title="Excluir">✕</button></div>';
  let h = pend.length ? pend.map(item).join("") : '<div class="empty">Nenhuma tarefa pendente. Diga <b>"adicionar tarefa …"</b> ou digite acima.</div>';
  if (done.length) {
    h += '<div class="tk-h tk-done-h" data-tk="showDone">' + (TK.showDone ? "▾" : "▸") + " CONCLUÍDAS · " + done.length + "</div>";
    if (TK.showDone) h += done.map(item).join("");
  }
  $("tkBody").innerHTML = h;
  $("tkMeta").textContent = pend.length + (pend.length === 1 ? " pendente" : " pendentes");
}
$("tkBody").addEventListener("click", e => {
  const b = e.target.closest("[data-tk]");
  if (!b) return;
  if (b.dataset.tk === "showDone") { TK.showDone = !TK.showDone; return renderTasks(); }
  const id = b.closest(".tk") && b.closest(".tk").dataset.id, t = TK.list.find(x => x.id === id);
  if (!t) return;
  if (b.dataset.tk === "toggle") { t.done = !t.done; t.doneAt = t.done ? Date.now() : null; }
  if (b.dataset.tk === "del") TK.list = TK.list.filter(x => x.id !== id);
  saveTasks(); renderTasks();
});
$("tkInput").addEventListener("keydown", e => { if (e.key === "Enter") { addTask(e.target.value); e.target.value = ""; } });
$("tkClear").onclick = () => {
  const n = TK.list.filter(t => t.done).length;
  if (!n || !confirm("Remover " + n + " tarefa(s) concluída(s)?")) return;
  TK.list = TK.list.filter(t => !t.done); saveTasks(); renderTasks();
};
document.querySelector('.tab[data-tab="tarefas"]').addEventListener("click", renderTasks);
function findTask(q) {
  const a = norm(q), pend = TK.list.filter(t => !t.done);
  const exact = pend.find(t => norm(t.text) === a) || pend.find(t => norm(t.text).includes(a)) || pend.find(t => a.includes(norm(t.text)));
  if (exact) return exact;
  const words = a.split(" ").filter(w => w.length > 2);
  let best = null, score = 0;
  pend.forEach(t => { const n = norm(t.text), s = words.filter(w => n.includes(w)).length; if (s > score) { score = s; best = t; } });
  return best;
}
function matchTask(text) {
  const n = " " + norm(text) + " ";
  let m;
  if (/ (adiciona\w*|adicione|anota\w*|anote|cria\w*|crie|nova|novo|coloca\w*|coloque|inclui\w*|inclua|bota|bote|registra\w*|lembra\w* de) (uma |um |na lista |a )?(tarefa|lembrete)/.test(n)) {
    const mm = text.match(/(?:tarefa|lembrete)\s*(?:de |para |pra |que |:|-)?\s*(.+)$/i);
    const what = mm ? mm[1].trim() : "";
    return { run: async () => {
      if (!what) return "Qual tarefa, " + A() + "? Diga, por exemplo: adicionar tarefa revisar a integração SOAP.";
      const t = addTask(what); showTab("tarefas");
      return "Anotado, " + A() + ": " + t.text + ".";
    } };
  }
  if (/ (minhas tarefas|lista de tarefas|quais (sao )?(as )?(minhas )?tarefas|tarefas pendentes|o que (eu )?tenho (pra|para|que) fazer|ler (as |minhas )?tarefas) /.test(n)) {
    return { run: async () => {
      showTab("tarefas");
      const p = TK.list.filter(t => !t.done);
      if (!p.length) return "Nenhuma tarefa pendente, " + A() + ". Lista zerada!";
      return A() + ", você tem " + p.length + (p.length === 1 ? " tarefa pendente: " : " tarefas pendentes: ") + p.slice(0, 8).map(t => t.text).join("; ") + ".";
    } };
  }
  if ((m = n.match(/ (apaga\w*|remove\w*|exclui\w*|deleta\w*) (a )?tarefa (.+?) $/))) {
    const q = m[3];
    return { run: async () => {
      const t = findTask(q); if (!t) return "Não achei a tarefa " + q + ", " + A() + ".";
      TK.list = TK.list.filter(x => x !== t); saveTasks(); renderTasks(); showTab("tarefas");
      return "Removi a tarefa " + t.text + ".";
    } };
  }
  if ((m = n.match(/ (conclui\w*|concluir|marca\w*|marque|finaliza\w*|termin\w*|risca\w*|completa\w*) (a )?tarefa (.+?)( como (feita|concluida|pronta))? $/))) {
    const q = m[3];
    return { run: async () => {
      const t = findTask(q); if (!t) return "Não achei a tarefa " + q + ", " + A() + ".";
      t.done = true; t.doneAt = Date.now(); saveTasks(); renderTasks(); showTab("tarefas");
      return "Feito! Marquei " + t.text + " como concluída.";
    } };
  }
  if (/ (limpa\w*|apaga\w*) (as )?tarefas concluidas /.test(n)) {
    return { run: async () => {
      const k = TK.list.filter(t => t.done).length;
      TK.list = TK.list.filter(t => !t.done); saveTasks(); renderTasks();
      return k ? "Limpei " + k + " tarefa(s) concluída(s)." : "Não há tarefas concluídas pra limpar.";
    } };
  }
  return null;
}

/* ═══════════════ SPOTIFY (OAuth PKCE — sem segredo, sem servidor extra) ═══════════════ */
const SERVED = location.protocol.startsWith("http") && location.port === "4242";
const SP_REDIRECT = "http://127.0.0.1:4242/spotify/callback";
const SP_SCOPES = "user-read-playback-state user-modify-playback-state user-read-currently-playing";
const SP = { cid: ls.get("jarvis_spotify_client") || "", tok: jget("jarvis_spotify", null), st: null, at: 0, err: "", justConnected: false };
const b64url = buf => btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const mmss = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const artistOf = it => it ? (it.artists ? it.artists.map(a => a.name).join(", ") : (it.show && it.show.name) || "") : "";

async function spLogin() {
  if (!SERVED) { SP.err = "Abra o Jarvis pelo atalho (app) pra conectar: o login precisa do endereço 127.0.0.1:4242."; return renderSpotify(); }
  if (!SP.cid) { SP.err = "Cole o Client ID primeiro."; return renderSpotify(); }
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const state = b64url(crypto.getRandomValues(new Uint8Array(12)));
  ls.set("jarvis_spotify_verifier", verifier); ls.set("jarvis_spotify_state", state);
  location.href = "https://accounts.spotify.com/authorize?" + new URLSearchParams({
    response_type: "code", client_id: SP.cid, scope: SP_SCOPES, code_challenge_method: "S256", code_challenge: challenge, redirect_uri: SP_REDIRECT, state
  });
}
function spSaveTok(j) {
  SP.tok = { access: j.access_token, refresh: j.refresh_token || (SP.tok && SP.tok.refresh), exp: Date.now() + (j.expires_in || 3600) * 1000 };
  jset("jarvis_spotify", SP.tok);
}
async function spCallback() {
  if (location.pathname !== "/spotify/callback") return;
  const q = new URLSearchParams(location.search);
  history.replaceState(null, "", "/");
  if (q.get("error")) { SP.err = "Login no Spotify cancelado (" + q.get("error") + ")."; return; }
  if (!q.get("code") || q.get("state") !== ls.get("jarvis_spotify_state")) { SP.err = "Resposta do Spotify inválida. Tente conectar de novo."; return; }
  try {
    const r = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "authorization_code", code: q.get("code"), redirect_uri: SP_REDIRECT, client_id: SP.cid, code_verifier: ls.get("jarvis_spotify_verifier") || "" })
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error_description || j.error || "HTTP " + r.status);
    spSaveTok(j); SP.justConnected = true;
  } catch (e) { SP.err = "Falha ao conectar: " + e.message; }
  ls.del("jarvis_spotify_verifier"); ls.del("jarvis_spotify_state");
}
function spDisconnect() { SP.tok = null; SP.st = null; SP.err = ""; ls.del("jarvis_spotify"); renderSpotify(); }
async function spToken() {
  if (!SP.tok) return null;
  if (Date.now() < SP.tok.exp - 60000) return SP.tok.access;
  if (!SP.tok.refresh) return null;
  const r = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: SP.tok.refresh, client_id: SP.cid })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { if (j.error === "invalid_grant") spDisconnect(); throw new Error("a sessão do Spotify expirou. Conecte de novo no card."); }
  spSaveTok(j);
  return SP.tok.access;
}
async function spApi(method, path, body) {
  const t = await spToken();
  if (!t) throw new Error("o Spotify não está conectado. Siga os passos no card do Spotify.");
  const r = await fetch("https://api.spotify.com/v1" + path, {
    method, headers: Object.assign({ Authorization: "Bearer " + t }, body ? { "Content-Type": "application/json" } : {}), body: body ? JSON.stringify(body) : undefined
  });
  if (r.status === 204 || r.status === 202) return null;
  const txt = await r.text();
  let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) {}
  if (r.ok) return j;
  const reason = (j && j.error && (j.error.reason || j.error.message)) || "";
  if (r.status === 404 || /NO_ACTIVE_DEVICE/.test(reason)) throw new Error("não achei nenhum Spotify aberto. Abra o Spotify no PC ou no celular e dê play uma vez.");
  if (r.status === 403) throw new Error(/PREMIUM/i.test(reason) ? "controlar a reprodução exige Spotify Premium." : "o Spotify recusou o comando. Confira se sua conta está em User Management do app.");
  if (r.status === 401) { if (SP.tok) SP.tok.exp = 0; throw new Error("a sessão do Spotify expirou, tente de novo."); }
  if (r.status === 429) throw new Error("muitos comandos seguidos, espera uns segundos.");
  throw new Error("o Spotify respondeu " + r.status + ".");
}
async function spPoll() {
  if (!SP.tok) return;
  try { SP.st = await spApi("GET", "/me/player?additional_types=episode"); SP.at = Date.now(); SP.err = ""; }
  catch (e) { SP.err = e.message.charAt(0).toUpperCase() + e.message.slice(1); }
  renderSpotify();
}
const spProgress = () => { const s = SP.st; if (!s || !s.item) return 0; return Math.min(s.item.duration_ms || 0, (s.progress_ms || 0) + (s.is_playing ? Date.now() - SP.at : 0)); };
async function spCmd(kind) {
  if (kind === "toggle") kind = SP.st && SP.st.is_playing ? "pause" : "play";
  if (kind === "play") await spApi("PUT", "/me/player/play");
  else if (kind === "pause") await spApi("PUT", "/me/player/pause");
  else if (kind === "next") await spApi("POST", "/me/player/next");
  else if (kind === "prev") await spApi("POST", "/me/player/previous");
  setTimeout(spPoll, 700);
}
async function spPlaySearch(q) {
  const isPl = /^(a |uma )?playlist /.test(norm(q) + " ");
  const qq = q.replace(/^(a\s+|uma\s+)?playlist\s+/i, "");
  const j = await spApi("GET", "/search?" + new URLSearchParams({ q: qq, type: isPl ? "playlist" : "track", limit: "1" }));
  const item = isPl ? (j && j.playlists && (j.playlists.items || []).filter(Boolean)[0]) : (j && j.tracks && j.tracks.items[0]);
  if (!item) return null;
  await spApi("PUT", "/me/player/play", isPl ? { context_uri: item.uri } : { uris: [item.uri] });
  setTimeout(spPoll, 900);
  return item;
}
const ICON = {
  prev: '<svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>'
};
function renderSpotify() {
  const b = $("spBody"), st = $("spState");
  if (!SP.tok) {
    st.textContent = "desconectado";
    b.innerHTML = '<h5>Crie um app grátis no Spotify pra conectar:</h5>' +
      '<div class="sp-step"><b>1.</b> Abra o link, faça login e clique em <b>"Create app"</b> (marque <b>Web API</b>).</div>' +
      '<a class="sp-link" href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener noreferrer">Abrir developer.spotify.com/dashboard →</a>' +
      '<div class="sp-step"><b>2.</b> Em <b>"Redirect URIs"</b>, cole isto e salve:</div>' +
      '<button class="sp-code" data-sp="copy" title="Clique para copiar">' + SP_REDIRECT + "</button>" +
      '<div class="sp-step"><b>3.</b> Copie o <b>"Client ID"</b> (topo da página do app) e cole aqui:</div>' +
      '<input class="sp-in" id="spCid" placeholder="Cole o Client ID aqui" value="' + esc(SP.cid) + '" spellcheck="false" autocomplete="off">' +
      '<button class="sp-btn" data-sp="connect">Salvar e conectar</button>' +
      (SERVED ? "" : '<div class="sp-note">⚠ Para conectar, abra o Jarvis pelo atalho (app em 127.0.0.1:4242).</div>') +
      '<div class="sp-note">Controlar a música exige Spotify Premium.</div>' +
      (SP.err ? '<div class="sp-err">⚠ ' + esc(SP.err) + "</div>" : "");
    return;
  }
  const s = SP.st, it = s && s.item;
  st.textContent = s && s.device ? (s.is_playing ? "● tocando" : "❚❚ pausado") : "conectado";
  const ctrls = '<div class="sp-ctrls"><button data-sp="prev" title="Anterior">' + ICON.prev + '</button><button class="pp" data-sp="toggle" title="Tocar/pausar">' + (s && s.is_playing ? ICON.pause : ICON.play) + '</button><button data-sp="next" title="Próxima">' + ICON.next + "</button></div>";
  const foot = (SP.err ? '<div class="sp-err">⚠ ' + esc(SP.err) + "</div>" : "") + '<div class="sp-foot"><button class="linkbtn" data-sp="logout">desconectar</button></div>';
  if (!it) { b.innerHTML = '<div class="empty">Nada tocando agora. Diga <b>"toca …"</b> ou abra o Spotify em algum dispositivo.</div>' + ctrls + foot; return; }
  const imgs = (it.album && it.album.images) || it.images || [];
  const art = (imgs[1] || imgs[0] || {}).url || "";
  const prog = spProgress(), dur = it.duration_ms || 1;
  b.innerHTML = '<div class="sp-now"><div class="sp-art" style="background-image:url(&quot;' + esc(art) + '&quot;)"></div><div class="sp-meta"><div class="sp-title">' + esc(it.name) + '</div><div class="sp-artist">' + esc(artistOf(it)) + '</div><div class="sp-dev">' + (s.device ? "▸ " + esc(s.device.name) : "") + "</div></div></div>" +
    '<div class="sp-bar"><i id="spProg" style="width:' + (100 * prog / dur).toFixed(1) + '%"></i></div><div class="sp-times"><span id="spCur">' + mmss(prog) + "</span><span>" + mmss(dur) + "</span></div>" + ctrls + foot;
}
$("spBody").addEventListener("click", async e => {
  const b = e.target.closest("[data-sp]");
  if (!b) return;
  const k = b.dataset.sp;
  if (k === "copy") {
    try { await navigator.clipboard.writeText(SP_REDIRECT); b.textContent = "✓ copiado!"; setTimeout(() => b.textContent = SP_REDIRECT, 1500); } catch (err) { /* sem clipboard: o texto continua visível */ }
    return;
  }
  if (k === "connect") { SP.cid = ($("spCid").value || "").trim(); ls.set("jarvis_spotify_client", SP.cid); SP.err = ""; return spLogin(); }
  if (k === "logout") return spDisconnect();
  try { await spCmd(k); } catch (err) { SP.err = err.message.charAt(0).toUpperCase() + err.message.slice(1); renderSpotify(); }
});
setInterval(() => {                                                 // barra de progresso suave
  const p = $("spProg"), c = $("spCur");
  if (!p || !SP.st || !SP.st.item) return;
  const pr = spProgress();
  p.style.width = (100 * pr / (SP.st.item.duration_ms || 1)).toFixed(1) + "%";
  c.textContent = mmss(pr);
}, 1000);
setInterval(() => { if (SP.tok && !document.hidden) spPoll(); }, 5000);

function needSp(fn) {
  return { run: async () => (SP.tok ? fn() : "O Spotify ainda não está conectado, " + A() + ". Siga os três passos no card do Spotify, à esquerda.") };
}
function matchSpotify(text) {
  const n = " " + norm(text) + " ";
  const music = / (musica|som|spotify|playlist|faixa|cancao) /.test(n);
  let m;
  if (/ (pausa|pause|pausar|despausa\w* nao|para a musica|parar a musica|para de tocar|parar de tocar|para o som) /.test(n)) return needSp(async () => { await spCmd("pause"); return "Pausado."; });
  if (/ (proxima (musica|faixa)|pula (essa |a )?(musica|faixa)|pular (a )?(musica|faixa)|passa (a |essa )?musica) /.test(n)) return needSp(async () => { await spCmd("next"); await wait(1100); await spPoll(); const it = SP.st && SP.st.item; return it ? "Pulando. Agora: " + it.name + ", de " + artistOf(it) + "." : "Pulando."; });
  if (/ (musica anterior|faixa anterior|volta (a |uma )?musica|voltar (a )?musica) /.test(n)) return needSp(async () => { await spCmd("prev"); return "Voltando uma faixa."; });
  if (/ (continua\w*|retoma\w*|despausa\w*|volta a tocar|solta o som|da play|de play) /.test(n) && music) return needSp(async () => { await spCmd("play"); return "Voltando a tocar."; });
  if (/ (que musica (e essa|e esta|ta tocando|esta tocando)|o que (esta|ta) tocando|qual (e )?(essa|a) musica) /.test(n)) return needSp(async () => { await spPoll(); const it = SP.st && SP.st.item; return it ? "Tocando " + it.name + ", de " + artistOf(it) + "." : "Nada tocando agora."; });
  if ((m = n.match(/ volume (a |em |pra |para |no )?(\d{1,3})( por cento)? /))) {
    const v = Math.max(0, Math.min(100, +m[2]));
    return needSp(async () => { await spApi("PUT", "/me/player/volume?volume_percent=" + v); return "Volume em " + v + " por cento."; });
  }
  const strong = text.match(/(?:^|\s)(?:toca|toque|tocar|play)\s+(.+?)(?:\s+no\s+spotify)?[.!?]*$/i);
  const weak = music ? text.match(/(?:^|\s)(?:bota|bote|coloca|coloque|põe|poe)\s+(.+?)(?:\s+no\s+spotify)?[.!?]*$/i) : null;
  if ((m = strong || weak)) {
    const q = m[1].trim(), nq = norm(q);
    if (/^(a |uma |o )?(musica|som|spotify|algo|alguma coisa|de novo)$/.test(nq)) return needSp(async () => { await spCmd("play"); return "Tocando."; });
    if (nq.length < 2) return null;
    return needSp(async () => {
      const it = await spPlaySearch(q);
      return it ? "Tocando " + it.name + (it.artists ? ", de " + artistOf(it) : "") + "." : "Não encontrei " + q + " no Spotify.";
    });
  }
  return null;
}

/* ───────── ENVELOPE 3: roteador (tarefas + Spotify antes da Parte 2) ───────── */
const _handleCommandParte2 = handleCommand;
handleCommand = async function (text) {
  text = (text || "").trim();
  if (!text || busy) return;
  let r = matchTask(text) || matchSpotify(text);
  if (!r) {
    if (getKey() || JarvisP2.matchLocal(text)) return _handleCommandParte2(text);
    r = { run: () => offlineReply(text) };                         // sem chave: responde localmente, sem ficar pedindo a chave
  }
  logUser(text); clearAwake(); hideNotice();
  busy = true; stopRec(); setState("thinking");
  let reply;
  try { reply = await r.run(); }
  catch (e) { reply = A() + ", " + ((e && e.message) || "algo deu errado."); }
  busy = false;
  speak(reply);
};

/* ───────── ENVELOPE 3: system prompt ───────── */
const _buildSystemParte2 = buildSystem;
buildSystem = function () {
  const p = TK.list.filter(t => !t.done), it = SP.st && SP.st.item;
  const extra = [
    "TAREFAS E SPOTIFY: você também gerencia a lista de tarefas do usuário (\"adicionar tarefa ...\", \"minhas tarefas\", \"concluir tarefa ...\") e controla o Spotify (\"toca ...\", \"pausa\", \"próxima música\", \"música anterior\", \"que música é essa\", \"volume 50\").",
    "Tarefas pendentes: " + (p.length ? p.slice(0, 10).map(t => t.text).join(" · ") : "nenhuma")
  ];
  if (it) extra.push("Spotify agora: " + (SP.st.is_playing ? "tocando " : "pausado em ") + it.name + " — " + artistOf(it));
  return _buildSystemParte2() + "\n" + extra.join("\n");
};

/* ═══════════════ MODO SEM CHAVE (respostas locais, sem gastar nada) ═══════════════ */
let keyHintShown = false;
const DOW_L = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const MES_L = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
async function offlineReply(text) {
  const n = " " + norm(text) + " ", d = new Date();
  if (/ (que horas sao|que hora e|horas agora|me diz as horas) /.test(n)) {
    const h = d.getHours(), m = d.getMinutes();
    return "São " + (h === 1 ? "1 hora" : h + " horas") + (m ? " e " + m + (m === 1 ? " minuto" : " minutos") : " em ponto") + ", " + A() + ".";
  }
  if (/ (que dia e hoje|qual (e )?a data|data de hoje|que dia e) /.test(n))
    return "Hoje é " + DOW_L[d.getDay()] + ", " + d.getDate() + " de " + MES_L[d.getMonth()] + " de " + d.getFullYear() + ".";
  if (/ (tempo|clima|previsao|vai chover|temperatura|calor|frio) /.test(n)) {
    try { const w = await JarvisP2.getWeather(); return "Em " + w.cidade + ", " + w.agora + " graus agora, " + w.desc.replace(/^com /, "") + ". Máxima de " + w.max + " e mínima de " + w.min + (w.chuva != null ? ", com " + w.chuva + "% de chance de chuva." : "."); }
    catch (e) { return "Não consegui consultar o clima agora, " + A() + "."; }
  }
  if (/ (qual (e )?(o )?meu nome|quem sou eu|como eu me chamo|sabe quem eu sou) /.test(n)) {
    const me = NOTES.find(x => x.area === "meta");
    return "Claro: você é " + (me ? me.body.split(",")[0] : CONFIG.owner) + ". Mas pra mim, sempre " + A() + ".";
  }
  if (/ (minhas metas|meus objetivos|minhas metas sao) /.test(n)) {
    const ms = NOTES.filter(x => x.area === "metas");
    return ms.length ? ms.map(x => x.title + ": " + x.body).join(" ") : "Ainda não tenho metas anotadas no seu Second Brain.";
  }
  if (/ (o que voce (sabe|consegue|pode) fazer|quais (sao )?(os )?(seus )?comandos|me ajuda|ajuda) /.test(n))
    return "Sem a chave da API, eu cuido de: tarefas, agenda, e-mails, notícias, Spotify, clima, horas e o seu bom dia com o resumo do dia. Com a chave, eu também converso sobre qualquer assunto usando tudo o que sei sobre você.";
  if (/ (quem e voce|qual (e )?(o )?seu nome|como voce se chama) /.test(n))
    return "Eu sou o " + CONFIG.name + ", seu assistente pessoal. Sempre às ordens, " + A() + ".";
  if (/ (obrigad[oa]|valeu|brigad[oa]) /.test(n)) return "Às ordens, " + A() + ".";
  if (/ (oi|ola|e ai|tudo bem|boa tarde|boa noite|opa) /.test(n)) return "Olá, " + A() + ". Tudo pronto por aqui. Quer ouvir sua agenda, suas tarefas ou as notícias?";
  if (!keyHintShown) {
    keyHintShown = true;
    return "Essa pergunta precisa do meu cérebro na nuvem, a chave da API da Anthropic, que ainda não está configurada. Enquanto isso, posso cuidar das suas tarefas, agenda, e-mails, notícias e música.";
  }
  const alt = ["Essa eu só consigo responder com a chave da API. Quer ouvir suas tarefas ou a agenda?", "Sem a chave, essa fica pra depois. Posso ler as notícias ou suas tarefas, se quiser.", "Essa precisa da chave da API. Mas tarefas, agenda e música são comigo."];
  return alt[Math.floor(Math.random() * alt.length)];
}

/* ═══════════════ VOZ DO JARVIS (seletor no ⚙) ═══════════════ */
$("setModal").querySelector(".set-sec").insertAdjacentHTML("afterend",
  '<div class="set-sec"><h4>🎙 VOZ DO JARVIS</h4>' +
  '<div class="howto">Estilo mordomo: voz masculina natural, um pouco mais grave e pausada. No Edge, as vozes <b>"Online (Natural)"</b> soam bem mais humanas. Recomendo a <b>Antonio</b>.</div>' +
  '<label>Voz<select id="vcVoice"></select></label>' +
  '<div class="vrow"><label>Velocidade <span id="vcRateV"></span><input type="range" id="vcRate" min="0.7" max="1.3" step="0.01"></label>' +
  '<label>Tom <span id="vcPitchV"></span><input type="range" id="vcPitch" min="0.5" max="1.4" step="0.01"></label></div>' +
  '<div class="vbtns"><button type="button" class="btn-ghost" id="vcTest">▶ Testar voz</button><button type="button" class="btn-ghost" id="vcPreset">🎩 Preset mordomo</button></div></div>');
const saveVoice = () => { jset("jarvis_voice", JV_VOICE); pickVoice(); };
function fillVoices() {
  const sel = $("vcVoice"), vs = ("speechSynthesis" in window) ? speechSynthesis.getVoices() : [];
  const pt = vs.filter(v => /^pt/i.test(v.lang)), other = vs.filter(v => !/^pt/i.test(v.lang));
  const opt = v => '<option value="' + esc(v.name) + '"' + (v.name === JV_VOICE.name ? " selected" : "") + ">" + esc(v.name) + " (" + esc(v.lang) + ")</option>";
  sel.innerHTML = '<option value="">Automática: melhor voz masculina pt-BR' + (voice && !JV_VOICE.name ? " (" + esc(voice.name) + ")" : "") + "</option>" +
    (pt.length ? '<optgroup label="Português">' + pt.map(opt).join("") + "</optgroup>" : "") +
    (other.length ? '<optgroup label="Outros idiomas">' + other.map(opt).join("") + "</optgroup>" : "");
  $("vcRate").value = JV_VOICE.rate; $("vcPitch").value = JV_VOICE.pitch;
  $("vcRateV").textContent = (+JV_VOICE.rate).toFixed(2) + "×"; $("vcPitchV").textContent = (+JV_VOICE.pitch).toFixed(2);
}
$("gearBtn").addEventListener("click", fillVoices);
if ("speechSynthesis" in window) speechSynthesis.addEventListener("voiceschanged", () => { if ($("setModal").classList.contains("open")) fillVoices(); });
$("vcVoice").addEventListener("change", e => { JV_VOICE.name = e.target.value; saveVoice(); });
$("vcRate").addEventListener("input", e => { JV_VOICE.rate = +e.target.value; $("vcRateV").textContent = JV_VOICE.rate.toFixed(2) + "×"; saveVoice(); });
$("vcPitch").addEventListener("input", e => { JV_VOICE.pitch = +e.target.value; $("vcPitchV").textContent = JV_VOICE.pitch.toFixed(2); saveVoice(); });
$("vcTest").onclick = () => { if (!busy) speak("Às suas ordens, " + A() + ". Todos os sistemas operando normalmente."); };
$("vcPreset").onclick = () => {
  const vs = ("speechSynthesis" in window) ? speechSynthesis.getVoices() : [];
  const best = vs.find(v => /antonio/i.test(v.name) && /natural|online/i.test(v.name)) || vs.find(v => /^pt[-_]BR/i.test(v.lang) && /daniel|antonio|male/i.test(v.name));
  JV_VOICE.name = best ? best.name : ""; JV_VOICE.rate = 0.96; JV_VOICE.pitch = 0.88;
  saveVoice(); fillVoices();
  if (!busy) speak("Preset mordomo ativado. Às suas ordens, " + A() + ".");
};

/* ───────── inicialização ───────── */
renderTasks();
spCallback().then(() => {
  renderSpotify();
  if (SP.tok) spPoll();
  if (SP.justConnected) logSys("🎵 Spotify conectado!");
});
/* ───────── modo demonstração (?demo): abre direto no HUD, sem voz e sem dados pessoais ───────── */
if (/[?&]demo\b/.test(location.search)) {
  document.documentElement.classList.add("demo");
  $("app").classList.remove("hidden"); $("app").classList.add("on");
  renderAll();
  TK.list = [
    { id: "d1", text: "Revisar o pull request da API", done: false },
    { id: "d2", text: "Estudar inglês 30 minutos", done: false },
    { id: "d3", text: "Enviar o relatório semanal", done: false },
    { id: "d4", text: "Atualizar o README", done: true }
  ];
  renderTasks();
  [["user", "Jarvis, o que eu tenho pra fazer hoje?"],
   ["bot", "Você tem 3 tarefas pendentes, " + A() + ": revisar o pull request da API, estudar inglês 30 minutos e enviar o relatório semanal."],
   ["user", "E como está o tempo?"],
   ["bot", "Parcialmente nublado, 24 graus agora. Bom dia pra fazer aquele deploy."]].forEach(([r, t]) => logAdd(r, t, true));

  // dados fictícios para agenda, e-mails e digest (nada é salvo)
  const P = JarvisP2, now = new Date(), at = (d, h, m) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, h, m);
  const c1 = { nome: "Pessoal", cor: "#c084fc" }, c2 = { nome: "Trabalho", cor: "#7c3aed" }, soon = new Date(Date.now() + 83 * 60000);
  P.AG.events = [
    { title: "Daily do time", location: "Teams", allDay: false, start: at(0, 9, 30), end: at(0, 9, 45), cal: c2 },
    { title: "Revisão da integração de APIs", location: "Sala 3", allDay: false, start: soon, end: new Date(+soon + 3600000), cal: c2 },
    { title: "Aula de inglês", location: "Online", allDay: false, start: at(1, 18, 30), end: at(1, 19, 30), cal: c1 },
    { title: "Academia", location: "", allDay: false, start: at(2, 7, 0), end: at(2, 8, 0), cal: c1 },
    { title: "Entrega do relatório", location: "", allDay: true, start: at(3, 0, 0), end: at(4, 0, 0), cal: c2 }
  ].sort((a, b) => a.start - b.start);
  Object.assign(P.AG, { state: "ok", ts: Date.now(), errors: [] });
  const acct = { email: "alex@exemplo.com", apelido: "Pessoal", cor: "#a855f7" };
  const mails = [
    ["1", "Marina (Tech Lead) <marina@empresa.com>", "Pode revisar o PR #42 até sexta?", 35, false, "acao", "Marina pede revisão do PR #42 até sexta-feira."],
    ["2", "Recrutadora <rh@startup.io>", "Entrevista na quinta?", 90, false, "acao", "Recrutadora propõe entrevista na quinta às 15h."],
    ["3", "Banco Exemplo <noreply@banco.com>", "Sua fatura fechou", 180, true, "info", "Fatura do cartão fechou; vencimento dia 10."],
    ["4", "GitHub <noreply@github.com>", "[Jarvis-IA] New star", 300, true, "info", "Seu repositório ganhou uma nova estrela."],
    ["5", "Loja X <promo@lojax.com>", "50% OFF só hoje", 600, true, "ruido", "Promoção de 50% da Loja X."]
  ];
  P.EM.list = mails.map(([id, rem, ass, min, lido]) => ({ id, key: "demo|" + id, remetente: rem, assunto: ass, data: new Date(Date.now() - min * 60000).toISOString(), trecho: "Trecho de exemplo: " + ass, lido, acct }));
  mails.forEach(([id, , , , , b, res]) => { P.EM.tri["demo|" + id] = { balde: b, resumo: res, by: "ia" }; });
  Object.assign(P.EM, { state: "ok", ts: Date.now(), errors: [] });
  $("actPill").textContent = "⚡ 2 AÇÃO"; $("actPill").classList.remove("hidden");
  $("tabBadge").textContent = "2"; $("tabBadge").classList.remove("hidden");
  const p2 = n => String(n).padStart(2, "0");
  P.DG.last = {
    date: now.getFullYear() + "-" + p2(now.getMonth() + 1) + "-" + p2(now.getDate()), at: Date.now(), by: "ia", model: "claude-haiku-5-5",
    text: "Bom dia, " + A() + "! Hoje é " + DOW_L[now.getDay()] + ", " + now.getDate() + " de " + MES_L[now.getMonth()] + ". Em São Paulo faz 22 graus, céu parcialmente nublado. Você tem a daily às 9 e meia e a revisão da integração de APIs mais tarde. Dois e-mails pedem ação: a Marina quer o PR 42 revisado até sexta e uma recrutadora propôs entrevista na quinta. Nas notícias, IA segue dominando as manchetes. Foco do dia: fechar o PR antes do almoço.",
    pack: { clima: { cidade: "São Paulo", agora: 22, min: 17, max: 27, desc: "parcialmente nublado", chuva: 20 }, agendaHoje: ["09:30 · Daily do time", "Revisão da integração de APIs"], emails: { novos24h: 5, acao: ["Marina", "Recrutadora"] }, manchetes: { IA: ["x"], Tecnologia: ["x"], Economia: ["x"] } }
  };
  const qs = new URLSearchParams(location.search);
  if (qs.get("tab")) P.showTab(qs.get("tab"));
  if (qs.get("open") === "brain") $("brainBtn").click();
  if (qs.get("open") === "config") $("gearBtn").click();
}
window.JarvisP3 = { TK, SP, matchTask, matchSpotify, addTask, renderSpotify };
})();
