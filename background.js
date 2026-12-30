"use strict";

const DEFAULT_AI_MODEL = "gemini-2.5-flash";
const SUPPORTED_AI_MODELS = ["gemini-2.5-flash", "gemini-2.5-flash-lite"];
const CACHE_PREFIX = "bm_search_cache:";
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_AI_CANDIDATES = 1000;
const MAX_AI_RELATED = 600;
const MAX_AI_RECENT = 400;
const MIN_TERM_LENGTH = 2;

const STOP_WORDS = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "on", "at", "for", "with", "from",
  "by", "as", "is", "are", "was", "were", "be", "been", "being", "it", "its", "this",
  "that", "these", "those", "my", "me", "you", "your", "i", "we", "our", "they", "he",
  "she", "his", "her", "them", "how", "what", "when", "where", "who", "why", "which",
  "do", "does", "did", "can", "could", "should", "would", "will", "about", "into",
  "over", "under", "after", "before", "between", "than", "then", "best", "vs", "not",
  "no", "so", "if", "but", "also", "more", "most", "some", "any", "there", "here",
  "في", "من", "علي", "على", "عن", "الي", "الى", "و", "او", "هو", "هي", "مع", "ده",
  "دي", "اللي", "ايه", "كيف", "لماذا", "متي", "متى", "اين", "ما", "لا", "كل", "بعد",
  "قبل", "حول", "بين", "ثم", "قد", "كان", "كانت", "هذا", "هذه", "ذلك", "التي", "الذي",
  "افضل", "احسن", "عايز", "عاوز"
]);

function normalizeText(value) {
  return String(value === null || value === undefined ? "" : value)
    .toLowerCase()
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[\u0623\u0625\u0622]/g, "\u0627")
    .replace(/\u0629/g, "\u0647")
    .replace(/\u0649/g, "\u064A")
    .replace(/\s+/g, " ");
}

function flattenBookmarks(bookmarkNodes, folderParts = [], result = []) {
  for (const node of bookmarkNodes) {
    if (node.url) {
      if (!/^https?:/i.test(node.url)) continue;
      let hostname = "";
      try {
        hostname = new URL(node.url).hostname.replace(/^www\./, "");
      } catch (error) {
        hostname = "";
      }
      result.push({
        id: result.length + 1,
        title: (node.title || "").trim().slice(0, 150),
        url: node.url,
        hostname,
        folderPath: folderParts.join(" / "),
        dateAdded: node.dateAdded || 0
      });
    }
    if (node.children) {
      const title = (node.title || "").trim();
      const nextParts = title ? folderParts.concat(title) : folderParts;
      flattenBookmarks(node.children, nextParts, result);
    }
  }
  return result;
}

function parseQuery(rawQuery) {
  const normalized = normalizeText(rawQuery);
  const exactPhrases = [];
  const withoutPhrases = normalized.replace(/"([^"]+)"/g, (match, phrase) => {
    const cleaned = phrase.trim();
    if (cleaned) exactPhrases.push(cleaned);
    return " ";
  });

  const include = [];
  const exclude = [];
  const orGroups = [];

  for (const token of withoutPhrases.split(/\s+/)) {
    if (!token) continue;
    if (token.startsWith("!")) {
      const term = token.slice(1);
      if (term) exclude.push(term);
      continue;
    }
    if (token.includes("|")) {
      const terms = token.split("|").map((term) => term.trim()).filter(Boolean);
      if (terms.length) orGroups.push(terms);
      continue;
    }
    include.push(token);
  }

  return {
    exactPhrases,
    include,
    exclude,
    orGroups,
    hasOperators: /["!|]/.test(normalized),
    terms: include.concat(orGroups.reduce((all, group) => all.concat(group), []))
  };
}

function buildHaystack(bookmark) {
  const title = normalizeText(bookmark.title);
  const hostname = normalizeText(bookmark.hostname);
  const folderPath = normalizeText(bookmark.folderPath);
  const url = normalizeText(bookmark.url);
  return {
    title,
    hostname,
    folderPath,
    url,
    all: title + " " + hostname + " " + folderPath + " " + url
  };
}

function matchesStrict(bookmark, parsed) {
  const hay = buildHaystack(bookmark);
  for (const phrase of parsed.exactPhrases) {
    if (!hay.all.includes(phrase)) return false;
  }
  for (const term of parsed.exclude) {
    if (hay.all.includes(term)) return false;
  }
  for (const group of parsed.orGroups) {
    if (!group.some((term) => hay.all.includes(term))) return false;
  }
  for (const term of parsed.include) {
    if (!hay.all.includes(term)) return false;
  }
  return true;
}

