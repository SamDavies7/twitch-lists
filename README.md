# Twitch Lists (Firefox Extension)

A lightweight, zero-dependency Firefox extension (Manifest V3) that lets you organize Twitch streamers into custom lists directly **above the Followed Channels section** in Twitch's left sidebar.

**Project Page:** https://samdavies7.github.io/twitch-lists/

## Features

- **Custom Streamer Lists Above Followed Channels**: Create color-coded, collapsible groups right at the top of Twitch's left sidebar (works in both expanded and collapsed sidebar modes).
- **Full Sidebar Controls**: Create, rename, recolor, reorder, collapse/expand, and delete lists, plus add or remove streamers inline.
- **Channel Page "Add to List" Button**: While watching any streamer, click the **Add to List** button next to Follow/Subscribe to toggle them in/out of existing groups or create a new group in one step.
- **Live Status & Viewer Counts (No Login Required)**: Reads live status, avatars, game categories, and viewer counts directly from Twitch's sidebar with an automatic public GraphQL fallback for non-followed or off-screen streamers.
- **Hide Duplicates Toggle**: Optionally hide streamers that belong to a custom list from Twitch's native Followed Channels section below.
- **Toolbar Popup + JSON Backup**: Manage lists, tweak sorting/visibility settings, and export/import your lists as JSON from the Firefox toolbar icon.

## Installation (Firefox)

### Option 1: Load Temporary Add-on (Fastest for Development)
1. Clone or download this repository.
2. Open Firefox and go to `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…**.
4. Select `extension/manifest.json`.
5. Open [twitch.tv](https://www.twitch.tv) — your **STREAMER LISTS** section will appear above **Followed Channels**.

### Option 2: Package as `.xpi`
On Windows (PowerShell):
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\package.ps1
```
This creates `dist/twitch-lists.xpi`.

## Project Structure

```
extension/
├── manifest.json           # Firefox Manifest V3 configuration
├── background.js           # Batched Twitch public GQL live status fetcher + cache
├── icons/icon.svg          # Extension icon
├── src/
│   ├── storage.js          # Persistent storage CRUD & cross-tab sync
│   ├── twitch-dom.js       # Twitch DOM selectors, sidebar scraper, SPA route parser
│   ├── sidebar.js          # Custom lists UI injected above Followed Channels
│   ├── channel-button.js   # Channel page "Add to List" button & dropdown popover
│   └── content.js          # Content script entry point & MutationObserver
├── styles/
│   ├── sidebar.css         # Native Twitch dark/light theme sidebar styles
│   └── channel-button.css  # Channel button & dropdown styles
└── popup/                  # Firefox toolbar popup manager & JSON export/import
docs/                       # GitHub Pages landing site
scripts/package.ps1         # PowerShell .xpi packager
tests/test-runner.html      # Browser-based unit test suite
```

## License

MIT — see [LICENSE](LICENSE).
