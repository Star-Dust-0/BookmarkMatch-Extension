(function () {
  "use strict";

  const HOST_ID = "bookmarkmatch-host";
  const INITIAL_ROWS = 3;
  const MAX_MOUNT_ATTEMPTS = 12;
  const RETRY_DELAY_MS = 250;
  const SVG_NS = "http://www.w3.org/2000/svg";

  const ICONS = {
    bookmark: "M17 3H7a2 2 0 0 0-2 2v16l7-4 7 4V5a2 2 0 0 0-2-2z",
    chevron: "M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z",
    close: "M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
    globe: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.93 6h-2.95a15.7 15.7 0 0 0-1.38-3.56A8.03 8.03 0 0 1 18.93 8zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82A13.4 13.4 0 0 1 12 4.04zM4.26 14a8.2 8.2 0 0 1 0-4h3.38a16.5 16.5 0 0 0 0 4H4.26zm.81 2h2.95c.32 1.25.78 2.45 1.38 3.56A8.03 8.03 0 0 1 5.07 16zm2.95-8H5.07a8.03 8.03 0 0 1 4.33-3.56A15.7 15.7 0 0 0 8.02 8zM12 19.96a13.4 13.4 0 0 1-1.91-3.96h3.82A13.4 13.4 0 0 1 12 19.96zM14.34 14H9.66a14.6 14.6 0 0 1 0-4h4.68a14.6 14.6 0 0 1 0 4zm.36 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8.03 8.03 0 0 1-4.33 3.56zM16.68 14a16.5 16.5 0 0 0 0-4h3.38a8.2 8.2 0 0 1 0 4h-3.38z"
  };

  const state = {
    query: "",
    placement: "auto",
    showEmptyState: false,
    expanded: false,
    collapsed: false,
    host: null,
    root: null,
    body: null,
    badge: null,
    count: null,
    observer: null,
    bookmarks: [],
    usedAI: false
  };

  chrome.storage.local.get(["isActive", "placement", "showEmptyState"], (settings) => {
    if (chrome.runtime.lastError) return;
    const config = settings || {};
    if (config.isActive === false) return;

    const params = new URLSearchParams(window.location.search);
    const query = (params.get("q") || "").trim();
    if (!query) return;
    if (params.get("tbm")) return;

    const udm = params.get("udm");
    if (udm && udm !== "14") return;

    const start = parseInt(params.get("start") || "0", 10);
    if (!Number.isNaN(start) && start > 0) return;

    state.query = query;
    state.placement = ["auto", "top", "sidebar"].indexOf(config.placement) !== -1 ? config.placement : "auto";
    state.showEmptyState = config.showEmptyState === true;
    startSearch();
  });

  function startSearch() {
    buildCard();
    renderLoading();

    chrome.runtime.sendMessage({ action: "search_bookmarks", query: state.query }, (response) => {
      if (chrome.runtime.lastError) {
        renderError(chrome.runtime.lastError.message || "The extension could not be reached.");
        return;
      }
      if (!response) {
        renderError("No answer from the extension.");
        return;
      }
      if (response.error) {
        state.bookmarks = Array.isArray(response.fallbackBookmarks) ? response.fallbackBookmarks : [];
        state.usedAI = true;
        renderError(response.error);
        return;
      }
      state.bookmarks = Array.isArray(response.bookmarks) ? response.bookmarks : [];
      state.usedAI = response.usedAI === true;
      renderResults();
    });
  }

  function createIcon(pathData, size) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", pathData);
    path.setAttribute("fill", "currentColor");
    svg.appendChild(path);
    return svg;
  }

  function createIconButton(pathData, label, extraClass) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "bm-icon-btn" + (extraClass ? " " + extraClass : "");
    button.setAttribute("aria-label", label);
    button.title = label;
    button.appendChild(createIcon(pathData, 18));
    return button;
  }

  function detectTheme() {
    const body = document.body;
    if (!body) return prefersDark() ? "dark" : "light";

    const raw = getComputedStyle(body).backgroundColor || "";
    const match = raw.match(/rgba?\(([^)]+)\)/);
    if (!match) return prefersDark() ? "dark" : "light";

    const parts = match[1].split(",").map((part) => parseFloat(part.trim()));
    const red = parts[0] || 0;
    const green = parts[1] || 0;
    const blue = parts[2] || 0;
    const alpha = parts.length > 3 ? parts[3] : 1;
    if (alpha === 0) return prefersDark() ? "dark" : "light";

    const luminance = (0.299 * red + 0.587 * green + 0.114 * blue) / 255;
    return luminance < 0.5 ? "dark" : "light";
  }

  function prefersDark() {
    return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  }

  function detectDirection() {
    if (document.documentElement.getAttribute("dir") === "rtl") return "rtl";
    if (document.body && getComputedStyle(document.body).direction === "rtl") return "rtl";
    return "ltr";
  }

  function applyTheme() {
    if (!state.root) return;
    const theme = detectTheme();
    const direction = detectDirection();
    if (state.root.getAttribute("data-theme") !== theme) state.root.setAttribute("data-theme", theme);
    if (state.root.getAttribute("dir") !== direction) state.root.setAttribute("dir", direction);
  }

  function buildCard() {
    const existing = document.getElementById(HOST_ID);
    if (existing) existing.remove();

    const host = document.createElement("div");
    host.id = HOST_ID;

    const shadow = host.attachShadow({ mode: "open" });
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = chrome.runtime.getURL("styles.css");
    shadow.appendChild(link);

    const root = document.createElement("div");
    root.className = "bm-card";
    root.setAttribute("data-theme", detectTheme());
    root.setAttribute("dir", detectDirection());

    const header = document.createElement("div");
    header.className = "bm-header";

    const heading = document.createElement("div");
    heading.className = "bm-heading";

    const icon = createIcon(ICONS.bookmark, 16);
    icon.classList.add("bm-heading-icon");

    const title = document.createElement("span");
    title.className = "bm-heading-text";
    title.textContent = "From your bookmarks";

    const badge = document.createElement("span");
    badge.className = "bm-badge";
    badge.textContent = "Local";

    const count = document.createElement("span");
    count.className = "bm-count";

    heading.appendChild(icon);
    heading.appendChild(title);
    heading.appendChild(badge);
    heading.appendChild(count);

    const actions = document.createElement("div");
    actions.className = "bm-actions";
    const toggleButton = createIconButton(ICONS.chevron, "Collapse", "bm-toggle");
    const dismissButton = createIconButton(ICONS.close, "Dismiss", "bm-dismiss");
    actions.appendChild(toggleButton);
    actions.appendChild(dismissButton);

    header.appendChild(heading);
    header.appendChild(actions);

    const body = document.createElement("div");
    body.className = "bm-body";

    root.appendChild(header);
    root.appendChild(body);
    shadow.appendChild(root);

    state.host = host;
    state.root = root;
    state.body = body;
    state.badge = badge;
    state.count = count;

    toggleButton.addEventListener("click", () => {
      state.collapsed = !state.collapsed;
      root.classList.toggle("bm-collapsed", state.collapsed);
      toggleButton.classList.toggle("bm-rotated", state.collapsed);
      const label = state.collapsed ? "Expand" : "Collapse";
      toggleButton.setAttribute("aria-label", label);
      toggleButton.title = label;
    });

    dismissButton.addEventListener("click", () => {
      removeCard();
    });

    if (state.observer) state.observer.disconnect();
    state.observer = new MutationObserver(() => applyTheme());
    state.observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style", "dir"]
    });
    if (document.body) {
      state.observer.observe(document.body, { attributes: true, attributeFilter: ["class", "style", "dir"] });
    }

    insertHostWithRetry(host, 0);
  }

  function mountHost(host) {
    const rhs = document.querySelector("#rhs");
    const center = document.querySelector("#center_col");
    const wide = window.innerWidth >= 1120;

    if (state.placement === "top") {
      if (center) {
        const anchor = document.querySelector("#search") || document.querySelector("#rso");
        if (anchor && anchor.parentNode === center) center.insertBefore(host, anchor);
        else center.insertBefore(host, center.firstChild);
        return true;
      }
    } else if (rhs && (state.placement === "sidebar" || wide)) {
      rhs.insertBefore(host, rhs.firstChild);
      return true;
    }

    if (center) {
      const anchor = document.querySelector("#search") || document.querySelector("#rso");
      if (anchor && anchor.parentNode === center) center.insertBefore(host, anchor);
      else center.insertBefore(host, center.firstChild);
      return true;
    }

    if (rhs) {
      rhs.insertBefore(host, rhs.firstChild);
      return true;
    }

    const results = document.querySelector("#rcnt");
    if (results) {
      results.insertBefore(host, results.firstChild);
      return true;
    }

    return false;
  }

  function insertHostWithRetry(host, attempt) {
    if (mountHost(host)) return;
    if (attempt >= MAX_MOUNT_ATTEMPTS) return;
    window.setTimeout(() => {
      if (!host.isConnected) insertHostWithRetry(host, attempt + 1);
    }, RETRY_DELAY_MS);
  }

  function removeCard() {
    if (state.host) state.host.remove();
    if (state.observer) {
      state.observer.disconnect();
      state.observer = null;
    }
  }

  function renderLoading() {
    if (!state.body) return;
    state.body.replaceChildren();
    const wrap = document.createElement("div");
    wrap.className = "bm-skeleton";

    for (let index = 0; index < INITIAL_ROWS; index += 1) {
      const row = document.createElement("div");
      row.className = "bm-skeleton-row";

      const circle = document.createElement("span");
      circle.className = "bm-skeleton-circle";

      const stack = document.createElement("span");
      stack.className = "bm-skeleton-stack";

      const wide = document.createElement("span");
      wide.className = "bm-skeleton-bar bm-skeleton-bar-wide";

      const narrow = document.createElement("span");
      narrow.className = "bm-skeleton-bar bm-skeleton-bar-narrow";

      stack.appendChild(wide);
      stack.appendChild(narrow);
      row.appendChild(circle);
      row.appendChild(stack);
      wrap.appendChild(row);
    }

    state.body.appendChild(wrap);
  }

  function createRow(bookmark) {
    let parsedUrl = null;
    try {
      parsedUrl = new URL(bookmark.url);
    } catch (error) {
      return null;
    }
    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") return null;

    const row = document.createElement("a");
    row.className = "bm-row";
    row.href = parsedUrl.href;
    row.target = "_blank";
    row.rel = "noopener noreferrer";

    const favicon = document.createElement("span");
    favicon.className = "bm-favicon";

    const image = document.createElement("img");
    image.width = 16;
    image.height = 16;
    image.alt = "";
    image.loading = "lazy";
    image.src = chrome.runtime.getURL("/_favicon/?pageUrl=" + encodeURIComponent(bookmark.url) + "&size=32");
    image.addEventListener(
      "error",
      () => {
        favicon.replaceChildren(createIcon(ICONS.globe, 14));
      },
      { once: true }
    );
    favicon.appendChild(image);

    const text = document.createElement("span");
    text.className = "bm-text";

    const title = document.createElement("span");
    title.className = "bm-row-title";
    title.textContent = bookmark.title || bookmark.hostname || bookmark.url;

    const meta = document.createElement("span");
    meta.className = "bm-meta";
    const hostname = bookmark.hostname || parsedUrl.hostname.replace(/^www\./, "");
    const folderPath = (bookmark.folderPath || "").trim();
    meta.textContent = folderPath ? hostname + " \u00b7 " + folderPath : hostname;

    text.appendChild(title);
    text.appendChild(meta);

    row.appendChild(favicon);
    row.appendChild(text);
    return row;
  }

  function renderResults() {
    if (!state.body) return;
    const bookmarks = state.bookmarks;

    if (!bookmarks.length && !state.showEmptyState) {
      removeCard();
      return;
    }

    state.badge.textContent = state.usedAI ? "AI" : "Local";
    state.count.textContent = bookmarks.length ? String(bookmarks.length) : "";
    state.body.replaceChildren();

    if (!bookmarks.length) {
      const empty = document.createElement("div");
      empty.className = "bm-note";
      empty.textContent = "No bookmarks matched this search.";
      state.body.appendChild(empty);
      return;
    }

    const visible = state.expanded ? bookmarks : bookmarks.slice(0, INITIAL_ROWS);
    for (const bookmark of visible) {
      const row = createRow(bookmark);
      if (row) state.body.appendChild(row);
    }

    if (bookmarks.length > INITIAL_ROWS) {
      const more = document.createElement("button");
      more.type = "button";
      more.className = "bm-more";
      const hidden = bookmarks.length - INITIAL_ROWS;
      more.textContent = state.expanded ? "Show less" : "Show " + hidden + " more";
      more.addEventListener("click", () => {
        state.expanded = !state.expanded;
        renderResults();
      });
      state.body.appendChild(more);
    }
  }

  function renderError(message) {
    if (!state.body) return;

    if (!state.bookmarks.length && !state.showEmptyState) {
      removeCard();
      return;
    }

    state.badge.textContent = "AI";
    state.count.textContent = "";
    state.body.replaceChildren();

    const note = document.createElement("div");
    note.className = "bm-note bm-note-error";
    note.textContent = "AI search failed: " + message;
    state.body.appendChild(note);

    if (!state.bookmarks.length) return;

    const hint = document.createElement("div");
    hint.className = "bm-note";
    hint.textContent = "Showing local matches instead.";
    state.body.appendChild(hint);

    for (const bookmark of state.bookmarks.slice(0, INITIAL_ROWS)) {
      const row = createRow(bookmark);
      if (row) state.body.appendChild(row);
    }
  }
})();
