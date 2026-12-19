"use strict";

const filters = Array.from(document.querySelectorAll("[data-filter]"));
const rows = Array.from(document.querySelectorAll("[data-flow]"));
const title = document.getElementById("scope-title");
const counter = document.getElementById("result-count");
const table = document.getElementById("table-wrap");
const empty = document.getElementById("pool-empty");
const search = document.getElementById("search");
let selected = filters[0];

function render() {
  const { filter, title: label, count } = selected.dataset;
  const term = search.value.trim().toLowerCase();
  let matched = 0;
  for (const row of rows) {
    const inGroup = filter === "all" ? row.dataset.flow !== "out" : row.dataset.flow === filter;
    row.hidden = !inGroup || !row.dataset.search.toLowerCase().includes(term);
    if (!row.hidden) matched += 1;
  }
  title.textContent = label;
  counter.textContent = term ? `${matched} / ${count} 只` : `${matched} 只`;
  empty.textContent = term && Number(count) > 0 ? "本组没有与搜索匹配的股票。"
    : filter === "all" ? "本交易日没有符合条件的股票。" : `本交易日无${label}股票。`;
  table.hidden = matched === 0;
  empty.hidden = matched !== 0;
}

for (const button of filters) {
  button.addEventListener("click", () => {
    selected = button;
    for (const control of filters) control.setAttribute("aria-pressed", String(control === button));
    render();
  });
}
search.addEventListener("input", render);
