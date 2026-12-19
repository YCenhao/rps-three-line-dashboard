from dataclasses import dataclass
from datetime import date, timedelta
from math import isfinite
from random import Random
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
