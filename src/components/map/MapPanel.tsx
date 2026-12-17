'use client';
import dynamic from 'next/dynamic';
export default dynamic(() => import('./ItineraryMap'), {
  ssr: false,
  loading: () => <p>Đang tải bản đồ…</p>,
});
