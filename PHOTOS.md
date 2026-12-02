# Photos: the plan, in plain words

**Status: all 5 steps are built. You can add an item with a photo, the photo shows in the closet, on the outfit card and in recent outfits, backups include photos, and the tidy-up step (private mode, storage full, speed, tips, leftover photos) is done. What is left is your hand-run phone checklist at the bottom of "Step 5: what was built".** All five of your choices are decided (see section 8). This file is written so a beginner can follow it. Words in **bold** are explained in the word list at the bottom.

Part of problem **#1** in [PROBLEMS.md](PROBLEMS.md): "I can't tell which of my black shirts the app means."

---

## 1. The idea in one minute

Right now you add a shirt by **typing a name** like "black shirt". If you own three black shirts, the name doesn't help you.

With photos, you take a picture of the shirt. The app then shows the *real* shirt on the outfit card, so you know instantly which one it means. The app also reads the shirt's colour from the picture, so you don't have to pick it.

**Our rule for this feature (your USP):** adding an item must be quick and need **no typing**.

---

## 2. What adding a shirt will feel like

1. Tap **Add photo** and take a picture.
2. The app says "Looks like **Navy**". Tap OK, or tap Change if it's wrong.
3. Tap what it is (T-shirt, jeans, shoes…).
4. Tap **Add**.

That's it: no keyboard. The app names the item itself, like "Navy T-shirt" (and "Navy T-shirt 2" for a second one).

Then the screen is ready for the **next** photo, so you can photograph your whole closet in a row. It even remembers the last type you picked, so five shirts in a row need almost no tapping.

If you don't want a photo, the old way still works: pick the type, pick the colour, Add.

---

## 3. Where you'll see the photos

- **The outfit card:** each piece shows the real garment.
- **My Closet:** a small round photo for each item, with the wear ring around it.
- **Recent outfits:** tiny photos instead of colour dots.
- **Tap a photo** to see it big. You can replace or remove it from there.

If an item has no photo, it looks exactly like today (a colour swatch). Photos are always optional.

---

## 4. How it works inside (the simple version)

