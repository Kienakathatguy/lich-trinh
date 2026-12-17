'use client';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import type { Activity, Plan } from '@/lib/types';
import { day } from '@/lib/itinerary';
type Props = { rows: Activity[]; plan: Plan; active: string; select: (id: string) => void };
export default function ItineraryMap({ rows, plan, active, select }: Props) {
  const ref = useRef<HTMLDivElement>(null),
    instance = useRef<L.Map | null>(null),
    markers = useRef(new Map<string, L.Marker>());
  const signature = JSON.stringify(rows.map((a) => [a.id, a.lat, a.lng, a.title, day(a)]));
  const callback = useRef(select);
  callback.current = select;
  useEffect(() => {
    const el = ref.current!,
      map = L.map(el, { zoomControl: false, scrollWheelZoom: false, attributionControl: false });
    L.control.zoom({ zoomInTitle: 'Phóng to', zoomOutTitle: 'Thu nhỏ' }).addTo(map);
    L.control.attribution({ prefix: false }).addTo(map);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      referrerPolicy: 'origin',
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    instance.current = map;
    const groups = new Map<string, L.LatLngTuple[]>();
    const pins = markers.current;
    let order = 0,
      previous = '';
    for (const [id, lat, lng, title, date] of JSON.parse(signature) as [
      string,
      number | null,
      number | null,
      string,
      string,
    ][]) {
      order = date === previous ? order + 1 : 1;
      previous = date;
      if (lat === null || lng === null) continue;
      const pos: L.LatLngTuple = [lat, lng];
      if (!groups.has(date)) groups.set(date, []);
      groups.get(date)!.push(pos);
      const marker = L.marker(pos, {
        title,
        icon: L.divIcon({ className: 'pin', html: String(order), iconSize: [30, 30] }),
      }).addTo(map);
      marker.on('click', () => callback.current(id));
      marker.on('mouseover', () => document.getElementById('stop-' + id)?.classList.add('highlight'));
      marker.on('mouseout', () => document.getElementById('stop-' + id)?.classList.remove('highlight'));
      pins.set(id, marker);
    }
    const paths = [...groups.values()];
    for (const path of paths)
      L.polyline(path, {
        color: getComputedStyle(el).getPropertyValue('--accent').trim(),
        weight: 3,
        dashArray: '6 6',
      }).addTo(map);
    function fit() {
      if (!el.clientWidth || !el.clientHeight) return;
      map.invalidateSize({ animate: false });
      if (paths.length)
        map.fitBounds(L.latLngBounds(paths.flat()), { padding: [45, 48], maxZoom: 15, animate: false });
      else
        map.setView(
          [plan.center_lat ?? 16.047, plan.center_lng ?? 108.206],
          plan.center_lat === null ? 5 : 12,
        );
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => {
      observer.disconnect();
      pins.clear();
      map.remove();
      instance.current = null;
    };
  }, [signature, plan.center_lat, plan.center_lng, plan.vibe]);
  useEffect(() => {
    for (const [id, pin] of markers.current) {
      pin.getElement()?.classList.toggle('active', id === active);
      if (id === active && ref.current?.clientWidth) instance.current?.panTo(pin.getLatLng());
    }
  }, [active, signature]);
  return <div ref={ref} className="map" aria-label="Bản đồ lịch trình" />;
}
