"""Source-specific public results adapters. Never infer sold from a bid alone."""
import csv
import io
import re
from urllib.parse import urljoin
from urllib.request import Request, urlopen
from scrape import CatalogParser, Node, clean


class PdfRow(list):
    """Retain the original drawing-order text as well as extracted table cells."""
    source_text = None


def download(url):
    request = Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; WesternPerformanceHorseSales/1.0)", "Accept": "*/*"})
    with urlopen(request, timeout=60) as response:
        return response.read()


def base_record(lot_id):
    return {"id": lot_id, "consignor": None, "name": None, "catalog_url": None,
            "description": None, "year": None, "color": None, "sex": None,
            "pedigree": None, "sire": None, "dam": None, "dam_sire": None,
            "sale_result": None, "amount_usd": None, "rna": False,
            "withdrawn": False, "card_text": ""}


def sex_name(value):
    return {"c": "stallion", "colt": "stallion", "s": "stallion", "stallion": "stallion",
            "f": "mare", "filly": "mare", "m": "mare", "mare": "mare", "broodmare": "mare",
            "g": "gelding", "gelding": "gelding"}.get(value.lower())


def apply_result(record, amount, buyer):
    label = clean(buyer).strip(' ,.-').upper()
    record["source_outcome"] = clean(buyer)
    record["withdrawn"] = label in {"OUT", "OUT OF SALE", "WITHDRAWN", "NO SHOW"}
    record["rna"] = label in {"RNA", "PASS OUT", "NO SALE", "PO", "OWNER RETAINED", "REPURCHASE"}
    record["buyer_name"] = None if record["rna"] or record["withdrawn"] else clean(buyer) or None
    price = clean(amount).replace('$', '').replace(',', '')
    if price and not re.fullmatch(r"\d+(?:\.\d+)?", price):
        raise ValueError(f"Unrecognized amount on hip {record['id']}: {amount}")
    number = float(price) if price else None
    # A source's $0 PASS OUT is an unsold marker, not a zero-dollar sale/bid.
    record["amount_usd"] = None if record["withdrawn"] or number == 0 and record["rna"] else number
    if not record["withdrawn"] and not record["rna"] and (number is None or number <= 0 or not record["buyer_name"]):
        raise ValueError(f"Ambiguous sold outcome on hip {record['id']}")
    record["sale_result"] = "Withdrawn" if record["withdrawn"] else (f"${number:,.0f} RNA" if number and record["rna"] else "RNA (pass out; no bid published)" if record["rna"] else f"${number:,.0f}")


def finish(record):
    record["description"] = " ".join(str(record[k]) for k in ("year", "color", "sex") if record[k]) or None
    if record.get("lot_type") == "embryo":
        record["description"] = f"{record['year'] or ''} embryo".strip()
    if record["sire"] and record["dam"]:
        record["pedigree"] = f"({record['sire']} x {record['dam']}" + (f", by {record['dam_sire']}" if record['dam_sire'] else '') + ")"
    return record


def insert(records, record):
    if record['id'] in records:
        raise ValueError(f"Duplicate hip/lot number: {record['id']}")
    records[record['id']] = finish(record)


def parse_nrha_csv(text, url, year):
    if f"{year} NRHA Markel Futurity Sale Results" not in text:
        raise ValueError("NRHA source year/title mismatch")
    records, session, horse_section = {}, None, False
    for cells in csv.reader(io.StringIO(text)):
        row = [clean(c) for c in cells]
        if not row or not any(row):
            continue
        if row[0].endswith('Sale'):
            session, horse_section = row[0], False
        if row[0] == 'Hip No':
            if row[:9] != ['Hip No', 'Horse', 'Sire', 'Dam', 'Year', 'Sex', 'Consignor', 'Buyer', 'Price']:
                raise ValueError("NRHA results columns changed")
            horse_section = True
            continue
        # Donation stallion services are deliberately not horse transactions.
        if not horse_section or not re.fullmatch(r'\d+\s*[A-Za-z]?', row[0]):
            continue
        if len(row) < 9:
            raise ValueError('Incomplete NRHA row')
        r = base_record(re.sub(r'\s+', '', row[0]))
        r.update(name=row[1], sire=row[2] or None, dam=row[3] or None,
                 year=int(row[4]) if row[4].isdigit() else None, sex=sex_name(row[5]),
                 consignor=row[6] or None, session=session, catalog_url=url,
                 card_text=' | '.join(row), source_fields=dict(zip(['hip','horse','sire','dam','year','sex','consignor','buyer','price','notes'], row)))
        if re.search(r'embryo|foal in utero', row[1], re.I):
            r['lot_type'] = 'embryo'
        apply_result(r, row[8], row[7])
        insert(records, r)
    if not records:
        raise ValueError('No NRHA horse results found')
    return records


def parse_qdata(html, url):
    parser = CatalogParser()
    parser.feed(html)
    records = {}
    for tr in (n for n in parser.stack[0].descendants() if n.tag == 'tr'):
        cells = [c for c in tr.children if isinstance(c, Node) and c.tag == 'td']
        if len(cells) < 10 or not re.fullmatch(r'\d+[A-Za-z]?', clean(cells[0].text())):
            continue
        anchor = next((n for n in cells[1].descendants() if n.tag == 'a'), None)
        name = clean(anchor.text()) if anchor else clean(cells[1].text())
        values = [clean(c.text()) for c in cells]
        records[values[0]] = dict(name=name, foal_date=values[2], color=values[3] or None,
                                 sex=sex_name(values[4]), sire=values[5] or None, dam=values[6] or None,
                                 dam_sire=values[7] or None, consignor=values[8] or None,
                                 source_catalog_id=values[9], notes=values[10] if len(values)>10 else None,
                                 catalog_url=urljoin(url, anchor.attrs.get('href', '')) if anchor else url)
    if not records:
        raise ValueError('No QData pedigree catalog rows found')
    return records


def parse_buckle_tables(tables, url, catalog=None, replacements=None):
    records, headers, published_total = {}, None, None
    for table in tables:
        for cells in table:
            row = [clean(c or '') for c in cells]
            if not any(row):
                continue
            if row[0] in {'#', 'HIP'}:
                headers = row
                expected = ['#','Description','Age','Gender','Sire','Dam','Consignor','Sale Amount','Buyer'] if row[0]=='#' else ['HIP','Horse','DOB','Sex','Sire','Consignor','Buyer','Sale Amount']
                if headers != expected:
                    raise ValueError('Buckle PDF columns changed')
                continue
            if 'Total' in row:
                published_total = float(next(c for c in row if c.startswith('$')).replace('$','').replace(',',''))
                continue
            if not row[0]:
                continue
            if not re.fullmatch(r'\d+[A-Za-z]?', row[0]) or not headers or len(row)!=len(headers):
                raise ValueError(f'Unrecognized PDF row: {row}')
            fields = dict(zip(headers,row))
            r = base_record(row[0])
            name = fields.get('Description',fields.get('Horse'))
            sex = fields.get('Gender',fields.get('Sex'))
            birth = fields.get('Age',fields.get('DOB'))
            r.update(name=re.sub(r'\s*\(OUT\)$','',name,flags=re.I),year=int(birth) if birth.isdigit() and 1900 <= int(birth) <= 2100 else None,
                     sex=sex_name(sex),sire=fields['Sire'] or None,dam=fields.get('Dam') or None,
                     consignor=fields['Consignor'] or None,catalog_url=url,source_fields=fields,card_text=' | '.join(row))
            if getattr(cells, 'source_text', None):
                r['source_pdf_text'] = cells.source_text
            if sex.lower() in {'embryo','n/a'} or re.search(r'foal in utero|embryo',name,re.I):
                r['lot_type']='embryo'
            apply_result(r,fields['Sale Amount'],fields['Buyer'])
            c = (catalog or {}).get(r['id'])
            if c:
                r['catalog_fields']=c
                # Results supersede presale names, birth years, and pedigrees.
                # Enrich only when the identity and all available parent names agree.
                norm=lambda v: re.sub(r'[^a-z0-9]','',(v or '').lower())
                if norm(c['name'])==norm(r['name']) and norm(c['sire'])==norm(r['sire']) and (not r['dam'] or norm(c['dam'])==norm(r['dam'])):
                    for k in ['color','dam','dam_sire','catalog_url']:
                        if not r.get(k): r[k]=c.get(k)
                    r['catalog_url']=c['catalog_url']
            if r['id'] in records:
                expected=(replacements or {}).get(r['id'])
                old=records[r['id']]
                if not expected or old['name']!=expected['withdrawn_name'] or r['name']!=expected['replacement_name'] or not old['withdrawn'] or r['withdrawn'] or r['rna']:
                    raise ValueError(f"Duplicate hip/lot number: {r['id']}")
                r['superseded_lots']=[old]
                r['replacement_note']='Confirmed replacement: original withdrawn lot retained in source history.'
                del records[r['id']]
            insert(records,r)
    if not records or published_total is None:
        raise ValueError('Missing PDF lots or published total')
    gross=sum(r['amount_usd'] or 0 for r in records.values() if not r['rna'] and not r['withdrawn'])
    if abs(gross-published_total)>.01:
        raise ValueError(f'PDF sold total mismatch: parsed {gross}, published {published_total}')
    return records


def extract_pdf_tables(pdf):
    """Read price glyphs in PDF drawing order so overlapping names cannot corrupt digits."""
    tables = []
    for page in pdf.pages:
        for table in page.find_tables():
            rows = table.extract()
            for index, (cells, geometry) in enumerate(zip(rows, table.rows)):
                if not cells or not cells[0] or not re.fullmatch(r'\d+[A-Za-z]?', clean(cells[0])):
                    continue
                chars = [c for c in page.chars if geometry.bbox[1] <= c['top'] < geometry.bbox[3]]
                flow = ''.join(c['text'] for c in chars)
                amounts = re.findall(r'\$\d[\d,]*(?:\.\d+)?', flow)
                if len(amounts) != 1:
                    raise ValueError(f"Expected one price on PDF hip {cells[0]}")
                amount_index = -2 if len(cells)==9 else -1
                cells[amount_index] = amounts[0]
                rows[index] = PdfRow(cells)
                rows[index].source_text = flow
            tables.append(rows)
    return tables


def scrape_external(event, downloader=download):
    if event['source_kind'] in {'nrha_2024_pdf', 'nrha_2025_csv'}:
        import pdfplumber
        from scripts.nrha_history import parse_2024_pdf, parse_2025_csv, parse_catalog_headers
        catalog_html=downloader(event['catalog_source']).decode('utf-8-sig')
        if event['catalog_title'] not in clean(catalog_html):
            raise ValueError('Historical NRHA catalog title/year mismatch')
        catalog=parse_qdata(catalog_html,event['catalog_source'])
        if event['source_kind']=='nrha_2024_pdf':
            with pdfplumber.open(io.BytesIO(downloader(event['results_source']))) as pdf:
                records=parse_2024_pdf(pdf,event['results_source'],catalog)
        else:
            with pdfplumber.open(io.BytesIO(downloader(event['catalog_pdf_source']))) as pdf:
                headers=parse_catalog_headers(pdf)
            if len(headers)!=event['expected_catalog_headers']:
                raise ValueError('Historical NRHA catalog header count changed')
            for hip,supplement in event.get('reviewed_catalog_supplements',{}).items():
                from scripts.nrha_history import normalized
                header=headers.get(hip,{})
                if normalized(header.get('name'))!=normalized(supplement['expected_name']) or header.get('year')!=supplement['year'] or header.get('page')!=supplement['source_page']:
                    raise ValueError('Reviewed NRHA supplement identity changed')
                catalog[hip]=dict(name=header['name'],catalog_url=event['catalog_pdf_source']+f"#page={header['page']}",consignor=None,**{k:v for k,v in supplement.items() if k not in {'expected_name','source_page'}})
            records=parse_2025_csv(downloader(event['results_source']).decode('utf-8-sig'),event['results_source'],catalog,headers)
        if len(records)!=event['expected_result_count']:
            raise ValueError('Historical NRHA result count changed; review source')
        gross=sum(r['amount_usd'] or 0 for r in records.values() if not r['rna'] and not r['withdrawn'])
        if gross!=event['expected_sold_gross_usd']:
            raise ValueError('Historical NRHA sold total changed; review source')
        return records
    if event['source_kind']=='nrha_csv':
        return parse_nrha_csv(downloader(event['results_source']).decode('utf-8-sig'),event['results_source'],event['year'])
    if event['source_kind']=='buckle_pdf':
        import pdfplumber
        catalog_html=downloader(event['catalog_source']).decode('utf-8-sig')
        if event.get('catalog_title',str(event['year'])) not in clean(catalog_html):
            raise ValueError('Catalog year mismatch')
        catalog=parse_qdata(catalog_html,event['catalog_source'])
        with pdfplumber.open(io.BytesIO(downloader(event['results_source']))) as pdf:
            tables=extract_pdf_tables(pdf)
        return parse_buckle_tables(tables,event['results_source'],catalog,event.get('replacements'))
    raise ValueError(f"Unknown source kind: {event['source_kind']}")