### Where the photos are saved
Think of your phone's browser as having **drawers**:
- One small drawer holds your closet list. It's tiny, about 5 MB in total, because it was made for little bits of text.
- Photos are big, so they get their **own, much bigger drawer**. (Its technical name is **IndexedDB**. You don't need to remember that.)

If photos went in the small drawer, it would fill up fast and the whole app would get slow.

### Shrinking the photo
A phone photo is huge (several MB). We shrink it to about the size of a text-message photo: roughly **30–60 KB**. We also make a tiny copy ("thumbnail") for the lists, so scrolling stays smooth. Shrinking also erases hidden info inside photos, like **where you took them**. Good for privacy.

### Reading the colour from the photo
The app can't just average every pixel. The picture also has your bed, floor and shadows. So it does this:
1. **Look mostly at the middle** of the picture, because that's where the shirt is.
2. **Sort the colours into a few groups** (a bit like sorting socks into piles).
3. **Ignore the pile that matches the edges** of the picture. That's probably the bed.
4. **Take the biggest pile left** as the shirt's colour. It also corrects for shadows, which make colours look darker.
5. If two piles are close, **show 2 or 3 colours and ask you to pick**. This happens for patterns, or a white shirt on a white sheet.

The app **never decides alone**: you always see the colour and can change it. The colour you confirm is the one the app uses.

### Making names automatically
The name is "colour + type". If you already have "Navy T-shirt", the next one becomes "Navy T-shirt 2". You can still rename an item later if you want.

### A separate code file
The photo code is long. Putting it in `index.html` would make that file huge and messy. So it gets its own file, `photos.js`, like giving a big subject its own notebook. The main file just calls it. (We also tell the offline cache about this new file, or the app wouldn't start without internet.)

---

## 5. Backups and deleting

- **Your backup file will include your photos** (your choice: yes). The file gets bigger, roughly 5 MB for 100 items. A small note on My Data will say "Backups include your photos".
- **Importing a backup** is made safe the same way it already is: the file is checked before anything is replaced, and a safety copy is kept first.
- **Deleting an item deletes its photo.** "Delete all data" deletes all photos.
- The app quietly tidies up any leftover photos from deleted items when it starts.

---

## 6. Privacy

- Photos stay **on your phone**. The app has no code that uploads them.
- They are **not** included in the feedback files (JSONL and CSV) you export for the future AI.
- The only way a photo leaves your phone is if **you** download or share a backup.
- The first time, a tip says: **"Just the clothes, please"**, so faces and rooms stay out of the picture.

---

## 7. What can go wrong, and what we do

| Problem | What we do |
|---|---|
| Phone says no to the camera | The same button also offers your photo gallery. |
| Photo is blurry or dark | The app shows its colour guess; you can change it. |
| White shirt on a white bed | The app shows 2–3 colours and asks you to pick. |
| Patterned shirt | The app shows the main colours; you pick the "main" one. |
| Phone storage is full | The item is saved **without** the photo, with a clear message. Nothing is lost. |
| Private browsing blocks photo storage | The Add photo button is hidden. Everything else works as before. |
| App closes while saving | At next start, it tidies up. An item with a missing photo just shows its colour swatch. |
| You add 60 photos in a row | Each one is small and saved on its own, so the app stays responsive. |
| The colour looks a bit off because of room lighting | You always confirm the colour. We'll mention that lighting can shift colours. |

---

## 8. Your decisions (all "yes")

1. ✅ Backups **include photos**.
2. ✅ The type buttons **remember the last type** when adding in a row.
3. ✅ Photos are **small** (long side 640 px, about 30–60 KB).
4. ✅ A one-time tip: **"Just the clothes, please."**
5. ✅ One small hint to add photos to items you already have (shown once, then never again).

---

## 9. Build steps (each one works on its own)

For each step I will tell you **what we're doing and why before I start**, and **what you can see or try after**.

- [x] **Step 1: the foundation. DONE.** Create `photos.js`: save, load and delete a photo; shrink it; read its colour. Plus tests with fake pictures.
  *You'll learn:* what a test is and why we test the colour-reading with fake pictures first.
  *What you can try:* run one command and see "all tests passed".
- [x] **Step 2: adding an item with a photo. DONE.** The new add flow, automatic names, type buttons, "keep adding" mode.
  *What you can try:* add three items with no typing.
- [x] **Step 3: showing photos. DONE.** Closet, outfit card, recent outfits, big photo view, add a photo to an old item.
  *What you can try:* see your real shirts on the outfit card.
- [x] **Step 4: backups. DONE.** Photos inside the backup file; safe import.
  *What you can try:* download a backup, clear everything, import it, and see your photos come back.
- [x] **Step 5: tidy-up. DONE.** Handle "storage full" and "private mode", speed, the two one-time tips, quiet clean-up of leftover photos, and a final checklist for a real phone.

**Checking on a real phone:** the tests and my screen previews can't be a real phone, so the final step always includes a short checklist for you to try on yours: take a photo, add 5 items, turn on airplane mode, and restore a backup.

---

## Step 1: what was built

- `photos.js`: reads a colour from a picture; shrinks photos (about 640 px, 20-60 KB, plus a tiny thumbnail); saves, loads and deletes them in the big drawer; tidies up leftovers; handles "storage full" and "no storage" politely.
- `photos-lab.html`: a test page (open it at the app address + `/photos-lab.html`) with a self-check and a try-a-real-photo button. It never touches your closet.
- Items can now carry photo info (`photo`), and the saved-data version is 6 (an empty upgrade step, because nothing needed rewriting).
- The offline helper now knows about `photos.js` and no longer saves other pages (like the lab) as the app's offline copy.
- Tests: `node tests/photos.test.js` (33 checks, fake pictures) and `node tests/sw.test.js` (9 checks, fake internet).

---

## Step 2: what was built

- **Take photo** button (opens the camera straight away) and a separate **or choose from gallery** link. (On the first try there was one button and the phone only offered existing photos, so the camera got its own button.) The picture is shrunk, its colour is read and suggested ("Looks like Navy."). If it is not sure it shows 2-3 colours to tap.
- **Type buttons** replace the dropdown (one tap). The wash limit fills itself in; it and an optional name live under **More options**.
- **Automatic names**: "Navy T-shirt", "Navy T-shirt 2", ... A **Rename** link on each closet row.
- **Keep adding**: the form resets after each item but keeps the last type selected.
- **Colour tuning after the first real camera photo** (a burgundy hoodie was read as Chocolate): shadows now count as the same colour instead of a second one; warm or cool room light is estimated from the bright background and corrected; lightness leans on the lit parts; a photo colour is only swapped for a preset when it is essentially exact; and **"Not quite?"** buttons offer the closest colours in one tap. The photo is a suggestion: you always have the last word. Decision: the photo is mainly an **identifier** and an onboarding shortcut, not a precise colour meter.
- Saving puts the photo in storage first and removes it again if the item cannot be saved. Deleting an item deletes its photo; "Delete all data" deletes all photos.
- A colour read from a photo snaps to a preset colour when it is very close, otherwise it is kept as a custom colour.
- Tested on a real phone over USB (see tools/README.md) with fake photos: numbering, double tap, missing type, stripes, white-on-white, a text file instead of a picture, no-photo path, rename, delete, delete-all. The real camera test is done by hand.

---

## Step 3: what was built

- **My Closet:** the round picture next to each item (inside the wear ring) is the photo; items without one still show their colour.
- **Outfit card:** each piece is a photo tile with the name on top (the photo is darkened a little so the words stay readable). Pieces without a photo stay colour tiles.
- **Recent outfits:** small photo thumbnails instead of colour dots.
- **Photo viewer:** tap any photo (or any piece on the card, or any ring in the closet) to see it big. There you can **take a new photo**, **choose from gallery**, or **remove** it. Tapping an item with no photo opens the same viewer, which is how you add photos to items you already have. The phone's Back key closes it.
- **Safe by design:** the picture area starts as the item's colour and the photo fades in when loaded (no jumping); a missing photo falls back to the colour; a swipe on the outfit card is never mistaken for a tap.
- Tested on a real phone over USB: photos in all three places, the viewer, remove, add, Back key, swipe, a missing photo, and no hidden errors.

---

## Step 4: what was built

- **The backup file carries your photos** (as text, inside the same file). Download backup and Share backup work as before; the file is bigger (about 5 MB for 100 items). My Data says "Backups include your photos" and shows how many photos are stored and how much room they use.
- **Restoring checks the photos first, before anything changes.** A photo must be a real, small JPEG; fake, damaged or oversized ones are skipped and counted ("1 unreadable photo skipped"). The confirmation lists the photo count.
- **All or nothing:** your current photos are held in memory during a restore and put back if anything fails halfway (proved by a test that breaks the restore on purpose).
- **Tidy-up after a restore:** photos of items that are no longer in the closet are removed. Restoring an **older** backup of the same closet re-links the photos still on the phone, so they are not lost.
- Old backups (no photos part) still import exactly as before.
- **Share backup sends a .txt copy.** Found on the real phone: Chrome on Android refuses to share .json files ("Permission denied") but shares .txt. So Share backup now shares the same content as a .txt, Import backup accepts .txt as well as .json, and if sharing ever fails the backup is downloaded instead.
- Tested on the laptop **and on the real phone over USB**: a full wipe-and-restore round trip, a damaged photo, an older backup, a different closet, a file that is not a backup, a backup from a newer app, Download backup (file checked: 3 photos inside), and Share backup (the request is accepted). Remember to check by eye that the share sheet appears when you tap Share backup.

---
## Step 5: what was built

- **Private mode:** some browsers (private tabs) cannot store photos. The app now asks once, at start, "can I keep photos here?". If not, **every** photo control hides (Take photo, gallery, the "add a photo" buttons in the big viewer, both tips) and a small line says photos aren't available. Everything else, including adding items by colour, works exactly as before.
- **Storage full:** the item is still saved, just without the photo, and a message says why ("Saved without the photo: your phone storage is full."). New: My Data also warns when the app's storage is **more than 80% full** ("make a backup and delete a few photos").
- **One-time tip "Just the clothes, please."** shows under the Take photo button the first time: one item per photo, in daylight, on a plain background. It disappears when you tap Got it or take your first photo, and never comes back. (It is remembered in the saved settings under `meta.tips`.)
- **One-time hint for the clothes you already added:** a small banner on My Closet, "add photos so you can tell your clothes apart", shown once, only if photos work, you have items, and **none has a photo yet**. Got it hides it for good, and so does adding any photo.
- **Quiet tidy-up of leftover photos.** About 4 seconds after the app opens it deletes photos whose item no longer exists (for example if the app closed halfway through adding something). It has three safety rules: it never runs if the closet is empty, never runs if any saved item could not be read, and never touches a photo saved in the last 10 minutes.
- **Speed.** Tested with 100 items that each have a photo (about 32 KB each, 3 MB in total). Opening the closet takes under 0.1 s on the laptop. Photos now load **just before they scroll into view**, so on the real phone only the 2 visible ones loaded at first and all 100 loaded fine while scrolling. (A first version made 37 of 100 photos break while scrolling, because their temporary addresses expired before they were needed. The speed test caught it; it is fixed and re-tested on the phone.)
- Tests: `node tests/photos.test.js` is now 69 checks (including "tidy-up spares brand-new photos").

### Your phone checklist (you do this by hand, about 5 minutes)

Use the real app (the GitHub Pages address), not the test copy. Tick each line.

- [ ] Open the app. On My Closet, tap **Take photo**: the **camera** opens straight away (not just your gallery).
- [ ] The tip **"Just the clothes, please."** is visible. Take a photo of one shirt: the tip disappears and a colour is suggested.
- [ ] Tap the type (for example T-shirt) and **Add**: the item appears with its photo, with no typing.
- [ ] Add 4 more items in a row: the type button should still be selected from last time.
- [ ] Tap Decide: the outfit card shows your real photos.
- [ ] Turn on **airplane mode**, close the app and open it again from the home screen: it still opens and the photos still show. Turn airplane mode off.
- [ ] My Data, **Share backup**: the phone's **share sheet appears** (this is the one thing I could not see from my side). Save it to Files or Drive.
- [ ] My Data, Reset everything, then **Import backup** with that file: your items **and photos** come back.
- [ ] Optional: in a **private tab** open the app address: you should see "Photos aren't available in this browser mode" and everything else works.

---

## 10. Not now (maybe later)

- Detecting the **type** or **fit** from the picture (needs image-recognition AI; parked with #9).
- Removing the background so only the garment shows.
- More than one photo per item.
- Sharing a picture of your outfits.
- Reading **patterns**; the colour step already shows the main colours, which is a start.

---

## Word list (plain English)

- **Backup:** a copy of all your data saved as a file, so you can get it back.
- **Browser storage / drawers:** places inside your phone's browser where the app keeps its data. Different kinds of data go in different drawers.
- **IndexedDB:** the name of the big drawer for large things like photos.
- **Thumbnail:** a tiny copy of a photo used in lists so they load fast.
- **Hex colour:** a colour written as text, like `#1d2a47` for navy. It's how the app stores an exact colour.
- **Test:** a small program that checks our code gives the right answer, so we notice if a later change breaks something.
- **Offline cache:** the app saves its own files on your phone so it can open without internet. A new file must be added to that list.
- **EXIF:** hidden notes inside a photo (like the place it was taken). We erase them when we shrink the photo.
- **Dock:** the box at the bottom of the screen that holds the Good/Bad/Reroll bar and the tab bar (what we just fixed!).
