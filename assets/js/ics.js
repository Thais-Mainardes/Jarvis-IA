/*
 * Jarvis · Parser ICS
 * Funções puras (sem DOM) para ler agendas iCalendar (RFC 5545) e expandir eventos numa janela de tempo.
 * Suporta: line unfolding, TZID / UTC / dia inteiro, DURATION, EXDATE, RECURRENCE-ID, STATUS:CANCELLED
 * e RRULE com FREQ=DAILY/WEEKLY/MONTHLY/YEARLY (INTERVAL, COUNT, UNTIL, BYDAY, BYMONTHDAY).
 * Testes: tests/js/ics.test.html
 */
"use strict";

const JarvisICS = (() => {
const DAY = 86400000;
const sod = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

const _tzFmt = {};
function tzOffset(ts, tz) {
  const f = _tzFmt[tz] || (_tzFmt[tz] = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }));
  const p = {}; f.formatToParts(new Date(ts)).forEach(x => p[x.type] = x.value);
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - ts;
}
function zonedToDate(y, mo, d, h, mi, s, tz) {
  tz = String(tz).replace(/^"|"$/g, "").replace(/^.*?([A-Za-z]+\/[A-Za-z_+\-]+(?:\/[A-Za-z_+\-]+)?)$/, "$1");
  const guess = Date.UTC(y, mo, d, h, mi, s);
  try {
    const off = tzOffset(guess, tz);
    let t = guess - off;
    const off2 = tzOffset(t, tz);
    if (off2 !== off) t = guess - off2;
    return new Date(t);
  } catch (e) { return new Date(y, mo, d, h, mi, s); }   // TZID desconhecido → horário local
}
function parseICSDate(v, params) {
  const m = String(v || "").trim().match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const y = +m[1], mo = +m[2] - 1, d = +m[3];
  if (!m[4] || (params && params.VALUE === "DATE")) return { date: new Date(y, mo, d), allDay: true };
  const h = +m[4], mi = +m[5], s = +(m[6] || 0);
  if (m[7]) return { date: new Date(Date.UTC(y, mo, d, h, mi, s)), allDay: false };
  if (params && params.TZID) return { date: zonedToDate(y, mo, d, h, mi, s, params.TZID), allDay: false };
  return { date: new Date(y, mo, d, h, mi, s), allDay: false };
}
function parseDuration(v) {
  const m = String(v || "").match(/^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return null;
  const ms = ((+m[2] || 0) * 7 * DAY) + ((+m[3] || 0) * DAY) + ((+m[4] || 0) * 3600000) + ((+m[5] || 0) * 60000) + ((+m[6] || 0) * 1000);
  return m[1] === "-" ? -ms : ms;
}
const icsText = s => String(s || "").replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();
function parseICS(text) {
  const lines = String(text).replace(/\r\n?/g, "\n").split("\n");
  const un = [];                                                    // line unfolding
  for (const l of lines) {
    if ((l.startsWith(" ") || l.startsWith("\t")) && un.length) un[un.length - 1] += l.slice(1);
    else un.push(l);
  }
  const events = [];
  let cur = null, sub = 0;
  for (const line of un) {
    const U = line.toUpperCase();
    if (U === "BEGIN:VEVENT") { cur = { exdates: [] }; sub = 0; continue; }
    if (U === "END:VEVENT") { if (cur) events.push(cur); cur = null; continue; }
    if (!cur) continue;
    if (U.startsWith("BEGIN:")) { sub++; continue; }                 // VALARM etc.
    if (U.startsWith("END:")) { sub = Math.max(0, sub - 1); continue; }
    if (sub) continue;
    let q = false, idx = -1;
    for (let i = 0; i < line.length; i++) { const c = line[i]; if (c === '"') q = !q; else if (c === ":" && !q) { idx = i; break; } }
    if (idx < 0) continue;
    const head = line.slice(0, idx), value = line.slice(idx + 1);
    const parts = head.split(";"), name = parts[0].toUpperCase(), params = {};
    parts.slice(1).forEach(x => { const j = x.indexOf("="); if (j > 0) params[x.slice(0, j).toUpperCase()] = x.slice(j + 1).replace(/^"|"$/g, ""); });
    switch (name) {
      case "SUMMARY": cur.summary = icsText(value); break;
      case "LOCATION": cur.location = icsText(value); break;
      case "UID": cur.uid = value.trim(); break;
      case "STATUS": cur.status = value.trim().toUpperCase(); break;
      case "DTSTART": cur.start = parseICSDate(value, params); break;
      case "DTEND": cur.end = parseICSDate(value, params); break;
      case "DURATION": cur.duration = parseDuration(value); break;
      case "RRULE": cur.rrule = {}; value.split(";").forEach(kv => { const [k, v] = kv.split("="); if (k) cur.rrule[k.toUpperCase()] = v || ""; }); break;
      case "EXDATE": value.split(",").forEach(v => { const d = parseICSDate(v, params); if (d) cur.exdates.push(+d.date); }); break;
      case "RECURRENCE-ID": cur.recurrenceId = parseICSDate(value, params); break;
    }
  }
  return events;
}
function rruleStarts(s, r, from, to) {
  const freq = (r.FREQ || "").toUpperCase();
  const iv = Math.max(1, parseInt(r.INTERVAL || "1", 10) || 1);
  const count = r.COUNT ? parseInt(r.COUNT, 10) : Infinity;
  const up = r.UNTIL ? parseICSDate(r.UNTIL, {}) : null;
  const until = up ? (up.allDay ? new Date(+up.date + DAY - 1) : up.date) : null;
  const H = s.getHours(), M = s.getMinutes(), S = s.getSeconds();
  const DAYS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
  const byday = (r.BYDAY || "").split(",").filter(Boolean).map(x => {
    const m = x.trim().toUpperCase().match(/^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/);
    return m ? { n: m[1] ? parseInt(m[1], 10) : 0, wd: DAYS[m[2]] } : null;
  }).filter(Boolean);
  const bymd = (r.BYMONTHDAY || "").split(",").filter(Boolean).map(Number).filter(x => x);
  const mk = (y, mo, d) => new Date(y, mo, d, H, M, S);
  const out = []; let n = 0, guard = 0;
  const emit = dt => {                                              // false = parar
    if (dt < s) return true;
    if (until && dt > until) return false;
    if (n >= count) return false;
    n++;
    if (dt >= from && dt < to) out.push(dt);
    return dt < to;
  };
  if (freq === "DAILY") {
    for (let k = 0; guard++ < 40000; k += iv) {
      const dt = mk(s.getFullYear(), s.getMonth(), s.getDate() + k);
      if (byday.length && !byday.some(b => b.wd === dt.getDay())) { if (dt >= to) break; continue; }
      if (!emit(dt)) break;
    }
  } else if (freq === "WEEKLY") {
    const days = (byday.length ? [...new Set(byday.map(b => b.wd))] : [s.getDay()]).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    const wk0 = new Date(s.getFullYear(), s.getMonth(), s.getDate() - ((s.getDay() + 6) % 7));
    outer: for (let w = 0; guard++ < 8000; w += iv) {
      for (const wd of days) {
        const dt = mk(wk0.getFullYear(), wk0.getMonth(), wk0.getDate() + w * 7 + ((wd + 6) % 7));
        if (!emit(dt)) break outer;
      }
    }
  } else if (freq === "MONTHLY") {
    for (let k = 0; guard++ < 3000; k += iv) {
      const first = new Date(s.getFullYear(), s.getMonth() + k, 1);
      const Y = first.getFullYear(), MO = first.getMonth(), dim = new Date(Y, MO + 1, 0).getDate();
      let ds = [];
      if (byday.length) {
        byday.forEach(b => {
          const all = [];
          for (let d = 1; d <= dim; d++) if (new Date(Y, MO, d).getDay() === b.wd) all.push(d);
          if (b.n > 0) { if (all[b.n - 1]) ds.push(all[b.n - 1]); }
          else if (b.n < 0) { const v = all[all.length + b.n]; if (v) ds.push(v); }
          else ds.push(...all);
        });
      } else if (bymd.length) bymd.forEach(d => { const v = d > 0 ? d : dim + d + 1; if (v >= 1 && v <= dim) ds.push(v); });
      else if (s.getDate() <= dim) ds.push(s.getDate());
      ds = [...new Set(ds)].sort((a, b) => a - b);
      let stop = false;
      for (const d of ds) if (!emit(mk(Y, MO, d))) { stop = true; break; }
      if (stop || first >= to) break;
    }
  } else if (freq === "YEARLY") {
    for (let k = 0; guard++ < 600; k += iv) {
      const dt = mk(s.getFullYear() + k, s.getMonth(), s.getDate());
      if (dt.getMonth() !== s.getMonth()) continue;                  // 29/02 em ano não bissexto
      if (!emit(dt)) break;
    }
  } else return [s];                                                // regra exótica → só a 1ª ocorrência
  return out;
}
function expandEvents(raw, ws, we) {
  const overrides = {};
  raw.forEach(e => { if (e.recurrenceId && e.uid) (overrides[e.uid] = overrides[e.uid] || new Set()).add(+e.recurrenceId.date); });
  const out = [];
  for (const e of raw) {
    if (!e.start || e.status === "CANCELLED") continue;
    try {
      const allDay = e.start.allDay;
      let dur = e.end ? (e.end.date - e.start.date) : (e.duration != null ? e.duration : (allDay ? DAY : 0));
      if (dur < 0) dur = 0;
      const skip = new Set(e.exdates);
      if (!e.recurrenceId && e.uid && overrides[e.uid]) overrides[e.uid].forEach(t => skip.add(t));
      const starts = (e.rrule && !e.recurrenceId) ? rruleStarts(e.start.date, e.rrule, new Date(+ws - Math.max(dur, 0)), we) : [e.start.date];
      for (const st of starts) {
        if (skip.has(+st)) continue;
        const en = new Date(+st + dur);
        if (!(st < we && (en > ws || +st >= +ws))) continue;
        const base = { title: e.summary || "(sem título)", location: e.location || "", allDay };
        if (allDay && dur > DAY) {                                   // evento de vários dias → um por dia
          for (let t = sod(st); t < en && t < we; t = addDays(t, 1)) if (t >= ws) out.push(Object.assign({}, base, { start: t, end: addDays(t, 1) }));
        } else out.push(Object.assign({}, base, { start: st, end: en }));
      }
    } catch (err) { /* evento malformado: ignora sem derrubar o resto */ }
  }
  return out;
}

return { parseICS, expandEvents, rruleStarts, parseICSDate, parseDuration, zonedToDate };
})();
if (typeof module !== "undefined") module.exports = JarvisICS;
