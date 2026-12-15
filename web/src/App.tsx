import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  Clock,
  Compass,
  FolderKanban,
  MapPin,
  Moon,
  PlusCircle,
  Sun,
} from 'lucide-react';
import { AddImportView, type InputTab } from './components/AddImportView';
import { AiImportReviewSheet, type DuplicatePolicy } from './components/AiImportReviewSheet';
import { AlertsView } from './components/AlertsView';
import { BubblesHomeView } from './components/BubblesHomeView';
import { CategoryBubbleSheet } from './components/CategoryBubbleSheet';
import { TimetableView } from './components/TimetableView';
import { TripsSettingsView } from './components/TripsSettingsView';
import {
  createSeedData,
  loadSettings,
  loadStoreData,
  saveSettings,
  saveStoreData,
  uid,
} from './storage/db';
import type {
  AlertSeverity,
  AppSettings,
  ItemCategory,
  ItemStatus,
  ItineraryItem,
  TravelAlert,
  Trip,
  WaypointStoreData,
} from './types';
import {
  decodeMagicImportFromUrl,
  parseAiClipboardInput,
  type AiImportBundle,
} from './utils/aiImport';
import {
  findMatchingAlert,
  findMatchingItem,
  mergeItineraryItem,
} from './utils/dedupe';
import {
  formatDateRange,
  formatDayHeading,
  getTodayDateKey,
  getTripDays,
} from './utils/format';

type MainTab = 'home' | 'timetable' | 'alerts' | 'add' | 'trips';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function resolveAutoTripAndDay(
  trips: Trip[],
  preferredTripId: string,
  todayKey: string
): { tripId: string; day: string } {
  if (trips.length === 0) return { tripId: '', day: todayKey };

  const ongoingTrip = trips.find(
    (t) => t.startDate <= todayKey && todayKey <= t.endDate
  );
  const chosenTrip =
    ongoingTrip ||
    trips.find((t) => t.id === preferredTripId) ||
    [...trips].sort((a, b) => a.startDate.localeCompare(b.startDate))[0];

  const days = getTripDays(chosenTrip.startDate, chosenTrip.endDate);
  const day = days.includes(todayKey) ? todayKey : days[0] || todayKey;
  return { tripId: chosenTrip.id, day };
}

