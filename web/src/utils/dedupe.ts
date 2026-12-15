import type { ItemImage, ItemLink, ItineraryItem, TravelAlert, Trip } from '../types';
import { getDateKey } from './format';

function normText(val?: string): string {
  return (val || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function normCode(val?: string): string {
  return (val || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Finds an existing trip that matches an incoming AI trip metadata object:
 * 1) Exact normalized trip name match, OR
 * 2) Overlapping date range + matching/overlapping destination.
 */
export function findMatchingTrip(
  incomingTrip: { name: string; destination: string; startDate: string; endDate: string },
  existingTrips: Trip[]
): Trip | undefined {
  const inName = normText(incomingTrip.name);
  const inDest = normText(incomingTrip.destination);

  // 1. Exact trip name match
  const byName = existingTrips.find((t) => normText(t.name) === inName);
  if (byName) return byName;

  // 2. Same or overlapping dates + destination substring match
  if (incomingTrip.startDate && incomingTrip.endDate) {
    const byDatesAndDest = existingTrips.find((t) => {
      const overlaps =
        t.startDate <= incomingTrip.endDate && t.endDate >= incomingTrip.startDate;
      if (!overlaps) return false;
      const exDest = normText(t.destination);
      if (!inDest || !exDest) return false;
      return exDest.includes(inDest) || inDest.includes(exDest);
    });
    if (byDatesAndDest) return byDatesAndDest;
  }

  return undefined;
}

/**
 * Finds an existing itinerary item in the same trip that represents the same booking/event.
 * Includes date checks when matching confirmation codes so outbound and return flights
 * sharing a single PNR (e.g. WYP74K) are never falsely merged.
 */
export function findMatchingItem(
  incoming: ItineraryItem,
  existingItems: ItineraryItem[]
): ItineraryItem | undefined {
  const inDate = getDateKey(incoming.startTime);
  const inTitle = normText(incoming.title);
  const inCode = normCode(incoming.confirmationCode);

  for (const existing of existingItems) {
    // 1. Exact external calendar UID match
    if (incoming.externalId && existing.externalId && incoming.externalId === existing.externalId) {
      return existing;
    }

    const exDate = getDateKey(existing.startTime);
    const exTitle = normText(existing.title);
    const exCode = normCode(existing.confirmationCode);

    // 2. Same category + same confirmation code + same start date
    if (
      inCode &&
      exCode &&
      inCode === exCode &&
      incoming.category === existing.category &&
      inDate === exDate
    ) {
      return existing;
    }

    // 3. Exact same title + same start timestamp
    if (inTitle && inTitle === exTitle && incoming.startTime === existing.startTime) {
      return existing;
    }

    // 4. Same category + same normalized title + same day
    if (
      inTitle &&
      inTitle === exTitle &&
      incoming.category === existing.category &&
      inDate === exDate
    ) {
      return existing;
    }
  }

  return undefined;
}

export function findMatchingAlert(
  incoming: TravelAlert,
  existingAlerts: TravelAlert[]
): TravelAlert | undefined {
  const inTitle = normText(incoming.title);
  const inMsg = normText(incoming.message);

  return existingAlerts.find((ex) => {
    const exTitle = normText(ex.title);
    const exMsg = normText(ex.message);
    if (inTitle && inTitle === exTitle && inMsg === exMsg) return true;
    if (
      inTitle &&
      inTitle === exTitle &&
      incoming.triggerTime &&
      ex.triggerTime &&
      incoming.triggerTime === ex.triggerTime
    ) {
      return true;
    }
    return false;
  });
}

function mergeLinks(existing?: ItemLink[], incoming?: ItemLink[]): ItemLink[] | undefined {
  const result: ItemLink[] = [...(existing || [])];
  const seen = new Set(result.map((l) => l.url.trim().toLowerCase()));
  for (const lnk of incoming || []) {
    const key = lnk.url.trim().toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(lnk);
    }
  }
  return result.length > 0 ? result : undefined;
}

function mergeImages(existing?: ItemImage[], incoming?: ItemImage[]): ItemImage[] | undefined {
  const result: ItemImage[] = [...(existing || [])];
  const seen = new Set(result.map((im) => im.src));
  for (const img of incoming || []) {
    if (!seen.has(img.src)) {
      seen.add(img.src);
      result.push(img);
    }
  }
  return result.length > 0 ? result : undefined;
}

/**
 * Merges updated fields, details, hyperlinks, and images from an incoming AI/Magic-Link item
 * into an existing item without losing existing metadata or creating duplicates.
 */
export function mergeItineraryItem(
  existing: ItineraryItem,
  incoming: ItineraryItem
): ItineraryItem {
  const mergedDetails = {
    ...(existing.details || {}),
    ...(incoming.details || {}),
  };

  return {
    ...existing,
    title: incoming.title || existing.title,
    subtitle: incoming.subtitle || existing.subtitle,
    startTime: incoming.startTime || existing.startTime,
    endTime: incoming.endTime || existing.endTime,
    location: incoming.location || existing.location,
    address: incoming.address || existing.address,
    confirmationCode: incoming.confirmationCode || existing.confirmationCode,
    provider: incoming.provider || existing.provider,
    notes: incoming.notes || existing.notes,
    links: mergeLinks(existing.links, incoming.links),
    images: mergeImages(existing.images, incoming.images),
    details: Object.keys(mergedDetails).length > 0 ? mergedDetails : undefined,
    updatedAt: new Date().toISOString(),
  };
}
