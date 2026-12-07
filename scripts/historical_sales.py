"""Parse published historical Western Bloodstock hip-by-hip result articles."""
import argparse
import hashlib
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scrape import CatalogParser, clean
from scripts.sale_adapters import base_record, finish, download, parse_qdata
from record_ids import identify_records


def parse_qhn_row(text, url, session, catalog=None, identity_has_buyer=False):
    raw=clean(text)
    match=re.match(r'^(\d{4}[A-Za-z]?)\s*[,|]?\s*(.+)$',raw)
    if not match:raise ValueError('Not a lot row')
    lot_id,rest=match.groups()
    start=rest.find('(');depth=0;end=None
    for index in range(start,len(rest)) if start>=0 else []:
        if rest[index]=='(':depth+=1
        elif rest[index]==')':
            depth-=1
            if depth==0:end=index+1;break
    if end is None:raise ValueError(f'Missing pedigree on hip {lot_id}: {raw}')
    pedigree_text=rest[start+1:end-1].strip()
    parents=re.split(r'\s+[xX]\s+',pedigree_text)
    if len(parents)!=3 and ' XSmart ' in pedigree_text:
        parents=re.split(r'\s+[xX]\s+',pedigree_text.replace(' XSmart ',' X Smart '))
    if len(parents)!=3:raise ValueError(f'Ambiguous pedigree on hip {lot_id}')
    prefix=rest[:start].strip(' ,|')
    born=re.search(r'(?<!\d)((?:19|20)\d{2})([MSG])?(?!\d)(.*)$',prefix)
    quality=[]
    if not born:
        # Preserve source typos such as 20233M as unknown, never invent a year.
        malformed=re.search(r'\b\d{5}[MSG]\b',prefix)
        if not malformed:raise ValueError(f'Cannot identify birth year on hip {lot_id}')
        name=prefix[:malformed.start()].strip(' ,|')
        year,sex,color=None,{'M':'mare','S':'stallion','G':'gelding'}[malformed[0][-1]],None
        quality.append(f'Source birth year {malformed[0]} is malformed; birth year left unknown.')
    else:
        year=int(born[1]);name=prefix[:born.start()].strip(' ,|')
        sex={'M':'mare','S':'stallion','G':'gelding'}.get(born[2])
        description=born[3].strip(' ,|')
        if sex:
            color=description or None
        else:
            sex_match=re.search(r'\b(mare|stallion|gelding)\b',description,re.I)
            if sex_match:
                sex=sex_match[1].lower();color=description[:sex_match.start()].strip(' ,|') or None
            else:
                color=None
                if description:quality.append(f'Unrecognized sex/description retained in source text: {description}')
    tail=rest[end:].strip(' ,|')
    withdrawn=bool(re.search(r'\bWITHDRAWN\b',tail,re.I))
    rna=bool(re.search(r'RESERVE\s+NOT\s+ATTAINED|\bRNA\b',tail,re.I))
    amounts=list(re.finditer(r'\$\s*([\d,]+(?:\.\d+)?)',tail))
    positives={float(m[1].replace(',','')) for m in amounts if float(m[1].replace(',',''))>0}
    if not withdrawn and len(positives)!=1:raise ValueError(f'Ambiguous price on hip {lot_id}: {tail}')
    amount=None if withdrawn else next(iter(positives))
    outcome_marker=re.search(r'WITHDRAWN|RESERVE\s+NOT\s+ATTAINED|\bRNA\b|\$',tail,re.I)
    outcome_start=outcome_marker.start() if outcome_marker else len(tail)
    identity=tail[:outcome_start].strip(' ,|(')
    # Pipe-delimited modern rows contain consignor only. Older comma-delimited
    # rows can include a buyer; preserve that text without guessing name boundaries.
    consignor=identity.strip(' ,|')
    if not consignor:raise ValueError(f'Missing consignor on hip {lot_id}')
    r=base_record(lot_id)
    r.update(name=name,year=year,sex=sex,color=color,sire=clean(parents[0]),dam=clean(parents[1]),dam_sire=clean(parents[2]),
             consignor=consignor,catalog_url=url,card_text=raw,session=session,amount_usd=amount,rna=rna,withdrawn=withdrawn,
             source_result_text=tail[outcome_start:].strip(),source_identity_text=identity)
    if name.upper()=='EMBRYO':r['lot_type']='embryo';r['sex']=None;r['color']=None
    r['sale_result']='Withdrawn' if withdrawn else f'${amount:,.0f}'+(' RNA' if rna else '')
    c=(catalog or {}).get(lot_id)
    normalize=lambda v: re.sub(r'[^a-z0-9]','',(v or '').lower())
    matches=c and normalize(c['name'])==normalize(name) and normalize(c['sire'])==normalize(r['sire']) and normalize(c['dam'])==normalize(r['dam'])
    if c:r['catalog_fields']=c
    if matches:
        r['color']=r['color'] or c.get('color')
        r['catalog_url']=c['catalog_url']
    if identity_has_buyer:
        # Never place buyer names in the consignor field. Commas are not a safe
        # delimiter because both businesses and buyer names can contain them.
        r['consignor']=None
        if matches and c.get('consignor'):
            r['consignor']=c['consignor']
            r['consignor_attribution']='Matched archived catalog name and parents; source combined consignor/buyer text retained.'
            norm_consignor=normalize(c['consignor'])
            if normalize(identity).startswith(norm_consignor):
                count=0
                for index,char in enumerate(identity):
                    if char.isalnum():count+=1
                    if count==len(norm_consignor):
                        r['buyer_name']=identity[index+1:].strip(' ,|') or None
                        break
        if not r['consignor']:
            quality.append('Consignor/buyer boundary could not be verified against the catalog; attribution left unknown.')
    if quality:r['data_quality_notes']=quality
    return finish(r)


