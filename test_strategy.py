from datetime import date, datetime, timedelta
import unittest

from app import closed_sessions
from market import Bar, SHANGHAI
from strategy import calculate, percentiles


class DailyReviewTest(unittest.TestCase):
    def test_average_rank_for_ties(self):
        self.assertEqual(percentiles({"a": 2, "b": 2, "c": 0}), {"a": 75, "b": 75, "c": 0})

    def test_entries_exits_use_matching_sessions_and_ignore_future_bars(self):
        sessions = [date(2026, 12, 10) + timedelta(days=n) for n in (0, 1, 4, 5, 6, 7)]

        def bars(prices):
            return {day: Bar(day, price, price, price, price, 100) for day, price in zip(sessions, prices)}

        histories = {
            "a": bars([10, 11, 12, 20, 14, 60]),
            "b": bars([10, 10, 11, 12, 23, 1]),
            "c": bars([10, 10, 10, 10, 10, 10]),
            "missing": bars([10, 10, 10, 10, 100, 100]),
        }
        del histories["missing"][sessions[3]]
        names = {symbol: symbol for symbol in histories}
        rows, coverage = calculate(names, histories, sessions[:-1], (1, 2, 3), 90)
        self.assertEqual(coverage, 3)
        self.assertEqual([(r["symbol"], r["before"], r["after"]) for r in rows], [("b", 0, 3), ("a", 3, 0)])
        self.assertTrue(all(r["chart"][-1][0] == sessions[-2].isoformat() for r in rows))

    def test_excludes_today_until_after_close(self):
        prior, today = date(2026, 12, 16), date(2026, 12, 17)
        at = datetime(2026, 12, 17, 15, 55, tzinfo=SHANGHAI)
        self.assertEqual(closed_sessions([today, prior], at), [prior])
        self.assertEqual(closed_sessions([today, prior], at.replace(hour=16)), [prior, today])


if __name__ == "__main__":
    unittest.main()
