import unittest
import json
import tempfile
from pathlib import Path
from unittest.mock import patch
from types import SimpleNamespace
from scripts.sale_adapters import parse_nrha_csv, parse_buckle_tables, extract_pdf_tables, parse_qdata
from scripts.refresh_sales import main

NRHA = '''2026 NRHA Markel Futurity Sale Results,,,,,,,,,
NRHyA Stallion Auction,,,,,,,,,
Hip,,,,,,Donated By,Buyer,Price,
80A,STALLION SERVICE,,,,,Donor,Buyer,1500,
Performance Horse Sale,,,,,,,,,
Hip No,Horse,Sire,Dam,Year,Sex,Consignor,Buyer,Price,
100,HORSE,SIRE,DAM,2024,C,Consignor,RNA,22000,
101,WITHDRAWN,SIRE,DAM,2024,F,Consignor,OUT,,
102,SOLD,SIRE,DAM,2024,G,Consignor,Buyer,18000,
482 A,EXTRA,SIRE,DAM,2025,C,Consignor,Buyer,10000,
'''
PINK = ['#','Description','Age','Gender','Sire','Dam','Consignor','Sale Amount','Buyer']
RUBY = ['HIP','Horse','DOB','Sex','Sire','Consignor','Buyer','Sale Amount']

