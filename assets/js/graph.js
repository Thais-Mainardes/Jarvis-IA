/*
 * Jarvis · Second Brain
 * Grafo neural animado em SVG e editor de notas.
 */
"use strict";

/* ═══════════════ SECOND BRAIN — GRAFO ═══════════════ */
let GEO = [], PULSES = [];
function buildEdges(){
  const ids = new Set(NOTES.map(n => n.id)), seen = new Set(), out = [];
  const add = (a, b) => {
    if (a === b || !ids.has(a) || !ids.has(b)) return;
    const k = a < b ? a + "|" + b : b + "|" + a;
    if (seen.has(k)) return; seen.add(k); out.push([a, b]);
  };
  REL.forEach(([a, b]) => add(a, b));
  for (let i = 0; i < NOTES.length; i++)
    for (let j = i + 1; j < NOTES.length; j++)
      if (NOTES[i].area === NOTES[j].area) add(NOTES[i].id, NOTES[j].id);
  // notas isoladas se ligam ao hub de metas (ou à nota mais conectada)
  const deg = {}; out.forEach(([a, b]) => { deg[a] = (deg[a] || 0) + 1; deg[b] = (deg[b] || 0) + 1; });
  const hub = NOTES.filter(n => n.area === "metas").sort((a, b) => (deg[b.id] || 0) - (deg[a.id] || 0))[0]
           || NOTES.slice().sort((a, b) => (deg[b.id] || 0) - (deg[a.id] || 0))[0];
  NOTES.forEach(n => { if (!deg[n.id] && hub && hub.id !== n.id) add(n.id, hub.id); });
  return out;
}

function renderGraph(){
  const cx = 500, cy = 262, rx = 400, ry = 188;
  const edges = buildEdges();
  const deg = {}; NOTES.forEach(n => deg[n.id] = 0);
  edges.forEach(([a, b]) => { deg[a]++; deg[b]++; });
  const nodes = NOTES.slice().sort((a, b) => AREA_KEYS.indexOf(a.area) - AREA_KEYS.indexOf(b.area));
  const N = nodes.length, pos = {};
  nodes.forEach((n, i) => {
    const ang = -Math.PI / 2 + (i / Math.max(N, 1)) * Math.PI * 2;
    pos[n.id] = { x: cx + rx * Math.cos(ang), y: cy + ry * Math.sin(ang), r: Math.min(24, 9 + deg[n.id] * 1.6) };
  });

  let s = '<defs>' +
    '<radialGradient id="coreGrad" cx="50%" cy="42%" r="60%"><stop offset="0%" stop-color="#ffffff"/><stop offset="22%" stop-color="#e9d5ff"/><stop offset="58%" stop-color="#a855f7"/><stop offset="100%" stop-color="#4c1d95"/></radialGradient>' +
    '<linearGradient id="edgeGrad" gradientUnits="userSpaceOnUse" x1="100" y1="0" x2="900" y2="0"><stop offset="0%" stop-color="#a855f7"/><stop offset="50%" stop-color="#8b7cff"/><stop offset="100%" stop-color="#2dd4ff"/></linearGradient>' +
    '<filter id="glow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="9" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
    '<filter id="nglow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
    '<filter id="pglow" x="-300%" y="-300%" width="700%" height="700%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
    '</defs>';

  // raios núcleo → nó
  nodes.forEach((n, i) => {
    const p = pos[n.id], c = (AREA[n.area] || AREA.meta).color;
    s += '<line class="ray" x1="' + cx + '" y1="' + cy + '" x2="' + f1(p.x) + '" y2="' + f1(p.y) + '" stroke="' + c + '" style="animation-delay:-' + (i * 0.8 % 10).toFixed(2) + 's"/>';
  });

  // arestas (Bézier quadrática com controle puxado 35% ao centro)
  GEO = [];
  edges.forEach(([a, b], i) => {
    const A = pos[a], B = pos[b];
    const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
    const C = { x: mx + (cx - mx) * 0.35, y: my + (cy - my) * 0.35 };
    GEO.push({ A, B, C });
    s += '<path class="edge" d="M' + f1(A.x) + ' ' + f1(A.y) + ' Q' + f1(C.x) + ' ' + f1(C.y) + ' ' + f1(B.x) + ' ' + f1(B.y) + '" style="animation-delay:-' + (i * 0.55 % 6).toFixed(2) + 's"/>';
  });

  // núcleo
  s += '<g class="core-g">' +
    '<circle class="core-halo" cx="' + cx + '" cy="' + cy + '" r="60" fill="none" stroke="#a855f7" stroke-width="1.5"/>' +
    '<circle cx="' + cx + '" cy="' + cy + '" r="72" fill="none" stroke="#8b7cff" stroke-opacity=".25" stroke-dasharray="3 7"/>' +
    '<circle class="core-pulse" cx="' + cx + '" cy="' + cy + '" r="44" fill="url(#coreGrad)" filter="url(#glow)"/>' +
    '<text x="' + cx + '" y="' + (cy + 2) + '" font-size="40" text-anchor="middle" dominant-baseline="central">🧠</text>' +
    '</g>';

  // pulsos de sinapse
  s += '<g class="pulses">';
  for (let i = 0; i < 12; i++) s += '<circle class="pulse" r="2.8" cx="-50" cy="-50" fill="#ffffff" filter="url(#pglow)" opacity="0"/>';
  s += '</g>';

  // nós
  nodes.forEach((n, i) => {
    const p = pos[n.id], c = (AREA[n.area] || AREA.meta).color;
    s += '<g class="node" data-id="' + esc(n.id) + '" transform="translate(' + f1(p.x) + ' ' + f1(p.y) + ')">' +
      '<title>' + esc(n.title) + ' — ' + esc((AREA[n.area] || AREA.meta).label) + '</title>' +
      '<circle r="' + (p.r + 14) + '" fill="transparent"/>' +
      '<circle class="nring" r="' + (p.r + 6) + '" stroke="' + c + '" style="animation-delay:-' + (i * 0.37).toFixed(2) + 's"/>' +
      '<circle class="ndot" r="' + p.r + '" fill="' + c + '" filter="url(#nglow)"/>' +
      '<circle r="' + f1(p.r * 0.36) + '" fill="#ffffff" fill-opacity=".55" pointer-events="none"/>' +
      '<text y="' + f1(p.r + 19) + '">' + esc(n.title) + '</text>' +
      '</g>';
  });

  // CRÍTICO: injeta a string do <svg> inteiro no innerHTML de uma DIV contêiner (namespace SVG correto em Safari/webviews)
  $("graph").innerHTML = '<svg viewBox="0 0 1000 540" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Grafo do Second Brain">' + s + '</svg>';

  PULSES = Array.from($("graph").querySelectorAll(".pulse")).map(el => Object.assign({ el }, newRun(true)));
}