function scoreBookmark(bookmark, parsed) {
  const hay = buildHaystack(bookmark);
  let score = 0;
  for (const phrase of parsed.exactPhrases) {
    if (hay.title.includes(phrase)) score += 50;
  }
  for (const term of parsed.terms) {
    if (hay.title.includes(term)) score += term.length * 4;
    if (hay.hostname.includes(term)) score += term.length * 3;
    if (hay.folderPath.includes(term)) score += term.length * 2;
    if (hay.url.includes(term)) score += term.length;
  }
  return score;
}

function meaningfulTerms(parsed) {
  const terms = [];
  for (const term of parsed.terms) {
    if (term.length < MIN_TERM_LENGTH) continue;
    if (STOP_WORDS.has(term)) continue;
    if (!terms.includes(term)) terms.push(term);
  }
  return terms;
}

function fallbackSearch(bookmarks, parsed, maxMatches) {
  const terms = meaningfulTerms(parsed);
  if (!terms.length) return [];

  const scored = [];
  for (const bookmark of bookmarks) {
    const hay = buildHaystack(bookmark);
    let distinct = 0;
    let score = 0;
    for (const term of terms) {
      let hit = 0;
      if (hay.title.includes(term)) hit += term.length * 4 + 20;
      if (hay.hostname.includes(term)) hit += term.length * 3;
      if (hay.folderPath.includes(term)) hit += term.length * 2;
      if (hay.url.includes(term)) hit += term.length;
      if (hit > 0) {
        distinct += 1;
        score += hit;
      }
    }
    if (distinct > 0) scored.push({ bookmark, score, distinct });
  }

  scored.sort((a, b) => b.distinct - a.distinct || b.score - a.score);
  return scored.slice(0, maxMatches).map((entry) => entry.bookmark);
}

function localSearch(bookmarks, userQuery, maxMatches) {
  const parsed = parseQuery(userQuery);
  const strictMatches = bookmarks.filter((bookmark) => matchesStrict(bookmark, parsed));
  const multiWord = parsed.terms.length > 1;

  if (!strictMatches.length && !parsed.hasOperators && multiWord) {
    return fallbackSearch(bookmarks, parsed, maxMatches);
  }

  return strictMatches
    .map((bookmark) => ({ bookmark, score: scoreBookmark(bookmark, parsed) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, maxMatches)
    .map((entry) => entry.bookmark);
}

function pickAiCandidates(bookmarks, userQuery) {
  if (bookmarks.length <= MAX_AI_CANDIDATES) return bookmarks;

  const related = localSearch(bookmarks, userQuery, MAX_AI_RELATED);
  const recent = bookmarks
    .slice()
    .sort((a, b) => (b.dateAdded || 0) - (a.dateAdded || 0))
    .slice(0, MAX_AI_RECENT);

  const seen = new Set();
  const picked = [];
  for (const bookmark of related.concat(recent)) {
    if (seen.has(bookmark.id)) continue;
    seen.add(bookmark.id);
    picked.push(bookmark);
    if (picked.length >= MAX_AI_CANDIDATES) break;
  }
  return picked;
}

function resolveAiModel(value) {
  return SUPPORTED_AI_MODELS.includes(value) ? value : DEFAULT_AI_MODEL;
}

function cacheKeyFor(mode, aiModel, maxMatches, query) {
  return CACHE_PREFIX + mode + ":" + aiModel + ":" + maxMatches + ":" + normalizeText(query);
}

async function readCache(key) {
  try {
    const stored = await chrome.storage.session.get(key);
    const entry = stored ? stored[key] : null;
    if (!entry || typeof entry.timestamp !== "number") return null;
    if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
      await chrome.storage.session.remove(key);
      return null;
    }
    return entry.value || null;
  } catch (error) {
    return null;
  }
}

async function writeCache(key, value) {
  try {
    await chrome.storage.session.set({ [key]: { timestamp: Date.now(), value } });
  } catch (error) {
    /* session cache is best effort */
  }
}

async function clearSearchCache() {
  try {
    const all = await chrome.storage.session.get(null);
    const keys = Object.keys(all || {}).filter((key) => key.startsWith(CACHE_PREFIX));
    if (keys.length) await chrome.storage.session.remove(keys);
  } catch (error) {
    /* ignore cache clear failures */
  }
}

async function aiSearch(candidates, allBookmarks, userQuery, maxMatches, apiKey, aiModel) {
  const lines = candidates
    .map((bookmark) => bookmark.id + " | " + bookmark.title + " | " + bookmark.hostname + " | " + bookmark.folderPath)
    .join("\n");

  const prompt = [
    "You help a user find saved bookmarks that match a Google search query.",
    "Search query: " + userQuery,
    "Pick at most " + maxMatches + " bookmarks from the list that best match the query.",
    'Answer with JSON only: {"ids":[...]} using ids from the list. If nothing matches, answer {"ids":[]}.',
    "Bookmarks (id | title | hostname | folder):",
    lines
  ].join("\n");

  let response;
  try {
    response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(aiModel) + ":generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
            responseSchema: {
              type: "OBJECT",
              properties: {
                ids: {
                  type: "ARRAY",
                  items: { type: "INTEGER" }
                }
              },
              required: ["ids"]
            }
          }
        })
      }
    );
  } catch (error) {
    return {
      error: "Network error: " + error.message,
      fallbackBookmarks: localSearch(allBookmarks, userQuery, maxMatches)
    };
  }

  if (!response.ok) {
    let detail = "";
    try {
      const errorBody = await response.json();
      detail = errorBody && errorBody.error ? errorBody.error.message : "";
    } catch (error) {
      detail = "";
    }
    return {
      error: "Gemini returned " + response.status + (detail ? ": " + detail : ""),
      fallbackBookmarks: localSearch(allBookmarks, userQuery, maxMatches)
    };
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch (error) {
    return {
      error: "Gemini returned an unreadable response.",
      fallbackBookmarks: localSearch(allBookmarks, userQuery, maxMatches)
    };
  }

  const candidate = payload && payload.candidates ? payload.candidates[0] : null;
  const text = candidate && candidate.content && candidate.content.parts ? candidate.content.parts[0].text : "";
  if (!text) {
    return {
      error: "Gemini returned no answer.",
      fallbackBookmarks: localSearch(allBookmarks, userQuery, maxMatches)
    };
  }

  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return {
      error: "Could not read the AI answer.",
      fallbackBookmarks: localSearch(allBookmarks, userQuery, maxMatches)
    };
  }

  const ids = parsed && Array.isArray(parsed.ids) ? parsed.ids : [];
  const byId = new Map(candidates.map((bookmark) => [bookmark.id, bookmark]));
  const picked = [];
  const used = new Set();

  for (const rawId of ids) {
    const id = Number(rawId);
    if (!Number.isInteger(id) || used.has(id)) continue;
    const bookmark = byId.get(id);
    if (!bookmark) continue;
    used.add(id);
    picked.push(bookmark);
    if (picked.length >= maxMatches) break;
  }

  return { bookmarks: picked };
}

