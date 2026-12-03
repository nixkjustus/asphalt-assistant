import { useEffect, useRef, useState, useCallback } from 'react';

export interface AddressSuggestion {
  label: string;          // full single-line address
  street: string;         // house number + street (falls back to label)
  city: string;
  state: string;
  zip: string;
  lat?: number;
  lng?: number;
}

interface Props {
  /** current street value */
  value: string;
  /** called on every keystroke */
  onChange: (street: string) => void;
  /** called when the user taps a suggestion (fills street/city/state/zip/lat/lng) */
  onSelect?: (s: AddressSuggestion) => void;
  city?: string;
  state?: string;
  zip?: string;
  placeholder?: string;
  label?: string;
  required?: boolean;
  accentColor?: string;
  /** bias results toward this area (e.g. "Columbus, Ohio") */
  bias?: string;
}

const MIN_CHARS = 3;

/* ---------------- helpers: split a formatted address into parts ---------------- */

function splitAddress(parts: any, label: string) {
  parts = parts || {};
  // Nominatim address object uses house_number / road / city / town / state / postcode
  const street =
    parts.house_number && parts.road
      ? `${parts.house_number} ${parts.road}`
      : parts.road || parts.pedestrian || parts.footway || label.split(',')[0] || label;
  const city =
    parts.city || parts.town || parts.village || parts.hamlet || parts.municipality || parts.suburb || '';
  const stateRaw = parts.state || parts.region || '';
  const state = stateToAbbrev(stateRaw) || stateRaw;
  const zip = parts.postcode || '';
  return { street, city, state, zip };
}

const US_STATES: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO',
  connecticut: 'CT', delaware: 'DE', florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID',
  illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA',
  maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN',
  mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV',
  'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY',
  'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR',
  pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC', 'south dakota': 'SD',
  tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT', virginia: 'VA', washington: 'WA',
  'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
};

function stateToAbbrev(name: string): string {
  if (!name) return '';
  const key = name.trim().toLowerCase();
  if (key.length === 2) return key.toUpperCase();
  return US_STATES[key] || '';
}

