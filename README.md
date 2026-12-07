# Western Performance Horse Sales

Exports every card from Western Bloodstock's NCHA and NRCHA catalogs.
Requires Python 3.8+; no packages to install.

```sh
python3 scrape.py
python3 scrape.py --url https://westernbloodstock.com/consignor-nrc/
```

The first command saves `data/ncha-2026-sale.json`; the second saves
`data/nrcha-2026-sale.json`.

The JSON is an object keyed by a globally unique sale-record ID, such as
`ncha-2025:1001`. Each record stores that same string as `id`, its source lot
number as `hip` (for example, `1001`), and its sale as `event_id`. Fields include consignor, horse name, catalog link, description,
year, color, sex, full pedigree, sire, dam, dam's sire, original sale result,
numeric USD amount, RNA flag, withdrawal flag, and the original card text.
Video/photo badges and media are omitted. Missing values are `null`; an RNA flag
of `false` does not establish that a horse sold. Embryo lots have a year but no
color or sex. Withdrawn lots retain the limited information shown on their cards.

If the site blocks direct requests, save the complete catalog HTML from a browser
and parse it locally:

```sh
python3 scrape.py --html catalog.html
python3 scrape.py --url https://westernbloodstock.com/consignor-nrc/ --html nrcha-catalog.html
```

Optional: `--url URL` and `--output PATH`. The scraper rejects missing cards,
missing IDs, and duplicate IDs before replacing the output. It requests only the
catalog page; it does not crawl linked horse detail pages.

The included exports were collected December 5, 2026 from the browser DOM:
NCHA contains 1,364 lots (59 withdrawn), and NRCHA contains 296 lots (20 withdrawn).
Direct HTTP requests were blocked in the collection environment, so the scraper
ran against complete browser HTML snapshots.

## Sale analytics dashboard

Next.js 16, React 19, Tailwind CSS 4, and Recharts. Uses both JSON exports directly;
restart/rebuild after refreshing the data for a production deployment.

```sh
npm install
npm run dev
```

Open http://127.0.0.1:3000. Node.js 22+ recommended.

- Overview: sold gross, median, mean, highest price, clearance, price distribution,
  age values, outcome breakdown, and sale comparison.
- Bloodlines and consignors: rankings by median or gross, with sample sizes.
- Explore: combined filters for sale, calendar age, sex, result, sire, consignor,
  color, and amount; search names, hips, dams, and dams' sires.
- Select up to four horses for comparison; open full lot details and original entries.
- Download the entire filtered selection as CSV, independently of pagination.

Age is 2026 minus birth year, following January 1 horse age conventions. Embryos
are separate. Sold statistics exclude RNA bids, withdrawals, and unreported lots.
Clearance is sold / (sold + RNA), so it reflects reported outcomes only. Data is a
snapshot, not a live feed. Market prices are gross. Separate seller proceeds
estimates deduct configured commissions, before consignment fees and other expenses.

The scraper now extracts descriptions and pedigrees from their own HTML elements
to avoid confusing consignor numbers or parenthesized agent names with horse data.

```sh
npm test
npm run typecheck
npm run build
npm start
```

The production build uses webpack for compatibility with restricted local process
permissions. The app is local and has not been published to a hosting service.

## Western Performance Horse Sales

Project/package name: `western-performance-horse-sales`.
Requested GitHub repository name: `wester-performance-horse-sales`.

### Adding events, disciplines, and historical years

Register each event in `data/sales.json` with a unique `id`, stable `series`,
`name`, `year`, `discipline`, `source`, JSON `file`, and `last_scraped` date.
The site loads every registered file automatically. Record IDs combine the event
ID and hip, so the same hip in another sale or year cannot collide. IDs are stable
across refreshes and name/result corrections. They identify sale appearances, not
the horse across its lifetime. Tables, search, and dialogs use `hip`; CSV exports
include both `id` and `hip`. Source parsers reconcile by hip internally, and all
export commands apply `record_ids.identify_records` before saving. Superseded
replacement entries have separate IDs ending in `:superseded:1`, etc. The new IDs
match the previous browser keys, preserving existing favorites and comparisons.
The age formula uses each event's sale year. Other providers may require a new
HTML parser; registration alone supports the current Western Bloodstock format.

