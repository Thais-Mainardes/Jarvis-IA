/*
 * Jarvis · Esfera
 * Esfera de partículas em canvas que reage ao estado do assistente (parado, ouvindo, pensando, falando).
 */
"use strict";

/* ═══════════════ ESFERA DE PARTÍCULAS (canvas) ═══════════════ */
(function sphere() {
  const wrap = $("orb");
  const cv = document.createElement("canvas");
  wrap.appendChild(cv);
  const ctx = cv.getContext("2d");
  let W = 1, H = 1, dpr = 1;
  const resize = () => {
    const r = wrap.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + "px"; cv.style.height = H + "px";
  };
  if (window.ResizeObserver) new ResizeObserver(resize).observe(wrap); else window.addEventListener("resize", resize);
  resize();

  const N = 2600, P = new Float32Array(N * 4), GA = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {                                     // esfera de Fibonacci + núcleo disperso
    const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = GA * i;
    const sh = Math.random() < 0.78 ? 1 : 0.3 + Math.random() * 0.65;
    P[i * 4] = Math.cos(th) * r * sh; P[i * 4 + 1] = y * sh; P[i * 4 + 2] = Math.sin(th) * r * sh; P[i * 4 + 3] = Math.random();
  }
  const TARGET = { idle: 0.12, listening: 0.6, thinking: 0.85, speaking: 0.7 };
  const mix = (a, b, t) => Math.round(a + (b - a) * t);
  let rot = 0, energy = 0.12, tint = 0, last = performance.now();

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = now / 1000, st = curState || "idle";
    energy += ((TARGET[st] != null ? TARGET[st] : 0.12) - energy) * Math.min(1, dt * 2.5);
    tint += ((st === "idle" ? 0 : 1) - tint) * Math.min(1, dt * 2);
    rot += dt * (st === "thinking" ? 0.9 : st === "speaking" ? 0.32 : st === "listening" ? 0.2 : 0.1);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.37;
    const pulse = st === "thinking" ? Math.sin(t * 8) * 0.022 : st === "speaking" ? (Math.sin(t * 6.3) * 0.6 + Math.sin(t * 9.7) * 0.4) * 0.014 : Math.sin(t * 1.4) * 0.006;
    const Rp = R * (1 + pulse);
    const acc = "rgba(" + mix(255, 168, tint) + "," + mix(255, 85, tint) + "," + mix(255, 247, tint) + ",";

    // anéis externos e marcações do HUD
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,.09)"; ctx.beginPath(); ctx.arc(cx, cy, R * 1.24, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.045)"; ctx.beginPath(); ctx.arc(cx, cy, R * 1.37, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.3)";
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + t * 0.02, r1 = R * 1.205, r2 = R * (i % 4 === 0 ? 1.27 : 1.235);
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); ctx.stroke();
    }
    ctx.strokeStyle = acc + ".4)"; ctx.lineWidth = 1.5;
    const a0 = -t * 0.15;
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.31, a0, a0 + 0.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.31, a0 + Math.PI, a0 + Math.PI + 0.5); ctx.stroke();

    // corpo escuro da esfera
    const g = ctx.createRadialGradient(cx, cy - R * 0.2, R * 0.1, cx, cy, Rp * 1.02);
    g.addColorStop(0, "rgba(34,34,34,.5)"); g.addColorStop(0.85, "rgba(8,8,8,.92)"); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, Rp * 1.01, 0, Math.PI * 2); ctx.fill();

    // partículas (2 passadas: brancas e roxas)
    const cr = Math.cos(rot), sr = Math.sin(rot), ct = Math.cos(0.38), stl = Math.sin(0.38), share = tint * 0.33;
    for (let pass = 0; pass < 2; pass++) {
      ctx.fillStyle = pass === 0 ? "#ffffff" : "#c084fc";
      for (let i = 0; i < N; i++) {
        const s = P[i * 4 + 3];
        if ((s < share) !== (pass === 1)) continue;
        const x0 = P[i * 4], y0 = P[i * 4 + 1], z0 = P[i * 4 + 2];
        const x = x0 * cr - z0 * sr, z = x0 * sr + z0 * cr;
        const y = y0 * ct - z * stl, z2 = y0 * stl + z * ct;
        const wob = 1 + energy * 0.045 * Math.sin(t * 3.2 + s * 40);
        const depth = (z2 + 1) * 0.5, sz = 0.5 + depth * 1.5;
        ctx.globalAlpha = 0.07 + depth * depth * 0.85;
        ctx.fillRect(cx + x * Rp * wob - sz / 2, cy + y * Rp * wob - sz / 2, sz, sz);
      }
    }
    ctx.globalAlpha = 1;

    // borda ondulada luminosa
    const amp = 0.006 + energy * 0.03;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      for (let j = 0; j <= 220; j++) {
        const a = (j / 220) * Math.PI * 2;
        const nz = Math.sin(a * 6 + t * 1.1 + k * 1.7) * 0.5 + Math.sin(a * 11 - t * 1.9 + k) * 0.3 + Math.sin(a * 19 + t * 2.7 + k * 2.3) * 0.2;
        const r = Rp * (1.005 + k * 0.006 + amp * nz);
        const X = cx + Math.cos(a) * r, Y = cy + Math.sin(a) * r;
        if (j) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
      }
      if (k === 0) { ctx.shadowBlur = 18; ctx.shadowColor = tint > 0.05 ? "rgba(168,85,247," + (0.9 * tint).toFixed(2) + ")" : "rgba(255,255,255,.6)"; }
      ctx.strokeStyle = k === 1 && tint > 0.05 ? "rgba(192,132,252," + (0.3 + 0.5 * tint).toFixed(2) + ")" : "rgba(255,255,255," + (k === 0 ? 0.85 : 0.26) + ")";
      ctx.lineWidth = k === 0 ? 1.6 : 1;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
