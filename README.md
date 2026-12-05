# Grand Line Vault v1.5.6.2 — Missing cards JPG

- Dedicated Missing cards JPG button in Deck Builder toolbar and Collection & completion report opens the existing JPG preview directly in missing-only mode.
- Shopping image includes only physically missing copies and missing Leader, with artwork, ID, names and quantities. Already owned copies (including reserved copies and alternate printings) are excluded. Unfilled draft slots are shown separately; no card IDs are invented. Full deck export remains available.
- No inventory, saved deck, pricing or database changes.

# Grand Line Vault v1.5.6.1 — Card previews

- Missing Leaders, missing cards, alternatives, upgrade suggestions, completion reports and the draft list show clickable card artwork. Deck requirements are base card numbers, not specific collectible arts.
- Cardmarket price rows and history details show the exact printing image, ID, and rarity/set when available. Owned unpriced cards also have previews if the catalog knows the printing. Images are lazy-loaded, and missing art does not substitute a different printing. Existing pricing eligibility, values, recommendation rules and saved records remain unchanged.
- No database migrations or automatic writes to collection or decks.

# Grand Line Vault v1.5.6 — Advanced Deck Intelligence

- Select every base Leader in the loaded English catalog, search by name, ID or color, and generate a local heuristic draft even without tournament references. Missing-copy filter defaults to Any; ownership and reservations stay distinct.
- Collection, budget, recency and playstyle ranking. Budget uses existing opt-in EUR median estimates with complete prices ranked before partial/unpriced ones. Balanced, aggressive and control are heuristic role/trait profiles, not empirical win-rate predictors.
- Historical source-format filters (Standard, Extra, casual, unknown) and restriction screening from the official 2026-11-27 English ban snapshot. Includes a separate 2026–27 Standard block screen (blocks 2–5, X and official exceptions updated 2026-11-20); generation can use that screened pool. Not a complete release/event eligibility checker; source format unknown remains unknown. Review snapshots before each event and after rule changes.
- Daily bounded Limitless sync: four pages of 50 events and up to 40 standings requests/run, all submitted valid lists, persistent backlog and historical archive, identical lists deduplicated with source appearances retained. Live growth depends on API availability and rate limits. No guaranteed 1,000–5,000 lists.
- Saved complete decks and session imports are separate personal sources. Curated third-party sources can be added to data/approved-deck-references.json with reuse permission, URL and 50-card list; no automated scraping or unauthorized redistribution. No additional external provider has been verified for automated ingestion yet.
- Experimental drafts use only known compatible card IDs, enforce four-copy limit and current known bans/pairs, may remain incomplete when using only owned copies. No automatic inventory or deck changes; only explicit Save creates a new unreserved virtual deck. No migration or scanner change.

# Grand Line Vault v1.5.5 — Deck Builder & Intelligence

- Collection completion report distinguishes physically owned, available after other virtual deck reservations, physically missing, and reservation conflicts, including the Leader. Unfilled draft slots are separate from missing known cards.
- Recommendation ranking and substitutions use available copies, including alternate-art/reprint families. Missing thresholds count the Leader. Save incomplete adaptations as new unreserved drafts; only full structurally valid recommendations export to OPTCGSim. Historical tournament sources are unchanged; official legality still needs verification.
- Missing-copy wanted list and indicative 14-day median EUR completion cost for standard printings. First explicitly load prices in Cardmarket prices; incomplete price coverage, snapshot date and unfilled slots are labeled. No shipping, condition or direct live listing quote.
- Prepare deck deducts other virtual reservations and lists the actual physical printing, box and slot; allocation is a suggestion, not a physical reservation. JPG maintains full/missing modes, clean unbranded design, card codes and deck-builder order.
- No database migrations, no automatic changes to existing deck plans or physical records, no scanner/OCR changes. No 1.5.2–1.5.4 work. The proposed 1.5.0.3 scanner timeout is deferred.

# Grand Line Vault v1.5.0.2 — Exact printing previews

