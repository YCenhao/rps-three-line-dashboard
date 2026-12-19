"""Generate a close-to-close RPS snapshot from exchange listings and Tencent daily bars."""
import argparse
import csv
import json
import re
import sqlite3
import unicodedata
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, time, timedelta
from math import isfinite
from pathlib import Path
from threading import Lock
from time import monotonic, sleep
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import urlopen

from market import Bar, SHANGHAI
from strategy import calculate

URL = "https://proxy.finance.qq.com/ifzqgtimg/appstock/app/newfqkline/get"
PERIODS = (5, 10, 20)
THRESHOLD = 95
COLUMNS = {"SH": ("证券代码", "证券简称"), "SZ": ("A股代码", "A股简称"), "BJ": ("证券代码", "证券简称")}
REVIEW_MARKETS = {"SH", "SZ"}
FIELDS = ("symbol", "name", "close", "changePct", "rps", "before", "after")


def is_st(name):
    normalized = unicodedata.normalize("NFKC", name).strip().upper()
    return bool(re.match(r"^S?\*?ST", normalized))


def listings(inputs):
    securities = {}
    markets = set()
    for item in inputs:
        exchange, path = item.split("=", 1)
        code_col, name_col = COLUMNS[exchange]
        markets.add(exchange)
        count = 0
        with Path(path).open(encoding="utf-8-sig", newline="") as file:
            for row in csv.DictReader(file):
                code, name = row[code_col].strip().zfill(6), row[name_col].strip()
                if not re.fullmatch(r"\d{6}", code) or not name:
                    raise ValueError(f"无效证券代码或简称：{exchange}:{code}")
                if exchange == "SH" and code.startswith("689"):
                    continue  # 科创板存托凭证不属于 A 股股票。
                symbol = f"{code}.{exchange}"
                if symbol in securities and securities[symbol] != name:
                    raise ValueError(f"同一代码存在不同简称：{symbol}")
                securities[symbol] = name
                count += 1
        if not count:
            raise ValueError(f"空证券列表：{path}")
    universe = {symbol: name for symbol, name in securities.items() if not is_st(name)}
    return universe, markets, len(securities) - len(universe)


class TencentHistory:
    def __init__(self, end, rate):
        self.end = end
        self.start = end - timedelta(days=120)
        self.rate = rate
        self.lock = Lock()
        self.next_request = 0.0

    def fetch(self, ticker, adjusted):
        params = urlencode({"param": f"{ticker},day,{self.start},{self.end},130,{'qfq' if adjusted else ''}"})
        with self.lock:
            sleep(max(0.0, self.next_request - monotonic()))
            self.next_request = monotonic() + 1 / self.rate
        try:
            with urlopen(f"{URL}?{params}", timeout=12) as response:
                data = json.load(response)
        except HTTPError as exc:
            if exc.code in (429, 503):
                with self.lock:
                    self.next_request = max(self.next_request, monotonic() + 10)
            raise
        if data["code"] != 0:
            raise ValueError("腾讯日线返回业务错误")
        entry = data["data"].get(ticker) or {}
        if not isinstance(entry, dict):
            return []
        return entry.get("qfqday", entry.get("day", [])) if adjusted else entry.get("day", [])


def bars(rows, end, volume_scale=100):
    result = {}
    for stamp, opening, close, high, low, volume, *_ in rows:
        day = date.fromisoformat(stamp)
        values = tuple(map(float, (opening, high, low, close)))
        volume = float(volume)
        if day <= end and all(isfinite(price) and price > 0 for price in values) and isfinite(volume):
            result[day] = Bar(day, *values, round(volume * volume_scale))
    return result


def ticker(symbol):
    code, exchange = symbol.split(".")
    return exchange.lower() + code


def fetch_with_retry(client, symbol):
    error = None
    for attempt in range(4):
        try:
            return client.fetch(ticker(symbol), False)
        except Exception as exc:
            error = exc
            if isinstance(exc, HTTPError) and exc.code not in (429, 503):
                raise
            if attempt < 3:
                sleep(2 ** attempt)
    raise error