Keep one JSON per event per year. Never replace a historical file with next year's
catalog. The refresh script checks the page's displayed consignment year before
writing. Rolling URLs may stop serving older years; those historical snapshots
should then be kept locally and omitted from future refresh selections.

Market trends include catalog counts, sold counts, sold/catalog ratio, RNA,
unreported results, gross, median, mean, and consecutive-year price changes.
Charts appear when two years are available. There is currently only a 2026 baseline.
Sire, dam, and dam-sire groups include every sample size, with single-sale notes.
Outlier labels use the 1.5× IQR rule on all loaded sold prices, require at least four
sold observations, and do not remove any prices from statistics.

Favorites, current comparison selections, and named research views persist in
localStorage on the visitor's browser. Sharing copies filters and comparison IDs
into the URL. Browser-local favorites are not shared. There are no accounts or
cross-device synchronization. Use a deployed URL for links other people can open.

### Manual scrape → GitHub commit → Vercel deployment

1. Create the GitHub repository and push this project to its default branch.
2. Import it into Vercel as a Next.js project. Use Node 22, `npm run build`, and
   the repository root. Public site access requires no app login; ensure Vercel
   deployment protection is configured for the intended public production access.
3. In Vercel, create a production-branch **Deploy Hook** under project settings
   → Git → Deploy Hooks. Store its URL as a GitHub Actions repository secret named
   `VERCEL_DEPLOY_HOOK`. Treat the URL as a secret; do not commit it.
4. In GitHub Actions, select **Refresh sale data** → **Run workflow**. Choose `ncha-2026`
   or `all-active` to refresh every active event; leave deployment checked to request a build.
   There is deliberately no schedule.

The workflow attempts HTTP fetching, then Chromium through Python Playwright if
needed. It validates all selected catalogs before replacing files, rejects major
count/result regressions, runs Python and JS tests and a production build, commits
only `data/`, pushes, and POSTs the Vercel hook. The hook builds the latest commit
on its configured branch. The workflow confirms the request was accepted; Vercel's
dashboard provides the final deployment status. An ordinary Git integration may
also auto-deploy the commit, so enable only one deployment trigger if duplicates
occur. Repository branch protections must allow this workflow's data commit.
If the hook is missing, data still commits but the deployment step fails clearly;
rerun after configuring the secret. A source block or CAPTCHA fails the job without
overwriting the datasets.

