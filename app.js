/* ============================================================
   KALKULATOR INTERPOLASI NUMERIK
   Metode: Lanjar (Linear), Kuadratik, Kubik
   Pendekatan: Newton Divided Difference (untuk Kuadratik & Kubik)
   ============================================================ */

const METHOD_CONFIG = {
  linear:    { label: "Lanjar",    min: 2, fixed: false, hint: "Minimal 2 titik data diperlukan untuk metode ini. Anda dapat menambah titik lagi." },
  quadratic: { label: "Kuadratik", min: 3, fixed: true,  hint: "Metode ini membutuhkan tepat 3 titik data (parabola melalui 3 titik)." },
  cubic:     { label: "Kubik",     min: 4, fixed: true,  hint: "Metode ini membutuhkan tepat 4 titik data (polinomial derajat 3)." },
};

const DEFAULT_POINTS = {
  linear:    [ {x:2000, y:100}, {x:2005, y:120}, {x:2010, y:145}, {x:2020, y:210} ],
  quadratic: [ {x:2000, y:100}, {x:2005, y:120}, {x:2010, y:145} ],
  cubic:     [ {x:2000, y:100}, {x:2005, y:120}, {x:2010, y:145}, {x:2020, y:210} ],
};

let state = {
  method: "linear",
  points: DEFAULT_POINTS.linear.map(p => ({...p})),
  xQuery: 2015,
  lastChart: null,
};

// ---------------- DOM refs ----------------
const methodSelectEl = document.getElementById("methodSelect");
const methodHintEl   = document.getElementById("methodHint");
const pointsContainer = document.getElementById("pointsContainer");
const addPointBtn = document.getElementById("addPointBtn");
const xQueryInput = document.getElementById("xQuery");
const calcBtn = document.getElementById("calcBtn");
const resetBtn = document.getElementById("resetBtn");
const errorBox = document.getElementById("errorBox");
const resultSection = document.getElementById("resultSection");
const resultLabel = document.getElementById("resultLabel");
const resultValue = document.getElementById("resultValue");
const resultEq = document.getElementById("resultEq");
const ddCard = document.getElementById("ddCard");
const ddTable = document.getElementById("ddTable");
const stepsList = document.getElementById("stepsList");
const chartCanvas = document.getElementById("chart");

// ---------------- helpers ----------------
const fmt = (v, d = 4) => {
  if (!isFinite(v)) return "—";
  let s = v.toFixed(d);
  // trim trailing zeros but keep at least 1 decimal if needed
  s = s.replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'');
  return s;
};
const signTerm = (coef, expr) => {
  if (coef === undefined) return "";
  const sign = coef < 0 ? "-" : "+";
  return ` ${sign} ${fmt(Math.abs(coef))}${expr}`;
};

function setError(msg){
  if (!msg){ errorBox.hidden = true; errorBox.textContent = ""; return; }
  errorBox.hidden = false;
  errorBox.textContent = msg;
  resultSection.hidden = true;
}

