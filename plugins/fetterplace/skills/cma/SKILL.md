---
name: "cma"
description: "Run a full CMA on a property: pull comps from NWMLS Matrix in the user's Chrome, ask the requesting agent the intake questions, run the comparison models, and build the full Fetterplace & Co.-branded CMA report PDF."
---

# CMA (comparative market analysis)

The deliverable is the FULL CMA report (about 18 pages, every section of the Matrix CMA Wizard report: cover, value opinion, about this analysis, your home, comparable summary with minimums/maximums, comparable detail, adjustment grid, map, market charts, the comparable sales, pricing recommendations, pricing strategy, why pricing matters, back cover). We build it ourselves from Matrix data with `make_full_report.py`, so it carries ONLY Fetterplace & Co. branding (no NWMLS/Matrix logos or page furniture). Keep the text data-source line (NWMLS/Realist attribution) and listing photos as they come. Never drop pages: combine and reformat instead. The PDF must be UNDER 10 MB (the generator recompresses photos until it fits).

## Find the bundled files first
This skill is part of the Fetterplace plugin. Its `wizard/` folder holds the Wizard page and engine (index.html, engine.js, questions.js, tools/*.txt), and the plugin's fetterplace-brand skill holds the logos and fonts.
```
CK=$(dirname "$(find / -path '*skills/cma/wizard/engine.js' -not -path '/proc/*' 2>/dev/null | head -1)")
SK=$(dirname "$(dirname "$(find / -path '*fetterplace-brand/scripts/fetterplace_brand.py' -not -path '/proc/*' 2>/dev/null | head -1)")")
export CMA_FONTS="$SK/assets/fonts" CMA_BRAND="$SK/assets/logos"
```
If either find comes back empty, the plugin's files didn't load. Ask the agent to check that the Fetterplace plugin is turned on under Plugins and to start a new chat; if it still fails, they should contact the Fetterplace office. Never rebuild the engine or redraw a logo to work around it.

## The agent's Wizard (check before step 0)
The Wizard is the record: one doc per property in ArtifactData collection `cmas`. The page, the engine and the PDFs all read that doc, so write everything there. Each agent's CMAs are private to that agent.
- It is an artifact the agent owns, titled "My Fetterplace CMA Wizard". Find it with `list_artifacts` (query "My Fetterplace CMA Wizard", an entry marked mine).
  - None yet: `publish_files` a NEW artifact (no slug), title "My Fetterplace CMA Wizard", icon "Home", files = every file under $CK with `path` = its absolute path and `as` = its path relative to $CK (index.html, engine.js, questions.js, tools/run_engine.js.txt, tools/make_cma_report.py.txt, tools/make_full_report.py.txt), capabilities {"db": {}, "assets": {}, "user": {}}. It is private to the agent; never share it unless the agent asks. Pin it.
  - Exists: compare its `list_files` sha256 with `sha256sum` of the same files in $CK; republish only the ones that differ (publish_files, mode patch, base_version from get_artifact). That keeps it on the plugin's version. Never edit the engine, questions or tools in an agent's copy.
- Running the tools: copy engine.js, questions.js and tools/*.txt (dropping `.txt`) from $CK into /home/claude/run. Fonts and logos come from $CMA_FONTS and $CMA_BRAND set above; nothing is downloaded.

Matrix only works through the user's own signed-in Chrome (load the chrome-browser skill first; login page -> ask the user to log in and wait). Read-only: never change listing data, never enter passwords, never create Matrix contacts, never change Matrix default page sets or 'Manage Branding' without asking. A Matrix CMA Wizard CMA is OPTIONAL (only when the agent asks for one in Matrix); it can't remove NWMLS branding, so it is never the client deliverable.

When an agent corrects something (a rate, a comp rule, a question, a page, the look), apply it to this run only. If it should change for everyone, ask them to send it to the Fetterplace office, which updates the shared library.

## Branding (Fetterplace & Co. Branding Guidelines)
- Colors: #094856 deep teal (header bands, covers, headings), #3A4334 olive charcoal (body text), #9D9C80 sage (rules, accent band), #B29C89 taupe (active-listing pins), #D4CAC0 stone (text on teal, panels), #99ABAE slate, #FDFBF8 paper (page background).
- Type: headings Freight Big Light (licensed; we use Cormorant Garamond Light unless $CMA_HEAD_FONT points at a Freight Big .ttf), subheadings Belleza in uppercase with letterspacing, body Mont (we use Montserrat unless $CMA_BODY_DIR holds Mont-Regular/Medium/SemiBold/Bold.ttf).
- Logos ($CMA_BRAND = the fetterplace-brand skill's assets/logos): logo_primary (JF mark | FETTERPLACE & CO. / REAL ESTATE) white in every header band and on the covers; logo_cobrand (Fetterplace & Co. | Windermere) on the cover, back cover and team panel; logo_circle in page footers; logo_badge on the back cover. Each has a _white version. Never redraw the logos as text.

## Files (in $CK, and published in every Wizard)
- `engine.js`: comparison models (similarity score, rate derivation, regression, GLA sensitivity, adjustments, reconciliation, confidence, pricing). The page and node share it.
- `questions.js`: intake question bank (id, category, applies-to types, critical flag, subject field it maps to).
- `tools/run_engine.js.txt` -> run_engine.js next to engine.js and questions.js; `node run_engine.js cma.json analysis.json`.
- `tools/make_cma_report.py.txt` -> make_cma_report.py: shared brand styles and the value/evidence/strategy pages (`python3 make_cma_report.py cma.json analysis.json out.pdf` = 3-page summary).
- `tools/make_full_report.py.txt` -> make_full_report.py (imports make_cma_report): `python3 make_full_report.py cma.json analysis.json <photos_dir> out.pdf`. photos_dir holds subject.jpg, <mls>.jpg per comp, map.jpg; cma.json may carry `mapPins` {"subject": [x, y], "<mls>": [x, y]} in map.jpg pixels. Only `sellerNote` on a comp prints; internal `notes` never do.
- Fonts ($CMA_FONTS): Belleza, Montserrat Regular/Medium/SemiBold/Bold, Cormorant Garamond Light/Regular, already static and correctly named. Install reportlab if it's missing (`pip install --break-system-packages reportlab`).
`contacts` entries take {name, title, phone, email, web}; the cover, team panel and back cover print them.

## Matrix mechanics (learned on the first run, Nov 2026)
- Open https://www.matrix.nwmls.com/Matrix/Home in a NEW tab. If JS calls fail with 'Cannot access a chrome-extension:// URL of different extension', open another new tab and work there.
- Tool-output filter: values that look like key=value pairs, ;-joined key/values, query strings or long base64-ish strings get blocked. Return text joined with ' | ' or '~', strip odd characters, keep under ~1k chars per call.
- Subject lookup: Cross-Property General search `/Matrix/Search/CrossProperty/General`. Street # `Fm26_Ctrl186_0_792`, street name `Fm26_Ctrl186_0_791` (focus + value + input/change/blur). Live count `#m_ucSearchButtons_m_lbLiveCount`; search `#m_ucSearchButtons_m_lbSearch`.
- Radius search: type the address in Map Search's 'Enter an MLS# or address' box, click the 'Did you mean' suggestion, then set `Fm26_Ctrl132_Radius` (km values: 0.40233600 = 0.25 mi, 0.80467200 = 0.5, 1.60934400 = 1, 3.21868800 = 2, 4.82803200 = 3, 8.04672000 = 5). The form resets on browser Back; redo the address step.
- Status checkboxes `input[name=Fm26_Ctrl3436_LB]`: 7410 Active, 7411 Contingent, 7412-7415 pendings, 7421 Sold, 23365 First Look. Sold date range `FmFm26_Ctrl3436_7421_Ctrl3436_TB` = `MM/DD/YYYY-MM/DD/YYYY`.
- Property type select `Fm26_Ctrl147_LB` (7399 Single Family, 7401 Vacant Land, 7403 Multi-Family). Total sqft `Fm26_Ctrl222_TB` (e.g. 2400-5200), year built `Fm26_Ctrl224_TB`, price `Fm26_Ctrl134_TB`, beds `Fm26_Ctrl221_TB`, baths `Fm26_Ctrl220_TB`.
- Results: page size `#m_ucDisplayPicker_m_ddlPageSize`; Single Line rows show distance, MLS, status, address, price, CDOM, beds, baths, total sf. A real click on an MLS link (via find ref) opens the 360 Property View. Listing tab text has 'Label: value' pairs separated by tabs (regex `Label:[ \t]*([^\n\t]*)`); Tax tab has Realist data (Above Gnd Sq Ft, Basement Sq Feet, Finished Basement Area, Attached Garage SF, Condition, Quality, Stories). The tab choice persists while you loop the 'Next'/'Previous' links inside one JS call; store results on window and, if the call times out, wait and read them back.
- The speed bar ('Enter Shorthand or MLS#') accepts comma-separated MLS numbers.
- NWMLS SqFt is TOTAL finished (above grade + finished basement). Use Realist for the split: engine gla = above grade, bsmtFinSf = the rest.
- Exclude waterfront sales (Waterfront field filled) unless the subject is waterfront.
- My CMAs: My Matrix > CMAs (link text 'CMAs'); expand a row with its + to get Edit CMA / View CMA / Email CMA.

## 0. Start (always in this order)
1. FIRST question, before any research: ask exactly "What Fetterplace & Co. Agent is requesting this CMA?" (AskUserQuestion with the current agent names as options when the list is known, else plain text). Wait for the answer.
2. Look the agent up on the team page: open https://www.fetterplaceco.com/about/ in Chrome and read it with get_page_text (WebFetch fails on that site). The Agents section lists each agent's name, title and phone; open the agent's profile (https://www.fetterplaceco.com/agents/<first-last>/) for the cell number and profile URL. If the name isn't on the team page, say so and ask for the right spelling or the contact details.
3. Then ask the agent for their email address (the site hides emails; never guess one). Store `agent` and `contacts` = [{name, title, phone, email, web}] in the cmas doc. Ask whether a second team member should also be listed on the report, and add their entry if so.
4. `/cma <address>` creates or finds the `cmas` doc (id = slug of address + 4 chars); `/cma` alone takes the oldest doc with status `requested`, or ask which. Ask the property type if unclear (sfr, condo, mfg, land, multi) and who the CMA is prepared for (leave 'Prepared for' off if no answer).
5. Set status `intake`; add a `log` entry at each stage ({at, what}).

## 1. Research the subject first (before the intake questions)
1. Prior listings by address (any status, all dates): MLS #, last list/sale, remarks, rooms, sf, year, lot, style, view, waterfront, sewer/water, HOA, area #.
2. Realist tax record (Tax tab): parcel, above/below-grade split, lot, year, baths, garage sf, assessed value, owner-occupied flag, RealAVM (reference only).
3. Where it matters: Kitsap Public Health septic records, FEMA flood layer, county critical areas.
4. Write `subject` (gla, bsmtFinSf, bsmtUnfinSf, beds, bathsFull, baths34, bathsHalf, yearBuilt, lotSf, usablePct, garage, shopSf, condition 1-6, quality 1-6, viewGrade 0-4, waterfront, frontFt, bank, sewer, water, adu, road, hoaMonthly, style, mls, parcel, area) with `subject.sources`, and `conflicts` (every MLS vs county difference) for the agent.

## 2. Intake
- Load `questions.js`, filter to the property type, drop what research answered with confidence, ask the rest 3-5 at a time (critical first). Use AskUserQuestion for choices (condition C1-C6 with definitions, view grade, ADU status, occupancy). Always confirm: GLA split, condition, view, any second kitchen/ADU and its permit status, updates since the last sale, roof age, known defects.
- Store answers in `answers.<id>` and mapped `subject` fields (numbers as numbers). Seller motivation/timeline go in answers only.
- Unanswered questions: state the assumption, store it in `assumptions`, carry on (open critical questions lower confidence).
- Condition items with a clear cost (flooring, roof, paint): add a cost-to-cure line to every comp's `otherAdj` ({label: 'Subject needs <item> (cost to cure)', amt: -X, why}) rather than lowering the C-rating further.
- Set status `comps`.

## 3. Comps and market set
1. Search sold (12 months) + actives + pendings within 0.5-1 mi in town / 3-5 mi rural, same type, total sf about +/-35%. If fewer than 5 non-waterfront closed sales, widen to 2 mi and drop the year filter; note why in `compNotes`.
2. Read the Listing and Tax tabs for every result: price, pending (= contract) and sold dates, CDOM, list/original list, concessions, sf split, beds, baths by type, lot, year, garage sf (/250 = spaces), sewer, view, waterfront, remarks.
3. Pick 5-7 closed sales, up to 3 pendings, and the actives a buyer would compare. Estimate each comp's C/Q from remarks and county condition and say it's estimated; ask the agent about the top comps if they know them. Store `comps` (distanceMi, status, include) and `compNotes`.
4. `marketSet` = all non-waterfront sales from the search (status sold, price, closeDate, gla = total sf, lotSf, yearBuilt).
5. Market stats: median sale/list and median CDOM from the set; county months of inventory from the NWMLS monthly snapshot; `areaLabel`; store in `market` with `source`.

## 4. Run the models
`node run_engine.js cma.json analysis.json`, then review:
- Comps with net >15% or gross >25%: replace if a better one exists, else keep with low weight and say why.
- GLA sensitivity far from the model rate: look for a mis-rated comp first.
- Fewer than 48 market sales -> no regression: set `rateOverrides` from evidence and record reasoning in `rateNotes`. Example for an older in-town home with a basement: gla $100/sf above grade, bsmtFin $45/sf, age 0.05%/yr, lotLand 0.20 (assessor land share).
- Paired sales -> `rateOverrides` with a `log` note. Location adjustments (`locationAdjPct`, `locationNote`) only with evidence.
- Write `result` {value, low, high, confidence, recommendedList, updated}, status `review`. Tell the agent the value, range, grade, the 2-3 biggest uncertainties and open questions.

## 5. Photos and map (Chrome)
- Cover photo: ask the agent whether they have their own photo of the house for the cover. If they attach one, convert HEIC, PNG or WebP to JPG, apply the phone's rotation, check that it shows the right house and isn't cut off badly by the wide crop (about 3:2), and save it as <photos_dir>/subject.jpg.
- Photos: if the agent supplied a cover photo, skip the subject's listing photo. Otherwise, for the subject (most recent listing), and always for each comp, open the listing's photo lightbox, find the Size=6 image whose URL Key matches that listing (the lightbox can show a stale photo otherwise), show it alone in a full-window overlay, and capture it with the computer tool's zoom + save_to_disk; the file lands in /tmp/claude-chrome-screenshots-*/. Copy to <photos_dir>/subject.jpg and <mls>.jpg.
- Map: Matrix CMA/Map Search map with the comps, captured the same way as map.jpg (Matrix markers can't be hidden). Click each marker to identify it and record its pixel position in `mapPins`; the generator draws numbered brand pins over them and prints "Map data © Google".

## 6. Finalize (when the agent says finalize)
1. Write `sellerSummary` (3-4 plain sentences; no rates or jargon), `subjectDescription`, `nextSteps` (up to 4), `preparedFor`, and any comp `sellerNote`s. Rerun the engine.
2. `python3 make_full_report.py cma.json analysis.json <photos_dir> CMA_<address>_Full.pdf` in /home/claude/run. Render a contact sheet (pdftoppm -r 50) and look at every page: nothing overlapping or cut off, logos present, correct contacts, under 10 MB.
3. In the agent's Wizard: upload the PDF as an asset, set `report` {blob, generated, history (keep earlier blobs)}, status `final`. Send the PDF with SendUserFile.
4. Matrix CMA Wizard only if asked (mechanics: speed bar -> comp MLS numbers -> Check All -> CMA; nav `#m_btn_1`..`#m_btn_8` via setTimeout clicks; Detail Mode adjustment inputs `AdjVal_i<id>_F<field>`; size from `window.m_strAsyncResponce` 'File size N kb'; never add 'Photos Report'; keep it under 10 MB).

## Rules
- Seller-facing pages never show seller motivation, net needs, adjustment rates or the numeric confidence score.
- A CMA is a broker price opinion, not an appraisal; keep that line.
- The report PDF is always under 10 MB, never drops pages, and carries only Fetterplace & Co. branding per the guidelines.
- Close the Matrix tabs you opened.

## Summary (4-6 lines)
Value and range, grade and main penalties, recommended list price, comps used (sold/pending/active), open questions, requesting agent, and the report (pages, size).