Local refresh (after installing Playwright from PyPI and its Chromium browser):

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
python3 scripts/refresh_sales.py --event ncha-2026
```

The workflow is prepared locally; GitHub and Vercel setup must be completed before
it can run. Vercel docs: https://vercel.com/docs/deploy-hooks

### Comparing and sorting

Click a table column header to sort; click again to reverse the direction. The
active header has an up/down icon and an accessible `aria-sort` state. Sorting
applies to the complete filtered dataset before catalog pagination; CSV exports
follow that order. Missing values stay last in both directions. All tables use
header sorting, including rankings, age/sex cohorts, and yearly/event history.

Minimum sold sample defaults to 1. Raise it to hide small bloodline/consignor and
age/sex groups and to withhold under-sized peer benchmarks. This control does not
change catalog rows, global KPIs, or historical totals. Shared/saved research links
retain the threshold, table sort directions, and trend event selection.

Lot details and side-by-side comparisons show peer median/mean from other sold
horses of the same age and sex in that event and sale year. The subject is excluded.
These benchmarks use the full event catalog independently of current filters;
RNA bids, embryos, unknown ages/sexes, and other event/year records are excluded.

### Sale selection

The dashboard initially shows the first registered sale event (currently NCHA
Futurity Sales 2026), rather than aggregated data. The prominent Sale event control
switches between exact events, including their year. Enable **Combine sales** to
select multiple events explicitly; at least one sale must stay selected.

Charts, headline statistics, rankings, filter options, outlier flags, catalog rows,
and CSV exports use only the selected event(s). Every lot retains its source sale
name, event ID, and year, including in combined views and CSV downloads. Changing
sales clears catalog filters and pagination to avoid carrying incompatible values
into the new event. Reset filters keeps the chosen sales. Shared and saved views
preserve both selected event IDs and single/combined mode. Older explicitly shared
all-sales URLs still restore their intended combined view.

### Bloodline profiles

Open a sire, dam, or dam's sire name in the rankings or a horse's pedigree details,
or use **Explore profiles**. Dedicated `/bloodlines` URLs retain the pedigree role,
name, and explicit single/combined sale selection. Names match exactly after case
and whitespace normalization; similar names are never merged automatically.

Each profile offers sold-only median/mean/gross/top price, clearance and outcome
coverage, a price distribution, yearly results and trends, other-parent crosses,
and sortable/paginated offspring appearances. Age, sex, outcome, and text filters
apply to profile figures. CSV exports follow the complete filtered sort order.
Crosses and pedigree links open related profiles; horse names open details with
the original result, source link, and same-age/sex peer benchmark.

A profile starts with all matching appearances in the selected sales, independently
of the dashboard's other filters. Profile sharing includes its name, role, and
sale selection; offspring filters can be set on the destination. Counts represent
sale appearances, not verified unique lifetime progeny. Withdrawals without pedigree
fields cannot be assigned to a bloodline. Limited sold samples are labeled. Yearly
charts show a baseline until multiple selected sale years are available.

`next.config.mjs` explicitly includes `data/*.json` in the server trace for the
profile route so Vercel can load registered event files at runtime.

### Comparable-horse finder

Open any named horse from the dashboard or a bloodline profile. The finder starts
with all five traits required: age, sex, sire, discipline, and sale year. It uses
only the selected sale catalogs, independently of other active catalog filters.
Toggle traits individually or choose any sire to broaden explicitly; matching is
never loosened automatically. Missing values never count as matching traits.

Results show the five-trait match count, matching traits, sale/hip, age, sex, sire,
discipline, year, actual outcome and amount. Headers sort the complete results
before pagination. Click a comparable's name to inspect it as the next reference.
Sold + RNA is the default; sold-only and unreported-inclusive views are available.
Sold-only medians/means respect the dashboard's minimum sample control, while the
rows remain inspectable. RNA bids never contribute to the sold-price summary.

The reference appearance and all case/whitespace-normalized appearances of its
registered name are excluded, as are embryos and withdrawn cards. Other horses'
repeat appearances remain individually identified by event/hip. These comparisons
do not account for uncollected training, earnings, condition, or fees.

### Completed sales and selective refreshes

The manual action's sale dropdown defaults to `ncha-2026`. `all-active` refreshes
only events whose `refresh_status` is `active`. NRCHA 2026 is marked `complete`:
its saved catalog remains available on the site but is excluded from future
refreshes. Explicitly requesting a completed event fails before fetching data.
The legacy `all` CLI value also means active sales only.

Mark a finished sale `"refresh_status": "complete"` in `data/sales.json` to freeze
it. New events should specify `"refresh_status": "active"`; older registry entries
without this field are treated as active. Add each new active ID to the workflow's
`inputs.event.options` list as well (GitHub choice lists are static). Do not add
completed events to the dropdown. The `all-active` option automatically includes
newly registered active events even before adding an individual dropdown option.

Preview the selection without network requests or file updates:

```sh
python3 scripts/refresh_sales.py --event ncha-2026 --dry-run
```

### Mobile verification

The mobile audit covered 320×568, 375×812, 390×844, 430×932, and 768×1024
browser viewports, with a 1280×900 desktop regression check. It checked dashboard
and profile page containment, charts, sale selection, filters, saved-view form,
header sorting, comparable criteria, both lot-detail dialogs, menu dismissal,
and CSV export. Analytical tables remain horizontally scrollable within their
containers; the page and dialogs no longer inherit their full table widths.

The mobile drawer has a close control, outside-tap/Escape dismissal, focus
containment, background interaction/scroll locking, and cleanup when switching
to desktop. Form controls use 16px text and at least 44px height on phones; key
controls and comparison checkboxes have larger touch targets. Dialog headers
keep the close control reachable while scrolling. Narrow pagination and forms wrap.

These checks were made in the local browser, not on physical iOS/Android devices.
Native on-screen keyboards, device-specific safe areas, and Safari behavior still
benefit from real-device testing.

### Raw catalog HTML and rendered-browser fallback

The source website uses JavaScript to add the `wb-lot-cons`, `wb-lot-hip`, and
`wb-lot-result` classes. A normal HTTP fetch receives the original card markup,
where the hip is leading text, the consignor is a strong element, and the result
is text after the pedigree. The parser supports both formats, including nested
wrappers, and reads birth-year text only after the horse name. Legacy horse links
are rebased to the current sale URL by their HorseID, matching the site's behavior.

The refresh command validates core fields on the HTTP response before accepting
it. If they are incomplete, it tries the rendered browser response and validates
that too. Validation errors list the missing fields and affected hip. No selected
dataset is replaced until every selected sale passes validation. Workflow setup
actions use v7 (Node 24 runtime) to avoid the Node 20 deprecation warning.

## Additional sale sources

The site now includes NRHA Markel Futurity Sales (reining), Pink Buckle, and Ruby Buckle (barrel racing), each as a separate 2026 event. The original Western Bloodstock events remain unchanged. New source adapters live in `scripts/sale_adapters.py`; annual source definitions live in `scripts/additional_sales.json`.

Install scraper dependencies with `python -m pip install playwright pdfplumber==0.11.9`.
To import an **unregistered** event once, run:

```sh
python scripts/refresh_sales.py --event nrha-2026
python scripts/refresh_sales.py --event pink-buckle-2026
python scripts/refresh_sales.py --event ruby-buckle-2026
```

These commands have already populated `data/` for 2026. Imported snapshots are registered as complete, so rerunning them fails without changing the saved data. `all-active` and the GitHub Actions dropdown continue to update only active sales; completed events are excluded. For a new annual sale, add a new event ID and year-specific source URLs, never reuse a historical event ID. `--dry-run` previews selection without fetching. A reviewed correction to a completed event requires explicitly setting its registry `refresh_status` to `active`, running that event alone, then marking it complete again.

### Parsing and outcome rules

- NRHA uses its publicly linked results CSV, preserves the horse-sale session and source fields, and excludes the NRHyA donation auction of stallion breeding services. Hip suffixes such as `482 A` normalize to `482A`. RNA prices remain unsold bids; OUT means withdrawn.
- Buckle results use official, year-specific PDF files. Prices are extracted in PDF drawing order because long names overlap adjacent price cells. Imports must reconcile calculated sold gross against the PDF's published total. Displayed averages and medians are calculated from individual lots, rather than copied from source summary rows.
- `$0` with PASS OUT is unsold, represented as RNA with no published bid amount. OUT OF SALE means withdrawn. No `$0` sold transactions are inferred. Original result fields and outcome text are retained.
- QData catalogs enrich missing pedigree and color only when the lot name and available parent names agree with final results. Final results take priority; conflicting presale data remain available under `catalog_fields`. Missing dams, maternal grandsires, and birth years remain unknown. DOB `9999` is treated as a placeholder. Foals in utero have explicit embryo classification, even when a source labels them mare or assigns the current sale year.
- Ruby Buckle 2026 hip 45 is the explicitly reviewed replacement **Que Paso**. The withdrawn **R Diva** entry is preserved in `superseded_lots`. The exception checks both names and outcomes; all other duplicate hips fail the import.
- Commission rates are sale-specific and verified independently. For 2026, [NRHA’s official sale information](https://nrha.com/breeders/) lists 8% commission across all four horse-sale sessions plus a $600 consignment fee. The [Pink Buckle](https://pinkbuckle.thesalecompany.org/) and [Ruby Buckle](https://rubybuckle.thesalecompany.org/) 2026 consignment agreements each list 8% sales commission plus a $750 consignment fee, and separately list an 8% repurchase fee. These three events now have `seller_commission_rate: 0.08`, with source URLs, fee metadata, and explanatory notes in both the registry and import manifest. Proceeds estimates deduct sold-lot commission only; flat consignment fees, repurchase fees, and other expenses are excluded. Rates were checked December 6, 2026; do not carry them into another year without checking that year’s terms.

Official sources: [NRHA Markel](https://nrhafuturity.com/sales/), [Pink Buckle results](https://pinkbuckle.com/horse-sale/1499/sale-results-by-hip), [Ruby Buckle results](https://therubybuckle.com/horse-sale/SOS/1414/sale-results-by-hip).

### Next source candidates (not included in dashboard totals)

| Sale | Discipline | Source assessment |
| --- | --- | --- |
| [The Horse Sale at Rancho Rio](https://thehorsesaleatranchorio.com/results) | Team roping | Official archive links CCI results. Its 2026 CCI page lists 65 amounts totaling $3,577,000, whereas the organizer reports 46 sold and roughly $2.77M. Do not interpret every CCI amount as a completed sale; lot-level sold/RNA reconciliation is still needed. |
| [Old West Futurities](https://www.oldwest.com/pages/2026-horse-sale-results) | Rope-horse prospects | Publishes totals separately for sold and owner-retained horses across Guthrie, Heber City and Amarillo. Lot-level outcomes must be obtained and matched to catalogs; owner-retained bids must not become gross sales. |
| [Full House Horse Sale](https://fullhousehorsesale.com/results) | Team roping, tie-down/breakaway, barrels, ranch | Publishes 2026 results as an image. Requires reviewed OCR and catalog joins before reliable lot-level ingestion. |
| [Triangle Horse Sales](https://trianglehorsesales.net/category/news/) | Mixed western performance / rope horses | Official catalog and sale summaries found. Still need complete lot-level outcome files rather than selecting only high sellers from recap articles. |

These are candidate sources, not claims of equivalent market coverage or a ranking of sale size. Calf/tie-down-specific coverage is still outstanding; mixed-event horses should not be labeled calf horses without an explicit per-lot discipline source.

### Historical NCHA and NRCHA results

Completed 2024 and 2025 events are registered separately from the current sales. The importer and source manifest are `scripts/historical_sales.py` and `scripts/historical_sales.json`. Quarter Horse News hip-by-hip results are reconciled by hip against the corresponding QData catalogs. Article titles must identify the sale year, all result rows must parse, duplicate hips are rejected, and expected catalog/result counts must match before any selected event is written. High-seller rows recover two lots omitted from the main lists; overlapping highlight prices must agree with the main results.

| Event | Catalog lots | Published result rows | Coverage |
| --- | ---: | ---: | --- |
| NCHA 2024 | 1,047 | 1,047 | All catalog hips reconciled |
| NRCHA 2024 | 256 | 256 | All catalog hips reconciled |
| NCHA 2025 | 1,061 | 1,030 | Partial: hips 2100–2130 have catalog details but no retrieved results |
| NRCHA 2025 | 251 | 251 | All catalog hips reconciled |

Catalog reconciliation means every catalog hip has a published row; it does not independently certify the auctioneer's final settlement records. Original result text, per-lot source URLs, catalog fields, and SHA-256 hashes of the retrieved source captures are retained. Historical buyer/consignor fields share a column in some sources: consignor attribution is populated only when the catalog horse name and parents match; ambiguous attribution stays unknown. Published result names and pedigrees take precedence over the presale catalog. Malformed birth years remain unknown. NCHA 2025's 31 missing outcomes remain **Unreported**, with null prices and birth years, rather than inferred sales or withdrawals. Its gross and year-over-year comparisons are incomplete; the dashboard displays the coverage warning.

One-time import (never overwrites an existing completed event):

```sh
python3 scripts/historical_sales.py --event ncha-2024 --dry-run
python3 scripts/historical_sales.py --event ncha-2024
```

The article host may reject automated HTTP requests. If so, open the public articles normally and save their article HTML plus the catalog HTML under the capture filenames in the manifest. Supply that directory with `--source-dir /path/to/captures`. Validation is identical for saved captures and direct downloads; blocked requests fail without changing data. Full copyrighted articles are not stored in the repository. Completed historical events are excluded from the annual refresh workflow.

### Focused research sections

Overview shows headline results, commission estimates, market distribution, and links to deeper research. Market Trends owns the historical charts and yearly tables. Bloodlines and Consignors own their respective rankings and profile links. The full paginated catalog and horse selection tools are available on Overview and Explore Lots; the other sections keep their specialized analysis.

Sale Comparison keeps selected events separate and requires at least two explicitly selected sales. Choose a reference sale to see median/average price changes and clearance differences (percentage points), plus per-event outcomes and result coverage. Coverage is `(sold + RNA) / (matching lots - withdrawn)`; sold/catalog uses every matching lot. Percentage-based price-range and outcome comparisons account for different sale sizes. Shared cohorts compare calendar age, sex, and discipline, requiring the minimum sold sample on both sides. They are descriptive group comparisons, not repeat-horse returns or evidence that a sale causes a price premium. Incomplete/active results are flagged, and selected events with zero matching lots remain visible with unavailable metrics shown as dashes. Shared research views retain the reference sale.

Individual horse details include a Sale History section in the catalog, horse comparisons, and bloodline/consignor profiles. It searches all loaded events independently of the current sale/filter selection. Registered names match exactly after case/whitespace normalization; conflicting known birth years or parents are listed for review rather than merged. Pending/unnamed lots and embryos are not linked by shared labels. Each appearance retains its own record ID, hip, calendar age, outcome, and price/bid, and can be opened directly. Gross price changes use actual sold outcomes only and require unambiguous first/latest sale years; RNA bids, costs, and commissions are excluded from that change. History is derived from the records rather than duplicated into every JSON row, so refreshes cannot leave stale copies of past results.

### Historical NRHA Markel sales

The official [NRHA archive](https://nrha.com/breeders/) provides 2024 results as a PDF and 2025 results as a public spreadsheet. Separate `nrha-2024` and `nrha-2025` events are registered, using `scripts/nrha_history.py` through the existing one-time external-sale import pipeline. Completed events stay excluded from routine refreshes.

- **2024:** 268 horse/embryo records, 195 sold, $5,323,900 in sold prices. The results PDF is horizontally split across two nine-page sets. Table counts, row counts, and every row's vertical boundaries must agree before horse details and outcomes are joined. Sold count and total agree with NRHA's annual statistics. OUT/No Show are withdrawn; Repurchase is RNA. Donated breedings are excluded.
- **2025:** 231 horse/embryo records, 136 sold, $4,400,700 in individually published sold prices. The linked results spreadsheet disagrees with the $4,385,700 sold total in [NRHA's 2025 Year In Review](https://nrha.com/wp-content/uploads/2026/02/2025_Year_In_Review-3.pdf) by $15,000. This is retained as a **source discrepancy**, with a visible coverage warning and structured reconciliation metadata. No lot is altered to make the totals agree. NRHA's annual table labels its sold-only total “Net”; that label does not mean seller proceeds after commission in our analysis.
- **2025 catalog joins:** Birth years come from the original PDF's horse headers, including date prefixes and a corrected-header banner on hip 318. Named horses require matching hip/name. A pending catalog name may be resolved in results only with matching hip and consignor. Hip 508 is absent from the online preview but is present on PDF page 299; its pedigree was visually reviewed and is an explicit, identity-checked supplement in the manifest. Embryo birth years are not inferred. Result names, prices, buyers, and consignors take precedence over presale fields.
- Both years retain source fields and capture hashes, and use globally unique event/hip IDs. Historical commission rates have not yet been verified, so the 2026 rate is not copied into these events.
- Official archive links also exist for 2023, 2022, 2021, 2020, and earlier years; these older files have not yet been imported.

### Vercel Web Analytics

The root layout renders the official `@vercel/analytics/next` component once, covering all application routes. In the Vercel project's **Analytics** tab, enable Web Analytics, then deploy the updated app. Visitor and page-view data appears in that dashboard after deployed traffic arrives. No analytics environment variables are required for the standard Vercel integration. See [Vercel's setup guide](https://vercel.com/docs/analytics/quickstart).

### Horse profit calculator

`/profit-calculator` is linked from the dashboard navigation and individual horse details. Build multiple named horse budgets and compare conservative, expected, and optimistic sale-price scenarios. Duplicate a plan to compare a different holding period, cost structure, or sale; alternates start excluded from portfolio totals to avoid counting one horse twice.

- Itemized costs support monthly, per-visit, or one-time quantities. Monthly rows can follow a shared holding period or use their own month counts. Boarding, feed, training, farrier, veterinary, and transport rows are provided; any row can be edited/removed and other expenses added. Blank cost rates count as zero, but positive rates require an explicit quantity. Avoid duplicating board/feed included in training.
- Selecting a registered sale loads its configured commission and consignment fee, with manual overrides and source links where available. Unknown fees remain blank and block projections until supplied, including an explicit zero when appropriate. No Western Bloodstock entry fee is inferred from another year/session.
- Optional advanced costs include insurance, a contingency allowance on the ordinary itemized costs, and simple interest on purchase financing (`principal × APR × months / 12`). Loan principal is already part of purchase price and is not charged twice. No amortization, compounding, cash-flow timing, or tax accounting is modeled. Contingency is treated as spent.
- Investment = purchase + operating/advanced costs + flat sale fee. Profit = sold price − seller commission − investment. ROI = profit / investment; it is not leveraged cash-on-cash return. Break-even price = investment / (1 − commission). Target-return price and maximum purchase-price tools use the same fixed cost assumptions. Prices shown as break-even/targets round upward to whole dollars.
- Conservative and optimistic prices default to 80%/120% of the manually entered expected price; each can be overridden. These are sensitivity assumptions, not forecasts. Sold comparable lots can be matched by calendar age, sex, sire, discipline, and sale year; historical years require explicitly broadening the criterion. The median or average can populate the expected price, which stays editable. The same named horse's sale history is excluded from comparables. Imported RNA bids never populate the purchase price.
- Drafts auto-save locally, and named workspaces save separate browser snapshots. Itemized CSV exports include each plan, portfolio inclusion, expense quantities, financing/contingency assumptions, fees, and scenario results. Saving the same workspace name updates it. Clearing browser storage removes local saves; no account or server-side budget storage is provided.
- Portfolio totals require all included plans to be complete. Successful sale only; no-sale/RNA costs and unlisted charges are outside the current model. All values are USD and estimates are before tax.

Horse, sire, dam, damsire, consignor, and buyer display names use consistent capitalization on every scraper export, preserving initials such as CD and MVP. Original source text remains unchanged for auditing. Bloodline and consignor grouping, profile lookup, and name filters ignore capitalization and repeated spacing; different spellings remain separate.