class AdapterTests(unittest.TestCase):
    def test_nrha_excludes_services_and_preserves_outcomes_and_split_hips(self):
        rows=parse_nrha_csv(NRHA,'source',2026)
        self.assertEqual(set(rows),{'100','101','102','482A'})
        self.assertTrue(rows['100']['rna'])
        self.assertEqual(rows['100']['amount_usd'],22000)
        self.assertTrue(rows['101']['withdrawn'])
        self.assertIsNone(rows['101']['amount_usd'])
        self.assertEqual(rows['102']['sex'],'gelding')
        self.assertEqual(rows['102']['sire'],'SIRE')
    def test_wrong_year_and_changed_nrha_headers_fail(self):
        with self.assertRaisesRegex(ValueError,'year/title'):parse_nrha_csv(NRHA,'source',2025)
        with self.assertRaisesRegex(ValueError,'columns'):parse_nrha_csv(NRHA.replace('Hip No,Horse,Sire','Hip No,Name,Sire'),'source',2026)
    def test_pass_out_and_out_of_sale_are_distinct_and_totals_reconcile(self):
        table=[PINK,['1','HORSE','2025','Mare','SIRE','DAM','Seller','$20000','Buyer'],['2','UNSOLD','2025','Mare','SIRE','DAM','Seller','$0','-PASS OUT,'],['3','OUT','2025','Mare','SIRE','DAM','Seller','$0','-OUT OF SALE,'],['','','','','','','Total','$20000','']]
        rows=parse_buckle_tables([table],'source')
        self.assertTrue(rows['2']['rna']);self.assertIsNone(rows['2']['amount_usd'])
        self.assertTrue(rows['3']['withdrawn']);self.assertFalse(rows['3']['rna'])
        self.assertEqual(rows['1']['amount_usd'],20000)
        with self.assertRaisesRegex(ValueError,'total mismatch'):parse_buckle_tables([table[:-1]+[['','','','','','','Total','$30000','']]],'source')
    def test_unknown_sold_outcomes_and_duplicate_ids_fail(self):
        for buyer,amount in [('', '$0'),('', '$5000'),('Buyer','unknown')]:
            with self.assertRaises(ValueError):parse_buckle_tables([[PINK,['1','HORSE','2025','Mare','S','D','C',amount,buyer]]],'source')
        with self.assertRaisesRegex(ValueError,'Duplicate'):
            parse_buckle_tables([[RUBY,['45','R Diva','2011','Mare','S','C','OUT','$0'],['45','Que Paso','2022','Gelding','S','C','Buyer','$12000'],['','','','','','','Total','$12000']]],'source')
    def test_only_reviewed_replacement_keeps_withdrawn_source_history(self):
        table=[RUBY,['45','R Diva','2011','Mare','S','C','OUT','$0'],['45','Que Paso','2022','Gelding','S','C','Buyer','$12000'],['','','','','','','Total','$12000']]
        rules={'45':{'withdrawn_name':'R Diva','replacement_name':'Que Paso'}}
        rows=parse_buckle_tables([table],'source',replacements=rules)
        self.assertEqual(len(rows),1);self.assertEqual(rows['45']['name'],'Que Paso')
        self.assertTrue(rows['45']['superseded_lots'][0]['withdrawn'])
    def test_catalog_enrichment_requires_matching_identity_and_parents(self):
        catalog={'1':dict(name='HORSE',sire='S',dam='D',dam_sire='DS',color='bay',catalog_url='catalog')}
        table=[PINK,['1','HORSE','2025','Mare','S','D','C','$5000','Buyer'],['','','','','','','Total','$5000','']]
        self.assertEqual(parse_buckle_tables([table],'source',catalog)['1']['dam_sire'],'DS')
        catalog['1']['name']='DIFFERENT HORSE'
        self.assertIsNone(parse_buckle_tables([table],'source',catalog)['1']['dam_sire'])
    def test_pdf_price_uses_drawing_order_when_cell_text_is_overlapped(self):
        row=['1','HORSE','2025','Mare','S','D','Seller','Kirk Ca$rt3e0r,)5,00','Buyer']
        chars=[{'text':c,'top':15} for c in 'Seller Kirk Carter,$30,500Buyer']
        table=SimpleNamespace(extract=lambda:[row],rows=[SimpleNamespace(bbox=(0,10,100,20))])
        pdf=SimpleNamespace(pages=[SimpleNamespace(chars=chars,find_tables=lambda:[table])])
        self.assertEqual(extract_pdf_tables(pdf)[0][0][7],'$30,500')
    def test_qdata_uses_anchor_name_instead_of_duplicated_hidden_name(self):
        html='<table><tr>'+''.join('<td>'+v+'</td>' for v in ['1','<a href="/horse/1">HORSE</a> HORSE','01/01/2025','Bay','F','S','D','DS','Seller','100','Notes'])+'</tr></table>'
        row=parse_qdata(html,'https://example.com/catalog')['1']
        self.assertEqual(row['name'],'HORSE');self.assertEqual(row['dam_sire'],'DS')
    def test_placeholder_birth_year_remains_unknown_and_embryos_are_explicit(self):
        table=[RUBY,['1','Foal In Utero/DAM','9999','N/A','S','C','Buyer','$10000'],['','','','','','','Total','$10000']]
        r=parse_buckle_tables([table],'source')['1']
        self.assertIsNone(r['year']);self.assertEqual(r['lot_type'],'embryo')
        self.assertEqual(r['source_fields']['DOB'],'9999')
    def test_new_snapshot_is_registered_once_then_frozen(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);(root/'data').mkdir();(root/'scripts').mkdir()
            (root/'data/sales.json').write_text('[]')
            event=dict(id='test-2026',name='Test sale',year=2026,source='https://example.com',source_kind='nrha_csv',file='test-2026.json',refresh_status='complete',required_fields=['name'])
            (root/'scripts/additional_sales.json').write_text(json.dumps([event]))
            records=parse_nrha_csv(NRHA,'source',2026)
            with patch('scripts.refresh_sales.ROOT',root),patch('scripts.refresh_sales.scrape_external',return_value=records) as scrape,patch('sys.argv',['refresh_sales.py','--event','test-2026']):
                main();self.assertEqual(scrape.call_count,1)
                before=(root/'data/test-2026.json').read_bytes()
                with self.assertRaises(SystemExit):main()
                self.assertEqual(scrape.call_count,1)
                self.assertEqual((root/'data/test-2026.json').read_bytes(),before)
            self.assertEqual(json.loads((root/'data/sales.json').read_text())[0]['refresh_status'],'complete')

if __name__=='__main__':unittest.main()
