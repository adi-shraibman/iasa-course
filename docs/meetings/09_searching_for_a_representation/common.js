// Shared helpers for the meeting pages: decoding the data, drawing images and scatter plots, convolution.
const U = {};

U.u8 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
U.f32 = (b64) => new Float32Array(U.u8(b64).buffer);
U.css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// the ten digit colours (the usual "tab10" palette; readable on light and dark)
U.CLASS = ["#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#8c564b", "#e377c2", "#7f7f7f", "#bcbd22", "#17becf"];

// a small seeded random generator, so every visitor sees the same "random" data
U.rng = function (seed) {
  let a = seed >>> 0;
  const r = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.normal = () => { const u = Math.max(r(), 1e-12), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  return r;
};

// draw a w x h array of numbers into a canvas, one canvas pixel per image pixel (CSS scales it up).
// opts.signed: red for positive, blue for negative, white/background for 0. opts.vmax: the value of full colour.
U.drawImage = function (canvas, arr, w, h, opts = {}) {
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d"), img = ctx.createImageData(w, h);
  let vmax = opts.vmax;
  if (vmax === undefined) {          // signed pictures: the 99.5th percentile, so a few extreme pixels don't wash out the rest
    const a = Array.from(arr, Math.abs).sort((x, y) => x - y);
    vmax = Math.max(1e-9, opts.signed ? a[Math.floor(0.995 * (a.length - 1))] : a[a.length - 1]);
  }
  const pos = hex(opts.pos || U.css("--pos")), neg = hex(opts.neg || U.css("--neg")), base = hex(U.css("--surface"));
  for (let i = 0; i < w * h; i++) {
    let r, g, b;
    if (opts.signed) {
      const t = Math.max(-1, Math.min(1, arr[i] / vmax)), c = t >= 0 ? pos : neg, a = Math.abs(t);
      r = base[0] + (c[0] - base[0]) * a; g = base[1] + (c[1] - base[1]) * a; b = base[2] + (c[2] - base[2]) * a;
    } else {
      const lo = opts.vmin || 0, t = Math.max(0, Math.min(1, (arr[i] - lo) / (vmax - lo)));
      r = g = b = opts.invert ? 255 * (1 - t) : 255 * t;
    }
    img.data[4 * i] = r; img.data[4 * i + 1] = g; img.data[4 * i + 2] = b; img.data[4 * i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  canvas.classList.add("px");
};
function hex(c) {
  c = c.replace("#", "");
  if (c.length === 3) c = c.split("").map((x) => x + x).join("");
  return [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16));
}
U.hex = hex;

// correlation with a kernel (what shape_tools.apply_filter and CNNs do): outside the image counts as 0
U.conv = function (arr, w, h, k) {
  const kh = k.length, kw = k[0].length, cy = (kh - 1) >> 1, cx = (kw - 1) >> 1, out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let i = 0; i < kh; i++) { const yy = y + i - cy; if (yy < 0 || yy >= h) continue;
      for (let j = 0; j < kw; j++) { const xx = x + j - cx; if (xx < 0 || xx >= w) continue; s += k[i][j] * arr[yy * w + xx]; } }
    out[y * w + x] = s;
  }
  return out;
};

// a canvas sized for crisp drawing at the device's pixel ratio; returns its 2-D context in CSS pixels
U.hiDPI = function (canvas, cssW, cssH) {
  const r = window.devicePixelRatio || 1;
  canvas.width = Math.round(cssW * r); canvas.height = Math.round(cssH * r);
  canvas.style.width = cssW + "px"; canvas.style.height = cssH + "px";
  const ctx = canvas.getContext("2d"); ctx.setTransform(r, 0, 0, r, 0, 0); return ctx;
};
// the width available inside an element (for responsive canvases)
U.fit = (el, max) => Math.min(max, Math.max(240, el.clientWidth));

