import { classifyCalendarEvent, type RawCalendarEvent } from './ics';
import type { ItineraryItem } from '../types';

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: { access_token?: string; error?: string }) => void;
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
        };
      };
    };
  }
}

let gisScriptPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (gisScriptPromise) return gisScriptPromise;

  gisScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Unable to load Google Identity Services (offline?)'));
    document.head.appendChild(script);
  });

  return gisScriptPromise;
}

function normalizeGoogleDateTime(entry?: { dateTime?: string; date?: string }): string {
  if (!entry) return '';
  if (entry.dateTime) {
    // Keep YYYY-MM-DDTHH:mm local wall time from RFC3339
    const m = entry.dateTime.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/);
    if (m) return m[1];
  }
  if (entry.date) {
    return `${entry.date}T09:00`;
  }
  return '';
}

export async function fetchGoogleCalendarEvents(options: {
  clientId: string;
  tripId: string;
  timeMinDate: string;
  timeMaxDate: string;
}): Promise<ItineraryItem[]> {
  if (!options.clientId.trim()) {
    throw new Error('Enter your Google OAuth Client ID first, or use instant .ics import below.');
  }

  await loadGoogleIdentityScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services did not initialize.');
  }

  const accessToken = await new Promise<string>((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: options.clientId.trim(),
      scope: 'https://www.googleapis.com/auth/calendar.readonly',
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error || 'Google sign-in was cancelled.'));
        } else {
          resolve(resp.access_token);
        }
      },
    });
    tokenClient.requestAccessToken({ prompt: 'consent' });
  });

  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin: new Date(`${options.timeMinDate}T00:00:00Z`).toISOString(),
    timeMax: new Date(`${options.timeMaxDate}T23:59:59Z`).toISOString(),
    maxResults: '100',
  });

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google Calendar API error (${res.status}): ${text.slice(0, 140)}`);
  }

  const payload = (await res.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      description?: string;
      location?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  };

  const rawEvents: RawCalendarEvent[] = (payload.items || [])
    .filter((ev) => ev.summary && (ev.start?.dateTime || ev.start?.date))
    .map((ev) => ({
      uid: ev.id,
      summary: ev.summary || 'Calendar Event',
      description: ev.description,
      location: ev.location,
      start: normalizeGoogleDateTime(ev.start),
      end: normalizeGoogleDateTime(ev.end) || undefined,
    }));

  return rawEvents.map((ev) => classifyCalendarEvent(ev, options.tripId, 'google_calendar'));
}
