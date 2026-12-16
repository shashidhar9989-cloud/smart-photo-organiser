# Smart Photo Organiser — Stage 3

Stage 3 adds a **Multiple Storage** catalogue to the existing Stage 2 browser app.

## What is included
- Register separate storage entries (for example, SanDisk 128GB, Backup SSD, Family Photos USB).
- Scan a selected folder into its own local catalogue.
- View photo count and indexed size per storage entry.
- Open one storage's photo collection, rescan its folder, rename its label, or remove its local catalogue entry.
- Existing Stage 2 photo records are migrated into an “Existing Stage 2 library” entry without deleting their thumbnails or changing original files.
- Catalogue data stays in this browser's IndexedDB. No photo upload or cloud sync is implemented.
- Google Fonts remote import removed; system fonts are used to reduce third-party network requests.

## Important limitation — read before use
This remains a **Safari/GitHub Pages prototype**. Safari asks the user to select the folder again for each scan. The app remembers the label and local catalogue, but it does not retain permanent USB-drive access, detect drive connection/removal, write folders to the drive, or make the catalogue portable to another Mac/iPhone. The storage name is a label entered by the user, not a verified hardware volume identity.

Reliable removable-drive detection and read/write support on Mac and iPhone requires native app components and their respective file-access permissions. Stage 3 does not pretend to provide that functionality.

## Install/update on GitHub Pages
1. Keep a local backup of the current repository files.
2. Replace the repository's `index.html`, `styles.css`, `app.js`, `service-worker.js`, `manifest.webmanifest`, and `README.md` with the files in this package.
3. Commit the changes to the same branch and root folder currently used by GitHub Pages.
4. Open the published app in Safari. If the old screen remains, close the app tab/window and reopen it after the Stage 3 service-worker cache refreshes.

## Safe testing
- Test with a small folder of sample photos first.
- Add two differently named storage entries and scan two separate sample folders.
- Confirm the Storage devices screen shows separate counts.
- Use View photos to confirm each entry filters to its own catalogue.
- Remove a storage entry only after reading the confirmation. This removes the app's local catalogue entries for that storage, **not the files on the USB drive**.
- Do not use personal photo collections for the first test.

## Privacy
Photo files are read locally by the browser to make thumbnails and hashes. The app does not upload them to GitHub or a cloud database. The IndexedDB catalogue is browser/device-specific and is not a backup of the original photos.
