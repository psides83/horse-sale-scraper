"""Official archived NRHA results; preserve missing fields and reconcile catalogs."""
import csv
import io
import re
from scripts.sale_adapters import base_record, finish, insert, apply_result, sex_name
from scrape import clean


def normalized(value):
    return re.sub(r'[^a-z0-9]', '', (value or '').lower())


def birth_description(text):
    for line in text.splitlines()[2:6]:
        born = re.search(r'\b((?:19|20)\d{2})\s+(.+?)\s+(Colt|Filly|Stallion|Mare|Gelding)$', line, re.I)
        if born:
            return dict(year=int(born[1]), color=born[2], sex=sex_name(born[3]))
    return {}


def parse_catalog_headers(pdf):
    headers = {}
    for index, page in enumerate(pdf.pages):
        text = page.crop((0, 0, page.width, page.height * .22)).extract_text() or ''
        lines = text.splitlines()
        header_index=next((i for i,line in enumerate(lines[:3]) if line.startswith('Hip No.')),None)
        if header_index is None:
            continue
        match = re.fullmatch(r'(\d+[A-Za-z]?)\s+(.+?)\s+\1', lines[header_index+1]) if len(lines)>header_index+1 else None
        if not match:
            raise ValueError('Catalog hip header layout changed')
        hip, name = match.groups()
        if hip in headers:
            raise ValueError('Duplicate catalog PDF hip')
        header = dict(name=name, header_text=text, page=index+1)
        header.update(birth_description(text))
        headers[hip] = header
    if not headers:
        raise ValueError('No catalog horse headers')
    return headers


def parse_2025_csv(text, url, catalog, headers):
    records, found_header = {}, False
    for cells in csv.reader(io.StringIO(text)):
        row = [clean(c) for c in cells]
        if not row or not any(row):
            continue
        if row[0] == 'Hip':
            if row[:6] != ['Hip', 'Horse', 'Sale', 'Consignor', 'Buyer', 'Price']:
                raise ValueError('2025 NRHA result columns changed')
            found_header = True
            continue
        # Letter-only hips are donated stallion breedings, not horses.
        if not re.fullmatch(r'\d+[A-Za-z]?', row[0]):
            continue
        if not found_header or len(row) < 6 or not row[2].startswith('2025 ') or not row[2].endswith('Sale'):
            raise ValueError('2025 NRHA row year/session mismatch')
        r = base_record(row[0])
        r.update(name=row[1], consignor=row[3] or None, session=row[2], catalog_url=url,
                 results_source=url, card_text=' | '.join(row), source_fields=dict(zip(['hip','horse','sale','consignor','buyer','price','notes'],row)))
        apply_result(r, row[5], row[4])
        c, header = catalog.get(r['id']), headers.get(r['id'])
        if c:
            r['catalog_fields'] = c
        if header:
            r['source_catalog_header'] = header
        # Pending catalog names may be resolved in final results, but require
        # the same hip AND consignor before attaching that catalog pedigree.
        match = c and (normalized(c['name']) == normalized(r['name']) or
                       re.match(r'^Pending(?:\s+[A-Za-z])?/', c['name'], re.I) and normalized(c['consignor']) == normalized(r['consignor']))
        if re.search(r'foal in utero|embryo', r['name'], re.I):
            r['lot_type'] = 'embryo'
            match = c and 'foal in utero' in c['name'].lower()
        if match:
            for field in ('sire','dam','dam_sire','sex','color','catalog_url'):
                r[field] = c.get(field)
            r['catalog_enrichment_basis'] = 'Same hip and normalized horse name, or pending catalog name resolved with matching consignor.'
            if header and (normalized(header['name']) == normalized(c['name']) or
                           header['name'].lower()=='name pending' and re.match(r'^Pending(?:\s+[A-Za-z])?/',c['name'],re.I)):
                r['year'] = header.get('year')
                r['sex'] = header.get('sex') or r['sex']
        if not c and header and normalized(header['name'])==normalized(r['name']):
            for field in ('year','sex','color'):
                r[field]=header.get(field)
        if r['year'] is None:
            r.setdefault('data_quality_notes', []).append('Birth year not verified in the retrieved catalog; left unknown.')
        if not match:
            r.setdefault('data_quality_notes', []).append('Catalog identity not verified; pedigree fields left unknown.')
        insert(records, r)
    if not records:
        raise ValueError('No 2025 NRHA horse results')
    return records


