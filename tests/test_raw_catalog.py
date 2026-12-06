import sys
import types
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch
from scrape import parse_catalog
from scripts.refresh_sales import fetch, validate

RAW = (Path(__file__).parent / "fixtures" / "raw-sale-cards.html").read_text()
URL = "https://westernbloodstock.com/consignor-fut/"

class RawCatalogTests(unittest.TestCase):
    def test_raw_cards_have_all_required_fields_without_js_classes(self):
        records = parse_catalog(RAW, URL)
        validate(records, {})
        row = records["1002"]
        self.assertEqual(row["consignor"], "Tosten Peterson")
        self.assertEqual(row["description"], "2024 sorrel mare")
        self.assertEqual(row["sale_result"], "$50,000 RNA")
        self.assertEqual(row["amount_usd"], 50000)
        self.assertTrue(row["rna"])
        self.assertEqual(row["catalog_url"], URL+"?HorseID=761")
    def test_raw_ids_and_consignor_numbers_are_never_birth_years(self):
        row = parse_catalog(RAW)["2091"]
        self.assertEqual(row["year"], 2024)
        self.assertEqual(row["sire"], "METALLICS MVP")
        self.assertEqual(row["dam"], "SPORTISH")
        self.assertEqual(row["consignor"], "The 1930 Ranch (An Agent)")
    def test_raw_embryos_and_withdrawals(self):
        records = parse_catalog(RAW)
        self.assertTrue(records["1001"]["withdrawn"])
        self.assertIsNone(records["1001"]["sale_result"])
        self.assertEqual(records["5010"]["year"], 2027)
        self.assertIsNone(records["5010"]["sex"])
        self.assertIsNone(records["5010"]["sale_result"])
    def test_nested_description_and_pedigree_wrappers(self):
        html = '''<div class="salelist">2091<strong>Consigned by 1930 Ranch (Agent)</strong><strong><a class="HorseName">HORSE</a></strong><div><span>2024 sorrel stallion</span></div><div><em>(SIRE x DAM, by GRANDSIRE)</em></div><div>$10,000</div></div>'''
        row = parse_catalog(html)["2091"]
        self.assertEqual(row["year"], 2024)
        self.assertEqual(row["sire"], "SIRE")
        self.assertEqual(row["amount_usd"], 10000)
    def test_valid_raw_response_does_not_need_browser(self):
        response = MagicMock()
        response.__enter__.return_value.read.return_value = RAW.encode()
        with patch("scripts.refresh_sales.urlopen", return_value=response):
            self.assertEqual(fetch(URL), RAW)
    def test_incomplete_raw_response_triggers_rendered_browser_fallback(self):
        incomplete = '<div class="salelist">1002<a class="HorseName">REYVONETTE</a></div>'
        response = MagicMock()
        response.__enter__.return_value.read.return_value = incomplete.encode()
        manager = MagicMock()
        browser = manager.__enter__.return_value.chromium.launch.return_value
        page = browser.new_page.return_value
        page.goto.return_value.status = 200
        page.content.return_value = RAW
        module = types.ModuleType("playwright.sync_api")
        module.sync_playwright = MagicMock(return_value=manager)
        with patch("scripts.refresh_sales.urlopen", return_value=response), patch.dict(sys.modules, {"playwright": types.ModuleType("playwright"), "playwright.sync_api": module}):
            self.assertEqual(fetch(URL), RAW)
        browser.close.assert_called_once()
        page.content.assert_called_once()
    def test_validation_identifies_missing_fields(self):
        with self.assertRaisesRegex(ValueError, "hip 1002: consignor, description, pedigree, year"):
            validate(parse_catalog('<div class="salelist">1002<a class="HorseName">REYVONETTE</a></div>'), {})

if __name__ == "__main__":
    unittest.main()
