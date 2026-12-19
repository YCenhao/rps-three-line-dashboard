"use strict";

const $ = id => document.getElementById(id);
const state = { data: null, scope: "all", view: "table", symbol: null, request: 0 };
const scopeNames = { all: "全部在池", in: "新进池", out: "退出池" };
const levels = ["未达标", "一线红", "双线红", "三线红"];

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function formatChange(change) {
  return `${change > 0 ? "+" : ""}${change.toFixed(2)}%`;
}

function tone(change) {
  return change > 0 ? "up" : change < 0 ? "down" : "";
}

function poolStatus(row) {
  return row.after < 3 ? "out" : row.before < 3 ? "in" : "all";
}

function transition(row) {
  return `${levels[row.before]} → ${levels[row.after]}`;
}

function securityButton(row) {
  const button = node("button", "name-button", row.name);
  button.type = "button";
  button.dataset.symbol = row.symbol;
  button.append(node("span", "symbol", row.symbol));
  return button;
}

function graph(row, mini = false) {
  const canvas = node("canvas", mini ? "spark" : "candles");
  canvas.dataset.chart = row.symbol;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", `${row.name}近${row.chart.length}个交易日日线`);
  return canvas;
}

function datesFor(row) {
  const labels = node("div", "chart-caption");
  labels.append(node("span", "", row.chart[0]?.[0]), node("span", "", row.chart.at(-1)?.[0]));
  return labels;
}

function scores(row) {
  const strip = node("div", "score-list");
  row.rps.forEach((value, index) => {
    const mark = node("span", value >= state.data.threshold ? "score rule-value hot" : "score rule-value",
      `${state.data.periods[index]} 日 ${value.toFixed(1)}`);
    strip.append(mark);
  });
  return strip;
}

function securityHeading(row, button) {
  const header = node("div", "detail-security");
  const name = button ? securityButton(row) : node("h3", "", row.name);
  if (!button) name.append(node("span", "symbol", row.symbol));
  const price = node("div", "detail-price", row.price.toFixed(2));
  price.append(node("div", tone(row.change), formatChange(row.change)));
  header.append(name, price);
  return header;
}

function wrapTable(rows) {
  const wrap = node("div", "scroller");
  const table = node("table");
  const head = table.createTHead().insertRow();
  for (const label of ["名称 / 代码", "日线走势", "策略变化", "收盘价", "涨跌幅", ...state.data.periods.map(n => `RPS ${n}日`)]) {
    head.append(node("th", "", label));
  }
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    tr.dataset.row = row.symbol;
    tr.classList.toggle("selected", row.symbol === state.symbol);
    tr.insertCell().append(securityButton(row));
    tr.insertCell().append(graph(row, true));
    tr.insertCell().append(node("span", `badge ${poolStatus(row)}`, transition(row)));
    tr.insertCell().textContent = row.price.toFixed(2);
    const change = tr.insertCell();
    change.className = tone(row.change);
    change.textContent = formatChange(row.change);
    for (const value of row.rps) {
      const cell = tr.insertCell();
      cell.append(node("span", value >= state.data.threshold ? "rule-value hot" : "rule-value", value.toFixed(1)));
    }
  }
  wrap.append(table);
  return wrap;
}

function grid(rows) {
  const cards = node("div", "grid");
  for (const row of rows) {
    const card = node("article", `grid-card${row.symbol === state.symbol ? " selected" : ""}`);
    card.dataset.row = row.symbol;
    card.append(securityHeading(row, true), graph(row), datesFor(row), scores(row),
      node("span", `badge ${poolStatus(row)}`, transition(row)));
    cards.append(card);
  }
  return cards;
}

function visibleRows() {
  const search = $("search").value.trim().toLowerCase();
  const sort = $("sort").value;
  return (state.data?.rows ?? []).filter(row => {
    if (state.scope === "all" && row.after !== 3) return false;
    if (state.scope !== "all" && poolStatus(row) !== state.scope) return false;
    if ($("new-high").checked && !row.high) return false;
    if ($("vcp").checked && !row.vcp) return false;
    return row.name.toLowerCase().includes(search) || row.symbol.toLowerCase().includes(search);
  }).sort((a, b) => {
    if (sort === "asc") return a.change - b.change;
    if (sort === "rps") return b.rps.reduce((total, v) => total + v, 0) - a.rps.reduce((total, v) => total + v, 0);
    return b.change - a.change;
  });
}

function renderDetail(row) {
  const detail = $("detail-body");
  if (!row) {
    detail.replaceChildren(node("p", "empty-detail", "当前筛选没有可查看的股票。"));
    return;
  }
  const flags = [row.high && "252 日新高", row.vcp && "VCP 候选"].filter(Boolean);
  detail.replaceChildren(securityHeading(row, false), graph(row), datesFor(row), scores(row),
    node("span", `badge ${poolStatus(row)}`, transition(row)));
  if (flags.length) detail.append(node("p", "flags", flags.join(" · ")));
}

function paint() {
  const bySymbol = new Map((state.data?.rows ?? []).map(row => [row.symbol, row]));
  for (const canvas of document.querySelectorAll("canvas[data-chart]")) {
    const row = bySymbol.get(canvas.dataset.chart);
    if (row) draw(canvas, row.chart, canvas.classList.contains("spark"), row.change);
  }
}

