import { uid } from '../storage/db';
import type {
  AlertSeverity,
  ItemCategory,
  ItemDetails,
  ItemImage,
  ItemLink,
  ItineraryItem,
  TravelAlert,
  Trip,
} from '../types';
import { getTodayDateKey } from './format';
import { classifyCalendarEvent, parseIcsEvents } from './ics';
import { normalizeExternalUrl, normalizeImageSrc } from './media';

export interface AiImportBundle {
  trip?: Omit<Trip, 'id' | 'createdAt' | 'updatedAt'>;
  items: ItineraryItem[];
  alerts: TravelAlert[];
}

export type SmartPasteResult =
  | { kind: 'bundle'; bundle: AiImportBundle; detectedAs: 'magic_link' | 'ai_json' | 'ics' }
  | { kind: 'raw_text'; text: string };

export interface AttachmentPart {
  name: string;
  mimeType: string;
  base64: string;
  dataUrl?: string;
}

function normalizeCategory(raw: unknown): ItemCategory {
  const s = String(raw || '').toLowerCase().trim();
  if (s === 'flight' || s === 'flights') return 'flight';
  if (s === 'accommodation' || s === 'hotel' || s === 'stay' || s === 'stays') return 'accommodation';
  if (s === 'transportation' || s === 'transport' || s === 'transit' || s === 'train') return 'transportation';
  if (s === 'food' || s === 'dining' || s === 'restaurant' || s === 'booking' || s === 'meal') return 'food';
  return 'event';
}

function normalizeSeverity(raw: unknown): AlertSeverity {
  const s = String(raw || '').toLowerCase().trim();
  if (s === 'urgent' || s === 'high' || s === 'critical') return 'urgent';
  if (s === 'warning' || s === 'medium') return 'warning';
  return 'info';
}