- Inventory and dashboard thumbnails, detail and hover previews retain the exact stored printing ID. No substitution of base artwork when a variant is selected.
- Card detail offers illustrated printing choices with exact per-printing owned counts. Family totals and virtual deck reservations remain family-based. Physical locations show each saved printing ID. Add copies targets the explicitly selected printing; deck actions retain base IDs.
- Correct diagnostic version (previous exporter had a stale hardcoded 1.4.6). Improve metadata contrast on the light modal.
- Read-only display change; existing stored names, IDs, quantities and positions are not automatically corrected or rewritten. If an alternate was originally saved as standard, verify the record and correct it deliberately. No Supabase migration, scanner or OCR changes.

# Grand Line Vault v1.5.0.1 — Scanner feedback & artwork picker

- Capture button displays Scanning… hold steady while OCR is running and Confirm card in popup when confirmation is needed. A separate green last-saved message appears only after successful cloud acknowledgement; a failed cloud save explicitly reports failure.
- Artwork selection no longer rebuilds its options on the initial selection. Choose the exact alternate artwork or reprint (set, ID and rarity); the image follows the chosen printing, never silently falls back to the base picture. Reprints may share art, so verify their set/printing. Includes `_r` and chained suffixes as well as `_p` variants, while preserving existing ID storage conventions.
- No database migrations or changes to existing card records, names, quantities, boxes, decks or camera/OCR recognition algorithm. Real iPhone testing remains necessary.

# Grand Line Vault v1.5.0 — Cardmarket & Price Analytics (beta)

