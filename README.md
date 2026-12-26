<div align="center">

<img src="icon128.png" alt="BookmarkMatch icon" width="96" height="96">

# BookmarkMatch

**Your saved bookmarks, surfaced right inside your search results.**

![Platform](https://img.shields.io/badge/platform-Chrome%20extension-blue)
![Version](https://img.shields.io/badge/version-3.2-orange)

</div>

BookmarkMatch is a Chrome extension that acts as a second brain for your saved links. Whenever you search for a topic, it searches your Chrome bookmarks and shows the relevant matches at the top of the results. It works out of the box with a Boolean local search engine, and an optional free Gemini API key adds semantic matching on top.

<div align="center">

<img src="screenshot.png" alt="BookmarkMatch on a search results page" width="760">

</div>

## Features

| Feature | What it does |
| --- | --- |
| **Local search, no API** | Works offline with a strict Boolean engine for power users. |
| **AI semantic search, optional** | Link a Gemini API key and the search matches intent, not just words. |
| **Non-intrusive** | Blends into the search page, supports light and dark mode, and stays hidden when nothing matches. |
| **Privacy first** | Bookmarks never leave the browser unless you turn the AI key on. |
| **Customisable** | Turn the extension on or off and choose how many matches to show, from the popup. |

## Search syntax

The local engine takes operators straight from your search box:

| Operator | Meaning |
| --- | --- |
| `Space` | AND: both keywords appear in the title or URL. |
| `" "` | Exact phrase, in that order. |
| `!` | NOT: excludes bookmarks containing the next word. |
| `\|` | OR: either word matches. |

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
├── content.js           the panel injected into search results
├── popup.html/css/js    the toolbar popup
├── styles.css           the injected panel styles
└── icon16/32/48/128.png the extension icons
```

## Branches and releases

`main` is the only branch, and every change lands on it. The extension is loaded from the folder itself; there is no packaged build.

## License

No licence file is included in this repository yet.

<div align="center">

**brought to you by [Instinct](https://instinct.com)**

</div>
