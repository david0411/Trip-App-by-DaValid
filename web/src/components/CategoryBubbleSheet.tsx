import { useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  ImagePlus,
  Link2,
  MapPin,
  Pencil,
  Plane,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { uid } from '../storage/db';
import type {
  ItemCategory,
  ItemDetails,
  ItemImage,
  ItemLink,
  ItemStatus,
  ItineraryItem,
} from '../types';
import {
  categoryLabel,
  formatDayHeading,
  formatTime,
  getDateKey,
  mapsUrlFor,
} from '../utils/format';
import {
  compressImageFileToDataUrl,
  getBraveLinkProps,
  normalizeExternalUrl,
  normalizeImageSrc,
} from '../utils/media';
import { CategoryIcon } from './CategoryIcon';

interface CategoryBubbleSheetProps {
  category: ItemCategory | null;
  focusItemId?: string | null;
  selectedDay: string;
  todayKey: string;
  itemsForTrip: ItineraryItem[];
  onClose: () => void;
  onCopyCode: (code: string) => void;
  onUpdateItem: (updated: ItineraryItem) => void;
  onUpdateStatus: (itemId: string, status: ItemStatus) => void;
  onDelete: (itemId: string) => void;
  onQuickAdd: (category: ItemCategory) => void;
}

const STATUSES: ItemStatus[] = [
  'confirmed',
  'boarding',
  'delayed',
  'completed',
  'pending',
  'cancelled',
];

const CATEGORIES: ItemCategory[] = [
  'flight',
  'accommodation',
  'transportation',
  'event',
  'food',
];

function itemMatchesDay(item: ItineraryItem, day: string): boolean {
  if (day === 'all') return true;
  const startDay = getDateKey(item.startTime);
  if (startDay === day) return true;
  if (item.category === 'accommodation' && item.endTime) {
    const endDay = getDateKey(item.endTime);
    if (startDay <= day && day <= endDay) return true;
  }
  return false;
}

interface EditDraft {
  category: ItemCategory;
  title: string;
  subtitle: string;
  startTime: string;
  endTime: string;
  location: string;
  address: string;
  provider: string;
  confirmationCode: string;
  notes: string;
  originCode: string;
  destinationCode: string;
  terminal: string;
  gate: string;
  seat: string;
  roomType: string;
  platform: string;
  carNumber: string;
  partySize: string;
  links: ItemLink[];
  images: ItemImage[];
}

function createDraftFromItem(item: ItineraryItem): EditDraft {
  const d = item.details || {};
  return {
    category: item.category,
    title: item.title,
    subtitle: item.subtitle || '',
    startTime: item.startTime,
    endTime: item.endTime || '',
    location: item.location || '',
    address: item.address || '',
    provider: item.provider || '',
    confirmationCode: item.confirmationCode || '',
    notes: item.notes || '',
    originCode: d.originCode || '',
    destinationCode: d.destinationCode || '',
    terminal: d.terminal || '',
    gate: d.gate || '',
    seat: d.seat || '',
    roomType: d.roomType || '',
    platform: d.platform || '',
    carNumber: d.carNumber || '',
    partySize: d.partySize ? String(d.partySize) : '',
    links: [...(item.links || [])],
    images: [...(item.images || [])],
  };
}

export function CategoryBubbleSheet({
  category,
  focusItemId,
  selectedDay,
  todayKey,
  itemsForTrip,
  onClose,
  onCopyCode,
  onUpdateItem,
  onUpdateStatus,
  onDelete,
  onQuickAdd,
}: CategoryBubbleSheetProps) {
  const [scope, setScope] = useState<'day' | 'trip'>(
    focusItemId || selectedDay === 'all' ? 'trip' : 'day'
  );
  const [expandedId, setExpandedId] = useState<string | null>(focusItemId || null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditDraft | null>(null);
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newImgCaption, setNewImgCaption] = useState('');
  const [newImgUrl, setNewImgUrl] = useState('');
  const [lightboxImage, setLightboxImage] = useState<ItemImage | null>(null);

  if (!category) return null;

  const categoryTripItems = itemsForTrip
    .filter((i) => i.category === category)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const categoryDayItems = categoryTripItems.filter((i) =>
    itemMatchesDay(i, selectedDay)
  );

  const visibleItems =
    selectedDay === 'all' || scope === 'trip' ? categoryTripItems : categoryDayItems;

  const dayLabel =
    selectedDay === todayKey
      ? `Today (${categoryDayItems.length})`
      : `${formatDayHeading(selectedDay)} (${categoryDayItems.length})`;

  const startEdit = (item: ItineraryItem) => {
    setEditingItemId(item.id);
    setExpandedId(item.id);
    setDraft(createDraftFromItem(item));
    setNewLinkLabel('');
    setNewLinkUrl('');
    setNewImgCaption('');
    setNewImgUrl('');
  };

  const cancelEdit = () => {
    setEditingItemId(null);
    setDraft(null);
  };

  const handleAddDraftLink = () => {
    if (!draft) return;
    const safeUrl = normalizeExternalUrl(newLinkUrl);
    if (!safeUrl) return;
    const label =
      newLinkLabel.trim() || safeUrl.replace(/^https?:\/\//, '').slice(0, 32);
    setDraft({
      ...draft,
      links: [...draft.links, { id: uid('lnk'), label, url: safeUrl }],
    });
    setNewLinkLabel('');
    setNewLinkUrl('');
  };

  const handleAddDraftImageUrl = () => {
    if (!draft) return;
    const safeSrc = normalizeImageSrc(newImgUrl);
    if (!safeSrc) return;
    setDraft({
      ...draft,
      images: [
        ...draft.images,
        {
          id: uid('img'),
          caption: newImgCaption.trim() || 'Attached Image',
          src: safeSrc,
        },
      ],
    });
    setNewImgCaption('');
    setNewImgUrl('');
  };

  const handleUploadDraftImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!draft) return;
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const added: ItemImage[] = [];
    for (const file of files) {
      const src = await compressImageFileToDataUrl(file);
      added.push({
        id: uid('img'),
        caption: file.name.replace(/\.[^.]+$/, ''),
        src,
      });
    }
    setDraft({ ...draft, images: [...draft.images, ...added] });
    e.target.value = '';
  };

  const handleSaveEdit = (original: ItineraryItem) => {
    if (!draft || !draft.title.trim()) return;

    const details: ItemDetails = { ...(original.details || {}) };
    if (draft.category === 'flight') {
      details.originCode = draft.originCode.trim().toUpperCase() || undefined;
      details.destinationCode = draft.destinationCode.trim().toUpperCase() || undefined;
      details.terminal = draft.terminal.trim() || undefined;
      details.gate = draft.gate.trim() || undefined;
      details.seat = draft.seat.trim() || undefined;
    } else if (draft.category === 'accommodation') {
      details.roomType = draft.roomType.trim() || undefined;
    } else if (draft.category === 'transportation') {
      details.platform = draft.platform.trim() || undefined;
      details.carNumber = draft.carNumber.trim() || undefined;
      details.seat = draft.seat.trim() || undefined;
    } else if (draft.category === 'food') {
      details.partySize = draft.partySize ? Number(draft.partySize) : undefined;
    }

    const updated: ItineraryItem = {
      ...original,
      category: draft.category,
      title: draft.title.trim(),
      subtitle: draft.subtitle.trim() || undefined,
      startTime: draft.startTime || original.startTime,
      endTime: draft.endTime || undefined,
      location: draft.location.trim() || undefined,
      address: draft.address.trim() || undefined,
      provider: draft.provider.trim() || undefined,
      confirmationCode: draft.confirmationCode.trim().toUpperCase() || undefined,
      notes: draft.notes.trim() || undefined,
      links: draft.links.length > 0 ? draft.links : undefined,
      images: draft.images.length > 0 ? draft.images : undefined,
      details,
      updatedAt: new Date().toISOString(),
    };

    onUpdateItem(updated);
    setEditingItemId(null);
    setDraft(null);
  };

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} role="dialog" aria-modal="true">
        <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
          <div className="sheet-handle" />

          <div className="card-top" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className={`bubble-orb ${category}`} style={{ width: 40, height: 40 }}>
                <CategoryIcon category={category} size={20} />
              </span>
              <div>
                <h2 className="trip-title" style={{ fontSize: 26 }}>
                  {categoryLabel(category)}
                </h2>
              </div>
            </div>
            <button
              id="close-bubble-sheet-btn"
              className="btn-secondary"
              style={{ padding: '7px 10px' }}
              onClick={onClose}
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>

          {selectedDay !== 'all' && (
            <div className="segmented two">
              <button
                className={`seg-btn ${scope === 'day' ? 'active' : ''}`}
                onClick={() => setScope('day')}
              >
                {dayLabel}
              </button>
              <button
                className={`seg-btn ${scope === 'trip' ? 'active' : ''}`}
                onClick={() => setScope('trip')}
              >
                Full Trip ({categoryTripItems.length})
              </button>
            </div>
          )}

          {visibleItems.length === 0 ? (
            <div className="empty-state">
              <h3>No {categoryLabel(category).toLowerCase()} scheduled</h3>
              <p>
                {scope === 'day' && categoryTripItems.length > 0
                  ? `You have ${categoryTripItems.length} scheduled on other days of this trip.`
                  : `Add one manually, import from Google Calendar, or import via AI.`}
              </p>
              <div className="btn-row" style={{ justifyContent: 'center' }}>
                {scope === 'day' && categoryTripItems.length > 0 && (
                  <button className="btn-secondary" onClick={() => setScope('trip')}>
                    View Full Trip ({categoryTripItems.length})
                  </button>
                )}
                <button
                  className="btn-primary"
                  onClick={() => {
                    onClose();
                    onQuickAdd(category);
                  }}
                >
                  <Plus size={15} /> Add {categoryLabel(category)}
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {visibleItems.map((item) => {
                const d = item.details || {};
                const isEditing = editingItemId === item.id && draft !== null;
                const isExpanded =
                  isEditing || expandedId === item.id || visibleItems.length === 1;
                const mapTarget = item.address || item.location;

                if (isEditing && draft) {
                  return (
                    <div key={item.id} className="edit-box">
                      <div className="card-top" style={{ marginBottom: 0 }}>
                        <span className="detail-key" style={{ color: 'var(--accent)' }}>
                          Editing Details
                        </span>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: '5px 10px', fontSize: 12 }}
                          onClick={cancelEdit}
                        >
                          Cancel
                        </button>
                      </div>

                      <div className="field">
                        <label>Category</label>
                        <select
                          className="select"
                          value={draft.category}
                          onChange={(e) =>
                            setDraft({ ...draft, category: e.target.value as ItemCategory })
                          }
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {categoryLabel(c)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="field">
                        <label>Title *</label>
                        <input
                          className="input"
                          value={draft.title}
                          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                          required
                        />
                      </div>

                      <div className="field">
                        <label>Subtitle</label>
                        <input
                          className="input"
                          value={draft.subtitle}
                          onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
                        />
                      </div>

                      <div className="form-row-2">
                        <div className="field">
                          <label>Start</label>
                          <input
                            type="datetime-local"
                            className="input"
                            value={draft.startTime}
                            onChange={(e) => setDraft({ ...draft, startTime: e.target.value })}
                          />
                        </div>
                        <div className="field">
                          <label>End</label>
                          <input
                            type="datetime-local"
                            className="input"
                            value={draft.endTime}
                            onChange={(e) => setDraft({ ...draft, endTime: e.target.value })}
                          />
                        </div>
                      </div>

                      {draft.category === 'flight' && (
                        <>
                          <div className="form-row-2">
                            <div className="field">
                              <label>From (IATA)</label>
                              <input
                                className="input mono"
                                maxLength={4}
                                value={draft.originCode}
                                onChange={(e) =>
                                  setDraft({ ...draft, originCode: e.target.value })
                                }
                              />
                            </div>
                            <div className="field">
                              <label>To (IATA)</label>
                              <input
                                className="input mono"
                                maxLength={4}
                                value={draft.destinationCode}
                                onChange={(e) =>
                                  setDraft({ ...draft, destinationCode: e.target.value })
                                }
                              />
                            </div>
                          </div>
                          <div className="form-row-2">
                            <div className="field">
                              <label>Terminal / Gate</label>
                              <input
                                className="input mono"
                                placeholder="Gate"
                                value={draft.gate}
                                onChange={(e) => setDraft({ ...draft, gate: e.target.value })}
                              />
                            </div>
                            <div className="field">
                              <label>Seat</label>
                              <input
                                className="input mono"
                                value={draft.seat}
                                onChange={(e) => setDraft({ ...draft, seat: e.target.value })}
                              />
                            </div>
                          </div>
                          <div className="field">
                            <label>Terminal</label>
                            <input
                              className="input mono"
                              value={draft.terminal}
                              onChange={(e) => setDraft({ ...draft, terminal: e.target.value })}
                            />
                          </div>
                        </>
                      )}

                      {draft.category === 'accommodation' && (
                        <div className="field">
                          <label>Room Type</label>
                          <input
                            className="input"
                            value={draft.roomType}
                            onChange={(e) => setDraft({ ...draft, roomType: e.target.value })}
                          />
                        </div>
                      )}

                      {draft.category === 'transportation' && (
                        <div className="form-row-2">
                          <div className="field">
                            <label>Platform / Track</label>
                            <input
                              className="input mono"
                              value={draft.platform}
                              onChange={(e) => setDraft({ ...draft, platform: e.target.value })}
                            />
                          </div>
                          <div className="field">
                            <label>Seat</label>
                            <input
                              className="input mono"
                              value={draft.seat}
                              onChange={(e) => setDraft({ ...draft, seat: e.target.value })}
                            />
                          </div>
                        </div>
                      )}

                      {draft.category === 'food' && (
                        <div className="field">
                          <label>Party Size</label>
                          <input
                            type="number"
                            min={1}
                            className="input"
                            value={draft.partySize}
                            onChange={(e) => setDraft({ ...draft, partySize: e.target.value })}
                          />
                        </div>
                      )}

                      <div className="form-row-2">
                        <div className="field">
                          <label>Confirmation / PNR</label>
                          <input
                            className="input mono"
                            value={draft.confirmationCode}
                            onChange={(e) =>
                              setDraft({ ...draft, confirmationCode: e.target.value })
                            }
                          />
                        </div>
                        <div className="field">
                          <label>Provider</label>
                          <input
                            className="input"
                            value={draft.provider}
                            onChange={(e) => setDraft({ ...draft, provider: e.target.value })}
                          />
                        </div>
                      </div>

                      <div className="field">
                        <label>Location</label>
                        <input
                          className="input"
                          value={draft.location}
                          onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                        />
                      </div>

                      <div className="field">
                        <label>Address (for Maps)</label>
                        <input
                          className="input"
                          value={draft.address}
                          onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                        />
                      </div>

                      <div className="field">
                        <label>Notes</label>
                        <textarea
                          className="textarea"
                          value={draft.notes}
                          onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                        />
                      </div>

                      <div className="divider" />

                      {/* Edit Hyperlinks */}
                      <div className="field">
                        <label>Hyperlinks ({draft.links.length})</label>
                        {draft.links.map((lnk) => (
                          <div key={lnk.id} className="edit-row-item">
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ fontWeight: 600 }}>{lnk.label}</div>
                              <div
                                className="mono"
                                style={{
                                  fontSize: 11,
                                  color: 'var(--text-secondary)',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {lnk.url}
                              </div>
                            </div>
                            <button
                              type="button"
                              className="btn-danger"
                              style={{ padding: '4px 8px', fontSize: 11 }}
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  links: draft.links.filter((l) => l.id !== lnk.id),
                                })
                              }
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        ))}
                        <div className="form-row-2" style={{ marginTop: 4 }}>
                          <input
                            className="input"
                            placeholder="Label (e.g. Tickets)"
                            value={newLinkLabel}
                            onChange={(e) => setNewLinkLabel(e.target.value)}
                          />
                          <input
                            className="input"
                            placeholder="https://..."
                            value={newLinkUrl}
                            onChange={(e) => setNewLinkUrl(e.target.value)}
                          />
                        </div>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ marginTop: 4 }}
                          onClick={handleAddDraftLink}
                        >
                          <Link2 size={14} /> Add Hyperlink
                        </button>
                      </div>

                      <div className="divider" />

                      {/* Edit Images */}
                      <div className="field">
                        <label>Images ({draft.images.length})</label>
                        {draft.images.map((img) => (
                          <div key={img.id} className="edit-row-item">
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                              <img
                                src={img.src}
                                alt={img.caption || 'Attachment'}
                                style={{
                                  width: 40,
                                  height: 40,
                                  objectFit: 'cover',
                                  borderRadius: 8,
                                  flexShrink: 0,
                                }}
                              />
                              <input
                                className="input"
                                style={{ padding: '6px 8px', fontSize: 12 }}
                                placeholder="Caption"
                                value={img.caption || ''}
                                onChange={(e) =>
                                  setDraft({
                                    ...draft,
                                    images: draft.images.map((im) =>
                                      im.id === img.id ? { ...im, caption: e.target.value } : im
                                    ),
                                  })
                                }
                              />
                            </div>
                            <button
                              type="button"
                              className="btn-danger"
                              style={{ padding: '5px 8px', fontSize: 11 }}
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  images: draft.images.filter((im) => im.id !== img.id),
                                })
                              }
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        ))}

                        <div className="btn-row" style={{ marginTop: 4 }}>
                          <label className="btn-secondary" style={{ cursor: 'pointer', flex: 1 }}>
                            <ImagePlus size={14} /> Upload Photo / Ticket
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              style={{ display: 'none' }}
                              onChange={handleUploadDraftImages}
                            />
                          </label>
                        </div>
                        <div className="form-row-2" style={{ marginTop: 4 }}>
                          <input
                            className="input"
                            placeholder="Image caption"
                            value={newImgCaption}
                            onChange={(e) => setNewImgCaption(e.target.value)}
                          />
                          <input
                            className="input"
                            placeholder="Or image https://..."
                            value={newImgUrl}
                            onChange={(e) => setNewImgUrl(e.target.value)}
                          />
                        </div>
                        {newImgUrl.trim() && (
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ marginTop: 4 }}
                            onClick={handleAddDraftImageUrl}
                          >
                            <ImageIcon size={14} /> Attach Image URL
                          </button>
                        )}
                      </div>

                      <div className="btn-row" style={{ justifyContent: 'space-between', marginTop: 4 }}>
                        <button type="button" className="btn-secondary" onClick={cancelEdit}>
                          Cancel
                        </button>
                        <button
                          id={`save-edit-${item.id}`}
                          type="button"
                          className="btn-primary"
                          onClick={() => handleSaveEdit(item)}
                        >
                          <Check size={15} /> Save Changes
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <article key={item.id} className="itinerary-card">
                    <div
                      role="button"
                      tabIndex={0}
                      style={{ cursor: 'pointer' }}
                      onClick={() =>
                        setExpandedId(expandedId === item.id ? null : item.id)
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          setExpandedId(expandedId === item.id ? null : item.id);
                        }
                      }}
                    >
                      <div className="card-top">
                        <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          {formatDayHeading(getDateKey(item.startTime))}
                        </span>
                        <span className="card-time">
                          {formatTime(item.startTime)}
                          {item.endTime && getDateKey(item.endTime) === getDateKey(item.startTime)
                            ? ` – ${formatTime(item.endTime)}`
                            : ''}
                        </span>
                      </div>

                      {item.category === 'flight' && d.originCode && d.destinationCode && (
                        <div className="flight-route-row">
                          <div className="iata-block">
                            <span className="iata-code">{d.originCode}</span>
                            <span className="iata-time">{d.originCity || formatTime(item.startTime)}</span>
                          </div>
                          <div className="route-line">
                            <span className="route-dashes" />
                            <Plane size={16} />
                            <span className="route-dashes" />
                          </div>
                          <div className="iata-block right">
                            <span className="iata-code">{d.destinationCode}</span>
                            <span className="iata-time">{d.destinationCity || formatTime(item.endTime)}</span>
                          </div>
                        </div>
                      )}

                      <h3 className="card-title">{item.title}</h3>
                      {item.subtitle && <p className="card-subtitle">{item.subtitle}</p>}

                      <div className="card-meta-chips">
                        {d.terminal && <span className="meta-chip mono">{d.terminal}</span>}
                        {d.gate && <span className="meta-chip mono">Gate {d.gate}</span>}
                        {d.platform && <span className="meta-chip mono">{d.platform}</span>}
                        {d.carNumber && <span className="meta-chip mono">{d.carNumber}</span>}
                        {d.seat && <span className="meta-chip mono">Seat {d.seat}</span>}
                        {d.roomType && <span className="meta-chip">{d.roomType}</span>}
                        {d.partySize && <span className="meta-chip">{d.partySize} guests</span>}
                        {item.confirmationCode && (
                          <span
                            className="meta-chip code"
                            onClick={(e) => {
                              e.stopPropagation();
                              onCopyCode(item.confirmationCode!);
                            }}
                          >
                            <Copy size={11} /> {item.confirmationCode}
                          </span>
                        )}
                        {item.links && item.links.length > 0 && (
                          <span className="meta-chip">
                            <Link2 size={11} /> {item.links.length}{' '}
                            {item.links.length === 1 ? 'link' : 'links'}
                          </span>
                        )}
                        {item.images && item.images.length > 0 && (
                          <span className="meta-chip">
                            <ImageIcon size={11} /> {item.images.length}{' '}
                            {item.images.length === 1 ? 'image' : 'images'}
                          </span>
                        )}
                        {item.source === 'ai' && (
                          <span className="meta-chip source-mcp">
                            <Sparkles size={11} /> AI Import
                          </span>
                        )}
                        {(item.source === 'google_calendar' || item.source === 'ics') && (
                          <span className="meta-chip source-gcal">
                            <Calendar size={11} /> Calendar
                          </span>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div className="divider" />

                        {item.endTime && getDateKey(item.endTime) !== getDateKey(item.startTime) && (
                          <div className="detail-box">
                            <div className="detail-key">Check-out / Ends</div>
                            <div className="detail-val mono">
                              {formatDayHeading(getDateKey(item.endTime))} · {formatTime(item.endTime)}
                            </div>
                          </div>
                        )}

                        {mapTarget && (
                          <div className="detail-box">
                            <div className="detail-key">Location</div>
                            <div className="detail-val" style={{ marginBottom: 8 }}>
                              {mapTarget}
                            </div>
                            <a
                              href={mapsUrlFor(mapTarget)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-secondary"
                              style={{ textDecoration: 'none', width: 'fit-content', padding: '7px 11px', fontSize: 12 }}
                            >
                              <MapPin size={13} /> Open in Maps <ExternalLink size={12} />
                            </a>
                          </div>
                        )}

                        {item.links && item.links.length > 0 && (
                          <div className="detail-box">
                            <div className="detail-key" style={{ marginBottom: 7 }}>
                              Websites & Links (Tap to Open)
                            </div>
                            <div className="link-list">
                              {item.links.map((lnk) => {
                                const linkProps = getBraveLinkProps(lnk.url);
                                return (
                                  <a
                                    key={lnk.id}
                                    {...linkProps}
                                    className="link-pill"
                                  >
                                    <span className="link-pill-left">
                                      <Globe size={14} style={{ flexShrink: 0 }} />
                                      <span className="link-pill-label">{lnk.label}</span>
                                    </span>
                                    <ExternalLink size={13} style={{ flexShrink: 0 }} />
                                  </a>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {item.images && item.images.length > 0 && (
                          <div className="detail-box">
                            <div className="detail-key" style={{ marginBottom: 7 }}>
                              Photos & Tickets (Tap to View)
                            </div>
                            <div className="image-grid">
                              {item.images.map((img) => (
                                <button
                                  key={img.id}
                                  type="button"
                                  className="image-thumb-btn"
                                  onClick={() => setLightboxImage(img)}
                                >
                                  <img
                                    src={img.src}
                                    alt={img.caption || item.title}
                                    className="image-thumb"
                                  />
                                  <span className="image-caption">
                                    {img.caption || 'View Image'}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {item.notes && (
                          <div className="detail-box">
                            <div className="detail-key">Notes</div>
                            <div className="detail-val" style={{ fontWeight: 400, lineHeight: 1.48 }}>
                              {item.notes}
                            </div>
                          </div>
                        )}

                        <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                          <select
                            aria-label="Item status"
                            className="select"
                            style={{ width: 'auto', padding: '7px 10px', fontSize: 12.5 }}
                            value={item.status || 'confirmed'}
                            onChange={(e) =>
                              onUpdateStatus(item.id, e.target.value as ItemStatus)
                            }
                          >
                            {STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st.charAt(0).toUpperCase() + st.slice(1)}
                              </option>
                            ))}
                          </select>

                          <div className="btn-row">
                            <button
                              id={`edit-item-${item.id}`}
                              className="btn-secondary"
                              style={{ padding: '7px 11px', fontSize: 12.5 }}
                              onClick={() => startEdit(item)}
                            >
                              <Pencil size={13} /> Edit
                            </button>
                            <button
                              className="btn-danger"
                              style={{ padding: '7px 11px', fontSize: 12.5 }}
                              onClick={() => onDelete(item.id)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {visibleItems.length > 0 && !editingItemId && (
            <button
              className="btn-secondary"
              onClick={() => {
                onClose();
                onQuickAdd(category);
              }}
            >
              <Plus size={15} /> Add another {categoryLabel(category).toLowerCase()}
            </button>
          )}
        </div>
      </div>

      {lightboxImage && (
        <div
          className="lightbox-backdrop"
          onClick={() => setLightboxImage(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Image viewer"
        >
          <div className="lightbox-bar" onClick={(e) => e.stopPropagation()}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>
              {lightboxImage.caption || 'Attached Image'}
            </span>
            <div className="btn-row">
              {lightboxImage.src.startsWith('http') && (
                <a
                  {...getBraveLinkProps(lightboxImage.src)}
                  className="btn-secondary"
                  style={{ textDecoration: 'none', padding: '6px 10px', fontSize: 12 }}
                >
                  <ExternalLink size={13} /> Open
                </a>
              )}
              <button
                className="btn-primary"
                style={{ padding: '6px 12px', fontSize: 12.5 }}
                onClick={() => setLightboxImage(null)}
              >
                <X size={14} /> Close
              </button>
            </div>
          </div>
          <img
            src={lightboxImage.src}
            alt={lightboxImage.caption || 'Full view'}
            className="lightbox-img"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}
