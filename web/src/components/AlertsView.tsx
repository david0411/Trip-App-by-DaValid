import { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCircle2,
  Info,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { AlertSeverity, TravelAlert } from '../types';
import { formatDayHeading, formatTime, getDateKey } from '../utils/format';

interface AlertsViewProps {
  tripId: string;
  alerts: TravelAlert[];
  onAddAlert: (input: {
    tripId: string;
    title: string;
    message: string;
    severity: AlertSeverity;
    triggerTime?: string;
  }) => void;
  onToggleDismiss: (alertId: string, dismissed: boolean) => void;
  onNotifyToast: (msg: string) => void;
}

export function AlertsView({
  tripId,
  alerts,
  onAddAlert,
  onToggleDismiss,
  onNotifyToast,
}: AlertsViewProps) {
  const [showComposer, setShowComposer] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [severity, setSeverity] = useState<AlertSeverity>('warning');
  const [triggerTime, setTriggerTime] = useState('2026-12-16T08:00');
  const [showDismissed, setShowDismissed] = useState(false);

  const activeAlerts = alerts.filter((a) => !a.dismissed);
  const dismissedAlerts = alerts.filter((a) => a.dismissed);

  const handleEnableNotifications = async () => {
    if (typeof Notification === 'undefined') {
      onNotifyToast('Browser notifications are unavailable in this context.');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      new Notification('Trip App by DaValid — Alerts Enabled', {
        body: 'You will receive on-device departure, check-in, and travel reminders.',
      });
      onNotifyToast('Device notifications enabled.');
    } else {
      onNotifyToast('Notification permission was not granted.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    onAddAlert({
      tripId,
      title: title.trim(),
      message: message.trim(),
      severity,
      triggerTime: triggerTime || undefined,
    });
    setTitle('');
    setMessage('');
    setShowComposer(false);
  };

  const renderIcon = (sev: AlertSeverity) => {
    if (sev === 'urgent') return <BellRing size={12} />;
    if (sev === 'warning') return <AlertTriangle size={12} />;
    return <Info size={12} />;
  };

  return (
    <>
      <div className="panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <h2 className="panel-title">
              <Bell size={16} /> Travel Alerts
            </h2>
            <p className="panel-desc">
              {activeAlerts.length} active {activeAlerts.length === 1 ? 'alert' : 'alerts'} for this trip
            </p>
          </div>
          <div className="btn-row">
            <button
              id="enable-notifications-btn"
              className="btn-secondary"
              onClick={handleEnableNotifications}
            >
              <BellRing size={14} /> Push
            </button>
            <button
              id="toggle-alert-composer-btn"
              className="btn-primary"
              style={{ padding: '9px 12px', fontSize: 13 }}
              onClick={() => setShowComposer((v) => !v)}
            >
              <Plus size={14} /> Alert
            </button>
          </div>
        </div>

        {showComposer && (
          <form className="form-grid" onSubmit={handleSubmit}>
            <div className="divider" />
            <div className="field">
              <label htmlFor="alert-title-input">Headline</label>
              <input
                id="alert-title-input"
                className="input"
                placeholder="e.g. Leave for Airport Express"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="alert-message-input">Details</label>
              <textarea
                id="alert-message-input"
                className="textarea"
                placeholder="Terminal, gate, deadline, or action needed..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
              />
            </div>
            <div className="form-row-2">
              <div className="field">
                <label htmlFor="alert-severity-select">Severity</label>
                <select
                  id="alert-severity-select"
                  className="select"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as AlertSeverity)}
                >
                  <option value="urgent">Urgent</option>
                  <option value="warning">Warning</option>
                  <option value="info">Info</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="alert-time-input">Reminder Time</label>
                <input
                  id="alert-time-input"
                  type="datetime-local"
                  className="input"
                  value={triggerTime}
                  onChange={(e) => setTriggerTime(e.target.value)}
                />
              </div>
            </div>
            <button id="save-alert-btn" type="submit" className="btn-primary">
              Save Travel Alert
            </button>
          </form>
        )}
      </div>

      {activeAlerts.length === 0 ? (
        <div className="empty-state">
          <h3>All clear</h3>
          <p>No active travel alerts. Add a custom reminder or let your AI agent push updates via MCP.</p>
        </div>
      ) : (
        activeAlerts.map((alert) => (
          <article key={alert.id} className="alert-card">
            <div className="alert-top">
              <span className={`severity-badge ${alert.severity}`}>
                {renderIcon(alert.severity)} {alert.severity}
              </span>
              {alert.triggerTime && (
                <span className="mono" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                  {formatDayHeading(getDateKey(alert.triggerTime))} · {formatTime(alert.triggerTime)}
                </span>
              )}
            </div>
            <h3 className="alert-title">{alert.title}</h3>
            <p className="alert-msg">{alert.message}</p>
            <div className="alert-actions">
              <span className="meta-chip">
                {alert.source === 'ai' ? (
                  <>
                    <Sparkles size={11} /> AI Import
                  </>
                ) : (
                  alert.source
                )}
              </span>
              <button
                id={`dismiss-alert-${alert.id}`}
                className="btn-secondary"
                style={{ padding: '6px 11px', fontSize: 12 }}
                onClick={() => onToggleDismiss(alert.id, true)}
              >
                <CheckCircle2 size={13} /> Acknowledge
              </button>
            </div>
          </article>
        ))
      )}

      {dismissedAlerts.length > 0 && (
        <div>
          <button
            className="btn-secondary"
            style={{ width: '100%' }}
            onClick={() => setShowDismissed((v) => !v)}
          >
            {showDismissed ? 'Hide' : 'Show'} Acknowledged Alerts ({dismissedAlerts.length})
          </button>
          {showDismissed && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
              {dismissedAlerts.map((alert) => (
                <article key={alert.id} className="alert-card dismissed">
                  <div className="alert-top">
                    <span className={`severity-badge ${alert.severity}`}>{alert.severity}</span>
                    <button
                      className="btn-secondary"
                      style={{ padding: '5px 10px', fontSize: 12 }}
                      onClick={() => onToggleDismiss(alert.id, false)}
                    >
                      <RotateCcw size={12} /> Restore
                    </button>
                  </div>
                  <h3 className="alert-title">{alert.title}</h3>
                  <p className="alert-msg">{alert.message}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}
