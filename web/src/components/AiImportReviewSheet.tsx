import { useState } from 'react';
import { BellRing, Check, Sparkles, X } from 'lucide-react';
import type { AiImportBundle } from '../utils/aiImport';
import { categoryLabel, formatDayHeading, formatTime, getDateKey } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface AiImportReviewSheetProps {
  bundle: AiImportBundle | null;
  activeTripName: string;
  onClose: () => void;
  onConfirm: (selected: AiImportBundle, createNewTrip: boolean) => void;
}

export function AiImportReviewSheet({
  bundle,
  activeTripName,
  onClose,
  onConfirm,
}: AiImportReviewSheetProps) {
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(
    () => new Set((bundle?.items || []).map((i) => i.id))
  );
  const [selectedAlertIds, setSelectedAlertIds] = useState<Set<string>>(
    () => new Set((bundle?.alerts || []).map((a) => a.id))
  );
  const [createNewTrip, setCreateNewTrip] = useState<boolean>(Boolean(bundle?.trip));

  if (!bundle) return null;

  const totalSelected = selectedItemIds.size + selectedAlertIds.size;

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
      createNewTrip && Boolean(bundle.trip)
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

        {bundle.items.length > 0 && (
          <div className="preview-list">
            <div className="detail-key">Journey Items ({selectedItemIds.size}/{bundle.items.length})</div>
            {bundle.items.map((item) => (
              <label key={item.id} className="preview-row" style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={selectedItemIds.has(item.id)}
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
            ))}
          </div>
        )}

        {bundle.alerts.length > 0 && (
          <div className="preview-list">
            <div className="detail-key">Travel Alerts ({selectedAlertIds.size}/{bundle.alerts.length})</div>
            {bundle.alerts.map((al) => (
              <label key={al.id} className="preview-row" style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={selectedAlertIds.has(al.id)}
                  onChange={() => toggleAlert(al.id)}
                  style={{ marginTop: 3 }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                    <span className={`severity-badge ${al.severity}`}>
                      <BellRing size={10} /> {al.severity}
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>{al.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{al.message}</div>
                </div>
              </label>
            ))}
          </div>
        )}

        <div className="btn-row" style={{ justifyContent: 'space-between' }}>
          <button className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            id="confirm-ai-import-btn"
            className="btn-primary"
            disabled={totalSelected === 0}
            onClick={handleConfirm}
          >
            <Check size={16} /> Import {totalSelected} {totalSelected === 1 ? 'Item' : 'Items'}
          </button>
        </div>
      </div>
    </div>
  );
}
