import unittest
import json
from pathlib import Path
from types import SimpleNamespace
from scripts.nrha_history import join_2024_tables, parse_2025_csv, parse_catalog_headers, birth_description


class NrhaHistoryTests(unittest.TestCase):
    def test_imported_archives_keep_totals_and_disclose_summary_disagreement(self):
        root=Path(__file__).resolve().parents[1]
        events=json.loads((root/'data/sales.json').read_text())
        for year,count,sold,total in [(2024,268,195,5323900),(2025,231,136,4400700)]:
            event=next(e for e in events if e['id']==f'nrha-{year}')
            rows=json.loads((root/'data'/event['file']).read_text())
            actual=[r for r in rows.values() if not r['rna'] and not r['withdrawn']]
            self.assertEqual(len(rows),count);self.assertEqual(len(actual),sold)
            self.assertEqual(sum(r['amount_usd'] for r in actual),total)
            self.assertEqual(event['refresh_status'],'complete')
            self.assertNotIn('seller_commission_rate',event)
        self.assertEqual(event['coverage_status'],'source-discrepancy')
        self.assertEqual(event['reconciliation']['difference_usd'],15000)

    def test_split_pdf_outcomes_preserve_rna_and_no_show(self):
        details=[['100','HORSE','SIRE','DAM','2023'],['101','SECOND','SIRE','DAM','2023'],['102','THIRD','SIRE','DAM','2023']]
        rows=join_2024_tables(details,[['Seller','Buyer','$25000'],['Seller','Repurchase','$40000'],['Seller','No Show','No Show']])
        self.assertEqual(rows['100']['amount_usd'],25000)
        self.assertTrue(rows['101']['rna']);self.assertEqual(rows['101']['amount_usd'],40000)
        self.assertTrue(rows['102']['withdrawn']);self.assertIsNone(rows['102']['amount_usd'])
        with self.assertRaisesRegex(ValueError,'count mismatch'):join_2024_tables(details,[['Seller','Buyer','$25']])

    def test_catalog_birth_dates_and_correction_banner_are_supported(self):
        text='Correction: Sire is X\nHip No. Consigned by Seller Hip No.\n318 Name Pending 318\nMarch 31, 2025 Sorrel Filly\n'
        page=SimpleNamespace(width=600,height=800,crop=lambda bounds:SimpleNamespace(extract_text=lambda:text))
        headers=parse_catalog_headers(SimpleNamespace(pages=[page]))
        self.assertEqual(headers['318']['year'],2025);self.assertEqual(headers['318']['sex'],'mare')
        other='Hip No. Seller Hip No.\n100 NAME 100\n(AQHA/APHA) March 6, 2023 Sorrel Filly'
        self.assertEqual(birth_description(other)['year'],2023)

    def test_archived_csv_skips_services_and_requires_matching_pending_consignor(self):
        text='Hip,Horse,Sale,Consignor,Buyer ,Price\nA,STALLION SERVICE,,,Buyer,$500\n200,REGISTERED,2025 Elite Yearling Sale,SELLER,Buyer,$20000\n'
        c={'200':dict(name='Pending A/DAM',consignor='Seller',sire='SIRE',dam='DAM',dam_sire='DS',sex='mare',color='Sorrel',catalog_url='source')}
        h={'200':dict(name='Name Pending',year=2024,sex='mare')}
        rows=parse_2025_csv(text,'source',c,h)
        self.assertEqual(set(rows),{'200'});self.assertEqual(rows['200']['year'],2024);self.assertEqual(rows['200']['sire'],'SIRE')
        self.assertEqual(rows['200']['name'],'REGISTERED')
        c['200']['consignor']='DIFFERENT'
        self.assertIsNone(parse_2025_csv(text,'source',c,h)['200']['sire'])
        with self.assertRaisesRegex(ValueError,'year/session'):parse_2025_csv(text.replace('2025 Elite','2024 Elite'),'source',c,h)
        with self.assertRaisesRegex(ValueError,'columns'):parse_2025_csv(text.replace('Consignor,Buyer','Owner,Buyer'),'source',c,h)


if __name__=='__main__':unittest.main()
