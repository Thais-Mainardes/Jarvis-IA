/*
 * Testes do parser ICS (assets/js/ics.js).
 * Os horários esperados assumem o fuso America/Sao_Paulo (UTC-3, sem horário de verão).
 * No CI, o navegador roda com TZ=America/Sao_Paulo.
 */
"use strict";
const { parseICS, expandEvents } = JarvisICS;
const cal = (...lines) => ["BEGIN:VCALENDAR", ...lines, "END:VCALENDAR"].join("\r\n");
const ev = (...lines) => ["BEGIN:VEVENT", ...lines, "END:VEVENT"];
const d = (y, m, day, h = 0, mi = 0) => new Date(y, m - 1, day, h, mi);
const fmt = x => x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0") + " " + String(x.getHours()).padStart(2, "0") + ":" + String(x.getMinutes()).padStart(2, "0");
const run = (ics, from, to) => expandEvents(parseICS(ics), from, to).sort((a, b) => a.start - b.start);
const starts = list => list.map(e => fmt(e.start));
// janela padrão: semana de 30/11/2026 (segunda) a 07/12/2026
const W0 = d(2026, 11, 30), W1 = d(2026, 12, 7);

test("fuso do ambiente é America/Sao_Paulo", () => {
  eq(new Date(Date.UTC(2026, 11, 1, 12)).getHours(), 9, "o teste precisa rodar em UTC-3");
});

test("line unfolding junta linhas continuadas", () => {
  const r = parseICS(cal(...ev("UID:1", "SUMMARY:Reunião de integ", " ração com o time", "DTSTART:20261201T120000Z")));
  eq(r[0].summary, "Reunião de integração com o time");
});

test("texto escapado (\\, \\; \\n)", () => {
  const r = parseICS(cal(...ev("UID:1", "SUMMARY:A\\, B\\; C", "LOCATION:Sala 1\\nPrédio 2", "DTSTART:20261201T120000Z")));
  eq(r[0].summary, "A, B; C");
  eq(r[0].location, "Sala 1 Prédio 2");
});

test("UTC (sufixo Z) convertido para o horário local", () => {
  eq(starts(run(cal(...ev("UID:1", "SUMMARY:x", "DTSTART:20261201T170000Z", "DTEND:20261201T180000Z")), W0, W1)), ["2026-12-01 14:00"]);
});

test("TZID America/Sao_Paulo mantém o horário", () => {
  eq(starts(run(cal(...ev("UID:1", "SUMMARY:x", "DTSTART;TZID=America/Sao_Paulo:20261201T093000")), W0, W1)), ["2026-12-01 09:30"]);
});

test("TZID America/New_York (UTC-5) vira 2 horas a mais", () => {
  eq(starts(run(cal(...ev("UID:1", "SUMMARY:x", "DTSTART;TZID=America/New_York:20261202T100000")), W0, W1)), ["2026-12-02 12:00"]);
});

test("TZID com aspas e prefixo de caminho", () => {
  eq(starts(run(cal(...ev("UID:1", "SUMMARY:x", 'DTSTART;TZID="/mozilla.org/20050126_1/America/Sao_Paulo":20261201T080000')), W0, W1)), ["2026-12-01 08:00"]);
});

test("TZID desconhecido cai no horário local sem quebrar", () => {
  eq(starts(run(cal(...ev("UID:1", "SUMMARY:x", "DTSTART;TZID=E. South America Standard Time:20261201T080000")), W0, W1)), ["2026-12-01 08:00"]);
});

test("dia inteiro (VALUE=DATE)", () => {
  const r = run(cal(...ev("UID:1", "SUMMARY:Feriado", "DTSTART;VALUE=DATE:20261203", "DTEND;VALUE=DATE:20261204")), W0, W1);
  eq(r.length, 1); ok(r[0].allDay, "deveria ser dia inteiro"); eq(fmt(r[0].start), "2026-12-03 00:00");
});

test("evento de vários dias vira um item por dia", () => {
  const r = run(cal(...ev("UID:1", "SUMMARY:Viagem", "DTSTART;VALUE=DATE:20261201", "DTEND;VALUE=DATE:20261204")), W0, W1);
  eq(starts(r), ["2026-12-01 00:00", "2026-12-02 00:00", "2026-12-03 00:00"]);
});

test("DURATION quando não há DTEND", () => {
  const r = run(cal(...ev("UID:1", "SUMMARY:x", "DTSTART;TZID=America/Sao_Paulo:20261201T100000", "DURATION:PT1H30M")), W0, W1);
  eq(fmt(r[0].end), "2026-12-01 11:30");
});

test("RRULE semanal com BYDAY=MO,WE,FR", () => {
  eq(starts(run(cal(...ev("UID:1", "SUMMARY:Daily", "DTSTART;TZID=America/Sao_Paulo:20260105T093000", "RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR")), W0, W1)),
    ["2026-11-30 09:30", "2026-12-02 09:30", "2026-12-04 09:30"]);
});

