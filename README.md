# Smart Photo Organiser — Stage 1

A browser-installable PWA foundation for a local-first photo organiser.

## Current scope
- Responsive Mac/iPhone interface
- PWA manifest and service-worker app-shell caching
- Local image preview using files explicitly selected by the user
- No upload endpoint, analytics, cloud database, face recognition, or remote photo service

## Deploy to GitHub Pages
1. Create a GitHub repository named `smart-photo-organiser`.
2. Upload the contents of this folder to the repository root (not the enclosing folder).
3. In GitHub, open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select branch `main` and folder `/ (root)`, then Save.
6. Wait for GitHub Pages to publish the site.

## Install
- iPhone: open the published HTTPS site in Safari → Share → Add to Home Screen.
- Mac: use the browser's install option where available. Safari on supported macOS versions offers File → Add to Dock.

## Privacy and limitations
The site files are hosted by GitHub Pages, so the app shell is publicly reachable if the repository/site is public. This starter does not send selected photos anywhere. Do not commit personal photos, face data, databases, access tokens, passwords, or private keys.

This stage does not yet implement face recognition, a Mac photo-library server, encrypted Wi-Fi pairing, or reliable access to arbitrary external-drive folders. Those require separate implementation and security testing. Browser storage can be cleared by the user or browser and should not be treated as the only copy of important data.
