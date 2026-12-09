// Watchlist parser & catalog resolver for Letterboxd watchlist.csv exports
// and plain-text pasted movie lists.

import { normalizeTitleKey } from './vectorStore.js';

// Parses a single RFC-4180 CSV line (handles quoted fields with commas/quotes).
function parseCsvLine(line) {
  const fields = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur.trim());
  return fields;
}

// Extracts { title, year } entries from Letterboxd CSV or plain text.
export function parseWatchlistEntries(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return [];
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  // Detect CSV header (e.g. Letterboxd: "Date,Name,Year,Letterboxd URI" or "Title,Year").
  const headerFields = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const nameCol = headerFields.findIndex((h) => h === 'name' || h === 'title' || h === 'movie');
  const yearCol = headerFields.findIndex((h) => h === 'year' || h === 'release year');

  if (nameCol !== -1 && headerFields.length >= 2) {
    const entries = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const title = cols[nameCol]?.trim();
      if (!title) continue;
      const rawYear = yearCol !== -1 ? Number(cols[yearCol]) : null;
      const year = Number.isFinite(rawYear) && rawYear > 1880 ? rawYear : null;
      entries.push({ title, year });
    }
    return entries;
  }

  // Plain-text list: one per line (or comma-separated single line if > 1 commas and 1 line).
  const rawItems =
    lines.length === 1 && lines[0].includes(',') && !/\(\d{4}\)$/.test(lines[0])
      ? lines[0].split(',').map((s) => s.trim()).filter(Boolean)
      : lines;

  return rawItems
    .map((item) => {
      // Strip leading bullets / numbering like "1. ", "- ", "* ", "• "
      let cleaned = item.replace(/^(\d+[.)]\s*|[-*•]\s+)/, '').trim();
      if (!cleaned) return null;
      let year = null;
      const parenYear = cleaned.match(/\((\d{4})\)\s*$/);
      if (parenYear) {
        year = Number(parenYear[1]);
        cleaned = cleaned.slice(0, parenYear.index).trim();
      } else {
        const dashYear = cleaned.match(/\s[-–—]\s(\d{4})\s*$/);
        if (dashYear) {
          year = Number(dashYear[1]);
          cleaned = cleaned.slice(0, dashYear.index).trim();
        }
      }
      return cleaned ? { title: cleaned, year } : null;
    })
    .filter(Boolean);
}

// Bounded Levenshtein distance for typo tolerance during title resolution.
function levenshtein(a, b, maxDist = 2) {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const prev = new Array(b.length + 1);
  const curr = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function fuzzyResolveTitle(store, title, year) {
  const key = normalizeTitleKey(title);
  if (key.length < 4) return null;
  const maxDist = key.length >= 10 ? 2 : 1;

  let bestId = null;
  let bestDist = maxDist + 1;

  for (const [catalogKey, indices] of store.titleToIndices) {
    const dist = levenshtein(key, catalogKey, maxDist);
    if (dist < bestDist) {
      let chosen = indices[0];
      if (year) {
        const yearMatch = indices.find(
          (idx) => store.movies[idx].year && Math.abs(store.movies[idx].year - year) <= 1
        );
        if (yearMatch != null) chosen = yearMatch;
      }
      bestDist = dist;
      bestId = store.movies[chosen].id;
      if (dist === 1) break;
    }
  }
  return bestId;
}

export function resolveWatchlist(store, rawText) {
  const entries = parseWatchlistEntries(rawText);
  const seenIds = new Set();
  const matched = [];
  const unmatched = [];

  for (const entry of entries) {
    let id = store.resolveTitle(entry.title, entry.year);
    if (id == null) id = fuzzyResolveTitle(store, entry.title, entry.year);

    if (id != null) {
      if (!seenIds.has(id)) {
        seenIds.add(id);
        const movie = store.getMovieById(id);
        matched.push({
          id: movie.id,
          title: movie.title,
          year: movie.year,
          inputTitle: entry.title,
        });
      }
    } else {
      unmatched.push(entry.year ? `${entry.title} (${entry.year})` : entry.title);
    }
  }

  const total = entries.length;
  const matchRate = total > 0 ? Number((matched.length / total).toFixed(3)) : 0;

  return {
    matchedIds: [...seenIds],
    matched,
    unmatched,
    total,
    matchRate,
  };
}