function draw(canvas, bars, mini, change) {
  if (!bars.length) return;
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  const prices = bars.flatMap(bar => mini ? [bar[4]] : [bar[2], bar[3]]);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const range = high - low || 1;
  const top = mini ? 3 : 8;
  const y = value => top + (height - 2 * top) * (1 - (value - low) / range);
  ctx.lineWidth = 1;
  if (mini) {
    ctx.beginPath();
    ctx.strokeStyle = change < 0 ? "#27745b" : "#ac4c3c";
    ctx.lineWidth = 1.6;
    bars.forEach((bar, index) => {
      const x = 1 + index * (width - 2) / Math.max(1, bars.length - 1);
      if (index === 0) ctx.moveTo(x, y(bar[4]));
      else ctx.lineTo(x, y(bar[4]));
    });
    ctx.stroke();
    return;
  }
  ctx.strokeStyle = "#e4eadf";
  for (let line = 0; line < 4; line++) {
    const at = top + line * (height - 2 * top) / 3;
    ctx.beginPath();
    ctx.moveTo(0, at);
    ctx.lineTo(width, at);
    ctx.stroke();
  }
  const step = width / bars.length;
  const body = Math.max(2, Math.min(8, step * .67));
  bars.forEach(([, open, highPrice, lowPrice, close], index) => {
    const x = (index + .5) * step;
    ctx.strokeStyle = ctx.fillStyle = close >= open ? "#b44c38" : "#317a61";
    ctx.beginPath();
    ctx.moveTo(x, y(highPrice));
    ctx.lineTo(x, y(lowPrice));
    ctx.stroke();
    ctx.fillRect(x - body / 2, Math.min(y(open), y(close)), body, Math.max(1, Math.abs(y(open) - y(close))));
  });
}

function renderRows() {
  if (!state.data) return;
  const rows = visibleRows();
  $("list-title").textContent = scopeNames[state.scope];
  $("result-count").textContent = state.data.session ? `${rows.length} 只 · 收盘复盘` : "尚无收盘数据";
  const results = $("results");
  results.setAttribute("aria-busy", state.data.status === "loading");
  const row = rows.find(item => item.symbol === state.symbol) ?? rows[0];
  state.symbol = row?.symbol ?? null;
  results.replaceChildren(rows.length
    ? (state.view === "grid" ? grid(rows) : wrapTable(rows))
    : node("p", "empty", state.data.session ? "没有符合当前筛选的股票。" : (state.data.message ?? "暂无复盘数据。")));
  renderDetail(row);
  requestAnimationFrame(paint);
}

function renderSummary() {
  const data = state.data;
  $("provider").textContent = data.source;
  $("provider").classList.toggle("demo", data.demo);
  $("rule").textContent = `${data.periods.join(" / ")} 个交易日 RPS 均达到 ${data.threshold} 分`;
  const dates = data.dates.length ? data.dates.map(date => new Option(date, date, false, date === data.session))
    : [new Option("暂无可用日期", "")];
  $("date").replaceChildren(...dates);
  $("date").disabled = !data.dates.length;
  $("baseline").textContent = data.baseline ? `对比 ${data.baseline} 收盘` : "对比上一交易日收盘";
  const notice = $("notice");
  notice.hidden = !data.message;
  notice.textContent = data.message ?? "";
  $("count-all").textContent = data.session ? data.rows.filter(row => row.after === 3).length : "—";
  $("count-in").textContent = data.session ? data.rows.filter(row => poolStatus(row) === "in").length : "—";
  $("count-out").textContent = data.session ? data.rows.filter(row => poolStatus(row) === "out").length : "—";
  $("count-eligible").textContent = data.session ? data.eligible : "—";
  $("coverage-detail").textContent = `候选池 ${data.universe} 只`;
  $("footnote").textContent = data.demo ? "合成日线演示 · 股票池内排名 · 上海时区" : "前复权日线 · 股票池内排名 · 上海时区";
  renderRows();
}

async function load(day = "") {
  const requested = ++state.request;
  try {
    const response = await fetch(day ? `/api/pool?day=${encodeURIComponent(day)}` : "/api/pool", { cache: "no-store" });
    if (!response.ok) throw new Error("无法读取复盘数据");
    const payload = await response.json();
    if (state.request !== requested) return;
    state.data = payload;
    renderSummary();
    if (payload.status === "loading") {
      setTimeout(() => { if (state.request === requested) load(day); }, 3500);
    }
  } catch (error) {
    if (state.request !== requested) return;
    $("notice").hidden = false;
    $("notice").textContent = "无法读取复盘数据，请刷新页面后重试。";
    $("results").setAttribute("aria-busy", "false");
    if (!state.data) $("result-count").textContent = "加载失败";
  }
}

document.querySelectorAll("[data-scope]").forEach(button => button.addEventListener("click", () => {
  state.scope = button.dataset.scope;
  document.querySelectorAll("[data-scope]").forEach(item => item.setAttribute("aria-pressed", item === button));
  renderRows();
}));

document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click", () => {
  state.view = button.dataset.view;
  document.querySelectorAll("[data-view]").forEach(item => item.setAttribute("aria-pressed", item === button));
  renderRows();
}));

$("results").addEventListener("click", event => {
  const button = event.target.closest("button[data-symbol]");
  if (!button) return;
  state.symbol = button.dataset.symbol;
  $("results").querySelectorAll("[data-row]").forEach(item => item.classList.toggle("selected", item.dataset.row === state.symbol));
  renderDetail(state.data.rows.find(row => row.symbol === state.symbol));
  requestAnimationFrame(paint);
});

$("date").addEventListener("change", event => load(event.target.value));
$("search").addEventListener("input", renderRows);
for (const id of ["new-high", "vcp", "sort"]) $(id).addEventListener("change", renderRows);
window.addEventListener("resize", () => requestAnimationFrame(paint));
load();
