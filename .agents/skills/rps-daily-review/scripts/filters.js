"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const groups = [...document.querySelectorAll("[data-filter]")];
  const body = document.querySelector("#table-wrap tbody");
  const sourceTable=body.textContent;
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
    <select id="track" aria-label="跟踪条件"><option value="">全部跟踪条件</option><option value="3">连续在池 ≥3 日</option><option value="5">连续在池 ≥5 日</option><option value="rise">三项 RPS 较前一交易日齐升</option><option value="memo">有笔记</option></select>
    <select id="shape" aria-label="价格形态"><option value="">全部价格形态</option><option value="high">突破前 5 日最高收盘价</option><option value="climb">连续 3 日上涨</option><option value="pull">前两日上涨后回调</option><option value="recover">前两日下跌后反弹</option></select>
    <select id="direction" aria-label="涨跌筛选"><option value="">全部涨跌</option><option value="1">上涨</option><option value="-1">下跌</option><option value="0">平盘</option></select>
    <select id="board" aria-label="市场"><option value="">全部市场</option></select>
    <select id="order" aria-label="排序"><option value="">默认排序</option></select>
    <button id="stars" aria-pressed="false">☆ 只看收藏</button>
    <button id="resetPool">重置</button>
    <button id="copyCodes">复制代码</button>
    <button id="csv">导出 CSV</button>
    <span id="feedback" role="status"></span>`;
  $("table-wrap").before(bar);
  const shapeNote=document.createElement("small");
  shapeNote.id="shapeNote";shapeNote.hidden=true;
  shapeNote.textContent="按连续交易日的未复权快照判断，突破比较前 5 日收盘价，涨跌按每日涨幅。缺少相应记录时不纳入。";
  shapeNote.style.cssText="width:100%;color:var(--faint)";
  bar.appendChild(shapeNote);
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
  const day = document.querySelector("time").dateTime;
  const previous = document.querySelector(".review-date").textContent.match(/对比\s*(\d{4}-\d\d-\d\d)/)?.[1];
  const read = (key,fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; }
  };
  const standard = /5／10／20 日 RPS 均达到 95 分/.test(document.querySelector(".rule").textContent);
  const archiveKey = standard ? "rps:daily:2" : "rps:daily:"+document.querySelector(".rule").textContent, noteKey = "rps:notes:1";
  const notes = read(noteKey,{});
  const history = Object.assign({},standard?baseline():{},read(archiveKey,{}));
  const today = {};
  for (const s of stocks) today[s.symbol] = [s.row.dataset.flow,...s.numbers.slice(3)];
  history[day] = {previous,rows:today};
  const dates = Object.keys(history).filter(d=>d<=day).sort().reverse().slice(0,20);
  const recent = {};
  let saved = true;
  for (const d of Object.keys(history).sort().reverse().slice(0,20)) recent[d]=history[d];
  try { localStorage.setItem(archiveKey,JSON.stringify(recent)); } catch { saved=false; }
  const status = {in:"调入",out:"调出",watch:"持续"};
  const pool = stocks.filter(s=>s.row.dataset.flow!=="out");
  const up = pool.filter(s=>s.numbers[4]>0).length;
  const down = pool.filter(s=>s.numbers[4]<0).length;
  const delta = +groups[1].dataset.count - +groups[2].dataset.count;
  const strip = document.createElement("section");
  strip.className="daily";
  strip.innerHTML = `<div class="pulse"><b>池内概览</b><span class="up">上涨 ${up}</span><span class="down">下跌 ${down}</span><span>平盘 ${pool.length-up-down}</span><span>净变化 ${delta>0?"+":""}${delta}</span></div>
    <div id="topics"></div><small id="topicInfo"></small>`;
  $("pool-results").before(strip);
  const dialog = document.createElement("dialog");
  dialog.id="stockDiary";
  dialog.innerHTML = `<form method="dialog"><button aria-label="关闭详情">关闭</button></form>
    <h2 id="stockName"></h2><p id="stockMeta"></p>
    <div style="overflow:auto"><table><thead><tr><th>日期</th><th>状态</th><th>收盘</th><th>涨幅</th><th>RPS5</th><th>10</th><th>20</th></tr></thead><tbody id="trail"></tbody></table></div>
    <p id="historyInfo"></p><label for="memo">明日观察 · 仅保存在本浏览器</label>
    <textarea id="memo" rows="3" maxlength="600" placeholder="记录关注原因、待验证的条件或风险"></textarea>
    <button id="saveMemo">保存笔记</button> <span id="savedMemo" role="status"></span>`;
  dialog.setAttribute("aria-labelledby","stockName");
  [...dialog.querySelectorAll("th")].slice(4).forEach((th,i)=>th.textContent=labels[i+5].replace(" 日",""));
  document.body.appendChild(dialog);
  const detailStyle=document.createElement("style");
  detailStyle.textContent=`
  .daily{padding:15px 18px;margin:0 0 14px;background:var(--white);border:1px solid var(--line);border-radius:12px}
  .pulse,#topics{display:flex;align-items:center;flex-wrap:wrap;gap:8px 16px}
  #topics{margin:12px 0 7px;gap:7px}
  #topics button,#stockDiary button{border:1px solid var(--line);background:#f4f7f0;border-radius:7px;font:inherit;font-size:13px;padding:7px 11px}
  #topics [aria-pressed=true],#stockDiary #saveMemo{background:var(--green);color:white}
  .daily small,#stockDiary p,.stockHint{font-size:12px;color:var(--faint)}
  .openStock{border:none;background:none;font:inherit;font-weight:700;color:var(--green);padding:0;border-bottom:1px dotted #759486}
  .stockHint:empty{display:none}
  .stockHint{display:block;margin:3px 0 0 32px;font-size:11px}
  #stockDiary{background:var(--white);color:var(--ink);width:min(640px,96vw);max-width:96vw;padding:20px;border:0;border-radius:15px}
  #stockDiary::backdrop{background:#11272177}
  #stockDiary form{float:right}
  #stockDiary h2{margin:0}
  #stockDiary td,#stockDiary th{padding:9px 6px;text-align:right;font-size:12px}
  #stockDiary textarea{display:block;width:100%;margin:7px 0 10px;border-radius:6px;border:1px solid var(--line);background:white;padding:8px;font:inherit}
  @media(max-width:600px){#stockDiary{padding:12px}#stockDiary td,#stockDiary th{padding:8px 3px;font-size:11px}.daily{padding:12px}.pulse{gap:6px 10px;font-size:13px}}
  `;
  document.head.appendChild(detailStyle);
  // Snapshot trends and optional end-of-day history.
  const chartBox=document.createElement("section");
  chartBox.id="charts";
  chartBox.innerHTML=`<div id="snapshotPlot"></div><button id="loadBars">加载腾讯日 K · 均线与成交量</button>
    <a id="quoteLink" rel="noopener noreferrer" target="_blank" style="font-size:12px">东方财富行情 ↗</a> <span id="barStatus" role="status"></span><div id="candles"></div>`;
  $("stockMeta").after(chartBox);
  detailStyle.textContent+=`
    #charts{margin:0 0 12px}#charts svg{width:100%;display:block;margin:5px 0 9px;background:#f5f7f1;border-radius:10px}
    #charts small,#barStatus,#reviewList small{font-size:12px;color:var(--faint)}
    #charts b{font-size:12px;margin-right:10px}
    #charts button{margin:6px 6px 6px 0}
    #stockDiary{max-height:92dvh;overflow:auto}
    #reviewList{margin:10px 0 0;border-top:1px solid var(--line);padding-top:10px}
    #reviewList summary{cursor:pointer;font-weight:650}
    #reviewList div{display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--line);flex-wrap:wrap}
    #reviewList button{background:transparent;border:0;color:var(--green);text-decoration:underline;text-underline-offset:3px}
    #reviewList small{flex:1;min-width:120px;overflow-wrap:anywhere;white-space:pre-wrap}
    #reviewList button:last-child{font-size:12px}
  `;
  const inks=["#176651","#ad5217","#4856a6"];
  const priceColor="#154b43";
  const shortDate=d=>/^\d{4}-\d\d-\d\d$/.test(d)?d.slice(5):"";
  function plot(ds,caption,height,paint){
    const x=i=>ds.length===1?310:72+474*i/(ds.length-1);
    const tip=(i,y)=>'<text x="'+x(i)+'" y="'+y+'" text-anchor="middle" fill="#57655f" font-size="16">'+shortDate(ds[i])+'</text>';
    return '<svg viewBox="0 0 600 '+height+'" role="img" aria-label="'+caption+'">'+paint(x)+tip(0,height-7)+(ds.length>1?tip(ds.length-1,height-7):"")+(ds.length>=5?tip(Math.floor(ds.length/2),height-7):"")+'</svg>';
  }
  function axis(min,max,top,bottom){
    const pad=Math.max((max-min)*.08,.01);
    min-=pad;max+=pad;
    const y=v=>bottom-(bottom-top)*(v-min)/(max-min);
    const grid=[max,(max+min)/2,min].map(v=>`<path stroke="#dce5dd" d="M68 ${y(v)}H565"/><text x="62" y="${y(v)+5}" text-anchor="end" font-size="15" fill="#59675f">${v.toFixed(2)}</text>`).join("");
    return {y,grid};
  }
  function line(values,x,y,color,connected,dots){
    let path="",marks="";
    values.forEach((v,i)=>{
      if(!Number.isFinite(v))return;
      path+=(i&&Number.isFinite(values[i-1])&&connected(i)?"L":"M")+x(i)+" "+y(v);
      if(dots) marks+=`<circle cx="${x(i)}" cy="${y(v)}" r="3.6" fill="${color}"><title>${v.toFixed(2)}</title></circle>`;
    });
    return `<path stroke="${color}" stroke-width="2.3" fill="none" d="${path}"/>`+marks;
  }
  function drawSnapshot(s){
    const ds=dates.slice().reverse(),series=ds.map(d=>history[d].rows[s.symbol]);
    const values=series.filter(Boolean);
    if(values.length<2){$("snapshotPlot").textContent="仅收录 1 期，尚无可比较的走势。";return;}
    const prices=values.map(a=>a[1]),scores=values.flatMap(a=>a.slice(3));
    const p=axis(Math.min(...prices),Math.max(...prices),19,91);
    const r=axis(Math.min(...scores),Math.max(...scores),126,210);
    const connected=i=>history[ds[i]].previous===ds[i-1];
    $("snapshotPlot").innerHTML='<b>收盘价（元）</b><small>上图 · 未复权　下图 · </small>'+inks.map((c,i)=>'<b style="color:'+c+'">RPS '+(labels[i+5].match(/\d+/)||[""])[0]+'</b>').join("")+plot(ds,"收盘价和三周期 RPS 走势",242,x=>p.grid+r.grid+
      line(series.map(a=>a?.[1]),x,p.y,priceColor,connected,true)+
      inks.map((c,i)=>line(series.map(a=>a?.[3+i]),x,r.y,c,connected,true)).join(""))+
      "<small>按快照排列，缺失或跨期处断线。下表可查逐日数值。</small>";
  }
  function paintBars(bars){
    const start=Math.max(0,bars.length-60),view=bars.slice(start);
    const mas=[5,10,20].map(n=>view.map((_,i)=>i+start+1<n?null:bars.slice(i+start+1-n,i+start+1).reduce((sum,b)=>sum+b[2],0)/n));
    const domain=view.flatMap(b=>[b[3],b[4]]).concat(mas.flat().filter(Number.isFinite));
    const {grid,y}=axis(Math.min(...domain),Math.max(...domain),15,185);
    const volume=Math.max(1,...view.map(b=>b[5])),width=Math.min(12,330/view.length);
    $("candles").innerHTML=inks.map((c,i)=>'<b style="color:'+c+'">MA'+[5,10,20][i]+' '+(mas[i].at(-1)?.toFixed(2)||"—")+'</b>').join("")+
      plot(view.map(b=>b[0]),"未复权日 K 线与成交量",286,x=>grid+
        '<text x="8" y="225" font-size="15" fill="#59675f">成交量</text>'+
        view.map(([d,o,c,h,l,v],i)=>{
          const color=c>o?"#bb4033":c<o?"#187758":"#77827c",vol=59*v/volume;
          return `<g fill="${color}"><title>${d} 开 ${o} 高 ${h} 低 ${l} 收 ${c} 量 ${v}</title><path stroke="${color}" d="M${x(i)} ${y(h)}V${y(l)}"/><rect x="${x(i)-width/2}" y="${y(Math.max(o,c))}" width="${width}" height="${Math.max(1,Math.abs(y(o)-y(c)))}"/><rect opacity=".7" x="${x(i)-width/2}" y="${258-vol}" width="${width}" height="${vol}"/></g>`;
        }).join("")+mas.map((m,i)=>line(m,x,y,inks[i],()=>true,false)).join(""))+
      "<small>腾讯财经 · 未复权 "+view.length+" 根日 K，成交量按接口原值等比显示。除权除息可能造成价格跳空。</small>";
  }
  let controller;
  dialog.addEventListener("close",()=>controller?.abort());
  function prepareCharts(s){
    controller?.abort();
    drawSnapshot(s);
    const [tickerCode,venue]=s.symbol.split(".");
    $("quoteLink").href="https://quote.eastmoney.com/"+venue.toLowerCase()+tickerCode+".html";
    const btn=$("loadBars"),info=$("barStatus");
    btn.disabled=false;info.textContent="";$("candles").textContent="";
    btn.onclick=async()=>{
      const request=new AbortController();
      controller=request;
      const timeout=setTimeout(()=>request.abort(),10000);
      btn.disabled=true;$("candles").textContent="";info.textContent="正在核对收盘数据…";
      let failure="行情暂不可用，请稍后重试。";
      try {
        const [code,exchange]=s.symbol.split("."),ticker=exchange.toLowerCase()+code;
        const start=new Date(Date.parse(day)-15552000000).toISOString().slice(0,10);
        const url="https://proxy.finance.qq.com/ifzqgtimg/appstock/app/newfqkline/get?param="+encodeURIComponent([ticker,"day",start,day,150,""].join(","));
        const res=await fetch(url,{signal:request.signal,credentials:"omit",referrerPolicy:"no-referrer"});
        if(!res.ok)throw Error();
        const json=await res.json();
        const raw=json.data?.[ticker]?.day;
        if(json.code!==0||!Array.isArray(raw)||!raw.length)throw Error();
        failure="日线不完整或与复盘快照不符，已停止绘图。";
        const bars=raw.filter(([d])=>d>=start && d<=day).map(([d,...v])=>[d,...v.slice(0,5).map(Number)]);
        if(!bars.length || bars.at(-1)[0]!==day){failure="复盘日数据缺失，日线与快照日期不符。";throw Error();}
        if(bars.length>150||bars.some(([d,o,c,h,l,v],i)=>!shortDate(d)||d<start||(i&&d<=bars[i-1][0])||
          ![o,c,h,l,v].every(Number.isFinite)||v<0||l<=0||l>Math.min(o,c)||h<Math.max(o,c)))throw Error();
        if(Math.abs(bars.at(-1)[2]-s.numbers[3])>.005){failure="腾讯收盘 "+bars.at(-1)[2].toFixed(2)+" 与快照 "+s.numbers[3].toFixed(2)+" 不符，已停止绘图。";throw Error();}
        if(controller!==request)return;
        paintBars(bars);
        info.textContent="截至 "+day;
      }catch{if(controller===request)info.textContent=failure;}
      finally{clearTimeout(timeout);if(controller===request)btn.disabled=false;}
    };
  }
  const review=document.createElement("details");
  review.id="reviewList";
  strip.appendChild(review);
  const nameKey="rps:stock-names:1",names=read(nameKey,{});
  for(const s of stocks) names[s.symbol]=s.name;
  try {localStorage.setItem(nameKey,JSON.stringify(names));} catch {}
  function refreshReview(){
    const ids=[...new Set([...stars,...Object.keys(notes).filter(k=>notes[k])])];
    const tracked=ids.map(id=>({id,s:stocks.find(a=>a.symbol===id)}));
    const rank=s=>s?({out:0,in:1,watch:2})[s.row.dataset.flow]:3;
    tracked.sort((a,b)=>rank(a.s)-rank(b.s));
    review.textContent="";
    const summary=document.createElement("summary");
    summary.textContent="我的跟踪 · "+ids.length+"　调出 "+tracked.filter(a=>rank(a.s)===0).length+"　调入 "+tracked.filter(a=>rank(a.s)===1).length+"　未收录 "+tracked.filter(a=>!a.s).length;
    review.appendChild(summary);
    if(!ids.length) review.append("点击 ☆ 收藏，或点开股名写下观察条件。跨分组跟踪仅保存在此浏览器。");
    for(const {id,s} of tracked){
      const item=document.createElement("div");
      const jump=document.createElement(s?"button":"span");
      jump.textContent=(s?.name||names[id]||id)+(s?" · "+status[s.row.dataset.flow]+" "+s.values[4]:" · 本期未收录");
      if(s)jump.onclick=()=>openStock(s);
      const note=document.createElement("small");
      note.textContent=notes[id]||id;
      item.append(jump,note);
      if(stars.has(id)){
        const remove=document.createElement("button");
        remove.textContent="取消收藏";
        remove.onclick=()=>{
          stars.delete(id);
          render(true);
          try{localStorage.setItem(key,JSON.stringify([...stars]));}catch{$("feedback").textContent="收藏变更仅本次有效";}
        };
        item.appendChild(remove);
      }
      review.appendChild(item);
    }
  }
  const freshness=document.createElement("small");
  function openStock(s) {
    prepareCharts(s);
    $("stockName").textContent=s.name+" · "+s.symbol;
    $("stockMeta").textContent=[s.values[2],s.shapeText,s.tags.join("、"),s.streak?"连续在池至少 "+s.streak+" 日":""].filter(Boolean).join(" ｜ ");
    $("trail").textContent="";
    for (const d of dates) {
      const a=history[d].rows[s.symbol];
      const tr=document.createElement("tr");
      const entries=a?[status[a[0]],a[1].toFixed(2),(a[2]>0?"+":"")+a[2].toFixed(2)+"%",...a.slice(3).map(v=>v.toFixed(2))]:Array(6).fill("—");
      [d.slice(5),...entries].forEach((value,i)=>{
        const td=document.createElement("td");
        td.textContent=value;
        if(i===3&&a) td.className=a[2]>0?"up":a[2]<0?"down":"";
        tr.appendChild(td);
      });
      $("trail").appendChild(tr);
    }
    $("historyInfo").textContent="最近 "+dates.length+" 份快照（"+dates[dates.length-1]+" 至 "+day+"），只含在池和当日调出记录。— 表示该期未收录。"+(saved?"后续保留本机打开的最近 20 期。":"本机存储不可用。");
    $("memo").value=notes[s.symbol]||"";
    $("savedMemo").textContent="";
    $("saveMemo").onclick=()=>{
      const next=read(noteKey,{});
      const value=$("memo").value.trim();
      if(value) next[s.symbol]=value; else delete next[s.symbol];
      try {
        localStorage.setItem(noteKey,JSON.stringify(next));
        notes[s.symbol]=value;
        $("savedMemo").textContent=value?"已保存":"已清除";
        render(true);
      } catch { $("savedMemo").textContent="保存失败，请检查浏览器存储权限"; }
    };
    dialog.showModal();
  }
  for(const s of stocks) {
    s.tags=[];
    let d=day;
    s.streak=0;
    while(history[d] && s.streak<20) {
      const a=history[d].rows[s.symbol];
      if(!a || a[0]==="out") break;
      s.streak++;
      if(a[0]==="in") break;
      d=history[d].previous;
    }
    const prev=history[previous]?.rows[s.symbol];
    const windowRows=[];
    let session=day;
    while(windowRows.length<6&&history[session]?.rows[s.symbol]){
      windowRows.push(history[session].rows[s.symbol]);
      session=history[session].previous;
    }
    s.shapes=[];
    if(windowRows.length===6&&windowRows.slice(1).every(v=>v[1]<windowRows[0][1]))s.shapes.push("high");
    if(windowRows.length>=3){
      const [a,b,c]=windowRows.map(v=>v[2]);
      if(a>0&&b>0&&c>0)s.shapes.push("climb");
      if(a<0&&b>0&&c>0)s.shapes.push("pull");
      if(a>0&&b<0&&c<0)s.shapes.push("recover");
    }
    s.shapeText=s.shapes.map(k=>({high:"突破前5日收盘",climb:"三连涨",pull:"两涨后回调",recover:"两跌后反弹"})[k]).join("、");
    s.stronger=!!prev && s.numbers.slice(5).every((v,i)=>v>prev[3+i]);
    const name=s.row.querySelector("strong");
    const button=document.createElement("button");
    button.className="openStock";
    button.textContent=s.name;
    button.onclick=()=>openStock(s);
    name.textContent="";
    name.appendChild(button);
    s.hint=document.createElement("span");
    s.hint.className="stockHint";
    s.row.cells[0].appendChild(s.hint);
  }
  let topic="";
  const elt=(tag,txt,cls)=>{
    const n=document.createElement(tag);
    if(txt!==undefined)n.textContent=txt;
    if(cls)n.className=cls;
    return n;
  };
  const css=elt("style");
  css.textContent=`
    body{background:#f2f5f3;--white:#fff;--line:#dde5e1;--ink:#16332d}
    .masthead-inner{height:49px}.frame{width:min(1400px,95%)}
    main .overview{display:flex;flex-direction:row;align-items:center;margin:13px 0;padding:16px 22px;border-radius:12px;gap:8px;background:#153c34}
    main .overview h1{font-size:26px;letter-spacing:0;margin:0 0 4px}
    main .overview .market-label{display:none}
    main .review-date{gap:0;min-width:auto;text-align:right}
    main .review-date time{font-size:20px}
    main .metrics{gap:9px;margin-bottom:12px}
    main .metric{padding:10px 15px;gap:0}
    main .metric strong{font-size:26px}
    .market-coverage{margin:0 0 10px}
    .daily{padding:13px 16px}
    .updateLine,.heatHead{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
    .updateLine{padding-bottom:10px;border-bottom:1px solid var(--line);margin-bottom:10px}
    .updateLine button,.heatHead select,.updateLine a{padding:4px 9px;border:1px solid var(--line);background:white;color:var(--green);border-radius:6px;font-size:12px}
    .updateLine small{margin-right:auto}.updateLine .past{color:#965217}
    .heatHead{margin:12px 0 7px}.heatHead b{margin-right:auto}
    .breadth{height:6px;flex:1;min-width:100px;display:flex;overflow:hidden;border-radius:4px}
    #topics{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));margin:0 0 6px}
    #topics button{background:#f7faf8;padding:10px 12px;text-align:left;min-width:0}
    #topics button:hover{border-color:#528877}
    #topics button[aria-pressed=true]{background:#e6f3eb;color:#143f33;border-color:#247157;box-shadow:inset 0 0 0 1px #247157}
    #topics strong,#topics span{display:block}
    #topics strong{font-size:14px}
    #topics .median{font-size:20px;font-weight:700;line-height:1.5;font-variant-numeric:tabular-nums}
    #topics span:last-child{color:#4e645e;font-size:12px}
    .panel-head{padding:12px 18px}.review-tools{padding:0 18px 12px}
    #pool-results td{padding-block:8px}
    #pool-results .stockHint{white-space:normal;max-width:180px}
    #pool-results .scroller{scrollbar-gutter:stable}
    @media(max-width:700px){
      main .overview{padding:12px}main .overview h1{font-size:19px}main .overview .rule{font-size:11px}
      main .review-date time{font-size:16px}main .review-date span{font-size:10px}
      main .metric{padding:8px 10px}main .metric strong{font-size:21px}
      .daily{padding:10px}#topics{display:flex;flex-wrap:nowrap;overflow-x:auto;scroll-snap-type:x proximity;padding-bottom:4px}
      #topics button{flex:0 0 165px;scroll-snap-align:start}#topics .median{font-size:17px}
      .pulse .breadth{flex-basis:100%}.heatHead{gap:5px}.review-tools{padding:0 10px 10px}
      .review-tools select{max-width:100%}#pool-results .panel-head{padding:10px}
      .updateLine small{width:100%}.masthead-inner{gap:7px}.review-link{font-size:12px}
    }`;
  document.head.appendChild(css);
  document.querySelector("h1").textContent="三线红复盘工作台";
  const lineBox=elt("div",undefined,"updateLine");
  const check=elt("button","检查更新"),checkInfo=elt("small"),upgrade=elt("a","打开新快照");
  upgrade.hidden=true;
  checkInfo.setAttribute("role","status");
  lineBox.append(freshness,check,checkInfo,upgrade);
  strip.prepend(lineBox);
  const displayDay=()=>{
    const now=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai"}).format(new Date());
    freshness.textContent="收盘快照 "+day+(day<now?" · 历史数据":" · 今日数据")+"　点击股名查看走势";
    freshness.className=day<now?"past":"";
  };
  displayDay();
  async function checkLatest(){
    displayDay();
    if(check.disabled)return;
    if(!/^https?:$/.test(location.protocol)||typeof fetch!=="function"){checkInfo.textContent="离线版无法检查更新";return;}
    check.disabled=true;
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),10000);
    try{
      const url=new URL("./index.html",location.href);
      url.searchParams.set("check",Date.now());
      const response=await fetch(url,{cache:"no-store",signal:ctrl.signal});
      if(!response.ok)throw Error();
      const doc=new DOMParser().parseFromString(await response.text(),"text/html");
      const date=doc.querySelector(".review-date time")?.dateTime;
      if(!shortDate(date)||date<day||!doc.querySelector("[data-filter=all]"))throw Error();
      const changed=date>day || doc.querySelector("#table-wrap tbody")?.textContent!==sourceTable;
      if(changed){
        upgrade.href=url.href;upgrade.hidden=false;
        checkInfo.textContent=date+" 有更新，保存笔记后打开";
      }else{
        checkInfo.textContent=new Date().toLocaleTimeString("zh-CN",{timeZone:"Asia/Shanghai",hour:"2-digit",minute:"2-digit",hour12:false})+" 已检查 · 暂无新快照";
      }
    }catch{checkInfo.textContent="更新检查失败，保留当前快照";}
    finally{clearTimeout(timer);check.disabled=false;}
  }
  check.onclick=checkLatest;
  if(/^https?:$/.test(location.protocol)&&typeof fetch==="function"){
    setInterval(()=>{if(!document.hidden)checkLatest();},600000);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkLatest();});
  }
  const breadth=elt("div",undefined,"breadth");
  for(const [n,color] of [[up,"#ba4a39"],[pool.length-up-down,"#bec9c5"],[down,"#29765a"]]){
    const piece=elt("i");piece.style.cssText="flex:"+n+";background:"+color;breadth.appendChild(piece);
  }
  strip.querySelector(".pulse").appendChild(breadth);
  const heatHead=elt("div",undefined,"heatHead"),heatOrder=elt("select");
  heatOrder.setAttribute("aria-label","题材排序");
  for(const [id,label] of [["count","在池数"],["median","涨幅中位数"],["incoming","调入数"],["net","净调入"]]) heatOrder.add(new Option(label+" ↓",id));
  const heatTitle=elt("b","题材表现");
  heatHead.append(heatTitle,heatOrder);
  $("topics").before(heatHead);
  let currentMap={};
  heatOrder.onchange=()=>setTopics(currentMap);
  function setTopics(map) {
    currentMap=map;
    const entries=Object.entries(map).filter(([,codes])=>codes.length);
    const box=$("topics");
    box.textContent="";
    for(const s of stocks) s.tags=entries.filter(([,codes])=>codes.includes(s.symbol)).map(([t])=>t);
    const matched=stocks.filter(s=>s.tags.length).length;
    heatTitle.textContent="题材表现 · 匹配 "+matched+" / "+stocks.length+" 只";
    heatOrder.hidden=!entries.length;
    const stats=entries.map(([t,codes])=>{
      const members=pool.filter(s=>codes.includes(s.symbol));
      const moves=members.map(s=>s.numbers[4]).sort((a,b)=>a-b);
      const count=moves.length,mid=Math.floor(count/2);
      const incoming=members.filter(s=>s.row.dataset.flow==="in").length;
      const outgoing=stocks.filter(s=>s.row.dataset.flow==="out"&&codes.includes(s.symbol)).length;
      return {t,count,incoming,outgoing,net:incoming-outgoing,median:count?(moves[mid]+moves[Math.floor((count-1)/2)])/2:null};
    });
    const sortBy=heatOrder.value;
    stats.sort((a,b)=>(b[sortBy]??-Infinity)-(a[sortBy]??-Infinity)||b.count-a.count);
    for(const {t,count,median,incoming,outgoing} of stats){
      const button=elt("button");
      const value=median===null?"—":(median>0?"+":"")+median.toFixed(2)+"%";
      button.append(elt("strong",t),elt("span",value,"median "+(median>0?"up":median<0?"down":"")),elt("span","在池 "+count+"　调入 "+incoming+"　调出 "+outgoing));
      button.setAttribute("aria-pressed",String(topic===t));
      button.onclick=()=>{
        topic=topic===t?"":t;
        for(const b of box.children)b.setAttribute("aria-pressed",String(topic!==""&&b===button));
        render();
      };
      box.appendChild(button);
    }
    $("topicInfo").textContent=entries.length?"百分比为题材内在池股的当日涨幅中位数。仅匹配同日四视角梯队中的股票全名，可跨题材。点击筛选当前分组，再点取消。":"未匹配到同日题材，仍可按趋势筛选。";
  }
  setTopics(day==="2026-12-30"?{"网络安全／量子":["002439.SZ","002912.SZ","003029.SZ","600850.SH","002474.SZ","688489.SH","688561.SH","002212.SZ"],"电池／新能源材料":["301292.SZ","300340.SZ","000695.SZ","603026.SH","603906.SH"],"地产／央企工程":["002482.SZ","600665.SH"],"工业母机／机器人":["603169.SH","002101.SZ"],"小金属／环保":["300779.SZ","001257.SZ"],"光纤PCB／文旅及旧高":[]}:{});
  async function loadTopics(){
    if(!/^https?:$/.test(location.protocol)||typeof fetch!=="function")return;
    try {
      const res=await fetch("./short-term/",{cache:"no-cache"});
      if(!res.ok)return;
      const doc=new DOMParser().parseFromString(await res.text(),"text/html");
      if(doc.querySelector("time")?.dateTime!==day || topic)return;
      const map={};
      for(const tr of doc.querySelectorAll(".ladder tbody tr")){
        const label=tr.cells[0]?.textContent.trim(), info=tr.cells[1]?.textContent;
        if(label&&info)map[label]=stocks.filter(s=>info.includes(s.name)).map(s=>s.symbol);
      }
      if(Object.keys(map).length){setTopics(map);render(true);}
    }catch{/* Keep the dated offline matches. */}
  }
  function render(keepPosition = false) {
    const scroll = $("table-wrap").scrollTop;
    $("feedback").textContent = "";
    const terms = search.value.toLowerCase().split(/[\s,，、;；]+/).filter(Boolean);
    const direction = $("direction").value, market = $("board").value;
    const sort = +order.value, col = Math.abs(sort);
    refreshReview();
    const scope = group.dataset.filter;
    visible = stocks.filter(s => {
      const starred = stars.has(s.symbol);
      s.mark.textContent = starred ? "★" : "☆";
      s.mark.setAttribute("aria-pressed", String(starred));
      const flow = s.row.dataset.flow;
      s.hint.textContent=[s.tags[0],s.shapeText,s.streak>=2?s.streak+"日+":null,notes[s.symbol]?"有笔记":null].filter(Boolean).join(" · ");
      const track=$("track").value;
      const match = (scope === "all" ? flow !== "out" : flow === scope)
        && (!terms.length || terms.some(t => s.text.includes(t)))
        && (!market || market === s.market)
        && (!direction || Math.sign(s.numbers[4]) === +direction)
        && (!$("shape").value || s.shapes.includes($("shape").value))
        && (!topic || s.tags.includes(topic))
        && (!track || (track==="memo"?!!notes[s.symbol]:track==="rise"?s.stronger:s.streak>=+track))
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
    $("scope-title").textContent = group.dataset.title+(topic?" · "+topic:"");
    $("result-count").textContent = visible.length + " / " + group.dataset.count + " 只";
    $("shapeNote").hidden=!$("shape").value;
    $("table-wrap").hidden = $("copyCodes").disabled = $("csv").disabled = !visible.length;
    $("pool-empty").hidden = !!visible.length;
    $("pool-empty").textContent = favoritesOnly ? "当前筛选下没有收藏。点击股票旁的 ☆ 可在本浏览器收藏。" : "当前分组没有匹配股票，请重置筛选或切换分组。";
    $("table-wrap").scrollTop = keepPosition === true ? scroll : 0;
  }
  groups.forEach(g => g.onclick = () => { group = g; render(); });
  search.oninput = render;
  [order,$("shape"),$("track"),$("board"),$("direction")].forEach(el => el.onchange = render);
  $("stars").onclick = () => { favoritesOnly = !favoritesOnly; render(); };
  $("resetPool").onclick = () => {
    topic="";
    for(const b of $("topics").children)b.setAttribute("aria-pressed","false");
    search.value = $("shape").value = $("track").value = order.value = $("direction").value = $("board").value = "";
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
    const lines = [["代码","名称","价格形态","复盘题材","连续在池天数下限",...labels.slice(1)], ...visible.map(s => [s.symbol,s.name,s.shapeText,s.tags.join("、"),String(s.streak),...s.values.slice(1)])];
    const csv = lines.map(line => line.map(v => '"' + v.replace(/"/g,'""') + '"').join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"}));
    link.download = "三线红-" + document.querySelector("time").dateTime + "-" + group.dataset.title + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),30000);
  };
  render();
  loadTopics();
  function baseline(){return {"2026-12-30":{"previous":"2026-12-29","rows":{"300779.SZ":["in",32.39,20.01,99.96,99.58,96.67],"301292.SZ":["in",45.32,19.99,99.6,98.01,95.29],"301053.SZ":["watch",28.42,19.51,100,99.92,99.42],"300340.SZ":["watch",9.7,12.79,99.92,99.66,99.34],"300606.SZ":["in",30.62,12.16,97.73,97.23,98.26],"300674.SZ":["watch",22.85,10.65,98.82,99.74,99.78],"002482.SZ":["in",1.27,10.43,98.68,99.54,98.88],"000695.SZ":["in",11.4,10.04,99.28,98.28,97.13],"600665.SH":["in",3.07,10.04,99.82,99.38,97.53],"002439.SZ":["watch",21.3,10.02,99.94,99.82,99.58],"002912.SZ":["watch",28.44,10.02,99.78,99.46,98.48],"003029.SZ":["watch",28.56,10.02,99.72,99.5,99.7],"603026.SH":["in",48.35,10.01,99.22,97.41,95.83],"603906.SH":["in",17.05,10,99.54,98.94,98.54],"001257.SZ":["in",18.93,9.99,97.19,96.79,96.13],"600850.SH":["in",16.95,9.99,99.16,98.64,98.03],"002474.SZ":["watch",7.6,9.99,99.9,99.76,99.16],"000590.SZ":["in",8.07,9.95,98.94,98.05,96.53],"600654.SH":["in",3.23,9.86,99.46,99.12,97.65],"688292.SH":["in",20.2,8.89,99.48,99.1,95.21],"688489.SH":["watch",63.49,7.98,98.08,99.84,99.94],"001332.SZ":["watch",24.7,6.6,99,98.6,98.08],"688030.SH":["watch",23.62,5.92,98.62,99.28,99.36],"002440.SZ":["in",11.12,5.5,96.83,96.23,96.15],"600191.SH":["in",8.17,5.42,98.86,98.42,95.39],"600579.SH":["watch",7.6,5.26,99.7,98.34,97.79],"688561.SH":["watch",39.54,5.1,99.88,99.62,99.62],"002232.SZ":["watch",16.36,4.87,99.5,98.82,98.68],"301225.SZ":["in",91.89,4.75,97.55,97.59,99.48],"600152.SH":["in",7.12,4.71,98.44,97.99,96.97],"688265.SH":["watch",52.88,4.69,99.8,99.7,98.78],"603106.SH":["watch",7.65,4.65,98.36,98.36,97.31],"600444.SH":["in",15.9,4.33,97.35,99.3,99.2],"002935.SZ":["watch",16.25,4.23,98.48,98.56,97.15],"002882.SZ":["in",21.87,4.14,98.4,96.95,95.43],"000951.SZ":["in",22.61,3.91,96.85,97.31,98.12],"688225.SH":["watch",20.1,3.88,99.56,99.68,99.26],"002078.SZ":["in",15.6,3.79,97.17,95.83,96.31],"002235.SZ":["watch",8.33,3.61,99.76,99.72,99.24],"600000.SH":["in",11.75,3.34,96.87,96.99,95.71],"688229.SH":["watch",66.57,3.13,99.24,99.2,97.43],"688692.SH":["watch",211.72,2.89,98.92,98.88,97.89],"002753.SZ":["in",6.69,2.76,97.69,95.77,96.63],"601298.SH":["in",11.88,2.68,96.43,96.53,96.47],"300579.SZ":["watch",30.78,2.63,98.24,99.22,97.07],"600320.SH":["watch",5.51,2.42,97.41,98.26,99.12],"688060.SH":["watch",38,2.34,98.96,98.14,97.81],"603600.SH":["in",13.07,1.87,95.83,95.01,95.57],"002212.SZ":["watch",10.43,1.76,99.98,99.88,99.86],"000948.SZ":["in",15.3,1.66,96.59,96.3,95.01],"600234.SH":["in",18,1.58,95.09,98.72,95.67],"603138.SH":["watch",15.83,1.47,99.44,98.58,95.45],"603112.SH":["watch",28.84,1.44,99.58,99.08,99.96],"000913.SZ":["in",11.71,1.39,96.07,95.27,95.75],"300768.SZ":["watch",20.94,1.36,99.64,99.64,99.68],"301119.SZ":["watch",31.15,1.27,98.72,98.5,97.41],"688162.SH":["in",26.62,1.26,95.03,98.16,97.25],"000088.SZ":["watch",5.51,1.1,97.95,97.77,97.85],"002735.SZ":["in",10.86,0.93,97.11,95.47,96.03],"603383.SH":["in",28.86,0.87,97.03,97.05,95.53],"002668.SZ":["in",10.92,0.83,95.81,95.15,97.29],"603169.SH":["in",6.96,0.72,98.1,99.18,99.66],"300188.SZ":["watch",12.22,0.66,97.77,97.37,96.19],"002255.SZ":["in",7.68,0.66,96.79,98.74,98.34],"301513.SZ":["watch",69,0.58,98.5,98.4,98.92],"688046.SH":["watch",36.35,0.58,97.85,99.04,98.01],"688433.SH":["watch",75,0.4,99.84,98.98,99.28],"002327.SZ":["in",6.27,0.32,98.03,96.13,97.47],"300454.SZ":["watch",178.1,0.27,99.04,99.26,99.1],"601360.SH":["watch",10.04,0.2,98.9,99.14,97.97],"600201.SH":["out",14.75,0.14,94.77,96.97,98.18],"600843.SH":["watch",7.53,0.13,97.75,97.73,97.03],"603829.SH":["watch",14.19,0,96.19,96.65,97.93],"300461.SZ":["watch",59.88,-0.02,98.28,99.44,99.44],"002017.SZ":["watch",21.15,-0.09,97.83,99.42,99.9],"301216.SZ":["watch",16.96,-0.18,96.77,97.29,97.57],"600717.SH":["in",4.95,-0.2,96.41,95.25,96.09],"300258.SZ":["watch",13.72,-0.22,98.6,98.44,99.82],"301148.SZ":["watch",62.79,-0.32,98.66,99.9,99.18],"300996.SZ":["out",11.53,-0.43,99.14,98.07,94.55],"300535.SZ":["watch",14.25,-0.49,99.38,98.52,97.33],"300909.SZ":["watch",48.16,-0.52,99.02,98.92,97.69],"688077.SH":["watch",28.62,-0.59,98.46,99.52,97.73],"002530.SZ":["watch",8,-0.74,97.45,98.84,97.91],"688187.SH":["in",53.19,-0.97,96.33,96.47,95.69],"002268.SZ":["watch",31.2,-1.11,98.78,99.48,100],"002987.SZ":["watch",12.72,-1.17,96.89,98.3,99],"002645.SZ":["in",15.02,-1.18,99.62,99.06,96.21],"000795.SZ":["watch",11.55,-1.2,98.52,99.8,99.52],"688778.SH":["watch",44.63,-1.22,96.99,95.33,98.82],"603298.SH":["watch",29.02,-1.29,96.55,97.95,98.56],"603173.SH":["out",37.85,-1.38,91.66,96.75,96.01],"603062.SH":["watch",34.88,-1.47,98.34,98.24,96.75],"688073.SH":["watch",75.01,-1.51,95.79,98.68,96.61],"688155.SH":["in",52.62,-1.53,96.49,97.13,98.84],"688152.SH":["watch",38.92,-1.59,99.68,99.32,97.61],"300348.SZ":["watch",10.07,-1.85,97.49,97.91,97.35],"300659.SZ":["watch",12.41,-2.13,98.14,98.48,97.23],"002472.SZ":["watch",55.06,-2.17,95.87,96.09,99.14],"300311.SZ":["out",5.59,-2.27,98.7,97.69,94.97],"300369.SZ":["watch",17.34,-2.53,99.18,99.4,97.77],"688651.SH":["watch",35.9,-2.55,99.32,99.6,99.88],"603073.SH":["out",19.65,-2.58,96.97,95.07,94.75],"300333.SZ":["out",10.34,-2.64,99.26,98.18,94.41],"603809.SH":["out",10.93,-2.67,94,97.79,98.9],"605080.SH":["out",24.47,-2.9,82.41,96.21,95.47],"001226.SZ":["watch",47.85,-3.16,97.37,95.87,96.23],"688435.SH":["watch",38,-3.26,99.42,99.98,99.76],"603009.SH":["out",77.59,-3.4,96.71,93.82,99.3],"301261.SZ":["out",89.45,-3.45,99.4,97.51,90.62],"603232.SH":["watch",25.62,-3.47,99.36,99.24,99.8],"688023.SH":["watch",60.99,-3.71,97.99,99.56,98.76],"300583.SZ":["watch",11.87,-4.35,97.09,98.2,96.73],"300465.SZ":["watch",11.25,-4.42,96.35,97.49,95.91],"601882.SH":["out",22.15,-4.44,94.93,95.81,95.59],"603719.SH":["out",10.36,-4.52,55.36,97.39,96.89],"600626.SH":["out",4.31,-4.65,95.33,96.55,94.37],"688697.SH":["out",13.59,-4.7,74.17,97.43,97.37],"603291.SH":["out",7.67,-4.72,88.93,96.81,95.63],"300921.SZ":["out",16.84,-4.8,97.07,99.34,94.67],"000555.SZ":["in",14.02,-4.88,95.77,96.05,99.54],"002520.SZ":["watch",8.28,-5.05,98.2,97.35,96.79],"000837.SZ":["watch",15.26,-5.1,99.86,99.86,99.72],"603969.SH":["out",5.77,-5.25,98.64,96.33,94.16],"600271.SH":["out",7.25,-5.35,95.53,95.21,94.93],"600571.SH":["out",11.63,-5.37,82.96,97.57,98.86],"600120.SH":["watch",4.96,-5.88,98.76,95.59,98.28],"300386.SZ":["watch",15.13,-5.91,99.06,98.46,99.6],"301141.SZ":["out",43.15,-5.91,93.9,98.12,84.26],"688171.SH":["watch",25.62,-6.05,98.01,97.07,97.99],"603926.SH":["out",29.76,-6.15,94.65,98.03,99.32],"301160.SZ":["watch",35.18,-6.39,98.8,96.35,98.16],"300546.SZ":["out",17.6,-6.43,93.28,97.67,97.09],"002979.SZ":["out",57.95,-6.53,88.27,79.69,95.35],"300488.SZ":["watch",50.43,-6.78,99.66,99.78,99.64],"003040.SZ":["out",13.38,-7.02,97.65,96.71,90.35],"301398.SZ":["out",49,-7.53,89.59,97.65,93.74],"688320.SH":["out",36.52,-7.54,94.83,88.49,94.31],"603755.SH":["out",28.29,-7.73,58.15,97.61,98.64],"300946.SZ":["watch",46.97,-7.88,95.89,97.47,98.94],"000888.SZ":["watch",21.53,-7.91,99.08,99.94,99.98],"002139.SZ":["out",11.95,-8.01,73.94,98.1,98.24],"002104.SZ":["out",11.69,-8.53,94.79,98.96,99.22],"600868.SH":["out",2.55,-8.6,86.78,96.39,86.63],"301024.SZ":["out",27.48,-8.64,66.47,93.28,93.86],"688667.SH":["out",135,-9.08,51.03,93.94,98.38],"603976.SH":["out",21.17,-9.18,97.39,95.69,82.09],"003016.SZ":["out",6.23,-9.97,90.31,93.8,92.24],"603122.SH":["out",10.56,-9.97,53.4,89.55,91.34],"603270.SH":["out",32.54,-9.99,96.65,86.02,95.31],"002553.SZ":["out",14.77,-9.99,91.02,87.25,87.33],"000026.SZ":["out",28.62,-10,86.71,92.46,84.8],"000573.SZ":["out",7.11,-10,94.81,100,99.92],"002101.SZ":["out",8.91,-10,84.78,99,98.52],"600135.SH":["out",6.84,-10,97.81,96.17,93.54],"603221.SH":["out",16.28,-10.01,94.27,97.11,87.31],"603696.SH":["out",13.64,-10.03,9.95,97.27,95.15],"300960.SZ":["out",20.61,-10.82,86.57,98.78,98.22],"301603.SZ":["out",100.68,-12.44,75.34,94.87,93.4],"301560.SZ":["out",29.69,-12.68,94.67,97.53,93.78],"300508.SZ":["out",57.7,-13.23,85.16,91.78,97.87],"301229.SZ":["out",11.46,-13.51,80.89,97.21,98.42],"688244.SH":["out",15.9,-16.62,99.1,97.87,92.6]}},"2026-12-29":{"previous":"2026-12-28","rows":{"688244.SH":["in",19.07,20.01,99.94,99.76,98.82],"688060.SH":["in",37.13,20.01,97.49,96.87,97.33],"300996.SZ":["in",11.58,20,98.96,98.15,95.71],"688561.SH":["in",37.62,20,99.68,99.56,99.48],"688651.SH":["in",36.84,20,99.1,99.72,99.92],"300535.SZ":["in",14.32,16.42,99.14,97.77,96.87],"300386.SZ":["in",16.08,14.78,99.52,99.1,99.74],"300369.SZ":["in",17.79,13.97,98.72,99.6,99.42],"301398.SZ":["in",52.99,12.51,95.31,98.64,96.97],"688433.SH":["watch",74.7,12.26,99.72,98.72,98.72],"300258.SZ":["in",13.75,12.24,99.18,98.03,99.76],"301560.SZ":["in",34,10.39,98.88,99.34,98.76],"301229.SZ":["watch",13.25,10.23,98.62,99.68,99.38],"600271.SH":["in",7.66,10.06,97.61,96.47,97.23],"000888.SZ":["watch",23.38,10.02,99.96,99.88,99.98],"002935.SZ":["in",15.59,10.02,95.77,96.73,95.49],"003016.SZ":["in",6.92,10.02,98.07,97.61,97.09],"603270.SH":["in",36.15,10.01,98.52,96.33,99.04],"002439.SZ":["watch",19.36,10,99.7,99.4,99.34],"002912.SZ":["in",25.85,10,98.74,98.56,96.93],"003029.SZ":["in",25.96,10,95.45,97.89,99.26],"603926.SH":["watch",31.71,9.99,98.36,99.64,99.68],"002553.SZ":["in",16.41,9.99,98.25,96.77,96.07],"000837.SZ":["watch",16.08,9.99,99.98,99.94,99.78],"603112.SH":["watch",28.43,9.98,99.22,98.33,99.9],"002212.SZ":["watch",10.25,9.98,100,99.96,99.82],"000795.SZ":["watch",11.69,9.97,99.84,99.86,99.1],"002520.SZ":["in",8.72,9.96,98.76,98.52,97.61],"301368.SZ":["out",50.78,9.87,93.54,98.66,98.66],"603809.SH":["in",11.23,9.56,97.75,97.23,98.6],"000573.SZ":["watch",7.9,8.52,99.9,100,99.96],"688489.SH":["in",58.8,8.49,96.26,99.9,99.86],"688023.SH":["watch",63.34,8.37,98.44,99.7,99.54],"688077.SH":["watch",28.79,8.07,99.74,99.48,95.87],"300546.SZ":["in",18.81,7.92,98.98,98.94,98.31],"300768.SZ":["watch",20.66,7.89,99.3,99.58,99.56],"688229.SH":["watch",64.55,7.76,98.68,98.58,97.45],"300579.SZ":["in",29.99,7.68,96.65,98.76,98.05],"301160.SZ":["watch",37.58,7.68,99.56,98.29,98.58],"300659.SZ":["in",12.68,7.64,98.31,98.62,97.89],"001226.SZ":["in",49.41,7.62,98.11,96.83,95.85],"603829.SH":["in",14.19,7.58,95.49,96.49,97.53],"603696.SH":["watch",15.16,7.52,97.71,98.11,98.4],"301053.SZ":["in",23.78,7.46,99.76,98.74,96.29],"688435.SH":["watch",39.28,7.44,98.84,99.98,99.8],"603138.SH":["in",15.6,7.44,98.9,97.13,95.75],"301024.SZ":["in",30.08,7.43,97.39,96.41,97.47],"688046.SH":["in",36.14,7.3,98.15,99.04,97.05],"603221.SH":["in",18.09,7.1,99.88,98.54,96.37],"603969.SH":["in",6.09,7.03,99.24,97.15,96.21],"300461.SZ":["in",59.89,6.97,97.65,99.28,99.08],"300508.SZ":["watch",66.5,6.9,99.2,99.82,98.86],"300909.SZ":["watch",48.41,6.7,98.33,99.2,97.55],"601360.SH":["watch",10.02,6.48,97.33,98.92,98.17],"600135.SH":["watch",7.6,6.44,99.28,98.4,97.91],"300454.SZ":["watch",177.62,6.36,98.86,99.22,99.24],"301216.SZ":["in",16.99,6.32,95.11,98.5,97.19],"603073.SH":["in",20.17,6.27,97.01,96.23,96.85],"002268.SZ":["in",31.55,6.23,98.78,99.54,100],"300465.SZ":["in",11.77,6.23,97.63,98.19,97.77],"688030.SH":["in",22.3,6.19,95.29,98.48,99.66],"603976.SH":["in",23.31,5.95,99.12,97.71,96.03],"688225.SH":["in",19.35,5.74,98.94,99.66,98.98],"688265.SH":["in",50.51,5.65,99.6,99.36,97.15],"688152.SH":["watch",39.55,5.52,99.34,99.3,98.29],"301141.SZ":["watch",45.86,5.52,98.48,98.88,96.79],"300188.SZ":["in",12.14,5.47,96.39,97.25,96.59],"300311.SZ":["in",5.72,5.34,98.56,98.23,97.17],"300333.SZ":["in",10.62,5.25,99.44,98.27,96.41],"002987.SZ":["in",12.87,5.15,96.49,98.31,98.68],"002232.SZ":["in",15.6,5.12,98.64,97.69,97.63],"301148.SZ":["watch",62.99,4.83,99.26,99.8,98.52],"002139.SZ":["watch",12.99,4.59,98.4,99.24,98.8],"600320.SH":["watch",5.38,4.47,97.57,96.45,98.09],"300921.SZ":["watch",17.69,4.3,98.6,99.42,99.28],"001332.SZ":["in",23.17,4.28,96.85,95.57,95.17],"000026.SZ":["watch",31.8,4.19,98.27,97.91,96.75],"603298.SH":["watch",29.4,4.18,98.13,98.36,97.75],"603232.SH":["watch",26.54,4.08,99.86,99.74,99.84],"000700.SZ":["out",20.56,4.05,94.06,98.42,97.11],"688171.SH":["watch",27.27,4,98.66,97.67,98.94],"603122.SH":["in",11.73,3.81,99.16,95.95,97.43],"002017.SZ":["watch",21.17,3.72,99.54,99.52,99.88],"301119.SZ":["in",30.76,3.53,98.54,97.27,97.59],"600626.SH":["in",4.52,3.43,99,96.69,96.13],"603719.SH":["watch",10.85,3.33,96.23,97.43,97.87],"688692.SH":["watch",205.77,3.11,97.67,98.05,96.83],"603009.SH":["watch",80.32,2.87,97.89,96.51,99.46],"300488.SZ":["watch",54.1,2.85,99.92,99.92,99.6],"300320.SZ":["out",10.14,2.74,94.6,99.18,98.34],"600579.SH":["in",7.22,2.7,99.04,96.39,95.51],"002104.SZ":["watch",12.78,2.65,99.8,99.62,99.52],"300348.SZ":["in",10.26,2.5,97.47,97.93,97.81],"600571.SH":["in",12.29,2.42,97.29,97.57,99.12],"002979.SZ":["in",62,2.12,95.53,97.63,97.21],"002645.SZ":["out",15.2,2.08,99.64,98.84,93.28],"688697.SH":["watch",14.26,2.08,98.09,98.44,98.01],"601882.SH":["watch",23.18,2.07,98.19,97.05,96.25],"688073.SH":["in",76.16,2,96.33,99,95.69],"605080.SH":["watch",25.2,1.86,96.35,97.11,97.01],"603106.SH":["in",7.31,1.81,98.17,96.37,95.81],"603712.SH":["out",13.55,1.8,73.84,99.06,97.93],"002530.SZ":["watch",8.06,1.77,97.35,98.6,97.69],"603072.SH":["out",30.11,1.65,96.01,95.51,86.26],"688215.SH":["out",45.59,1.58,52.04,92.34,98.78],"688010.SH":["out",25.9,1.57,85.58,96.35,95.97],"301261.SZ":["in",92.65,1.51,99.42,97.97,95.79],"002472.SZ":["watch",56.28,1.3,96.31,98.8,98.74],"688667.SH":["watch",148.48,1.26,98.21,97.99,99.16],"688320.SH":["watch",39.5,1.02,97.83,98.17,97.41],"603291.SH":["watch",8.05,0.88,98.82,96.91,97.27],"688556.SH":["out",8.12,0.87,73.3,98.46,97.83],"600392.SH":["out",16.48,0.86,98.29,96.85,85.88],"000088.SZ":["watch",5.45,0.74,98.34,96.29,96.51],"603173.SH":["watch",38.38,0.68,95.87,95.39,96.69],"002235.SZ":["watch",8.04,0.63,99.78,99.32,98.64],"600256.SH":["out",8.08,0.62,91.94,95.71,97.99],"600843.SH":["watch",7.52,0.53,99.08,97.31,96.73],"600980.SH":["out",19.37,0.52,95.35,94.1,87.2],"600120.SH":["watch",5.27,0.38,99.4,97.85,98.42],"300748.SZ":["out",26.59,0.34,89.01,96.01,75.13],"300674.SZ":["watch",20.65,0.29,96.89,99.38,99.5],"300960.SZ":["watch",23.11,0.17,99.48,99.78,99.2],"600234.SH":["out",17.72,0.06,97.13,97.41,94.06],"002368.SZ":["out",17.34,-0.12,89.07,99.84,99.18],"600428.SH":["out",13.62,-0.15,94.12,95.87,95],"301603.SZ":["watch",114.99,-0.16,98.42,98.78,98.11],"603755.SH":["watch",30.66,-0.33,96.83,98.96,98.92],"601298.SH":["out",11.57,-0.34,96.19,93.74,93.98],"002338.SZ":["out",46.82,-0.36,94.54,97.47,96.43],"002474.SZ":["watch",6.91,-0.43,99.5,99.12,98.25],"603071.SH":["out",13.69,-0.73,95.79,95.31,94.64],"601018.SH":["out",4.06,-0.73,97.19,94.94,92.74],"003040.SZ":["in",14.39,-0.83,99.58,98.98,96.53],"300583.SZ":["watch",12.41,-0.88,98.7,98.38,97.35],"001325.SZ":["out",40.82,-0.9,92.78,98.82,97.51],"600588.SH":["out",9.62,-0.93,83.19,97.35,95.27],"600201.SH":["watch",14.73,-0.94,95.47,95.81,97.07],"600845.SH":["out",18.62,-0.96,91.86,95.59,95.07],"300017.SZ":["out",19.25,-1.03,81.16,96.65,95.93],"603062.SH":["watch",35.4,-1.12,99.02,97.79,96.61],"002889.SZ":["out",16.23,-1.64,97.25,94.5,96.49],"300066.SZ":["out",4.55,-1.73,96.47,94.76,81.46],"301513.SZ":["watch",68.6,-1.73,98.5,97.49,98.21],"300946.SZ":["watch",50.99,-1.89,97.93,99.44,99.3],"300340.SZ":["watch",8.6,-2.71,99.46,98.25,97.13],"603906.SH":["out",15.5,-2.76,96.41,95.93,94.8],"603196.SH":["out",16.3,-3.03,81.56,97.39,95.91],"002005.SZ":["out",2.14,-3.17,96.93,96.93,93.34],"301662.SZ":["out",61.2,-3.24,96.63,90.15,97.29],"688155.SH":["out",53.44,-3.35,89.55,98.13,98.36],"600868.SH":["watch",2.79,-3.46,98.38,98.09,95.33],"300490.SZ":["out",8.9,-3.47,97.05,87.52,94.16],"600152.SH":["out",6.8,-3.55,98.58,96.03,94.58],"002058.SZ":["out",22.49,-3.89,93.58,90.31,94.26],"688778.SH":["watch",45.18,-3.91,98.01,97.01,98.13],"688577.SH":["out",56.1,-3.94,94.16,99.26,99.62],"688560.SH":["out",11.89,-3.96,96.53,83.47,95.89],"002101.SZ":["watch",9.9,-4.35,99.66,99.5,99],"688499.SH":["out",37.45,-4.54,93.84,92.92,92.42],"002969.SZ":["out",9.44,-5.98,97.31,97.75,92.9],"000985.SZ":["out",15.6,-6.59,45.86,92.52,92.48]}},"2026-12-28":{"previous":"2026-12-25","rows":{"688152.SH":["in",37.48,13.64,98.51,98.78,98.01],"300960.SZ":["in",23.07,11.56,99.78,99.82,99.26],"600120.SH":["in",5.25,10.06,99.24,96.79,98.84],"002235.SZ":["watch",7.99,10.06,99.74,99.5,98.74],"002212.SZ":["watch",9.32,10.04,99.84,99.8,99.84],"600135.SH":["in",7.14,10.02,98.88,97.47,97.19],"000837.SZ":["watch",14.62,10.01,99.96,99.92,99.6],"600234.SH":["in",17.71,10,98.24,97.85,95.18],"002474.SZ":["watch",6.94,9.98,99.7,99.1,98.64],"002645.SZ":["in",14.89,9.97,99.82,98.98,96.47],"600868.SH":["in",2.89,9.89,98.74,98.9,97.25],"301148.SZ":["watch",60.09,9.04,99.94,99.94,98.68],"300488.SZ":["watch",52.6,8.34,99.98,99.98,99.64],"300946.SZ":["watch",51.97,8.27,99.68,99.72,99.68],"300340.SZ":["watch",8.84,7.67,99.86,99.28,98.6],"688171.SH":["in",26.22,7.59,96.65,95.44,99.38],"603062.SH":["in",35.8,7.28,99.72,98.62,97.53],"000888.SZ":["watch",21.25,7.16,99.9,99.78,99.96],"603906.SH":["in",15.94,6.91,99.46,98.25,97.31],"301513.SZ":["watch",69.81,6.84,99.48,99.88,98.39],"002530.SZ":["in",7.92,6.31,98.53,98.64,97.41],"688560.SH":["in",12.38,6.08,97.99,98.49,97.65],"688155.SH":["watch",55.29,5.33,98.7,99.64,99.02],"301603.SZ":["watch",115.18,5.09,99.36,99.36,98.23],"600843.SH":["in",7.48,5.06,99.3,98.03,96.67],"600392.SH":["in",16.34,4.41,99.08,97.91,96.35],"001325.SZ":["watch",41.19,4.23,99.34,99.2,97.01],"688077.SH":["watch",26.64,4.1,99.62,99.24,98.58],"002058.SZ":["in",23.4,3.77,97.23,98.68,96.93],"601360.SH":["in",9.41,3.63,97.45,97.75,97.67],"603232.SH":["in",25.5,3.57,98.66,99.04,99.92],"000088.SZ":["in",5.41,3.44,98.98,97.09,97.47],"300490.SZ":["in",9.22,3.25,98.13,96.91,96.37],"300583.SZ":["watch",12.52,3.13,99.5,98.84,98.29],"603291.SH":["in",7.98,2.97,98.68,97.81,98.11],"688162.SH":["out",25.82,2.75,85.87,97.63,96.09],"601882.SH":["in",22.71,2.67,98.94,97.65,95.34],"688010.SH":["in",25.5,2.53,96.43,96.71,96.45],"300909.SZ":["in",45.37,2.53,95.04,99.06,95.2],"688577.SH":["watch",58.4,2.46,99.22,99.9,99.78],"300768.SZ":["watch",19.15,2.3,98.05,99.26,99.42],"603112.SH":["watch",25.85,1.97,96.41,96.95,99.86],"301662.SZ":["watch",63.25,1.88,97.95,99.14,98.31],"300454.SZ":["watch",167,1.82,98.11,98.92,99.24],"688433.SH":["watch",66.54,1.81,98.9,98.66,95.04],"300320.SZ":["watch",9.87,1.75,99.52,99.38,98.09],"600980.SH":["in",19.27,1.64,97.31,95.28,96.75],"603072.SH":["in",29.62,1.58,97.39,96.47,96.01],"605080.SH":["in",24.74,1.52,95.12,97.59,96.97],"002139.SZ":["watch",12.42,1.47,95.02,99.4,98.7],"688692.SH":["in",199.56,1.43,97.25,97.97,95.56],"600320.SH":["watch",5.15,1.38,97.63,97.07,97.49],"300017.SZ":["watch",19.45,1.25,95.5,98.51,97.73],"601298.SH":["in",11.61,1.22,97.87,96.35,96.39],"603298.SH":["watch",28.22,1.22,98.09,98.56,97.83],"688778.SH":["watch",47.02,1.16,99.58,99.7,99.16],"300748.SZ":["watch",26.5,1.15,96.77,97.51,96.31],"000573.SZ":["watch",7.28,1.11,99.92,100,99.9],"002439.SZ":["watch",17.6,1.09,97.21,98.21,99.06],"688320.SH":["watch",39.1,0.83,98.82,98.33,95.83],"688697.SH":["watch",13.97,0.72,99.54,98.94,97.23],"300953.SZ":["out",113.5,0.66,95.32,97.83,87.06],"603173.SH":["in",38.12,0.5,97.93,95.12,97.61],"601018.SH":["in",4.09,0.49,98.47,96.39,95.44],"300348.SZ":["out",10.01,0.4,94.98,97.43,96.99],"603071.SH":["in",13.79,0.15,98.96,96.81,96.85],"300461.SZ":["out",55.99,0.14,90.05,99.62,98.51],"600845.SH":["in",18.8,0.11,97.73,97.29,95.24],"688667.SH":["watch",146.63,0.1,98.64,98.53,98.92],"688225.SH":["out",18.3,0.05,92.03,99.56,99.28],"301141.SZ":["watch",43.46,-0.09,99.28,98.54,99.3],"603284.SH":["watch",36.51,-0.22,97.07,96.55,95.02],"600152.SH":["watch",7.05,-0.28,99.56,98.13,97.13],"301608.SZ":["out",56.46,-0.34,92.96,99.3,98.03],"600201.SH":["watch",14.87,-0.4,97.57,97.77,97.69],"688017.SH":["out",323.37,-0.47,96.55,96.99,84.95],"002979.SZ":["out",60.71,-0.51,94.74,98.47,97.05],"688556.SH":["watch",8.05,-0.62,96.01,99.6,96.17],"688160.SH":["out",112.95,-0.72,94.1,98.27,88.4],"600256.SH":["in",8.03,-0.74,95.3,96.73,98.66],"688499.SH":["watch",39.23,-0.81,98.72,98.05,97.43],"603719.SH":["watch",10.5,-0.85,99.26,96.13,97.63],"600366.SH":["out",10.46,-0.85,97.15,97.21,94.56],"300066.SZ":["watch",4.63,-0.86,98.92,96.23,96.87],"300921.SZ":["watch",16.96,-0.93,96.45,99.48,99.12],"600428.SH":["watch",13.64,-0.94,97.75,97.53,96.41],"300369.SZ":["out",15.61,-1.08,76.58,98.07,99.46],"600588.SH":["watch",9.71,-1.12,97.79,98.45,96.13],"603755.SH":["watch",30.76,-1.16,99.76,98.86,98.82],"301119.SZ":["out",29.71,-1.36,96.93,97.23,93.7],"603009.SH":["watch",78.08,-1.54,97.01,96.05,99.76],"688023.SH":["watch",58.45,-1.55,95.79,99.46,99.48],"301160.SZ":["watch",34.9,-1.66,99.02,98.23,97.39],"002472.SZ":["watch",55.56,-1.66,98.29,99.44,98.94],"688229.SH":["watch",59.9,-1.67,96.47,97.49,95.4],"002987.SZ":["out",12.24,-1.77,91.67,97.27,98.43],"603809.SH":["out",10.25,-1.91,95,97.19,96.03],"301047.SZ":["out",101.89,-2.39,79.85,98.76,91.07],"603337.SH":["out",43.75,-2.43,83.64,93.42,86.94],"300188.SZ":["out",11.51,-2.46,77.94,95.1,95.59],"301600.SZ":["out",81.84,-2.57,76.52,93.96,98.62],"688030.SH":["out",21,-2.73,37.15,97.25,99.8],"301368.SZ":["watch",46.22,-2.76,96.25,98.19,96.61],"002017.SZ":["watch",20.41,-2.81,97.05,98.29,99.88],"301072.SZ":["out",42.55,-2.88,95.85,91.87,95.58],"002101.SZ":["watch",10.35,-2.91,100,99.86,99.52],"688435.SH":["watch",36.56,-2.97,99.6,99.96,99.74],"300580.SZ":["out",18.88,-2.98,86.67,96.89,92.55],"300508.SZ":["watch",62.21,-3.11,99.18,99.76,98.49],"603196.SH":["watch",16.81,-3.17,99.1,98.74,97.81],"301225.SZ":["out",85.99,-3.25,97.13,93.72,98.96],"688215.SH":["watch",44.88,-3.26,97.49,96.31,98.56],"300952.SZ":["out",20.25,-3.3,88.78,96.11,90.53],"002368.SZ":["watch",17.36,-3.56,98.43,99.84,99.54],"300100.SZ":["out",27.21,-3.58,94.08,99.52,98.41],"603106.SH":["out",7.18,-3.75,96.79,95.14,94.62],"300258.SZ":["out",12.25,-3.85,91.01,98.72,99.4],"688489.SH":["out",54.2,-3.99,74.25,97.61,99.98],"300465.SZ":["out",11.08,-4.24,56.56,95.77,95.38],"301268.SZ":["out",10.26,-4.65,98.84,98.15,92.96],"603712.SH":["watch",13.31,-4.93,96.71,99.02,97.99],"603383.SH":["out",28.4,-5.14,90.63,95.67,95.54],"603696.SH":["watch",14.1,-5.37,99.06,95.26,96.71],"603119.SH":["out",68.84,-5.57,67.37,98.96,96.95],"301229.SZ":["watch",12.02,-5.65,96.89,99.34,98.8],"300674.SZ":["watch",20.59,-5.77,96.29,99.12,99.58],"002482.SZ":["out",1.14,-5.79,99.64,99.54,94.84],"002338.SZ":["watch",46.99,-5.79,99.4,98.41,97.21],"603122.SH":["out",11.3,-5.83,97.41,93.12,95.42],"603926.SH":["watch",28.83,-5.91,96.73,99.74,99.66],"688565.SH":["out",9.1,-5.99,56.11,93.28,94.32],"603307.SH":["out",31,-6.51,89.62,99.22,99.7],"003026.SZ":["out",27.04,-6.63,92.13,93.88,81.32],"300809.SZ":["out",24.65,-6.98,94.6,97.87,97.03],"603335.SH":["out",5.51,-7.08,84.17,98.6,97.37],"000026.SZ":["watch",30.52,-7.21,96.05,98.37,98.53],"002104.SZ":["watch",12.45,-7.3,99.2,98.8,99.56],"000795.SZ":["watch",10.63,-7.32,99.88,99.68,99.1],"688651.SH":["out",30.7,-7.47,32.53,97.41,99.82],"603080.SH":["out",34.3,-7.57,94.14,99.66,99.94],"000700.SZ":["watch",19.76,-8.35,97.65,98.31,97.55],"002724.SZ":["out",11.47,-8.46,30.8,96.27,96.63],"002969.SZ":["watch",10.04,-9.96,99.04,99.18,95.14],"000985.SZ":["watch",16.7,-9.97,98.86,97.11,97.11],"002889.SZ":["watch",16.5,-9.98,98.58,95.79,97.93],"001326.SZ":["out",63.09,-10,87.32,97.33,80.07],"603221.SH":["out",16.89,-10.02,97.97,97.01,90.97],"002086.SZ":["out",6.35,-10.06,98.39,66.77,99.36],"002681.SZ":["out",4.38,-10.06,46.88,87.82,88.14],"002005.SZ":["watch",2.21,-10.16,98.54,97.73,96.21]}},"2026-12-25":{"previous":"2026-12-24","rows":{"300340.SZ":["in",8.21,20.03,98.78,97.85,96.73],"300066.SZ":["in",4.67,15.02,98.72,96.41,97.57],"301662.SZ":["in",62.08,10.76,96.17,98.9,97.73],"002889.SZ":["in",18.33,10.02,99.56,98.31,98.84],"000985.SZ":["in",18.55,10.02,99.66,99.1,98.41],"603221.SH":["in",18.77,10.02,99.84,98.92,97.21],"002101.SZ":["watch",10.66,10.01,100,99.9,99.34],"002212.SZ":["watch",8.47,10,99.52,99.16,99.56],"002235.SZ":["in",7.26,10,97.49,97.21,96.53],"002104.SZ":["in",13.43,9.99,99.88,98.86,99.5],"002439.SZ":["in",17.41,9.98,98.59,96.95,98.72],"600152.SH":["in",7.07,9.95,98.98,98.05,96.91],"002474.SZ":["in",6.31,9.93,98.13,95.85,96.03],"001326.SZ":["in",70.1,9.74,99.44,98.98,96.99],"688435.SH":["watch",37.68,9.73,99.94,99.96,99.76],"688229.SH":["in",60.92,9.27,98.23,97.05,97.03],"688778.SH":["in",46.48,9.03,98.47,99.68,98.92],"301513.SZ":["in",65.34,8.27,97.59,99.3,97.27],"000795.SZ":["watch",11.47,8,99.98,99.86,99.32],"688225.SH":["in",18.29,7.91,99.48,99.18,99.22],"000888.SZ":["watch",19.83,7.42,99.82,99.7,99.86],"688499.SH":["in",39.55,7.33,98.57,98.01,96.85],"002482.SZ":["in",1.21,7.08,99.9,99.48,95.4],"300921.SZ":["watch",17.12,7.07,99.7,99.26,98.9],"000837.SZ":["watch",13.29,6.92,99.68,99.6,99.08],"688651.SH":["in",33.18,6.86,97.51,97.95,99.9],"301141.SZ":["in",43.5,6.77,99.16,98.19,99.02],"002338.SZ":["in",49.88,6.33,99.64,98.94,98.74],"002969.SZ":["watch",11.15,6.29,99.78,99.64,98.37],"000026.SZ":["watch",32.89,6.1,99.2,99.36,99.36],"688077.SH":["in",25.59,5.83,98.96,98.43,97.81],"603383.SH":["in",29.94,5.13,98.74,97.49,96.23],"300768.SZ":["watch",18.72,5.11,99.18,98.72,99.04],"688023.SH":["watch",59.37,5.08,99.72,99.22,99.58],"300454.SZ":["in",164.01,4.96,98.29,98.27,99.24],"300188.SZ":["in",11.8,4.61,95.52,95.87,96.21],"300369.SZ":["in",15.78,4.57,97.33,97.29,99.78],"688155.SH":["in",52.49,4.48,96.41,99.4,98.47],"688030.SH":["in",21.59,4.25,96.27,95.78,99.8],"600201.SH":["in",14.93,3.82,95.32,98.37,96.47],"300583.SZ":["in",12.14,3.41,99.12,98.25,96.75],"300946.SZ":["watch",48,2.98,99.38,98.8,99.68],"600366.SH":["in",10.55,2.93,97.45,97.23,95.24],"600428.SH":["in",13.77,2.76,96.83,97.69,96.61],"300348.SZ":["in",9.97,2.57,98.37,96.65,95.5],"002005.SZ":["watch",2.46,2.5,99.36,99.12,97.99],"300465.SZ":["in",11.57,2.3,98.88,96.93,96.27],"300960.SZ":["out",20.68,2.27,93.36,99.38,97.53],"301603.SZ":["watch",109.6,1.74,98.05,98.49,97.41],"603719.SH":["in",10.59,1.63,98.84,96.39,96.77],"301148.SZ":["in",55.11,1.49,99.76,99.44,95.16],"301608.SZ":["watch",56.65,1.4,96.55,99.24,97.83],"603712.SH":["watch",14,1.38,99.4,99.5,98.03],"603106.SH":["in",7.46,0.95,98.27,96.71,95.36],"300809.SZ":["watch",26.5,0.8,99.1,99.04,99],"300488.SZ":["watch",48.55,0.71,99.92,99.84,99.46],"002987.SZ":["in",12.46,0.65,98.21,97.39,98.01],"002017.SZ":["watch",21,0.57,97.97,98.57,99.88],"300017.SZ":["in",19.21,0.52,96.79,96.47,96.79],"000700.SZ":["watch",21.56,0.51,99.3,99.2,99.14],"600588.SH":["in",9.82,0.41,99.06,98.09,95.34],"600320.SH":["in",5.08,0.4,96.07,97.53,95.95],"300508.SZ":["watch",64.21,0.33,98.92,99.94,98.82],"603696.SH":["in",14.9,0.27,99.22,97.11,97.97],"603009.SH":["in",79.3,0.11,97.05,95.28,99.82],"603196.SH":["watch",17.36,-0.29,98.76,99.08,97.77],"603119.SH":["watch",72.9,-0.48,97.53,99.76,98.61],"603122.SH":["in",12,-0.5,99.14,95.1,96.37],"688667.SH":["watch",146.48,-0.62,96.89,99.06,98.66],"688489.SH":["watch",56.45,-0.65,99.32,98.59,100],"688433.SH":["watch",65.36,-0.7,98.33,99.46,97.91],"002472.SZ":["watch",56.5,-0.7,99.02,99.58,99.28],"603335.SH":["watch",5.93,-1,96.35,99.34,98.57],"300748.SZ":["in",26.2,-1.02,95.87,96.67,95.54],"688320.SH":["watch",38.78,-1.05,98.41,98.47,97.67],"301600.SZ":["in",84,-1.4,95.62,95.58,98.53],"003026.SZ":["watch",28.96,-1.46,97.13,97.37,95.83],"603926.SH":["watch",30.64,-1.54,99.54,99.82,99.62],"300258.SZ":["watch",12.74,-1.55,98.31,99.92,99.52],"002139.SZ":["watch",12.24,-1.61,97.77,99.28,98.17],"603112.SH":["watch",25.35,-1.63,97.27,97.77,99.74],"603284.SH":["in",36.59,-1.8,97.07,96.49,95.02],"300100.SZ":["watch",28.22,-2.01,99.42,99.56,99.3],"000573.SZ":["watch",7.2,-2.17,99.96,100,99.92],"002979.SZ":["watch",61.02,-2.32,97.03,98.45,98.15],"688577.SH":["watch",57,-2.5,99.74,99.78,99.84],"301160.SZ":["watch",35.49,-2.55,98.61,99.52,98.39],"688017.SH":["watch",324.9,-2.61,97.71,95.08,97.01],"603337.SH":["in",44.84,-2.99,95.68,96.03,95.52],"603755.SH":["watch",31.12,-3.11,99.62,98.74,98.27],"301033.SZ":["out",56.34,-3.28,95.76,94.86,94.8],"301024.SZ":["out",28.7,-3.3,96.95,94.1,96.31],"002723.SZ":["out",7.85,-3.33,91.53,93.12,98.86],"688697.SH":["watch",13.87,-3.41,99,98.68,97.65],"300580.SZ":["watch",19.46,-3.42,96.31,98.15,96.39],"301072.SZ":["in",43.81,-3.5,98.07,97.91,95.04],"603298.SH":["watch",27.88,-3.6,97.95,98.17,96.63],"300461.SZ":["watch",55.91,-3.65,97.65,99.74,99.4],"300674.SZ":["watch",21.85,-3.74,99.86,99.72,99.54],"300952.SZ":["watch",20.94,-3.86,98.19,96.91,96.59],"603080.SH":["watch",37.11,-3.86,99.5,99.98,99.96],"003043.SZ":["out",47.54,-3.88,97.41,96.99,94.84],"301047.SZ":["watch",104.39,-3.97,99.24,99,95.7],"688162.SH":["watch",25.13,-4.01,97.43,97.19,95.3],"301229.SZ":["watch",12.74,-4.21,99.8,99.62,98.96],"001325.SZ":["watch",39.52,-4.31,99.28,98.51,97.25],"603809.SH":["watch",10.45,-4.39,97.15,98.76,97.95],"688215.SH":["watch",46.39,-4.41,98.53,98.55,99.2],"300415.SZ":["out",20.12,-5.09,91.57,97.65,95.6],"301216.SZ":["out",15.7,-5.14,91.61,98.07,94.04],"605179.SH":["out",24.11,-5.15,65.94,82.7,98.25],"688565.SH":["watch",9.68,-5.19,98.01,97.35,96.65],"688607.SH":["out",36.97,-5.21,94.1,93.64,98.19],"002368.SZ":["watch",18,-5.36,99.6,99.8,99.66],"600933.SH":["out",17.88,-5.6,91.65,94.16,98.8],"688160.SH":["watch",113.77,-5.79,95.44,97.89,95.32],"301225.SZ":["watch",88.88,-6.11,97.75,97.03,99.38],"300953.SZ":["watch",112.76,-6.23,97.81,97.55,95.18],"301368.SZ":["watch",47.53,-6.8,97.37,99.66,98.62],"301119.SZ":["watch",30.12,-6.92,98.94,97.79,95.1],"301193.SZ":["out",18.51,-6.98,94.82,95.34,92.63],"688203.SH":["out",23.16,-7.03,95.36,89.38,99.26],"002086.SZ":["watch",7.06,-7.23,97.99,98.13,99.64],"688556.SH":["watch",8.1,-7.32,99.34,99.54,98.43],"300473.SZ":["out",56.63,-7.51,97.85,98.41,84.22],"300320.SZ":["watch",9.7,-7.79,99.26,98.96,98.51],"301268.SZ":["watch",10.76,-7.8,99.08,98.7,96.43],"603307.SH":["watch",33.16,-7.89,98.35,99.88,99.48],"301655.SZ":["out",20.16,-7.95,98.62,97.83,92.31],"600571.SH":["out",11.54,-9.06,98.03,59.57,98.29],"300980.SZ":["out",14.73,-9.52,90.85,93.96,85.39],"002724.SZ":["watch",12.53,-9.6,96.09,97.71,98.45],"002583.SZ":["out",10.04,-9.96,66.9,97.17,97.35],"002765.SZ":["out",7.05,-9.96,74.35,97.57,95.14],"002681.SZ":["watch",4.87,-9.98,95.95,97.87,96.25],"605118.SH":["out",25.32,-9.99,92.69,90.33,87.54],"002432.SZ":["out",62.19,-10,66.76,96.81,97.75],"605208.SH":["out",12.96,-10,73.89,98.21,98.59],"603051.SH":["out",31.66,-10.01,69.75,97.31,98.23],"603135.SH":["out",9.34,-10.02,94.22,98.53,96.51],"300836.SZ":["out",37.21,-13.85,94.2,93.62,92.15]}},"2026-12-24":{"previous":"2026-12-23","rows":{"301160.SZ":["in",36.42,20,98.36,99.54,98.58],"301119.SZ":["in",32.36,19.99,98.96,98.15,98.5],"300488.SZ":["watch",48.21,19.15,99.86,99.88,99.28],"300953.SZ":["in",120.25,17.88,98.72,98.17,97.89],"688433.SH":["in",65.82,17.68,95.19,99.06,98.38],"301229.SZ":["watch",13.3,16.56,99.66,99.86,99.2],"300674.SZ":["watch",22.7,15.52,99.94,99.78,99.76],"301225.SZ":["in",94.66,13.86,98.48,98.46,99.78],"688017.SH":["in",333.6,13.53,97.01,95.99,97.99],"688320.SH":["in",39.19,13.07,97.25,97.43,98.11],"300320.SZ":["watch",10.52,12.88,99.6,99.46,98.84],"300508.SZ":["in",64,12.26,97.23,99.9,99.3],"688556.SH":["watch",8.74,11.76,99.8,99.76,98.94],"688577.SH":["watch",58.46,11.65,99.62,99.82,99.92],"300100.SZ":["watch",28.8,11.03,99.36,99.68,99.24],"002005.SZ":["in",2.4,10.09,99.78,99.38,95.81],"688435.SH":["watch",34.34,10.06,99.96,99.52,99.48],"002017.SZ":["watch",20.88,10.01,99.5,99.36,99.88],"000026.SZ":["in",31,10.01,97.09,97.47,98.8],"603926.SH":["watch",31.12,10,99.08,99.84,99.36],"002979.SZ":["in",62.47,10,96.21,98.03,98.17],"000700.SZ":["in",21.45,10,97.41,98.72,98.98],"000837.SZ":["watch",12.43,10,99.04,98.68,98.07],"002212.SZ":["in",7.7,10,95.59,95.07,98.82],"002724.SZ":["watch",13.86,10,99.82,98.48,98.46],"603755.SH":["in",32.12,10,99.72,99.7,97.59],"002472.SZ":["in",56.9,9.99,98.42,99.62,99.16],"002101.SZ":["watch",9.69,9.99,99.88,99.6,97.71],"603112.SH":["in",25.77,9.99,95.93,99.22,99.66],"002086.SZ":["in",7.61,9.97,97.49,95.75,99.02],"600571.SH":["watch",12.69,9.97,99.32,96.71,99.1],"002681.SZ":["watch",5.41,9.96,99.02,99.3,97.79],"002969.SZ":["in",10.49,9.96,98.82,99.18,96.01],"603135.SH":["watch",10.38,9.96,97.97,99.58,97.67],"300461.SZ":["watch",58.03,9.91,97.67,99.8,99.82],"301368.SZ":["watch",51,9.84,99.38,99.74,99.26],"300952.SZ":["in",21.78,9.67,98.17,96.75,98.09],"000573.SZ":["watch",7.36,9.04,100,100,99.94],"002765.SZ":["in",7.83,8.9,96.59,99.2,97.01],"300258.SZ":["in",12.94,8.38,97.37,99.94,99.52],"300980.SZ":["in",16.28,8.1,97.55,97.81,95.03],"003043.SZ":["in",49.46,7.76,98.34,95.47,95.69],"300415.SZ":["in",21.2,7.61,96.83,98.21,95.73],"300473.SZ":["in",61.23,7.42,99.16,99.04,96.93],"603298.SH":["in",28.92,7.11,98.76,98.29,95.21],"300580.SZ":["in",20.15,6.5,95.55,98.13,96.95],"603109.SH":["out",19.96,6.4,99.34,97.61,94.26],"301603.SZ":["watch",107.73,6.37,97.63,96.87,96.99],"301024.SZ":["in",29.68,5.92,98.19,95.55,97.37],"300768.SZ":["in",17.81,5.7,97.57,96.49,98.74],"300946.SZ":["in",46.61,5.64,96.35,96.69,99.6],"301216.SZ":["in",16.55,5.35,97.27,98.25,95.77],"000795.SZ":["watch",10.62,5.25,99.84,99.56,97.97],"688160.SH":["in",120.76,5.02,95.97,98.4,97.65],"603119.SH":["in",73.25,4.94,95.43,99.64,98.54],"688667.SH":["watch",147.39,4.9,98.86,98.54,98.44],"301047.SZ":["watch",108.71,4.86,99.46,99.08,96.33],"688697.SH":["watch",14.36,4.82,99.3,98.38,97.53],"600933.SH":["in",18.94,4.76,95.51,98.11,99],"300809.SZ":["watch",26.29,4.74,98.98,97.39,98.96],"603809.SH":["watch",10.93,4.69,98.66,99.5,97.93],"688651.SH":["out",31.05,4.69,76.75,95.51,99.9],"301608.SZ":["watch",55.87,4.61,97.51,98.64,97.23],"603307.SH":["watch",36,4.56,99.92,99.98,99.44],"003026.SZ":["in",29.39,4.26,97.73,95.53,95.43],"002406.SZ":["out",7.46,4.04,98.33,90.81,96.45],"688023.SH":["watch",56.5,3.9,98.25,97.99,99.34],"688162.SH":["watch",26.18,3.89,97.89,97.23,96.23],"688225.SH":["out",16.95,3.67,94.98,96.81,98.64],"002368.SZ":["watch",19.02,3.59,99.98,99.92,99.84],"300921.SZ":["watch",15.99,3.29,98.6,96.91,98.21],"002139.SZ":["watch",12.44,3.24,99.42,99.32,97.43],"605118.SH":["in",28.13,3.19,97.61,97.55,95.25],"688215.SH":["watch",48.53,2.8,98.7,98.74,99.56],"603051.SH":["watch",35.18,2.57,95.69,98.5,99.14],"301033.SZ":["in",58.25,2.55,97.45,96.77,95.57],"300787.SZ":["out",15.5,2.51,93.94,97.57,98.48],"688607.SH":["watch",39,2.44,95.65,96.53,99.22],"301655.SZ":["in",21.9,2.43,99.48,98.88,95.27],"603173.SH":["out",37.5,2.43,95.07,90.97,94.24],"603080.SH":["watch",38.6,2.41,99.76,99.96,99.98],"688210.SH":["out",27.52,2.3,92.48,98.09,98.78],"688203.SH":["watch",24.91,2.09,98.64,97.65,99.7],"688796.SH":["out",84.2,2.07,91.63,93.26,97.47],"300836.SZ":["watch",43.19,1.96,98.94,98.62,98.34],"603196.SH":["watch",17.41,1.63,98.54,98.8,96.71],"688565.SH":["watch",10.21,1.49,99.26,98.31,97.51],"001325.SZ":["watch",41.3,1.4,99.54,98.86,96.69],"000888.SZ":["watch",18.46,1.37,99.9,99.72,99.46],"301193.SZ":["watch",19.9,1.27,97.19,97.69,95.19],"603335.SH":["watch",5.99,1.18,97.83,99.24,98.33],"688061.SH":["out",40.82,1.04,80.46,91.01,94.28],"688489.SH":["watch",56.82,0.94,99.44,98.78,100],"002268.SZ":["out",27.15,0.85,90.69,96.41,99.96],"301311.SZ":["out",21.41,0.05,96.49,93.32,99.18],"600444.SH":["out",14.48,-0.07,91.76,98.36,96.67],"300960.SZ":["watch",20.22,-0.39,97.13,98.76,95.87],"605208.SH":["watch",14.4,-1.03,96.41,99.42,99.32],"002432.SZ":["watch",69.1,-1.07,97.99,99.66,98.52],"000796.SZ":["out",3.9,-1.76,99.58,97.21,92.46],"603696.SH":["out",14.86,-1.85,99.28,98.7,94.54],"002119.SZ":["out",22.07,-2.35,96.67,87.08,95.59],"603712.SH":["watch",13.81,-2.61,99.52,98.9,96.59],"002723.SZ":["watch",8.12,-2.64,95.83,97.71,99.06],"301268.SZ":["watch",11.67,-2.75,99.64,99.34,97.85],"002583.SZ":["watch",11.15,-2.87,99.1,99.02,98.4],"603677.SH":["out",15.56,-3.29,97.81,96.13,93.4],"300741.SZ":["out",22.93,-3.33,95.33,71.21,98.7],"688077.SH":["out",24.18,-3.55,95.91,94.22,94.96],"002045.SZ":["out",11.56,-3.67,18.75,99.44,95.33],"002918.SZ":["out",9.65,-3.79,98.74,96.35,94.32],"001317.SZ":["out",45.36,-4.79,96.79,97.63,90.45],"603880.SH":["out",9,-4.96,87.26,88.87,99.5],"300959.SZ":["out",66.04,-5.05,91.57,96.19,92.18],"003039.SZ":["out",12.98,-5.74,91.53,97.41,91.86],"000721.SZ":["out",9.53,-6.2,75.61,95.79,99.64],"605179.SH":["watch",25.42,-6.89,97.15,97.13,97.35],"605188.SH":["out",11.46,-8.9,97.93,93.48,84.11],"603293.SH":["out",30.3,-9.01,95.23,95.73,91.47],"603578.SH":["out",9.31,-9.96,98.11,97.05,88.39],"300056.SZ":["out",9.38,-19.97,99.22,93.58,94.94]}},"2026-12-23":{"rows":{"300056.SZ":["in",11.72,19.96,99.96,99.78,99.32],"301193.SZ":["in",19.65,14.58,96.59,98.66,95.71],"603335.SH":["watch",5.92,10.04,99.48,99.66,98.44],"000795.SZ":["in",10.09,10.03,99.62,99.42,97.39],"603696.SH":["in",15.14,10.03,99.64,99.72,97.23],"002017.SZ":["watch",18.98,10.03,98.96,99.56,99.9],"603307.SH":["watch",34.43,10,99.8,99.98,98.82],"603578.SH":["in",10.34,10,99.94,99.62,97.13],"603880.SH":["in",9.47,9.99,96.11,97.63,99.78],"002101.SZ":["in",8.81,9.99,99.42,98.86,95.29],"003039.SZ":["in",13.77,9.98,96.83,99.08,96.35],"002918.SZ":["in",10.03,9.98,99.44,98.7,96.61],"000573.SZ":["watch",6.75,9.93,100,100,99.94],"301268.SZ":["watch",12,8.7,99.9,99.76,98.76],"688077.SH":["in",25.07,8.06,98.88,98.07,97.85],"001317.SZ":["in",47.64,7.86,99.72,99.4,96.37],"688203.SH":["in",24.4,7.77,98.7,99.84,99.82],"002368.SZ":["watch",18.36,7.56,99.98,99.92,99.84],"300836.SZ":["watch",42.36,7.1,99,98.82,98.52],"300960.SZ":["in",20.3,7.01,99.34,99.34,97.33],"688697.SH":["in",13.7,6.78,98.64,98.44,97.59],"002583.SZ":["watch",11.48,5.81,99.88,99.48,99.3],"000888.SZ":["in",18.21,5.5,99.66,99.94,99.68],"688667.SH":["in",140.51,5.48,97.57,98.03,99.14],"300959.SZ":["in",69.55,5.38,99.5,98.8,96.23],"002681.SZ":["in",4.92,5.13,97.55,97.73,95.39],"002119.SZ":["in",22.6,4.78,97.47,96.47,95.65],"002432.SZ":["watch",69.85,4.71,99.46,99.86,99],"603196.SH":["in",17.13,4.51,97.53,99.24,96.33],"603677.SH":["in",16.09,4.48,99.1,98.23,95.85],"002723.SZ":["in",8.34,4.25,98.21,99.26,99.46],"000721.SZ":["in",10.16,4.21,98.25,99.7,99.92],"300809.SZ":["in",25.1,4.06,97.31,96.67,98.68],"002139.SZ":["watch",12.05,4.06,99.12,98.98,97.25],"603080.SH":["watch",37.69,3.49,99.92,99.96,99.98],"605208.SH":["watch",14.55,3.34,98.86,99.82,99.62],"001325.SZ":["in",40.73,3.24,99.54,98.88,96.47],"688565.SH":["watch",10.06,3.18,99.38,98.72,97.71],"301148.SZ":["out",54.4,3.03,99.76,99.44,91.29],"605188.SH":["watch",12.58,2.95,99.7,99,97.03],"300674.SZ":["watch",19.65,2.77,99.3,99.6,99.28],"603712.SH":["watch",14.18,2.6,99.86,99.36,98.21],"688489.SH":["watch",56.29,2.57,99.78,98.36,100],"603809.SH":["in",10.44,2.55,97.41,99.28,97.29],"600571.SH":["in",11.54,2.21,98.36,95.35,98.54],"603109.SH":["in",18.76,2.12,98.23,95.41,97.17],"603173.SH":["in",36.61,1.75,96.19,95.31,95.11],"300508.SZ":["out",57.01,1.19,90.51,99.54,98.33],"605179.SH":["watch",27.3,1.11,99.52,99.8,99.2],"002406.SZ":["in",7.17,0.84,95.49,96.31,96.09],"603069.SH":["out",13.4,0.22,99.56,99.14,91.19],"603926.SH":["watch",28.29,-0.07,97.67,99.52,99.16],"688796.SH":["in",82.49,-0.23,96.47,96.33,97.91],"688607.SH":["in",38.07,-0.63,97.29,99.16,98.88],"300921.SZ":["watch",15.48,-0.64,98.92,95.99,98.34],"600335.SH":["out",5.72,-1.04,96.65,97.89,93.7],"000700.SZ":["out",19.5,-1.07,96.53,94.5,97.57],"300741.SZ":["in",23.72,-1.17,97.37,97.29,99.44],"301603.SZ":["in",101.28,-1.19,95.99,95.17,95.33],"300382.SZ":["out",11.43,-1.21,94.18,98.78,96.41],"688215.SH":["watch",47.21,-1.28,98.01,98.4,99.5],"300100.SZ":["watch",25.94,-1.29,99.02,98.5,98.64],"300787.SZ":["watch",15.12,-1.31,97.45,98.27,99.34],"002472.SZ":["out",51.73,-1.47,90.85,98.6,98.13],"300768.SZ":["out",16.85,-1.92,97.19,94.42,98.38],"603293.SH":["watch",33.3,-1.94,99.16,99.2,96.83],"603178.SH":["out",16.29,-1.99,97.89,95.79,94.46],"002987.SZ":["out",11.75,-2,96.77,91.51,96.67],"002268.SZ":["watch",26.92,-2.04,98.31,98.05,99.96],"301229.SZ":["watch",11.41,-2.14,98.29,99.3,97.35],"000837.SZ":["watch",11.3,-2.16,96.51,96.17,96.07],"300454.SZ":["out",151.08,-2.25,94.9,94.92,98.72],"301311.SZ":["in",21.4,-2.28,97.51,96.79,99.4],"688162.SH":["in",25.2,-2.44,97.63,96.43,95.23],"688577.SH":["watch",52.36,-2.57,99.22,99.22,99.76],"603119.SH":["out",69.8,-2.76,92.2,99.06,98.15],"002979.SZ":["out",56.79,-2.77,47.96,93.84,96.11],"688225.SH":["watch",16.35,-2.79,97.81,96.21,98.6],"301608.SZ":["watch",53.41,-2.89,99.04,98.38,96.21],"000796.SZ":["watch",3.97,-2.93,99.74,99.02,96.01],"603098.SH":["out",12.14,-2.96,84.35,94.6,95.41],"688160.SH":["out",114.99,-2.96,93.74,97.91,95.73],"300488.SZ":["watch",40.46,-2.97,98.5,98.68,97.83],"300461.SZ":["watch",52.8,-3.05,98.54,98.56,99.38],"605133.SH":["out",27.07,-3.11,98.33,94.46,97.93],"301210.SZ":["out",30.57,-3.14,94.12,95.65,97.89],"600444.SH":["watch",14.49,-3.21,98.52,98.9,97.19],"688023.SH":["watch",54.38,-3.58,99.26,97.99,99.22],"300320.SZ":["watch",9.32,-3.62,98.94,97.93,97.87],"300608.SZ":["out",10.71,-3.95,69.01,96.87,96.79],"002724.SZ":["watch",12.6,-3.96,99.84,98.17,96.15],"300946.SZ":["out",44.12,-4.19,95.87,93.58,99.42],"300224.SZ":["out",14.42,-4.31,94.94,98.21,95.79],"000881.SZ":["out",6.56,-4.65,98.48,95.77,90.47],"003021.SZ":["out",109.72,-4.67,71.72,98.33,97.51],"603135.SH":["watch",9.44,-4.84,95.17,98.84,95.77],"600468.SH":["out",5.7,-4.84,96.97,94.06,92.42],"301368.SZ":["watch",46.43,-4.86,97.77,98.94,98.58],"301047.SZ":["watch",103.67,-5.05,99.4,98.52,95.19],"301252.SZ":["out",59.22,-5.37,92.7,95.37,98.09],"301234.SZ":["out",122.88,-5.49,89.63,98.34,94.12],"688097.SH":["out",50.98,-5.61,75.05,97.35,94.18],"688556.SH":["watch",7.82,-5.67,98.9,99.1,98.11],"688651.SH":["watch",29.66,-5.99,97.59,99.46,99.88],"688061.SH":["watch",40.4,-6.02,95.05,95.93,95.07],"603400.SH":["out",35.36,-6.03,62.29,97.33,93.94],"300369.SZ":["out",14.54,-6.5,95.83,90.77,99.66],"688155.SH":["out",49,-6.67,93.56,98.11,96.81],"603051.SH":["watch",34.3,-6.69,98.84,97.69,99.72],"688210.SH":["watch",26.9,-6.76,99.24,98.48,98.94],"300992.SZ":["out",23.61,-6.86,95.55,94.96,96.13],"002163.SZ":["out",6.84,-7.82,97.93,96.93,87.9],"002467.SZ":["out",6.76,-8.77,71.59,99.64,99.74],"688435.SH":["watch",31.2,-8.77,99.82,99.12,99.04],"600376.SH":["out",2.93,-9.85,12.18,98.76,95.13],"000586.SZ":["out",10.22,-9.96,71.13,95.07,91.57],"600877.SH":["out",11.74,-9.97,18.55,93.26,96.99],"002045.SZ":["watch",12,-9.98,95.67,99.74,97.67],"003013.SZ":["out",24.44,-10.01,13.16,99.04,99.06]}}};}
})();
