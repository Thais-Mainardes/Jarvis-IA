/* ═══════════════════════════════════════════════════════════════════════════════
   PARTE 2 — AGENDA · E-MAILS · NOTÍCIAS · MORNING DIGEST
   Regra de ouro: nada da Parte 1 foi reescrito. handleCommand e buildSystem são
   ENVELOPADAS aqui; chave (anthropic_key), CONFIG.model e speak() são reaproveitados.
   ═══════════════════════════════════════════════════════════════════════════════ */
"use strict";
(() => {

/* ───────── escolhas da entrevista (Parte 2) ───────── */
const P2 = {
  timezone: PROFILE.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo",
  agendaDays: 7,
  agendaRefreshMin: 10,
  defaultCalendars: [
    { nome: "Agenda 1", cor: "#c084fc", url: "" },
    { nome: "Agenda 2", cor: "#7c3aed", url: "" }
  ],
  defaultEmails: PROFILE.emails || [{ email: "", senhaApp: "", apelido: "Pessoal", cor: "#a855f7" }],
  extraColors: ["#e879f9", "#a78bfa", "#f0abfc", "#8b5cf6", "#d946ef"],
  imapHosts: { "gmail.com": "imap.gmail.com", "googlemail.com": "imap.gmail.com" },
  emailCount: 20,
  emailRefreshMin: 15,
  buckets: {
    acao:  "pede resposta, tarefa, decisão ou tem prazo: alguém esperando você",
    info:  "vale a pena saber, mas não exige nada: confirmação, recibo, atualização",
    ruido: "promoção, newsletter, notificação automática: pode ignorar"
  },
  newsTopics: PROFILE.newsTopics || ["Inteligência Artificial", "Tecnologia", "Economia"],
  newsPerTopic: 5,
  newsLang: { hl: "pt-BR", gl: "BR", ceid: "BR:pt-419" },
  newsMinGapMs: 2 * 60 * 1000,            // "na hora": só evita rebuscar em menos de 2 min
  digest: { size: "curto", speak: true, weather: true, city: PROFILE.city || "São Paulo", auto: true, voice: true, button: true },
  models: {
    economico:   { label: "ECONÔMICO",   id: "claude-haiku-5-5",  desc: "o mais rápido e barato" },
    equilibrado: { label: "EQUILIBRADO", id: "claude-sonnet-5-5", desc: "o meio-termo ideal" },
    maximo:      { label: "MÁXIMO",      id: "claude-opus-5-5",   desc: "o mais inteligente" }
  },
  defaultModel: "claude-opus-5-5"
};

/* ───────── utilidades ───────── */
const jget = (k, d) => { try { const v = lsGet(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const jset = (k, v) => lsSet(k, JSON.stringify(v));
const DAY = 86400000;
const WD = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const pad = n => String(n).padStart(2, "0");
const hhmm = d => pad(d.getHours()) + ":" + pad(d.getMinutes());
const sod = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayKey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const todayStr = () => dayKey(new Date());
const A = () => CONFIG.address;
const stripSave = t => (t || "").replace(/\[\[SAVE[\s\S]*?(\]\]|$)/g, "").trim();
const tidy = t => String(t || "").replace(/([.!?…])\s*\.+/g, "$1").replace(/\.{2,}/g, ".").replace(/\s{2,}/g, " ").trim();
function spokenTime(d) {
  const h = d.getHours(), m = d.getMinutes();
  const hs = h === 0 ? "meia-noite" : h === 12 && !m ? "meio-dia" : (h === 1 ? "1 hora" : h + " horas");
  return hs + (m ? " e " + m : "");
}
function spokenDur(ms) {
  const t = Math.max(0, Math.round(ms / 60000)), h = Math.floor(t / 60), m = t % 60;
  const parts = [];
  if (h) parts.push(h === 1 ? "1 hora" : h + " horas");
  if (m) parts.push(m === 1 ? "1 minuto" : m + " minutos");
  return parts.join(" e ") || "instantes";
}
function shortDur(ms) {
  const t = Math.max(0, Math.round(ms / 60000)), h = Math.floor(t / 60), m = t % 60;
  if (t < 1) return "em instantes";
  return "em " + (h ? h + "h" : "") + (h && m ? " " : "") + (m ? m + "min" : "");
}
function relTime(d) {
  const t = +d; if (!t) return "";
  const diff = Date.now() - t, min = Math.round(diff / 60000);
  if (min < 1) return "agora";
  if (min < 60) return "há " + min + " min";
  const h = Math.round(min / 60);
  if (h < 24) return "há " + h + " h";
  if (h < 48) return "ontem";
  return "há " + Math.round(h / 24) + " dias";
}
function dayLabelSpoken(d) {
  const diff = Math.round((sod(d) - sod(new Date())) / DAY);
  return diff === 0 ? "hoje" : diff === 1 ? "amanhã" : WD[d.getDay()];
}
async function tfetch(url, opts, ms) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms || 15000);
  try { return await fetch(url, Object.assign({}, opts || {}, { signal: c.signal })); }
  finally { clearTimeout(t); }
}
function friendlyErr(err) {
  const m = String((err && err.message) || err || "");
  if (err && err.name === "AbortError") return "tempo esgotado";
  if (/HTTP 404/.test(m)) return "link não encontrado (404). Gere o endereço secreto de novo";
  if (/HTTP 403/.test(m)) return "acesso negado (403). Confira se o link está completo";
  if (/HTTP 5\d\d/.test(m)) return "a fonte ou a antena falhou (" + m + ")";
  return m || "erro desconhecido";
}

/* ───────── motor (modelo) e economia — reaproveita CONFIG.model da Parte 1 ───────── */
const MODEL_IDS = Object.values(P2.models).map(m => m.id);
CONFIG.model = MODEL_IDS.includes(lsGet("jarvis_model")) ? lsGet("jarvis_model") : P2.defaultModel;
let economy = lsGet("jarvis_economy") !== "off";

async function callClaude(system, userText, maxTokens) {
  const key = getKey();
  if (!key) throw new Error("sem chave");
  const res = await claudeFetch(key, { model: CONFIG.model, max_tokens: maxTokens, system, messages: [{ role: "user", content: userText }] });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return replyText(await res.json());
}

/* ───────── ANTENA ───────── */
const SERVED = location.protocol.startsWith("http") && location.port === "4242";
const ANT = SERVED ? "" : "http://127.0.0.1:4242";
let antennaOnline = null;
async function checkAntenna() {
  try { const r = await tfetch(ANT + "/health", {}, 2500); antennaOnline = r.ok; }
  catch (e) { antennaOnline = false; }
  renderAntPill();
  return antennaOnline;
}
function renderAntPill() {
  const p = $("antPill");
  p.classList.toggle("on", antennaOnline === true);
  p.classList.toggle("off", antennaOnline === false);
  p.textContent = antennaOnline ? "📡 ANTENA ONLINE" : antennaOnline === false ? "📡 ANTENA OFFLINE" : "📡 ANTENA …";
  p.title = antennaOnline ? "Antena local conectada (porta 4242)" : "Rode: python server.py — ou abra o Jarvis pelo atalho";
}
const offlineHTML = () => '<div class="offline">📡 ANTENA OFFLINE: rode <code>python server.py</code> na pasta do Jarvis (e deixe o terminal aberto), ou abra o Jarvis pelo atalho da área de trabalho.</div>';
async function proxyText(url) {
  url = url.trim().replace(/^webcal:\/\//i, "https://");
  const res = await tfetch(ANT + "/proxy?url=" + encodeURIComponent(url), {}, 25000);
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.text();
}
if (SERVED) { const ping = () => fetch("/ping").catch(() => {}); ping(); setInterval(ping, 20000); }

/* ═══════════════ PARSER ICS (assets/js/ics.js) ═══════════════ */
const { parseICS, expandEvents, rruleStarts } = JarvisICS;

/* ═══════════════ AGENDA ═══════════════ */
const AG = { events: [], errors: [], state: "", ts: 0, inflight: null };
const getCals = () => jget("jarvis_calendars", P2.defaultCalendars);
const agWindow = () => { const ws = sod(new Date()); return { ws, we: addDays(ws, P2.agendaDays + 1) }; };
function loadAgenda(force) {
  if (AG.inflight) return AG.inflight;
  if (!force && AG.ts && Date.now() - AG.ts < 60000) return Promise.resolve();
  AG.inflight = (async () => {
    const cals = getCals().filter(c => (c.url || "").trim());
    if (!cals.length) { AG.state = "nocfg"; AG.events = []; AG.errors = []; renderAgenda(); return; }
    if (!(await checkAntenna())) { AG.state = "offline"; renderAgenda(); return; }
    if (!AG.ts) { AG.state = "loading"; renderAgenda(); }
    const { ws, we } = agWindow(), evs = [], errs = [];
    await Promise.all(cals.map(async c => {
      try {
        const txt = await proxyText(c.url);
        if (!/BEGIN:VCALENDAR/i.test(txt)) throw new Error("o link não devolveu uma agenda (confira se é o endereço secreto iCal)");
        expandEvents(parseICS(txt), ws, we).forEach(e => evs.push(Object.assign(e, { cal: c })));
      } catch (err) { errs.push((c.nome || "Agenda") + ": " + friendlyErr(err)); }
    }));
    evs.sort((a, b) => (a.start - b.start) || (b.allDay - a.allDay));
    AG.events = evs; AG.errors = errs; AG.state = "ok"; AG.ts = Date.now();
    renderAgenda();
  })().finally(() => { AG.inflight = null; });
  return AG.inflight;
}
function eventsOn(day) {
  const k = dayKey(day), ws = agWindow().ws;
  return AG.events.filter(e => dayKey(e.start < ws ? ws : e.start) === k);
}
function nextEvent() { const now = new Date(); return AG.events.find(e => !e.allDay && e.start > now) || null; }
function renderAgenda(quiet) {
  const el = $("agBody"), meta = $("agMeta");
  if (!el) return;
  el.classList.toggle("quiet", !!quiet);
  if (AG.state === "nocfg") { meta.textContent = ""; el.innerHTML = '<div class="empty">Nenhuma agenda conectada ainda. Clique em <b>⚙</b> e cole o <b>endereço secreto em formato iCal</b> das suas agendas.</div>'; return; }
  if (AG.state === "offline") { el.innerHTML = offlineHTML(); return; }
  if (AG.state === "loading") { el.innerHTML = '<div class="loading">SINCRONIZANDO AGENDA...</div>'; return; }
  if (AG.state !== "ok") { el.innerHTML = ""; return; }
  const now = new Date(), ws = agWindow().ws, next = nextEvent();
  let h = AG.errors.map(e => '<div class="err">⚠ ' + esc(e) + "</div>").join(""), any = false;
  for (let i = 0; i <= P2.agendaDays; i++) {
    const day = addDays(ws, i), list = eventsOn(day);
    if (i > 0 && !list.length) continue;
    const dm = pad(day.getDate()) + "/" + pad(day.getMonth() + 1);
    const label = i === 0 ? "HOJE · " + WD[day.getDay()] + " " + dm : i === 1 ? "AMANHÃ · " + dm : WD[day.getDay()] + " · " + dm;
    h += '<div class="day' + (i === 0 ? " today" : "") + '"><h4>' + esc(label.toUpperCase()) + "</h4>";
    if (!list.length) h += '<div class="empty">Agenda livre hoje. ✨</div>';
    list.forEach((e, k) => {
      any = true;
      const isNext = next === e, past = !e.allDay && e.end < now, nowOn = !e.allDay && e.start <= now && e.end > now;
      h += '<div class="ev' + (isNext ? " next" : "") + (past ? " past" : "") + '" style="--c:' + esc(e.cal.cor || "#a855f7") + ";animation-delay:" + (k * 40) + 'ms">' +
        '<span class="t' + (e.allDay ? " allday" : "") + '">' + (e.allDay ? "DIA TODO" : hhmm(e.start)) + "</span>" +
        '<div class="b"><div class="ti">' + esc(e.title) + "</div>" + (e.location ? '<div class="lo">📍 ' + esc(e.location) + "</div>" : "") + "</div>" +
        (nowOn ? '<span class="cd">AGORA</span>' : isNext ? '<span class="cd">' + shortDur(e.start - now) + "</span>" : "") +
        '<span class="cal">' + esc(e.cal.nome || "") + "</span></div>";
    });
    h += "</div>";
  }
  if (!any) h += '<div class="empty">Nada marcado nos próximos ' + P2.agendaDays + " dias.</div>";
  el.innerHTML = h;
  meta.textContent = AG.events.length + " eventos · " + getCals().filter(c => c.url).length + " agendas · " + hhmm(new Date(AG.ts));
}

/* ═══════════════ E-MAILS ═══════════════ */
const EM = { list: [], errors: [], state: "", ts: 0, inflight: null, tri: jget("jarvis_email_triage", {}), ruidoOpen: false };
const getAccts = () => jget("jarvis_emails", P2.defaultEmails);
const imapHost = addr => P2.imapHosts[(String(addr).split("@")[1] || "").toLowerCase()] || null;
const senderName = m => { const s = m.remetente || ""; const mm = s.match(/^\s*"?([^"<]+?)"?\s*</); return (mm ? mm[1] : s.replace(/[<>]/g, "")).trim() || "(desconhecido)"; };
const tri = m => EM.tri[m.key] || { balde: "info", resumo: m.assunto, by: "local" };
function buckets() {
  const b = { acao: [], info: [], ruido: [] };
  EM.list.forEach(m => (b[tri(m).balde] || b.info).push(m));
  return b;
}
function loadEmails(force) {
  if (EM.inflight) return EM.inflight;
  if (!force && EM.ts && Date.now() - EM.ts < P2.emailRefreshMin * 60000) return Promise.resolve();
  EM.inflight = (async () => {
    const accts = getAccts().filter(a => a.email && a.senhaApp);
    if (!accts.length) { EM.state = "nocfg"; EM.list = []; renderEmails(); updateBadge(); return; }
    if (!(await checkAntenna())) { EM.state = "offline"; renderEmails(); return; }
    if (!EM.ts) { EM.state = "loading"; renderEmails(); }
    const all = [], errs = [];
    await Promise.all(accts.map(async a => {
      const host = imapHost(a.email);
      if (!host) { errs.push((a.apelido || a.email) + ": provedor não suportado pela antena (só Gmail)"); return; }
      try {
        const r = await tfetch(ANT + "/emails", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ host, usuario: a.email.trim(), senhaApp: a.senhaApp.replace(/\s+/g, ""), quantidade: P2.emailCount })
        }, 60000);
        const j = await r.json().catch(() => ({}));
        if (!r.ok) { errs.push((a.apelido || a.email) + ": " + (j.erro || "erro " + r.status)); return; }
        (j.emails || []).forEach(m => all.push(Object.assign(m, { acct: a, key: a.email + "|" + m.id })));
      } catch (e) { errs.push((a.apelido || a.email) + ": não consegui falar com a antena (" + friendlyErr(e) + ")"); }
    }));
    all.sort((x, y) => new Date(y.data) - new Date(x.data));
    EM.list = all; EM.errors = errs;
    await triageEmails(all);
    EM.state = "ok"; EM.ts = Date.now();
    renderEmails(); updateBadge();
  })().finally(() => { EM.inflight = null; });
  return EM.inflight;
}
function localTriage(m) {
  const s = norm(m.remetente + " " + m.assunto + " " + m.trecho);
  const head = (m.assunto || "") + " " + String(m.trecho || "").slice(0, 300);
  let balde = "info";
  if (/no ?reply|nao responda|newsletter|unsubscribe|descadastr|cancelar inscricao|promo|oferta|desconto|cupom|black friday|liquidacao|frete gratis|marketing|notification|notificacao automatica|mailer daemon/.test(s)) balde = "ruido";
  else if (/\?/.test(head) || /prazo|fatura|boleto|vencimento|vence |reuniao|por favor|urgente|responda|confirme|confirmar|aprovacao|aprovar|entrevista|convite|deadline|pendente|pagamento|assinar|retorno|poderia|pode me/.test(s)) balde = "acao";
  return { balde, resumo: String(m.assunto || "(sem assunto)").slice(0, 140) };
}
async function aiTriage(batch) {
  const B = P2.buckets;
  const sys = "Você classifica e-mails de uma caixa de entrada. Responda APENAS com um array JSON válido, sem nenhum texto antes ou depois.";
  const u = "Critérios dos baldes:\n- acao: " + B.acao + "\n- info: " + B.info + "\n- ruido: " + B.ruido +
    "\n\nPara cada e-mail devolva {\"id\": número, \"balde\": \"acao\"|\"info\"|\"ruido\", \"resumo\": \"uma frase curta em português do Brasil\"}.\n\nE-MAILS:\n" +
    batch.map((m, i) => "#" + i + " | De: " + m.remetente + " | Assunto: " + m.assunto + " | Trecho: " + String(m.trecho || "").replace(/\s+/g, " ").slice(0, 200)).join("\n");
  const txt = await callClaude(sys, u, Math.min(4000, 150 + batch.length * 70));
  const j = txt.match(/\[[\s\S]*\]/);
  if (!j) throw new Error("resposta sem JSON");
  return JSON.parse(j[0]);
}
async function triageEmails(list) {
  const cache = EM.tri, key = getKey(), now = Date.now();
  const pend = list.filter(m => !cache[m.key] || (cache[m.key].by === "local" && key));   // já triado pela IA = NUNCA reenviado
  if (pend.length && key) {
    for (let i = 0; i < pend.length; i += 40) {                    // 1 chamada por lote
      const batch = pend.slice(i, i + 40);
      try {
        (await aiTriage(batch)).forEach(r => {
          const m = batch[+r.id];
          if (m && ["acao", "info", "ruido"].includes(r.balde)) cache[m.key] = { balde: r.balde, resumo: String(r.resumo || m.assunto).slice(0, 160), by: "ia", ts: now };
        });
      } catch (e) { console.warn("Triagem por IA falhou, usando triagem local:", e); }
    }
  }
  list.forEach(m => { if (!cache[m.key]) cache[m.key] = Object.assign(localTriage(m), { by: "local", ts: now }); cache[m.key].seen = now; });
  Object.keys(cache).forEach(k => { if (now - (cache[k].seen || cache[k].ts || 0) > 45 * DAY) delete cache[k]; });
  jset("jarvis_email_triage", cache);
}
function bucketHTML(k, title, arr) {
  const collapsed = k === "ruido" && !EM.ruidoOpen;
  let h = '<div class="bucket ' + k + (collapsed ? " collapsed" : "") + '"><h4' + (k === "ruido" ? ' data-toggle="ruido"' : "") + ">" + title + " · " + arr.length +
    (k === "ruido" ? ' <span style="font-size:10px;letter-spacing:.1em">' + (collapsed ? "▸ MOSTRAR" : "▾ ESCONDER") + "</span>" : "") + '</h4><div class="mails">';
  if (!arr.length) h += '<div class="empty">' + (k === "acao" ? "Nada pedindo ação. Caixa sob controle! ✨" : "Nada aqui.") + "</div>";
  arr.forEach((m, i) => {
    const t = tri(m), cor = esc(m.acct.cor || "#a855f7");
    h += '<div class="mail' + (m.lido ? "" : " unread") + '" style="animation-delay:' + (i * 30) + 'ms">' +
      '<div class="top"><span class="cdot" style="background:' + cor + ";box-shadow:0 0 8px " + cor + '"></span><span class="from">' + esc(senderName(m)) + "</span>" +
      (t.by === "local" ? '<span class="loc">TRIAGEM LOCAL</span>' : "") + '<span class="when">' + relTime(new Date(m.data)) + "</span></div>" +
      '<div class="sum">' + esc(t.resumo) + "</div>" +
      '<div class="more"><b>' + esc(m.assunto) + "</b>\n" + esc(m.trecho || "(sem trecho)") + "\n\n— " + esc(m.acct.apelido || "") + " · " + esc(m.remetente) + "</div></div>";
  });
  return h + "</div></div>";
}
function renderEmails() {
  const el = $("emBody"), meta = $("emMeta");
  if (!el) return;
  if (EM.state === "nocfg") { meta.textContent = ""; el.innerHTML = '<div class="empty">Nenhuma conta com senha de app ainda. Clique em <b>⚙</b> e cole a senha de app de 16 letras da sua conta Gmail.</div>'; return; }
  if (EM.state === "offline") { el.innerHTML = offlineHTML(); return; }
  if (EM.state === "loading") { el.innerHTML = '<div class="loading">LENDO CAIXA DE ENTRADA...</div>'; return; }
  if (EM.state !== "ok") { el.innerHTML = ""; return; }
  const b = buckets();
  el.innerHTML = EM.errors.map(e => '<div class="err">⚠ ' + esc(e) + "</div>").join("") +
    bucketHTML("acao", "⚡ AÇÃO", b.acao) + bucketHTML("info", "ℹ INFO", b.info) + bucketHTML("ruido", "🔇 RUÍDO", b.ruido);
  meta.textContent = EM.list.length + " analisados · " + hhmm(new Date(EM.ts));
}
function updateBadge() {
  const n = EM.state === "ok" ? buckets().acao.length : 0;
  $("actPill").textContent = "⚡ " + n + " AÇÃO";
  $("actPill").classList.toggle("hidden", !n);
  $("tabBadge").textContent = n;
  $("tabBadge").classList.toggle("hidden", !n);
}
$("emBody").addEventListener("click", e => {
  if (e.target.closest("[data-toggle]")) { EM.ruidoOpen = !EM.ruidoOpen; renderEmails(); return; }
  const m = e.target.closest(".mail");
  if (m) m.classList.toggle("open");
});

/* ═══════════════ NOTÍCIAS ═══════════════ */
const NW = { data: null, ts: 0, state: "", inflight: null, errors: [], stale: false };
const getTopics = () => jget("jarvis_news_topics", P2.newsTopics);
const newsURL = q => "https://news.google.com/rss/search?q=" + encodeURIComponent(q) + "&hl=" + P2.newsLang.hl + "&gl=" + P2.newsLang.gl + "&ceid=" + encodeURIComponent(P2.newsLang.ceid);
function cleanTitle(t, src) {
  t = String(t || "").trim();
  if (src && t.endsWith(" - " + src)) return t.slice(0, -(src.length + 3)).trim();
  return t.replace(/\s+-\s+[^-]{2,60}$/, "").trim();
}
function parseRSS(xml) {
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  if (doc.querySelector("parsererror")) throw new Error("RSS inválido");
  return Array.from(doc.querySelectorAll("item")).map(it => {
    const g = s => { const x = it.querySelector(s); return x ? x.textContent.trim() : ""; };
    const source = g("source");
    return { title: cleanTitle(g("title"), source), link: g("link"), date: g("pubDate"), source };
  }).filter(i => i.title);
}
async function fetchTopic(q) { return parseRSS(await proxyText(newsURL(q))).slice(0, P2.newsPerTopic); }
function loadNews(force) {
  if (NW.inflight) return NW.inflight;
  NW.inflight = (async () => {
    const topics = getTopics(), cache = jget("jarvis_news_cache", null);
    const sameTopics = cache && JSON.stringify(cache.topics) === JSON.stringify(topics);
    if (!force && sameTopics && Date.now() - cache.ts < (economy ? P2.newsMinGapMs : 15000)) {
      NW.data = cache.data; NW.ts = cache.ts; NW.state = "ok"; renderNews(); return;
    }
    if (!(await checkAntenna())) {
      if (sameTopics) { NW.data = cache.data; NW.ts = cache.ts; NW.state = "ok"; NW.stale = true; } else NW.state = "offline";
      renderNews(); return;
    }
    if (!NW.data) { NW.state = "loading"; renderNews(); }
    const data = {}, errs = [];
    await Promise.all(topics.map(async t => {
      try { data[t] = await fetchTopic(t); }
      catch (e) { errs.push(t + ": " + friendlyErr(e)); data[t] = (sameTopics && cache.data[t]) || []; }
    }));
    NW.data = data; NW.errors = errs; NW.ts = Date.now(); NW.state = "ok"; NW.stale = false;
    jset("jarvis_news_cache", { ts: NW.ts, topics, data });
    renderNews();
  })().finally(() => { NW.inflight = null; });
  return NW.inflight;
}
function renderNews() {
  const el = $("nwBody"), meta = $("nwMeta");
  if (!el) return;
  if (NW.state === "offline") { el.innerHTML = offlineHTML(); return; }
  if (NW.state === "loading") { el.innerHTML = '<div class="loading">VARRENDO MANCHETES...</div>'; return; }
  if (NW.state !== "ok" || !NW.data) { el.innerHTML = ""; return; }
  let h = NW.errors.map(e => '<div class="err">⚠ ' + esc(e) + "</div>").join("");
  if (NW.stale) h += '<div class="offline" style="margin-bottom:10px">📡 Antena offline: mostrando as últimas manchetes salvas.</div>';
  h += '<div class="news-grid">';
  getTopics().forEach(t => {
    const items = NW.data[t] || [];
    h += '<div class="topic"><h4>◆ ' + esc(t.toUpperCase()) + "</h4>";
    if (!items.length) h += '<div class="empty">Sem manchetes agora.</div>';
    items.forEach((it, i) => {
      const safe = /^https:\/\//i.test(it.link) ? it.link : "#";
      h += '<a class="news" href="' + esc(safe) + '" target="_blank" rel="noopener noreferrer" style="animation-delay:' + (i * 35) + 'ms"><div class="nt">' + esc(it.title) + '</div><div class="ns">' + esc(it.source || "Google News") + " · " + relTime(new Date(it.date)) + "</div></a>";
    });
    h += "</div>";
  });
  el.innerHTML = h + "</div>";
  meta.textContent = getTopics().length + " assuntos · " + hhmm(new Date(NW.ts));
}

/* ═══════════════ CLIMA (Open-Meteo, sem chave) ═══════════════ */
const WMO = c => c === 0 ? "céu limpo" : c <= 2 ? "parcialmente nublado" : c === 3 ? "nublado" : c <= 48 ? "com neblina" : c <= 57 ? "com garoa" : c <= 67 ? "com chuva" : c <= 77 ? "com neve" : c <= 82 ? "com pancadas de chuva" : "com trovoadas";
async function getWeather() {
  const city = lsGet("jarvis_city") || P2.digest.city;
  let geo = jget("jarvis_geo", null);
  if (!geo || geo.q !== city) {
    const r = await tfetch("https://geocoding-api.open-meteo.com/v1/search?count=1&language=pt&format=json&name=" + encodeURIComponent(city), {}, 8000);
    const g = ((await r.json()).results || [])[0];
    if (!g) throw new Error("cidade não encontrada");
    geo = { q: city, name: g.name, lat: g.latitude, lon: g.longitude };
    jset("jarvis_geo", geo);
  }
  const u = "https://api.open-meteo.com/v1/forecast?latitude=" + geo.lat + "&longitude=" + geo.lon +
    "&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=" + encodeURIComponent(P2.timezone) + "&forecast_days=1";
  const j = await (await tfetch(u, {}, 8000)).json();
  const pp = j.daily.precipitation_probability_max;
  return { cidade: geo.name, agora: Math.round(j.current.temperature_2m), desc: WMO(j.daily.weather_code[0]), max: Math.round(j.daily.temperature_2m_max[0]), min: Math.round(j.daily.temperature_2m_min[0]), chuva: pp ? pp[0] : null };
}

/* ═══════════════ MORNING DIGEST ═══════════════ */
const DG = { state: "", last: jget("jarvis_digest_cache", null) };
let digestAbort = false;
const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
function buildPack(clima) {
  const now = new Date(), b = buckets();
  const manchetes = {};
  if (NW.data) getTopics().forEach(t => { const v = (NW.data[t] || []).slice(0, 3).map(i => i.title); if (v.length) manchetes[t] = v; });
  return {
    data: now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    hora: hhmm(now),
    clima: clima || null,
    agendaHoje: AG.state === "ok" ? eventsOn(now).slice(0, 15).map(e => (e.allDay ? "dia todo" : hhmm(e.start)) + " · " + e.title) : null,
    emails: EM.state === "ok" ? { novos24h: EM.list.filter(m => new Date(m.data) > Date.now() - DAY).length, acao: b.acao.slice(0, 6).map(m => senderName(m) + ": " + tri(m).resumo) } : null,
    manchetes,
    tarefas: (jget("jarvis_tasks", []) || []).filter(t => !t.done).slice(0, 6).map(t => t.text),
    metas: NOTES.filter(n => n.area === "metas").slice(0, 2).map(n => n.title + ": " + n.body)
  };
}
function focusLine() {
  const m = NOTES.find(n => n.area === "metas");
  if (!m) return "Foco do dia: um passo de cada vez, mas sempre pra frente.";
  let b = (m.body.split(":").slice(1).join(":").trim() || m.body).split(/[;.]/)[0].trim();
  return "Foco do dia: " + b.charAt(0).toLowerCase() + b.slice(1) + ".";
}
function templateDigest(p) {
  const out = ["Bom dia, " + A() + "! Hoje é " + p.data + "."];
  if (p.clima) out.push("Em " + p.clima.cidade + ", " + p.clima.agora + " graus agora, " + p.clima.desc + ", com máxima de " + p.clima.max + " e mínima de " + p.clima.min + (p.clima.chuva != null ? ", e " + p.clima.chuva + "% de chance de chuva." : "."));
  if (p.agendaHoje) out.push(p.agendaHoje.length ? "Na agenda: " + p.agendaHoje.slice(0, 6).map(s => s.replace(" · ", ", ")).join("; ") + "." : "Sua agenda está livre hoje.");
  if (p.emails) out.push(p.emails.novos24h + " e-mails nas últimas 24 horas" + (p.emails.acao.length ? ", e " + p.emails.acao.length + " pedem ação: " + p.emails.acao.slice(0, 3).join("; ") + "." : ", nenhum pedindo ação."));
  const tops = Object.entries(p.manchetes || {});
  if (tops.length) out.push("Nas notícias: " + tops.slice(0, 4).map(([t, v]) => t + ": " + v[0]).join(". ") + ".");
  if (p.tarefas && p.tarefas.length) out.push("Tarefas pendentes: " + p.tarefas.slice(0, 4).join("; ") + ".");
  out.push(focusLine());
  return tidy(out.join(" "));
}
async function aiDigest(pack) {
  const curto = P2.digest.size === "curto";
  const sys = "Você é " + CONFIG.name + ", o assistente pessoal de voz de " + CONFIG.owner + ". Personalidade: " + CONFIG.persona + ", leve, espirituoso e perspicaz. Sempre trate o usuário como \"" + A() + "\". " +
    "Escreva o MORNING DIGEST: um briefing matinal corrido, natural e FALADO em português do Brasil, " + (curto ? "com cerca de 70 a 90 palavras (uns 30 segundos de fala)" : "com cerca de 150 a 180 palavras (cerca de 1 minuto de fala)") + ". " +
    "Ordem: saudação com dia da semana e data; clima; agenda de hoje evento por evento; tarefas pendentes; e-mails (quantos chegaram e quais pedem ação); principais manchetes; e TERMINE com uma frase de foco do dia conectada às metas do usuário. " +
    "Sem emojis, sem markdown, sem listas, sem títulos. Se algum bloco vier nulo ou vazio, simplesmente não fale dele.";
  return stripSave(await callClaude(sys, "Dados do dia (JSON):\n" + JSON.stringify(pack), curto ? 500 : 800));
}
async function runDigest(trigger) {
  if (busy) return;
  digestAbort = false;
  busy = true; stopRec(); setState("thinking");
  showTab("digest", true); DG.state = "loading"; renderDigest();
  const [clima] = await Promise.all([
    P2.digest.weather ? withTimeout(getWeather().catch(() => null), 9000) : null,
    withTimeout(loadAgenda(false).catch(() => {}), 25000),
    withTimeout(loadEmails(false).catch(() => {}), 60000),
    withTimeout(loadNews(false).catch(() => {}), 25000)
  ]);
  if (digestAbort) { DG.state = "ok"; renderDigest(); busy = false; endBusy(); return; }
  const pack = buildPack(clima);
  let text = "", by = "ia";
  if (getKey()) { try { text = await aiDigest(pack); } catch (e) { console.warn("Digest por IA falhou, usando modelo local:", e); } }
  if (!text) { text = templateDigest(pack); by = "local"; }
  lsSet("jarvis_last_digest", todayStr());
  DG.last = { date: todayStr(), at: Date.now(), text, by, model: CONFIG.model, trigger, pack };
  jset("jarvis_digest_cache", DG.last);
  DG.state = "ok"; renderDigest();
  busy = false;
  if (digestAbort) { endBusy(); return; }
  if (P2.digest.speak) speak(text); else { logBot(text); endBusy(); }
}
function renderDigest() {
  const el = $("dgBody");
  if (!el) return;
  const last = DG.last;
  let h = "";
  if (DG.state === "loading") h += '<div class="loading">MONTANDO SEU BRIEFING...</div>';
  if (last && DG.state !== "loading") {
    const p = last.pack || {};
    h += '<div class="dg-chips">' +
      (p.clima ? '<div class="chip"><b>CLIMA · ' + esc(String(p.clima.cidade).toUpperCase()) + "</b>" + p.clima.agora + "° agora · " + p.clima.min + "°/" + p.clima.max + "° · " + esc(p.clima.desc) + (p.clima.chuva != null ? " · ☔ " + p.clima.chuva + "%" : "") + "</div>" : "") +
      (p.agendaHoje ? '<div class="chip"><b>AGENDA HOJE</b>' + p.agendaHoje.length + " compromisso(s)</div>" : "") +
      (p.emails ? '<div class="chip"><b>E-MAILS</b>' + p.emails.novos24h + " em 24h · ⚡ " + p.emails.acao.length + " ação</div>" : "") +
      (p.manchetes ? '<div class="chip"><b>RADAR</b>' + Object.keys(p.manchetes).length + " assuntos</div>" : "") + "</div>";
    h += '<div class="dg-text">' + esc(last.text) + "</div>" +
      '<div class="dg-meta">' + (last.date === todayStr() ? "HOJE" : esc(last.date)) + " · " + hhmm(new Date(last.at)) + " · " +
      (last.by === "ia" ? "gerado pela IA (" + esc(last.model || CONFIG.model) + ")" : "modo local, sem custo") + "</div>";
  } else if (DG.state !== "loading") {
    h += '<div class="empty">Nenhum digest ainda. Diga <b>"' + esc(CONFIG.wakeWord) + ', bom dia"</b> ou clique em gerar.</div>';
  }
  h += '<div class="dg-actions"><button class="btn-primary" data-dg="run">☀ GERAR DIGEST</button>' + (last ? '<button class="btn-ghost" data-dg="say">🔊 OUVIR DE NOVO</button>' : "") + "</div>";
  el.innerHTML = h;
  $("dgMeta").textContent = (P2.digest.size === "curto" ? "curto ~30s" : "médio ~1min") + " · " + (economy ? "economia ON" : "economia OFF");
}
$("dgBody").addEventListener("click", e => {
  const b = e.target.closest("[data-dg]");
  if (!b) return;
  if (b.dataset.dg === "run") runDigest("botao");
  else if (DG.last && !busy) speak(DG.last.text);
});
$("stopBtn").addEventListener("click", () => { digestAbort = true; });

/* ═══════════════ ABAS ═══════════════ */
let activeTab = "agenda";
function showTab(name, noLoad) {
  activeTab = name;
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab === name));
  document.querySelectorAll(".panel").forEach(p => p.classList.toggle("show", p.dataset.panel === name));
  if (noLoad) return;
  if (name === "agenda") { renderAgenda(); loadAgenda(false); }
  if (name === "emails") { renderEmails(); loadEmails(false); }
  if (name === "news") { renderNews(); loadNews(false); }
  if (name === "digest") renderDigest();
}
document.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => showTab(b.dataset.tab)));
$("agRefresh").onclick = () => loadAgenda(true);
$("emRefresh").onclick = () => loadEmails(true);
$("nwRefresh").onclick = () => loadNews(true);
$("digestBtn").onclick = () => runDigest("botao");
$("actPill").onclick = () => { showTab("emails"); $("mods").scrollIntoView({ behavior: "smooth", block: "start" }); };

