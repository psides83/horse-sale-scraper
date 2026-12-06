import unittest
from scripts.refresh_sales import validate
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
if __name__ == '__main__': unittest.main()