function toUtf8Base64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromUtf8Base64Url(b64url: string): string {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function normalizeLinks(rawLinks: unknown, fallbackUrl?: unknown): ItemLink[] {
  const links: ItemLink[] = [];
  if (Array.isArray(rawLinks)) {
    for (const entry of rawLinks) {
      if (typeof entry === 'string') {
        const safe = normalizeExternalUrl(entry);
        if (safe) links.push({ id: uid('lnk'), label: safe.replace(/^https?:\/\//, '').slice(0, 32), url: safe });
      } else if (entry && typeof entry === 'object') {
        const obj = entry as Record<string, unknown>;
        const safe = normalizeExternalUrl(String(obj.url || obj.href || ''));
        if (safe) {
          links.push({
            id: uid('lnk'),
            label: String(obj.label || obj.title || safe.replace(/^https?:\/\//, '').slice(0, 32)).trim(),
            url: safe,
          });
        }
      }
    }
  }
  if (fallbackUrl && typeof fallbackUrl === 'string') {
    const safe = normalizeExternalUrl(fallbackUrl);
    if (safe && !links.some((l) => l.url === safe)) {
      links.push({ id: uid('lnk'), label: 'Website', url: safe });
    }
  }
  return links;
}

function normalizeImages(rawImages: unknown): ItemImage[] {
  const images: ItemImage[] = [];
  if (Array.isArray(rawImages)) {
    for (const entry of rawImages) {
      if (typeof entry === 'string') {
        const safe = normalizeImageSrc(entry);
        if (safe) images.push({ id: uid('img'), src: safe });
      } else if (entry && typeof entry === 'object') {
        const obj = entry as Record<string, unknown>;
        const safe = normalizeImageSrc(String(obj.src || obj.url || ''));
        if (safe) {
          images.push({
            id: uid('img'),
            caption: obj.caption ? String(obj.caption).trim() : undefined,
            src: safe,
          });
        }
      }
    }
  }
  return images;
}

function normalizeRawJsonToBundle(parsed: unknown, tripId: string): AiImportBundle {
  const now = new Date().toISOString();
  const today = getTodayDateKey();

  let rawTrip: Record<string, unknown> | undefined;
  let rawItems: Array<Record<string, unknown>> = [];
  let rawAlerts: Array<Record<string, unknown>> = [];

  if (Array.isArray(parsed)) {
    rawItems = parsed as Array<Record<string, unknown>>;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (obj.trip && typeof obj.trip === 'object') {
      rawTrip = obj.trip as Record<string, unknown>;
    }
    if (Array.isArray(obj.items)) {
      rawItems = obj.items as Array<Record<string, unknown>>;
    } else if (obj.title && (obj.category || obj.startTime)) {
      rawItems = [obj];
    }
    if (Array.isArray(obj.alerts)) {
      rawAlerts = obj.alerts as Array<Record<string, unknown>>;
    }
  }

  const items: ItineraryItem[] = rawItems
    .filter((r) => r && typeof r === 'object' && r.title)
    .map((r) => {
      const dObj = (r.details && typeof r.details === 'object'
        ? r.details
        : {}) as Record<string, unknown>;
      const details: ItemDetails = {
        ...dObj,
        flightNumber: (dObj.flightNumber ?? r.flightNumber) as string | undefined,
        originCode: (dObj.originCode ?? r.originCode) as string | undefined,
        originCity: (dObj.originCity ?? r.originCity) as string | undefined,
        destinationCode: (dObj.destinationCode ?? r.destinationCode) as string | undefined,
        destinationCity: (dObj.destinationCity ?? r.destinationCity) as string | undefined,
        terminal: (dObj.terminal ?? r.terminal) as string | undefined,
        gate: (dObj.gate ?? r.gate) as string | undefined,
        seat: (dObj.seat ?? r.seat) as string | undefined,
        roomType: (dObj.roomType ?? r.roomType) as string | undefined,
        platform: (dObj.platform ?? r.platform) as string | undefined,
        carNumber: (dObj.carNumber ?? r.carNumber) as string | undefined,
        partySize:
          dObj.partySize !== undefined
            ? Number(dObj.partySize)
            : r.partySize !== undefined
            ? Number(r.partySize)
            : undefined,
      };
      Object.keys(details).forEach((k) => {
        if (details[k as keyof ItemDetails] === undefined) {
          delete details[k as keyof ItemDetails];
        }
      });

      const links = normalizeLinks(r.links, r.url ?? dObj.url);
      const images = normalizeImages(r.images);

      return {
        id: uid('item'),
        tripId,
        category: normalizeCategory(r.category),
        title: String(r.title).trim(),
        subtitle: r.subtitle ? String(r.subtitle).trim() : undefined,
        startTime: String(r.startTime || `${today}T12:00`).slice(0, 16),
        endTime: r.endTime ? String(r.endTime).slice(0, 16) : undefined,
        location: r.location ? String(r.location).trim() : undefined,
        address: r.address ? String(r.address).trim() : undefined,
        confirmationCode: r.confirmationCode
          ? String(r.confirmationCode).trim().toUpperCase()
          : undefined,
        provider: r.provider ? String(r.provider).trim() : undefined,
        notes: r.notes ? String(r.notes).trim() : undefined,
        links: links.length > 0 ? links : undefined,
        images: images.length > 0 ? images : undefined,
        status: 'confirmed',
        source: 'ai',
        details: Object.keys(details).length > 0 ? details : undefined,
        createdAt: now,
        updatedAt: now,
      };
    });

  const alerts: TravelAlert[] = rawAlerts
    .filter((a) => a && typeof a === 'object' && a.title)
    .map((a) => ({
      id: uid('alert'),
      tripId,
      title: String(a.title).trim(),
      message: String(a.message || a.title).trim(),
      severity: normalizeSeverity(a.severity),
      triggerTime: a.triggerTime ? String(a.triggerTime).slice(0, 16) : undefined,
      dismissed: false,
      source: 'ai',
      createdAt: now,
    }));

  const trip =
    rawTrip && rawTrip.name
      ? {
          name: String(rawTrip.name).trim(),
          destination: String(rawTrip.destination || rawTrip.name).trim(),
          startDate: String(rawTrip.startDate || today).slice(0, 10),
          endDate: String(rawTrip.endDate || rawTrip.startDate || today).slice(0, 10),
        }
      : undefined;

  return { trip, items, alerts };
}

export function encodeMagicImportLink(
  payload: {
    trip?: { name: string; destination: string; startDate: string; endDate: string };
    items?: Array<Record<string, unknown>>;
    alerts?: Array<Record<string, unknown>>;
  },
  baseUrl?: string
): string {
  const origin =
    baseUrl ||
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://your-waypoint-app.pages.dev/');
  const encoded = toUtf8Base64Url(JSON.stringify(payload));
  return `${origin.replace(/#.*$/, '')}#import=${encoded}`;
}

function tryParseJsonCandidates(rawToken: string): unknown | null {
  const cleaned = rawToken.trim();
  const candidates: string[] = [];

  // 1. Base64URL / Base64 decoded UTF-8
  try {
    candidates.push(fromUtf8Base64Url(cleaned));
  } catch {
    // not base64
  }

  // 2. Standard URI-decoded JSON (%7B...%7D)
  try {
    candidates.push(decodeURIComponent(cleaned));
  } catch {
    // malformed percent sequence
  }

  // 3. Query-form URI-decoded (+ as space)
  try {
    candidates.push(decodeURIComponent(cleaned.replace(/\+/g, '%20')));
  } catch {
    // ignore
  }

  // 4. Raw JSON directly (some mobile browsers pass unencoded braces/quotes in hash)
  candidates.push(cleaned);

  for (const candidate of candidates) {
    const trimmed = candidate.trim();
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) continue;
    try {
      return JSON.parse(trimmed);
    } catch {
      // try next decoding strategy
    }
  }
  return null;
}

export function decodeMagicImportFromUrl(
  urlOrHash: string,
  tripId: string
): AiImportBundle | null {
  let rawToken: string | null = null;

  // Prefer hash (#import=...) taking the full remainder so nested '&' inside URLs don't truncate JSON
  const hashIdx = urlOrHash.indexOf('#import=');
  if (hashIdx !== -1) {
    rawToken = urlOrHash.slice(hashIdx + '#import='.length).trim();
    // If pasted inside a longer chat message, trim trailing whitespace/newlines only when base64
    if (/^[A-Za-z0-9\-_=]+[\s\n]/.test(rawToken)) {
      rawToken = rawToken.split(/[\s\n]/)[0];
    }
  } else {
    const qMatch = urlOrHash.match(/(?:\?|&)import=([^&#\s]+)/);
    if (qMatch) rawToken = qMatch[1].trim();
  }

  if (!rawToken) return null;
  const parsed = tryParseJsonCandidates(rawToken);
  if (!parsed) return null;

  const bundle = normalizeRawJsonToBundle(parsed, tripId);
  if (bundle.items.length === 0 && bundle.alerts.length === 0 && !bundle.trip) {
    return null;
  }
  return bundle;
}

function extractJsonBlock(text: string): string | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();

  const firstBrace = text.indexOf('{');
  const firstBracket = text.indexOf('[');
  const start =
    firstBrace === -1
      ? firstBracket
      : firstBracket === -1
      ? firstBrace
      : Math.min(firstBrace, firstBracket);
  if (start === -1) return null;

  const lastBrace = text.lastIndexOf('}');
  const lastBracket = text.lastIndexOf(']');
  const end = Math.max(lastBrace, lastBracket);
  if (end <= start) return null;
  return text.slice(start, end + 1).trim();
}

export function parseAiClipboardInput(raw: string, tripId: string): SmartPasteResult {
  const trimmed = raw.trim();

  const fromLink = decodeMagicImportFromUrl(trimmed, tripId);
  if (fromLink) {
    return { kind: 'bundle', bundle: fromLink, detectedAs: 'magic_link' };
  }

  if (trimmed.includes('BEGIN:VEVENT')) {
    const events = parseIcsEvents(trimmed);
    if (events.length > 0) {
      const items = events.map((ev) => classifyCalendarEvent(ev, tripId, 'ics'));
      return {
        kind: 'bundle',
        bundle: { items, alerts: [] },
        detectedAs: 'ics',
      };
    }
  }

  const candidateJson = extractJsonBlock(trimmed);
  if (candidateJson) {
    try {
      const parsed = JSON.parse(candidateJson);
      const bundle = normalizeRawJsonToBundle(parsed, tripId);
      if (bundle.items.length > 0 || bundle.alerts.length === 0 ? bundle.items.length > 0 : false) {
        return { kind: 'bundle', bundle, detectedAs: 'ai_json' };
      }
      if (bundle.alerts.length > 0) {
        return { kind: 'bundle', bundle, detectedAs: 'ai_json' };
      }
    } catch {
      // Fall through to raw_text
    }
  }

  return { kind: 'raw_text', text: trimmed };
}

export function getPhoneAiCollectorPrompt(): string {
  const appBase =
    typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://david0411.github.io/Trip-App-by-DaValid/';

  return `You are my personal travel collector for Trip App by DaValid.
Whenever I share booking emails, screenshots, chat messages, or ask you to organize my trip, extract EVERY flight, accommodation, transportation leg, event, food/restaurant reservation, website link, image URL, and travel alert.

Use this exact JSON schema (24-hour ISO times YYYY-MM-DDTHH:mm):
{
  "trip": {
    "name": "Trip Name (optional, include only for a new trip)",
    "destination": "City, Country",
    "startDate": "YYYY-MM-DD",
    "endDate": "YYYY-MM-DD"
  },
  "items": [
    {
      "category": "flight | accommodation | transportation | event | food",
      "title": "Short clear title",
      "subtitle": "Short secondary summary",
      "startTime": "YYYY-MM-DDTHH:mm",
      "endTime": "YYYY-MM-DDTHH:mm",
      "location": "Airport, station, venue, or neighborhood",
      "address": "Full street address",
      "confirmationCode": "PNR / booking code",
      "provider": "Airline, hotel, rail, or restaurant",
      "notes": "Useful tips, baggage, check-in info",
      "links": [{ "label": "Official Website / Booking", "url": "https://..." }],
      "images": [{ "caption": "Ticket / Photo", "src": "https://..." }],
      "details": {
        "originCode": "HKG",
        "destinationCode": "KIX",
        "terminal": "T1",
        "gate": "42",
        "seat": "14A",
        "roomType": "King Room",
        "platform": "Track 4",
        "carNumber": "Car 4",
        "partySize": 2
      }
    }
  ],
  "alerts": [
    {
      "title": "Short alert headline",
      "message": "Actionable reminder",
      "severity": "urgent | warning | info",
      "triggerTime": "YYYY-MM-DDTHH:mm"
    }
  ]
}

HOW TO OUTPUT:
1. Build a clickable Magic Import Link by URL-encoding (encodeURIComponent) or Base64URL-encoding the minified JSON and appending it to:
   ${appBase}#import=<ENCODED_JSON>
   Present it as a clickable link labeled "Import to Trip App by DaValid".
2. Also include the raw JSON code block below the link as a backup.`;
}

export function createSampleAiPayload(): Record<string, unknown> {
  const today = getTodayDateKey();
  return {
    items: [
      {
        category: 'food',
        title: 'Gion Duck Noodles',
        subtitle: 'Artisanal duck ramen lunch · Walk-in queue',
        startTime: `${today}T13:00`,
        endTime: `${today}T14:00`,
        location: 'Gion, Higashiyama Ward, Kyoto',
        address: '329 Gionmachi Kitagawa, Higashiyama Ward, Kyoto',
        confirmationCode: 'RAMEN-2',
        provider: 'Gion Duck Noodles',
        notes: 'Order the berry-infused duck ramen set.',
        links: [
          { label: 'Instagram & Menu', url: 'https://www.instagram.com/gionducknoodles/' },
        ],
        details: { partySize: 2 },
      },
      {
        category: 'event',
        title: 'Kiyomizu-dera Night Viewing',
        subtitle: 'Special winter temple illumination',
        startTime: `${today}T20:15`,
        endTime: `${today}T21:30`,
        location: 'Higashiyama Ward, Kyoto',
        address: '1-294 Kiyomizu, Higashiyama Ward, Kyoto',
        confirmationCode: 'KIYO-77',
        provider: 'Kiyomizu-dera',
        notes: 'Last admission at 21:00. Wear warm layers.',
        links: [
          { label: 'Kiyomizu-dera Official Site', url: 'https://www.kiyomizudera.or.jp/en/' },
        ],
      },
    ],
    alerts: [
      {
        title: 'Gate Updated: CX 506 → Gate 48',
        message: 'Boarding moved from Gate 42 to Gate 48 (North Satellite Concourse). Allow 10 extra minutes.',
        severity: 'urgent',
        triggerTime: `${today}T08:45`,
      },
    ],
  };
}

export async function extractWithGemini(options: {
  apiKey: string;
  text: string;
  attachments: AttachmentPart[];
  attachImagesToItems?: boolean;
  tripId: string;
  tripContext?: string;
}): Promise<AiImportBundle> {
  const key = options.apiKey.trim();
  if (!key) {
    throw new Error('Add your free Gemini API key first, or paste JSON from Gemini/ChatGPT/Claude above.');
  }
  if (!options.text.trim() && options.attachments.length === 0) {
    throw new Error('Paste a booking email/message or attach a screenshot first.');
  }

  const today = getTodayDateKey();
  const prompt = `${getPhoneAiCollectorPrompt()}

Current date: ${today}.
${options.tripContext ? `Active trip context: ${options.tripContext}` : ''}
Extract every travel item, helpful website links, and travel alerts from the provided text and/or screenshots.`;

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (options.text.trim()) {
    parts.push({ text: `\n--- USER TRAVEL INPUT ---\n${options.text.trim()}` });
  }
  for (const att of options.attachments) {
    parts.push({
      inline_data: {
        mime_type: att.mimeType,
        data: att.base64,
      },
    });
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    key
  )}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 160)}`);
  }

  const payload = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const modelText =
    payload.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('\n')
      .trim() || '';

  if (!modelText) {
    throw new Error('Gemini returned an empty response. Try clearer text or screenshot.');
  }

  const candidate = extractJsonBlock(modelText) || modelText;
  const parsed = JSON.parse(candidate);
  const bundle = normalizeRawJsonToBundle(parsed, options.tripId);

  // Optionally attach uploaded screenshots directly onto the extracted items so users can view them offline!
  if (options.attachImagesToItems && bundle.items.length > 0) {
    const imageAtts: ItemImage[] = options.attachments
      .filter((a) => a.mimeType.startsWith('image/') && a.dataUrl)
      .map((a) => ({
        id: uid('img'),
        caption: a.name.replace(/\.[^.]+$/, ''),
        src: a.dataUrl!,
      }));

    if (imageAtts.length > 0) {
      bundle.items[0] = {
        ...bundle.items[0],
        images: [...(bundle.items[0].images || []), ...imageAtts],
      };
    }
  }

  if (bundle.items.length === 0 && bundle.alerts.length === 0) {
    throw new Error('No travel items were detected. Try including dates, times, or booking details.');
  }

  return bundle;
}

export async function fileToAttachmentPart(file: File): Promise<AttachmentPart> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
  const comma = dataUrl.indexOf(',');
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;

  return {
    name: file.name,
    mimeType: file.type || 'image/jpeg',
    base64,
    dataUrl,
  };
}
