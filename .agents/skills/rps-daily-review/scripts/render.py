import argparse
import math
import re
from datetime import date
import json
from pathlib import Path
from html import escape

parser = argparse.ArgumentParser(description="Render a standalone daily RPS snapshot")
parser.add_argument("snapshot", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("--periods", type=int, nargs=3, default=(5, 10, 20))
parser.add_argument("--threshold", type=float, default=95)
args = parser.parse_args()
assets = Path(__file__).resolve().parent
data = json.loads(args.snapshot.read_text(encoding="utf-8"))
# Validate the snapshot before touching an existing published page.
session = date.fromisoformat(data["session"])
baseline = date.fromisoformat(data["baseline"])
if session <= baseline or session.isoformat() != data["session"] or baseline.isoformat() != data["baseline"]:
    raise ValueError("复盘日期或对比日期无效")
if not 0 < data["eligible"] <= data["total"] or not 0 <= data["missingHistory"] <= data["total"]:
    raise ValueError("排名覆盖统计无效")
if not 0 < args.threshold <= 100 or not 0 < args.periods[0] < args.periods[1] < args.periods[2]:
    raise ValueError("RPS 周期或阈值无效")
seen = set()
for row in data["rows"]:
    symbol = row["symbol"]
    if not re.fullmatch(r"[0-9]{6}\.(SH|SZ|BJ)", symbol) or symbol in seen:
        raise ValueError(f"股票代码无效或重复 {symbol}")
    seen.add(symbol)
    if not row["name"].strip() or not math.isfinite(row["close"]) or row["close"] <= 0 or not math.isfinite(row["changePct"]):
        raise ValueError(f"简称或行情无效 {symbol}")
    if len(row["rps"]) != 3 or not all(0 <= score <= 100 for score in row["rps"]):
        raise ValueError(f"RPS 数据无效 {symbol}")
    if row["before"] not in range(4) or row["after"] not in range(4) or 3 not in (row["before"], row["after"]):
        raise ValueError(f"进出池状态无效 {symbol}")
if len(seen) > data["eligible"]:
    raise ValueError("复盘记录超过排名样本数")

pool = [row for row in data["rows"] if row["after"] == 3]
inbound = [row for row in pool if row["before"] != 3]
outbound = [row for row in data["rows"] if row["after"] != 3 and row["before"] == 3]
levels = ("未达标", "一线红", "双线红", "三线红")
rows = []
periods = args.periods
threshold = args.threshold
market_counts = data["marketCounts"]
market_label = "沪深北" if "BJ" in market_counts else "沪深"
market_names = {"SH": "沪市", "SZ": "深市", "BJ": "北交所"}
market_coverage = "，".join(
    f"{label} {market_counts[code]} 只" for code, label in market_names.items() if code in market_counts
)
period_label = "／".join(map(str, periods))
for row in data["rows"]:
    status = ("out" if row["after"] != 3 else "in" if row["before"] != 3 else "watch")
    label = {"out": "调出", "in": "调入", "watch": "持续在池"}[status]
    scores = "".join(f'<td class="rule-value{" hot" if n >= threshold else ""}">{n:.2f}</td>' for n in row["rps"])
    change_class = "up" if row["changePct"] > 0 else "down" if row["changePct"] < 0 else ""
    change_sign = "+" if row["changePct"] > 0 else ""
    rows.append(
        f'<tr data-flow="{status}" data-search="{escape(row["name"] + " " + row["symbol"], quote=True)}"{" hidden" if status == "out" else ""}>'
        f'<td><strong>{escape(row["name"])}</strong><span class="symbol">{escape(row["symbol"])}</span></td>'
        f'<td><span class="badge {status}">{label}</span></td>'
        f'<td>{levels[row["before"]]} → {levels[row["after"]]}</td>'
        f'<td>{row["close"]:.2f}</td><td class="{change_class}">{change_sign}{row["changePct"]:.2f}%</td>{scores}</tr>'
    )
css = (assets / "review.css").read_text(encoding="utf-8") + """
.market-coverage { margin: -8px 0 20px; color: var(--faint); font-size: 12px; }
#search { max-width: min(220px, 55%); padding: 7px 10px; border-radius: 6px; border: 1px solid var(--line); background: var(--white); }
.up { color: var(--up); font-weight: 700; }
.down { color: var(--down); font-weight: 700; }
"""
filters = (assets / "filters.js").read_text(encoding="utf-8")
html = f'''<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>三线红池 · {escape(data["session"])} 收盘复盘</title>
  <style>
{css}
  </style>
</head>
<body>
  <header class="masthead">
    <div class="frame masthead-inner">
      <a class="brand" href="./index.html"><span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span> 三线红</a>
      <span class="provider">实算快照</span>
    </div>
  </header>
  <main class="frame">
    <section class="overview">
      <div>
        <p class="market-label">{market_label} A 股 <span>·</span> 收盘复盘</p>
        <h1>三线红股票池</h1>
        <p class="rule">{period_label} 日 RPS 均达到 {threshold:g} 分</p>
      </div>
      <div class="review-date">
        <span>复盘交易日</span>
        <time datetime="{data["session"]}">{data["session"]}</time>
        <span>对比 {data["baseline"]} 收盘</span>
      </div>
    </section>
    <section class="metrics" aria-label="股票池筛选">
      <button class="metric current" type="button" data-filter="all" data-title="全部在池" data-count="{len(pool)}" aria-controls="pool-results" aria-pressed="true">
        <span class="metric-label">全部在池</span><strong>{len(pool)}</strong><span class="metric-caption">当日三线均达标</span>
      </button>
      <button class="metric enter" type="button" data-filter="in" data-title="调入" data-count="{len(inbound)}" aria-controls="pool-results" aria-pressed="false">
        <span class="metric-label">调入</span><strong>{len(inbound)}</strong><span class="metric-caption">上一交易日未达标</span>
      </button>
      <button class="metric exit" type="button" data-filter="out" data-title="调出" data-count="{len(outbound)}" aria-controls="pool-results" aria-pressed="false">
        <span class="metric-label">调出</span><strong>{len(outbound)}</strong><span class="metric-caption">上一交易日达标，当日未达标</span>
      </button>
      <div class="metric coverage">
        <span class="metric-label">参与排名</span><strong>{data["eligible"]} / {data["total"]}</strong><span class="metric-caption">已剔除 {data["excludedST"]} 只 ST / *ST</span>
      </div>
    </section>
    <p class="market-coverage">上市范围：{market_coverage}。未参与排名 {data["total"] - data["eligible"]} 只，其中日线未取到 {data["missingHistory"]} 只，其余缺少可比交易日或成交。</p>
    <section class="panel" id="pool-results" aria-labelledby="scope-title">
      <div class="panel-head">
        <div><h2 id="scope-title">全部在池</h2><p id="result-count" role="status">{len(pool)} 只</p></div>
        <input id="search" type="search" placeholder="搜索名称或代码" aria-label="搜索股票名称或代码">
      </div>
      <div id="table-wrap" class="scroller"{' hidden' if not pool else ''}>
        <table>
          <thead><tr><th scope="col">名称 / 代码</th><th scope="col">状态</th><th scope="col">策略变化</th><th scope="col">收盘价（元）</th><th scope="col">收盘涨幅</th><th scope="col">RPS {periods[0]} 日</th><th scope="col">RPS {periods[1]} 日</th><th scope="col">RPS {periods[2]} 日</th></tr></thead>
          <tbody>{"".join(rows)}</tbody>
        </table>
      </div>
      <p class="empty" id="pool-empty"{' hidden' if pool else ''}>本交易日没有符合条件的股票。</p>
    </section>
    <footer class="footer">
      <p>腾讯财经日线 · RPS 使用前复权价格 · 收盘价及涨幅按未复权收盘计算</p>
      <a href="https://github.com/YCenhao/rps-three-line-dashboard#全市场复盘">查看计算口径</a>
    </footer>
  </main>
  <script>
{filters}
  </script>
</body>
</html>
'''
args.output.parent.mkdir(parents=True, exist_ok=True)
args.output.write_text(html, encoding="utf-8")
