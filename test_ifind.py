import json
import unittest
from datetime import datetime
from io import BytesIO
from unittest.mock import patch

from market import IFindError, IFindMarket, SHANGHAI


def payload():
    return {
        "errorcode": 0,
        "tables": [{
            "thscode": "600519.SH",
            "time": ["2026-12-15", "2026-12-16"],
            "table": {
                "open": [100, None], "high": [102, None], "low": [99, None],
                "close": [101, None], "volume": [2000, None],
            },
        }],
    }


class IFindMarketTest(unittest.TestCase):
    @patch.dict("os.environ", {"IFIND_REFRESH_TOKEN": "example-refresh", "IFIND_ACCESS_TOKEN": ""})
    def test_official_endpoint_and_adjusted_daily_request(self):
        market = IFindMarket()
        responses = [{"errorcode": 0, "data": {"access_token": "example-access"}}, payload()]
        with patch("market.urlopen", side_effect=[BytesIO(json.dumps(p).encode()) for p in responses]) as fetch:
            with patch("market.datetime") as clock:
                clock.now.return_value = datetime(2026, 12, 17, 15, 32, tzinfo=SHANGHAI)
                rows = market.history("600519.SH")
        auth, history = [call.args[0] for call in fetch.call_args_list]
        self.assertTrue(auth.full_url.endswith("/get_access_token"))
        self.assertTrue(history.full_url.endswith("/cmd_history_quotation"))
        self.assertEqual(history.get_method(), "POST")
        body = json.loads(history.data)
        self.assertEqual(body["enddate"], "2026-12-16")
        self.assertEqual(body["functionpara"], {"Interval": "D", "CPS": "6", "Fill": "Omit"})
        self.assertEqual([(bar.day.isoformat(), bar.close) for bar in rows.values()], [("2026-12-15", 101)])

    @patch.dict("os.environ", {"IFIND_REFRESH_TOKEN": "example-refresh", "IFIND_ACCESS_TOKEN": "expired"})
    def test_refresh_and_retry_unadjusted_once(self):
        market = IFindMarket()
        with patch.object(market, "request", side_effect=[
            IFindError(-1302), {"data": {"access_token": "new"}}, payload(),
        ]) as request:
            market.history("600519.SH", adjusted=False)
        self.assertEqual([call.args[0] for call in request.call_args_list],
                         ["cmd_history_quotation", "get_access_token", "cmd_history_quotation"])
        self.assertEqual(request.call_args.args[2]["functionpara"]["CPS"], "1")