// a scatter plot of 2-D points coloured by digit; hovering shows the digit under the pointer.
U.scatter = function (canvas, pts, labels, opts = {}) {
  const W = opts.w || 420, H = opts.h || 360, pad = 12, ctx = U.hiDPI(canvas, W, H);
  let xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const pct = (a, q) => { const b = a.slice().sort((u, v) => u - v); return b[Math.floor(q * (b.length - 1))]; };
  let [x0, x1, y0, y1] = opts.bounds || [pct(xs, 0.005), pct(xs, 0.995), pct(ys, 0.005), pct(ys, 0.995)];
  if (!opts.bounds) { const ex = (x1 - x0) * 0.04, ey = (y1 - y0) * 0.04; x0 -= ex; x1 += ex; y0 -= ey; y1 += ey; }   // a few outliers fall outside
  const sx = (x) => pad + (x - x0) / (x1 - x0 || 1) * (W - 2 * pad), sy = (y) => H - pad - (y - y0) / (y1 - y0 || 1) * (H - 2 * pad);
  ctx.fillStyle = U.css("--surface"); ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 0.75;
  pts.forEach((p, i) => { ctx.fillStyle = U.CLASS[labels[i]]; ctx.beginPath(); ctx.arc(sx(p[0]), sy(p[1]), opts.r || 2.3, 0, 7); ctx.fill(); });
  ctx.globalAlpha = 1;
  if (opts.tags !== false) for (let k = 0; k < 10; k++) {          // the digit, at the middle of its points
    const m = pts.filter((p, i) => labels[i] === k); if (!m.length) continue;
    const med = (a) => a.sort((u, v) => u - v)[a.length >> 1];
    const cx = sx(med(m.map((p) => p[0]))), cy = sy(med(m.map((p) => p[1])));
    ctx.fillStyle = U.css("--surface"); ctx.strokeStyle = U.CLASS[k]; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - 9, cy - 10, 18, 20, 4) : ctx.rect(cx - 9, cy - 10, 18, 20); ctx.fill(); ctx.stroke();
    ctx.fillStyle = U.css("--ink"); ctx.font = "600 13px " + U.css("--font-head"); ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(k), cx, cy + 1);
  }
  canvas._pick = (mx, my) => {               // the index of the point nearest to (mx, my), in CSS pixels
    let best = -1, bd = 100;
    pts.forEach((p, i) => { const d = (sx(p[0]) - mx) ** 2 + (sy(p[1]) - my) ** 2; if (d < bd) { bd = d; best = i; } });
    return best;
  };
};
// show the digit under the pointer in a small canvas
U.hoverDigits = function (canvas, thumbs, labels, preview, caption) {
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect(), i = canvas._pick(e.clientX - r.left, e.clientY - r.top);
    if (i < 0) return;
    U.drawImage(preview, thumbs.subarray(784 * i, 784 * (i + 1)), 28, 28, { vmax: 255 });
    caption.textContent = "a " + labels[i];
  });
};

// mark the current page in the top bar
document.addEventListener("DOMContentLoaded", () => {
  const tb = document.querySelector(".topbar"), setH = () => document.documentElement.style.setProperty("--topbar", tb.offsetHeight + "px");
  if (tb) { setH(); window.addEventListener("resize", setH); }
  const here = location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll(".topbar nav a").forEach((a) => { if (a.getAttribute("href") === here) a.setAttribute("aria-current", "page"); });
});

