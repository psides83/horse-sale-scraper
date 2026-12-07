"""Stable identities for sale appearances, separate from source hip numbers."""
import re
from name_formatting import normalize_record_names


def identify_records(records, event_id):
    if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', event_id):
        raise ValueError('Invalid event ID')
    identified = {}
    for source_key, record in records.items():
        hip = str(record.get('hip') or record['id'])
        record_id = f'{event_id}:{hip}'
        if record.get('event_id') not in (None, event_id):
            raise ValueError('Record belongs to another event')
        if record['id'] not in (hip, record_id) or source_key not in (hip, record_id):
            raise ValueError('Record ID does not match its event and hip')
        if not re.fullmatch(r'\d+[A-Za-z]?', hip):
            raise ValueError('Invalid hip number')
        if record_id in identified:
            raise ValueError('Duplicate event/hip identity')
        row = dict(record, id=record_id, hip=hip, event_id=event_id)
        if row.get('superseded_lots'):
            row['superseded_lots'] = [dict(old, id=f'{record_id}:superseded:{index}', hip=hip, event_id=event_id)
                                      for index, old in enumerate(row['superseded_lots'], 1)]
        identified[record_id] = normalize_record_names(row)
    return identified
