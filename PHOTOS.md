# Photos: design document

**Status: design draft v1. Nothing is built yet.** This file is the single place for everything about the photos feature: why, how, what can go wrong, and in what order to build it. Update it as decisions are made. When a phase ships, tick it in [Delivery plan](#12-delivery-plan).

Related: problem **#1** in [PROBLEMS.md](PROBLEMS.md) (can't tell which black shirt is which), and the USP rule: *the app must be intelligently easy; onboarding with too many taps or fields is a big no.*

---

## 1. Why photos, and what "done" means

**Problems photos solve**
1. **#1, recognising items.** Three black shirts are indistinguishable by a name or a swatch. A picture of the real garment ends the guessing on the outfit card, in the closet and in history.
2. **Onboarding friction.** Today adding an item means typing a name, choosing a type, choosing a wash limit and choosing a colour. The name is only a label: the engine never reads it. Photos let the app fill in the name and the colour itself.
3. **Colour accuracy.** The engine already scores any hex colour. A colour read from the real garment is closer than a swatch picked by eye.

**What "done" looks like (acceptance criteria for the whole feature)**
- Adding an item takes **at most 3 taps and no typing**: photo, type, Add.
- Photographing a closet in a row is quick: the form stays ready for the next item.
- Every place that shows an item can show its photo, with a clean fallback to today's colour swatch.
- Photos never leave the phone and never break existing data, backups or the feedback dataset.
- An item with no photo behaves exactly as today. Photos are always optional.

**Explicitly not goals (v1)**
- Detecting the clothing **type**, **fit** or **vibe** from the picture. That needs image recognition (a heavy on-device model, or sending photos to a service, which we won't do). Type stays a one-tap choice; fit and vibe are parked (see #9).
- Background removal or "cut-out" images.
- More than one photo per item.
- Any cloud storage, sync or sharing of photos.
- Reading patterns or prints. v1 picks one main colour and asks the user to confirm it.

---

## 2. Principles that decide every trade-off

1. **Fewest taps wins.** Every extra field or confirmation must justify itself against the USP.
2. **Optional and reversible.** No photo required, any photo replaceable or removable in one tap.
3. **Local only.** Photos live on the device. Nothing is uploaded, ever.
4. **Never lose data.** Photos follow the same safety rules as the rest: safe import, safety copy, no silent drops.
5. **The engine stays deterministic.** A photo only suggests a colour; the user's confirmed colour is what the engine scores. No AI model is involved.
6. **Graceful when unsupported.** If the browser can't store photos (private mode, storage full), the app works exactly as before and says so once.

---

## 3. User journeys

### 3.1 First-run onboarding (the one that matters most)
1. Empty closet → My Closet shows one big **Add photo** button (and a quiet "or choose a colour instead" link).
2. Tap → phone camera opens → shutter → back in the app.
3. The photo appears with a suggested colour: **"Looks like Navy"** as a chip with a swatch. One tap on **Change** opens the existing colour picker; otherwise nothing to do.
4. Tap the **type** (a row of chips: T-shirt, Polo, Shirt, Hoodie, Jacket, Pants, Jeans, Belt, Shoes). The wash limit fills itself in from the type.
5. Tap **Add**. The item is saved with an automatic name ("Navy T-shirt") and the form is ready for the next photo.

Total: shutter, type, Add. No typing. A 20-item closet is about 60 taps and no keyboard.

### 3.2 Adding a photo to an existing item
Closet row → tap the swatch/photo area → "Add photo" or "Replace photo" or "Remove photo". Existing items are never forced to get a photo. Optionally, a gentle one-time hint: "Add a photo to this one?" on rows without one (dismissible forever).

### 3.3 Seeing the real garment
- Outfit card: each block shows the photo (see 4.3). Tap a block → full-size viewer.
- My Closet rows and Recent outfits: small thumbnails.
- Viewer: large photo, name, type, colour, wears; "Replace photo" and "Remove photo" inside.

### 3.4 Failure paths the user will actually hit
- Camera permission denied / no camera: fall back to the gallery picker automatically (the file input offers both).
- Photo is blurry or dark: colour suggestion is shown with its confidence; the user can always change it.
- Storage full: item is saved **without** the photo, with a clear one-line message.

---

## 4. UI design

### 4.1 The add form (replaces today's four-field form)
| Today | Photos version |
|---|---|
| Item name (typed, required) | **Removed from the main flow.** Auto-named. A small "Rename" link appears on the saved item and in the viewer. |
| Item type (dropdown, 2 taps) | **Chips**, 1 tap. |
| Wears before wash (dropdown, required) | Filled from the type; moved under a collapsed "More options" line. |
| Colour (swatch grid) | Suggested from the photo, "Change" opens the existing picker. Still the only path when there is no photo. |
| Add item | Add item (and the form resets, staying ready). |

If there is no photo, the old flow still works: pick type, pick colour, Add (auto-named). So even the no-photo path loses the typing.

### 4.2 My Closet rows
The wear ring (`ringHtml`) already wraps a swatch. With a photo, the ring wraps a round thumbnail instead. Rows without a photo are unchanged.

### 4.3 The outfit card
Each colour block (`blockHtml`) becomes a photo tile: the photo fills the block (cover-fit), a thin dark gradient keeps the name readable, and the existing wear chip stays. Without a photo the block is today's solid colour. The dimmed "under the hoodie, not visible" block keeps its dimming with a photo. Swipe gestures on the stack are unaffected (the stack handles pointer events, tiles are just content).

### 4.4 History and the viewer
Recent outfits show up to 4 small thumbnails in place of the colour dots. A lightbox shows one photo large with a swipe-down or tap-outside to close, and closes on the Back gesture like every other overlay (see the history-state pattern already used by sheets and dialogs).

### 4.5 Consistency with the rest of the app
Light and dark mode, the "reduce motion" setting, the centred-dialog style, 44px tap targets, no horizontal scroll at 375px. Photos get a 1px inner border in the existing `--edge` colour so a white shirt on a white card is still visible.

---

## 5. Data model

### 5.1 What is stored where
| Data | Where | Why |
|---|---|---|
| Item record (`wardrobe`) | localStorage (as today) | Small, loaded at start. |
| **Photo bytes** | **IndexedDB** (new database `outfitDecider.photos`) | localStorage holds about 5 MB total and stores text; photos would fill it and slow every save. |
| Item ↔ photo link | A field on the item: `photo` (see below) | The wardrobe stays the source of truth about which items have photos. |

### 5.2 The item field
`photo: null | { v: 1, w: number, h: number, hex: string }`
- `null`/absent = no photo.
- `hex` = the colour suggested from the photo at capture time (kept for the dataset and to re-offer it if the user edits the colour).
- The photo itself is keyed by the **item id** in IndexedDB, so there is no second id to keep in sync.
- **Important code detail:** `sanitizeItem()` rebuilds every item from a fixed list of fields and drops anything else. The new `photo` field must be added there, or photos silently disappear on the next load.

### 5.3 IndexedDB layout
Database `outfitDecider.photos`, version 1, object store `photos` with key `id` (= item id):
```
{ id, full: Blob (JPEG), thumb: Blob (JPEG), w, h, bytes, createdAt, hex, v: 1 }
```
- `full`: long edge 640 px, JPEG quality about 0.8, target 30–60 KB.
- `thumb`: long edge 128 px, about 4–8 KB, generated at save time so lists never decode a big image.
- A second store `photos_safety` holds the previous set during an import (see 8.3).

### 5.4 What photos are NOT part of
- **Garment snapshots** in history and feedback events do not contain image data (they would bloat the dataset and leak private images into exports). They may carry a boolean `hasPhoto`.
- **JSONL and CSV feedback exports never include photos.**
- The **backup** does include them (see 8).

### 5.5 Schema version
Items gain an optional field; old data needs no rewrite. Bump `SCHEMA_VERSION` to 6 with a no-op migration (`5: (s) => s`) so exports and backups say which generation they are, matching how earlier additive changes were handled.

---

## 6. Code structure: a separate `photos.js`

`index.html` is already about 3,000 lines. Photos add storage, image processing, colour extraction and backup code, so it gets its **own file**:

```
photos.js        plain script (not a module), exposes window.Photos
index.html       small integration hooks only
sw.js            add ./photos.js to APP_SHELL and bump CACHE_VERSION
tests/           pure-function tests for colour extraction, naming, backup round-trip
```
Why a plain script: no build step, works from the same static hosting, and the service worker caches it like the rest.

### 6.1 The `Photos` API (the contract between the two files)
```
Photos.supported                      boolean (IndexedDB usable)
Photos.process(file)                  File -> { full: Blob, thumb: Blob, w, h, bytes, hex, candidates: [hex...] }
Photos.extractColour(rgba, w, h)      pure: pixels -> { hex, candidates, confidence }   (testable in Node)
Photos.put(id, processed)             store full + thumb
Photos.url(id, 'thumb' | 'full')      object URL (cached, revoked when evicted) or null
Photos.remove(id)                     delete one
Photos.sweep(validIds)                delete photos whose item no longer exists
Photos.estimate()                     { usage, quota } from navigator.storage
Photos.exportAll(ids)                 -> { [id]: { full: dataURL, thumb: dataURL, ... } } for the backup
Photos.importAll(map, ids)            validate + store, keeping a safety copy until done
```
All methods return Promises and never throw to the caller for expected failures (unsupported, quota): they resolve with a result object the UI can read (`{ ok: false, reason: 'quota' }`).

### 6.2 Testability
`Photos` talks to storage through a tiny adapter with two implementations: IndexedDB (real) and an in-memory one (tests). That lets Node tests cover store/remove/sweep/export/import without a browser.

---

## 7. The image pipeline

1. **Input.** `<input type="file" accept="image/*" capture="environment">`. On phones this offers the camera and the gallery with no permission prompt. iOS converts HEIC to JPEG for us.
2. **Decode with orientation.** `createImageBitmap(file, { imageOrientation: 'from-image', resizeWidth })`, so a 12-megapixel photo is never decoded at full size (memory and speed). Fallback for older browsers: `Image` + canvas with a manual EXIF-orientation fix.
3. **Resize.** Long edge 640 px for `full`, 128 px for `thumb`. Aspect ratio kept; display uses `object-fit: cover`.
4. **Encode.** `canvas.toBlob('image/jpeg', q)`. Start at q 0.82; if the file is over 60 KB lower q in steps to a floor of 0.6. Re-encoding also **strips EXIF**, including GPS location.
5. **Colour.** Run `extractColour` on a 64 px version (section 7.1).
6. **Budget.** The whole thing should finish in about a second on a mid-range phone, off the main thread's critical path (async, with a visible "Reading colour…" state of at most a moment).

### 7.1 Reading the garment's colour
The hard part. A photo of a shirt on a bed has background, shadows, wrinkles, maybe a hand. The goal is the **fabric's colour**, not the average pixel.

Algorithm (pure function, tested in Node on synthetic images):
1. Downscale to 64 × 64.
2. Convert pixels to OKLab (the app already has `hexToOklab`).
3. **Centre weighting:** weight each pixel by an elliptical window centred on the image (full weight in the middle 50%, fading to zero at the edge). The garment is usually centred.
4. **Cluster** the weighted pixels (k-means, k = 4, seeded deterministically) so a result never changes between runs.
5. **Background detection:** compute the dominant colour of the outer ring of the image. A cluster that matches the ring colour *and* is not dominant in the centre is treated as background and ignored. (A white tee on a white sheet is the known hard case: the centre/ring match, so we keep the cluster but lower the confidence.)
6. **Pick the cluster** with the most centre weight among the remaining ones. Skip clusters that look like skin tones only when a second sizeable cluster exists (a hand holding the garment).
7. **Shadow and highlight robustness:** take the cluster's median chroma and hue, and its lightness from the 60th percentile. Shadows pull a colour darker; this undoes most of it.
8. **Output:** `hex`, up to 3 `candidates` (the other sizeable clusters, for prints and multi-colour items), and a `confidence` from the margin between the top two clusters and the share of centre pixels they cover.

What the UI does with it:
- High confidence: one chip, "Looks like Navy". Nothing else to do.
- Low confidence or two strong candidates: the chip shows **two or three swatches** ("Which one is the main colour?"), one tap each, plus Change. This costs one extra tap only when the photo is genuinely ambiguous.
- The hex is applied as a **custom colour** (`#rrggbb`), which the engine already derives attributes from (`colorOf` → `deriveAttrs`). The label uses the existing "nearest preset" naming, e.g. "Navy (custom)".

Known limits to state honestly in the UI copy and docs: warm indoor light shifts colours; patterned or printed fabric has no single colour; a white item on a white background is low-confidence. In all cases the user confirms.

### 7.2 Automatic names
`"{Colour label} {Type label}"`, e.g. "Navy T-shirt". Rules:
- If the same name already exists, append a number: "Navy T-shirt 2".
- Custom colours use their nearest-preset label.
- Names are only labels. They appear in the closet, the outfit card, history and snapshots exactly as today, so nothing downstream changes.
- Rename stays available (a small link on the item), for anyone who wants "Dad's old denim jacket".

---

## 8. Backup, import and delete

### 8.1 The problem
`backupPayload()` returns one JSON string of everything in localStorage state. Photos live elsewhere, and a hundred of them is a few megabytes.

### 8.2 Decision (recommended): embed photos in the same backup file
A new top-level key `photos: { [itemId]: { full: "data:image/jpeg;base64,...", thumb: "data:..." } }`.
- One file, one tap, same Download and Share backup buttons as today, no new steps for the user.
- About +33% size from base64: roughly 5 MB for 100 items at 35 KB each. Fine for share sheets, Drive and email.
- Alternatives considered and why not: a separate zip (needs a zip writer, more steps), or separate files (easy to lose half of them).
- A line on My Data says "Backups include your photos" so people aren't surprised when they share the file.

### 8.3 Import safety (extends the existing rules)
- Parse and validate **before** replacing anything. Each photo must be a `data:image/jpeg` URL under a size cap (about 300 KB each); anything else is skipped and counted, never silently.
- The current photos are copied to the `photos_safety` store first. If any step fails, they are restored. The existing localStorage safety copy (`outfitDecider.preImport.<ts>`) stays as is.
- The confirmation dialog adds "N photos" to the counts it already shows.
- Old backups (no `photos` key) import as today; items simply have no photo.
- After import, `Photos.sweep(validIds)` removes any stray photos.

### 8.4 Deleting
- Deleting an item removes its photo.
- "Delete all data" deletes the photo database.
- On every start, a quiet `sweep` removes photos whose item no longer exists (covers crashes between the two writes).

---

## 9. Storage, PWA and platform realities

- **IndexedDB unavailable** (some private modes): `Photos.supported` is false; the Add photo button is hidden, everything else works, with one dismissible note.
- **Quota exceeded:** catch `QuotaExceededError`, save the item without the photo, tell the user in one line. `navigator.storage.estimate()` powers a small "Photos use 3.1 MB" line on My Data.
- **Eviction:** the app already asks for persistent storage (`navigator.storage.persist`). iPhone Safari can clear storage for sites not added to the home screen after about a week of non-use; the installed app is exempt. This is another reason the backup (with photos) matters.
- **Service worker:** photos are never fetched from the network, so no caching rules are needed. Only `photos.js` must be added to `APP_SHELL`, with a `CACHE_VERSION` bump, or an offline start would break.
- **Memory:** object URLs are created on demand and kept in a small LRU cache (about 60); evicted ones are revoked.

---

## 10. Privacy and safety

- Photos never leave the device. There is no upload code.
- EXIF (including GPS) is stripped by re-encoding.
- Photos are excluded from the feedback dataset exports.
- The only way a photo leaves the phone is the user choosing to share or download a backup, which the UI says plainly.
- Gentle capture guidance (shown once, dismissible): "Just the clothes, please", to keep faces and rooms out of the frame.

---

## 11. Edge cases and risks

| Risk / edge case | Plan |
|---|---|
| Huge photo (12 MP+) | Decode straight to a small size with `resizeWidth`. |
| Wrong rotation | `imageOrientation: 'from-image'`, with a manual fallback. |
| White item on a white bed | Lower confidence, show candidates, user confirms. |
| Patterned or multi-colour item | Show up to 3 candidate swatches; user picks the main one. |
| Bad lighting casts a tint | Confirmation step; copy says "lighting can shift colours". |
| User adds 60 photos in a row | Each save is small and async; the form stays responsive; progress is local. |
| Storage full mid-session | Item saved without photo, clear message, nothing lost. |
| Crash between saving item and photo | Startup `sweep`; an item whose photo is missing just shows its swatch. |
| Two items with the same photo | Allowed; each has its own copy (simple, no reference counting). |
| Backup file too big for email | Share sheet works for Drive/Files; the size is shown before sharing. |
| Browser without `createImageBitmap` | Canvas fallback; if neither works, photos are disabled gracefully. |
| `sanitizeItem` drops the new field | Whitelist `photo` there (called out in 5.2) and cover with a test. |
| Photo colour ≠ the colour the user sees | The user always confirms; the confirmed colour is the one scored. |

---

## 12. Delivery plan

Each phase ships on its own, is tested, and leaves the app working without photos.

- [ ] **Phase 0: this document.** Agree the open decisions (section 14).
- [ ] **Phase 1: foundation.** `photos.js` with the storage adapter, pipeline (decode, resize, encode, thumb), `extractColour` and its Node tests; `photo` field in `sanitizeItem`; schema v6 no-op migration; `photos.js` in `sw.js`.
  - *Acceptance:* tests pass for extraction on synthetic images (backgrounds, shadows, white-on-white, prints); a photo round-trips through store, url and remove.
- [ ] **Phase 2: the add flow.** Add photo button, suggested-colour chip with candidates, type chips, auto-name, wash default under "More", keep-adding mode.
  - *Acceptance:* a new item is 3 taps and no typing; old no-photo path still works; works at 375 px in light and dark.
- [ ] **Phase 3: showing photos.** Closet rows (ring around thumbnail), outfit-card photo tiles, history thumbnails, viewer with replace and remove, add-photo-to-existing.
  - *Acceptance:* fallbacks to swatches everywhere; no layout shift; swipe gestures still work on the card.
- [ ] **Phase 4: backup and import.** Embed photos in backup, validation, safety store, counts in the confirmation, My Data storage line and the "backups include photos" note.
  - *Acceptance:* round-trip test (export, wipe, import) restores items and photos; old backups still import; a corrupt photo is skipped and reported.
- [ ] **Phase 5: hardening.** Quota and private-mode paths, startup sweep, performance pass (lazy thumbs), real-phone checklist, README and PROBLEMS.md updates.

### Test plan in short
1. **Node tests** (no browser): colour extraction on generated images; name generation and de-duplication; backup export/import round-trip using the in-memory adapter; `sanitizeItem` keeps `photo`.
2. **Browser tests at 375 px** with canvas-generated images in light and dark.
3. **Real-phone checklist** (cannot be automated): camera capture, gallery, rotation, a white shirt on white sheets, 20 items in a row, airplane mode, install the PWA and re-check, backup, wipe and restore.

---

## 13. Possible later extensions (not planned)
- Pattern field and pattern rules, once photos make patterns easy to capture (see the Kroma notes in PROBLEMS.md).
- A photo-based "my closet" collage to share (an explicit user action).
- On-device type or fit suggestions, only if a small, accurate model proves worth its size and the user agrees.
- Background removal for cleaner tiles.

---

## 14. Open decisions (recommendation first)
1. **Backups include photos?** Recommended **yes, by default** with no extra tap, and a clear note on My Data. Alternative: a "closet only" toggle.
2. **Type chips preselect the last used type** in keep-adding mode? Recommended **yes** (people photograph similar items in a row, so Add becomes one tap), clearly highlighted and easy to change.
3. **Photo size:** 640 px long edge, about 30–60 KB. Larger looks crisper on the outfit card but multiplies backup size.
4. **Capture guidance** ("just the clothes") shown once: recommended yes.
5. **Hint to add photos to existing items:** recommended a single dismissible hint, never repeated nagging.

---

## 15. Change log
- **v1 (draft):** initial design. No code written.
