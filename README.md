# Smart Photo Organiser — Stage 2: Photo Library

## What's implemented
- Responsive photo-library interface with dark/light themes and reduced-motion support.
- Select a folder from the Mac or an attached pen drive using the browser folder picker (`webkitdirectory`).
- Fallback to selecting individual image files.
- Local thumbnail generation and IndexedDB catalogue (metadata + compressed thumbnails only).
- Search by filename/folder, sorting, folder/source view and photo preview.
- Exact duplicate grouping using SHA-256 where Web Crypto is available.
- Progress feedback and resumable-by-reselection scans: already indexed file entries are skipped.
- Original photos are never moved, renamed, modified or deleted.
- Service-worker app shell for offline launch after a successful online visit.

## Publish update to GitHub Pages
1. Extract this ZIP on your Mac.
2. Open the `smart-photo-organiser-stage2` folder.
3. In your GitHub repository, choose **Add file → Upload files**.
4. Upload/replace all files from this folder into the repository root (same level as index.html).
5. Commit to `main`. GitHub Pages will redeploy automatically.

## Using the scanner on macOS Safari
1. Connect the pen drive and wait for it to appear in Finder.
2. Open Smart Photo Organiser and choose **Add photo folder**.
3. In the folder chooser, select the photo folder on the pen drive and confirm.
4. Keep the app open until the scan finishes. You can also choose individual photos.
5. The catalogue and generated thumbnails are stored in this browser's local IndexedDB.

### Important browser limitations
- Browser folder selection is permission-based. Safari does not provide a persistent, unrestricted file-system connection to a pen drive. To rescan after a restart or browser permission reset, select the folder again.
- This version saves metadata and compressed thumbnails locally, not the original image files. Full original-file access is not retained after the selected-file session ends. Re-select the source folder to access originals again.
- HEIC/HEIF preview depends on the browser's native image decoder. Unsupported formats may be skipped.
- IndexedDB storage can be cleared by the browser/OS and is not a backup. Keep your original photos and a separate backup.
- SHA-256 duplicate detection reads selected image files locally. It does not upload file content.
- No face recognition, person grouping, Mac-to-iPhone Wi-Fi server, or automatic background scanning is implemented yet.
- The app shell is hosted by GitHub Pages. Do not upload personal photos, private databases, face data, access tokens or credentials to GitHub.

## Privacy
There is no photo upload endpoint, analytics SDK, advertising tracker, cloud photo storage or remote AI in this build. The interface uses system fonts and makes no third-party font requests.
