import type { Activity } from '../types';
export function googleMapsUrl(a: Activity, from?: Activity) {
  if (a.lat !== null && a.lng !== null)
    return (
      'https://www.google.com/maps/dir/?api=1&destination=' +
      a.lat +
      ',' +
      a.lng +
      (from && from.lat !== null ? '&origin=' + from.lat + ',' + from.lng : '') +
      '&travelmode=' +
      (a.travel_mode === 'walking' ? 'walking' : 'driving')
    );
  return (
    'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent([a.location_name || a.title, a.address].join(' ').trim())
  );
}
