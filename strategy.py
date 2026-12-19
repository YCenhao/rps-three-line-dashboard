from itertools import groupby
from statistics import mean


def percentiles(returns):
    """Rank each eligible symbol from 0 to 100, averaging tied ranks."""
    ordered = sorted(returns, key=returns.get)
    if len(ordered) < 2:
        return {}
    result = {}
    position = 0
    for _, symbols in groupby(ordered, key=returns.get):
        group = list(symbols)
        rank = 100 * (position + (len(group) - 1) / 2) / (len(ordered) - 1)
        result.update(dict.fromkeys(group, rank))
        position += len(group)
    return result


def pattern_flags(bars):
    near_high = len(bars) >= 252 and bars[-1].high > max(bar.high for bar in bars[-252:-1])
    # Three consecutive five-session groups with decreasing price ranges and volume.
    if len(bars) < 15 or not all(bar.volume > 0 for bar in bars[-15:]):
        return near_high, False
    groups = [bars[index:index + 5] for index in range(len(bars) - 15, len(bars), 5)]
    ranges = [max(bar.high for bar in group) / min(bar.low for bar in group) - 1 for group in groups]
    volumes = [mean(bar.volume for bar in group) for group in groups]
    return near_high, ranges[0] > ranges[1] > ranges[2] and volumes[0] > volumes[1] > volumes[2]


def calculate(universe, histories, sessions, periods, threshold):
    """Use the same securities and calendar for both sides of a daily comparison."""
    if len(sessions) < max(periods) + 2:
        return [], 0

    prior, today = sessions[-2:]
    required = {today, prior}
    for n in periods:
        required.update((sessions[-n - 1], sessions[-n - 2]))

    comparable = {}
    for symbol in universe:
        bars = histories.get(symbol, {})
        if not required.issubset(bars) or any(bars[d].volume <= 0 for d in required):
            continue
        comparable[symbol] = [
            [bars[today].close / bars[sessions[-n - 1]].close - 1 for n in periods],
            [bars[prior].close / bars[sessions[-n - 2]].close - 1 for n in periods],
        ]

    if len(comparable) < 2:
        return [], len(comparable)

    rank = [
        [percentiles({s: v[day][i] for s, v in comparable.items()}) for i in range(3)]
        for day in range(2)
    ]
    rows = []
    for symbol in comparable:
        latest, previous = ([r[symbol] for r in period_ranks] for period_ranks in rank)
        after, before = (sum(r >= threshold for r in values) for values in (latest, previous))
        if max(before, after) < 3:
            continue
        history = [bar for day, bar in sorted(histories[symbol].items()) if day <= today]
        price = histories[symbol][today].close
        high, vcp = pattern_flags(history)
        rows.append({
            "symbol": symbol, "name": universe[symbol],
            "price": price, "change": round(100 * (price / histories[symbol][prior].close - 1), 4),
            "before": before, "after": after, "rps": [round(v, 2) for v in latest],
            "high": high, "vcp": vcp,
            "chart": [[bar.day.isoformat(), bar.open, bar.high, bar.low, bar.close] for bar in history[-36:]],
        })
    rows.sort(key=lambda row: (-row["change"], row["symbol"]))
    return rows, len(comparable)
