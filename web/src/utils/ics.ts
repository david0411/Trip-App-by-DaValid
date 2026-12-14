import { uid } from '../storage/db';
import type { ItemCategory, ItemDetails, ItineraryItem, Trip } from '../types';

export interface RawCalendarEvent {
  uid?: string;
  summary: string;
  description?: string;
  location?: string;
  start: string;
  end?: string;
}

export const SAMPLE_GOOGLE_CALENDAR_ICS = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Google Inc//Google Calendar 70.9054//EN
BEGIN:VEVENT
UID:gcal-stay-aman-tokyo@google.com
SUMMARY:Check-in Aman Tokyo Hotel
DTSTART:20261218T150000
DTEND:20261220T120000
LOCATION:The Otemachi Tower, 1-5-6 Otemachi, Chiyoda-ku, Tokyo
DESCRIPTION:Deluxe Room Imperial Palace View. Confirmation: AMN88210
END:VEVENT
BEGIN:VEVENT
UID:gcal-dinner-den@google.com
SUMMARY:Den Tokyo Tasting Menu Dinner
DTSTART:20261219T190000
DTEND:20261219T213000
LOCATION:2-3-18 Jingumae, Shibuya-ku, Tokyo
DESCRIPTION:Reservation for 2. Confirmation: DEN4419
END:VEVENT
BEGIN:VEVENT
UID:gcal-flight-cx549@google.com
SUMMARY:Flight CX 549 HND to HKG
DTSTART:20261220T162500
DTEND:20261220T204500
LOCATION:Haneda Airport Terminal 3
DESCRIPTION:Cathay Pacific return flight. Confirmation: WYP74K Gate 114 Seat 14A
END:VEVENT
END:VCALENDAR`;

function unfoldIcsLines(icsText: string): string[] {
  const normalized = icsText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');
  const unfolded: string[] = [];
  for (const line of rawLines) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] += line.slice(1);
    } else {
      unfolded.push(line);
    }
  }
  return unfolded;
}

function unescapeIcsText(val: string): string {
  return val
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseIcsDateTime(raw: string): string {
  const clean = raw.trim();
  const dtMatch = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/);
  if (dtMatch) {
    const [, y, m, d, hh, mm] = dtMatch;
    return `${y}-${m}-${d}T${hh}:${mm}`;
  }
  const dMatch = clean.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dMatch) {
    const [, y, m, d] = dMatch;
    return `${y}-${m}-${d}T09:00`;
  }
  return clean;
}

export function parseIcsEvents(icsText: string): RawCalendarEvent[] {
  const lines = unfoldIcsLines(icsText);
  const events: RawCalendarEvent[] = [];
  let current: Partial<RawCalendarEvent> | null = null;

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      current = {};
      continue;
    }
    if (line === 'END:VEVENT') {
      if (current && current.summary && current.start) {
        events.push({
          uid: current.uid,
          summary: current.summary,
          description: current.description,
          location: current.location,
          start: current.start,
          end: current.end,
        });
      }
      current = null;
      continue;
    }
    if (!current) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const keyPart = line.slice(0, colonIdx).toUpperCase();
    const key = keyPart.split(';')[0];
    const value = line.slice(colonIdx + 1);

    if (key === 'UID') current.uid = value.trim();
    else if (key === 'SUMMARY') current.summary = unescapeIcsText(value);
    else if (key === 'DESCRIPTION') current.description = unescapeIcsText(value);
    else if (key === 'LOCATION') current.location = unescapeIcsText(value);
    else if (key === 'DTSTART') current.start = parseIcsDateTime(value);
    else if (key === 'DTEND') current.end = parseIcsDateTime(value);
  }

  return events;
}

export function classifyCalendarEvent(
  event: RawCalendarEvent,
  tripId: string,
  source: 'google_calendar' | 'ics' = 'ics'
): ItineraryItem {
  const haystack = `${event.summary} ${event.description ?? ''} ${event.location ?? ''}`;
  const lower = haystack.toLowerCase();

  let category: ItemCategory = 'event';
  const details: ItemDetails = {};

  const confMatch = haystack.match(
    /(?:confirmation|booking|pnr|ref|reservation|locator)[\s#:-]*([A-Z0-9]{4,12})/i
  );
  const confirmationCode = confMatch ? confMatch[1].toUpperCase() : undefined;

  const flightNoMatch = haystack.match(/\b([A-Z]{2}\s?\d{2,4})\b/);
  const routeMatch = haystack.match(/\b([A-Z]{3})\s*(?:->|→|to|-)\s*([A-Z]{3})\b/);

  if (
    /\b(flight|airline|boarding|airways|airport|fly|terminal)\b/i.test(haystack) ||
    (flightNoMatch && routeMatch)
  ) {
    category = 'flight';
    if (flightNoMatch) details.flightNumber = flightNoMatch[1].replace(/\s+/, ' ');
    if (routeMatch) {
      details.originCode = routeMatch[1];
      details.destinationCode = routeMatch[2];
    }
    const gateMatch = haystack.match(/\bgate\s*([A-Z]?\d{1,3}[A-Z]?)\b/i);
    if (gateMatch) details.gate = gateMatch[1].toUpperCase();
    const seatMatch = haystack.match(/\bseat\s*(\d{1,2}[A-K])\b/i);
    if (seatMatch) details.seat = seatMatch[1].toUpperCase();
    const termMatch = haystack.match(/\bterminal\s*([A-Z0-9]{1,3})\b/i);
    if (termMatch) details.terminal = termMatch[1].toUpperCase();
  } else if (
    /\b(hotel|ryokan|airbnb|resort|hostel|check-in|check in|stay|inn|suites|villa|marriott|hilton|hyatt|aman|hoshinoya)\b/i.test(
      lower
    )
  ) {
    category = 'accommodation';
    const roomMatch = haystack.match(/\b(king|queen|twin|suite|deluxe|standard|tatami)[^.,\n]*/i);
    if (roomMatch) details.roomType = roomMatch[0].trim();
  } else if (
    /\b(train|shinkansen|rail|express|ferry|shuttle|transfer|taxi|uber|car rental|bus|metro|subway|eurostar|haruka|narita express)\b/i.test(
      lower
    )
  ) {
    category = 'transportation';
    if (/shinkansen/i.test(lower)) details.transitType = 'shinkansen';
    else if (/train|rail|express|eurostar|haruka/i.test(lower)) details.transitType = 'train';
    else if (/ferry|boat/i.test(lower)) details.transitType = 'ferry';
    else if (/taxi|uber|lyft/i.test(lower)) details.transitType = 'taxi';
    else if (/car rental/i.test(lower)) details.transitType = 'car';
    else if (/bus|coach/i.test(lower)) details.transitType = 'bus';
    else if (/transfer|shuttle/i.test(lower)) details.transitType = 'transfer';
    else details.transitType = 'train';
    const seatMatch = haystack.match(/\bseat\s*([A-Z0-9-]{2,6})\b/i);
    if (seatMatch) details.seat = seatMatch[1].toUpperCase();
    const carMatch = haystack.match(/\bcar\s*(\d{1,2})\b/i);
    if (carMatch) details.carNumber = carMatch[1];
  } else if (
    /\b(dinner|lunch|breakfast|restaurant|omakase|kaiseki|reservation|table|bistro|cafe|tasting menu|ramen|sushi|food|coffee|brunch|bar)\b/i.test(
      lower
    )
  ) {
    category = 'food';
    const partyMatch = haystack.match(/\b(?:for|party of|guests?)\s*(\d{1,2})\b/i);
    if (partyMatch) details.partySize = Number(partyMatch[1]);
  } else {
    category = 'event';
  }

  const now = new Date().toISOString();
  return {
    id: uid('item'),
    tripId,
    category,
    title: event.summary,
    startTime: event.start,
    endTime: event.end,
    location: event.location,
    address: event.location,
    confirmationCode,
    status: 'confirmed',
    notes: event.description,
    source,
    externalId: event.uid,
    details: Object.keys(details).length > 0 ? details : undefined,
    createdAt: now,
    updatedAt: now,
  };
}

function formatIcsDateTime(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return '20261214T090000';
  return `${m[1]}${m[2]}${m[3]}T${m[4]}${m[5]}00`;
}

function escapeIcs(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function exportTripToIcs(trip: Trip, items: ItineraryItem[]): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Trip App by DaValid//EN',
    `X-WR-CALNAME:${escapeIcs(trip.name)}`,
  ];

  for (const item of items) {
    const descParts: string[] = [];
    if (item.provider) descParts.push(`Provider: ${item.provider}`);
    if (item.confirmationCode) descParts.push(`Confirmation: ${item.confirmationCode}`);
    if (item.details?.flightNumber) descParts.push(`Flight: ${item.details.flightNumber}`);
    if (item.details?.gate) descParts.push(`Gate: ${item.details.gate}`);
    if (item.details?.seat) descParts.push(`Seat: ${item.details.seat}`);
    if (item.notes) descParts.push(item.notes);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${item.id}@waypoint.app`);
    lines.push(`SUMMARY:${escapeIcs(item.title)}`);
    lines.push(`DTSTART:${formatIcsDateTime(item.startTime)}`);
    if (item.endTime) lines.push(`DTEND:${formatIcsDateTime(item.endTime)}`);
    if (item.address || item.location) {
      lines.push(`LOCATION:${escapeIcs(item.address || item.location || '')}`);
    }
    if (descParts.length > 0) {
      lines.push(`DESCRIPTION:${escapeIcs(descParts.join('\n'))}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