def parse_qhn_article(html, url, year, title, session=None, catalog=None, identity_has_buyer=False):
    parser=CatalogParser();parser.feed(html)
    root=parser.stack[0]
    headings=[clean(n.text()) for n in root.descendants() if n.tag=='h1']
    if title not in headings or str(year) not in title:raise ValueError('Historical article title/year mismatch')
    active=False;current=session;records={};failures=[];candidates=0;highlights=[];in_highlights=False
    for node in root.descendants():
        text=clean(node.text())
        if node.tag in {'h2','h3','h4'}:
            if re.search(r'hip[- ]by[- ]hip|hip by hip',text,re.I):active=True;in_highlights=False
            elif text.startswith('NCHA Futurity') and ('Sale' in text):active=True;in_highlights=False;current=text
            elif re.search(r'Top\s+Five|Top\s+\d+',text,re.I):active=False;in_highlights=True
        if node.tag!='p' or not re.match(r'^\d{4}\b',text):continue
        if in_highlights:
            highlights.append(text)
            continue
        if not active:continue
        candidates+=1
        try:
            record=parse_qhn_row(text,url,current,catalog,identity_has_buyer)
            if record['id'] in records:raise ValueError(f"Duplicate hip {record['id']}")
            records[record['id']]=record
        except ValueError as error:failures.append(str(error))
    if failures:raise ValueError('\n'.join(failures))
    if not records or len(records)!=candidates:raise ValueError('No complete historical lot records found')
    for text in highlights:
        record=parse_qhn_row(text,url,session,catalog,identity_has_buyer)
        existing=records.get(record['id'])
        if existing:
            if any(existing[k]!=record[k] for k in ('amount_usd','rna','withdrawn')):
                raise ValueError(f"Highlight/result disagreement on hip {record['id']}")
        else:
            record['source_section']='Published high-seller row; omitted from the main hip-by-hip section.'
            records[record['id']]=record
    return records


