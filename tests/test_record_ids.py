import unittest
from record_ids import identify_records


class RecordIdentityTests(unittest.TestCase):
    def test_same_hip_in_different_events_is_unique(self):
        row = {'1001': dict(id='1001', name='TEST', amount_usd=25000)}
        first = identify_records(row, 'ncha-2025')
        second = identify_records(row, 'nrcha-2025')
        self.assertEqual(first['ncha-2025:1001']['hip'], '1001')
        self.assertTrue(first.keys().isdisjoint(second))
        self.assertEqual(first['ncha-2025:1001']['amount_usd'], 25000)
        self.assertEqual(row['1001']['id'], '1001')

    def test_repeated_scrapes_keep_identity_and_lettered_hips(self):
        first = identify_records({'482A': dict(id='482A', name='BEFORE')}, 'nrha-2026')
        self.assertEqual(identify_records(first, 'nrha-2026'), first)
        next_scrape = identify_records({'482A': dict(id='482A', name='AFTER')}, 'nrha-2026')
        self.assertEqual(first.keys(), next_scrape.keys())

    def test_replacement_history_has_distinct_record_ids(self):
        rows = identify_records({'45': dict(id='45', superseded_lots=[dict(id='45', name='OLD')])}, 'ruby-buckle-2026')
        active = rows['ruby-buckle-2026:45']
        old = active['superseded_lots'][0]
        self.assertNotEqual(active['id'], old['id'])
        self.assertEqual(active['hip'], old['hip'])
        self.assertEqual(identify_records(rows, 'ruby-buckle-2026'), rows)

    def test_cross_event_and_inconsistent_identity_are_rejected(self):
        with self.assertRaises(ValueError):
            identify_records({'1': dict(id='1', event_id='other')}, 'ncha-2025')
        with self.assertRaises(ValueError):
            identify_records({'1': dict(id='2')}, 'ncha-2025')
        with self.assertRaises(ValueError):
            identify_records({'1': dict(id='1')}, 'unsafe:event')


if __name__ == '__main__':
    unittest.main()