async function handleSearch(request) {
  const query = String(request.query || "").trim();
  if (!query) return { bookmarks: [], usedAI: false };

  const settings = await chrome.storage.local.get(["apiKey", "maxMatches", "aiModel"]);
  const apiKey = String(settings.apiKey || "").trim();
  const maxMatches = Math.min(10, Math.max(1, parseInt(settings.maxMatches, 10) || 5));
  const aiModel = resolveAiModel(settings.aiModel);
  const mode = apiKey ? "ai" : "local";
  const cacheKey = cacheKeyFor(mode, aiModel, maxMatches, query);

  const cached = await readCache(cacheKey);
  if (cached) return cached;

  const tree = await chrome.bookmarks.getTree();
  const bookmarks = flattenBookmarks(tree);

  let result;
  if (!apiKey) {
    result = { bookmarks: localSearch(bookmarks, query, maxMatches), usedAI: false };
  } else {
    const candidates = pickAiCandidates(bookmarks, query);
    const aiResult = await aiSearch(candidates, bookmarks, query, maxMatches, apiKey, aiModel);
    if (aiResult.error) {
      result = {
        bookmarks: [],
        usedAI: true,
        error: aiResult.error,
        fallbackBookmarks: aiResult.fallbackBookmarks || []
      };
    } else {
      result = { bookmarks: aiResult.bookmarks || [], usedAI: true };
    }
  }

  if (!result.error) await writeCache(cacheKey, result);
  return result;
}

async function testApiKey(request) {
  const apiKey = String(request.apiKey || "").trim();
  const aiModel = resolveAiModel(request.aiModel);
  if (!apiKey) return { ok: false, error: "Enter an API key first." };

  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(aiModel),
      { headers: { "x-goog-api-key": apiKey } }
    );
    if (response.ok) return { ok: true };

    let detail = "";
    try {
      const body = await response.json();
      detail = body && body.error ? body.error.message : "";
    } catch (error) {
      detail = "";
    }
    return { ok: false, error: detail || "The key was rejected (" + response.status + ")." };
  } catch (error) {
    return { ok: false, error: "Network error: " + error.message };
  }
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (!request || typeof request.action !== "string") return false;

  if (request.action === "search_bookmarks") {
    handleSearch(request)
      .then((result) => sendResponse(result))
      .catch((error) => sendResponse({ bookmarks: [], usedAI: false, error: error.message }));
    return true;
  }

  if (request.action === "test_api_key") {
    testApiKey(request)
      .then((result) => sendResponse(result))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  return false;
});

["onCreated", "onRemoved", "onChanged", "onMoved"].forEach((eventName) => {
  const event = chrome.bookmarks[eventName];
  if (event && typeof event.addListener === "function") {
    event.addListener(() => {
      clearSearchCache();
    });
  }
});