def scrape_historical(event, read_source):
    """Reconcile result rows with a separately published catalog, never infer prices."""
    captures = []

    def read(url, filename):
        payload = read_source(url, filename)
        if isinstance(payload, str):
            payload = payload.encode('utf-8')
        captures.append(dict(url=url, sha256=hashlib.sha256(payload).hexdigest()))
        return payload.decode('utf-8')

    catalog = parse_qdata(read(event['catalog_source'], event['catalog_capture_file']), event['catalog_source'])
    if len(catalog) != event['expected_catalog_count']:
        raise ValueError('Historical catalog count changed; review sources before importing')
    records = {}
    for article in event['articles']:
        rows = parse_qhn_article(read(article['url'], article['capture_file']), article['url'],
                                 event['year'], article['title'], catalog=catalog,
                                 identity_has_buyer=event['year'] == 2024)
        if records.keys() & rows.keys():
            raise ValueError('Duplicate hips across historical result articles')
        for row in rows.values():
            row['results_source'] = article['url']
        records.update(rows)
    if len(records) != event['expected_result_count']:
        raise ValueError('Historical result count changed; review sources before importing')
    if records.keys() - catalog.keys():
        raise ValueError('Published result hips do not reconcile with the catalog')
    reported = len(records)
    missing = sorted(catalog.keys() - records.keys(), key=lambda value: int(re.sub(r'\D', '', value)))
    for hip in missing:
        c = catalog[hip]
        row = base_record(hip)
        for field in ('name', 'sex', 'color', 'sire', 'dam', 'dam_sire', 'consignor', 'catalog_url'):
            row[field] = c.get(field)
        row['catalog_fields'] = c
        row['data_quality_notes'] = ['Catalog entry only: result and birth year were not published in the retrieved sources.']
        row['card_text'] = ' | '.join(str(c.get(field) or '') for field in ('name', 'sire', 'dam', 'consignor'))
        records[hip] = finish(row)
    unknown_consignors = sum(not row['consignor'] for row in records.values())
    note = f'{reported:,} published results reconciled against {len(catalog):,} catalog entries.'
    if missing:
        note += f' Partial results: {len(missing)} catalog-only lots have unknown outcomes and birth years. Totals and year-over-year comparisons are incomplete.'
    if unknown_consignors:
        note += f' Consignor attribution is unknown for {unknown_consignors} lots where the combined consignor/buyer text could not be verified against the catalog.'
    note += ' Result articles take precedence over presale catalog names and pedigrees; source text is retained.'
    metadata = {key: value for key, value in event.items() if key not in {'articles', 'catalog_capture_file', 'expected_catalog_count', 'expected_result_count'}}
    metadata.update(coverage_status='partial' if missing else 'catalog-reconciled', coverage_note=note,
                    coverage=dict(catalog_lots=len(catalog), published_results=reported, unreported_hips=missing,
                                  unknown_consignors=unknown_consignors),
                    results_sources=[article['url'] for article in event['articles']], source_captures=captures,
                    last_scraped=datetime.now(timezone.utc).isoformat(timespec='seconds'))
    ordered = dict(sorted(records.items(), key=lambda item: int(re.sub(r'\D', '', item[0]))))
    return identify_records(ordered, event['id']), metadata


def main():
    parser = argparse.ArgumentParser(description='Import completed historical sales once; validate every source before writing.')
    parser.add_argument('--event', default='all', help='Historical event ID or all')
    parser.add_argument('--source-dir', type=Path, help='Directory of saved public article HTML and catalog captures; filenames are in the manifest')
    parser.add_argument('--dry-run', action='store_true', help='Validate and report without writing files')
    args = parser.parse_args()
    events = json.loads((ROOT / 'scripts/historical_sales.json').read_text())
    chosen = [e for e in events if args.event == 'all' or e['id'] == args.event]
    if not chosen:
        parser.error('Unknown historical event')
    registry_path = ROOT / 'data/sales.json'
    registry = json.loads(registry_path.read_text())
    updates = []
    for event in chosen:
        destination = ROOT / 'data' / event['file']
        if not args.dry_run and (destination.exists() or any(e['id'] == event['id'] for e in registry)):
            raise ValueError(f"{event['id']} already exists; completed historical sales cannot be overwritten")
        reader = (lambda url, filename: (args.source_dir / filename).read_bytes()) if args.source_dir else (lambda url, filename: download(url))
        records, metadata = scrape_historical(event, reader)
        updates.append((destination, records, metadata))
        print(f"Validated {event['id']}: {len(records)} catalog lots; {metadata['coverage']['published_results']} published results")
    if args.dry_run:
        return
    # All selected sources must pass before any data or registry changes are made.
    for destination, records, metadata in updates:
        destination.write_text(json.dumps(records, indent=2, ensure_ascii=False) + '\n')
        registry.append(metadata)
    registry_path.write_text(json.dumps(registry, indent=2, ensure_ascii=False) + '\n')


if __name__ == '__main__':
    main()
