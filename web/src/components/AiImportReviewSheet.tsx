import { useMemo, useState } from 'react';
import { BellRing, Check, RefreshCw, Sparkles, X } from 'lucide-react';
import type { ItineraryItem, TravelAlert } from '../types';
import type { AiImportBundle } from '../utils/aiImport';
import { findMatchingAlert, findMatchingItem } from '../utils/dedupe';
import { categoryLabel, formatDayHeading, formatTime, getDateKey } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

export type DuplicatePolicy = 'merge' | 'skip';

interface AiImportReviewSheetProps {
  bundle: AiImportBundle | null;
  activeTripName: string;
  existingItems: ItineraryItem[];
  existingAlerts: TravelAlert[];
  onClose: () => void;
  onConfirm: (
    selected: AiImportBundle,
    createNewTrip: boolean,
    duplicatePolicy: DuplicatePolicy
  ) => void;
}

export function AiImportReviewSheet({
  bundle,
  activeTripName,
  existingItems,
  existingAlerts,
  onClose,
  onConfirm,
}: AiImportReviewSheetProps) {
  const [createNewTrip, setCreateNewTrip] = useState<boolean>(Boolean(bundle?.trip));
  const [duplicatePolicy, setDuplicatePolicy] = useState<DuplicatePolicy>('merge');

  const itemMatchMap = useMemo(() => {
    const map = new Map<string, ItineraryItem>();
    if (!bundle || createNewTrip) return map;
    for (const item of bundle.items) {
      const match = findMatchingItem(item, existingItems);
      if (match) map.set(item.id, match);
    }
    return map;
  }, [bundle, createNewTrip, existingItems]);

  const alertMatchMap = useMemo(() => {
    const map = new Map<string, TravelAlert>();
    if (!bundle || createNewTrip) return map;
    for (const al of bundle.alerts) {
      const match = findMatchingAlert(al, existingAlerts);
      if (match) map.set(al.id, match);
    }
    return map;
  }, [bundle, createNewTrip, existingAlerts]);

  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(
    () => new Set((bundle?.items || []).map((i) => i.id))
  );
  const [selectedAlertIds, setSelectedAlertIds] = useState<Set<string>>(() => {
    if (!bundle) return new Set();
    // Auto-uncheck exact duplicate alerts by default when importing into current trip
    const ids = bundle.alerts
      .filter((a) => Boolean(bundle.trip) || !findMatchingAlert(a, existingAlerts))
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
        trip: createNewTrip ? bundle.trip : undefined,
        items: bundle.items.filter((i) => selectedItemIds.has(i.id)),
        alerts: bundle.alerts.filter((a) => selectedAlertIds.has(a.id)),
      },
      createNewTrip && Boolean(bundle.trip),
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

        {bundle.trip && (
          <label className="preview-row" style={{ cursor: 'pointer', alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={createNewTrip}
              onChange={(e) => setCreateNewTrip(e.target.checked)}
            />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                Create new trip: {bundle.trip.name}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {bundle.trip.destination} · {bundle.trip.startDate} to {bundle.trip.endDate}
                {!createNewTrip ? ` (importing into "${activeTripName}" instead)` : ''}
              </div>
            </div>
          </label>
        )}

        {duplicateCount > 0 && !createNewTrip && (
          <div className="detail-box" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700 }}>
              <RefreshCw size={13} style={{ color: 'var(--accent)' }} />
              {duplicateCount} {duplicateCount === 1 ? 'item already exists' : 'items already exist'} in this trip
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