test("EXDATE remove uma ocorrência", () => {
  eq(starts(run(cal(...ev("UID:1", "SUMMARY:Daily", "DTSTART;TZID=America/Sao_Paulo:20260105T093000", "RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR", "EXDATE;TZID=America/Sao_Paulo:20261202T093000")), W0, W1)),
    ["2026-11-30 09:30", "2026-12-04 09:30"]);
});

test("RRULE diária com INTERVAL=2", () => {
  eq(starts(run(cal(...ev("UID:1", "SUMMARY:x", "DTSTART;TZID=America/Sao_Paulo:20261129T070000", "RRULE:FREQ=DAILY;INTERVAL=2")), W0, W1)),
    ["2026-12-01 07:00", "2026-12-03 07:00", "2026-12-05 07:00"]);
});

test("COUNT encerra a recorrência", () => {
  eq(run(cal(...ev("UID:1", "SUMMARY:x", "DTSTART;TZID=America/Sao_Paulo:20250901T190000", "RRULE:FREQ=DAILY;COUNT=2")), W0, W1).length, 0);
  eq(starts(run(cal(...ev("UID:1", "SUMMARY:x", "DTSTART;TZID=America/Sao_Paulo:20261130T190000", "RRULE:FREQ=DAILY;COUNT=3")), W0, W1)),
    ["2026-11-30 19:00", "2026-12-01 19:00", "2026-12-02 19:00"]);
});

test("UNTIL encerra a recorrência", () => {
  eq(starts(run(cal(...ev("UID:1", "SUMMARY:x", "DTSTART:20261130T120000Z", "RRULE:FREQ=DAILY;UNTIL=20261202T120000Z")), W0, W1)),
    ["2026-11-30 09:00", "2026-12-01 09:00", "2026-12-02 09:00"]);
});

test("mensal: 2ª terça-feira (BYDAY=2TU)", () => {
  eq(starts(run(cal(...ev("UID:1", "SUMMARY:x", "DTSTART;TZID=America/Sao_Paulo:20250101T080000", "RRULE:FREQ=MONTHLY;BYDAY=2TU")), d(2026, 12, 1), d(2027, 1, 1))),
    ["2026-12-08 08:00"]);
});

test("mensal: última sexta-feira (BYDAY=-1FR)", () => {
  eq(starts(run(cal(...ev("UID:1", "SUMMARY:x", "DTSTART;TZID=America/Sao_Paulo:20250101T180000", "RRULE:FREQ=MONTHLY;BYDAY=-1FR")), d(2026, 12, 1), d(2027, 1, 1))),
    ["2026-12-25 18:00"]);
});

test("mensal: BYMONTHDAY=-1 (último dia do mês)", () => {
  eq(starts(run(cal(...ev("UID:1", "SUMMARY:x", "DTSTART;VALUE=DATE:20260131", "RRULE:FREQ=MONTHLY;BYMONTHDAY=-1")), d(2027, 2, 1), d(2027, 3, 1))),
    ["2027-02-28 00:00"]);
});

test("anual em 29/02 só aparece em ano bissexto", () => {
  const ics = cal(...ev("UID:1", "SUMMARY:Aniversário", "DTSTART;VALUE=DATE:20240229", "RRULE:FREQ=YEARLY"));
  eq(run(ics, d(2027, 1, 1), d(2028, 1, 1)).length, 0);
  eq(starts(run(ics, d(2028, 1, 1), d(2029, 1, 1))), ["2028-02-29 00:00"]);
});

test("RECURRENCE-ID substitui a ocorrência original", () => {
  const ics = cal(
    ...ev("UID:abc", "SUMMARY:Daily", "DTSTART;TZID=America/Sao_Paulo:20260105T093000", "RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR"),
    ...ev("UID:abc", "SUMMARY:Daily (remarcada)", "RECURRENCE-ID;TZID=America/Sao_Paulo:20261202T093000", "DTSTART;TZID=America/Sao_Paulo:20261202T150000"));
  const r = run(ics, W0, W1);
  eq(r.map(e => fmt(e.start) + " " + e.title), ["2026-11-30 09:30 Daily", "2026-12-02 15:00 Daily (remarcada)", "2026-12-04 09:30 Daily"]);
});

test("STATUS:CANCELLED é ignorado", () => {
  eq(run(cal(...ev("UID:1", "SUMMARY:x", "STATUS:CANCELLED", "DTSTART:20261201T120000Z")), W0, W1).length, 0);
});

test("VALARM aninhado não sobrescreve o evento", () => {
  const r = parseICS(cal(...ev("UID:1", "SUMMARY:Evento", "DTSTART:20261201T120000Z", "BEGIN:VALARM", "SUMMARY:Lembrete", "TRIGGER:-PT10M", "END:VALARM")));
  eq(r[0].summary, "Evento");
});

test("evento malformado não derruba os outros", () => {
  const r = run(cal(...ev("UID:1", "SUMMARY:sem data"), ...ev("UID:2", "SUMMARY:ok", "DTSTART:20261201T120000Z")), W0, W1);
  eq(r.map(e => e.title), ["ok"]);
});

finish();
