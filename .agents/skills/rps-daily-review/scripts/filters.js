"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const groups = [...document.querySelectorAll("[data-filter]")];
  const body = document.querySelector("#table-wrap tbody");
  const search = $("search");
  search.placeholder = "名称或代码，可用空格分隔多只";
  const style = document.createElement("style");
  style.textContent = `
  #pool-results #search{width:310px;max-width:65%;font-size:14px}
  .review-tools{display:flex;flex-wrap:wrap;gap:8px;padding:0 20px 14px;align-items:center}
  .review-tools button,.review-tools select,.review-tools input{padding:7px 10px;border:1px solid var(--line);border-radius:7px;background:var(--white);font-size:13px;min-height:36px}
  .review-tools input{width:130px;min-width:0}
  .review-tools button:hover,.review-tools select:hover{border-color:var(--green)}
  .review-tools [aria-pressed=true],#copyCodes{background:var(--green);color:white}
  .review-tools :disabled{opacity:.55;cursor:default}
  #feedback{font-size:12px;color:var(--green)}
  .mark,.sortHead{border:0;background:none;padding:0;color:inherit;font:inherit}
  .mark{width:32px;font-size:21px;color:#65736e;vertical-align:middle}
  .mark[aria-pressed=true]{color:#ad6804}
  #pool-results .symbol{margin-left:32px}
  #table-wrap{max-height:72vh;overflow:auto}
  #table-wrap th{position:sticky;top:0;z-index:2;font-size:12px}
  #table-wrap th[aria-sort]{color:var(--green);background:#e5eee5}
  #table-wrap td:first-child{position:sticky;left:0;background:var(--white);z-index:1}
  #table-wrap th:first-child{left:0;z-index:3}
  #table-wrap tr:hover td{background:#f3f6ed}
  @media(max-width:700px){
    .review-tools{padding:0 12px 12px;gap:6px}
    .review-tools button,.review-tools select{min-height:40px}
    #pool-results .panel-head{flex-wrap:wrap}
    #pool-results #search{width:100%;max-width:100%;font-size:16px}
    #table-wrap{max-height:none;overflow:visible}
    #table-wrap table,#table-wrap tbody{display:block;min-width:0;width:100%}
    #table-wrap thead{display:none}
    #table-wrap tr{display:grid;grid-template-columns:repeat(3,1fr);border-top:1px solid var(--line);padding:10px 8px;align-items:center}
    #table-wrap tr td{position:static;padding:4px 2px;border:0;text-align:center;font-size:13px}
    #table-wrap tr td:first-child{grid-column:span 2;text-align:left}
    #table-wrap tr td:nth-child(3){font-size:11px;white-space:normal}
    #table-wrap td[data-label]:before{content:attr(data-label);display:block;font-size:11px;color:var(--faint);font-weight:400}
  }`;
  document.head.appendChild(style);
  const bar = document.createElement("div");
  bar.className = "review-tools";
  bar.innerHTML = `
    <select id="direction" aria-label="涨跌筛选"><option value="">全部涨跌</option><option value="1">上涨</option><option value="-1">下跌</option><option value="0">平盘</option></select>
    <select id="board" aria-label="市场"><option value="">全部市场</option></select>
    <select id="order" aria-label="排序"><option value="">默认排序</option></select>
    <button id="stars" aria-pressed="false">☆ 只看收藏</button>
    <button id="resetPool">重置</button>
    <button id="copyCodes">复制代码</button>
    <button id="csv">导出 CSV</button>
    <span id="feedback" role="status"></span>`;
  $("table-wrap").before(bar);
  const heads = [...document.querySelectorAll("#table-wrap th")];
  const labels = heads.map(h => h.textContent);
  const order = $("order");
  const key = "rps-three-line:favorites:1";
  let stars = new Set();
  try { stars = new Set(JSON.parse(localStorage.getItem(key) || "[]")); } catch {}
  let group = groups[0], visible = [], favoritesOnly = false;
  const stocks = [...body.rows].map(row => {
    const cells = [...row.cells];
    const symbol = row.querySelector(".symbol").textContent.trim();
    const name = row.querySelector("strong").textContent;
    const values = cells.map(c => c.textContent.trim());
    const mark = document.createElement("button");
    mark.className = "mark";
    mark.setAttribute("aria-label", "收藏" + name);
    cells[0].prepend(mark);
    cells.slice(3).forEach((c,i) => c.dataset.label = labels[i+3]);
    mark.onclick = () => {
      if (stars.has(symbol)) stars.delete(symbol); else stars.add(symbol);
      render(true);
      try { localStorage.setItem(key, JSON.stringify([...stars])); }
      catch { $("feedback").textContent = "浏览器限制存储，收藏仅本次有效"; }
    };
    return {row, symbol, name, mark, values, market:symbol.split(".")[1],
      numbers:values.map(v => parseFloat(v)), text:row.dataset.search.toLowerCase()};
  });
  for (const market of new Set(stocks.map(s => s.market))) {
    $("board").add(new Option(({SH:"沪市",SZ:"深市",BJ:"北交所"})[market] || market, market));
  }
  heads.forEach((head,i) => {
    if (i < 3) return;
    for (const sign of [1,-1]) order.add(new Option(labels[i] + (sign>0?" ↓":" ↑"), String(i*sign)));
    const button = document.createElement("button");
    button.className = "sortHead";
    button.onclick = () => { order.value = String(+order.value === i ? -i : i); render(); };
    head.textContent = "";
    head.appendChild(button);
  });
  function render(keepPosition = false) {
    const scroll = $("table-wrap").scrollTop;
    $("feedback").textContent = "";
    const terms = search.value.toLowerCase().split(/[\s,，、;；]+/).filter(Boolean);
    const direction = $("direction").value, market = $("board").value;
    const sort = +order.value, col = Math.abs(sort);
    const scope = group.dataset.filter;
    visible = stocks.filter(s => {
      const starred = stars.has(s.symbol);
      s.mark.textContent = starred ? "★" : "☆";
      s.mark.setAttribute("aria-pressed", String(starred));
      const flow = s.row.dataset.flow;
      const match = (scope === "all" ? flow !== "out" : flow === scope)
        && (!terms.length || terms.some(t => s.text.includes(t)))
        && (!market || market === s.market)
        && (!direction || Math.sign(s.numbers[4]) === +direction)
        && (!favoritesOnly || starred);
      s.row.hidden = !match;
      return match;
    });
    if (sort) visible.sort((a,b) => Math.sign(sort)*(b.numbers[col]-a.numbers[col]));
    const fragment = document.createDocumentFragment();
    visible.forEach(s => fragment.appendChild(s.row));
    body.appendChild(fragment);
    heads.forEach((h,i) => {
      if (i < 3) return;
      h.removeAttribute("aria-sort");
      if (i === col) h.setAttribute("aria-sort",sort>0?"descending":"ascending");
      h.firstChild.textContent = labels[i] + (i === col ? (sort>0?" ↓":" ↑") : " ↕");
    });
    groups.forEach(g => g.setAttribute("aria-pressed", String(g === group)));
    $("stars").setAttribute("aria-pressed",String(favoritesOnly));
    $("scope-title").textContent = group.dataset.title;
    $("result-count").textContent = visible.length + " / " + group.dataset.count + " 只";
    $("table-wrap").hidden = $("copyCodes").disabled = $("csv").disabled = !visible.length;
    $("pool-empty").hidden = !!visible.length;
    $("pool-empty").textContent = favoritesOnly ? "当前筛选下没有收藏。点击股票旁的 ☆ 可在本浏览器收藏。" : "当前分组没有匹配股票，请重置筛选或切换分组。";
    $("table-wrap").scrollTop = keepPosition === true ? scroll : 0;
  }
  groups.forEach(g => g.onclick = () => { group = g; render(); });
  search.oninput = render;
  [order,$("board"),$("direction")].forEach(el => el.onchange = render);
  $("stars").onclick = () => { favoritesOnly = !favoritesOnly; render(); };
  $("resetPool").onclick = () => {
    search.value = order.value = $("direction").value = $("board").value = "";
    favoritesOnly = false;
    render();
  };
  $("copyCodes").onclick = async () => {
    const codes = visible.map(s => s.symbol.split(".")[0]).join("\n");
    const count = visible.length;
    try {
      await navigator.clipboard.writeText(codes);
      $("feedback").textContent = "已复制 " + count + " 只";
    } catch { window.prompt("请手动复制以下代码", codes); }
  };
  $("csv").onclick = () => {
    const lines = [["代码","名称",...labels.slice(1)], ...visible.map(s => [s.symbol,s.name,...s.values.slice(1)])];
    const csv = lines.map(line => line.map(v => '"' + v.replace(/"/g,'""') + '"').join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"}));
    link.download = "三线红-" + document.querySelector("time").dateTime + "-" + group.dataset.title + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),30000);
  };
  render();
})();