// ---- decks: <section class="slide"> are the main path; <section class="slide" data-deep="name"> are optional
// detours, opened by a button with data-go-deep="name" (on the slide, and in the bottom bar) and left with
// "back up". The bottom bar also links the previous and the next page. The hash (#s3) remembers the slide.
U.deck = function () {
  const all = Array.from(document.querySelectorAll("section.slide"));
  if (!all.length) return;
  document.body.classList.add("deck");
  const main = all.filter((s) => !s.dataset.deep), B = document.body.dataset;
  const hasNotes = !!document.querySelector("aside.notes");   // the public copy has none: no button then
  const nav = document.createElement("div"); nav.className = "decknav";
  nav.innerHTML =
    (B.prevHref ? `<a class="pagelink" href="${B.prevHref}">← <span>${B.prevName}</span></a>` : `<span class="pagelink"></span>`) +
    '<div class="mid"><button id="deckPrev">← previous</button><span class="count" id="deckCount"></span>' +
    '<button id="deckNext">next →</button><button id="deckDeep" class="deepbtn" hidden>↓ go deeper</button>' +
    '<button id="deckNotes" title="the teacher\'s notes (N)"' + (hasNotes ? "" : " hidden") + '>notes</button></div>' +
    (B.nextHref ? `<a class="pagelink" href="${B.nextHref}"><span>${B.nextName}</span> →</a>` : `<span class="pagelink"></span>`);
  document.body.append(nav);
  let cur = all[0], back = null;
  const pathOf = (s) => s.dataset.deep ? all.filter((x) => x.dataset.deep === s.dataset.deep) : main;
  const show = (s, push = true) => {
    all.forEach((x) => x.classList.toggle("active", x === s)); cur = s;
    const deep = s.dataset.deep, path = pathOf(s), i = path.indexOf(s);
    document.getElementById("deckCount").textContent = deep ? `deeper · ${i + 1} / ${path.length}` : `${i + 1} / ${path.length}`;
    const prev = document.getElementById("deckPrev"), next = document.getElementById("deckNext"), dbtn = document.getElementById("deckDeep");
    prev.disabled = i === 0; next.disabled = i === path.length - 1;   // in a detour, "back up" is the way out
    const goDeep = s.querySelector("[data-go-deep]");          // a detour from this slide: offer it in the bar too
    if (deep) { dbtn.hidden = false; dbtn.textContent = "↑ back up"; dbtn.onclick = () => show(back || main[0]); }
    else if (goDeep) { dbtn.hidden = false; dbtn.textContent = "↓ go deeper"; dbtn.onclick = () => goDeep.click(); }
    else dbtn.hidden = true;
    if (push) history.replaceState(null, "", "#s" + (all.indexOf(s) + 1));
    s.scrollTop = 0;
    window.dispatchEvent(new Event("resize"));          // let the slide's pictures draw at their real size
  };
  const step = (d) => {
    const path = pathOf(cur), i = path.indexOf(cur) + d;
    if (i < 0 || i >= path.length) return;
    show(path[i]);
  };
  const notes = () => { document.body.classList.toggle("notes-on"); document.getElementById("deckNotes").classList.toggle("on", document.body.classList.contains("notes-on")); };
  document.getElementById("deckNotes").onclick = notes;
  document.getElementById("deckPrev").onclick = () => step(-1);
  document.getElementById("deckNext").onclick = () => step(1);
  document.querySelectorAll("[data-go-deep]").forEach((b) => b.onclick = () => {
    back = b.closest("section.slide"); show(all.find((x) => x.dataset.deep === b.dataset.goDeep)); });
  document.addEventListener("keydown", (e) => {
    if (["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement.tagName)) return;
    if (e.key === "ArrowRight" || e.key === "PageDown") { step(1); e.preventDefault(); }
    if (e.key === "ArrowLeft" || e.key === "PageUp") { step(-1); e.preventDefault(); }
    if ((e.key === "n" || e.key === "N") && hasNotes) notes();
  });
  const fromHash = () => { const m = location.hash.match(/^#s(\d+)$/), s = m ? all[+m[1] - 1] : null;
    if (s && s.dataset.deep && !back) back = main[0];
    if (s && s !== cur) show(s, false); return s; };
  window.addEventListener("hashchange", fromHash);
  if (!fromHash()) show(all[0], false); else show(cur, false);
};
document.addEventListener("DOMContentLoaded", () => U.deck());

// ---- text size: A− / A+ in the top bar (remembered in this browser, when it allows it)
document.addEventListener("DOMContentLoaded", () => {
  const nav = document.querySelector(".topbar nav"); if (!nav) return;
  const steps = [1, 1.15, 1.3, 1.45, 1.6]; let k = 0;
  try { k = Math.max(0, steps.indexOf(+localStorage.getItem("textZoom"))); } catch (e) {}
  const box = document.createElement("span"); box.className = "zoom";
  box.innerHTML = '<button id="zoomOut" aria-label="smaller text">A−</button><span id="zoomOut2"></span><button id="zoomIn" aria-label="larger text">A+</button>';
  nav.append(box);
  const apply = () => { document.documentElement.style.setProperty("--z", steps[k]);
    document.getElementById("zoomOut2").textContent = Math.round(100 * steps[k]) + "%";
    try { localStorage.setItem("textZoom", steps[k]); } catch (e) {}
    window.dispatchEvent(new Event("resize")); };
  document.getElementById("zoomIn").onclick = () => { k = Math.min(steps.length - 1, k + 1); apply(); };
  document.getElementById("zoomOut").onclick = () => { k = Math.max(0, k - 1); apply(); };
  apply();
});
