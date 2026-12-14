import { BellRing } from 'lucide-react';
import type { ItemCategory, ItineraryItem } from '../types';
import { categoryLabel, formatDayHeading, formatTime, getDateKey } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface BubblesHomeViewProps {
  selectedDay: string; // YYYY-MM-DD or 'all'
  todayKey: string;
  dayItems: ItineraryItem[];
  tripItems: ItineraryItem[];
  activeAlertCount: number;
  onOpenCategory: (category: ItemCategory) => void;
  onGoAlerts: () => void;
}

const BUBBLES: Array<{ category: ItemCategory; wide?: boolean }> = [
  { category: 'flight' },
  { category: 'accommodation' },
  { category: 'transportation' },
  { category: 'event' },
  { category: 'food', wide: true },
];

function itemMatchesDay(item: ItineraryItem, day: string): boolean {
  if (day === 'all') return true;
  const startDay = getDateKey(item.startTime);
  if (startDay === day) return true;
  // Multi-day stays (accommodation) stay active across nights between check-in and check-out
  if (item.category === 'accommodation' && item.endTime) {
    const endDay = getDateKey(item.endTime);
    if (startDay <= day && day <= endDay) return true;
  }
  return false;
}

function summarizeBubble(
  category: ItemCategory,
  itemsForDay: ItineraryItem[],
  itemsForTrip: ItineraryItem[]
): string {
  if (itemsForDay.length === 0) {
    if (itemsForTrip.length > 0) {
      return `${itemsForTrip.length} in full trip`;
    }
    return 'Nothing scheduled';
  }
  const first = itemsForDay[0];
  if (category === 'flight' && first.details?.originCode && first.details?.destinationCode) {
    return `${formatTime(first.startTime)} · ${first.details.originCode} → ${first.details.destinationCode}`;
  }
  const time = formatTime(first.startTime);
  return time ? `${time} · ${first.title}` : first.title;
}

export function BubblesHomeView({
  selectedDay,
  todayKey,
  dayItems,
  tripItems,
  activeAlertCount,
  onOpenCategory,
  onGoAlerts,
}: BubblesHomeViewProps) {
  const dayCaption =
    selectedDay === 'all'
      ? `Full trip · ${tripItems.length} scheduled`
      : selectedDay === todayKey
      ? `Today · ${formatDayHeading(selectedDay)}`
      : formatDayHeading(selectedDay);

  return (
    <>
      <div className="bubbles-intro">
        <span className="bubbles-day-caption">{dayCaption}</span>
        {activeAlertCount > 0 && (
          <button
            id="home-alerts-shortcut"
            className="bubbles-alert-pill"
            onClick={onGoAlerts}
          >
            <BellRing size={12} /> {activeAlertCount}{' '}
            {activeAlertCount === 1 ? 'alert' : 'alerts'}
          </button>
        )}
      </div>

      <div className="bubbles-grid" role="list" aria-label="Journey categories">
        {BUBBLES.map(({ category, wide }) => {
          const forDay = dayItems
            .filter((i) => i.category === category && itemMatchesDay(i, selectedDay))
            .sort((a, b) => a.startTime.localeCompare(b.startTime));
          const forTrip = tripItems.filter((i) => i.category === category);
          const count = selectedDay === 'all' ? forTrip.length : forDay.length;
          const preview = summarizeBubble(category, forDay, forTrip);

          return (
            <button
              key={category}
              id={`bubble-${category}`}
              role="listitem"
              className={`bubble-card ${wide ? 'wide' : ''} ${count === 0 ? 'empty-day' : ''}`}
              onClick={() => onOpenCategory(category)}
            >
              <span className={`bubble-count ${count > 0 ? 'has-items' : ''}`}>
                {count}
              </span>
              <span className={`bubble-orb ${category}`}>
                <CategoryIcon category={category} size={26} />
              </span>
              <span className="bubble-text">
                <span className="bubble-name">{categoryLabel(category)}</span>
                <span className="bubble-preview">{preview}</span>
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}
