// Address suggestions search (server-side proxy to OpenStreetMap Nominatim).
// Used by the Street Address box in the app so suggestions still appear even when a
// phone/browser blocks third-party requests. Free, no API key required.
// Includes a small in-memory cache + de-dupe so we respect Nominatim's usage policy.

const UA = 'AsphaltAssistant/1.0 (business app address search; contact: justusasphalt@gmail.com)';
const CACHE = new Map(); // key -> { ts, results }
const CACHE_TTL = 1000 * 60 * 60 * 6; // 6 hours
const MAX_CACHE = 400;
let lastUpstream = 0;
const MIN_GAP = 250; // ms between upstream calls for this instance

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=300',
    },
  });
}

function trimCache() {
  if (CACHE.size <= MAX_CACHE) return;
  const entries = [...CACHE.entries()].sort((a, b) => a[1].ts - b[1].ts);
  for (const [k] of entries.slice(0, CACHE.size - MAX_CACHE)) CACHE.delete(k);
}

export default async (req) => {
  if (req.method === 'OPTIONS') return json({ ok: true });
  if (req.method !== 'GET') return json({ results: [], error: 'Method Not Allowed' }, 405);

  const url = new URL(req.url);
  const q = (url.searchParams.get('q') || '').trim();
  const bias = (url.searchParams.get('bias') || '').trim();
  const limit = Math.min(8, Math.max(1, parseInt(url.searchParams.get('limit') || '6', 10) || 6));
  const near = (url.searchParams.get('near') || '').trim(); // optional "lat,lng"

  if (q.length < 3) return json({ results: [] });

  const key = `${q.toLowerCase()}|${bias}|${limit}|${near}`;
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.ts < CACHE_TTL) return json({ results: hit.results, cached: true });

  // be a good citizen: gentle spacing between upstream requests
  const wait = Math.max(0, MIN_GAP - (Date.now() - lastUpstream));
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  lastUpstream = Date.now();

  const params = new URLSearchParams({
    format: 'json',
    addressdetails: '1',
    limit: String(limit),
    countrycodes: 'us',
  });

  // If the query has no , letter the search to the company's area
  if (bias && !q.includes(',')) params.set('q', `${q}, ${bias}`);
  else params.set('q', q);

  // A viewbox around the current customer/job location gives better street-level matches
  if (near && /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(near)) {
    const [lat, lng] = near.split(',').map(Number);
    const d = 0.25;
    params.set('viewbox', `${lng - d},${lat + d},${lng + d},${lat - d}`);
    params.set('bounded', '0');
  }

  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      headers: { 'User-Agent': UA, 'Accept-Language': 'en', Accept: 'application/json' },
    });
    if (!res.ok) {
      return json({ results: [], error: `Search provider returned ${res.status}` }, 200);
    }
    const raw = await res.json();
    const results = (Array.isArray(raw) ? raw : []).map(r => ({
      display_name: r.display_name || '',
      address: r.address || {},
      lat: r.lat,
      lon: r.lon,
      postcode: r.address?.postcode || '',
      type: r.type || '',
      class: r.class || '',
    }));

    CACHE.set(key, { ts: Date.now(), results });
    trimCache();
    return json({ results });
  } catch (err) {
    return json({ results: [], error: err?.message || 'Address search failed' }, 200);
  }
};

export const config = { path: '/.netlify/functions/address-search' };
