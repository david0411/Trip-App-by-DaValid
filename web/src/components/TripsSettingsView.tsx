import { useState } from 'react';
import {
  Download,
  GitMerge,
  Link2,
  Plus,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { uid } from '../storage/db';
import type { ItineraryItem, Trip, WaypointStoreData } from '../types';
import { encodeMagicImportLink } from '../utils/aiImport';
import { formatDateRange } from '../utils/format';
import { exportTripToIcs } from '../utils/ics';

interface TripsSettingsViewProps {
  data: WaypointStoreData;
  activeTripId: string;
  installPromptAvailable: boolean;
  onTriggerInstall: () => void;
  onSelectTrip: (tripId: string) => void;
  onCreateTrip: (trip: Trip) => void;
  onDeleteTrip: (tripId: string) => void;
  onMergeDuplicateTrips: () => void;
  onRestoreBackup: (incoming: WaypointStoreData) => void;
  onNotifyToast: (msg: string) => void;
}

export function TripsSettingsView({
  data,
  activeTripId,
  installPromptAvailable,
  onTriggerInstall,
  onSelectTrip,
  onCreateTrip,
  onDeleteTrip,
  onMergeDuplicateTrips,
  onRestoreBackup,
  onNotifyToast,
}: TripsSettingsViewProps) {
  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState('2027-01-10');
  const [endDate, setEndDate] = useState('2027-01-15');

  const duplicateTripCount = (() => {
    const seen = new Set<string>();
    let dups = 0;
    for (const t of data.trips) {
      const k = t.name.trim().toLowerCase().replace(/\s+/g, ' ');
      if (seen.has(k)) dups++;
      else seen.add(k);
    }
    return dups;
  })();

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !destination.trim()) return;
    const now = new Date().toISOString();
    const trip: Trip = {
      id: uid('trip'),
      name: name.trim(),
      destination: destination.trim(),
      startDate,
      endDate,
      accentColor: '#C85A32',
      createdAt: now,
      updatedAt: now,
    };
    onCreateTrip(trip);
    setName('');
    setDestination('');
  };

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportTripIcs = (trip: Trip) => {
    const tripItems: ItineraryItem[] = data.items.filter((i) => i.tripId === trip.id);
    const ics = exportTripToIcs(trip, tripItems);
    downloadFile(`${trip.name.toLowerCase().replace(/\s+/g, '-')}.ics`, ics, 'text/calendar');
    onNotifyToast(`Exported ${tripItems.length} items to .ics`);
  };

  const handleShareMagicLink = (trip: Trip) => {
    const tripItems = data.items
      .filter((i) => i.tripId === trip.id)
      .map((i) => ({
        category: i.category,
        title: i.title,
        subtitle: i.subtitle,
        startTime: i.startTime,
        endTime: i.endTime,
        location: i.location,
        address: i.address,
        confirmationCode: i.confirmationCode,
        provider: i.provider,
        notes: i.notes,
        details: i.details,
      }));
    const tripAlerts = data.alerts
      .filter((a) => a.tripId === trip.id && !a.dismissed)
      .map((a) => ({
        title: a.title,
        message: a.message,
        severity: a.severity,
        triggerTime: a.triggerTime,
      }));
    const link = encodeMagicImportLink({
      trip: {
        name: trip.name,
        destination: trip.destination,
        startDate: trip.startDate,
        endDate: trip.endDate,
      },
      items: tripItems,
      alerts: tripAlerts,
    });
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(link);
    }
    onNotifyToast('Trip Magic Link copied to clipboard!');
  };

  const handleExportBackup = () => {
    downloadFile(
      `waypoint-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(data, null, 2),
      'application/json'
    );
    onNotifyToast('On-device JSON backup downloaded.');
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as WaypointStoreData;
      if (!Array.isArray(parsed.trips)) throw new Error('Invalid backup format');
      onRestoreBackup(parsed);
      onNotifyToast('Backup restored to on-device storage.');
    } catch {
      onNotifyToast('Could not read backup JSON file.');
    }
  };

  return (
    <>
      <div className="panel">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <h2 className="panel-title">Your Trips ({data.trips.length})</h2>
          {duplicateTripCount > 0 && (
            <button
              id="btn-merge-duplicate-trips"
              className="btn-secondary"
              style={{ padding: '6px 10px', fontSize: 12, color: 'var(--accent)' }}
              onClick={onMergeDuplicateTrips}
            >
              <GitMerge size={13} /> Merge {duplicateTripCount} Duplicate{duplicateTripCount === 1 ? '' : 's'}
            </button>
          )}
        </div>
        <div className="preview-list">
          {data.trips.map((trip) => {
            const count = data.items.filter((i) => i.tripId === trip.id).length;
            const isActive = trip.id === activeTripId;
            return (
              <div
                key={trip.id}
                className="preview-row"
                style={{
                  borderColor: isActive ? 'var(--accent)' : undefined,
                  background: isActive ? 'var(--accent-soft)' : undefined,
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <button
                  style={{ textAlign: 'left', flex: 1 }}
                  onClick={() => onSelectTrip(trip.id)}
                >
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{trip.name}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {trip.destination} · {formatDateRange(trip.startDate, trip.endDate)} · {count} items
                  </div>
                </button>
                <div className="btn-row">
                  <button
                    className="btn-secondary"
                    style={{ padding: '7px 9px' }}
                    title="Copy Magic Import Link for this trip"
                    onClick={() => handleShareMagicLink(trip)}
                  >
                    <Link2 size={14} />
                  </button>
                  <button
                    className="btn-secondary"
                    style={{ padding: '7px 9px' }}
                    title="Export trip to .ics calendar"
                    onClick={() => handleExportTripIcs(trip)}
                  >
                    <Download size={14} />
                  </button>
                  {data.trips.length > 1 && (
                    <button
                      className="btn-danger"
                      style={{ padding: '7px 9px' }}
                      title="Delete trip"
                      onClick={() => onDeleteTrip(trip.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <form className="panel" onSubmit={handleCreate}>
        <h2 className="panel-title">
          <Plus size={16} /> Create New Trip
        </h2>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="new-trip-name">Trip Name</label>
            <input
              id="new-trip-name"
              className="input"
              placeholder="e.g. Amalfi Coast Summer"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="new-trip-dest">Destination</label>
            <input
              id="new-trip-dest"
              className="input"
              placeholder="e.g. Naples & Positano, Italy"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              required
            />
          </div>
          <div className="form-row-2">
            <div className="field">
              <label htmlFor="new-trip-start">Start Date</label>
              <input
                id="new-trip-start"
                type="date"
                className="input"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="new-trip-end">End Date</label>
              <input
                id="new-trip-end"
                type="date"
                className="input"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </div>
          </div>
          <button id="create-trip-submit-btn" type="submit" className="btn-primary">
            <Plus size={15} /> Create Trip
          </button>
        </div>
      </form>

      <div className="panel">
        <h2 className="panel-title">
          <Smartphone size={16} /> Install on Your Phone (PWA)
        </h2>
        <p className="panel-desc">
          Trip App by DaValid runs offline with IndexedDB on-device storage—no account or cloud login required.
        </p>
        {installPromptAvailable ? (
          <button className="btn-primary" onClick={onTriggerInstall}>
            <Smartphone size={15} /> Install Trip App by DaValid
          </button>
        ) : (
          <p className="panel-desc">
            <strong>iPhone (Safari):</strong> Tap the Share icon → <em>Add to Home Screen</em>.
            <br />
            <strong>Android (Chrome):</strong> Tap the ⋮ menu → <em>Install app</em>.
          </p>
        )}
        <div className="divider" />
        <div className="btn-row">
          <button className="btn-secondary" onClick={handleExportBackup}>
            <Download size={14} /> Export JSON Backup
          </button>
          <label className="btn-secondary" style={{ cursor: 'pointer' }}>
            <Upload size={14} /> Restore Backup
            <input
              type="file"
              accept="application/json"
              style={{ display: 'none' }}
              onChange={handleImportBackup}
            />
          </label>
        </div>
      </div>
    </>
  );
}
