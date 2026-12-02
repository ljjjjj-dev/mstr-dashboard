import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.dont_write_bytecode = True

import server  # noqa: E402


class DataShapes(unittest.TestCase):
    def test_history_keeps_only_mstr_fields(self):
        data = [
            {"ticker": "AAPL", "values": [{"date": "2026-10-30T00:00:00", "price": 1}]},
            {"ticker": "MSTR", "values": [{"date": "2026-10-30T00:00:00", "price": 130.5, "mNav": 1.11, "satsPerShare": 187000, "extra": 9}]},
        ]
        rows = server.history_rows(data)
        self.assertEqual(rows[0]["date"], "2026-10-30")
        self.assertEqual(rows[0]["mNav"], 1.11)
        self.assertEqual(rows[0]["satsPerShare"], 187000)
        self.assertIsNone(rows[0]["btcNav"])
        self.assertNotIn("extra", rows[0])

    def test_history_without_mstr_fails_instead_of_returning_nothing(self):
        with self.assertRaises(StopIteration):
            server.history_rows([{"ticker": "AAPL", "values": []}])

    def test_earnings_rows(self):
        rows = [{"dateReported": "10/29/2026"}]
        self.assertEqual(server.earnings_rows({"data": {"earningsSurpriseTable": {"rows": rows}}}), rows)


class QdiiTracking(unittest.TestCase):
    def setUp(self):
        self.file = Path(tempfile.mkdtemp()) / "status.json"

    def payload(self, status):
        return {"groups": {"nasdaq100": [{"code": "016453", "name": "南方纳斯达克100C", "purchase_status": status, "buyable": True, "extra": 1}]}}

    def test_first_sight_has_no_date_then_changes_are_dated(self):
        first = server.qdii_rows(self.payload("暂停申购"), self.file, "2026-11-03")
        self.assertIsNone(first["rows"][0]["since"])
        self.assertEqual(first["tracked_from"], "2026-11-03")
        self.assertNotIn("extra", first["rows"][0])
        same = server.qdii_rows(self.payload("暂停申购"), self.file, "2026-11-04")
        self.assertIsNone(same["rows"][0]["since"])
        opened = server.qdii_rows(self.payload("限大额(单日投资上限1000元)"), self.file, "2026-11-05")
        self.assertEqual(opened["rows"][0]["since"], "2026-11-05")
        later = server.qdii_rows(self.payload("限大额(单日投资上限1000元)"), self.file, "2026-11-09")
        self.assertEqual(later["rows"][0]["since"], "2026-11-05")
        self.assertEqual(later["tracked_from"], "2026-11-03")

    def test_sp500_funds_are_included_and_dated_from_first_sight(self):
        server.qdii_rows(self.payload("暂停申购"), self.file, "2026-11-03")
        data = self.payload("暂停申购")
        data["groups"]["sp500"] = [{"code": "008401", "name": "大成标普500等权重指数(QDII)C人民币", "purchase_status": "开放申购"}]
        rows = {r["code"]: r for r in server.qdii_rows(data, self.file, "2026-11-10")["rows"]}
        self.assertEqual((rows["016453"]["index"], rows["016453"]["seen"]), ("纳指 100", "2026-11-03"))
        self.assertEqual((rows["008401"]["index"], rows["008401"]["seen"]), ("标普 500", "2026-11-10"))
        self.assertIsNone(rows["008401"]["since"])

    def test_unreadable_status_file_starts_over(self):
        self.file.write_text("not json", encoding="utf-8")
        rows = server.qdii_rows(self.payload("开放申购"), self.file, "2026-11-03")["rows"]
        self.assertIsNone(rows[0]["since"])


class Fallbacks(unittest.TestCase):
    def test_chart_keeps_last_data_when_yahoo_fails(self):
        from unittest import mock

        url = "https://query1.finance.yahoo.com/v8/finance/chart/MSTR?range=5y&interval=1d"
        server._cache[url] = (0, b'{"old": 1}')
        try:
            with mock.patch.object(server.subprocess, "run", side_effect=server.subprocess.CalledProcessError(22, "curl")):
                self.assertEqual(server.fetch_chart("MSTR"), b'{"old": 1}')
        finally:
            server._cache.pop(url, None)

    def test_chart_fails_when_there_is_nothing_to_fall_back_on(self):
        from unittest import mock

        with mock.patch.object(server.subprocess, "run", side_effect=server.subprocess.CalledProcessError(22, "curl")):
            with self.assertRaises(server.subprocess.CalledProcessError):
                server.fetch_chart("BMNR")


class UserDataPersistence(unittest.TestCase):
    def setUp(self):
        tmp = Path(tempfile.mkdtemp())
        self.data_file = tmp / "user-data.json"
        self.backup_dir = tmp / "backups"

    def test_load_missing_returns_none(self):
        self.assertIsNone(server.load_user_data(self.data_file))

    def test_atomic_save_and_daily_backup(self):
        first = {"position": {"cost": "250", "qty": "10"}}
        res1 = server.save_user_data(first, self.data_file, self.backup_dir, "2026-11-23")
        self.assertTrue(res1["ok"])
        self.assertEqual(json.loads(server.load_user_data(self.data_file)), first)
        self.assertFalse((self.backup_dir / "user-data-2026-11-23.json").exists())

        second = {"position": {"cost": "280", "qty": "12"}}
        server.save_user_data(second, self.data_file, self.backup_dir, "2026-11-23")
        self.assertEqual(json.loads(server.load_user_data(self.data_file)), second)
        backup = self.backup_dir / "user-data-2026-11-23.json"
        self.assertTrue(backup.is_file())
        self.assertEqual(json.loads(backup.read_text(encoding="utf-8")), first)

    def test_rejects_non_dict_payload(self):
        with self.assertRaises(ValueError):
            server.save_user_data([1, 2, 3], self.data_file, self.backup_dir, "2026-11-23")


class Safety(unittest.TestCase):
    def test_only_expected_files_are_served(self):
        expected = {
            "/",
            "/styles.css",
            "/icon.svg",
            "/icon.png",
            "/manifest.webmanifest",
            "/lightweight-charts.js",
            "/calc.js",
            "/app/store.js",
            "/app/charts.js",
            "/app/ai.js",
            "/app/main.js",
        }
        self.assertEqual(set(server.STATIC), expected)
        for name, _ in server.STATIC.values():
            self.assertTrue((server.ROOT / name).is_file(), name)

    def test_listens_on_this_computer_only(self):
        self.assertEqual(server.HOST, "127.0.0.1")

    def test_symbols_are_limited(self):
        self.assertEqual(
            set(server.SYMBOLS),
            {
                "MSTR",
                "BTC-USD",
                "BTC=F",
                "^VIX",
                "QQQ",
                "AAPL",
                "MSFT",
                "GOOGL",
                "AMZN",
                "NVDA",
                "META",
                "TSLA",
                "BMNR",
                "MU",
                "TSM",
                "AVGO",
                "PLTR",
                "COIN",
                "SPCX",
                "LLY",
                "JPM",
                "BRK-B",
                "WMT",
                "MCD",
                "KO",
                "XOM",
                "^GSPC",
                "000001.SS",
                "510300.SS",
            },
        )


if __name__ == "__main__":
    unittest.main()
