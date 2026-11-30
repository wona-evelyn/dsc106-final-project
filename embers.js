// Rising heat embers behind the page. More of them in hotter chapters, none on the cool "today" screens.
// Reads the chapter's heat level from <body data-stage="...">, which story.js sets.
(() => {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = document.getElementById("embers");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  // how many embers each stage wants: opening, today, warming, hot, extreme, ending
  const TARGET = [55, 0, 10, 28, 70, 35];
  const COLORS = ["255, 170, 80", "255, 120, 50", "255, 200, 120"];
  let w = 0, h = 0, dpr = 1, last = 0;
  const embers = [];

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = innerWidth; h = innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawn(fromBottom = true) {
    return {
      x: Math.random() * w,
      y: fromBottom ? h + 10 : Math.random() * h,
      r: 1 + Math.random() * 2.4,
      vy: 0.35 + Math.random() * 0.9,      // rise speed
      sway: Math.random() * Math.PI * 2,   // side-to-side wobble
      life: 0,
      max: 0.55 + Math.random() * 0.4,     // fades out somewhere between 55% and 95% up the screen
      c: COLORS[Math.floor(Math.random() * COLORS.length)],
    };
  }

  function frame(t) {
    requestAnimationFrame(frame);
    if (document.hidden || t - last < 33) return;   // about 30 frames a second is plenty
    last = t;
    const stage = +document.body.dataset.stage || 0;
    const want = TARGET[stage] ?? 0;
    // add or retire embers slowly so changes between chapters feel gradual
    if (embers.length < want && Math.random() < 0.5) embers.push(spawn(true));
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = "lighter";
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i];
      e.y -= e.vy; e.sway += 0.03; e.x += Math.sin(e.sway) * 0.4;
      e.life = (h - e.y) / h;
      const fade = Math.max(0, 1 - e.life / e.max);
      if (fade <= 0 || e.y < -10) {
        if (embers.length > want) embers.splice(i, 1); else embers[i] = spawn(true);
        continue;
      }
      const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r * 4);
      g.addColorStop(0, `rgba(${e.c}, ${0.85 * fade})`);
      g.addColorStop(1, `rgba(${e.c}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  }

  resize();
  window.addEventListener("resize", resize);
  for (let i = 0; i < TARGET[0]; i++) embers.push(spawn(false));   // start the opening already glowing
  requestAnimationFrame(frame);
})();