/* ═══════════════ CONFIGURAÇÕES (⚙) ═══════════════ */
let draft = null;
function openSettings() {
  draft = { cals: JSON.parse(JSON.stringify(getCals())), mails: JSON.parse(JSON.stringify(getAccts())), model: CONFIG.model, economy };
  $("setTopics").value = getTopics().join("\n");
  $("setCity").value = lsGet("jarvis_city") || P2.digest.city;
  renderSettings();
  $("setModal").classList.add("open"); $("setModal").setAttribute("aria-hidden", "false");
}
function closeSettings() { $("setModal").classList.remove("open"); $("setModal").setAttribute("aria-hidden", "true"); draft = null; }
function renderSettings() {
  $("setModels").innerHTML = Object.values(P2.models).map(m =>
    '<button type="button" class="model' + (m.id === draft.model ? " sel" : "") + '" data-model="' + m.id + '"><b>' + m.label + "</b><small>" + m.id + "</small><small>" + m.desc + "</small></button>").join("");
  $("setEconomy").checked = draft.economy;
  $("setCals").innerHTML = draft.cals.map((c, i) =>
    '<div class="srow" data-list="cals" data-i="' + i + '"><input data-f="nome" value="' + esc(c.nome || "") + '" placeholder="Nome">' +
    '<input class="wide-f" data-f="url" type="password" value="' + esc(c.url || "") + '" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" autocomplete="off" spellcheck="false">' +
    '<input data-f="cor" type="color" value="' + esc(c.cor || "#a855f7") + '"><button type="button" class="xbtn" data-del="cals" title="Remover">✕</button></div>').join("") || '<div class="howto">Nenhuma agenda.</div>';
  $("setMails").innerHTML = draft.mails.map((a, i) =>
    '<div class="srow mailrow" data-list="mails" data-i="' + i + '"><input class="wide-f" data-f="email" type="email" value="' + esc(a.email || "") + '" placeholder="voce@gmail.com" spellcheck="false">' +
    '<input data-f="senhaApp" type="password" value="' + esc(a.senhaApp || "") + '" placeholder="senha de app (16 letras)" autocomplete="off">' +
    '<input data-f="apelido" value="' + esc(a.apelido || "") + '" placeholder="Apelido">' +
    '<input data-f="cor" type="color" value="' + esc(a.cor || "#a855f7") + '"><button type="button" class="xbtn" data-del="mails" title="Remover">✕</button></div>').join("") || '<div class="howto">Nenhuma conta.</div>';
}
$("setModal").addEventListener("input", e => {
  const row = e.target.closest(".srow"), f = e.target.dataset.f;
  if (row && f && draft) draft[row.dataset.list][+row.dataset.i][f] = e.target.value;
});
$("setModal").addEventListener("click", e => {
  if (e.target === $("setModal")) return closeSettings();
  const mb = e.target.closest("[data-model]");
  if (mb) { draft.model = mb.dataset.model; renderSettings(); return; }
  const del = e.target.closest("[data-del]");
  if (del) { const row = del.closest(".srow"); draft[del.dataset.del].splice(+row.dataset.i, 1); renderSettings(); }
});
$("setEconomy").addEventListener("change", e => { if (draft) draft.economy = e.target.checked; });
$("addCal").onclick = () => { draft.cals.push({ nome: "Agenda " + (draft.cals.length + 1), cor: P2.extraColors[draft.cals.length % P2.extraColors.length], url: "" }); renderSettings(); };
$("addMail").onclick = () => { draft.mails.push({ email: "", senhaApp: "", apelido: "Conta " + (draft.mails.length + 1), cor: P2.extraColors[draft.mails.length % P2.extraColors.length] }); renderSettings(); };
$("setCancel").onclick = closeSettings;
$("gearBtn").onclick = openSettings;
document.addEventListener("keydown", e => { if (e.key === "Escape" && $("setModal").classList.contains("open")) closeSettings(); });
$("setSave").onclick = () => {
  const oldTopics = JSON.stringify(getTopics());
  jset("jarvis_calendars", draft.cals.map(c => ({ nome: (c.nome || "Agenda").trim(), cor: c.cor, url: (c.url || "").trim() })));
  jset("jarvis_emails", draft.mails.map(a => ({ email: (a.email || "").trim(), senhaApp: (a.senhaApp || "").replace(/\s+/g, ""), apelido: (a.apelido || a.email || "Conta").trim(), cor: a.cor })));
  CONFIG.model = draft.model; lsSet("jarvis_model", draft.model);
  economy = draft.economy; lsSet("jarvis_economy", economy ? "on" : "off");
  const topics = $("setTopics").value.split("\n").map(s => s.trim()).filter(Boolean).slice(0, 8);
  jset("jarvis_news_topics", topics.length ? topics : P2.newsTopics);
  lsSet("jarvis_city", $("setCity").value.trim() || P2.digest.city);
  closeSettings();
  AG.ts = 0; EM.ts = 0;
  loadAgenda(true); loadEmails(true);
  if (JSON.stringify(getTopics()) !== oldTopics) loadNews(true);
  renderDigest();
};