function newRun(initial){
  return {
    g: Math.floor(Math.random() * Math.max(GEO.length, 1)),
    t: initial ? -Math.random() * 1.2 : -Math.random() * 0.4,
    sp: 0.28 + Math.random() * 0.42,
    rev: Math.random() < 0.5
  };
}

let lastT = 0;
function animate(ts){
  const dt = lastT ? Math.min((ts - lastT) / 1000, 0.05) : 0;
  lastT = ts;
  if (GEO.length) {
    for (const p of PULSES) {
      p.t += p.sp * dt;
      if (p.t >= 1) { Object.assign(p, newRun(false)); }
      if (p.t < 0) { p.el.setAttribute("opacity", "0"); continue; }
      const geo = GEO[p.g] || GEO[0];
      const A = p.rev ? geo.B : geo.A, B = p.rev ? geo.A : geo.B, C = geo.C, t = p.t, u = 1 - t;
      const x = u * u * A.x + 2 * u * t * C.x + t * t * B.x;
      const y = u * u * A.y + 2 * u * t * C.y + t * t * B.y;
      p.el.setAttribute("cx", x.toFixed(1));
      p.el.setAttribute("cy", y.toFixed(1));
      p.el.setAttribute("opacity", Math.sin(Math.PI * t).toFixed(2));
    }
  }
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

function renderLegend(){
  const present = AREA_KEYS.filter(k => NOTES.some(n => n.area === k));
  $("legendAreas").innerHTML = present.map(k => '<span class="lg"><i style="background:' + AREA[k].color + ';box-shadow:0 0 8px ' + AREA[k].color + '"></i>' + esc(AREA[k].label) + '</span>').join("");
  $("counter").textContent = NOTES.length + (NOTES.length === 1 ? " nota" : " notas") + " · " + present.length + (present.length === 1 ? " área" : " áreas");
}
function renderAll(){ renderGraph(); renderLegend(); }

function flashNode(id){
  const g = $("graph").querySelector('.node[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
  if (!g) return;
  g.classList.remove("flash"); void g.getBoundingClientRect(); g.classList.add("flash");
  setTimeout(() => g.classList.remove("flash"), 3600);
}

/* ═══════════════ EDITOR DE NOTAS ═══════════════ */
let editingId = null;
$("edArea").innerHTML = AREA_KEYS.map(k => '<option value="' + k + '">' + esc(AREA[k].label) + '</option>').join("");
function openEditor(id){
  editingId = id || null;
  const n = id ? NOTES.find(x => x.id === id) : null;
  $("edTitle").textContent = n ? "EDITAR NOTA" : "NOVA NOTA";
  $("edName").value = n ? n.title : "";
  $("edArea").value = n ? n.area : "projetos";
  $("edBody").value = n ? n.body : "";
  $("edDelete").style.visibility = n ? "visible" : "hidden";
  $("modal").classList.add("open"); $("modal").setAttribute("aria-hidden", "false");
  setTimeout(() => $("edName").focus(), 30);
}
function closeEditor(){ $("modal").classList.remove("open"); $("modal").setAttribute("aria-hidden", "true"); editingId = null; }
$("edCancel").onclick = closeEditor;
$("modal").addEventListener("click", e => { if (e.target === $("modal")) closeEditor(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && $("modal").classList.contains("open")) closeEditor(); });
$("edSave").onclick = () => {
  const title = $("edName").value.trim(), area = $("edArea").value, body = $("edBody").value.trim();
  if (!title) { $("edName").focus(); return; }
  let id = editingId;
  if (id) { const n = NOTES.find(x => x.id === id); if (n) { n.title = title; n.area = area; n.body = body; } }
  else { id = "n" + Date.now().toString(36); NOTES.push({ id, area, title, body }); }
  saveNotes(); closeEditor(); renderAll(); flashNode(id);
};
$("edDelete").onclick = () => {
  const n = NOTES.find(x => x.id === editingId);
  if (!n || !confirm('Excluir a nota "' + n.title + '"?')) return;
  NOTES = NOTES.filter(x => x.id !== editingId);
  saveNotes(); closeEditor(); renderAll();
};
$("graph").addEventListener("click", e => {
  const g = e.target.closest && e.target.closest(".node");
  if (g) openEditor(g.getAttribute("data-id"));
});
$("addNote").onclick = () => openEditor(null);
$("reloadGraph").onclick = () => { NOTES = loadNotes(); renderAll(); };