def run(args):
    inputs = [item for item in args.listing if not item.startswith("BJ=")]
    universe, markets, excluded_st = listings(inputs)
    if markets != REVIEW_MARKETS:
        print("仅预取已提供的市场，生成复盘需同时提供沪深名单。", flush=True)
    now = datetime.now(SHANGHAI)
    end = date.fromisoformat(args.date) if args.date else now.date()
    close_cutoff = now.date() - timedelta(days=now.time() < time(16))
    if end > close_cutoff:
        raise ValueError("复盘日期尚未收盘")
    client = TencentHistory(end, args.rate)
    with sqlite3.connect(args.cache) as db:
        db.execute("CREATE TABLE IF NOT EXISTS daily (end TEXT, symbol TEXT, bars TEXT, PRIMARY KEY (end, symbol))")
        end_key = end.isoformat()
        cached = dict(db.execute("SELECT symbol, bars FROM daily WHERE end = ?", (end_key,)))
        index_id = "000001.INDEX"
        if index_id not in cached:
            cached[index_id] = json.dumps(client.fetch("sh000001", adjusted=False))
            db.execute("INSERT OR REPLACE INTO daily VALUES (?, ?, ?)", (end_key, index_id, cached[index_id]))
            db.commit()
        sessions = sorted(bars(json.loads(cached[index_id]), end))
        if len(sessions) < max(PERIODS) + 2:
            raise ValueError("指数交易日不足")
        pending = [symbol for symbol in universe if symbol not in cached]
        errors = Counter()
        print(f"复盘日 {sessions[-1]}，剔除 ST {excluded_st}，候选 {len(universe)}，待抓取 {len(pending)}", flush=True)
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            tasks = {pool.submit(client.fetch, ticker(symbol), True): symbol for symbol in pending}
            for i, task in enumerate(as_completed(tasks), 1):
                symbol = tasks[task]
                try:
                    raw = task.result()
                    if not raw:
                        errors["空日线"] += 1
                    else:
                        bars(raw, end)
                        cached[symbol] = json.dumps(raw, separators=(",", ":"))
                        db.execute("INSERT OR REPLACE INTO daily VALUES (?, ?, ?)", (end_key, symbol, cached[symbol]))
                except Exception as exc:
                    errors[type(exc).__name__] += 1
                if i % 150 == 0 or i == len(pending):
                    db.commit()
                    print(f"{i}/{len(pending)}，下载未完成 {sum(errors.values())}", flush=True)
        if markets != REVIEW_MARKETS:
            return
        histories = {
            symbol: bars(json.loads(cached[symbol]), end, 1 if ticker(symbol).startswith(("sh688", "sh689")) else 100)
            for symbol in universe if symbol in cached
        }
        rows, eligible = calculate(universe, histories, sessions, PERIODS, THRESHOLD)
        # RPS uses qfq prices for corporate-action-safe ranking. Show actual
        # exchange closes and daily close-to-close change from unadjusted bars.
        prior, today = sessions[-2:]
        raw_keys = {row["symbol"]: f"raw|{row['symbol']}" for row in rows}
        missing_raw = [symbol for symbol, key in raw_keys.items() if key not in cached]
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            tasks = {pool.submit(fetch_with_retry, client, symbol): symbol for symbol in missing_raw}
            for i, task in enumerate(as_completed(tasks), 1):
                symbol = tasks[task]
                raw = task.result()
                if not raw:
                    raise ValueError(f"{symbol} 未取得未复权日线，无法展示收盘行情")
                cached[raw_keys[symbol]] = json.dumps(raw, separators=(",", ":"))
        if missing_raw:
            db.executemany(
                "INSERT OR REPLACE INTO daily VALUES (?, ?, ?)",
                [(end_key, raw_keys[s], cached[raw_keys[s]]) for s in missing_raw],
            )
            db.commit()
        for row in rows:
            raw_history = bars(json.loads(cached[raw_keys[row["symbol"]]]), end, 1)
            if today not in raw_history or prior not in raw_history:
                raise ValueError(f"{row['symbol']} 缺少收盘日或前一交易日的原始日线")
            previous_close = raw_history[prior].close
            row["close"] = round(raw_history[today].close, 2)
            row["changePct"] = round(100 * (raw_history[today].close / previous_close - 1), 2)
        result = {
            "source": "腾讯财经日线 / 沪深交易所上市名录", "session": sessions[-1].isoformat(),
            "baseline": sessions[-2].isoformat(), "eligible": eligible, "total": len(universe),
            "excludedST": excluded_st, "missingHistory": len(universe) - len(histories),
            "marketCounts": dict(sorted(Counter(s.split(".")[1] for s in universe).items())),
            "rows": [{key: row[key] for key in FIELDS} for row in rows],
        }
        if not eligible:
            raise ValueError("没有可比较的股票")
        path = Path(args.output)
        temp = path.with_suffix(".tmp")
        temp.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
        temp.replace(path)
        print({key: value for key, value in result.items() if key != "rows"}, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--listing", action="append", required=True, metavar="市场=交易所CSV")
    parser.add_argument("--date", help="截止日期 YYYY-MM-DD，默认今天（盘中时为昨日）")
    parser.add_argument("--cache", default="market-cache.sqlite")
    parser.add_argument("--output", default="market-review.json")
    parser.add_argument("--workers", type=int, default=12)
    parser.add_argument("--periods", type=int, nargs=3, default=PERIODS, metavar=("SHORT", "MEDIUM", "LONG"))
    parser.add_argument("--threshold", type=float, default=THRESHOLD)
    parser.add_argument("--rate", type=float, default=15, help="每秒请求上限")
    args = parser.parse_args()
    if args.rate <= 0 or args.workers < 1:
        parser.error("--rate 和 --workers 必须为正数")
    PERIODS = tuple(args.periods)
    THRESHOLD = args.threshold
    if tuple(sorted(PERIODS)) != PERIODS or min(PERIODS) < 1 or not 0 < THRESHOLD <= 100:
        parser.error("周期必须为正数且递增，门槛须在 0 到 100 之间")
    run(args)
