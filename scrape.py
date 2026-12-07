#!/usr/bin/env python3
"""Export Western Bloodstock consignment cards to JSON (Python standard library)."""

import argparse
import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse
from urllib.request import Request, urlopen
from record_ids import identify_records

URL = "https://westernbloodstock.com/consignor-fut/"
OUTPUT_NAMES = {
    "/consignor-fut": "ncha-2026-sale.json",
    "/consignor-nrc": "nrcha-2026-sale.json",
}


class Node:
    def __init__(self, tag="", attrs=()):
        self.tag, self.attrs, self.children = tag, dict(attrs), []

    def text(self):
        return " ".join(c.text() if isinstance(c, Node) else c for c in self.children)

    def find(self, cls):
        if cls in self.attrs.get("class", "").split():
            return self
        for child in self.children:
            if isinstance(child, Node):
                found = child.find(cls)
                if found is not None:
                    return found
        return None

    def descendants(self):
        yield self
        for child in self.children:
            if isinstance(child, Node):
                yield from child.descendants()


def text_after(card, marker, stop_tag=None):
    """Collect text after a semantic node, including optional wrapper elements."""
    parts = []
    started = False
    stopped = False

    def visit(item):
        nonlocal started, stopped
        if stopped:
            return
        if item is marker:
            started = True
            return
        if isinstance(item, str):
            if started:
                parts.append(item)
            return
        if started and stop_tag and item.tag == stop_tag:
            stopped = True
            return
        for child in item.children:
            visit(child)

    if marker is not None:
        visit(card)
    return clean(" ".join(parts))


class CatalogParser(HTMLParser):
    VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack, self.cards = [Node()], []

    def handle_starttag(self, tag, attrs):
        node = Node(tag, attrs)
        self.stack[-1].children.append(node)
        if "salelist" in node.attrs.get("class", "").split():
            self.cards.append(node)
        if tag == "br":
            node.children.append("\n")
        if tag not in self.VOID:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in self.VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                del self.stack[i:]
                break

    def handle_data(self, data):
        self.stack[-1].children.append(data)


def clean(text):
    return " ".join(text.split())


def parse_catalog(html, url=URL):
    parser = CatalogParser()
    parser.feed(html)
    records = {}
    for card in parser.cards:
        def field(cls):
            node = card.find(cls)
            return clean(node.text()) if node is not None else None

        hip = field("wb-lot-hip")
        raw = clean(card.text())
        # Raw cards begin with the hip; JS-enhanced cards move it into a span.
        match = re.search(r"\b(?:Hip\s+)?(\d+)\b", hip, re.I) if hip else re.match(r"^(\d+)\b", raw)
        if not match:
            raise ValueError(f"Card has no hip/lot number: {raw}")
        lot_id = match[1]
        if lot_id in records:
            raise ValueError(f"Duplicate hip/lot number: {lot_id}")
        # Remove media labels, retaining all other original card text.
        media = card.find("wb-lot-media")
        if media is not None:
            media.children.clear()
        name = field("HorseName")
        name_node = card.find("HorseName")
        catalog_url = None
        if name_node:
            href = name_node.attrs.get("href", "")
            horse_id = re.search(r"[?&]HorseID=(\d+)", href, re.I)
            catalog_url = urljoin(url, "?HorseID=" + horse_id[1] if horse_id else href)
        consigned = field("wb-lot-cons")
        if not consigned:
            consigned = next((clean(n.text()) for n in card.descendants()
                              if n.tag == "strong" and re.match(r"^Consigned\s+by\b", clean(n.text()), re.I)), None)
        pedigree_node = next((n for n in card.descendants() if n.tag == "em"), None)
        result = field("wb-lot-result") or text_after(card, pedigree_node) or None
        raw = clean(card.text())
        # Start after the horse name so a hip or consignor number cannot be a year.
        description_text = text_after(card, name_node, stop_tag="em")
        description = re.search(r"\b((?:19|20)\d{2})\s+(.+?)\s+(stallion|mare|gelding|colt|filly)\b", description_text, re.I)
        year_only = re.search(r"\b((?:19|20)\d{2})\b", description_text)
        pedigree_text = pedigree_node.text() if pedigree_node else ""
        pedigree = re.search(r"\((.+?)\s+x\s+(.+?),\s*by\s+(.+?)\)", clean(pedigree_text), re.I)
        amount = re.search(r"\$([\d,]+(?:\.\d+)?)", result or "")
        records[lot_id] = {
            "id": lot_id,
            "consignor": re.sub(r"^Consigned by\s+", "", consigned, flags=re.I) if consigned else None,
            "name": name,
            "catalog_url": catalog_url,
            "description": description.group(0) if description else year_only[0] if year_only else None,
            "year": int(description[1]) if description else int(year_only[1]) if year_only else None,
            "color": description[2] if description else None,
            "sex": description[3] if description else None,
            "pedigree": pedigree[0] if pedigree else None,
            "sire": pedigree[1] if pedigree else None,
            "dam": pedigree[2] if pedigree else None,
            "dam_sire": pedigree[3] if pedigree else None,
            "sale_result": result,
            "amount_usd": float(amount[1].replace(",", "")) if amount else None,
            "rna": bool(re.search(r"\bRNA\b", result or "", re.I)),
            "withdrawn": bool(re.search(r"\bWITHDRAWN\b", raw, re.I)),
            "card_text": raw,
        }
    if not records:
        raise ValueError("No cards found; the site may have changed or blocked the request. Output was not overwritten.")
    return dict(sorted(records.items(), key=lambda item: int(item[0])))


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--url", default=URL)
    ap.add_argument("--html", type=Path, help="Parse a saved HTML page instead of fetching the website")
    ap.add_argument("--output", type=Path, help="Destination JSON path; defaults to the sale-specific filename in data/")
    ap.add_argument("--event-id", help="Stable registry event ID; defaults to the output filename without -sale.json")
    args = ap.parse_args()
    if args.output is None:
        filename = OUTPUT_NAMES.get(urlparse(args.url).path.rstrip("/"), "consignments.json")
        args.output = Path(__file__).parent / "data" / filename
    if args.html:
        html = args.html.read_text(encoding="utf-8")
    else:
        request = Request(args.url, headers={"User-Agent": "HorseSaleScraper/1.0", "Accept": "text/html"})
        with urlopen(request, timeout=60) as response:
            html = response.read().decode(response.headers.get_content_charset() or "utf-8")
    event_id = args.event_id or args.output.stem.removesuffix('-sale')
    if not args.event_id and not re.fullmatch(r'.+-\d{4}', event_id):
        ap.error('Supply --event-id when the output filename does not identify a sale and year')
    records = identify_records(parse_catalog(html, args.url), event_id)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    temporary = args.output.with_suffix(".json.tmp")
    temporary.write_text(json.dumps(records, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    temporary.replace(args.output)
    print(f"Saved {len(records)} cards to {args.output}")


if __name__ == "__main__":
    main()
