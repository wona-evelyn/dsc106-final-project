// Born in 2026: all charts and interactions for the page.
// Data: data/extremes.json (daily extremes, MPI-ESM1-2-LR) and data/warming.json (Project 3, 2°C crossing years).
(() => {
  const STILL = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const MAYA = "#2b6cb0", ANA = "#c2410c", INK = "#1c1c1a", MUTED = "#5e5d59";
  const SCEN = ["ssp245", "ssp585"];
  const SCEN_NAME = { ssp245: "Lower emissions", ssp585: "High emissions" };
  const SCEN_CODE = { ssp245: "SSP2-4.5", ssp585: "SSP5-8.5" };
  const LAND_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-110m.json";
  const tip = document.getElementById("tooltip");
  const round = Math.round;
  const cToF = c => c * 9 / 5 + 32;
  const latName = v => `${Math.abs(v).toFixed(0)}°${v >= 0 ? "N" : "S"}`;
  const lonName = v => `${Math.abs(v).toFixed(0)}°${v >= 0 ? "E" : "W"}`;
  const nearest = (arr, v) => d3.leastIndex(arr, (a, b) => Math.abs(a - v) - Math.abs(b - v));

  function showTip(evt, html) {
    tip.innerHTML = html; tip.hidden = false;
    const flip = evt.clientX > window.innerWidth - 260;
    tip.style.left = `${evt.clientX + (flip ? -230 : 14)}px`;
    tip.style.top = `${evt.clientY + 14}px`;
  }
  const hideTip = () => { tip.hidden = true; };

  // Words for a share of the year, used in several places
  function shareWords(p, who = "the") {
    if (p >= 0.45) return `about half ${who} year`;
    if (p >= 0.3) return `about a third of ${who} year`;
    if (p >= 0.2) return `about a quarter of ${who} year`;
    return `${round(p * 100)}% of ${who} year`;
  }

  // One shared emissions setting. Every chart listens to it.
  const STATE = { scen: "ssp585" };
  const listeners = [];
  const onScen = fn => listeners.push(fn);
  function setScen(s) { STATE.scen = s; listeners.forEach(fn => fn()); }

  // ================================================================
  // 1. The drawn landscape behind the page
  // ================================================================
  const PALETTES = [
    // 0 opening: dark heat
    { skyL: "#1e0c08", skyR: "#1e0c08", sun: "#e8763f", glow: 0.9, hill: "#4a1a10", hill2: "#361109", sea: "#2a0d07", palm: "#1a0805", far: "#3d150c", near: "#2a0e08", river: "#1f0a06", shimmer: 6 },
    // 1 today: cool and calm
    { skyL: "#dbe8f3", skyR: "#e1ecdc", sun: "#f6d7a7", glow: 0, hill: "#9fb7c9", hill2: "#7f9db3", sea: "#6f97b8", palm: "#3c4f5e", far: "#7fa68a", near: "#4f7a5d", river: "#8fb0b8", shimmer: 0 },
    // 2 warming
    { skyL: "#f6e2c9", skyR: "#f3e3c6", sun: "#f2b07a", glow: 0.15, hill: "#c9a98c", hill2: "#b08d70", sea: "#8fa6b4", palm: "#5a4a3e", far: "#9aa47a", near: "#6f7d55", river: "#a7b3a8", shimmer: 2 },
    // 3 hot
    { skyL: "#f2c49c", skyR: "#efc297", sun: "#e8763f", glow: 0.35, hill: "#c98c62", hill2: "#ad6f4b", sea: "#8d8f95", palm: "#4e3326", far: "#a0864f", near: "#7a6236", river: "#a59a84", shimmer: 4 },
    // 4 extreme
    { skyL: "#e39a6c", skyR: "#df9468", sun: "#d9592f", glow: 0.6, hill: "#b0643f", hill2: "#8f4a2c", sea: "#7d6f6a", palm: "#3e2219", far: "#8a6a38", near: "#654a26", river: "#8d7c66", shimmer: 7 },
    // 5 ending: dark again
    { skyL: "#1c1210", skyR: "#1c1210", sun: "#b8452a", glow: 0.45, hill: "#2e1410", hill2: "#26100c", sea: "#200d0a", palm: "#160806", far: "#2a120e", near: "#220e0b", river: "#1c0b08", shimmer: 3 },
  ];
  let shimmerTarget = 0, shimmerNow = 0, currentStage = -1;

  function buildScene() {
    const W = 1440, H = 900, base = H;
    // simple repeatable random numbers so the forest looks the same every visit
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const f = (k, extra = "") => `class="t" style="fill:var(--${k})${extra}"`;
    let s = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="skyGrad" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0.38" class="t" style="stop-color:var(--skyL)"/><stop offset="0.62" class="t" style="stop-color:var(--skyR)"/>
        </linearGradient>
        <filter id="shimmer" x="0" y="-0.1" width="1" height="1.2">
          <feTurbulence id="shimmerNoise" type="fractalNoise" baseFrequency="0.006 0.035" numOctaves="2" seed="3"/>
          <feDisplacementMap id="shimmerMap" in="SourceGraphic" scale="0" xChannelSelector="R" yChannelSelector="G"/>
        </filter>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#skyGrad)"/>
      <g class="t" style="opacity:var(--glow)">
        <circle cx="720" cy="700" r="420" ${f("sun", ";opacity:.10")}/>
        <circle cx="720" cy="700" r="300" ${f("sun", ";opacity:.16")}/>
        <circle cx="720" cy="700" r="210" ${f("sun", ";opacity:.28")}/>
      </g>
      <circle cx="720" cy="700" r="120" ${f("sun")}/>
      <g filter="url(#shimmer)">`;
    // coast (Maya's side): two hill layers, the sea, palm trees
    const hills = (x0, w, h0, amp, a, b) => {
      const pts = [[x0, base - h0]];
      for (let i = 0; i <= w; i += 40) pts.push([x0 + i, base - h0 - amp * Math.sin(i / a) - amp * 0.5 * Math.sin(i / b)]);
      return `M${pts.map(p => p.map(v => v.toFixed(0)).join(",")).join(" L")} L${x0 + w},${base} L${x0},${base}Z`;
    };
    s += `<path d="${hills(0, 780, 150, 38, 150, 60)}" ${f("hill")}/>`;
    s += `<path d="${hills(0, 780, 92, 22, 95, 41)}" ${f("hill2")}/>`;
    s += `<rect x="0" y="${base - 40}" width="780" height="40" ${f("sea")}/>`;
    [[140, 190], [205, 150], [610, 215]].forEach(([cx, ph]) => {
      const top = base - ph;
      s += `<path d="M${cx},${base} Q${cx + 8},${base - ph / 2} ${cx + 3},${top}" class="t" style="stroke:var(--palm);fill:none" stroke-width="7"/>`;
      [-150, -112, -72, -34, 6].forEach(ang => {
        const a = ang * Math.PI / 180, ex = cx + 3 + 74 * Math.cos(a), ey = top + 34 + 37 * Math.sin(a) + 18;
        s += `<path d="M${cx + 3},${top} Q${(cx + 3 + ex) / 2},${top - 22} ${ex.toFixed(0)},${ey.toFixed(0)}" class="t" style="stroke:var(--palm);fill:none" stroke-width="6" stroke-linecap="round"/>`;
      });
    });
    // rainforest (Ana's side): two canopy layers and a river
    const canopy = (x0, w, y, rMin, rMax, step, key) => {
      let out = `<rect x="${x0}" y="${y}" width="${w}" height="${base - y}" ${f(key)}/>`;
      for (let x = x0 - 20; x < x0 + w + 20; x += step[0] + rnd() * step[1]) out += `<circle cx="${x.toFixed(0)}" cy="${y}" r="${(rMin + rnd() * (rMax - rMin)).toFixed(0)}" ${f(key)}/>`;
      return out;
    };
    s += canopy(700, 740, base - 140, 40, 72, [48, 34], "far");
    s += canopy(700, 740, base - 76, 30, 52, [36, 28], "near");
    s += `<path d="M700,${base - 18} Q920,${base - 40} 1100,${base - 22} T1440,${base - 26} L1440,${base} L700,${base}Z" ${f("river")}/>`;
    s += `</g></svg>`;
    document.getElementById("scene").innerHTML = s;
  }

  function setStage(n) {
    if (n === currentStage || n == null || isNaN(n)) return;
    currentStage = n;
    const p = PALETTES[n], el = document.getElementById("scene");
    Object.entries(p).forEach(([k, v]) => { if (k !== "shimmer") el.style.setProperty(`--${k}`, v); });
    shimmerTarget = STILL ? 0 : p.shimmer;
    document.body.dataset.stage = n;
  }

  // Heat shimmer: wavy distortion over the landscape that gets stronger in hotter chapters
  function runShimmer() {
    if (STILL) return;
    const noise = document.getElementById("shimmerNoise"), map = document.getElementById("shimmerMap");
    let last = 0;
    const frame = t => {
      requestAnimationFrame(frame);
      if (document.hidden || t - last < 50) return;
      last = t;
      shimmerNow += (shimmerTarget - shimmerNow) * 0.06;
      if (shimmerNow < 0.05 && shimmerTarget === 0) { map.setAttribute("scale", 0); return; }
      noise.setAttribute("baseFrequency", `0.006 ${(0.035 + 0.006 * Math.sin(t / 650)).toFixed(4)}`);
      map.setAttribute("scale", shimmerNow.toFixed(2));
    };
    requestAnimationFrame(frame);
  }

  // Each chapter sets the scene when it reaches the middle of the screen
  function watchStages() {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target;
      setStage(el.id === "ch7" ? (STATE.scen === "ssp585" ? 4 : 2) : +el.dataset.stage);
    }), { rootMargin: "-45% 0px -45% 0px" });
    document.querySelectorAll("header[data-stage], main > section[data-stage]").forEach(el => io.observe(el));
    onScen(() => {
      const r = document.getElementById("ch7").getBoundingClientRect();
      if (r.top < innerHeight / 2 && r.bottom > innerHeight / 2) setStage(STATE.scen === "ssp585" ? 4 : 2);
    });
  }

  // ================================================================
  // 2. Opening: wipe away the haze
  // ================================================================
  function haze() {
    const section = document.getElementById("opening"), canvas = document.getElementById("haze");
    const ctx = canvas.getContext("2d");
    let w = 0, h = 0, dpr = 1, gone = false, moves = 0, down = false;
    function paint() {
      const r = section.getBoundingClientRect();
      dpr = window.devicePixelRatio || 1; w = r.width; h = r.height;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(92, 26, 15, 0.93)"; ctx.fillRect(0, 0, w, h);
      // lighter and darker patches so it reads as haze, not a flat color
      let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 26; i++) {
        const x = rnd() * w, y = rnd() * h, rr = 120 + rnd() * 260;
        const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
        const c = rnd() > 0.5 ? "140, 52, 24" : "48, 12, 6";
        g.addColorStop(0, `rgba(${c}, 0.35)`); g.addColorStop(1, `rgba(${c}, 0)`);
        ctx.fillStyle = g; ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
      }
      // a first clear patch so the title can be read right away
      erase(w / 2, h * 0.42, Math.min(w * 0.62, h * 0.4));
    }
    function erase(x, y, r) {
      ctx.globalCompositeOperation = "destination-out";
      const g = ctx.createRadialGradient(x, y, r * 0.55, x, y, r);
      g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    }
    function clearedShare() {
      const step = 24, data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let clear = 0, n = 0;
      for (let y = 0; y < canvas.height; y += step) for (let x = 0; x < canvas.width; x += step) {
        n++; if (data[(y * canvas.width + x) * 4 + 3] < 60) clear++;
      }
      return clear / n;
    }
    function finish() { if (!gone) { gone = true; canvas.classList.add("gone"); } }
    const pos = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener("pointerdown", e => { down = true; const [x, y] = pos(e); erase(x, y, 95); });
    window.addEventListener("pointerup", () => { down = false; });
    canvas.addEventListener("pointermove", e => {
      // mouse users can wipe just by moving; touch users drag
      if (gone || (e.pointerType !== "mouse" && !down)) return;
      const [x, y] = pos(e); erase(x, y, 95);
      if (++moves % 15 === 0 && clearedShare() > 0.55) finish();
    });
    window.addEventListener("scroll", () => { if (scrollY > innerHeight * 0.3) finish(); }, { passive: true });
    window.addEventListener("resize", () => { if (!gone) paint(); });
    paint();
    // top menu appears once the opening is mostly off screen
    const toc = document.querySelector(".toc");
    new IntersectionObserver(([e]) => toc.classList.toggle("show", !e.isIntersecting), { threshold: 0.15 }).observe(section);
  }

  // ================================================================
  // Shared helpers: emissions buttons, world grid maps, legends
  // ================================================================
  function scenButtons() {
    document.querySelectorAll(".scen-pick").forEach(box => {
      d3.select(box).selectAll("button").data(["ssp245", "ssp585"]).join("button")
        .attr("type", "button")
        .html(d => `${SCEN_NAME[d]}<small>${SCEN_CODE[d]}</small>`)
        .on("click", (_, d) => setScen(d));
    });
    const sync = () => d3.selectAll(".scen-pick button").attr("aria-pressed", d => d === STATE.scen);
    sync(); onScen(sync);
  }

  let LAND = null;
  function gridMap(canvas, opt) {
    const ctx = canvas.getContext("2d");
    const nLon = opt.lon.length, half = opt.cell / 2;
    let w = 0, h = 0, proj, cells, path;
    function layout() {
      const cw = canvas.parentElement.clientWidth;
      if (!cw || cw === w) return false;
      w = cw; h = round(w * 0.487);
      const dpr = window.devicePixelRatio || 1;
      canvas.width = w * dpr; canvas.height = h * dpr; canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      proj = d3.geoEqualEarth().fitExtent([[2, 2], [w - 2, h - 2]], { type: "Sphere" });
      path = d3.geoPath(proj, ctx);
      cells = [];
      opt.lat.forEach((la, i) => opt.lon.forEach((lo, j) => {
        const p = new Path2D();
        [[lo - half, la - half], [lo - half, la + half], [lo + half, la + half], [lo + half, la - half]]
          .map(q => proj(q)).forEach((q, k) => (k ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])));
        p.closePath(); cells.push({ k: i * nLon + j, p });
      }));
      return true;
    }
    function draw() {
      layout();
      ctx.clearRect(0, 0, w, h); ctx.lineWidth = 0.6;
      for (const c of cells) { const f = opt.color(opt.value(c.k)); ctx.fillStyle = f; ctx.strokeStyle = f; ctx.fill(c.p); ctx.stroke(c.p); }
      ctx.beginPath(); path(LAND); ctx.strokeStyle = "rgba(20,20,20,.7)"; ctx.lineWidth = 0.7; ctx.stroke();
      ctx.beginPath(); path({ type: "Sphere" }); ctx.strokeStyle = "#bdbbb4"; ctx.lineWidth = 1; ctx.stroke();
      if (opt.annotate) opt.annotate(ctx, proj, path, w);
      (opt.pins ? opt.pins() : []).forEach(pin => {
        const [x, y] = proj([pin.lon, pin.lat]);
        ctx.beginPath(); ctx.arc(x, y, 7, 0, 2 * Math.PI);
        ctx.fillStyle = pin.color; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = "#fff"; ctx.stroke();
        ctx.font = "700 13px Inter, system-ui, sans-serif"; ctx.textBaseline = "middle"; ctx.textAlign = x > w - 90 ? "right" : "left";
        const tx = x + (x > w - 90 ? -12 : 12);
        ctx.lineJoin = "round"; ctx.lineWidth = 4; ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.strokeText(pin.label, tx, y);
        ctx.fillStyle = pin.color; ctx.fillText(pin.label, tx, y);
      });
    }
    function cellAt(evt) {
      const r = canvas.getBoundingClientRect();
      const ll = proj.invert([evt.clientX - r.left, evt.clientY - r.top]);
      if (!ll || Math.abs(ll[0]) > 180 || Math.abs(ll[1]) > 90) return null;
      const i = nearest(opt.lat, ll[1]), j = nearest(opt.lon, ll[0]);
      return { i, j, k: i * nLon + j, lat: opt.lat[i], lon: opt.lon[j] };
    }
    canvas.addEventListener("mousemove", e => { const c = cellAt(e); if (!c || !opt.hover) return hideTip(); showTip(e, opt.hover(c)); });
    canvas.addEventListener("mouseleave", hideTip);
    if (opt.click) canvas.addEventListener("click", e => { const c = cellAt(e); if (c) opt.click(c); });
    new ResizeObserver(() => { if (layout()) draw(); }).observe(canvas.parentElement);
    draw();
    return { draw };
  }

  function gradientLegend(sel, color, domain, ticks, fmt, extra) {
    const lw = 360, svg = d3.select(sel).html("").append("svg").attr("viewBox", `0 0 ${lw} 40`).style("width", `${lw}px`).style("max-width", "100%");
    const id = `g${Math.random().toString(36).slice(2, 8)}`;
    const grad = svg.append("defs").append("linearGradient").attr("id", id);
    d3.range(0, 1.001, 0.05).forEach(t => grad.append("stop").attr("offset", t).attr("stop-color", color(domain[0] + t * (domain[1] - domain[0]))));
    svg.append("rect").attr("x", 8).attr("y", 4).attr("width", 240).attr("height", 11).attr("rx", 2).attr("fill", `url(#${id})`);
    const sx = d3.scaleLinear().domain(domain).range([8, 248]);
    svg.append("g").attr("class", "axis").attr("transform", "translate(0,15)")
      .call(d3.axisBottom(sx).tickValues(ticks).tickSize(4).tickFormat(fmt)).call(g => g.select(".domain").remove());
    if (extra) {
      svg.append("rect").attr("x", 262).attr("y", 4).attr("width", 16).attr("height", 11).attr("rx", 2).attr("fill", extra.color);
      svg.append("text").attr("class", "lab").attr("x", 284).attr("y", 14).text(extra.label);
    }
  }

  // ================================================================
  // Load the data, then build every chapter
  // ================================================================
  buildScene(); setStage(0); runShimmer(); watchStages(); haze();

  Promise.all([d3.json("data/extremes.json"), d3.json("data/warming.json"), d3.json(LAND_URL)])
    .then(([X, W, world]) => {
      LAND = topojson.feature(world, world.objects.land);
      const row = name => X.regions.rows.find(r => r.name === name);
      const KIDS = [
        { id: "maya", name: "Maya", place: "San Diego", color: MAYA, lat: 32.7, lon: -117.2, region: row("Southern California"), peak: 220 },
        { id: "ana", name: "Ana", place: "Manaus, Amazon", color: ANA, lat: -3.1, lon: -60.0, region: row("Amazon"), peak: 255 },
      ];
      const DECADES = X.regions.decades;
      const val = (kid, sc, di) => kid.region[sc][di];
      const AGE60 = DECADES.indexOf(2080);
      const BASE = round(X.base_days);
      scenButtons();
      guess(KIDS, val, AGE60, BASE);
      crossingMap(W, KIDS);
      lifeChart(KIDS, DECADES, BASE);
      calendars(KIDS, DECADES, val);
      tail(X);
      bells();
      heatMap(X, KIDS);
      futures(KIDS, val, AGE60);
      yourTurn(X);
      ending(KIDS, val, AGE60);
      document.getElementById("modelCount").textContent = W.n_models;
      navHighlight();
    })
    .catch(err => {
      console.error(err);
      const p = document.createElement("p");
      p.className = "card note";
      p.textContent = "Could not load the data. Make sure data/extremes.json and data/warming.json are in the data folder and the page is served over http.";
      document.getElementById("guess").prepend(p);
    });

  // ================================================================
  // Hook: guess, then reveal
  // ================================================================
  function guess(KIDS, val, AGE60, BASE) {
    const btn = document.getElementById("revealBtn"), text = document.getElementById("revealText");
    const scale = v => `${Math.min(100, Math.max(1.5, v / 200 * 100))}%`;
    btn.addEventListener("click", () => {
      const real = {}, guesses = {};
      KIDS.forEach(k => {
        const id = k.id === "maya" ? "Maya" : "Ana";
        const raw = document.getElementById(`guess${id}`).value;
        const g = raw === "" ? null : Math.max(0, Math.min(365, +raw));
        real[k.id] = round(val(k, "ssp585", AGE60)); guesses[k.id] = g;
        const box = document.getElementById(`res${id}`);
        box.hidden = false;
        box.innerHTML = `
          <span class="muted">1985–2014</span><span class="bar-wrap"><span class="bar today" data-w="${scale(BASE)}"></span>${BASE}</span>
          ${g == null ? "" : `<span class="muted">Your guess</span><span class="bar-wrap"><span class="bar guess" data-w="${scale(g)}"></span>${g}</span>`}
          <span class="muted">At 60 (2086)</span><span class="bar-wrap"><span class="bar" style="background:${k.color}" data-w="${scale(real[k.id])}"></span><span class="big" style="color:${k.color}">${real[k.id]}</span></span>`;
        requestAnimationFrame(() => requestAnimationFrame(() => box.querySelectorAll(".bar").forEach(b => { b.style.width = b.dataset.w; })));
      });
      const ratio = (real.ana / real.maya).toFixed(1);
      let msg = `<b style="color:${ANA}">Ana gets about ${ratio}× as many as Maya</b>, even though she starts from the same 18. `;
      if (guesses.maya != null && guesses.ana != null && guesses.maya >= guesses.ana) msg += "You guessed San Diego would have it worse. Chapter 5 shows why it's the other way around. ";
      else msg += "Keep scrolling to see why. ";
      text.innerHTML = msg + `<span class="muted">(High-emissions future, 2080s average.)</span>`;
      btn.textContent = "Update with new guesses";
    });
  }

  // ================================================================
  // Chapter 1: when each place reaches 2°C
  // ================================================================
  function crossingMap(W, KIDS) {
    const nLon = W.lon.length;
    const yearColor = d3.scaleLinear().domain([2000, 2022.5, 2045, 2067.5, 2090])
      .range(["#4f0d16", "#a3201f", "#d9592f", "#f2a65a", "#fbe3b5"]).interpolate(d3.interpolateLab).clamp(true);
    const NEVER = "#c9c7c1";
    const med = k => W.crossing[STATE.scen]["2"].median[k];
    const kidYear = kid => med(nearest(W.lat, kid.lat) * nLon + nearest(W.lon, kid.lon));
    document.getElementById("crossModels").textContent = W.n_models;
    gradientLegend("#crossLegend", yearColor, [2000, 2090], [2000, 2030, 2060, 2090], d => (d === 2000 ? "≤2000" : d), { color: NEVER, label: "After ~2090" });
    const map = gridMap(document.getElementById("crossMap"), {
      lat: W.lat, lon: W.lon, cell: W.cell,
      value: med, color: y => (y ? yearColor(y) : NEVER),
      pins: () => KIDS.map(k => ({ lat: k.lat, lon: k.lon, color: k.color, label: `${k.name}: ~${kidYear(k)}` })),
      hover: c => { const y = med(c.k); return `<b>${y ? `2°C around ${y}` : "2°C not reached by ~2090"}</b><br>${latName(c.lat)}, ${lonName(c.lon)}`; },
    });
    function text() {
      const world = W.global_crossing[STATE.scen]["2"][0];
      const [m, a] = KIDS.map(kidYear);
      document.getElementById("crossScenLabel").textContent = `· ${SCEN_NAME[STATE.scen]}`;
      document.getElementById("crossHeadline").innerHTML = world
        ? `Maya's home reaches 2°C around <b style="color:${MAYA}">${m}</b> and Ana's around <b style="color:${ANA}">${a}</b>, about ${world - Math.max(m, a)} or more years before the world as a whole (around ${world}).`
        : `Maya's home reaches 2°C around <b style="color:${MAYA}">${m}</b> and Ana's around <b style="color:${ANA}">${a}</b>.`;
    }
    text(); onScen(() => { map.draw(); text(); });
  }

  // ================================================================
  // Chapter 2: the two lives, told by scrolling
  // ================================================================
  function lifeChart(KIDS, DECADES, BASE) {
    const svg = d3.select("#lifeChart");
    const yrs = DECADES.map(d => d + 5);
    const STEP_YEAR = [2025, 2036, 2056, 2086, 2095];
    const AGE_MARKS = [[10, 2036, 1], [30, 2056, 2], [60, 2086, 3]];
    let step = 0, x, y, built = false, g = {};
    const at = (kid, sc, year) => {   // value on the decade line at any year
      const v = kid.region[sc];
      if (year <= yrs[0]) return v[0];
      const i = Math.min(yrs.length - 2, Math.floor((year - yrs[0]) / 10));
      const t = Math.min(1, (year - yrs[i]) / 10);
      return v[i] + (v[i + 1] - v[i]) * t;
    };
    const decVal = (kid, sc, decade) => round(kid.region[sc][DECADES.indexOf(decade)]);

    function stepTexts() {
      const s = STATE.scen, [m, a] = KIDS;
      const r50 = decVal(a, s, 2050) / decVal(m, s, 2050);
      document.getElementById("stepText1").textContent =
        `In the 2030s, Maya gets about ${decVal(m, s, 2030)} extreme heat days a year and Ana about ${decVal(a, s, 2030)}.`;
      document.getElementById("stepText2").textContent =
        `By the 2050s Ana has about ${decVal(a, s, 2050)}, ${r50 >= 2 ? "more than double" : `about ${r50.toFixed(1)}×`} Maya's ${decVal(m, s, 2050)}.`;
      document.getElementById("stepText3").textContent =
        `Around her 60th birthday, Ana lives through about ${decVal(a, s, 2080)} extreme heat days a year, ${shareWords(decVal(a, s, 2080) / 365, "her")}. Maya: about ${decVal(m, s, 2080)}.`;
      document.getElementById("keyMain").textContent = SCEN_NAME[s];
      document.getElementById("keyAlt").textContent = SCEN_NAME[s === "ssp585" ? "ssp245" : "ssp585"];
      document.querySelector("#ch2 .step[data-step='0'] p:last-child").textContent =
        `Measured against 1985–2014, both places had about ${BASE} extreme heat days a year. By the 2020s, when they're born, Maya's home is at about ${decVal(m, s, 2020)} and Ana's at about ${decVal(a, s, 2020)}.`;
    }

    // simple figures: baby, kid, adult, older adult with a cane
    function person(sel, age, color) {
      sel.selectAll("*").remove();
      const s = age < 5 ? 0.6 : age < 18 ? 0.8 : 1;
      const p = sel.append("g").attr("transform", `scale(${s})`);
      p.append("circle").attr("cx", 0).attr("cy", -34).attr("r", 7).attr("fill", color);
      if (age < 5) { p.append("ellipse").attr("cx", 0).attr("cy", -16).attr("rx", 9).attr("ry", 11).attr("fill", color); return; }
      p.append("path").attr("d", "M-7,-24 Q0,-27 7,-24 L6,-6 L-6,-6 Z").attr("fill", color);
      p.append("path").attr("d", age >= 55 ? "M-3,-6 L-4,6 M3,-6 L5,6" : "M-3,-6 L-4,8 M3,-6 L4,8").attr("stroke", color).attr("stroke-width", 3.5).attr("stroke-linecap", "round");
      if (age >= 55) p.append("path").attr("d", "M8,-18 L13,8").attr("stroke", color).attr("stroke-width", 2.2).attr("stroke-linecap", "round");
    }

    function build() {
      const node = svg.node(), w = node.clientWidth || 700, h = node.clientHeight || 480;
      const m = { t: 30, r: 70, b: 32, l: 44 };
      svg.attr("viewBox", `0 0 ${w} ${h}`).selectAll("*").remove();
      x = d3.scaleLinear().domain([2020, 2100]).range([m.l, w - m.r]);
      y = d3.scaleLinear().domain([0, 220]).range([h - m.b, m.t]);
      svg.append("g").attr("class", "grid").selectAll("line").data(y.ticks(4)).join("line")
        .attr("x1", m.l).attr("x2", w - m.r).attr("y1", d => y(d)).attr("y2", d => y(d));
      svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues([2030, 2050, 2070, 2090]).tickFormat(d3.format("d")));
      svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4));
      svg.append("rect").attr("x", m.l).attr("width", w - m.r - m.l).attr("y", y(22)).attr("height", y(14) - y(22)).attr("fill", "#dedcd6").attr("opacity", 0.7);
      svg.append("text").attr("class", "lab").attr("x", w - m.r).attr("y", y(14) + 14).attr("text-anchor", "end").style("fill", MUTED).text(`1985–2014 normal: ${BASE} a year`);
      g.marks = svg.append("g");
      AGE_MARKS.forEach(([age, yr, s]) => {
        const mk = g.marks.append("g").attr("class", `mark m${s}`).style("opacity", 0);
        mk.append("line").attr("x1", x(yr)).attr("x2", x(yr)).attr("y1", m.t).attr("y2", h - m.b).attr("stroke", INK).attr("stroke-dasharray", "2 4").attr("opacity", 0.5);
        mk.append("text").attr("class", "lab").attr("x", x(yr) + 5).attr("y", m.t - 10).style("font-weight", 700).text(`age ${age}`);
      });
      g.clip = svg.append("defs").append("clipPath").attr("id", "lifeClip").append("rect").attr("x", 0).attr("y", 0).attr("height", h).attr("width", x(STEP_YEAR[step]));
      g.alt = svg.append("g").style("opacity", 0);
      g.main = svg.append("g").attr("clip-path", "url(#lifeClip)");
      g.callout = svg.append("g").style("opacity", 0);
      g.icons = svg.append("g");
      KIDS.forEach(k => {
        const ic = g.icons.append("g").attr("class", "kid-icon").attr("id", `icon-${k.id}`);
        ic.append("g").attr("class", "fig");
        ic.append("text").attr("class", "halo").attr("x", k.id === "maya" ? -18 : 18).attr("y", k.id === "maya" ? 18 : -14).attr("text-anchor", k.id === "maya" ? "end" : "start").attr("fill", k.color).text(k.name);
      });
      built = true; draw(false);
    }

    function draw(animate = true) {
      if (!built) return;
      const s = STATE.scen, alt = s === "ssp585" ? "ssp245" : "ssp585";
      const pathFor = (kid, sc) => d3.line().x((_, i) => x(yrs[i])).y(v => y(v))(kid.region[sc]);
      g.main.selectAll("path").data(KIDS).join("path").attr("fill", "none").attr("stroke-width", 3.5).attr("stroke", d => d.color)
        .transition().duration(animate ? 700 : 0).attr("d", d => pathFor(d, s));
      g.alt.selectAll("path").data(KIDS).join("path").attr("fill", "none").attr("stroke-width", 2).attr("stroke-dasharray", "6 5").attr("opacity", 0.6).attr("stroke", d => d.color)
        .transition().duration(animate ? 700 : 0).attr("d", d => pathFor(d, alt));
      const yr = STEP_YEAR[step], dur = animate && !STILL ? 900 : 0;
      g.clip.transition().duration(dur).attr("width", x(Math.min(yr, 2095)) + 2);
      g.alt.transition().duration(dur).style("opacity", step >= 4 ? 1 : 0);
      AGE_MARKS.forEach(([, , st]) => g.marks.select(`.m${st}`).transition().duration(dur).style("opacity", step >= st ? 1 : 0));
      const age = Math.max(0, Math.min(yr, 2086) - 2026);
      KIDS.forEach((k, idx) => {
        const iyr = Math.min(yr, 2086), vy = at(k, s, iyr);
        const ic = g.icons.select(`#icon-${k.id}`);
        person(ic.select(".fig"), age, k.color);
        ic.transition().duration(dur).attr("transform", `translate(${x(iyr) + (idx === 0 ? -10 : 10)},${y(vy) - 2})`);
      });
      // callout at age 60
      g.callout.selectAll("*").remove();
      const a60 = round(at(KIDS[1], s, 2085)), m60 = round(at(KIDS[0], s, 2085));
      const cx = x(2028), cy = y(205);
      g.callout.append("rect").attr("x", cx).attr("y", cy).attr("width", 196).attr("height", 50).attr("rx", 6).attr("fill", INK);
      g.callout.append("text").attr("x", cx + 10).attr("y", cy + 20).attr("fill", "#fff").style("font-size", "13px").text(`At 60, Ana: about ${a60} days`);
      g.callout.append("text").attr("x", cx + 10).attr("y", cy + 38).attr("fill", "#fff").style("font-size", "13px").text(`Maya: about ${m60}`);
      g.callout.transition().duration(dur).style("opacity", step === 3 ? 1 : 0);
    }

    function enter(i) {
      step = i;
      document.querySelectorAll("#ch2 .step").forEach(el => el.classList.toggle("is-active", +el.dataset.step === i));
      setStage(+document.querySelector(`#ch2 .step[data-step='${i}']`).dataset.stage);
      draw();
    }

    stepTexts(); build();
    new ResizeObserver(() => build()).observe(document.querySelector(".scrolly-fig"));
    onScen(() => { stepTexts(); draw(); });
    // Pick the step whose top has passed 60% of the screen height. Checked on every scroll, so no step is ever skipped.
    const steps = [...document.querySelectorAll("#ch2 .step")];
    let ticking = false;
    const check = () => {
      ticking = false;
      const line = innerHeight * 0.6;
      let cur = 0;
      steps.forEach((el, i) => { if (el.getBoundingClientRect().top < line) cur = i; });
      const r = document.getElementById("ch2").getBoundingClientRect();
      if (cur !== step && r.top < innerHeight && r.bottom > 0) enter(cur);
    };
    window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(check); } }, { passive: true });
    check();
  }

  // ================================================================
  // Chapter 3: a year in their life (365-square calendars)
  // ================================================================
  function calendars(KIDS, DECADES, val) {
    let di = DECADES.indexOf(2080);
    const box = d3.select("#calendars");
    const rows = box.selectAll(".cal-row").data(KIDS).join("div").attr("class", "cal-row card");
    const stats = rows.append("div").attr("class", "cal-stats");
    rows.append("div").attr("class", "cal").attr("role", "img").each(function (k) {
      // order days by how close they are to this place's usual hottest time of year
      k.order = d3.range(365).sort((a, b) => {
        const da = Math.min(Math.abs(a - k.peak), 365 - Math.abs(a - k.peak)), db = Math.min(Math.abs(b - k.peak), 365 - Math.abs(b - k.peak));
        return da - db;
      });
      k.rank = new Array(365); k.order.forEach((d, r) => { k.rank[d] = r; });
      d3.select(this).selectAll("div").data(d3.range(365)).join("div");
    });
    const pick = d3.select("#decadePick").selectAll("button").data(DECADES).join("button").attr("type", "button")
      .html(d => `${d}s<small>${d + 6 - 2026 <= 0 ? "born" : `age ${d + 6 - 2026}`}</small>`)
      .on("click", (_, d) => { di = DECADES.indexOf(d); draw(); });
    function draw() {
      pick.attr("aria-pressed", d => d === DECADES[di]);
      const age = Math.max(0, DECADES[di] + 6 - 2026);
      stats.html(k => {
        const n = round(val(k, STATE.scen, di));
        return `<div class="who" style="color:${k.color}">${k.name}${age ? `, age ${age}` : ", newborn"}</div><div class="where">${k.place} · ${DECADES[di]}s</div>
          <div class="n" style="color:${k.color}">${n} <small>extreme heat days</small></div><div class="where">${shareWords(n / 365, "the")}</div>`;
      });
      rows.select(".cal").attr("aria-label", k => `${k.name}: ${round(val(k, STATE.scen, di))} of 365 days are extreme heat days`)
        .each(function (k) {
          const n = round(val(k, STATE.scen, di));
          d3.select(this).selectAll("div").each(function (d) {
            const on = k.rank[d] < n;
            this.style.transitionDelay = STILL ? "0ms" : `${round((k.rank[d] / 365) * 700)}ms`;
            this.style.backgroundColor = on ? k.color : "#ecebe6";
          });
        });
    }
    draw(); onScen(draw);
  }

  // ================================================================
  // Chapter 5: the California curve slides warmer
  // ================================================================
  function tail(X) {
    const { start, width: bw, counts, thr } = X.ca;
    const keys = ["historical", "ssp245", "ssp585"];
    const NAMES = { historical: "1985–2014", ssp245: "2071–2100, lower emissions", ssp585: "2071–2100, high emissions" };
    const n = counts.historical.length;
    const centres = d3.range(n).map(i => start + (i + 0.5) * bw);
    const sum = a => a.reduce((p, q) => p + q, 0);
    const kernel = d3.range(-8, 9).map(i => Math.exp(-0.5 * (i * bw / 0.9) ** 2));
    const dens = Object.fromEntries(keys.map(k => {
      const tot = sum(counts[k]);
      return [k, counts[k].map((_, i) => sum(kernel.map((kv, o) => kv * (counts[k][i + o - 8] || 0))) / sum(kernel) / tot / bw)];
    }));
    const share = k => sum(counts[k].map((c, i) => (centres[i] >= thr ? c : 0))) / sum(counts[k]);
    const shares = Object.fromEntries(keys.map(k => [k, share(k)]));
    const peak = d3.max(keys, k => d3.max(dens[k]));
    const svg = d3.select("#tailChart");
    let cur = "historical", curDens = dens.historical.slice(), x, y, w, h, playing = false;
    const m = { t: 34, r: 24, b: 34, l: 16 };
    const lo = start + 4, hi = start + n * bw - 4;
    document.getElementById("tailHeadline").innerHTML =
      `<b>Days above ${round(cToF(thr))}°F go from ${round(shares.historical * 100)}% of summer days</b> to ${round(shares.ssp245 * 100)}% with lower emissions and ${round(shares.ssp585 * 100)}% with high emissions by 2071–2100.`;
    const btns = d3.select("#tailPick").selectAll("button").data(keys).join("button").attr("type", "button")
      .text(k => NAMES[k]).on("click", (_, k) => go(k));
    function build() {
      const node = svg.node(); w = node.clientWidth || 700; h = node.clientHeight || 320;
      svg.attr("viewBox", `0 0 ${w} ${h}`).selectAll("*").remove();
      x = d3.scaleLinear().domain([lo, hi]).range([m.l, w - m.r]);
      y = d3.scaleLinear().domain([0, peak * 1.4]).range([h - m.b, m.t]);
      svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(8).tickFormat(d => `${d}°C`));
      svg.append("g").attr("class", "axis").attr("transform", `translate(0,${m.t - 8})`).call(d3.axisTop(d3.scaleLinear().domain(x.domain().map(cToF)).range(x.range())).ticks(8).tickFormat(d => `${d}°F`));
      svg.append("path").attr("class", "ghost").attr("fill", "none").attr("stroke", MUTED).attr("stroke-dasharray", "3 3").attr("d", lineFor(dens.historical));
      svg.append("path").attr("class", "body").attr("fill", ANA).attr("opacity", 0.18);
      svg.append("path").attr("class", "hot").attr("fill", ANA).attr("opacity", 0.9);
      svg.append("path").attr("class", "edge").attr("fill", "none").attr("stroke", ANA).attr("stroke-width", 2);
      svg.append("line").attr("x1", x(thr)).attr("x2", x(thr)).attr("y1", m.t - 4).attr("y2", h - m.b).attr("stroke", INK).attr("stroke-width", 1.5).attr("stroke-dasharray", "5 4");
      svg.append("text").attr("class", "lab halo").attr("x", x(thr) - 8).attr("y", m.t + 12).attr("text-anchor", "end").style("font-weight", 700).text(`old hottest 5% (${round(cToF(thr))}°F)`);
      svg.append("text").attr("class", "lab share halo").attr("x", x(thr) + 8).attr("y", m.t + 12).style("font-weight", 700).style("font-size", "15px").style("fill", ANA);
      svg.append("text").attr("class", "lab halo").attr("x", x(centres[d3.maxIndex(dens.historical)])).attr("y", y(d3.max(dens.historical)) - 10).attr("text-anchor", "middle").style("fill", MUTED).text("1985–2014 (dashed)");
      paint(curDens, cur);
    }
    const pts = d => centres.map((c, i) => [c, d[i]]).filter(p => p[0] >= lo && p[0] <= hi);
    const lineFor = d => d3.line().x(p => x(p[0])).y(p => y(p[1])).curve(d3.curveBasis)(pts(d));
    const areaFor = (d, from) => d3.area().x(p => x(p[0])).y0(y(0)).y1(p => y(p[1])).curve(d3.curveBasis)(pts(d).filter(p => p[0] >= from));
    function paint(d, label, t = 1, from = null) {
      svg.select(".body").attr("d", areaFor(d, lo));
      svg.select(".hot").attr("d", areaFor(d, thr - bw / 2));
      svg.select(".edge").attr("d", lineFor(d));
      const pct = from ? shares[from] + (shares[label] - shares[from]) * t : shares[label];
      svg.select(".share").text(`${round(pct * 100)}% of summer days past it`);
    }
    function go(k, done) {
      btns.attr("aria-pressed", d => d === k);
      const from = curDens.slice(), fromKey = cur, to = dens[k];
      cur = k;
      if (STILL) { curDens = to.slice(); paint(curDens, k); if (done) done(); return; }
      d3.transition().duration(1500).ease(d3.easeCubicInOut).tween("slide", () => t => {
        curDens = from.map((v, i) => v + (to[i] - v) * t);
        paint(curDens, k, t, fromKey);
      }).on("end", () => { if (done) done(); });
    }
    document.getElementById("tailPlay").addEventListener("click", () => {
      if (playing) return; playing = true;
      go("historical", () => setTimeout(() => go("ssp245", () => setTimeout(() => go("ssp585", () => { playing = false; }), 500)), 300));
    });
    btns.attr("aria-pressed", d => d === cur);
    build(); new ResizeObserver(build).observe(svg.node().parentElement);
  }

  // Wide vs narrow bell curves (an idealized illustration, not data)
  function bells() {
    const slider = document.getElementById("bellShift");
    const erf = z => { const t = 1 / (1 + 0.3275911 * Math.abs(z)); const yv = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z); return z >= 0 ? yv : -yv; };
    const Phi = z => 0.5 * (1 + erf(z / Math.SQRT2));
    const pdf = (v, mu, sd) => Math.exp(-0.5 * ((v - mu) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));
    const curves = [{ id: "#bellWide", num: "#bellWideNum", sd: 4, color: MAYA }, { id: "#bellNarrow", num: "#bellNarrowNum", sd: 1.5, color: ANA }];
    function draw() {
      const d = +slider.value;
      document.getElementById("bellValue").textContent = `+${d.toFixed(1)}°C`;
      curves.forEach(c => {
        const svg = d3.select(c.id), node = svg.node(), w = node.clientWidth || 400, h = node.clientHeight || 200;
        const m = { t: 10, r: 10, b: 24, l: 10 };
        svg.attr("viewBox", `0 0 ${w} ${h}`).selectAll("*").remove();
        const x = d3.scaleLinear().domain([-12, 15]).range([m.l, w - m.r]);
        const y = d3.scaleLinear().domain([0, pdf(0, 0, 1.5) * 1.05]).range([h - m.b, m.t]);
        const xs = d3.range(-12, 15.01, 0.1), cut = 1.645 * c.sd;
        const area = (mu, from) => d3.area().x(v => x(v)).y0(y(0)).y1(v => y(pdf(v, mu, c.sd)))(xs.filter(v => v >= from));
        svg.append("path").attr("d", d3.line().x(v => x(v)).y(v => y(pdf(v, 0, c.sd)))(xs)).attr("fill", "none").attr("stroke", MUTED).attr("stroke-dasharray", "3 3");
        svg.append("path").attr("d", area(d, -12)).attr("fill", c.color).attr("opacity", 0.18);
        svg.append("path").attr("d", area(d, cut)).attr("fill", c.color).attr("opacity", 0.9);
        svg.append("line").attr("x1", x(cut)).attr("x2", x(cut)).attr("y1", m.t).attr("y2", h - m.b).attr("stroke", INK).attr("stroke-dasharray", "5 4");
        svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(6).tickFormat(v => `${v > 0 ? "+" : ""}${v}°`));
        const p = 1 - Phi(1.645 - d / c.sd);
        d3.select(c.num).html(`<b style="color:${c.color}">${round(p * 100)}%</b> of days past the old top 5% <span class="muted">(was 5%)</span>`);
      });
    }
    slider.addEventListener("input", draw);
    draw(); new ResizeObserver(draw).observe(document.querySelector(".bell-grid"));
  }

  // ================================================================
  // Chapter 6: world map, click to add a third kid
  // ================================================================
  function heatMap(X, KIDS) {
    const nLon = X.lon.length;
    const color = d3.scaleSequential(d3.interpolateYlOrRd).domain([0, 250]).clamp(true);
    const MISSING = "#d9d7d2";
    const vals = () => X.maps.heat[STATE.scen];
    const weights = X.lat.map(la => Math.cos(la * Math.PI / 180));
    let third = null;
    gradientLegend("#heatLegend", color, [0, 250], [0, 50, 100, 150, 200, 250], d => (d === 250 ? "250+" : `+${d}`));
    const landMean = test => {
      const v = vals(); let s = 0, ws = 0;
      X.lat.forEach((la, i) => { if (!test(la)) return; for (let j = 0; j < nLon; j++) { const k = i * nLon + j; if (X.land[k] && v[k] != null) { s += v[k] * weights[i]; ws += weights[i]; } } });
      return s / ws;
    };
    const cellVal = (lat, lon) => vals()[nearest(X.lat, lat) * nLon + nearest(X.lon, lon)];
    function label(ctx, proj, text, ll, w) {
      const [px, py] = proj(ll);
      ctx.font = `600 ${w < 600 ? 10 : 12}px Inter, system-ui, sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(255,255,255,.92)"; ctx.lineWidth = 4; ctx.strokeText(text, px, py);
      ctx.fillStyle = INK; ctx.fillText(text, px, py);
    }
    const map = gridMap(document.getElementById("heatMap"), {
      lat: X.lat, lon: X.lon, cell: X.cell,
      value: k => vals()[k], color: v => (v == null ? MISSING : color(v)),
      annotate: (ctx, proj, path, w) => {
        ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = "rgba(28,28,26,.75)"; ctx.lineWidth = 1.1;
        [23.5, -23.5].forEach(la => { ctx.beginPath(); path({ type: "LineString", coordinates: d3.range(-180, 180.1, 2).map(lo => [lo, la]) }); ctx.stroke(); });
        ctx.restore();
        label(ctx, proj, `Tropics: +${round(landMean(la => Math.abs(la) < 23.5))} days a year on land`, [-178, 28.5], w);
        label(ctx, proj, "Steady climates pass their old extremes fastest", [-178, -28.5], w);
      },
      pins: () => [...KIDS.map(k => ({ lat: k.lat, lon: k.lon, color: k.color, label: k.name })),
        ...(third ? [{ lat: third.lat, lon: third.lon, color: INK, label: "Kid #3" }] : [])],
      hover: c => { const v = vals()[c.k]; return `<b>${v == null ? "No data" : `+${round(v)} extreme heat days a year`}</b><br>${latName(c.lat)}, ${lonName(c.lon)} · ${SCEN_NAME[STATE.scen]}`; },
      click: c => { if (!X.land[c.k] || vals()[c.k] == null) return; third = c; map.draw(); thirdText(); },
    });
    function thirdText() {
      const box = document.getElementById("thirdKid");
      const kidsLine = KIDS.map(k => `<span style="color:${k.color}">${k.name}: +${round(cellVal(k.lat, k.lon))}</span>`).join(" · ");
      if (!third) { box.innerHTML = `<p class="muted small0">At their exact spots on this map: ${kidsLine}. Click any land to compare.</p>`; return; }
      const v = round(vals()[third.k]);
      box.innerHTML = `<div class="pill"><span>A kid born at <b>${latName(third.lat)}, ${lonName(third.lon)}</b> in 2026 would see</span>
        <b class="big">+${v}</b><span>extreme heat days a year by 2071–2100 (ages 45–74), about ${v + round(X.base_days)} in all.</span>
        <span class="muted">${kidsLine}</span></div>`;
    }
    function text() {
      const t = landMean(la => Math.abs(la) < 23.5), o = landMean(la => Math.abs(la) >= 23.5);
      document.getElementById("mapScenLabel").textContent = `· ${SCEN_NAME[STATE.scen]}`;
      document.getElementById("mapHeadline").innerHTML =
        `You might guess deserts or the poles. Instead, <b>tropical land gains about ${round(t)} extreme heat days a year</b>, compared with ${round(o)} on land outside the tropics.`;
    }
    text(); thirdText();
    onScen(() => { map.draw(); text(); thirdText(); });
    return map;
  }

  // ================================================================
  // Chapter 7: the two futures, side by side
  // ================================================================
  function futures(KIDS, val, AGE60) {
    const box = d3.select("#futures");
    function draw() {
      const s = STATE.scen, other = s === "ssp585" ? "ssp245" : "ssp585";
      box.selectAll(".future").data(KIDS).join("div").attr("class", "future card").html(k => {
        const n = round(val(k, s, AGE60)), o = round(val(k, other, AGE60));
        return `<p class="kid-name" style="color:${k.color}">${k.name} at 60 <span>${k.place} · 2080s</span></p>
          <div class="n" style="color:${k.color}">${n} <small>extreme heat days a year</small></div>
          <div class="daybar"><div style="width:${(n / 365) * 100}%;background:${k.color}"></div></div>
          <p class="muted small0">${shareWords(n / 365, "her")}. With ${SCEN_NAME[other].toLowerCase()} it would be about ${o}.</p>`;
      });
    }
    draw(); onScen(draw);
  }

  // ================================================================
  // Your turn: birth year + home
  // ================================================================
  function yourTurn(X) {
    const nLon = X.lon.length, BASE = round(X.base_days);
    const color = d3.scaleSequential(d3.interpolateYlOrRd).domain([0, 250]).clamp(true);
    const input = document.getElementById("birthYear");
    const landCell = (lat, lon) => {   // nearest grid cell that is land and has data
      let best = null, bd = Infinity;
      X.lat.forEach((la, i) => X.lon.forEach((lo, j) => {
        const k = i * nLon + j; if (!X.land[k] || X.maps.heat.ssp585[k] == null) return;
        const d = (la - lat) ** 2 + (lo - lon) ** 2; if (d < bd) { bd = d; best = { i, j, k, lat: la, lon: lo }; }
      }));
      return best;
    };
    let home = landCell(32.88, -117.24), homeName = "UC San Diego";
    const map = gridMap(document.getElementById("homeMap"), {
      lat: X.lat, lon: X.lon, cell: X.cell,
      value: k => X.maps.heat[STATE.scen][k], color: v => (v == null ? "#d9d7d2" : color(v)),
      pins: () => [{ lat: home.lat, lon: home.lon, color: INK, label: "You" }],
      hover: c => `${latName(c.lat)}, ${lonName(c.lon)}<br>Click to make this home`,
      click: c => { if (!X.land[c.k] || X.maps.heat.ssp585[c.k] == null) return; home = c; homeName = `${latName(c.lat)}, ${lonName(c.lon)}`; map.draw(); cards(); },
    });
    function cards() {
      const by = Math.max(1930, Math.min(2026, +input.value || 2005));
      const hiV = round(X.maps.heat.ssp585[home.k]), loV = round(X.maps.heat.ssp245[home.k]);
      const a1 = 2071 - by, a2 = 2100 - by, n = STATE.scen === "ssp585" ? hiV : loV;
      document.getElementById("yourCards").innerHTML = `
        <div class="card wide"><div class="lbl">Born ${by} near ${homeName}</div><div>Every place starts at about <b>${BASE}</b> extreme heat days a year in 1985–2014, because "extreme" means that place's own hottest 5% of days. What changes from place to place is the future. In 2071–2100 you'll be <b>${a1}–${a2}</b>${a1 > 95 ? " (that's a long life!)" : ""}:</div></div>        <div class="card"><div class="lbl">High emissions</div><div class="val">${BASE + hiV}</div><div class="small">days a year (+${hiV})</div></div>
        <div class="card"><div class="lbl">Lower emissions</div><div class="val">${BASE + loV}</div><div class="small">days a year (+${loV})</div></div>
        <div class="card wide dark"><div class="lbl">What lower emissions saves you</div><div class="val">${hiV - loV} fewer extreme heat days a year</div></div>
        <div class="card wide"><div class="lbl">Your year in 2071–2100 · ${SCEN_NAME[STATE.scen]}</div>
          <div class="daybar"><div style="width:${((BASE + n) / 365) * 100}%;background:${INK}"></div></div><div class="small">${shareWords((BASE + n) / 365, "your")}</div></div>`;
    }
    input.addEventListener("input", cards);
    cards(); onScen(() => { map.draw(); cards(); });
  }

  // ================================================================
  // Ending
  // ================================================================
  function ending(KIDS, val, AGE60) {
    const ana = KIDS[1];
    document.getElementById("endGrid").innerHTML = ["ssp585", "ssp245"].map(s => {
      const n = round(val(ana, s, AGE60));
      const c = s === "ssp585" ? "#f08a4b" : "#f2c38f";
      return `<div class="end-card"><div class="lbl">If emissions ${s === "ssp585" ? "stay high" : "come down"}</div>
        <div class="n" style="color:${c}">${n} <small>extreme heat days</small></div>
        <div class="daybar"><div style="width:${(n / 365) * 100}%;background:${c}"></div></div>
        <div class="lbl">${shareWords(n / 365, "her")}</div></div>`;
    }).join("");
  }

  // Highlight the current chapter in the top menu
  function navHighlight() {
    const links = [...document.querySelectorAll(".toc a")];
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) links.forEach(a => a.classList.toggle("active", a.getAttribute("href") === `#${e.target.id}`));
    }), { rootMargin: "-40% 0px -55% 0px" });
    document.querySelectorAll("main > section[id]").forEach(s => io.observe(s));
  }
})();
