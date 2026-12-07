import unittest
from name_formatting import proper_name
from record_ids import identify_records


class NameFormattingTests(unittest.TestCase):
    def test_case_variants_and_initials(self):
        for value in ('STEVIE REY VON', 'Stevie Rey Von', ' stevie  rey von '):
            self.assertEqual(proper_name(value), 'Stevie Rey Von')
        self.assertEqual(proper_name('METALLICS MVP / CD DIAMOND / CR TUFF'), 'Metallics MVP / CD Diamond / CR Tuff')
        self.assertEqual(proper_name("MCDONALD & O'ROURKE LLC"), "McDonald & O'Rourke LLC")
        self.assertIsNone(proper_name(None))

    def test_export_normalizes_without_changing_raw_evidence_or_identity(self):
        original = {'1': dict(id='1', name='SPORTS MVP', sire='METALLICS MVP', dam='SPORTISH', dam_sire='HOTTISH', card_text='SPORTS MVP', amount_usd=145000, superseded_lots=[dict(id='1', name='OLD NAME')])}
        rows = identify_records(original, 'test-2026')
        row = rows['test-2026:1']
        self.assertEqual(row['name'], 'Sports MVP')
        self.assertEqual(row['pedigree'], '(Metallics MVP x Sportish, by Hottish)')
        self.assertEqual(row['card_text'], 'SPORTS MVP')
        self.assertEqual(row['amount_usd'], 145000)
        self.assertEqual(row['superseded_lots'][0]['name'], 'Old Name')
        self.assertEqual(original['1']['name'], 'SPORTS MVP')
        self.assertEqual(identify_records(rows, 'test-2026'), rows)