/* ═══════════════ COMANDOS DE VOZ LOCAIS (sem API) ═══════════════ */
function agendaUnavailable() {
  if (AG.state === "nocfg") return "Ainda não conectei sua agenda, " + A() + ". Clique na engrenagem e cole o endereço secreto em formato iCal.";
  if (AG.state === "offline") return "A antena está desligada, " + A() + ". Abra o Jarvis pelo atalho ou rode python server.py na pasta.";
  if (AG.state === "ok" && !AG.events.length && AG.errors.length) return "Não consegui ler sua agenda agora: " + AG.errors[0] + ".";
  return null;
}
function emailUnavailable() {
  if (EM.state === "nocfg") return "Ainda não conectei seus e-mails, " + A() + ". Clique na engrenagem e cole a senha de app da sua conta Gmail.";
  if (EM.state === "offline") return "A antena está desligada, " + A() + ". Sem ela eu não alcanço sua caixa de entrada.";
  if (EM.state === "ok" && !EM.list.length && EM.errors.length) return "Não consegui ler seus e-mails: " + EM.errors[0] + ".";
  return null;
}
function findTopic(arg) {
  const a = norm(arg);
  return getTopics().find(t => { const n = norm(t); return n.includes(a) || a.includes(n) || n.split(" ").some(w => w.length > 3 && a.includes(w)); }) || null;
}
function readHeadlines(items, n) { return items.slice(0, n).map(i => i.title).join(". ") + "."; }
const LOCAL = {
  async today() {
    showTab("agenda", true); await loadAgenda(false); renderAgenda();
    const u = agendaUnavailable(); if (u) return u;
    const list = eventsOn(new Date());
    if (!list.length) return "Agenda livre hoje, " + A() + ". Nenhum compromisso marcado.";
    return A() + ", hoje você tem " + list.length + (list.length === 1 ? " compromisso: " : " compromissos: ") +
      list.slice(0, 8).map(e => e.allDay ? "o dia todo, " + e.title : "às " + spokenTime(e.start) + ", " + e.title).join("; ") + ".";
  },
  async next() {
    showTab("agenda", true); await loadAgenda(false); renderAgenda();
    const u = agendaUnavailable(); if (u) return u;
    const n = nextEvent(), now = new Date();
    if (!n) return "Nenhum compromisso pela frente nos próximos " + P2.agendaDays + " dias, " + A() + ". Agenda livre!";
    return "Seu próximo compromisso é " + n.title + ", " + dayLabelSpoken(n.start) + " às " + spokenTime(n.start) + (n.location ? ", em " + n.location : "") + ". Faltam " + spokenDur(n.start - now) + ".";
  },
  async week() {
    showTab("agenda", true); await loadAgenda(false); renderAgenda();
    const u = agendaUnavailable(); if (u) return u;
    const ws = agWindow().ws, parts = [];
    for (let i = 0; i <= P2.agendaDays; i++) {
      const d = addDays(ws, i), l = eventsOn(d);
      if (l.length) parts.push((i === 0 ? "Hoje" : i === 1 ? "Amanhã" : WD[d.getDay()].charAt(0).toUpperCase() + WD[d.getDay()].slice(1)) + ", " + l.length + (l.length === 1 ? " compromisso: " : " compromissos: ") + l.slice(0, 3).map(e => e.title).join(", "));
    }
    if (!parts.length) return "Semana livre, " + A() + ". Nada marcado nos próximos " + P2.agendaDays + " dias.";
    return "Sua semana, " + A() + ". " + parts.join(". ") + ".";
  },
  async emails() {
    showTab("emails", true); await loadEmails(false); renderEmails();
    const u = emailUnavailable(); if (u) return u;
    const b = buckets();
    let s = A() + ", analisei " + EM.list.length + " e-mails: " + b.acao.length + " pedem ação, " + b.info.length + " são informativos e " + b.ruido.length + " são ruído.";
    if (b.acao.length) s += " Os que pedem ação: " + b.acao.slice(0, 5).map(m => "de " + senderName(m) + ", " + tri(m).resumo).join("; ") + ".";
    return s;
  },
  async important() {
    showTab("emails", true); await loadEmails(false); renderEmails();
    const u = emailUnavailable(); if (u) return u;
    const a = buckets().acao;
    if (!a.length) return "Nenhum e-mail pedindo ação, " + A() + ". Caixa sob controle, pode respirar!";
    return "Sim, " + A() + ": " + a.length + (a.length === 1 ? " e-mail pede" : " e-mails pedem") + " ação. " + a.slice(0, 5).map(m => "De " + senderName(m) + ": " + tri(m).resumo).join(". ") + ".";
  },
  async news() {
    showTab("news", true); await loadNews(false); renderNews();
    if (NW.state === "offline") return "A antena está desligada, " + A() + ", então não consigo buscar as notícias.";
    const parts = getTopics().map(t => { const it = (NW.data && NW.data[t]) || []; return it.length ? "Em " + t + ": " + it[0].title : ""; }).filter(Boolean);
    return parts.length ? "As manchetes principais, " + A() + ". " + parts.join(". ") + "." : "Não encontrei manchetes agora, " + A() + ".";
  },
  async newsTopic(arg) {
    if (/^(hoje|do dia|de hoje|agora|hoje cedo)$/.test(arg)) return LOCAL.news();
    showTab("news", true);
    const t = findTopic(arg);
    if (t) {
      await loadNews(false); renderNews();
      const items = (NW.data && NW.data[t]) || [];
      return items.length ? "Sobre " + t + ": " + readHeadlines(items, 3) : "Sem manchetes de " + t + " agora.";
    }
    if (!(await checkAntenna())) return "A antena está desligada, " + A() + ".";
    const items = await fetchTopic(arg);
    return items.length ? "Sobre " + arg + ": " + readHeadlines(items, 3) : "Não achei notícias sobre " + arg + " agora.";
  },
  async emailsRefresh() {
    showTab("emails", true); await loadEmails(true); renderEmails();
    const u = emailUnavailable(); if (u) return u;
    const n = buckets().acao.length;
    return "E-mails atualizados, " + A() + ". " + (n ? n + (n === 1 ? " pedindo ação." : " pedindo ação.") : "Nenhum pedindo ação.");
  },
  async newsRefresh() {
    showTab("news", true); await loadNews(true); renderNews();
    if (NW.state === "offline") return "A antena está desligada, " + A() + ".";
    const total = Object.values(NW.data || {}).reduce((s, v) => s + v.length, 0);
    return "Radar atualizado: " + total + " manchetes em " + getTopics().length + " assuntos.";
  }
};
function matchLocal(text) {
  const n = " " + norm(text) + " ";
  if (P2.digest.voice && / bom dia /.test(n)) return { k: "digest" };
  if (/ atualiz\w* (os |meus )?e ?mails? /.test(n)) return { k: "emailsRefresh" };
  if (/ atualiz\w* (as )?noticias /.test(n)) return { k: "newsRefresh" };
  if (/ proxim[oa] (compromisso|reuniao|evento|agenda)/.test(n)) return { k: "next" };
  if (/ (agenda da semana|minha semana|compromissos da semana|semana na agenda) /.test(n)) return { k: "week" };
  if (/ (minha agenda|o que (eu )?tenho (pra |para )?hoje|agenda de hoje|agenda hoje|compromissos de hoje|meus compromissos) /.test(n)) return { k: "today" };
  if (/ (e ?mails? importantes?|e ?mail importante) /.test(n)) return { k: "important" };
  if (/ (meus e ?mails|minha caixa de entrada|ler (os |meus )?e ?mails|como estao (os |meus )?e ?mails) /.test(n)) return { k: "emails" };
  const m = n.match(/ noticias (de|sobre|do|da|dos|das) (.+?) $/);
  if (m) return { k: "newsTopic", arg: m[2].trim() };
  if (/ noticias /.test(n) && n.trim().split(" ").length <= 5) return { k: "news" };
  return null;
}

