import json
import unittest
from pathlib import Path

from scripts.historical_sales import parse_qhn_article, parse_qhn_row


URL = 'https://example.org/results'


class HistoricalResultsTests(unittest.TestCase):
    def row(self, text, **kwargs):
        return parse_qhn_row(text, URL, 'Session I', **kwargs)

    def test_rna_bid_is_not_a_zero_dollar_sale(self):
        row = self.row('1001 | TEST | 2022M | (SIRE X DAM X DAM SIRE) | SELLER | $0 RESERVE NOT ATTAINED $39,000')
        self.assertTrue(row['rna'])
        self.assertEqual(row['amount_usd'], 39000)
        self.assertEqual(row['consignor'], 'SELLER')

    def test_nested_alias_and_dam_name_starting_with_x(self):
        row = self.row('1001, TEST, 2022 sorrel mare (Colonels Smoking Gun (Gunner) x Luck Xury x Smart Little Lena), SELLER, BUYER, $10,000')
        self.assertEqual(row['sire'], 'Colonels Smoking Gun (Gunner)')
        self.assertEqual(row['dam'], 'Luck Xury')

    def test_malformed_year_remains_unknown(self):
        row = self.row('1001 | TEST | 20233M | (SIRE X DAM X DAM SIRE) | SELLER | $10,000')
        self.assertIsNone(row['year'])
        self.assertTrue(row['data_quality_notes'])

    def test_ambiguous_consignor_and_buyer_are_not_combined(self):
        row = self.row('1001, TEST, 2022 sorrel mare (SIRE x DAM x DAM SIRE), SELLER LLC, AGENT, BUYER LLC, $10,000', identity_has_buyer=True)
        self.assertIsNone(row['consignor'])
        self.assertIn('BUYER LLC', row['source_identity_text'])

    def test_verified_catalog_attribution_separates_buyer(self):
        catalog = {'1001': dict(name='TEST', sire='SIRE', dam='DAM', consignor='SELLER LLC', catalog_url=URL)}
        row = self.row('1001, TEST, 2022 sorrel mare (SIRE x DAM x DAM SIRE), SELLER LLC, BUYER LLC, $10,000', identity_has_buyer=True, catalog=catalog)
        self.assertEqual(row['consignor'], 'SELLER LLC')
        self.assertEqual(row['buyer_name'], 'BUYER LLC')

    def test_missing_high_seller_is_recovered_and_conflicts_fail(self):
        def article(amount):
            return f'<h1>2024 Results</h1><h2>Top Five</h2><p>1001 TEST 2022M (SIRE X DAM X DAM SIRE) SELLER $10,000</p><h2>Hip By Hip Results</h2><p>1002 OTHER 2022S (SIRE X DAM X DAM SIRE) SELLER $20,000</p>{amount}'
        rows = parse_qhn_article(article(''), URL, 2024, '2024 Results')
        self.assertEqual(len(rows), 2)
        self.assertIn('source_section', rows['1001'])
        with self.assertRaisesRegex(ValueError, 'disagreement'):
            parse_qhn_article(article('<p>1001 TEST 2022M (SIRE X DAM X DAM SIRE) SELLER $11,000</p>'), URL, 2024, '2024 Results')

    def test_duplicate_rows_and_wrong_year_fail(self):
        html = '<h1>2024 Results</h1><h2>Hip By Hip Results</h2>' + '<p>1001 TEST 2022M (SIRE X DAM X DAM SIRE) SELLER $10,000</p>' * 2
        with self.assertRaisesRegex(ValueError, 'Duplicate'):
            parse_qhn_article(html, URL, 2024, '2024 Results')
        with self.assertRaisesRegex(ValueError, 'title/year'):
            parse_qhn_article(html, URL, 2025, '2024 Results')

    def test_imported_partial_sale_preserves_unknown_outcomes(self):
        root = Path(__file__).resolve().parents[1]
        registry = json.loads((root / 'data/sales.json').read_text())
        for event in registry:
            if event.get('source_kind') != 'qhn_historical':
                continue
            rows = json.loads((root / 'data' / event['file']).read_text())
            self.assertEqual(len(rows), event['coverage']['catalog_lots'])
            self.assertEqual(sum(r['sale_result'] is not None for r in rows.values()), event['coverage']['published_results'])
            for row in rows.values():
                self.assertNotIn('$', row['consignor'] or '')
                self.assertNotIn('RESERVE NOT ATTAINED', (row['consignor'] or '').upper())
            for hip in event['coverage']['unreported_hips']:
                row = rows[f"{event['id']}:{hip}"]
                self.assertIsNone(row['amount_usd'])
                self.assertIsNone(row['year'])
                self.assertFalse(row['withdrawn'])
                self.assertFalse(row['rna'])


if __name__ == '__main__':
    unittest.main()
