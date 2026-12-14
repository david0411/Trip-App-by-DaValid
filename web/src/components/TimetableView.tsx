import { useMemo, useState } from 'react';
import { BedDouble, Copy, MapPin, Plane, Plus } from 'lucide-react';
import type { ItineraryItem, Trip } from '../types';
import {
  categoryLabel,
  formatDayHeading,
  formatTime,
  getDateKey,
  getTripDays,
} from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface TimetableViewProps {
  trip: Trip;
  items: ItineraryItem[];
  selectedDay: string;
  todayKey: string;
  onSelectDay: (day: string) => void;
  onSelectItem: (item: ItineraryItem) => void;
  onCopyCode: (code: string) => void;
  onGoAdd: () => void;
}

function calcDurationLabel(startIso: string, endIso?: string): string {
  if (!endIso) return '';
  if (getDateKey(startIso) !== getDateKey(endIso)) return '';
  const sm = startIso.match(/T(\d{2}):(\d{2})/);
  const em = endIso.match(/T(\d{2}):(\d{2})/);
  if (!sm || !em) return '';
  const mins =
    Number(em[1]) * 60 + Number(em[2]) - (Number(sm[1]) * 60 + Number(sm[2]));
  if (mins <= 0) return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function TimetableView({
  trip,
  items,
  selectedDay,
  todayKey,
  onSelectDay,
  onSelectItem,
  onCopyCode,
  onGoAdd,
}: TimetableViewProps) {
  const [scope, setScope] = useState<'day' | 'trip'>(
    selectedDay === 'all' ? 'trip' : 'day'
  );

  const tripDays = useMemo(() => {
    const fromRange = getTripDays(trip.startDate, trip.endDate);
    const set = new Set(fromRange);
    for (const item of items) {
      const k = getDateKey(item.startTime);
      if (k !== 'Unscheduled') set.add(k);
    }
    return Array.from(set).sort();
  }, [trip.startDate, trip.endDate, items]);

  const activeDay =
    selectedDay === 'all'
      ? tripDays.includes(todayKey)
        ? todayKey
        : tripDays[0] || todayKey
      : selectedDay;

  const daysToRender = scope === 'trip' ? tripDays : [activeDay];

  const getItemsForDay = (day: string) =>
    items
      .filter((i) => getDateKey(i.startTime) === day)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

  // Ongoing overnight stay checked in on an earlier day and checking out today or later
  const getOvernightStayForDay = (day: string) =>
    items.find(
      (i) =>
        i.category === 'accommodation' &&
        i.endTime &&
        getDateKey(i.startTime) < day &&
        day <= getDateKey(i.endTime)
    );

  return (
    <>
      {/* Day vs Whole Trip Switcher */}
      <div className="segmented two" role="tablist" aria-label="Timetable scope">
        <button
          id="tt-scope-day"
          role="tab"
          aria-selected={scope === 'day'}
          className={`seg-btn ${scope === 'day' ? 'active' : ''}`}
          onClick={() => setScope('day')}
        >
          Day Timetable
        </button>
        <button
          id="tt-scope-trip"
          role="tab"
          aria-selected={scope === 'trip'}
          className={`seg-btn ${scope === 'trip' ? 'active' : ''}`}
          onClick={() => setScope('trip')}
        >
          Whole Trip ({items.length})
        </button>
      </div>

      {/* Horizontal Day Picker when viewing Day Timetable */}
      {scope === 'day' && tripDays.length > 0 && (
        <div className="day-strip" style={{ paddingTop: 0 }} role="tablist" aria-label="Pick day">
          {tripDays.map((day, idx) => {
            const isToday = day === todayKey;
            const active = activeDay === day;
            return (
              <button
                key={day}
                role="tab"
                aria-selected={active}
                className={`day-pill ${active ? 'active' : ''}`}
                onClick={() => onSelectDay(day)}
              >
                {isToday && <span className="day-pill-dot" />}
                {isToday ? `Today · ${formatDayHeading(day)}` : `Day ${idx + 1} · ${formatDayHeading(day)}`}
              </button>
            );
          })}
        </div>
      )}

      {/* Chronological Timetable Sections */}
      {daysToRender.map((day) => {
        const dayIndex = tripDays.indexOf(day);
        const dayItems = getItemsForDay(day);
        const overnightStay = getOvernightStayForDay(day);
        const isToday = day === todayKey;

        return (
          <section key={day} className="tt-day-section">
            <div className="tt-day-header">
              <div className="tt-day-title">
                <span>
                  {dayIndex >= 0 ? `Day ${dayIndex + 1} · ` : ''}
                  {formatDayHeading(day)}
                </span>
                {isToday && <span className="tt-today-tag">Today</span>}
              </div>
              <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                {dayItems.length} {dayItems.length === 1 ? 'event' : 'events'}
              </span>
            </div>

            {overnightStay && (
              <button
                className="tt-stay-banner"
                onClick={() => onSelectItem(overnightStay)}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <BedDouble size={14} /> Staying at {overnightStay.title}
                </span>
                {getDateKey(overnightStay.endTime || '') === day && (
                  <span className="mono" style={{ fontSize: 11 }}>
                    Check-out {formatTime(overnightStay.endTime)}
                  </span>
                )}
              </button>
            )}

            {dayItems.length === 0 ? (
              <div className="empty-state" style={{ padding: '22px 16px' }}>
                <p style={{ marginBottom: scope === 'day' ? 12 : 0 }}>
                  Free day — nothing scheduled on {formatDayHeading(day)}.
                </p>
                {scope === 'day' && (
                  <button className="btn-secondary" onClick={onGoAdd}>
                    <Plus size={14} /> Add to {formatDayHeading(day)}
                  </button>
                )}
              </div>
            ) : (
              <div className="tt-list">
                {dayItems.map((item, idx) => {
                  const isFirst = idx === 0;
                  const isLast = idx === dayItems.length - 1;
                  const duration = calcDurationLabel(item.startTime, item.endTime);
                  const d = item.details || {};
                  const sameDayEnd =
                    item.endTime && getDateKey(item.endTime) === day
                      ? formatTime(item.endTime)
                      : '';

                  return (
                    <button
                      key={item.id}
                      id={`tt-row-${item.id}`}
                      className="tt-row"
                      onClick={() => onSelectItem(item)}
                    >
                      <div className="tt-time-col">
                        <span className="tt-start">{formatTime(item.startTime)}</span>
                        {sameDayEnd && <span className="tt-end">{sameDayEnd}</span>}
                      </div>

                      <div className="tt-rail-col" aria-hidden="true">
                        <span className={`tt-rail-line top ${isFirst ? 'hidden' : ''}`} />
                        <span className={`tt-dot ${item.category}`} />
                        <span className={`tt-rail-line ${isLast ? 'hidden' : ''}`} />
                      </div>

                      <div className="tt-card">
                        <div className="tt-card-top">
                          <span className={`cat-badge ${item.category}`}>
                            <CategoryIcon category={item.category} size={11} />
                            {categoryLabel(item.category)}
                          </span>
                          {duration && <span className="tt-duration">{duration}</span>}
                        </div>

                        <h3 className="tt-card-title">{item.title}</h3>

                        {item.category === 'flight' && d.originCode && d.destinationCode ? (
                          <div
                            className="mono"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              marginTop: 4,
                              fontSize: 12.5,
                              fontWeight: 600,
                              color: 'var(--accent)',
                            }}
                          >
                            {d.originCode} <Plane size={12} /> {d.destinationCode}
                            {d.gate ? ` · Gate ${d.gate}` : ''}
                            {d.seat ? ` · Seat ${d.seat}` : ''}
                          </div>
                        ) : item.location || item.subtitle ? (
                          <p className="tt-card-sub">
                            {item.location ? item.location : item.subtitle}
                          </p>
                        ) : null}

                        {(d.platform || item.confirmationCode || item.location) && (
                          <div className="card-meta-chips" style={{ marginTop: 8 }}>
                            {d.platform && (
                              <span className="meta-chip mono">{d.platform}</span>
                            )}
                            {d.carNumber && (
                              <span className="meta-chip mono">{d.carNumber}</span>
                            )}
                            {item.category !== 'flight' && d.seat && (
                              <span className="meta-chip mono">Seat {d.seat}</span>
                            )}
                            {item.category === 'flight' && item.location && (
                              <span className="meta-chip">
                                <MapPin size={10} /> {d.terminal || 'Airport'}
                              </span>
                            )}
                            {item.confirmationCode && (
                              <span
                                className="meta-chip code"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onCopyCode(item.confirmationCode!);
                                }}
                              >
                                <Copy size={10} /> {item.confirmationCode}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}