- Read-only Price Analytics view: physical inventory and box estimates, standard-print deck estimates, exact-printing search, individual prices, 14-calendar-day median and change, historical charts, EUR/CZK with dated FX when available.
- Uses the existing public catalog provider optcg-data-limitless, whose daily EUR data links to Cardmarket product pages. Not a direct Cardmarket API integration; source mapping, terms and browser availability must be confirmed before production deployment. Missing, ambiguous, conflicting, or mismatched printing/name prices are excluded, not replaced with base-card prices. Historical gaps remain gaps; median shows observation count. Estimates are partial and not guaranteed sale proceeds.
- Opt in with Load prices on the pricing page; subsequent refreshes while the page is open (at most hourly) and on demand. Prices are provisional third-party estimates, not official direct-export prices. Data stays in memory; no private card data is sent to price or FX providers. No Supabase migration, schema change, collection write, scanner change, or change to card IDs/names. The pricing feature may be disabled or ignored without affecting the collection. Cardmarket expressly permits incorporating its official public daily exports (https://insight.cardmarket.com/en/Articles/whats-new-on-cardmarket-7-2025); the existing third-party feed does not carry an explicit license. Direct export mapping and independent art verification remain future work.
- Run `node tests/vault-pricing-v150.cjs` for pricing regression tests. No 1.5.2/1.5.3/1.5.4 work is included.

# Grand Line Vault v1.4.9.1 — Physical box dividers by exact category

- **Fix the observed DON!! Cost 0–1 mixing:** with Sort by DON!! cost (ascending or descending) and automatic grouping, each distinct cost gets its own section: DON!! COST 0, DON!! COST 1, DON!! COST 2, etc. Unknown cost has its own section at the end.
- **Never split by a count of physical copies.** A category containing 200+ physical copies remains one section. The old 25/50/100/200 copies-per-divider control has been removed. Copy counts are informative only.
- **Automatic grouping follows the sort method:** DON!! by exact numeric cost, Code/Printing/Set by expansion, Name by initial letter, Color by exact color label, rarity/type/trait by exact category, copies by quantity. Explicit group selection remains available.
- Preview, checklist positions, CSV and **text-only** PDF dividers/labels use the same section boundaries and names. Changing sorting clears only temporary local checkmarks so old physical placement progress is not applied to a newly suggested order.
- This is an entirely **read-only frontend fix**: no Supabase schema or data changes, no collection/box/card name/quantity updates, no scanner/camera/OCR edits. Existing physical card positions remain untouched until explicitly edited by the user.
- New tests cover several hundred copies at each cost (including 200+ copies in one cost section), ascending/descending order, mixed color grouping, unknown costs, and no card records being modified.

# Grand Line Vault v1.4.9 — Card Identity & Collection Name Protection

- **Saved names are authoritative:** catalog downloads never rewrite physical inventory `name`, `rarity` or `colors` metadata. Even records whose name equals their code stay exactly unchanged. Scanning/importing additional copies into an existing inventory record preserves its saved name.
- **Verified name lock:** the `card-identity.js` module carries the 2,980 unique English base-card ID/name pairs confirmed from 5,359 public card printings on 2026-12-02. If an updated external feed unexpectedly associates an already-reviewed Zoro ID with Robin's name, the public catalog retains Zoro, reports the discrepancy and NEVER changes saved physical names. Newly published IDs can still appear but are not yet name-locked.
- **Canonical family IDs:** read-only lookups remove chained `_p#` and `_r#` suffixes from printing IDs (e.g. `EB01-006_p2_r1` belongs to `EB01-006`). All 9 previously split nested printing IDs now group correctly in the catalog. Original physical `cardId` strings, quantities, box assignments and alternate-art selections are never rewritten.
- **Legacy deck-load protection:** existing saved deck IDs are decoded with the previous legacy normalizer to avoid automatically transforming historical deck records. Card lookup and counting use the improved canonical family view without making persisted deck edits.
- **Shared read-only identity:** Catalog, Vault sorting, and JPG deck export use one canonical-ID helper. No OCR algorithm, camera, focus, scanner popup or confirmation changes.
- **Safety validation:** new tests simulate an external catalog that falsely names an existing Zoro card as Robin, verify every saved name and physical metadata field stays byte-for-byte identical, and confirm loading the catalog triggers no cloud writes. Duplicate-copy merges also retain the existing name.
- **Absolutely no Supabase schema or migration changes, no database-wide repair, no automatic record rewrite, and no rescan required.** No update will be merged if these automated protections fail. Reverting the frontend code does not require restoring or migrating the database.

# Grand Line Vault v1.4.8.1 — minimal text-only physical box dividers

- Cut-out physical divider cards and small insert labels now show **only the divider ID (S01, S02...) and the sorting category**, never card pictures, quantities, ownership, or printed-image warnings.
- Meaningful labels adapt to the selected sort/group: **DON!! COST 1**, **RED**, **SET OP01**, **CODE EB01-024 - EB05-028**, and similarly name, rarity, type, trait or current position. If grouping is disabled, a section identifies the sort range it actually holds.
- The on-screen Vault Organizer and CSV now use the same meaningful section labels instead of generic Section 1/2 names.
- **Card artwork remains visible inside the Vault app and optionally on detailed sorting sheets**, not on the physical dividers or labels. A dividers-only export does not download any card images.
- A4 cut-out sizes, PDF printing at 100%, sorting formats, exported PDF/CSV, inventory, database, OCR and iPhone camera behavior remain unchanged.
- No Supabase migration, schema change, cloud mutation or scanner modification.

# Grand Line Vault v1.4.8 — Card artwork and box PDF print pack

- **Vault Box Organizer** sorting rows show small public card-art thumbnails (lazy-loaded). Alternate printing art is used when the exact variant is available in the catalog; otherwise the row clearly flags representative base art. Missing images display a placeholder without dropping card IDs.
- **PDF dividers & labels** creates a real downloadable A4 PDF in the browser. Formats: complete pack (dividers + insert labels + illustrated sorting checklists), dividers only, labels only, or detailed sorting sheets.
- Print options: all sections or one selected section; standard 78 × 98 mm or large 88 × 112 mm dividers; portrait/landscape A4; show/hide card artwork, quantity, code ranges and cutting outlines.
- PDF includes dashed cut lines, section IDs (S01, S02...), first/last card codes and section copy counts, plus the suggested physical positions and existing card codes on checklist pages. Print on A4 at **100% / Actual Size**, not Fit to Page; check box dimensions before cutting.
- PDF files are built client-side with pinned jsPDF 3.0.3 loaded only on demand. Public card art can be requested directly or through an image-only proxy if needed; private inventory names, box contents and account details are **not uploaded to any PDF service**. If an image cannot load, card numbers and labels remain available.
- On iPhone, after PDF generation use **Open PDF on iPhone** to view and share it; desktop provides **Download PDF**. The pre-existing browser Print Sorting Guide and CSV remain available.
- 1.4.9 is planned for non-destructive card-family and printing identity improvements. Cardmarket valuations remain deferred to a separate permissions-and-data-source phase.
- This update has **no Supabase migrations, cloud data writes, scanner/OCR code or camera changes**. Sorting and checkmarks are still a read-only proposal until the user explicitly updates Inventory.

# Grand Line Vault v1.4.7 — Vault Box Organizer

- Added a new **Vault · Box Organizer** view and **Organize** action on each storage location. No migration or cloud write is required.
- Read-only physical sorting proposals for each box by: printed card code, exact printing ID, card name, DON!! cost ascending/descending, expansion, card color, rarity, type, first trait, owned number of copies, and existing slot.
- Optional grouping by set/color/cost/rarity/type/trait, with suggested divider capacity (25/50/100/200 physical copies). Groups stay contiguous; an existing stack/record is not split across dividers. Every record gets a suggested position S01-001, etc.
- On-device temporary checkmarks to track which piles have been physically sorted. Preview shows 60 records at a time; export CSV, copy codes/positions, and A4 printing cover the complete selected box. Print and CSV do NOT overwrite current stored slot labels.
- Fixed duplicate Name/ID, Set and Color filters in Deck Builder's card pool by reusing the existing single organized filter panel.
- Protected scanner/OCR: no changes to camera, scanning, focus, image processing or confirmation. No changes to authentication, Supabase database schema, existing collection data or cloud-writing routines.
- Cardmarket pricing and verified alternate-art price mapping are **not implemented**. Public display requires separate rights review, source mapping and daily price history; no fabricated valuations are shown.
- New pure helper `vault-box-organizer.js` and tests exercise all sorting modes, grouping, CSV spreadsheet safety and read-only inventory behavior.

# Grand Line Vault v1.4.6 — cleaner card catalog search

- Keep **three independent Catalog searches**: card name / ID, Traits / Crews (complete printed tags), and printed Effect / Trigger text. All active fields combine (AND). The previous confusion between Alabasta as a trait vs Alabasta appearing in an ability is now explained beside the fields.
- The search panel has visually distinct regions: primary search fields, trait/effect matching settings, quick effect buttons, Colors, Exact DON!! cost, and collapsible More filters (set, type, rarity, attribute, counter, power, owned-only, sorting). Existing filter presets and saved conditions are preserved. More filters expands automatically when a saved/active filter uses it.
- An always-visible **Active filters** strip shows each applied value as a removable chip, plus Clear all. Result headers explicitly say Showing N of M matching unique card IDs; Show next displays remaining quantity.
- Fix Catalog owned-copy display to count all printings of a base card ID, including alternate art, consistent with the owned-only filter.
- UI diagnostics now include the active filtered public card result sample/count even when exported from Cloud Sync, without exporting any private collection rows or account details.
- Allow desktop sidebar scrolling on short Windows laptop screens.
- All changes are read-only UI/filter changes. Existing Supabase collections, boxes, reservations, accounts, decks, scanner workflow, and imports/exports stay unchanged. No database migration.

# Grand Line Vault v1.4.5 — search and UI usability

- Traits/Crews filters now match complete printed tags, not substrings: searching **Animal** (or **Animals**) no longer includes **Animal Kingdom Pirates** unless the card is independently tagged Animal. Multiple exact tags separated by commas still support ANY or ALL.
- Searching inventory updates only the result list, without re-rendering the search field or scrolling the page on every keystroke. Catalog/Deck Pool results are coalesced to animation frames while typing.
- Deck Studio and Deck Intelligence use normal document scrolling rather than nested scroll traps; a convenient Back to Top button appears after scrolling (hidden in scanner).
- iOS inputs use at least 16px font size to avoid Safari form zoom. Ordinary modal dialogs avoid forcing the keyboard open when opened on a touch device. Mobile deck tabs no longer re-render the whole deck view.
- **Download UI diagnostics** is available at the bottom of the menu and in Cloud sync. This JSON captures the active search/filter settings, public card references (up to 60), device viewport, scroll-container sizes, app version and connectivity booleans. It does NOT include credentials, user emails, collection card details, private notes, physical card quantities or deck names. Upload the JSON file to the conversation when reproducing an issue.
- No Supabase migration, schema change, collection reset or scanner recognition change. Please verify real iPhone Safari / PWA scrolling and search behavior.

# Grand Line Vault v1.4.4 — JPG visual polish

- Removes Grand Line Vault branding from the JPG pixels (both former header and footer); the on-screen app branding is unchanged.
- Groups the Leader artwork, card code, name and physical ownership note in one compact white panel.
- Moves the MAIN DECK / MISSING CARDS section heading and divider farther down. It cannot overlap the Leader code.
- Retains existing partial-deck and missing-card JPG export features and all inventory, Supabase and OCR behavior.
- Adds a JPG rendering regression checking branded text is not painted and Leader code/section spacing stays separate.

# Grand Line Vault v1.4.3 — Deck JPG Export

Deck Builder now has **↓ Deck JPG**. The modal previews and downloads a clean, high-resolution JPG with the Leader, card images, quantity badges (x4 etc.) and **card IDs below each card**. The order matches the visible Deck Builder list (DON!! cost, then card ID). The image includes the deck name and discreet Grand Line Vault branding.

Two read-only share formats are available:
- **Entire deck**: exports any draft, including fewer than 50 main-deck cards or a Leader that has not been selected. Shows N/50 main-deck cards and the number of unfilled slots. It never pads a 30-card draft with invented cards.
- **Missing physical copies**: exports only card IDs/quantities short of the desired *virtual* list, plus the Leader (marked as owned or missing). The shortage is calculated from physical inventory in every box, treating alternate printings of the same card number as equivalent. An unfilled slot in a 30-card draft is **not** counted as a known missing ID; it is displayed separately.

Both modes can preview, download or open the JPG (use **Open JPG** on iOS if the browser does not download the file directly). Missing-mode counts consider all owned copies regardless of reservations; they are not a physical availability/picking promise. Artwork is loaded in the browser from the English catalog and, if its host doesn't allow Canvas CORS, through a public **art-only image proxy**. The deck or collection list is not uploaded; if images cannot load, card ID placeholders are still exported with a visible warning.

Safety: no changes to Supabase, SQL, authentication, inventory, decks, reservations, scanner logic or existing stored data. Read-only browser Canvas export; no cloud writes. New regression tests: tests/deck-image-v143.cjs. Verify the JPG preview and iPhone Safari / Home Screen download behaviors on real devices.

## v1.4.2 — iOS scanning, rare artwork and navigation

- Rear-camera scanner only; the obsolete front Flip button and handler have been removed.
- On the scan confirmation popup, tapping the Copies field clears the default 1 for typing; leaving it untouched keeps 1, and leaving it blank restores 1. The input is 16px with a numeric keyboard to avoid Safari autofocus zoom.
- Rare / alternate artwork is an explicit checkbox; where the source English catalog provides known alternate-print IDs (suffix `_p1`, `_p2`, etc.), users choose and visually confirm the exact printing. These printings are stored separately under the existing inventory card ID field; deck logic continues grouping by the base ID. If the catalog has no verified variants, the option is disabled instead of inventing a version.
- Camera stream is released when iOS backgrounds the page, then restarted after the viewport settles on return; session guards prevent duplicate streams. If Safari denies automatic camera reopening, users can press Start camera again. Existing scan confirmation remains open and paused.
- Mobile preview uses stable responsive viewport dimensions and follows real aspect ratio; NAME/ID OCR rectangles continue to derive from the displayed live camera preview. No fixed phone model dimensions are assumed.
- Mobile navigation has an accessible X close button and tappable outside backdrop; Escape, repeated menu toggle, changing view and desktop resize also dismiss it.
- Deck Intelligence defaults to All Leaders and explicitly explains when only the physical Leader, or the Leader plus a few main-deck copies, are missing. Users can still save the matching virtual deck without claiming to own its Leader.
- No changes to Supabase schema, authentication, physical collection migration or deck storage format. No SQL needed.
- Automated tests cover scanner/camera lifecycle, rare variants, navigation and Leader shortages. Actual iPhone 12 / 15 Safari and Home Screen PWA tests are still required.

## v1.4.1 — iPhone 15 camera focus compatibility

- Camera lens selector becomes available **after camera permission** when iOS Safari exposes distinct labeled rear camera devices. Use "Back Camera · physical main camera" instead of virtual Dual/Triple lenses when printed text goes blurry.
- Optional zoom selector appears ONLY when the active video track reports a real zoom range via getCapabilities; no fake software crop is offered. Move the phone 20–30 cm away before zooming.
- "Refocus / restart": requests a single autofocus pass if supported; otherwise restarts the selected camera stream to try to recover focus. Safari does **not** guarantee manual or tap-to-focus control.
- Shows selected camera label, actual video stream resolution and whether focus is controlled by the browser/iOS.
- Defaults unchanged: iPhone 12 and other devices still open the normal rear camera when no lens is selected. The existing Auto ON/OFF setting, Manual Capture, OCR windows, Supabase and cloud data are unchanged.
- Device IDs are transient, not stored or sent to the server; no new SQL, API keys or cloud migrations.
- Recommended test: iPhone 12 vs iPhone 15 (regular/Pro separately), physical Back Camera vs multi-lens/Ultra Wide, 20–30 cm distance, bright diffused light. Test Safari and Home Screen PWA.

# Grand Line Vault v1.4.0 — Deck Intelligence (proposed)

A new Deck Intelligence page matches 50-card tournament/source references against the shared Supabase inventory. No physical cards or reservations are modified.

## Provenance and automatic source refresh
- The GitHub Actions workflow .github/workflows/sync-decks.yml can be launched manually after merge and is scheduled Monday and Thursday. It reads the documented Limitless One Piece tournament API (game OP) and recent standings.
- Only valid 50-card main decks with a Leader and at most four copies per card are retained, along with tournament name, date, player, placing, and source URL.
- No data is fabricated. The initial feed is empty until a successful API refresh; empty or failed refreshes do not overwrite it.
- Reddit/community decks can be pasted into the manual import form with an optional URL; manually imported lists are never labeled tournament-verified. No automatic Reddit scraping.

## Collection-aware recommendations
- Count exact owned quantities across all boxes and filter lists by owned Leaders and missing main-deck copies.
- Infer card roles from printed effects and suggest physically owned replacements with matching Leader colors, category, traits, DON cost, counters, and roles.
- Every suggestion includes concrete reasons and a heuristic fit score, never a fabricated win rate.
- Create owned or experimental variants; if enough suitable cards are unavailable, show missing slots instead of inventing a 50-card deck.
- Try individual one-for-one swaps with guardrails and export a valid 50-card list to OPTCGSim or save as a new virtual deck.

## Legality / limitations
- Preliminary checks include 50 main cards, four copies per ID, Leader color compatibility, and a known November 27, 2026 restricted pair. This is NOT a complete current legality service. Confirm official bans, pairs, released card sets and event formats before tournament use.
- Tournament evidence is historical. Reddit/other sites provide ideas but cannot prove a card upgrade increases win rate.
- The recommender does not require a Supabase migration or change collection/deck storage.

## Rollout
- Review and merge PR into main. Run the GitHub Actions Refresh One Piece tournament decklists workflow once; it then refreshes on schedule. If no public decks are returned, inspect workflow logs.
- Test with node tests/intelligence-v140.cjs; the existing CI workflow tests scanner, cloud, password and other deck workflows.

## Grand Line Vault v1.3.0 — Card Explorer + Deck Studio (proposed)

- Card art in the English catalog, inventory and deck builder supports desktop hover zoom, keyboard Enter/Space and tap/click for a full card-detail window.
- The common detail shows card text, stats, traits, physical box/slot locations, owned/reserved/free counts, and shortcuts to add copies, open inventory or add to a deck.
- Catalog and deck builder filters support **multiple color chips simultaneously** (matches any selected color). Saved filter presets retain this selection; older one-color presets still load.
- Two-pane deck studio on wide screens, browse/deck tabs on narrow screens, a DON!! cost curve, and **All / Only owned / Only free** deck-pool filters with an optional Leader-color compatibility filter.
- **Prepare deck** creates a read-only picking checklist grouped by box and slot, including the Leader and missing card copies. Ticking a card changes only temporary UI state; it does not subtract, reserve or move collection cards.
- The optional storage-management ideas (QR box labels, box gallery, global command search) are deliberately **not** included.
- Frontend only. No new Supabase SQL, migrations, table changes or account changes. Existing cards, decks, reservations and number boxes are preserved.
- Before trying any future batch modifications, back up the shared inventory. Test the new UI on both desktop and iPhone before merging into main.


## v1.2.6 — scanner and bulk inventory (review release)

- Wider NAME target: 88% of preview, unchanged fixed ID target.
- Automatic scan is a real on/off button, remembered locally; manual Capture works when off.
- One-frame corroboration uses a second ID OCR crop when a candidate appears, aiming to reduce repeated attempts. It may take longer per attempt on older iPhones; timing must be measured on the actual device.
- Catalog: select multiple card IDs, add them to a chosen box, or move/delete ALL owned copies of those IDs after a clear warning.
- Inventory: select specific records, select up to 100 filtered records, move to another numbered box or delete with explicit DELETE confirmation.
- Every bulk write goes through existing cloud-first Supabase RPC batches. Limit is 100 affected inventory records (maximum 200 delta operations) per bulk action.
- Deletion has no undo: export a JSON backup before testing.
- No Supabase schema or SQL changes, no changes to decks, reservations, authentication or existing stored cards.

## v1.2.5 automatic scanner improvement (proposed)

- Fixed NAME and ID target positions are unchanged.
- Auto OCR first reads the focused ID area; if necessary, it tries the wider high-contrast ID crop, then two name crops.
- Two matching **successful** readings within 8 seconds now confirm a candidate even if an intervening frame was unreadable. A different detected ID resets the candidate immediately.
- No card is saved automatically: the same confirmation popup with box and quantity is required.
- Manual Capture and the existing Supabase inventory/decks/login remain unchanged. No database migration.
- On real devices, recognition time depends on OCR processing and camera focus. Please test against cards that previously needed multiple Capture taps.

# Grand Line Vault v1.2.4 — Fixed Scanner + Automatic Recognition

This is an **incremental website update** for an existing v1.2.x installation of Grand Line Vault. It preserves password sign-in, Supabase shared inventory, numbered boxes, deck plans and the cloud database format.

## Changes

- **Fixed target windows, calibrated to the supplied iPhone recording**: NAME at 22% left / 75% top / 57% width / 8% height; ID at 71% left / 83% top / 25% width / 6.5% height. Measurements are relative to the visible preview, not the full camera sensor.
- **One automatic mode**: always enabled while the camera runs, without a fast/reliable switch. **Capture card** stays as a manual fallback.
- Automatic OCR reads the ID crop, then a slightly wider crop if necessary; if ID is unclear, it tries one focused name crop. Two consistent readings are required before the confirmation popup.
- The existing popup still lets you verify the card, quantity and remembered box. **Nothing saves until you press Add & next card and Supabase confirms.**
- Keeps anti-duplicate behavior after saving the same card.

**Expected latency:** targeting approximately 1–2 seconds for a clear card after the OCR engine has loaded. This is a target, **not a measured guarantee**; slower iPhones and difficult text can take longer.

## Updating GitHub Pages

1. **Back up** your shared collection in Grand Line Vault. Check cloud sync is ready.
2. Extract `GrandLineVault-v1.2.4-GitHub.zip` and upload its contents to the root of `TheDubous/grand-line-vault`, replacing existing website files. Commit to branch `main`.
3. Wait for GitHub Pages deployment, then open `https://thedubous.github.io/grand-line-vault/?v=1.2.4` in Safari and check the sidebar version.
4. If the iPhone Home Screen app remains on an old version, reopen it and check again. **Do not clear website data** without verifying cloud sync and backups. If needed, add a fresh Home Screen shortcut from the updated Safari page.

**Do not rerun SQL migrations or change Supabase settings.** No schema migration is required from v1.2.3.

## Tests

The included Node tests cover crop coordinates, two-read confirmation, OCR parsing, ambiguous names, password sessions, and database contract simulations. The crop positions were overlaid on a frame from the supplied iPhone recording. Full live iPhone OCR speed/accuracy and production Supabase behavior have not been verified in this build.
