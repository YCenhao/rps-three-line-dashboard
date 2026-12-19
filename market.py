import json
import os
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from math import isfinite
from random import Random
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

SHANGHAI = ZoneInfo("Asia/Shanghai")
HISTORY_COUNT = 300


@dataclass(frozen=True)
class Bar:
    day: date
    open: float
    high: float
    low: float
    close: float
    volume: int


class LongbridgeMarket:
    name = "长桥 OpenAPI"

    def __init__(self):
        from longbridge.openapi import AdjustType, Config, Period, QuoteContext

        self.ctx = QuoteContext(Config.from_apikey_env())
        self.day = Period.Day
        self.adjust = AdjustType.ForwardAdjust
        self.unadjusted = AdjustType.NoAdjust

    def history(self, symbol, *, adjusted=True):
        candles = self.ctx.candlesticks(symbol, self.day, HISTORY_COUNT, self.adjust if adjusted else self.unadjusted)
        bars = {}
        for candle in candles:
            day = candle.timestamp.astimezone(SHANGHAI).date()
            prices = list(map(float, (candle.open, candle.high, candle.low, candle.close)))
            if all(isfinite(p) and p > 0 for p in prices):
                bars[day] = Bar(day, *prices, candle.volume)
        return bars


class IFindError(RuntimeError):
    def __init__(self, code):
        super().__init__(f"iFinD error {code}")
        self.code = code


class IFindMarket:
    name = "同花顺 iFinD"
    base_url = "https://quantapi.51ifind.com/api/v1/"
    fields = ("open", "high", "low", "close", "volume")

    def __init__(self):
        self.access_token = os.getenv("IFIND_ACCESS_TOKEN", "").strip()
        self.refresh_token = os.getenv("IFIND_REFRESH_TOKEN", "").strip()
        if not self.access_token and not self.refresh_token:
            raise RuntimeError("需要同花顺 iFinD HTTP API 凭证")

    def request(self, endpoint, headers, body=None):
        request = Request(
            self.base_url + endpoint,
            data=json.dumps(body).encode() if body is not None else None,
            headers={"Content-Type": "application/json", **headers},
        )
        try:
            with urlopen(request, timeout=20) as response:
                payload = json.load(response)
        except HTTPError as exc:
            with exc:
                try:
                    payload = json.load(exc)
                except ValueError:
                    raise IFindError(exc.code) from None
                raise IFindError(int(payload.get("errorcode") or payload.get("errcode") or exc.code)) from None
        code = int(payload.get("errorcode", payload.get("errcode", 0)))
        if code:
            raise IFindError(code)
        return payload

    def get_access_token(self):
        payload = self.request("get_access_token", {"refresh_token": self.refresh_token})
        self.access_token = payload["data"]["access_token"]

    def history(self, symbol, *, adjusted=True):
        now = datetime.now(SHANGHAI)
        end = now.date() - timedelta(days=now.time() < time(16))
        body = {
            "codes": symbol,
            "indicators": ",".join(self.fields),
            "startdate": (end - timedelta(days=500)).isoformat(),
            "enddate": end.isoformat(),
            "functionpara": {"Interval": "D", "CPS": "6" if adjusted else "1", "Fill": "Omit"},
        }
        if not self.access_token:
            self.get_access_token()
        try:
            payload = self.request("cmd_history_quotation", {"access_token": self.access_token}, body)
        except IFindError as exc:
            if exc.code != -1302 or not self.refresh_token:
                raise
            self.get_access_token()
            payload = self.request("cmd_history_quotation", {"access_token": self.access_token}, body)
        bars = {}
        for instrument in payload["tables"]:
            if instrument["thscode"] != symbol:
                continue
            table = instrument["table"]
            if not table:
                continue
            for stamp, opening, high, low, close, volume in zip(
                instrument["time"], *(table[field] for field in self.fields), strict=True,
            ):
                if None in (opening, high, low, close, volume):
                    continue
                day = date.fromisoformat(stamp[:10])
                prices = list(map(float, (opening, high, low, close)))
                if day <= end and all(isfinite(price) and price > 0 for price in prices):
                    bars[day] = Bar(day, *prices, int(volume))
        return {day: bars[day] for day in sorted(bars)[-HISTORY_COUNT:]}


class DemoMarket:
    name = "演示数据"

    def __init__(self, symbols):
        self.symbols = {symbol: index for index, symbol in enumerate(symbols)}
        days = []
        day = date(2026, 12, 17)
        while len(days) < HISTORY_COUNT:
            if day.weekday() < 5:
                days.append(day)
            day -= timedelta(days=1)
        self.days = list(reversed(days))

    def history(self, symbol, *, adjusted=True):
        index = self.symbols.get(symbol, 12)
        rng = Random(9020 + index)
        price = 13 + (index * 7 % 65)
        bars = {}
        for offset, day in enumerate(self.days):
            opening = price * (1 + rng.uniform(-.01, .01))
            momentum = (.006 - index * .00032) if offset >= 225 else .001
            change = momentum + rng.uniform(-.024, .024)
            if day == self.days[-1] and index < 12:
                change = [.038, .062, -.066, .081, .022, .061, .058, .093, .067, .046, -.014, .024][index]
            price = round(opening * (1 + change), 2)
            high = round(max(opening, price) * (1 + rng.random() * .014), 2)
            low = round(min(opening, price) * (1 - rng.random() * .014), 2)
            bars[day] = Bar(day, round(opening, 2), high, low, price, rng.randrange(30_000, 400_000))
        return bars