def join_2024_tables(left, right):
    if len(left) != len(right) or not left:
        raise ValueError('2024 NRHA split-table row count mismatch')
    records = {}
    for details, outcome in zip(left, right):
        if len(details) != 5 or len(outcome) != 3:
            raise ValueError('2024 NRHA split-table columns changed')
        hip, name, sire, dam, year = [clean(c or '') for c in details]
        consignor, buyer, price = [clean(c or '') for c in outcome]
        if not re.fullmatch(r'\d+[A-Za-z]?', hip) or not year.isdigit():
            raise ValueError('Invalid 2024 NRHA horse row')
        r = base_record(hip)
        r.update(name=name, sire=sire or None, dam=dam or None, year=int(year), consignor=consignor or None,
                 source_fields=dict(hip=hip,horse=name,sire=sire,dam=dam,year=year,consignor=consignor,buyer=buyer,price=price),
                 card_text=' | '.join([hip,name,sire,dam,year,consignor,buyer,price]))
        apply_result(r, price if buyer.upper() not in {'OUT','NO SHOW'} else '', buyer)
        insert(records, r)
    return records


def parse_2024_pdf(pdf, url, catalog):
    if len(pdf.pages) != 18 or '2024 NRHA Markel Futurity Sale Results' not in (pdf.pages[0].extract_text() or ''):
        raise ValueError('2024 NRHA PDF year/layout mismatch')
    records, session = {}, None
    for index in range(9):
        left, right = pdf.pages[index].find_tables(), pdf.pages[index+9].find_tables()
        if len(left) != len(right):
            raise ValueError('Split PDF table count mismatch')
        for a,b in zip(left,right):
            preceding=pdf.pages[index].crop((0,0,pdf.pages[index].width,a.bbox[1])).extract_text() or ''
            headings=re.findall(r'^(Performance Horse Sale|Elite Yearling Sale|Preferred Breeders Sale|Premier Sale)$',preceding,re.M)
            if headings:
                session=headings[-1]
            if not session:
                raise ValueError('Missing historical NRHA session heading')
            # Each half was printed on a different page. Check row geometry as
            # well as counts so a shifted row cannot attach someone else's price.
            if len(a.rows) != len(b.rows) or any(abs(x.bbox[1]-y.bbox[1])>.5 or abs(x.bbox[3]-y.bbox[3])>.5 for x,y in zip(a.rows,b.rows)):
                raise ValueError('Split PDF row alignment mismatch')
            rows = join_2024_tables(a.extract(),b.extract())
            for row in rows.values():
                row['session']=session
            if records.keys() & rows.keys():
                raise ValueError('Duplicate historical hip')
            records.update(rows)
    if records.keys() != catalog.keys():
        raise ValueError('2024 NRHA results do not reconcile with the catalog')
    for hip,r in records.items():
        c=catalog[hip]
        r.update(results_source=url,catalog_url=url,catalog_fields=c)
        if normalized(r['sire'])==normalized(c['sire']) and normalized(r['dam'])==normalized(c['dam']):
            for field in ('sex','color','dam_sire','catalog_url'):
                r[field]=c.get(field)
            r['catalog_enrichment_basis']='Same hip and matching sire and dam; published result name retained.'
        if re.search(r'embryo|foal in utero',r['name'],re.I):
            r['lot_type']='embryo'
        finish(r)
    return records
