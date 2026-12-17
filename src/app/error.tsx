'use client';
export default function ErrorView({ reset }: { reset: () => void }) {
  return (
    <main className="wrap">
      <h1>Không tải được dữ liệu</h1>
      <button onClick={reset}>Thử lại</button>
    </main>
  );
}