// ---------------- rendering: points rows ----------------
function renderPointsRows(){
  pointsContainer.innerHTML = "";
  const cfg = METHOD_CONFIG[state.method];

  state.points.forEach((pt, i) => {
    const row = document.createElement("div");
    row.className = "point-row";

    const idx = document.createElement("div");
    idx.className = "point-index";
    idx.textContent = (i+1) + ".";

    const xField = makeField(`x${i+1}`, pt.x, (val) => { state.points[i].x = val; });
    const yField = makeField(`y${i+1} = f(x${i+1})`, pt.y, (val) => { state.points[i].y = val; });

    const removeBtn = document.createElement("button");
    removeBtn.className = "point-remove";
    removeBtn.innerHTML = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>`;
    removeBtn.title = "Hapus titik ini";
    const canRemove = !cfg.fixed && state.points.length > cfg.min;
    removeBtn.disabled = !canRemove;
    removeBtn.addEventListener("click", () => {
      state.points.splice(i, 1);
      renderPointsRows();
    });

    row.appendChild(idx);
    row.appendChild(xField);
    row.appendChild(yField);
    row.appendChild(removeBtn);
    pointsContainer.appendChild(row);
  });

  addPointBtn.disabled = cfg.fixed;
}

function makeField(labelText, value, onChange){
  const wrap = document.createElement("div");
  wrap.className = "field";
  const input = document.createElement("input");
  input.type = "number";
  input.step = "any";
  input.value = value;
  input.placeholder = " ";
  const label = document.createElement("label");
  label.textContent = labelText;
  input.addEventListener("input", () => onChange(parseFloat(input.value)));
  wrap.appendChild(input);
  wrap.appendChild(label);
  return wrap;
}

function applyMethod(method){
  state.method = method;
  const cfg = METHOD_CONFIG[method];
  methodHintEl.textContent = cfg.hint;

  document.querySelectorAll(".seg-btn").forEach(btn => {
    const active = btn.dataset.method === method;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });

  // adjust point count to method requirements
  if (cfg.fixed){
    state.points = DEFAULT_POINTS[method].map(p => ({...p}));
  } else {
    if (state.points.length < cfg.min){
      state.points = DEFAULT_POINTS[method].map(p => ({...p}));
    }
  }
  renderPointsRows();
  resultSection.hidden = true;
  setError(null);
}

methodSelectEl.addEventListener("click", (e) => {
  const btn = e.target.closest(".seg-btn");
  if (!btn) return;
  applyMethod(btn.dataset.method);
});

addPointBtn.addEventListener("click", () => {
  const cfg = METHOD_CONFIG[state.method];
  if (cfg.fixed) return;
  const lastX = state.points[state.points.length-1]?.x ?? 0;
  state.points.push({ x: lastX + 1, y: 0 });
  renderPointsRows();
});

xQueryInput.addEventListener("input", () => {
  state.xQuery = parseFloat(xQueryInput.value);
});

resetBtn.addEventListener("click", () => {
  state = {
    method: "linear",
    points: DEFAULT_POINTS.linear.map(p => ({...p})),
    xQuery: 2015,
    lastChart: null,
  };
  xQueryInput.value = 2015;
  applyMethod("linear");
});

// ============================================================
// NUMERICAL METHODS
// ============================================================

/** Interpolasi Lanjar: cari interval yang memuat xQuery lalu garis lurus */
function linearInterpolate(points, xq){
  const pts = [...points].sort((a,b) => a.x - b.x);
  let idx = -1;
  for (let i = 0; i < pts.length - 1; i++){
    if (xq >= pts[i].x && xq <= pts[i+1].x){ idx = i; break; }
  }
  if (idx === -1){
    throw new Error("xQuery di luar rentang data. Masukkan nilai antara " + fmt(pts[0].x) + " dan " + fmt(pts[pts.length-1].x) + ".");
  }
  const x0 = pts[idx].x, y0 = pts[idx].y;
  const x1 = pts[idx+1].x, y1 = pts[idx+1].y;
  const h = x1 - x0;
  const t = (xq - x0) / h;
  const result = y0 + t * (y1 - y0);

  const steps = [
    { title: "Cari interval yang memuat xQuery", code:
      `x[${idx}] = ${fmt(x0)}  ≤  xQuery = ${fmt(xq)}  ≤  x[${idx+1}] = ${fmt(x1)}\n→ interval ditemukan pada indeks ${idx}` },
    { title: "Hitung h (jarak antar titik)", code: `h = x1 − x0 = ${fmt(x1)} − ${fmt(x0)} = ${fmt(h)}` },
    { title: "Hitung parameter t", code: `t = (xQuery − x0) / h = (${fmt(xq)} − ${fmt(x0)}) / ${fmt(h)} = ${fmt(t)}` },
    { title: "Hitung nilai interpolasi P(xQuery)", code:
      `P(xQuery) = y0 + t × (y1 − y0)\n= ${fmt(y0)} + ${fmt(t)} × (${fmt(y1)} − ${fmt(y0)})\n= ${fmt(result)}` },
  ];

  const equation = `P(x) = ${fmt(y0)} + [(${fmt(y1)} − ${fmt(y0)}) / (${fmt(x1)} − ${fmt(x0)})] × (x − ${fmt(x0)})`;

  return { result, steps, equation, usedPoints: [pts[idx], pts[idx+1]], ddTable: null };
}

/** Bangun tabel Newton Divided Difference untuk n titik */
function buildDividedDifferenceTable(points){
  const pts = [...points].sort((a,b) => a.x - b.x);
  const n = pts.length;
  const x = pts.map(p => p.x);
  const dd = Array.from({length:n}, () => new Array(n).fill(undefined));
  for (let i = 0; i < n; i++) dd[i][0] = pts[i].y;
  for (let j = 1; j < n; j++){
    for (let i = 0; i < n - j; i++){
      dd[i][j] = (dd[i+1][j-1] - dd[i][j-1]) / (x[i+j] - x[i]);
    }
  }
  return { pts, x, dd, n };
}

/** Evaluasi polinomial Newton pada xQuery, mengembalikan hasil + rincian suku */
function evaluateNewton(pts, x, dd, xq){
  const n = pts.length;
  let result = dd[0][0];
  let product = 1;
  const terms = [ { coef: dd[0][0], factors: [] } ];
  for (let i = 1; i < n; i++){
    product *= (xq - x[i-1]);
    result += dd[0][i] * product;
    terms.push({ coef: dd[0][i], factors: x.slice(0, i) });
  }
  return { result, terms };
}

function quadraticInterpolate(points, xq){
  const { pts, x, dd, n } = buildDividedDifferenceTable(points);
  const y = pts.map(p => p.y);
  const f01  = dd[0][1];
  const f12  = dd[1][1];
  const f012 = dd[0][2];

  const { result } = evaluateNewton(pts, x, dd, xq);

  const steps = [
    { title: "Hitung beda terbagi orde-1", code:
      `f[x0,x1] = (y1 − y0)/(x1 − x0) = (${fmt(y[1])} − ${fmt(y[0])}) / (${fmt(x[1])} − ${fmt(x[0])}) = ${fmt(f01)}\n` +
      `f[x1,x2] = (y2 − y1)/(x2 − x1) = (${fmt(y[2])} − ${fmt(y[1])}) / (${fmt(x[2])} − ${fmt(x[1])}) = ${fmt(f12)}` },
    { title: "Hitung beda terbagi orde-2", code:
      `f[x0,x1,x2] = (f[x1,x2] − f[x0,x1]) / (x2 − x0)\n= (${fmt(f12)} − ${fmt(f01)}) / (${fmt(x[2])} − ${fmt(x[0])}) = ${fmt(f012)}` },
    { title: "Evaluasi polinomial Newton derajat 2", code:
      `P(xQuery) = y0 + f01(xQuery−x0) + f012(xQuery−x0)(xQuery−x1)\n` +
      `= ${fmt(y[0])} + ${fmt(f01)}×(${fmt(xq)}−${fmt(x[0])}) + ${fmt(f012)}×(${fmt(xq)}−${fmt(x[0])})×(${fmt(xq)}−${fmt(x[1])})\n` +
      `= ${fmt(result)}` },
  ];

  const equation = `P(x) = ${fmt(y[0])}${signTerm(f01, `(x−${fmt(x[0])})`)}${signTerm(f012, `(x−${fmt(x[0])})(x−${fmt(x[1])})`)}`;

  return { result, steps, equation, usedPoints: pts, ddTable: { x, dd, n } };
}

function cubicInterpolate(points, xq){
  const { pts, x, dd, n } = buildDividedDifferenceTable(points);
  const y = pts.map(p => p.y);

  const f01 = dd[0][1], f12 = dd[1][1], f23 = dd[2][1];
  const f012 = dd[0][2], f123 = dd[1][2];
  const f0123 = dd[0][3];

  const { result } = evaluateNewton(pts, x, dd, xq);

  const steps = [
    { title: "Beda terbagi orde-1", code:
      `f[x0,x1] = (${fmt(y[1])}−${fmt(y[0])})/(${fmt(x[1])}−${fmt(x[0])}) = ${fmt(f01)}\n` +
      `f[x1,x2] = (${fmt(y[2])}−${fmt(y[1])})/(${fmt(x[2])}−${fmt(x[1])}) = ${fmt(f12)}\n` +
      `f[x2,x3] = (${fmt(y[3])}−${fmt(y[2])})/(${fmt(x[3])}−${fmt(x[2])}) = ${fmt(f23)}` },
    { title: "Beda terbagi orde-2", code:
      `f[x0,x1,x2] = (${fmt(f12)}−${fmt(f01)})/(${fmt(x[2])}−${fmt(x[0])}) = ${fmt(f012)}\n` +
      `f[x1,x2,x3] = (${fmt(f23)}−${fmt(f12)})/(${fmt(x[3])}−${fmt(x[1])}) = ${fmt(f123)}` },
    { title: "Beda terbagi orde-3", code:
      `f[x0,x1,x2,x3] = (${fmt(f123)}−${fmt(f012)})/(${fmt(x[3])}−${fmt(x[0])}) = ${fmt(f0123)}` },
    { title: "Evaluasi polinomial Newton derajat 3", code:
      `P(xQuery) = y0 + f01(xQuery−x0) + f012(xQuery−x0)(xQuery−x1) + f0123(xQuery−x0)(xQuery−x1)(xQuery−x2)\n` +
      `= ${fmt(y[0])} + ${fmt(f01)}×(${fmt(xq)}−${fmt(x[0])}) + ${fmt(f012)}×(${fmt(xq)}−${fmt(x[0])})(${fmt(xq)}−${fmt(x[1])}) + ${fmt(f0123)}×(${fmt(xq)}−${fmt(x[0])})(${fmt(xq)}−${fmt(x[1])})(${fmt(xq)}−${fmt(x[2])})\n` +
      `= ${fmt(result)}` },
  ];

  const equation = `P(x) = ${fmt(y[0])}${signTerm(f01, `(x−${fmt(x[0])})`)}${signTerm(f012, `(x−${fmt(x[0])})(x−${fmt(x[1])})`)}${signTerm(f0123, `(x−${fmt(x[0])})(x−${fmt(x[1])})(x−${fmt(x[2])})`)}`;

  return { result, steps, equation, usedPoints: pts, ddTable: { x, dd, n } };
}

/** evaluasi polinomial newton pada sembarang x, untuk keperluan gambar kurva */
function evalPolyAt(x, dd, xq){
  const n = x.length;
  let result = dd[0][0];
  let product = 1;
  for (let i = 1; i < n; i++){
    product *= (xq - x[i-1]);
    result += dd[0][i] * product;
  }
  return result;
}

// ============================================================
// VALIDATION
// ============================================================
function validateInputs(){
  const cfg = METHOD_CONFIG[state.method];
  for (const p of state.points){
    if (isNaN(p.x) || isNaN(p.y)) return "Semua nilai x dan y harus berupa angka yang valid.";
  }
  const xs = state.points.map(p => p.x);
  const uniqueXs = new Set(xs.map(v => v.toFixed(9)));
  if (uniqueXs.size !== xs.length) return "Nilai x pada setiap titik harus berbeda (unik).";
  if (state.points.length < cfg.min) return `Metode ${cfg.label} membutuhkan minimal ${cfg.min} titik data.`;
  if (isNaN(state.xQuery)) return "Nilai xQuery harus berupa angka yang valid.";
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  if (state.xQuery < minX || state.xQuery > maxX) return `Nilai xQuery harus berada dalam rentang [${fmt(minX)}, ${fmt(maxX)}].`;
  return null;
}

// ============================================================
// RENDERING RESULTS
// ============================================================
function renderDDTable(ddInfo){
  if (!ddInfo){ ddCard.hidden = true; return; }
  ddCard.hidden = false;
  const { x, dd, n } = ddInfo;

  let html = "<thead><tr><th>i</th><th>x<sub>i</sub></th><th>f[x<sub>i</sub>]</th>";
  for (let j = 2; j < n; j++) html += `<th>Orde-${j}</th>`;
  html += "</tr></thead><tbody>";
  for (let i = 0; i < n; i++){
    html += `<tr><td class="xcol">${i}</td><td class="xcol">${fmt(x[i])}</td>`;
    for (let j = 0; j < n; j++){
      if (j >= n - i){ html += `<td class="empty">—</td>`; continue; }
      const v = dd[i][j];
      html += `<td>${v === undefined ? '<span class="empty">—</span>' : fmt(v)}</td>`;
    }
    html += "</tr>";
  }
  html += "</tbody>";
  ddTable.innerHTML = html;
}

function renderSteps(steps){
  stepsList.innerHTML = "";
  steps.forEach(s => {
    const li = document.createElement("li");
    li.innerHTML = `${s.title}<code>${escapeHtml(s.code)}</code>`;
    stepsList.appendChild(li);
  });
}

function escapeHtml(str){
  return str.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}

/* ---------- Grafik digambar manual di <canvas>, tanpa library eksternal ----------
   sehingga aplikasi tetap berfungsi penuh secara offline / tanpa koneksi internet. */

function computeCurve(usedPoints, method, ddInfo){
  const pts = [...usedPoints].sort((a,b) => a.x - b.x);
  const minX = pts[0].x, maxX = pts[pts.length-1].x;
  const span = maxX - minX || 1;
  const domain = { min: minX - span * 0.08, max: maxX + span * 0.08 };

  const curve = [];
  const SAMPLES = 160;
  for (let i = 0; i <= SAMPLES; i++){
    const xv = domain.min + (i / SAMPLES) * (domain.max - domain.min);
    let yv;
    if (method === "linear"){
      const cx = Math.min(Math.max(xv, minX), maxX);
      let idx = 0;
      for (let k = 0; k < pts.length - 1; k++){
        if (cx >= pts[k].x && cx <= pts[k+1].x){ idx = k; break; }
      }
      const x0 = pts[idx].x, y0 = pts[idx].y, x1 = pts[idx+1].x, y1 = pts[idx+1].y;
      const t = (cx - x0) / (x1 - x0);
      yv = y0 + t * (y1 - y0);
      if (xv < minX || xv > maxX) yv = null;
    } else {
      yv = evalPolyAt(ddInfo.x, ddInfo.dd, xv);
    }
    curve.push({ x: xv, y: yv });
  }
  return { pts, curve, domain, minX, maxX };
}

function niceStep(range, targetTicks){
  const raw = range / targetTicks;
  const mag = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  const norm = raw / mag;
  let step;
  if (norm < 1.5) step = 1;
  else if (norm < 3) step = 2;
  else if (norm < 7) step = 5;
  else step = 10;
  return step * mag;
}

function drawChart(canvas, chartData, xq, resultValueNum){
  const { pts, curve, domain } = chartData;
  const parent = canvas.parentElement;
  const cssW = parent.clientWidth;
  const cssH = parent.clientHeight;
  const dpr = window.devicePixelRatio || 1;

  canvas.width = Math.max(1, Math.round(cssW * dpr));
  canvas.height = Math.max(1, Math.round(cssH * dpr));
  canvas.style.width = cssW + "px";
  canvas.style.height = cssH + "px";
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  // ---- padding / plot area ----
  const pad = { left: 58, right: 22, top: 22, bottom: 44 };
  const plotW = cssW - pad.left - pad.right;
  const plotH = cssH - pad.top - pad.bottom;
  if (plotW <= 10 || plotH <= 10) return;

  // ---- y range ----
  const yValues = curve.filter(p => p.y !== null).map(p => p.y).concat(pts.map(p => p.y)).concat([resultValueNum]);
  let yMin = Math.min(...yValues), yMax = Math.max(...yValues);
  if (yMin === yMax){ yMin -= 1; yMax += 1; }
  const yPad = (yMax - yMin) * 0.12;
  yMin -= yPad; yMax += yPad;

  const xMin = domain.min, xMax = domain.max;

  const xToPx = (x) => pad.left + ((x - xMin) / (xMax - xMin)) * plotW;
  const yToPx = (y) => pad.top + plotH - ((y - yMin) / (yMax - yMin)) * plotH;

  // ---- grid + axis ticks ----
  ctx.font = "11px Inter, sans-serif";
  ctx.fillStyle = "#8A93A3";
  ctx.strokeStyle = "#EEF1F6";
  ctx.lineWidth = 1;

  const xStep = niceStep(xMax - xMin, 6);
  const xStart = Math.ceil(xMin / xStep) * xStep;
  for (let xv = xStart; xv <= xMax; xv += xStep){
    const px = xToPx(xv);
    ctx.beginPath();
    ctx.moveTo(px, pad.top);
    ctx.lineTo(px, pad.top + plotH);
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(fmt(xv, 2), px, pad.top + plotH + 8);
  }

  const yStep = niceStep(yMax - yMin, 5);
  const yStart = Math.ceil(yMin / yStep) * yStep;
  for (let yv = yStart; yv <= yMax; yv += yStep){
    const py = yToPx(yv);
    ctx.beginPath();
    ctx.moveTo(pad.left, py);
    ctx.lineTo(pad.left + plotW, py);
    ctx.stroke();
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(fmt(yv, 2), pad.left - 8, py);
  }

  // ---- axis lines ----
  ctx.strokeStyle = "#C9D0DC";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(pad.left, pad.top);
  ctx.lineTo(pad.left, pad.top + plotH);
  ctx.lineTo(pad.left + plotW, pad.top + plotH);
  ctx.stroke();

  // ---- axis labels ----
  ctx.fillStyle = "#6B7686";
  ctx.font = "600 11px Inter, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("x", pad.left + plotW - 6, pad.top + plotH + 34);
  ctx.save();
  ctx.translate(14, pad.top + 10);
  ctx.rotate(-Math.PI/2);
  ctx.textAlign = "left";
  ctx.fillText("y = f(x)", 0, 0);
  ctx.restore();

  // ---- interpolation curve ----
  ctx.beginPath();
  let started = false;
  curve.forEach(p => {
    if (p.y === null){ started = false; return; }
    const px = xToPx(p.x), py = yToPx(p.y);
    if (!started){ ctx.moveTo(px, py); started = true; }
    else ctx.lineTo(px, py);
  });
  ctx.strokeStyle = "#2F6FED";
  ctx.lineWidth = 2.5;
  ctx.lineJoin = "round";
  ctx.stroke();

  // ---- data points ----
  pts.forEach(p => {
    const px = xToPx(p.x), py = yToPx(p.y);
    ctx.beginPath();
    ctx.arc(px, py, 5.5, 0, Math.PI*2);
    ctx.fillStyle = "#10254A";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#fff";
    ctx.stroke();
  });

  // ---- dashed guide lines to xQuery point ----
  const qx = xToPx(xq), qy = yToPx(resultValueNum);
  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = "#158A5F";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(qx, pad.top + plotH);
  ctx.lineTo(qx, qy);
  ctx.lineTo(pad.left, qy);
  ctx.stroke();
  ctx.restore();

  // ---- xQuery marker (diamond) ----
  ctx.save();
  ctx.translate(qx, qy);
  ctx.rotate(Math.PI/4);
  ctx.fillStyle = "#158A5F";
  ctx.fillRect(-6, -6, 12, 12);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#fff";
  ctx.strokeRect(-6, -6, 12, 12);
  ctx.restore();

  // ---- legend ----
  const legendY = 14;
  let lx = pad.left;
  const legendItem = (color, label, shape) => {
    if (shape === "line"){
      ctx.strokeStyle = color; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(lx, legendY); ctx.lineTo(lx + 18, legendY); ctx.stroke();
      lx += 24;
    } else if (shape === "circle"){
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(lx + 6, legendY, 5, 0, Math.PI*2); ctx.fill();
      lx += 18;
    } else {
      ctx.save(); ctx.translate(lx+6, legendY); ctx.rotate(Math.PI/4);
      ctx.fillStyle = color; ctx.fillRect(-5,-5,10,10); ctx.restore();
      lx += 18;
    }
    ctx.fillStyle = "#4B5563";
    ctx.font = "500 12px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(label, lx, legendY);
    lx += ctx.measureText(label).width + 20;
  };
  legendItem("#2F6FED", "Kurva interpolasi", "line");
  legendItem("#10254A", "Titik data", "circle");
  legendItem("#158A5F", "xQuery", "diamond");
}

function renderChart(usedPoints, method, xq, resultValueNum, ddInfo){
  const chartData = computeCurve(usedPoints, method, ddInfo);
  state.lastChart = { chartData, xq, resultValueNum };
  drawChart(chartCanvas, chartData, xq, resultValueNum);
}

// gambar ulang grafik saat jendela di-resize, supaya tetap tajam & pas ukurannya
window.addEventListener("resize", () => {
  if (state.lastChart){
    drawChart(chartCanvas, state.lastChart.chartData, state.lastChart.xq, state.lastChart.resultValueNum);
  }
});

function runCalculation(){
  const errMsg = validateInputs();
  if (errMsg){ setError(errMsg); return; }
  setError(null);

  let out;
  try {
    if (state.method === "linear") out = linearInterpolate(state.points, state.xQuery);
    else if (state.method === "quadratic") out = quadraticInterpolate(state.points, state.xQuery);
    else out = cubicInterpolate(state.points, state.xQuery);
  } catch (e){
    setError(e.message);
    return;
  }

  resultSection.hidden = false;
  resultLabel.textContent = `Hasil Interpolasi ${METHOD_CONFIG[state.method].label} — P(${fmt(state.xQuery)})`;
  resultValue.textContent = fmt(out.result);
  resultEq.textContent = out.equation;

  renderDDTable(out.ddTable);
  renderSteps(out.steps);

  // beri jeda satu frame supaya browser selesai menampilkan (unhide) resultSection
  // dan ukuran canvas sudah benar sebelum Chart.js dibuat, mencegah grafik kosong/tidak muncul
  requestAnimationFrame(() => {
    renderChart(out.usedPoints, state.method, state.xQuery, out.result, out.ddTable);
  });

  resultSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

calcBtn.addEventListener("click", runCalculation);

// ---------------- init ----------------
applyMethod("linear");
xQueryInput.value = state.xQuery;
