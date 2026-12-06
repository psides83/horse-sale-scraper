# Western Performance Horse Sales

Exports every card from Western Bloodstock's NCHA and NRCHA catalogs.
Requires Python 3.8+; no packages to install.

```sh
python3 scrape.py
python3 scrape.py --url https://westernbloodstock.com/consignor-nrc/
```

The first command saves `data/ncha-2026-sale.json`; the second saves
`data/nrcha-2026-sale.json`.

The JSON is an object keyed by hip/lot number. Each record also has that number
as its string `id`. Fields include consignor, horse name, catalog link, description,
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
snapshot, not a live feed. No buyer fees or commissions are included.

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
The site loads every registered file automatically. IDs inside each JSON stay
as hip numbers; browser identity includes the event ID to avoid collisions.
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
