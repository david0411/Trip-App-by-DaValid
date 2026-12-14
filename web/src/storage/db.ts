import type { AppSettings, ItineraryItem, WaypointStoreData } from '../types';
import { createSampleBoardingPassDataUrl } from '../utils/media';

const DB_NAME = 'waypoint-offline-db';
const DB_VERSION = 1;
const STORE_NAME = 'state';
const DATA_KEY = 'waypoint-data';
const LS_DATA_KEY = 'waypoint.data.v3';
const LS_SETTINGS_KEY = 'waypoint.settings.v2';

function isoDayOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createSeedData(): WaypointStoreData {
  const now = new Date().toISOString();
  const tripId = 'trip-kyoto-tokyo-2026';
  const d0 = isoDayOffset(0);
  const d1 = isoDayOffset(1);
  const d2 = isoDayOffset(2);
  const d4 = isoDayOffset(4);

  return {
    version: 3,
    updatedAt: now,
    trips: [
      {
        id: tripId,
        name: 'Kyoto & Tokyo Winter Escape',
        destination: 'Kyoto & Tokyo, Japan',
        startDate: d0,
        endDate: d4,
        timezone: 'Asia/Tokyo',
        accentColor: '#C85A32',
        notes: 'Carry passport for JR Pass exchange and Suica top-up on arrival.',
        createdAt: now,
        updatedAt: now,
      },
    ],
    items: [
      {
        id: 'item-flight-cx506',
        tripId,
        category: 'flight',
        title: 'Cathay Pacific CX 506',
        subtitle: 'Hong Kong to Osaka Kansai',
        startTime: `${d0}T10:15`,
        endTime: `${d0}T14:50`,
        timezone: 'Asia/Tokyo',
        location: 'HKG Terminal 1 → KIX Terminal 1',
        address: 'Hong Kong International Airport, Chek Lap Kok',
        confirmationCode: 'WYP74K',
        status: 'confirmed',
        provider: 'Cathay Pacific',
        notes: 'Online check-in opens 48h prior. 2 × 23 kg checked luggage included.',
        links: [
          {
            id: 'lnk-cx506-1',
            label: 'Manage Booking (Cathay Pacific)',
            url: 'https://www.cathaypacific.com/cx/en_HK/manage-booking.html',
          },
          {
            id: 'lnk-cx506-2',
            label: 'HKG Flight Status',
            url: 'https://www.hongkongairport.com/en/flights/departures/passenger.page',
          },
        ],
        images: [
          {
            id: 'img-cx506-bp',
            caption: 'Mobile Boarding Pass · CX 506',
            src: createSampleBoardingPassDataUrl(),
          },
        ],
        source: 'manual',
        details: {
          flightNumber: 'CX 506',
          originCode: 'HKG',
          originCity: 'Hong Kong',
          destinationCode: 'KIX',
          destinationCity: 'Osaka Kansai',
          terminal: 'T1',
          gate: '42',
          seat: '14A',
          cabinClass: 'Premium Economy',
          baggage: '2 × 23 kg',
        },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'item-transit-haruka',
        tripId,
        category: 'transportation',
        title: 'JR Haruka Limited Express #34',
        subtitle: 'Kansai Airport → Kyoto Station',
        startTime: `${d0}T15:46`,
        endTime: `${d0}T17:06`,
        timezone: 'Asia/Tokyo',
        location: 'Kansai Airport Station, Track 4',
        address: 'Kansai Airport JR Station, Izumisano, Osaka',
        confirmationCode: 'JR-88412',
        status: 'confirmed',
        provider: 'JR West',
        notes: 'Pick up reserved seat ticket at the blue JR ticket machine using QR code.',
        links: [
          {
            id: 'lnk-haruka-1',
            label: 'JR West Haruka Info',
            url: 'https://www.westjr.co.jp/global/en/travel/shopping/access/train.html',
          },
        ],
        source: 'manual',
        details: {
          transitType: 'train',
          origin: 'Kansai Airport (KIX)',
          destination: 'Kyoto Station',
          platform: 'Track 4',
          carNumber: 'Car 4',
          seat: '6D',
        },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'item-stay-ryokan',
        tripId,
        category: 'accommodation',
        title: 'Hoshinoya Kyoto Riverside',
        subtitle: '2 nights · Tsukihashi Pavilion',
        startTime: `${d0}T17:30`,
        endTime: `${d2}T11:00`,
        timezone: 'Asia/Tokyo',
        location: 'Arashiyama, Kyoto',
        address: '11-2 Arashiyama Genrokuzancho, Nishikyo Ward, Kyoto',
        confirmationCode: 'HSK-20941',
        status: 'confirmed',
        provider: 'Hoshinoya',
        notes: 'Private riverboat check-in departs from Togetsukyo Bridge pier every 30 minutes.',
        links: [
          {
            id: 'lnk-hoshinoya-1',
            label: 'Hoshinoya Kyoto Website',
            url: 'https://hoshinoresorts.com/en/hotels/hoshinoyakyoto/',
          },
        ],
        source: 'manual',
        details: {
          roomType: 'Tsukihashi King Pavilion',
          guests: 2,
          checkInInfo: 'Check-in from 15:00 · Riverboat shuttle included',
          phone: '+81 50-3134-8091',
        },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'item-event-bamboo',
        tripId,
        category: 'event',
        title: 'Arashiyama Bamboo Illumination',
        subtitle: 'Evening lantern walk · Hanatouro',
        startTime: `${d0}T18:15`,
        endTime: `${d0}T19:15`,
        timezone: 'Asia/Tokyo',
        location: 'Sagaogurayama, Arashiyama',
        address: 'Arashiyama Bamboo Forest, Ukyo Ward, Kyoto',
        confirmationCode: 'KYN-1042',
        status: 'confirmed',
        provider: 'Kyoto Cultural Walk',
        notes: 'Meet guide by Togetsukyo North pier.',
        source: 'google_calendar',
        details: {
          ticketInfo: '2 Evening Passes',
        },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'item-food-kaiseki',
        tripId,
        category: 'food',
        title: 'Kikunoi Roan Kaiseki Dinner',
        subtitle: 'Seasonal winter tasting menu',
        startTime: `${d0}T19:45`,
        endTime: `${d0}T21:45`,
        timezone: 'Asia/Tokyo',
        location: 'Nakagyo Ward, Kyoto',
        address: '118 Saitocho, Shimogyo Ward, Kyoto 600-8012',
        confirmationCode: 'TBL-9921',
        status: 'confirmed',
        provider: 'Kikunoi Roan',
        notes: 'Counter seating confirmed. Inform staff of shellfish allergy on arrival.',
        links: [
          {
            id: 'lnk-kikunoi-1',
            label: 'Kikunoi Official Menu',
            url: 'https://kikunoi.jp/english/',
          },
        ],
        source: 'google_calendar',
        details: {
          partySize: 2,
          dressCode: 'Smart casual (no strong fragrance)',
          price: '¥24,000 / guest',
        },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'item-transit-shinkansen',
        tripId,
        category: 'transportation',
        title: 'Nozomi #22 Shinkansen',
        subtitle: 'Kyoto Station → Tokyo Station',
        startTime: `${d1}T12:02`,
        endTime: `${d1}T14:15`,
        timezone: 'Asia/Tokyo',
        location: 'Kyoto Station, Track 12',
        address: 'Higashishiokoji Kamadonocho, Shimogyo Ward, Kyoto',
        confirmationCode: 'EX-51209',
        status: 'confirmed',
        provider: 'JR Central SmartEX',
        notes: 'Mt. Fuji side seats (E). Linked to Apple Wallet IC card.',
        source: 'ai',
        details: {
          transitType: 'shinkansen',
          origin: 'Kyoto Station',
          destination: 'Tokyo Station',
          platform: 'Track 12',
          carNumber: 'Car 9',
          seat: '11E',
        },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'item-event-teamlab',
        tripId,
        category: 'event',
        title: 'teamLab Borderless Azabudai',
        subtitle: 'Timed Entry · Digital Art Museum',
        startTime: `${d1}T16:30`,
        endTime: `${d1}T18:30`,
        timezone: 'Asia/Tokyo',
        location: 'Azabudai Hills Garden Plaza B',
        address: '1-2-4 Azabudai, Minato-ku, Tokyo',
        confirmationCode: 'TLB-44820',
        status: 'confirmed',
        provider: 'teamLab',
        notes: 'Show QR ticket at B1 entrance. Wear flat shoes for mirrored rooms.',
        source: 'ai',
        details: {
          ticketInfo: '2 Adult Timed Entry Passes',
          url: 'https://www.teamlab.art/e/tokyo/',
        },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'item-food-den',
        tripId,
        category: 'food',
        title: 'Den Tokyo Tasting Menu',
        subtitle: 'Creative kaiseki · Counter seats',
        startTime: `${d1}T19:30`,
        endTime: `${d1}T22:00`,
        timezone: 'Asia/Tokyo',
        location: 'Jingumae, Shibuya-ku, Tokyo',
        address: '2-3-18 Jingumae, Shibuya-ku, Tokyo',
        confirmationCode: 'DEN-4419',
        status: 'confirmed',
        provider: 'Den Tokyo',
        notes: 'Reservation for 2 guests.',
        source: 'ai',
        details: {
          partySize: 2,
        },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'item-stay-aman',
        tripId,
        category: 'accommodation',
        title: 'Aman Tokyo — Otemachi',
        subtitle: '2 nights · Deluxe Palace View',
        startTime: `${d2}T15:00`,
        endTime: `${d4}T12:00`,
        timezone: 'Asia/Tokyo',
        location: 'Otemachi, Chiyoda-ku, Tokyo',
        address: 'The Otemachi Tower, 1-5-6 Otemachi, Chiyoda-ku, Tokyo',
        confirmationCode: 'AMN-88210',
        status: 'confirmed',
        provider: 'Aman Resorts',
        notes: 'Late checkout requested for 13:00.',
        source: 'google_calendar',
        details: {
          roomType: 'Deluxe Room Imperial Palace View',
          guests: 2,
        },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'item-flight-cx549',
        tripId,
        category: 'flight',
        title: 'Cathay Pacific CX 549',
        subtitle: 'Tokyo Haneda to Hong Kong',
        startTime: `${d4}T16:25`,
        endTime: `${d4}T20:45`,
        timezone: 'Asia/Tokyo',
        location: 'HND Terminal 3 → HKG Terminal 1',
        address: 'Haneda Airport Terminal 3, Ota City, Tokyo',
        confirmationCode: 'WYP74K',
        status: 'confirmed',
        provider: 'Cathay Pacific',
        notes: 'Cathay Pacific Lounge on Level 6 after security.',
        source: 'ai',
        details: {
          flightNumber: 'CX 549',
          originCode: 'HND',
          originCity: 'Tokyo Haneda',
          destinationCode: 'HKG',
          destinationCity: 'Hong Kong',
          terminal: 'T3',
          gate: '114',
          seat: '14A',
        },
        createdAt: now,
        updatedAt: now,
      },
    ],
    alerts: [
      {
        id: 'alert-checkin-cx506',
        tripId,
        itemId: 'item-flight-cx506',
        title: 'Online Check-in Open — CX 506',
        message:
          'Check in via Cathay Pacific app to confirm seat 14A and save your offline boarding pass.',
        severity: 'urgent',
        triggerTime: `${d0}T08:00`,
        dismissed: false,
        source: 'auto',
        createdAt: now,
      },
      {
        id: 'alert-riverboat',
        tripId,
        itemId: 'item-stay-ryokan',
        title: 'Last Riverboat Shuttle at 19:00',
        message:
          'Hoshinoya Kyoto check-in boat departs Togetsukyo pier every 30 min. Call +81 50-3134-8091 if Haruka is delayed.',
        severity: 'warning',
        triggerTime: `${d0}T15:30`,
        dismissed: false,
        source: 'ai',
        createdAt: now,
      },
      {
        id: 'alert-ic-card',
        tripId,
        title: 'Visit Japan Web QR Ready',
        message:
          'Save offline screenshots of your Immigration & Customs QR codes before landing at KIX.',
        severity: 'info',
        triggerTime: `${d0}T07:30`,
        dismissed: false,
        source: 'manual',
        createdAt: now,
      },
    ],
  };
}