export default function App() {
  const todayKey = useMemo(() => getTodayDateKey(), []);
  const [data, setData] = useState<WaypointStoreData>(() => createSeedData());
  const [loaded, setLoaded] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [selectedDay, setSelectedDay] = useState<string>(todayKey);
  const [tab, setTab] = useState<MainTab>('home');
  const [openCategory, setOpenCategory] = useState<ItemCategory | null>(null);
  const [focusItemId, setFocusItemId] = useState<string | null>(null);
  const [addInitialCategory, setAddInitialCategory] = useState<ItemCategory>('flight');
  const [addInitialTab, setAddInitialTab] = useState<InputTab>('ai');
  const [sharedRawText, setSharedRawText] = useState<string>('');
  const [pendingAiBundle, setPendingAiBundle] = useState<AiImportBundle | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [deferredInstall, setDeferredInstall] =
    useState<BeforeInstallPromptEvent | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Apply light/dark theme attribute to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        settings.theme === 'dark' ? '#10161C' : '#F7F4EF'
      );
    }
  }, [settings.theme]);

  // Load persisted offline IndexedDB state and auto-select current trip & day
  useEffect(() => {
    loadStoreData().then((stored) => {
      setData(stored);
      const auto = resolveAutoTripAndDay(
        stored.trips,
        settings.activeTripId,
        todayKey
      );
      setSelectedDay(auto.day);
      if (auto.tripId && auto.tripId !== settings.activeTripId) {
        setSettings((prev) => {
          const next = { ...prev, activeTripId: auto.tripId };
          saveSettings(next);
          return next;
        });
      }
      setLoaded(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayKey]);

  const activeTrip: Trip | undefined = useMemo(
    () =>
      data.trips.find((t) => t.id === settings.activeTripId) || data.trips[0],
    [data.trips, settings.activeTripId]
  );

  // Detect Magic Import Links (#import=...) and Web Share Target (?share_text=...)
  useEffect(() => {
    if (!loaded || !activeTrip) return;

    const checkUrlForImport = () => {
      const fullUrl = `${window.location.search}${window.location.hash}`;
      const magicBundle = decodeMagicImportFromUrl(fullUrl, activeTrip.id);
      if (magicBundle) {
        setPendingAiBundle(magicBundle);
        window.history.replaceState(null, '', window.location.pathname);
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const shareParts = [
        params.get('share_title'),
        params.get('share_text'),
        params.get('share_url'),
      ]
        .filter(Boolean)
        .join('\n')
        .trim();

      if (shareParts) {
        window.history.replaceState(null, '', window.location.pathname);
        const parsed = parseAiClipboardInput(shareParts, activeTrip.id);
        if (parsed.kind === 'bundle') {
          setPendingAiBundle(parsed.bundle);
        } else {
          setSharedRawText(parsed.text);
          setAddInitialTab('ai');
          setTab('add');
          showToast('Shared text loaded — tap Extract Details');
        }
      }
    };

    checkUrlForImport();
    window.addEventListener('hashchange', checkUrlForImport);
    return () => window.removeEventListener('hashchange', checkUrlForImport);
  }, [loaded, activeTrip, showToast]);

  // Track PWA beforeinstallprompt
  useEffect(() => {
    const onInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstall(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    return () => {
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
    };
  }, []);

  const commitData = useCallback(
    (updater: (prev: WaypointStoreData) => WaypointStoreData) => {
      setData((prev) => {
        const next = updater(prev);
        void saveStoreData(next);
        return next;
      });
    },
    []
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const toggleTheme = () => {
    updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
  };

  const tripDays = useMemo(
    () => (activeTrip ? getTripDays(activeTrip.startDate, activeTrip.endDate) : []),
    [activeTrip]
  );

  const tripItems = useMemo(
    () =>
      activeTrip ? data.items.filter((i) => i.tripId === activeTrip.id) : [],
    [data.items, activeTrip]
  );

  const tripAlerts = useMemo(
    () =>
      activeTrip ? data.alerts.filter((a) => a.tripId === activeTrip.id) : [],
    [data.alerts, activeTrip]
  );

  const activeAlertCount = useMemo(
    () => tripAlerts.filter((a) => !a.dismissed).length,
    [tripAlerts]
  );

  const handleCopy = useCallback(
    (text: string, label = 'Code') => {
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(text);
      }
      showToast(
        `${label} copied: ${text.length > 24 ? `${text.slice(0, 24)}…` : text}`
      );
    },
    [showToast]
  );

  const handleSelectTrip = (tripId: string) => {
    updateSettings({ activeTripId: tripId });
    const nextTrip = data.trips.find((t) => t.id === tripId);
    if (nextTrip) {
      const days = getTripDays(nextTrip.startDate, nextTrip.endDate);
      setSelectedDay(days.includes(todayKey) ? todayKey : days[0] || 'all');
    }
    setTab('home');
  };

  const handleAddManualItem = (item: ItineraryItem) => {
    commitData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      items: [...prev.items, item],
    }));
    showToast(`Added "${item.title}"`);
  };

  const handleImportItems = (incoming: ItineraryItem[]) => {
    let addedCount = 0;
    commitData((prev) => {
      const existingExt = new Set(
        prev.items.map((i) => i.externalId).filter(Boolean)
      );
      const fresh = incoming.filter(
        (i) => !i.externalId || !existingExt.has(i.externalId)
      );
      addedCount = fresh.length;
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        items: [...prev.items, ...fresh],
      };
    });
    showToast(
      addedCount > 0
        ? `Imported ${addedCount} calendar ${addedCount === 1 ? 'item' : 'items'}`
        : 'All selected calendar items were already added'
    );
  };

  const handleConfirmAiBundle = (
    bundle: AiImportBundle,
    chosenTargetTripId: string | null,
    duplicatePolicy: DuplicatePolicy
  ) => {
    if (!activeTrip && chosenTargetTripId !== null) return;
    const now = new Date().toISOString();
    let targetTripId = chosenTargetTripId || activeTrip?.id || '';
    let newTripObj: Trip | null = null;

    if (chosenTargetTripId === null && bundle.trip) {
      targetTripId = uid('trip');
      newTripObj = {
        id: targetTripId,
        name: bundle.trip.name,
        destination: bundle.trip.destination,
        startDate: bundle.trip.startDate,
        endDate: bundle.trip.endDate,
        accentColor: '#C85A32',
        createdAt: now,
        updatedAt: now,
      };
    }

    const mappedItems = bundle.items.map((i) => ({ ...i, tripId: targetTripId }));
    const mappedAlerts = bundle.alerts.map((a) => ({ ...a, tripId: targetTripId }));

    let addedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    commitData((prev) => {
      const nextItems = [...prev.items];
      const nextAlerts = [...prev.alerts];

      for (const incoming of mappedItems) {
        const tripScopedExisting = newTripObj
          ? []
          : nextItems.filter((i) => i.tripId === targetTripId);
        const matched = findMatchingItem(incoming, tripScopedExisting);

        if (matched) {
          if (duplicatePolicy === 'merge') {
            const idx = nextItems.findIndex((i) => i.id === matched.id);
            if (idx !== -1) {
              nextItems[idx] = mergeItineraryItem(nextItems[idx], incoming);
              updatedCount++;
            }
          } else {
            skippedCount++;
          }
        } else {
          nextItems.push(incoming);
          addedCount++;
        }
      }

      for (const incomingAlert of mappedAlerts) {
        const tripScopedAlerts = newTripObj
          ? []
          : nextAlerts.filter((a) => a.tripId === targetTripId);
        const matchedAlert = findMatchingAlert(incomingAlert, tripScopedAlerts);

        if (matchedAlert) {
          if (duplicatePolicy === 'merge') {
            const idx = nextAlerts.findIndex((a) => a.id === matchedAlert.id);
            if (idx !== -1) {
              nextAlerts[idx] = {
                ...nextAlerts[idx],
                title: incomingAlert.title,
                message: incomingAlert.message,
                severity: incomingAlert.severity,
                triggerTime: incomingAlert.triggerTime || nextAlerts[idx].triggerTime,
                dismissed: false,
              };
              updatedCount++;
            }
          } else {
            skippedCount++;
          }
        } else {
          nextAlerts.unshift(incomingAlert);
          addedCount++;
        }
      }

      // Expand existing target trip's date range if incoming trip/items span further
      const nextTrips = newTripObj
        ? [...prev.trips, newTripObj]
        : prev.trips.map((t) => {
            if (t.id !== targetTripId) return t;
            let startDate = t.startDate;
            let endDate = t.endDate;
            if (bundle.trip?.startDate && bundle.trip.startDate < startDate) {
              startDate = bundle.trip.startDate;
            }
            if (bundle.trip?.endDate && bundle.trip.endDate > endDate) {
              endDate = bundle.trip.endDate;
            }
            return startDate !== t.startDate || endDate !== t.endDate
              ? { ...t, startDate, endDate, updatedAt: now }
              : t;
          });

      return {
        ...prev,
        updatedAt: now,
        trips: nextTrips,
        items: nextItems,
        alerts: nextAlerts,
      };
    });

    if (targetTripId && targetTripId !== settings.activeTripId) {
      updateSettings({ activeTripId: targetTripId });
    }

    if (newTripObj) {
      const days = getTripDays(newTripObj.startDate, newTripObj.endDate);
      setSelectedDay(days.includes(todayKey) ? todayKey : days[0] || 'all');
    } else if (mappedItems.length > 0 && mappedItems[0].startTime) {
      const firstDay = mappedItems[0].startTime.slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(firstDay)) {
        setSelectedDay(firstDay);
      }
    }

    setPendingAiBundle(null);
    setTab('home');

    const parts: string[] = [];
    if (addedCount > 0) parts.push(`Added ${addedCount}`);
    if (updatedCount > 0) parts.push(`updated ${updatedCount}`);
    if (skippedCount > 0) parts.push(`skipped ${skippedCount} duplicate${skippedCount === 1 ? '' : 's'}`);
    showToast(parts.length > 0 ? parts.join(', ') : 'Already up to date');
  };

  const handleMergeDuplicateTrips = () => {
    const now = new Date().toISOString();
    let mergedTripCount = 0;

    commitData((prev) => {
      const keptTrips: Trip[] = [];
      const idRemap = new Map<string, string>();

      for (const trip of prev.trips) {
        const key = trip.name.trim().toLowerCase().replace(/\s+/g, ' ');
        const existing = keptTrips.find(
          (t) => t.name.trim().toLowerCase().replace(/\s+/g, ' ') === key
        );
        if (existing) {
          idRemap.set(trip.id, existing.id);
          if (trip.startDate < existing.startDate) existing.startDate = trip.startDate;
          if (trip.endDate > existing.endDate) existing.endDate = trip.endDate;
          mergedTripCount++;
        } else {
          keptTrips.push({ ...trip });
        }
      }

      if (mergedTripCount === 0) return prev;

      const mergedItems: ItineraryItem[] = [];
      for (const item of prev.items) {
        const targetTripId = idRemap.get(item.tripId) || item.tripId;
        const candidate = { ...item, tripId: targetTripId };
        const matched = findMatchingItem(
          candidate,
          mergedItems.filter((m) => m.tripId === targetTripId)
        );
        if (matched) {
          const idx = mergedItems.findIndex((m) => m.id === matched.id);
          if (idx !== -1) mergedItems[idx] = mergeItineraryItem(mergedItems[idx], candidate);
        } else {
          mergedItems.push(candidate);
        }
      }

      const mergedAlerts: TravelAlert[] = [];
      for (const alert of prev.alerts) {
        const targetTripId = idRemap.get(alert.tripId) || alert.tripId;
        const candidate = { ...alert, tripId: targetTripId };
        const matched = findMatchingAlert(
          candidate,
          mergedAlerts.filter((a) => a.tripId === targetTripId)
        );
        if (!matched) mergedAlerts.push(candidate);
      }

      const remappedActive = idRemap.get(settings.activeTripId);
      if (remappedActive) {
        updateSettings({ activeTripId: remappedActive });
      }

      return {
        ...prev,
        updatedAt: now,
        trips: keptTrips,
        items: mergedItems,
        alerts: mergedAlerts,
      };
    });

    if (mergedTripCount > 0) {
      showToast(`Merged ${mergedTripCount} duplicate ${mergedTripCount === 1 ? 'trip' : 'trips'} cleanly`);
    }
  };

  const handleAddAlert = (input: {
    tripId: string;
    title: string;
    message: string;
    severity: AlertSeverity;
    triggerTime?: string;
  }) => {
    const alert: TravelAlert = {
      id: uid('alert'),
      tripId: input.tripId,
      title: input.title,
      message: input.message,
      severity: input.severity,
      triggerTime: input.triggerTime,
      dismissed: false,
      source: 'manual',
      createdAt: new Date().toISOString(),
    };
    commitData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      alerts: [alert, ...prev.alerts],
    }));
    showToast('Travel alert added');
  };

  const handleToggleDismissAlert = (alertId: string, dismissed: boolean) => {
    commitData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      alerts: prev.alerts.map((a) =>
        a.id === alertId ? { ...a, dismissed } : a
      ),
    }));
  };

  const handleUpdateItem = (updated: ItineraryItem) => {
    commitData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      items: prev.items.map((i) => (i.id === updated.id ? updated : i)),
    }));
    showToast(`Saved "${updated.title}"`);
  };

  const handleUpdateItemStatus = (itemId: string, status: ItemStatus) => {
    commitData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      items: prev.items.map((i) =>
        i.id === itemId
          ? { ...i, status, updatedAt: new Date().toISOString() }
          : i
      ),
    }));
    showToast(`Status set to ${status}`);
  };

  const handleDeleteItem = (itemId: string) => {
    commitData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      items: prev.items.filter((i) => i.id !== itemId),
    }));
    showToast('Item removed');
  };

  const handleCreateTrip = (trip: Trip) => {
    commitData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      trips: [...prev.trips, trip],
    }));
    updateSettings({ activeTripId: trip.id });
    const days = getTripDays(trip.startDate, trip.endDate);
    setSelectedDay(days.includes(todayKey) ? todayKey : days[0] || 'all');
    setTab('home');
    showToast(`Trip "${trip.name}" created`);
  };

  const handleDeleteTrip = (tripId: string) => {
    commitData((prev) => {
      const remaining = prev.trips.filter((t) => t.id !== tripId);
      if (settings.activeTripId === tripId && remaining[0]) {
        updateSettings({ activeTripId: remaining[0].id });
      }
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        trips: remaining,
        items: prev.items.filter((i) => i.tripId !== tripId),
        alerts: prev.alerts.filter((a) => a.tripId !== tripId),
      };
    });
    showToast('Trip deleted');
  };

  const handleTriggerInstall = async () => {
    if (!deferredInstall) return;
    await deferredInstall.prompt();
    setDeferredInstall(null);
  };

  return (
    <div className="app-viewport">
      <div className="app-shell">
        {toast && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}

        <header className="hero-header">
          <div className="hero-top-row">
            <div className="brand-mark">
              <span className="brand-dot" />
              Trip App by DaValid
            </div>
            <div className="header-controls">
              <button
                id="theme-toggle-btn"
                className="theme-toggle"
                onClick={toggleTheme}
                aria-label={`Switch to ${settings.theme === 'dark' ? 'light' : 'dark'} mode`}
              >
                {settings.theme === 'dark' ? (
                  <>
                    <Sun size={14} /> Light
                  </>
                ) : (
                  <>
                    <Moon size={14} /> Dark
                  </>
                )}
              </button>
            </div>
          </div>

          <h1 className="trip-title">
            {activeTrip ? activeTrip.name : 'Your Journeys'}
          </h1>

          {activeTrip && (
            <div className="trip-meta-row">
              <span className="trip-meta-item">
                <MapPin size={13} /> {activeTrip.destination}
              </span>
              <span className="trip-meta-item">
                <Calendar size={13} />{' '}
                {formatDateRange(activeTrip.startDate, activeTrip.endDate)}
              </span>
            </div>
          )}

          {tab === 'home' && tripDays.length > 0 && (
            <div className="day-strip" role="tablist" aria-label="Select trip day">
              {tripDays.map((day) => {
                const isToday = day === todayKey;
                return (
                  <button
                    key={day}
                    role="tab"
                    aria-selected={selectedDay === day}
                    className={`day-pill ${selectedDay === day ? 'active' : ''}`}
                    onClick={() => setSelectedDay(day)}
                  >
                    {isToday && <span className="day-pill-dot" />}
                    {isToday ? `Today · ${formatDayHeading(day)}` : formatDayHeading(day)}
                  </button>
                );
              })}
              <button
                role="tab"
                aria-selected={selectedDay === 'all'}
                className={`day-pill ${selectedDay === 'all' ? 'active' : ''}`}
                onClick={() => setSelectedDay('all')}
              >
                All Days
              </button>
            </div>
          )}
        </header>

        <main className="main-content" aria-busy={!loaded}>
          {tab === 'home' && (
            <BubblesHomeView
              selectedDay={selectedDay}
              todayKey={todayKey}
              dayItems={tripItems}
              tripItems={tripItems}
              activeAlertCount={activeAlertCount}
              onOpenCategory={(cat) => {
                setFocusItemId(null);
                setOpenCategory(cat);
              }}
              onGoAlerts={() => setTab('alerts')}
            />
          )}

          {tab === 'timetable' && activeTrip && (
            <TimetableView
              trip={activeTrip}
              items={tripItems}
              selectedDay={selectedDay}
              todayKey={todayKey}
              onSelectDay={(d) => setSelectedDay(d)}
              onSelectItem={(item) => {
                setFocusItemId(item.id);
                setOpenCategory(item.category);
              }}
              onCopyCode={(code) => handleCopy(code, 'Confirmation')}
              onGoAdd={() => {
                setAddInitialTab('manual');
                setTab('add');
              }}
            />
          )}

          {tab === 'alerts' && activeTrip && (
            <AlertsView
              tripId={activeTrip.id}
              alerts={tripAlerts}
              onAddAlert={handleAddAlert}
              onToggleDismiss={handleToggleDismissAlert}
              onNotifyToast={showToast}
            />
          )}

          {tab === 'add' && activeTrip && (
            <AddImportView
              key={`${addInitialTab}-${addInitialCategory}-${sharedRawText ? 'shared' : 'plain'}`}
              trip={activeTrip}
              initialCategory={addInitialCategory}
              initialTab={addInitialTab}
              initialRawText={sharedRawText}
              settings={settings}
              onUpdateSettings={updateSettings}
              onAddManualItem={handleAddManualItem}
              onImportItems={handleImportItems}
              onStageAiBundle={(bundle) => setPendingAiBundle(bundle)}
              onCopyText={handleCopy}
              onDoneNavigate={() => setTab('home')}
            />
          )}

          {tab === 'trips' && (
            <TripsSettingsView
              data={data}
              activeTripId={activeTrip?.id || ''}
              installPromptAvailable={Boolean(deferredInstall)}
              onTriggerInstall={handleTriggerInstall}
              onSelectTrip={handleSelectTrip}
              onCreateTrip={handleCreateTrip}
              onDeleteTrip={handleDeleteTrip}
              onMergeDuplicateTrips={handleMergeDuplicateTrips}
              onRestoreBackup={(incoming) => {
                setData(incoming);
                void saveStoreData(incoming);
                if (incoming.trips[0]) handleSelectTrip(incoming.trips[0].id);
              }}
              onNotifyToast={showToast}
            />
          )}
        </main>

        <nav className="bottom-nav" aria-label="Primary navigation">
          <button
            id="nav-home"
            className={`nav-item ${tab === 'home' ? 'active' : ''}`}
            onClick={() => setTab('home')}
          >
            <Compass size={20} />
            Home
          </button>
          <button
            id="nav-timetable"
            className={`nav-item ${tab === 'timetable' ? 'active' : ''}`}
            onClick={() => setTab('timetable')}
          >
            <Clock size={20} />
            Timetable
          </button>
          <button
            id="nav-alerts"
            className={`nav-item ${tab === 'alerts' ? 'active' : ''}`}
            onClick={() => setTab('alerts')}
          >
            <Bell size={20} />
            {activeAlertCount > 0 && (
              <span className="nav-badge">{activeAlertCount}</span>
            )}
            Alerts
          </button>
          <button
            id="nav-add"
            className={`nav-item ${tab === 'add' ? 'active' : ''}`}
            onClick={() => {
              setAddInitialTab('ai');
              setTab('add');
            }}
          >
            <PlusCircle size={20} />
            Add / AI
          </button>
          <button
            id="nav-trips"
            className={`nav-item ${tab === 'trips' ? 'active' : ''}`}
            onClick={() => setTab('trips')}
          >
            <FolderKanban size={20} />
            Trips
          </button>
        </nav>

        <CategoryBubbleSheet
          key={`${openCategory || 'closed'}-${focusItemId || 'none'}`}
          category={openCategory}
          focusItemId={focusItemId}
          selectedDay={selectedDay}
          todayKey={todayKey}
          itemsForTrip={tripItems}
          onClose={() => {
            setOpenCategory(null);
            setFocusItemId(null);
          }}
          onCopyCode={(code) => handleCopy(code, 'Confirmation')}
          onUpdateItem={handleUpdateItem}
          onUpdateStatus={handleUpdateItemStatus}
          onDelete={handleDeleteItem}
          onQuickAdd={(cat) => {
            setAddInitialCategory(cat);
            setAddInitialTab('manual');
            setTab('add');
          }}
        />

        <AiImportReviewSheet
          key={pendingAiBundle ? `review-${pendingAiBundle.items.length}-${pendingAiBundle.alerts.length}` : 'none'}
          bundle={pendingAiBundle}
          trips={data.trips}
          activeTripId={activeTrip?.id || ''}
          allItems={data.items}
          allAlerts={data.alerts}
          onClose={() => setPendingAiBundle(null)}
          onConfirm={handleConfirmAiBundle}
        />
      </div>
    </div>
  );
}
