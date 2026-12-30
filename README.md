<div align="center">

<img src="icon128.png" alt="BookmarkMatch icon" width="96" height="96">

# BookmarkMatch

**Your saved bookmarks, surfaced right inside your search results.**

![Platform](https://img.shields.io/badge/platform-Chrome%20extension-blue)
![Version](https://img.shields.io/badge/version-4.0.0-orange)

</div>

BookmarkMatch is a Chrome extension that acts as a second brain for your saved links. Whenever you search on Google, it looks through your Chrome bookmarks and shows the relevant ones in a card that matches the search page itself. A Boolean local engine works with no setup at all, and an optional free Gemini API key adds semantic matching on top.

<div align="center">

<img src="screenshot.png" alt="BookmarkMatch on a search results page" width="760">

</div>

## Features

| Feature | What it does |
| --- | --- |
| **Native search-page card** | The panel is built inside a Shadow DOM, so it looks and behaves like part of Google Search and never fights with the page's styles. |
| **Light, dark and RTL** | Reads the page's real background to pick the matching theme, follows theme switches live, and mirrors the layout for Arabic and other right-to-left pages. |
| **Local search, no API** | Works offline with a Boolean engine that understands quoted phrases, exclusions and alternatives, plus a relaxed fallback for ordinary multi-word searches. |
| **Smart matching** | Bookmarks are ranked by title, site name, folder path and URL, so a link filed under "Design" still matches a search for design. |
| **Folder breadcrumbs** | Each result shows its site and the folders it lives in, so you know where it came from. |
| **Real favicons** | Icons come from Chrome's own favicon cache, with no extra network requests. |
| **AI semantic search, optional** | Add a Gemini API key and the extension matches what you meant, not just the words you typed, then shows the exact bookmarks it picked. |
| **Placement you choose** | The card sits in the sidebar on wide screens or above the results, automatically or by your own choice. |
| **Fast and quiet** | Recent searches are cached for ten minutes and cleared as soon as you change a bookmark; nothing shows up on image, video or later result pages. |
| **Privacy first** | Your bookmarks never leave the browser unless you turn the AI key on. |

## Search syntax

The local engine takes operators straight from your search box:

| Operator | Meaning |
| --- | --- |
| `Space` | AND: every keyword appears somewhere in the bookmark. |
| `" "` | Exact phrase, in that order. |
| `!` | NOT: excludes bookmarks containing the next word. |
| `\|` | OR: either word matches. |

With no operators, a plain multi-word search still returns the closest bookmarks instead of nothing.

## Install

1. Download or clone this repository.
2. Open `chrome://extensions`, turn on Developer mode, and choose **Load unpacked**.
3. Pick this folder, then pin the extension.

## Requirements

- Google Chrome or a Chromium-based browser with extension support.
- A Gemini API key only if you want the AI search.

## Project structure

```
BookmarkMatch-Extension/
├── manifest.json        extension manifest (Manifest V3)
├── background.js        the search service worker
├── content.js           the card injected into Google Search
├── popup.html/css/js    the toolbar popup
├── styles.css           the card styles, loaded inside its Shadow DOM
└── icon16/32/48/128.png the extension icons
```

## Branches and releases

`main` is the only branch, and every change lands on it. The extension is loaded from the folder itself; there is no packaged build.

## License

No licence file is included in this repository yet.

<div align="center">

**brought to you by [Instinct](https://instinct.com)**

</div>