/* ───────── ENVELOPE 1: roteador central de comandos ───────── */
const _handleCommandParte1 = handleCommand;
handleCommand = async function (text) {
  text = (text || "").trim();
  if (!text || busy) return;
  const r = matchLocal(text);
  if (!r) return _handleCommandParte1(text);                     // não é comando local → fluxo da Parte 1
  clearAwake(); hideNotice();
  logUser(text);
  if (r.k === "digest") return runDigest("voz");
  busy = true; stopRec(); setState("thinking");
  let reply;
  try { reply = await LOCAL[r.k](r.arg); }
  catch (e) { console.warn(e); reply = A() + ", tive um problema pra buscar isso agora."; }
  if (!economy && getKey() && !/Refresh$/.test(r.k)) {            // economia OFF: a IA reescreve com mais naturalidade
    try { const ai = stripSave(await callClaude(buildSystem(), "Dados reais obtidos agora pelo sistema:\n" + reply + "\n\nPedido do usuário: " + text + "\nResponda de forma natural e falada, em 2 a 4 frases.", 350)); if (ai) reply = ai; }
    catch (e) { /* mantém a resposta local */ }
  }
  busy = false;
  speak(tidy(reply));
};

/* ───────── ENVELOPE 2: system prompt (Second Brain preservado + contexto compacto) ───────── */
const _buildSystemParte1 = buildSystem;
buildSystem = function () {
  const lines = [
    "MÓDULOS NOVOS: você agora tem Central de Agenda (Google Agenda), Central de E-mails com triagem AÇÃO/INFO/RUÍDO (somente leitura), Radar de Notícias e Morning Digest. " +
    "Comandos de voz: \"minha agenda\", \"o que eu tenho hoje\", \"próximo compromisso\", \"agenda da semana\", \"meus e-mails\", \"tem e-mail importante?\", \"notícias\", \"notícias de {assunto}\", \"bom dia\" (digest), \"atualizar e-mails\" e \"atualizar notícias\". " +
    "Se o usuário perguntar o que você sabe fazer, cite isso de forma falada e breve, junto com o Second Brain. Fuso horário: " + P2.timezone + "."
  ];
  if (AG.state === "ok") {
    const fmt = d => { const l = eventsOn(d); return l.length ? l.slice(0, 12).map(e => (e.allDay ? "dia todo" : hhmm(e.start)) + " " + e.title).join(" · ") : "livre"; };
    const t = new Date();
    lines.push("Agenda de hoje: " + fmt(t));
    lines.push("Agenda de amanhã: " + fmt(addDays(t, 1)));
  } else lines.push("Agenda: " + (AG.state === "nocfg" ? "ainda não conectada (o link iCal é colado no ⚙)" : "indisponível agora"));
  if (EM.state === "ok") {
    const a = buckets().acao;
    lines.push("E-mails pedindo ação: " + a.length + (a.length ? " (" + a.slice(0, 3).map(m => senderName(m) + ": " + tri(m).resumo).join("; ") + ")" : ""));
  }
  return _buildSystemParte1() + "\n\n" + lines.join("\n");
};

/* ═══════════════ INICIALIZAÇÃO ═══════════════ */
renderAntPill(); checkAntenna();
renderDigest();
let started = false;
$("activateBtn").addEventListener("click", () => {
  if (started) return;
  started = true;
  showTab("tarefas");
  loadEmails(false);
  setInterval(() => loadAgenda(true), P2.agendaRefreshMin * 60000);
  setInterval(() => loadEmails(true), P2.emailRefreshMin * 60000);
  setInterval(checkAntenna, 30000);
  setInterval(() => { if (activeTab === "agenda" && AG.state === "ok") renderAgenda(true); }, 30000);   // contador regressivo
  if (P2.digest.auto && lsGet("jarvis_last_digest") !== todayStr()) {
    const wait = setInterval(() => {                                // espera a saudação terminar
      if (!busy && curState !== "speaking") { clearInterval(wait); setTimeout(() => { if (!busy) runDigest("auto"); }, 700); }
    }, 400);
  }
});

// exposto só para depuração no console
window.JarvisP2 = { getWeather, showTab, P2, AG, EM, NW, DG, parseICS, expandEvents, rruleStarts, matchLocal, runDigest, loadAgenda, loadEmails, loadNews };
})();
