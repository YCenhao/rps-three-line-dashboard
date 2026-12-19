import csv
import tempfile
import unittest
from pathlib import Path

from full_market import is_st, listings


class FullMarketTest(unittest.TestCase):
    def test_st_prefixes(self):
        for name in ("ST示例", "*ST示例", "ＳＴ示例", " ＊ＳＴ示例", "S*ST示例"):
            with self.subTest(name=name):
                self.assertTrue(is_st(name))
        for name in ("三未信安", "万科Ａ", "东方财富"):
            self.assertFalse(is_st(name))

    def test_exchange_keys_deduplicate_and_keep_bse(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "bse.csv"
            with path.open("w", newline="", encoding="utf-8") as file:
                writer = csv.writer(file)
                writer.writerows([("证券代码", "证券简称"), ("920002", "测试股票"),
                                  ("920002", "测试股票"), ("920026", "*ST样本")])
            universe, markets, st = listings([f"BJ={path}"])
        self.assertEqual(universe, {"920002.BJ": "测试股票"})
        self.assertEqual(markets, {"BJ"})
        self.assertEqual(st, 1)


if __name__ == "__main__":
    unittest.main()
