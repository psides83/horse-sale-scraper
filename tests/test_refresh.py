import unittest
import json
import tempfile
from pathlib import Path
from unittest.mock import patch
from scripts.refresh_sales import validate, select_events, main
from scrape import parse_catalog

class RefreshTests(unittest.TestCase):
    def test_descriptions_and_pedigrees_ignore_consignor_numbers_and_parentheses(self):
        html = '''<div class="salelist"><strong class="wb-lot-cons">Consigned by 1930 Ranch (An Agent)</strong><span class="wb-lot-hip">Hip 2035</span><a class="HorseName">EXAMPLE</a><br>2025 red roan mare<br><em>(A SIRE x A DAM, by DAM SIRE)</em><span class="wb-lot-result">$25,000 RNA</span></div>'''
        row = parse_catalog(html)['2035']
        self.assertEqual(row['year'], 2025)
        self.assertEqual(row['sire'], 'A SIRE')
        self.assertEqual(row['dam'], 'A DAM')
    def test_rejects_empty_and_truncated_catalogs(self):
        with self.assertRaises(ValueError): validate({}, {})
        with self.assertRaises(ValueError): validate({'1': {}}, {str(i): {} for i in range(10)})
    def test_rejects_missing_core_fields(self):
        with self.assertRaises(ValueError): validate({'1': {'id':'1','withdrawn':False}}, {})
    def test_withdrawn_cards_may_have_no_description(self):
        validate({'1':{'id':'1','withdrawn':True}}, {})
class SaleSelectionTests(unittest.TestCase):
    def setUp(self):
        self.events = [
            {"id":"ncha-2026", "refresh_status":"active"},
            {"id":"nrcha-2026", "refresh_status":"complete"},
        ]
    def test_selects_only_requested_active_sale(self):
        self.assertEqual(select_events(self.events, "ncha-2026"), self.events[:1])
    def test_bulk_and_legacy_bulk_skip_completed_sales(self):
        for value in ("all-active", "all"):
            self.assertEqual(select_events(self.events, value), self.events[:1])
    def test_completed_sale_is_rejected_explicitly(self):
        with self.assertRaisesRegex(ValueError, "complete"):
            select_events(self.events, "nrcha-2026")
    def test_unknown_sale_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "Unknown"):
            select_events(self.events, "missing")
    def test_no_active_sales_is_a_noop(self):
        self.assertEqual(select_events(self.events[1:], "all-active"), [])
    def test_refresh_leaves_completed_dataset_and_timestamp_untouched(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            data = root / "data"
            data.mkdir()
            events = [dict(e, name=e["id"], year=2026, source="https://example.com/"+e["id"], file=e["id"]+".json", last_scraped="2026-12-05") for e in self.events]
            (data / "sales.json").write_text(json.dumps(events))
            original = '{"1":{"id":"1","withdrawn":true}}'
            for event in events:
                (data / event["file"]).write_text(original)
            html = '<p>Browse the 2026 consignments</p><div class="salelist"><strong>1 WITHDRAWN</strong></div>'
            with patch("scripts.refresh_sales.ROOT", root), patch("scripts.refresh_sales.fetch", return_value=html) as fetch, patch("sys.argv", ["refresh_sales.py", "--event", "all-active"]):
                main()
            fetch.assert_called_once_with(events[0]["source"])
            refreshed = json.loads((data / 'ncha-2026.json').read_text())
            self.assertEqual(refreshed['ncha-2026:1']['hip'], '1')
            self.assertEqual(refreshed['ncha-2026:1']['event_id'], 'ncha-2026')
            self.assertEqual((data / "nrcha-2026.json").read_text(), original)
            updated = json.loads((data / "sales.json").read_text())
            self.assertEqual(updated[1], events[1])
            self.assertNotEqual(updated[0]["last_scraped"], events[0]["last_scraped"])
    def test_dry_run_never_fetches_or_writes(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            (root / "data").mkdir()
            path=root / "data" / "sales.json"
            original=json.dumps([dict(self.events[0],name="NCHA",year=2026)])
            path.write_text(original)
            with patch("scripts.refresh_sales.ROOT", root), patch("scripts.refresh_sales.fetch") as fetch, patch("sys.argv", ["refresh_sales.py", "--event", "ncha-2026", "--dry-run"]):
                main()
            fetch.assert_not_called()
            self.assertEqual(path.read_text(),original)

if __name__ == '__main__': unittest.main()
