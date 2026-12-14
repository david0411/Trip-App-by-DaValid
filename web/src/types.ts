export type ItemCategory =
  | 'flight'
  | 'accommodation'
  | 'transportation'
  | 'event'
  | 'food';

export type ThemeMode = 'light' | 'dark';

export type ItemSource = 'manual' | 'google_calendar' | 'ics' | 'ai';

export type ItemStatus =
  | 'confirmed'
  | 'boarding'
  | 'delayed'
  | 'cancelled'
  | 'pending'
  | 'completed';

export interface ItemDetails {
  flightNumber?: string;
  originCode?: string;
  originCity?: string;
  destinationCode?: string;
  destinationCity?: string;
  terminal?: string;
  gate?: string;
  seat?: string;
  cabinClass?: string;
  baggage?: string;
  roomType?: string;
  guests?: number;
  checkInInfo?: string;
  phone?: string;
  transitType?: 'train' | 'shinkansen' | 'car' | 'taxi' | 'bus' | 'ferry' | 'subway' | 'transfer';
  origin?: string;
  destination?: string;
  platform?: string;
  carNumber?: string;
  partySize?: number;
  ticketInfo?: string;
  dressCode?: string;
  price?: string;
  url?: string;
}

export interface ItemLink {
  id: string;
  label: string;
  url: string;
}

export interface ItemImage {
  id: string;
  caption?: string;
  src: string; // data:image/... or https://...
}

export interface ItineraryItem {
  id: string;
  tripId: string;
  category: ItemCategory;
  title: string;
  subtitle?: string;
  startTime: string;
  endTime?: string;
  timezone?: string;
  location?: string;
  address?: string;
  confirmationCode?: string;
  status?: ItemStatus;
  provider?: string;
  notes?: string;
  links?: ItemLink[];
  images?: ItemImage[];
  source: ItemSource;
  externalId?: string;
  details?: ItemDetails;
  createdAt: string;
  updatedAt: string;
}

export type AlertSeverity = 'urgent' | 'warning' | 'info';

export interface TravelAlert {
  id: string;
  tripId: string;
  itemId?: string;
  title: string;
  message: string;
  severity: AlertSeverity;
  triggerTime?: string;
  dismissed: boolean;
  source: ItemSource | 'auto';
  createdAt: string;
}

export interface Trip {
  id: string;
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  timezone?: string;
  accentColor?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WaypointStoreData {
  version: number;
  updatedAt: string;
  trips: Trip[];
  items: ItineraryItem[];
  alerts: TravelAlert[];
}

export interface AppSettings {
  geminiApiKey: string;
  googleClientId: string;
  activeTripId: string;
  theme: ThemeMode;
}
