export default function DayTabs({
  groups,
  selected,
  choose,
}: {
  groups: { date: string; label: string }[];
  selected: string;
  choose: (day: string) => void;
}) {
  return (
    <nav className="row" aria-label="Chọn ngày">
      {[{ date: '', label: 'Tất cả' }, ...groups, { date: 'list', label: 'Danh sách chuẩn bị' }].map(
        (g) => (
          <button key={g.date} aria-pressed={selected === g.date} onClick={() => choose(g.date)}>
            {g.label}
          </button>
        ),
      )}
    </nav>
  );
}