function normalizeStore(data: WaypointStoreData): WaypointStoreData {
  return {
    ...data,
    items: (data.items || []).map((item) => {
      const legacyUrl = item.details?.url;
      const links =
        item.links && item.links.length > 0
          ? item.links
          : legacyUrl
          ? [{ id: `lnk-${item.id}`, label: 'Website', url: legacyUrl }]
          : undefined;
      return {
        ...item,
        category:
          (item.category as string) === 'booking' ? 'food' : item.category,
        links,
      };
    }) as ItineraryItem[],
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadStoreData(): Promise<WaypointStoreData> {
  try {
    if (typeof indexedDB !== 'undefined') {
      const db = await openDb();
      const result = await new Promise<WaypointStoreData | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(DATA_KEY);
        req.onsuccess = () => resolve(req.result as WaypointStoreData | undefined);
        req.onerror = () => reject(req.error);
      });
      if (result && Array.isArray(result.trips) && result.version >= 2) {
        return normalizeStore(result);
      }
    }
  } catch {
    // Fallback to localStorage
  }

  try {
    const raw = localStorage.getItem(LS_DATA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WaypointStoreData;
      if (parsed && Array.isArray(parsed.trips)) return normalizeStore(parsed);
    }
  } catch {
    // Ignore parse failure
  }

  const seeded = createSeedData();
  await saveStoreData(seeded);
  return seeded;
}

export async function saveStoreData(data: WaypointStoreData): Promise<void> {
  const stamped: WaypointStoreData = {
    ...data,
    version: 2,
    updatedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(LS_DATA_KEY, JSON.stringify(stamped));
  } catch {
    // Storage quota or restricted environment
  }

  try {
    if (typeof indexedDB !== 'undefined') {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(stamped, DATA_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }
  } catch {
    // localStorage copy still persisted
  }
}

export function loadSettings(): AppSettings {
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches;

  const defaults: AppSettings = {
    geminiApiKey: '',
    googleClientId: '',
    activeTripId: 'trip-kyoto-tokyo-2026',
    theme: prefersDark ? 'dark' : 'light',
  };
  try {
    const raw = localStorage.getItem(LS_SETTINGS_KEY);
    if (raw) return { ...defaults, ...JSON.parse(raw) };
  } catch {
    // Use defaults
  }
  return defaults;
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function uid(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}
