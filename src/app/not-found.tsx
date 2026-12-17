import Link from 'next/link';
export default function Missing() {
  return (
    <main className="wrap">
      <h1>Không tìm thấy kế hoạch</h1>
      <p>Liên kết đã hết hiệu lực hoặc bạn chưa có quyền truy cập.</p>
      <Link href="/">Về trang chủ</Link>
    </main>
  );
}
