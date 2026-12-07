#!/usr/bin/env python3
"""Refresh registered catalogs as one validated batch, with browser fallback."""
import argparse
import json
import re
from html.parser import HTMLParser
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scrape import parse_catalog
from scripts.sale_adapters import scrape_external
from record_ids import identify_records


def select_events(events, selection):
    """Completed catalogs are immutable through the refresh command."""
    if selection in ("all-active", "all"):
        return [event for event in events if event.get("refresh_status", "active") == "active"]
    chosen = [event for event in events if event["id"] == selection]
    if not chosen:
        raise ValueError(f"Unknown event ID: {selection}")
    if chosen[0].get("refresh_status", "active") != "active":
        raise ValueError(f"{selection} is complete and will not be scraped again")
    return chosen


def fetch(url):
    try:
        with urlopen(Request(url, headers={"User-Agent": "WesternPerformanceHorseSales/1.0"}), timeout=60) as response:
            html = response.read().decode("utf-8")
        # Raw HTML can contain cards whose useful fields are added by JavaScript.
        # A card count alone does not establish that the response is usable.
        validate(parse_catalog(html, url), {})
        return html
    except Exception as error:
        print(f"Direct fetch unavailable ({type(error).__name__}); trying Chromium for {url}")
        from playwright.sync_api import sync_playwright
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            try:
                page = browser.new_page()
                response = page.goto(url, wait_until="networkidle", timeout=90000)
                if response is None or response.status >= 400:
                    raise RuntimeError("Catalog returned an HTTP error in the browser")
                page.locator(".salelist").first.wait_for(timeout=30000)
                html = page.content()
                validate(parse_catalog(html, url), {})
                return html
            finally:
                browser.close()


def validate(records, previous, required_fields=None):
    if not records:
        raise ValueError("Refusing an empty catalog")
    if previous and len(records) < len(previous) * .8:
        raise ValueError("Catalog count dropped by more than 20%; refusing to replace existing data")
    for lot_id, horse in records.items():
        if horse["id"] != lot_id:
            raise ValueError("Lot ID mismatch")
        required = required_fields if required_fields is not None else ("name", "consignor", "description", "pedigree", "year")
        missing = [k for k in required if not horse.get(k)]
        if not horse["withdrawn"] and missing:
            raise ValueError(f"Missing core fields on hip {lot_id}: {', '.join(missing)}")
    old_results = sum(h.get("sale_result") is not None for h in previous.values())
    new_results = sum(h.get("sale_result") is not None for h in records.values())
    if old_results and new_results < old_results * .8:
        raise ValueError("Reported results dropped by more than 20%; check source before updating")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--event", default="all-active", help="Active event ID, or all-active (completed sales are excluded)")
    parser.add_argument("--dry-run", action="store_true", help="Show selected active sales without fetching or changing files")
    args = parser.parse_args()
    registry_path = ROOT / "data" / "sales.json"
    events = json.loads(registry_path.read_text())
    candidates_path = ROOT / 'scripts' / 'additional_sales.json'
    candidates = json.loads(candidates_path.read_text()) if candidates_path.exists() else []
    new_event = next((e for e in candidates if e['id'] == args.event and not any(old['id'] == e['id'] for old in events)), None)
    try:
        chosen = [new_event] if new_event else select_events(events, args.event)
    except ValueError as error:
        parser.error(str(error))
    if not chosen:
        print("No active sales selected; no files changed.")
        return
    if args.dry_run:
        for event in chosen:
            print(f"Would refresh {event['id']}: {event['name']} ({event['year']})")
        return
    updates = []
    for event in chosen:
        if Path(event["file"]).name != event["file"]:
            raise ValueError("Invalid data filename")
        destination = ROOT / "data" / event["file"]
        previous = json.loads(destination.read_text()) if destination.exists() else {}
        if event.get('source_kind'):
            if new_event and destination.exists():
                raise ValueError('New event destination already exists; refusing to overwrite an unregistered historical file')
            records = identify_records(scrape_external(event), event['id'])
            validate(records, previous, event.get('required_fields'))
            updates.append((destination, records))
            print(f"Validated {event['id']}: {len(records)} lots")
            continue
        html = fetch(event["source"])
        # The rolling source URL must still describe the registered sale year.
        class TextCollector(HTMLParser):
            def __init__(self):
                super().__init__()
                self.parts = []
            def handle_data(self, text): self.parts.append(text)
        collector = TextCollector()
        collector.feed(html)
        source_year = re.search(r"Browse\s+the\s+(\d{4})\s+consignments", " ".join(collector.parts), re.I)
        if not source_year or int(source_year[1]) != event["year"]:
            raise ValueError(f"Source year does not match {event['id']}; preserve historical files and register the new event separately")
        records = identify_records(parse_catalog(html, event["source"]), event['id'])
        validate(records, previous)
        updates.append((destination, records))
        print(f"Validated {event['id']}: {len(records)} lots")
    # No files are replaced until every selected catalog passes validation.
    stamp = datetime.now(timezone.utc).isoformat(timespec="seconds")
    for event in chosen:
        event["last_scraped"] = stamp
    if new_event:
        events.append(new_event)
    for destination, records in updates:
        temporary = destination.with_suffix(".json.tmp")
        temporary.write_text(json.dumps(records, indent=2, ensure_ascii=False) + "\n")
        temporary.replace(destination)
    registry_path.write_text(json.dumps(events, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
