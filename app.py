import asyncio
import csv
import logging
import os
import re
from contextlib import asynccontextmanager, suppress
from datetime import datetime, time
from pathlib import Path
from time import sleep

from fastapi import FastAPI, HTTPException, Response
from fastapi.staticfiles import StaticFiles

from market import DemoMarket, IFindMarket, LongbridgeMarket, SHANGHAI
from strategy import calculate

ROOT = Path(__file__).resolve().parent
LOG = logging.getLogger("uvicorn.error")
BENCHMARK = "000001.SH"
REVIEW_SESSIONS = 20
PROVIDERS = {"demo": DemoMarket, "ifind": IFindMarket, "longbridge": LongbridgeMarket}


def closed_sessions(bars, now):
    return sorted(
        day for day in bars
        if day < now.date() or (day == now.date() and now.time() >= time(16))
    )


class Dashboard:
    def __init__(self):
        mode = os.getenv("MARKET_PROVIDER", "demo").strip().lower()
        if mode not in PROVIDERS:
            raise ValueError("MARKET_PROVIDER 必须是 demo、ifind 或 longbridge")
        self.provider = PROVIDERS[mode]
        self.demo = mode == "demo"
        with Path(os.getenv("UNIVERSE_FILE", ROOT / "universe.csv")).open(encoding="utf-8-sig") as file:
            self.universe = {row["symbol"].strip().upper(): row["name"].strip() for row in csv.DictReader(file)}
        if len(self.universe) < 2 or any(not re.fullmatch(r"\d{6}\.(SH|SZ)", s) for s in self.universe):
            raise ValueError("股票池至少需要两个有效的沪深 ticker.region 代码")
        self.periods = sorted(set(map(int, os.getenv("RPS_PERIODS", "10,20,50").split(","))))
        self.threshold = float(os.getenv("RPS_THRESHOLD", "90"))
        self.interval = int(os.getenv("REFRESH_SECONDS", "900"))
        if len(self.periods) != 3 or not all(1 <= n <= 250 for n in self.periods):
            raise ValueError("RPS_PERIODS 必须包含三个不同的 1–250 日周期")
        if not 0 < self.threshold < 100 or self.interval < 300:
            raise ValueError("RPS_THRESHOLD 须介于 0 和 100 之间，REFRESH_SECONDS 至少为 300")
        self.market = None
        self.snapshot = ({}, {
            "source": self.provider.name, "demo": self.demo,
            "periods": self.periods, "threshold": self.threshold, "universe": len(self.universe),
            "status": "loading", "message": "正在准备收盘日线",
        })

    def refresh(self):
        if self.market is None:
            self.market = DemoMarket(self.universe) if self.demo else self.provider()
        now = datetime.now(SHANGHAI)
        sessions = closed_sessions(self.market.history(BENCHMARK, adjusted=False), now)
        if len(sessions) < max(self.periods) + 2:
            raise RuntimeError("基准交易日不足")

        existing, metadata = self.snapshot
        last_date = sessions[-1].isoformat()
        if last_date in existing and metadata["status"] == "ready":
            return

        histories, failures = {}, 0
        for symbol in self.universe:
            if not self.demo:
                sleep(0.18)
            try:
                histories[symbol] = self.market.history(symbol)
            except Exception:
                failures += 1
        reviews = {}
        first = max(max(self.periods) + 1, len(sessions) - REVIEW_SESSIONS)
        for index in range(first, len(sessions)):
            rows, eligible = calculate(self.universe, histories, sessions[:index + 1], self.periods, self.threshold)
            if eligible < 2:
                continue
            review_date = sessions[index].isoformat()
            reviews[review_date] = {
                "session": review_date, "baseline": sessions[index - 1].isoformat(),
                "eligible": eligible, "rows": rows,
            }
        # A benchmark bar can arrive before the individual bars do. Keep retrying partial days.
        if not reviews or (existing and max(reviews) < max(existing)):
            raise RuntimeError("缺少可比较的股票日线")
        partial = bool(failures or last_date not in reviews or reviews[last_date]["eligible"] < len(self.universe))
        self.snapshot = (reviews, {
            **metadata, "status": "partial" if partial else "ready",
            "message": "部分股票日线缺失、停牌或样本不足，查看覆盖数。"
            if partial else None,
            "updatedAt": datetime.now(SHANGHAI).isoformat(),
        })

    async def run(self):
        while True:
            try:
                await asyncio.to_thread(self.refresh)
            except Exception as exc:
                LOG.warning("收盘数据更新失败 (%s)", type(exc).__name__)
                reviews, metadata = self.snapshot
                if self.demo:
                    message = "演示数据加载失败，请查看服务日志。"
                else:
                    message = f"{self.provider.name} 日线暂不可用，请检查 API 凭证、沪深行情权限和网络。"
                    # Retry with a new SDK context after a connection or credential error.
                    self.market = None
                self.snapshot = (reviews, {
                    **metadata, "status": "stale" if reviews else "error", "message": message,
                })
            if self.demo and self.snapshot[1]["status"] == "ready":
                return
            await asyncio.sleep(self.interval)


@asynccontextmanager
async def lifespan(app):
    dashboard = Dashboard()
    app.state.dashboard = dashboard
    worker = asyncio.create_task(dashboard.run())
    try:
        yield
    finally:
        worker.cancel()
        with suppress(asyncio.CancelledError):
            await worker


app = FastAPI(title="三线红 · 每日复盘", lifespan=lifespan)


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/pool")
def pool(response: Response, day: str | None = None):
    response.headers["Cache-Control"] = "no-store"
    reviews, metadata = app.state.dashboard.snapshot
    dates = sorted(reviews, reverse=True)
    if day and day not in reviews:
        raise HTTPException(404, "该交易日的复盘数据不可用")
    chosen = reviews[day or dates[0]] if dates else {
        "session": None, "baseline": None, "eligible": 0, "rows": [],
    }
    return {**metadata, **chosen, "dates": dates}


app.mount("/", StaticFiles(directory=ROOT / "static", html=True), name="dashboard")
