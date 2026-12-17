'use client';
import { useEffect, useState } from 'react';
import { type GeoPlace, type Plan, place } from '@/lib/types';
export default function PlaceSearch({
  initial,
  plan,
  pick,
  name,
}: {
  initial: string;
  plan?: Plan;
  pick: (p: GeoPlace | null) => void;
  name: string;
}) {
  const [value, set] = useState(initial),
    [query, search] = useState(''),
    [results, show] = useState<GeoPlace[]>([]);
  const lat = plan?.center_lat,
    lng = plan?.center_lng;
  useEffect(() => {
    if (query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({ q: query, mode: 'suggest' });
      if (lat != null && lng != null) {
        params.set('lat', String(lat));
        params.set('lng', String(lng));
      }
      try {
        const response = await fetch('/api/geo/search?' + params, { signal: controller.signal });
        if (response.ok && !controller.signal.aborted) show(place.array().parse(await response.json()));
      } catch {
        /* Manual input remains available. */
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, lat, lng]);
  return (
    <div>
      <label>
        {name === 'destination' ? 'Điểm đến' : 'Địa điểm'}
        <input
          autoComplete="off"
          name={name}
          value={value}
          placeholder="Nhập tên địa điểm"
          maxLength={240}
          onChange={(e) => {
            set(e.target.value);
            pick(null);
            show([]);
            search(e.target.value.trim());
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              show([]);
              search('');
            }
          }}
        />
      </label>
      {results.map((p, i) => (
        <button
          className="suggestion"
          key={i}
          type="button"
          onClick={() => {
            set(p.name);
            pick(p);
            search('');
            show([]);
          }}
        >
          {p.name} · {p.address}
        </button>
      ))}
    </div>
  );
}