export default function AddressAutocomplete({
  value,
  onChange,
  onSelect,
  city = '',
  state = '',
  zip = '',
  placeholder = 'Start typing an address…',
  label = 'Street Address',
  required = false,
  accentColor = '#C5A032',
  bias = 'Columbus, Ohio',
}: Props) {
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [note, setNote] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const cacheRef = useRef<Map<string, AddressSuggestion[]>>(new Map());
  const justSelectedRef = useRef(false);

  const search = useCallback(async (text: string) => {
    const q = text.trim();
    if (q.length < MIN_CHARS) {
      setSuggestions([]); setOpen(false); setLoading(false); setNote('');
      return;
    }
    const cacheKey = `${q}|${city}|${state}|${bias}`;
    const cached = cacheRef.current.get(cacheKey);
    if (cached) { setSuggestions(cached); setOpen(cached.length > 0); setNote(cached.length ? '' : 'No matches — you can still type the address manually.'); return; }

    setLoading(true);
    setNote('');
    try { abortRef.current?.abort(); } catch {}
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    const params = new URLSearchParams({ q, limit: '6' });
    if (bias) params.set('bias', bias);
    const endpoint = `/.netlify/functions/address-search?${params.toString()}`;
    const direct = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=6&countrycodes=us&q=${encodeURIComponent(q)}`;

    let rows: any[] = [];
    // 1) our own function first (works even when browser blocks third-party requests)
    try {
      const res = await fetch(endpoint, { signal: ctrl.signal });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.results)) rows = data.results;
      }
    } catch { /* ignore and fall back */ }

    // 2) direct fallback (used for the single-file/offline build and local dev)
    if (rows.length === 0) {
      try {
        const res = await fetch(direct, { signal: ctrl.signal, headers: { 'Accept-Language': 'en' } });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) rows = data;
        }
      } catch { /* offline or blocked */ }
    }

    let results: AddressSuggestion[] = rows
      .filter(r => r && (r.display_name || r.address))
      .map(r => {
        const parts = r.address || {};
        const label: string = r.display_name || '';
        const split = splitAddress(parts, label);
        return {
          label: label || [split.street, split.city, split.state, split.zip].filter(Boolean).join(', '),
          street: split.street,
          city: split.city || city,
          state: split.state || state,
          zip: split.zip || (r.postcode || ''),
          lat: r.lat ? parseFloat(r.lat) : undefined,
          lng: r.lon ? parseFloat(r.lon) : undefined,
        };
      })
      // drop country-only / state-only junk
      .filter(s => s.street && s.street.length > 2 && !/^(united states|ohio|us)$/i.test(s.street));

    // de-dupe by label
    const seen = new Set<string>();
    results = results.filter(s => {
      const k = s.label.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });

    cacheRef.current.set(cacheKey, results);
    setSuggestions(results);
    setOpen(results.length > 0);
    setLoading(false);
    if (results.length === 0) setNote('No address matches yet — keep typing or enter it manually.');
  }, [bias, city, state]);

  /* debounce typing */
  useEffect(() => {
    if (justSelectedRef.current) { justSelectedRef.current = false; return; }
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    const text = value;
    if (!text || text.trim().length < MIN_CHARS) {
      setSuggestions([]); setOpen(false); setNote(''); setLoading(false);
      return;
    }
    debounceRef.current = window.setTimeout(() => { void search(text); }, 450);
    return () => { if (debounceRef.current) window.clearTimeout(debounceRef.current); };
  }, [value, search]);

  /* close on outside click */
  useEffect(() => {
    const onDoc = (e: Event) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('touchstart', onDoc);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('touchstart', onDoc);
    };
  }, []);

  const pick = (s: AddressSuggestion) => {
    justSelectedRef.current = true;
    onChange(s.street || s.label);
    onSelect?.(s);
    setOpen(false);
    setSuggestions([]);
    setHighlight(-1);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || suggestions.length === 0) {
      if (e.key === 'Enter') e.stopPropagation();
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); setHighlight(h => (h + 1) % suggestions.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHighlight(h => (h <= 0 ? suggestions.length - 1 : h - 1)); }
    else if (e.key === 'Enter') {
      if (highlight >= 0 && suggestions[highlight]) { e.preventDefault(); pick(suggestions[highlight]); }
      else e.stopPropagation();
    } else if (e.key === 'Escape') { setOpen(false); }
  };

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <label className="block text-sm font-bold text-gray-700 mb-1">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <div style={{ position: 'relative' }}>
        <input
          type="text"
          value={value}
          onChange={e => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => { if (suggestions.length > 0) setOpen(true); }}
          placeholder={placeholder}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          className="w-full px-3 py-2 pr-9 border rounded-lg focus:ring-2 outline-none"
          style={{ boxShadow: open ? `0 0 0 2px ${accentColor}` : undefined }}
        />
        <span
          style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 13, color: '#9ca3af', pointerEvents: 'none' }}
          aria-hidden
        >
          {loading ? '⏳' : (value.trim().length >= MIN_CHARS ? '📍' : '')}
        </span>
      </div>

      {open && suggestions.length > 0 && (
        <ul
          role="listbox"
          style={{
            position: 'absolute', zIndex: 60, left: 0, right: 0, marginTop: 4,
            background: '#fff', border: '1px solid #d1d5db', borderRadius: 12,
            boxShadow: '0 12px 28px rgba(0,0,0,0.18)', maxHeight: 264, overflowY: 'auto', padding: 4,
          }}
        >
          {suggestions.map((s, i) => (
            <li
              key={s.label + i}
              role="option"
              aria-selected={i === highlight}
              onMouseDown={e => { e.preventDefault(); pick(s); }}
              onTouchEnd={e => { e.preventDefault(); pick(s); }}
              onMouseEnter={() => setHighlight(i)}
              style={{
                padding: '9px 10px', borderRadius: 8, cursor: 'pointer', display: 'flex', gap: 8,
                background: i === highlight ? '#fef3c7' : 'transparent',
                borderBottom: i < suggestions.length - 1 ? '1px solid #f3f4f6' : 'none',
              }}
            >
              <span style={{ fontSize: 14, lineHeight: '18px' }}>📍</span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {s.street || s.label}
                </span>
                <span style={{ display: 'block', fontSize: 11, color: '#6b7280', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {[s.city, s.state, s.zip].filter(Boolean).join(', ')}
                </span>
              </span>
            </li>
          ))}
          <li style={{ padding: '6px 10px', fontSize: 10, color: '#9ca3af', textAlign: 'right' }}>Address data © OpenStreetMap</li>
        </ul>
      )}

      {!open && note && value.trim().length >= MIN_CHARS && (
        <p className="text-[10px] text-gray-500 mt-1">{note}</p>
      )}
    </div>
  );
}
