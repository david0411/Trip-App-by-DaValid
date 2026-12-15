import { useMemo, useState } from 'react';
import { BellRing, Check, FolderKanban, RefreshCw, Sparkles, X } from 'lucide-react';
import type { ItineraryItem, TravelAlert, Trip } from '../types';
import type { AiImportBundle } from '../utils/aiImport';
import {
  findMatchingAlert,
  findMatchingItem,
  findMatchingTrip,
} from '../utils/dedupe';
import {
  categoryLabel,
  formatDateRange,
  formatDayHeading,
  formatTime,
  getDateKey,
} from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

export type DuplicatePolicy = 'merge' | 'skip';

const NEW_TRIP_SENTINEL = '__new__';

interface AiImportReviewSheetProps {
  bundle: AiImportBundle | null;
  trips: Trip[];
  activeTripId: string;
  allItems: ItineraryItem[];
  allAlerts: TravelAlert[];
  onClose: () => void;
  onConfirm: (
    selected: AiImportBundle,
    targetTripId: string | null, // null = create new trip
    duplicatePolicy: DuplicatePolicy
  ) => void;
}

export function AiImportReviewSheet({
  bundle,
  trips,
  activeTripId,
  allItems,
  allAlerts,
  onClose,
  onConfirm,
}: AiImportReviewSheetProps) {
  const matchedTrip = useMemo(() => {
    if (!bundle?.trip) return undefined;
    return findMatchingTrip(bundle.trip, trips);
  }, [bundle, trips]);

  // Default: matched existing trip > create new trip (if brand new) > active trip
  const [targetSelection, setTargetSelection] = useState<string>(() => {
    if (matchedTrip) return matchedTrip.id;
    if (bundle?.trip) return NEW_TRIP_SENTINEL;
    return activeTripId || trips[0]?.id || NEW_TRIP_SENTINEL;
  });

  const [duplicatePolicy, setDuplicatePolicy] = useState<DuplicatePolicy>('merge');

  const isCreatingNewTrip = targetSelection === NEW_TRIP_SENTINEL;

  const targetExistingItems = useMemo(
    () => (isCreatingNewTrip ? [] : allItems.filter((i) => i.tripId === targetSelection)),
    [isCreatingNewTrip, allItems, targetSelection]
  );

  const targetExistingAlerts = useMemo(
    () => (isCreatingNewTrip ? [] : allAlerts.filter((a) => a.tripId === targetSelection)),
    [isCreatingNewTrip, allAlerts, targetSelection]
  );

  const itemMatchMap = useMemo(() => {
    const map = new Map<string, ItineraryItem>();
    if (!bundle || isCreatingNewTrip) return map;
    for (const item of bundle.items) {
      const match = findMatchingItem(item, targetExistingItems);
      if (match) map.set(item.id, match);
    }
    return map;
  }, [bundle, isCreatingNewTrip, targetExistingItems]);

  const alertMatchMap = useMemo(() => {
    const map = new Map<string, TravelAlert>();
    if (!bundle || isCreatingNewTrip) return map;
    for (const al of bundle.alerts) {
      const match = findMatchingAlert(al, targetExistingAlerts);
      if (match) map.set(al.id, match);
    }
    return map;
  }, [bundle, isCreatingNewTrip, targetExistingAlerts]);

  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(
    () => new Set((bundle?.items || []).map((i) => i.id))
  );
  const [selectedAlertIds, setSelectedAlertIds] = useState<Set<string>>(() => {
    if (!bundle) return new Set();
    const initialTargetAlerts =
      matchedTrip
        ? allAlerts.filter((a) => a.tripId === matchedTrip.id)
        : bundle.trip
        ? []
        : allAlerts.filter((a) => a.tripId === activeTripId);
    const ids = bundle.alerts
      .filter((a) => !findMatchingAlert(a, initialTargetAlerts))
      .map((a) => a.id);
    return new Set(ids);
  });

  if (!bundle) return null;

  const duplicateCount = itemMatchMap.size + alertMatchMap.size;

  const effectiveItemCount = bundle.items.filter((i) => {
    if (!selectedItemIds.has(i.id)) return false;
    if (duplicatePolicy === 'skip' && itemMatchMap.has(i.id)) return false;
    return true;
  }).length;

  const effectiveAlertCount = bundle.alerts.filter((a) => {
    if (!selectedAlertIds.has(a.id)) return false;
    if (duplicatePolicy === 'skip' && alertMatchMap.has(a.id)) return false;
    return true;
  }).length;

  const totalActionable = effectiveItemCount + effectiveAlertCount;

  const toggleItem = (id: string) => {
    const next = new Set(selectedItemIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedItemIds(next);
  };

  const toggleAlert = (id: string) => {
    const next = new Set(selectedAlertIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedAlertIds(next);
  };

  const handleConfirm = () => {
    onConfirm(
      {
        trip: isCreatingNewTrip ? bundle.trip : bundle.trip,
        items: bundle.items.filter((i) => selectedItemIds.has(i.id)),
        alerts: bundle.alerts.filter((a) => selectedAlertIds.has(a.id)),
      },
      isCreatingNewTrip ? null : targetSelection,
      duplicatePolicy
    );
  };

  return (
    <div className="sheet-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />

        <div className="card-top" style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={18} style={{ color: 'var(--accent)' }} />
            <h2 className="trip-title" style={{ fontSize: 25 }}>
              Review AI Import
            </h2>
          </div>
          <button
            className="btn-secondary"
            style={{ padding: '7px 10px' }}
            onClick={onClose}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        {/* Target Trip Selector — automatically reuses matching existing trip */}
        <div className="detail-box" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          <label
            htmlFor="ai-target-trip-select"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12,
              fontWeight: 700,
              color: 'var(--text-secondary)',
            }}
          >
            <FolderKanban size={13} style={{ color: 'var(--accent)' }} />
            Import Into Trip
          </label>
          <select
            id="ai-target-trip-select"
            className="select"
            value={targetSelection}
            onChange={(e) => setTargetSelection(e.target.value)}
          >
            {trips.map((t) => {
              const count = allItems.filter((i) => i.tripId === t.id).length;
              const isMatch = matchedTrip?.id === t.id;
              return (
                <option key={t.id} value={t.id}>
                  {isMatch ? '★ ' : ''}
                  {t.name} ({formatDateRange(t.startDate, t.endDate)} · {count} items)
                </option>
              );
            })}
            {bundle.trip && (
              <option value={NEW_TRIP_SENTINEL}>
                + Create new trip: {bundle.trip.name}
              </option>
            )}
          </select>
          {matchedTrip && targetSelection === matchedTrip.id && (
            <div style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600 }}>
              Matched existing trip "{matchedTrip.name}" — merging into it instead of creating a duplicate trip.
            </div>
          )}
        </div>

        {duplicateCount > 0 && !isCreatingNewTrip && (
          <div className="detail-box" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700 }}>
              <RefreshCw size={13} style={{ color: 'var(--accent)' }} />
              {duplicateCount} {duplicateCount === 1 ? 'entry already exists' : 'entries already exist'} in this trip
            </div>
            <div className="segmented two">
              <button
                type="button"
                className={`seg-btn ${duplicatePolicy === 'merge' ? 'active' : ''}`}
                onClick={() => setDuplicatePolicy('merge')}
              >
                Merge & Update
              </button>
              <button
                type="button"
                className={`seg-btn ${duplicatePolicy === 'skip' ? 'active' : ''}`}
                onClick={() => setDuplicatePolicy('skip')}
              >
                Skip Duplicates
              </button>
            </div>
          </div>
        )}

        {bundle.items.length > 0 && (
          <div className="preview-list">
            <div className="detail-key">Journey Items ({selectedItemIds.size}/{bundle.items.length})</div>
            {bundle.items.map((item) => {
              const matched = itemMatchMap.get(item.id);
              const willSkip = Boolean(matched && duplicatePolicy === 'skip');
              return (
                <label
                  key={item.id}
                  className="preview-row"
                  style={{ cursor: 'pointer', opacity: willSkip ? 0.55 : 1 }}
                >
                  <input
                    type="checkbox"
                    checked={selectedItemIds.has(item.id) && !willSkip}
                    disabled={willSkip}
                    onChange={() => toggleItem(item.id)}
                    style={{ marginTop: 3 }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                      <span className={`cat-badge ${item.category}`}>
                        <CategoryIcon category={item.category} size={11} />
                        {categoryLabel(item.category)}
                      </span>
                      <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        {formatDayHeading(getDateKey(item.startTime))} · {formatTime(item.startTime)}
                      </span>
                      {matched && (
                        <span
                          className="meta-chip"
                          style={{
                            padding: '2px 7px',
                            fontSize: 10.5,
                            background: willSkip ? 'var(--bg-surface-muted)' : 'var(--accent-soft)',
                            color: willSkip ? 'var(--text-secondary)' : 'var(--accent)',
                          }}
                        >
                          {willSkip ? 'Skip duplicate' : 'Update existing'}
                        </span>
                      )}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{item.title}</div>
                    {item.subtitle && (
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{item.subtitle}</div>
                    )}
                    {item.confirmationCode && (
                      <div className="mono" style={{ fontSize: 11.5, color: 'var(--accent)', marginTop: 2 }}>
                        Ref: {item.confirmationCode}
                      </div>
                    )}
                    {((item.links && item.links.length > 0) || (item.images && item.images.length > 0)) && (
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                        {item.links && item.links.length > 0 ? `🔗 ${item.links.length} link(s)` : ''}
                        {item.links?.length && item.images?.length ? ' · ' : ''}
                        {item.images && item.images.length > 0 ? `🖼 ${item.images.length} image(s)` : ''}
                      </div>
                    )}
                  </div>
                </label>
              );
            })}
          </div>
        )}

        {bundle.alerts.length > 0 && (
          <div className="preview-list">
            <div className="detail-key">Travel Alerts ({selectedAlertIds.size}/{bundle.alerts.length})</div>
            {bundle.alerts.map((al) => {
              const matched = alertMatchMap.get(al.id);
              const willSkip = Boolean(matched && duplicatePolicy === 'skip');
              return (
                <label
                  key={al.id}
                  className="preview-row"
                  style={{ cursor: 'pointer', opacity: willSkip ? 0.55 : 1 }}
                >
                  <input
                    type="checkbox"
                    checked={selectedAlertIds.has(al.id) && !willSkip}
                    disabled={willSkip}
                    onChange={() => toggleAlert(al.id)}
                    style={{ marginTop: 3 }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 3 }}>
                      <span className={`severity-badge ${al.severity}`}>
                        <BellRing size={10} /> {al.severity}
                      </span>
                      {matched && (
                        <span className="meta-chip" style={{ padding: '2px 7px', fontSize: 10.5 }}>
                          {willSkip ? 'Duplicate skipped' : 'Already exists'}
                        </span>
                      )}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>{al.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{al.message}</div>
                  </div>
                </label>
              );
            })}
          </div>
        )}

        <div className="btn-row" style={{ justifyContent: 'space-between' }}>
          <button className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            id="confirm-ai-import-btn"
            className="btn-primary"
            disabled={totalActionable === 0}
            onClick={handleConfirm}
          >
            <Check size={16} />{' '}
            {totalActionable === 0
              ? 'Nothing New to Import'
              : `Apply ${totalActionable} ${totalActionable === 1 ? 'Change' : 'Changes'}`}
          </button>
        </div>
      </div>
    </div>
  );
}
