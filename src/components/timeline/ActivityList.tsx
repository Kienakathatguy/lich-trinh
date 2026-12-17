import { googleMapsUrl } from '@/lib/geo/deepLinks';
import { Fragment } from 'react';
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  closestCenter,
  useDroppable,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import ActivityCard, { type Controls } from './ActivityCard';
import { type Activity } from '@/lib/types';
import { day, detectOverlaps, groupActivitiesByDay, moveDay, reorderWithinDay } from '@/lib/itinerary';
function Day({ date, children }: { date: string; children: React.ReactNode }) {
  const { setNodeRef } = useDroppable({ id: date });
  return (
    <section ref={setNodeRef} className="stack">
      {children}
    </section>
  );
}
export default function ActivityList({
  groups,
  rows,
  reorder,
  ...props
}: Controls & {
  groups: ReturnType<typeof groupActivitiesByDay>;
  rows: Activity[];
  reorder: (rows: Activity[], conflict: string) => void;
}) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const overlap = detectOverlaps(rows);
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{
        screenReaderInstructions: {
          draggable:
            'Nhấn phím cách để bắt đầu, phím mũi tên để di chuyển, phím cách để thả, Escape để hủy.',
        },
        announcements: {
          onDragStart: () => 'Đã chọn hoạt động',
          onDragOver: () => 'Đang di chuyển',
          onDragEnd: () => 'Đã thả hoạt động',
          onDragCancel: () => 'Đã hủy',
        },
      }}
      onDragEnd={({ active, over }) => {
        if (!over || over.id === active.id) return;
        const source = rows.find((a) => a.id === active.id),
          target = rows.find((a) => a.id === over.id);
        if (!source) return;
        const date = target ? day(target) : String(over.id);
        const group = groups.find((g) => g.date === date);
        if (!group) return;
        const items = [...group.activities];
        if (date !== day(source)) items.push(moveDay(source, date));
        const { reordered, hasTimeInversion } = reorderWithinDay(
          items,
          items.findIndex((a) => a.id === source.id),
          target ? items.indexOf(target) : items.length - 1,
        );
        reorder(
          [...rows.filter((a) => day(a) !== date && a.id !== source.id), ...reordered],
          hasTimeInversion ? date : '',
        );
      }}
    >
      {overlap.size > 0 && <p className="danger">Có hoạt động trùng giờ.</p>}
      {groups.map((g) => (
        <Day key={g.date} date={g.date}>
          <h2>{g.label}</h2>
          <SortableContext items={g.activities} strategy={verticalListSortingStrategy}>
            {g.activities.map((a, i) => (
              <Fragment key={a.id}>
                {i > 0 && a.travel_minutes_from_prev !== null && (
                  <a
                    className="leg"
                    target="_blank"
                    rel="noopener noreferrer"
                    href={googleMapsUrl(a, g.activities[i - 1])}
                  >
                    Khoảng {a.travel_minutes_from_prev} phút{' '}
                    {a.travel_distance_km !== null ? '(' + a.travel_distance_km + ' km)' : ''} · Chỉ
                    đường ↗
                  </a>
                )}
                <ActivityCard {...props} a={a} overlap={overlap.has(a.id)} />
              </Fragment>
            ))}
          </SortableContext>
          {!g.activities.length && <p>Chưa có hoạt động.</p>}
        </Day>
      ))}
    </DndContext>
  );
}
