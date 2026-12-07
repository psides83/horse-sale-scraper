"""Display capitalization only; preserve spelling, punctuation, and raw evidence."""
import re

ACRONYMS = set('CD MVP CR NRR SJR SDP ARC LBR RBS RHM LTK RFR TNR NMSU DRF LAR RHH RHC WSG AQHA APHA NRHA NRCHA NCHA LLC LLP LTD INC USA II III IV VI VII VIII IX'.split())
# Two-letter initials remain uppercase, except ordinary words and name particles.
WORDS = set('AM AN AS AT BE BY DO GO HE IF IM IN IS IT ME MY NO OF OH OK ON OR SO TO UP US WE YA YE YO TA DA DE DI DU EL LA LE LO AL BO ED JO TY MR MS DR JR SR ST'.split())
WORD = re.compile(r"[^\W\d_]+(?:['’][^\W\d_]+)*", re.UNICODE)


def proper_name(value):
    if value is None:
        return None
    value = ' '.join(value.split())
    def capitalize(match):
        word = match.group(0)
        upper = word.upper()
        if upper in ACRONYMS or len(word) == 2 and word.isalpha() and upper not in WORDS:
            return upper
        result = word.lower().capitalize()
        if re.match(r'^Mc[a-z]', result):
            result = result[:2] + result[2].upper() + result[3:]
        if re.match(r"^[ODL]['’][a-z]", result):
            result = result[:2] + result[2].upper() + result[3:]
        return result
    return WORD.sub(capitalize, value)


def normalize_record_names(record):
    row = dict(record)
    for field in ('name', 'sire', 'dam', 'dam_sire', 'consignor', 'buyer_name'):
        if field in row:
            row[field] = proper_name(row[field])
    if row.get('sire') and row.get('dam'):
        row['pedigree'] = f"({row['sire']} x {row['dam']}" + (f", by {row['dam_sire']}" if row.get('dam_sire') else '') + ')'
    if row.get('superseded_lots'):
        row['superseded_lots'] = [normalize_record_names(old) for old in row['superseded_lots']]
    # card_text, source_fields, catalog_fields, and source PDF/header text stay raw.
    return row
