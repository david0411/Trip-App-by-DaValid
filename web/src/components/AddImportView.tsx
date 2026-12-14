import { useState } from 'react';
import {
  Calendar,
  Check,
  ClipboardPaste,
  Copy,
  FileUp,
  ImagePlus,
  KeyRound,
  Link2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { uid } from '../storage/db';
import type {
  AppSettings,
  ItemCategory,
  ItemDetails,
  ItemImage,
  ItemLink,
  ItineraryItem,
  Trip,
} from '../types';
import {
  createSampleAiPayload,
  encodeMagicImportLink,
  extractWithGemini,
  fileToAttachmentPart,
  getPhoneAiCollectorPrompt,
  parseAiClipboardInput,
  type AiImportBundle,
  type AttachmentPart,
} from '../utils/aiImport';
import { categoryLabel, formatTime } from '../utils/format';
import { fetchGoogleCalendarEvents } from '../utils/googleCalendar';
import {
  classifyCalendarEvent,
  parseIcsEvents,
  SAMPLE_GOOGLE_CALENDAR_ICS,
} from '../utils/ics';
import {
  compressImageFileToDataUrl,
  normalizeExternalUrl,
  normalizeImageSrc,
} from '../utils/media';
import { CategoryIcon } from './CategoryIcon';

interface AddImportViewProps {
  trip: Trip;
  initialCategory?: ItemCategory;
  initialTab?: InputTab;
  initialRawText?: string;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onAddManualItem: (item: ItineraryItem) => void;
  onImportItems: (items: ItineraryItem[]) => void;
  onStageAiBundle: (bundle: AiImportBundle) => void;
  onCopyText: (text: string, label: string) => void;
  onDoneNavigate: () => void;
}

export type InputTab = 'ai' | 'manual' | 'calendar';

const CATEGORIES: ItemCategory[] = [
  'flight',
  'accommodation',
  'transportation',
  'event',
  'food',
];

export function AddImportView({
  trip,
  initialCategory,
  initialTab,
  initialRawText,
  settings,
  onUpdateSettings,
  onAddManualItem,
  onImportItems,
  onStageAiBundle,
  onCopyText,
  onDoneNavigate,
}: AddImportViewProps) {
  const [tab, setTab] = useState<InputTab>(initialTab || 'ai');

  // AI Import state (Phone-only: Paste from AI + Built-in Gemini Screenshot/Text Extractor)
  const [pasteInput, setPasteInput] = useState(initialRawText || '');
  const [attachments, setAttachments] = useState<AttachmentPart[]>([]);
  const [showKeyBox, setShowKeyBox] = useState(!settings.geminiApiKey);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [showPromptPreview, setShowPromptPreview] = useState(false);

  // Manual form state
  const [category, setCategory] = useState<ItemCategory>(initialCategory || 'flight');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [startTime, setStartTime] = useState(`${trip.startDate}T11:00`);
  const [endTime, setEndTime] = useState(`${trip.startDate}T13:30`);
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [provider, setProvider] = useState('');
  const [confirmationCode, setConfirmationCode] = useState('');
  const [notes, setNotes] = useState('');
  const [originCode, setOriginCode] = useState('');
  const [destinationCode, setDestinationCode] = useState('');
  const [terminal, setTerminal] = useState('');
  const [gate, setGate] = useState('');
  const [seat, setSeat] = useState('');
  const [roomType, setRoomType] = useState('');
  const [platform, setPlatform] = useState('');
  const [partySize, setPartySize] = useState('2');
  const [manualLinks, setManualLinks] = useState<ItemLink[]>([]);
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [manualImages, setManualImages] = useState<ItemImage[]>([]);
  const [newImgCaption, setNewImgCaption] = useState('');
  const [newImgUrl, setNewImgUrl] = useState('');

  // Google Calendar & ICS state
  const [gcalStart, setGcalStart] = useState(trip.startDate);
  const [gcalEnd, setGcalEnd] = useState(trip.endDate);
  const [gcalLoading, setGcalLoading] = useState(false);
  const [gcalError, setGcalError] = useState<string | null>(null);
  const [icsText, setIcsText] = useState('');
  const [previewItems, setPreviewItems] = useState<ItineraryItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const handleSmartImport = async (explicitText?: string) => {
    setAiError(null);
    const textToUse = explicitText !== undefined ? explicitText : pasteInput;

    // 1. If there are no image attachments, check if it's already structured (Magic Link / AI JSON / ICS)
    if (attachments.length === 0 && textToUse.trim()) {
      const parsed = parseAiClipboardInput(textToUse, trip.id);
      if (parsed.kind === 'bundle') {
        onStageAiBundle(parsed.bundle);
        setPasteInput('');
        return;
      }
    }

    // 2. Otherwise use Built-In Gemini Extractor on raw text and/or screenshots
    setAiLoading(true);
    try {
      const bundle = await extractWithGemini({
        apiKey: settings.geminiApiKey,
        text: textToUse,
        attachments,
        attachImagesToItems: true,
        tripId: trip.id,
        tripContext: `${trip.name} (${trip.destination}, ${trip.startDate} to ${trip.endDate})`,
      });
      onStageAiBundle(bundle);
      setPasteInput('');
      setAttachments([]);
    } catch (err) {
      setAiError((err as Error).message);
    } finally {
      setAiLoading(false);
    }
  };

  const handlePasteFromClipboard = async () => {
    setAiError(null);
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setAiError('Your clipboard is empty.');
        return;
      }
      setPasteInput(text);
      const parsed = parseAiClipboardInput(text, trip.id);
      if (parsed.kind === 'bundle') {
        onStageAiBundle(parsed.bundle);
        setPasteInput('');
      }
    } catch {
      setAiError('Clipboard permission blocked—paste directly into the box below.');
    }
  };

  const handleAttachFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    try {
      const converted = await Promise.all(files.map(fileToAttachmentPart));
      setAttachments((prev) => [...prev, ...converted]);
      setAiError(null);
    } catch (err) {
      setAiError((err as Error).message);
    }
    e.target.value = '';
  };

  const handleTrySampleAi = () => {
    setAiError(null);
    const sampleJson = JSON.stringify(createSampleAiPayload(), null, 2);
    const parsed = parseAiClipboardInput(sampleJson, trip.id);
    if (parsed.kind === 'bundle') {
      onStageAiBundle(parsed.bundle);
    }
  };

  const handleCopySampleMagicLink = () => {
    const link = encodeMagicImportLink(createSampleAiPayload());
    onCopyText(link, 'Sample Magic Link');
  };

  const handleAddManualLink = () => {
    const safe = normalizeExternalUrl(newLinkUrl);
    if (!safe) return;
    const label = newLinkLabel.trim() || safe.replace(/^https?:\/\//, '').slice(0, 32);
    setManualLinks((prev) => [...prev, { id: uid('lnk'), label, url: safe }]);
    setNewLinkLabel('');
    setNewLinkUrl('');
  };

  const handleUploadManualImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
    setManualImages((prev) => [...prev, ...added]);
    e.target.value = '';
  };

  const handleAddManualImageUrl = () => {
    const safe = normalizeImageSrc(newImgUrl);
    if (!safe) return;
    setManualImages((prev) => [
      ...prev,
      { id: uid('img'), caption: newImgCaption.trim() || 'Attached Image', src: safe },
    ]);
    setNewImgCaption('');
    setNewImgUrl('');
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startTime) return;

    const details: ItemDetails = {};
    if (category === 'flight') {
      if (originCode) details.originCode = originCode.toUpperCase();
      if (destinationCode) details.destinationCode = destinationCode.toUpperCase();
      if (terminal) details.terminal = terminal;
      if (gate) details.gate = gate;
      if (seat) details.seat = seat;
    } else if (category === 'accommodation') {
      if (roomType) details.roomType = roomType;
    } else if (category === 'transportation') {
      if (platform) details.platform = platform;
      if (seat) details.seat = seat;
    } else if (category === 'food') {
      if (partySize) details.partySize = Number(partySize);
    }

    const finalLinks = [...manualLinks];
    if (newLinkUrl.trim()) {
      const safe = normalizeExternalUrl(newLinkUrl);
      if (safe) {
        finalLinks.push({
          id: uid('lnk'),
          label: newLinkLabel.trim() || safe.replace(/^https?:\/\//, '').slice(0, 32),
          url: safe,
        });
      }
    }

    const finalImages = [...manualImages];
    if (newImgUrl.trim()) {
      const safe = normalizeImageSrc(newImgUrl);
      if (safe) {
        finalImages.push({
          id: uid('img'),
          caption: newImgCaption.trim() || 'Attached Image',
          src: safe,
        });
      }
    }

    const now = new Date().toISOString();
    const item: ItineraryItem = {
      id: uid('item'),
      tripId: trip.id,
      category,
      title: title.trim(),
      subtitle: subtitle.trim() || undefined,
      startTime,
      endTime: endTime || undefined,
      location: location.trim() || undefined,
      address: address.trim() || undefined,
      provider: provider.trim() || undefined,
      confirmationCode: confirmationCode.trim().toUpperCase() || undefined,
      notes: notes.trim() || undefined,
      links: finalLinks.length > 0 ? finalLinks : undefined,
      images: finalImages.length > 0 ? finalImages : undefined,
      status: 'confirmed',
      source: 'manual',
      details: Object.keys(details).length > 0 ? details : undefined,
      createdAt: now,
      updatedAt: now,
    };

    onAddManualItem(item);
    onDoneNavigate();
  };

  const stageCalendarPreview = (items: ItineraryItem[]) => {
    setPreviewItems(items);
    setSelectedIds(new Set(items.map((i) => i.id)));
  };

  const handleGoogleSync = async () => {
    setGcalError(null);
    setGcalLoading(true);
    try {
      const items = await fetchGoogleCalendarEvents({
        clientId: settings.googleClientId,
        tripId: trip.id,
        timeMinDate: gcalStart,
        timeMaxDate: gcalEnd,
      });
      if (items.length === 0) {
        setGcalError('No Google Calendar events found in that date range.');
      } else {
        stageCalendarPreview(items);
      }
    } catch (err) {
      setGcalError((err as Error).message);
    } finally {
      setGcalLoading(false);
    }
  };

  const handleParseIcs = (raw: string, source: 'google_calendar' | 'ics' = 'ics') => {
    setGcalError(null);
    const events = parseIcsEvents(raw);
    if (events.length === 0) {
      setGcalError('No VEVENT entries found. Make sure it is a valid .ics calendar file.');
      return;
    }
    const items = events.map((ev) => classifyCalendarEvent(ev, trip.id, source));
    stageCalendarPreview(items);
  };

  const handleIcsFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const content = await file.text();
    setIcsText(content);
    handleParseIcs(content, 'google_calendar');
  };

  const handleConfirmImport = () => {
    const chosen = previewItems.filter((i) => selectedIds.has(i.id));
    if (chosen.length === 0) return;
    onImportItems(chosen);
    setPreviewItems([]);
    onDoneNavigate();
  };

  return (
    <>
      <div className="segmented" role="tablist" aria-label="Input method">
        <button
          id="input-tab-ai"
          className={`seg-btn ${tab === 'ai' ? 'active' : ''}`}
          onClick={() => setTab('ai')}
        >
          AI Import
        </button>
        <button
          id="input-tab-manual"
          className={`seg-btn ${tab === 'manual' ? 'active' : ''}`}
          onClick={() => setTab('manual')}
        >
          Manual
        </button>
        <button
          id="input-tab-calendar"
          className={`seg-btn ${tab === 'calendar' ? 'active' : ''}`}
          onClick={() => setTab('calendar')}
        >
          Google Cal
        </button>
      </div>

      {tab === 'ai' && (
        <>
          {/* Card 1: Smart Paste / Screenshot / Email Extractor */}
          <div className="panel">
            <h2 className="panel-title">
              <Sparkles size={16} /> Import from AI, Email, or Screenshots
            </h2>
            <p className="panel-desc">
              Paste a reply or Magic Link from <strong>Gemini / ChatGPT / Claude</strong> on your phone—or attach boarding pass / hotel screenshots to extract automatically.
            </p>

            <div className="btn-row">
              <button
                id="btn-paste-clipboard"
                type="button"
                className="btn-primary"
                style={{ flex: 1 }}
                onClick={handlePasteFromClipboard}
              >
                <ClipboardPaste size={15} /> Paste from Phone
              </button>
              <label className="btn-secondary" style={{ cursor: 'pointer' }}>
                <ImagePlus size={15} /> Screenshot / PDF
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  multiple
                  style={{ display: 'none' }}
                  onChange={handleAttachFiles}
                />
              </label>
            </div>

            {attachments.length > 0 && (
              <div className="preview-list">
                {attachments.map((att, idx) => (
                  <div
                    key={`${att.name}-${idx}`}
                    className="preview-row"
                    style={{ justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <span style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {att.name}
                    </span>
                    <button
                      type="button"
                      className="btn-danger"
                      style={{ padding: '4px 8px', fontSize: 11.5 }}
                      onClick={() =>
                        setAttachments((prev) => prev.filter((_, i) => i !== idx))
                      }
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              id="ai-smart-textarea"
              className="textarea"
              style={{ minHeight: 110 }}
              placeholder="Paste AI JSON output, a Magic Import Link (#import=...), or raw booking confirmation email / itinerary text..."
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
            />

            {aiError && (
              <p className="panel-desc" style={{ color: 'var(--sev-urgent-fg)', fontWeight: 600 }}>
                {aiError}
              </p>
            )}

            <div className="btn-row">
              <button
                id="btn-smart-extract"
                type="button"
                className="btn-primary"
                style={{ flex: 1 }}
                disabled={aiLoading || (!pasteInput.trim() && attachments.length === 0)}
                onClick={() => handleSmartImport()}
              >
                <Sparkles size={15} />{' '}
                {aiLoading
                  ? 'Extracting with Gemini…'
                  : attachments.length > 0
                  ? `Extract from ${attachments.length} ${attachments.length === 1 ? 'File' : 'Files'}`
                  : 'Parse / Extract Details'}
              </button>
              <button
                id="btn-try-sample-ai"
                type="button"
                className="btn-secondary"
                onClick={handleTrySampleAi}
              >
                Try Sample
              </button>
            </div>
          </div>

          {/* Card 2: Phone AI Collector Prompt (Zero API Key) */}
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <h3 className="panel-title">Use With Any AI App (Zero API Key)</h3>
            </div>
            <p className="panel-desc">
              Save this prompt in a <strong>Gemini Gem</strong>, <strong>ChatGPT</strong>, or <strong>Claude</strong> on your phone. Send it your booking emails or screenshots, then copy its reply and tap <em>Paste from Phone</em> above.
            </p>
            <div className="btn-row">
              <button
                id="btn-copy-ai-prompt"
                type="button"
                className="btn-secondary"
                onClick={() => onCopyText(getPhoneAiCollectorPrompt(), 'AI Collector Prompt')}
              >
                <Copy size={14} /> Copy AI Prompt
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowPromptPreview((v) => !v)}
              >
                {showPromptPreview ? 'Hide Prompt' : 'Preview Prompt'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={handleCopySampleMagicLink}
              >
                <Link2 size={14} /> Sample Magic Link
              </button>
            </div>
            {showPromptPreview && (
              <pre className="code-area" style={{ maxHeight: 200 }}>
                {getPhoneAiCollectorPrompt()}
              </pre>
            )}
          </div>

          {/* Card 3: Optional On-Device Gemini API Key for Screenshot & Raw Email Extraction */}
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="panel-title">
                <KeyRound size={15} /> Built-In Extractor Key (Optional)
              </h3>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '5px 10px', fontSize: 12 }}
                onClick={() => setShowKeyBox((v) => !v)}
              >
                {showKeyBox ? 'Hide' : settings.geminiApiKey ? 'Saved ✓' : 'Set Key'}
              </button>
            </div>
            {showKeyBox && (
              <>
                <p className="panel-desc">
                  Optional: add a free Gemini API key from Google AI Studio to extract directly from boarding pass screenshots, PDFs, or messy emails inside Trip App by DaValid. Stored only on your phone.
                </p>
                <input
                  id="gemini-api-key-input"
                  type="password"
                  className="input mono"
                  placeholder="AIza..."
                  value={settings.geminiApiKey}
                  onChange={(e) => onUpdateSettings({ geminiApiKey: e.target.value })}
                />
              </>
            )}
          </div>
        </>
      )}

      {tab === 'manual' && (
        <form className="panel" onSubmit={handleManualSubmit}>
          <h2 className="panel-title">
            <Plus size={16} /> Add to {trip.name}
          </h2>

          <div className="cat-picker">
            {CATEGORIES.map((cat) => (
              <button
                type="button"
                key={cat}
                id={`pick-cat-${cat}`}
                className={`cat-pick-btn ${category === cat ? 'active' : ''}`}
                onClick={() => setCategory(cat)}
              >
                <CategoryIcon category={cat} size={16} />
                {categoryLabel(cat)}
              </button>
            ))}
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="manual-title">Title *</label>
              <input
                id="manual-title"
                className="input"
                placeholder={
                  category === 'flight'
                    ? 'e.g. ANA NH 860'
                    : category === 'accommodation'
                    ? 'e.g. Aman Tokyo'
                    : category === 'transportation'
                    ? 'e.g. Narita Express #18'
                    : category === 'food'
                    ? 'e.g. Sushi Saito Dinner'
                    : 'e.g. teamLab Borderless'
                }
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="manual-subtitle">Subtitle</label>
              <input
                id="manual-subtitle"
                className="input"
                placeholder="Optional short note (e.g. Hong Kong → Tokyo)"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
              />
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="manual-start">Start *</label>
                <input
                  id="manual-start"
                  type="datetime-local"
                  className="input"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="manual-end">End</label>
                <input
                  id="manual-end"
                  type="datetime-local"
                  className="input"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                />
              </div>
            </div>

            {category === 'flight' && (
              <>
                <div className="form-row-2">
                  <div className="field">
                    <label htmlFor="manual-origin">From (IATA)</label>
                    <input
                      id="manual-origin"
                      className="input mono"
                      maxLength={4}
                      placeholder="HKG"
                      value={originCode}
                      onChange={(e) => setOriginCode(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="manual-dest">To (IATA)</label>
                    <input
                      id="manual-dest"
                      className="input mono"
                      maxLength={4}
                      placeholder="NRT"
                      value={destinationCode}
                      onChange={(e) => setDestinationCode(e.target.value)}
                    />
                  </div>
                </div>
                <div className="form-row-2">
                  <div className="field">
                    <label htmlFor="manual-gate">Gate</label>
                    <input
                      id="manual-gate"
                      className="input mono"
                      placeholder="42"
                      value={gate}
                      onChange={(e) => setGate(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="manual-seat">Seat</label>
                    <input
                      id="manual-seat"
                      className="input mono"
                      placeholder="14A"
                      value={seat}
                      onChange={(e) => setSeat(e.target.value)}
                    />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="manual-terminal">Terminal</label>
                  <input
                    id="manual-terminal"
                    className="input mono"
                    placeholder="T1"
                    value={terminal}
                    onChange={(e) => setTerminal(e.target.value)}
                  />
                </div>
              </>
            )}

            {category === 'accommodation' && (
              <div className="field">
                <label htmlFor="manual-room">Room Type</label>
                <input
                  id="manual-room"
                  className="input"
                  placeholder="Deluxe King / Tatami Suite"
                  value={roomType}
                  onChange={(e) => setRoomType(e.target.value)}
                />
              </div>
            )}

            {category === 'transportation' && (
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="manual-platform">Platform / Track</label>
                  <input
                    id="manual-platform"
                    className="input mono"
                    placeholder="Track 12"
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="manual-transit-seat">Car / Seat</label>
                  <input
                    id="manual-transit-seat"
                    className="input mono"
                    placeholder="Car 9 · 11E"
                    value={seat}
                    onChange={(e) => setSeat(e.target.value)}
                  />
                </div>
              </div>
            )}

            {category === 'food' && (
              <div className="field">
                <label htmlFor="manual-party">Party Size</label>
                <input
                  id="manual-party"
                  type="number"
                  min={1}
                  max={20}
                  className="input"
                  value={partySize}
                  onChange={(e) => setPartySize(e.target.value)}
                />
              </div>
            )}

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="manual-conf">Confirmation / PNR</label>
                <input
                  id="manual-conf"
                  className="input mono"
                  placeholder="WYP74K"
                  value={confirmationCode}
                  onChange={(e) => setConfirmationCode(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="manual-provider">Provider</label>
                <input
                  id="manual-provider"
                  className="input"
                  placeholder="Airline / Hotel / Venue"
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="manual-location">Location / Venue</label>
              <input
                id="manual-location"
                className="input"
                placeholder="Airport, station, or neighborhood"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="manual-address">Full Address (for Maps)</label>
              <input
                id="manual-address"
                className="input"
                placeholder="Street address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="manual-notes">Notes</label>
              <textarea
                id="manual-notes"
                className="textarea"
                placeholder="Baggage allowance, check-in codes, dietary notes..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div className="divider" />

            <div className="field">
              <label>Hyperlinks ({manualLinks.length})</label>
              {manualLinks.map((lnk) => (
                <div key={lnk.id} className="edit-row-item">
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <strong>{lnk.label}</strong> · {lnk.url}
                  </span>
                  <button
                    type="button"
                    className="btn-danger"
                    style={{ padding: '4px 7px', fontSize: 11 }}
                    onClick={() =>
                      setManualLinks((prev) => prev.filter((l) => l.id !== lnk.id))
                    }
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
              <div className="form-row-2">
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
                onClick={handleAddManualLink}
              >
                <Link2 size={14} /> Add Hyperlink
              </button>
            </div>

            <div className="field">
              <label>Photos & Tickets ({manualImages.length})</label>
              {manualImages.map((img) => (
                <div key={img.id} className="edit-row-item">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <img
                      src={img.src}
                      alt={img.caption || 'Upload'}
                      style={{ width: 34, height: 34, objectFit: 'cover', borderRadius: 7 }}
                    />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {img.caption || 'Uploaded photo'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn-danger"
                    style={{ padding: '4px 7px', fontSize: 11 }}
                    onClick={() =>
                      setManualImages((prev) => prev.filter((im) => im.id !== img.id))
                    }
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
              <label className="btn-secondary" style={{ cursor: 'pointer' }}>
                <ImagePlus size={14} /> Upload Photo / Boarding Pass
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  style={{ display: 'none' }}
                  onChange={handleUploadManualImages}
                />
              </label>
              <div className="form-row-2">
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
                  onClick={handleAddManualImageUrl}
                >
                  <Plus size={14} /> Attach Image URL
                </button>
              )}
            </div>

            <button id="save-manual-item-btn" type="submit" className="btn-primary">
              <Plus size={16} /> Add to Trip
            </button>
          </div>
        </form>
      )}

      {tab === 'calendar' && (
        <>
          <div className="panel">
            <h2 className="panel-title">
              <Calendar size={16} /> Direct Google Calendar Sync
            </h2>
            <p className="panel-desc">
              Sign in from your phone browser to fetch events and auto-classify flights, stays, transportation, events, and food.
            </p>
            <div className="field">
              <label htmlFor="gcal-client-id">Google OAuth Web Client ID</label>
              <input
                id="gcal-client-id"
                className="input mono"
                placeholder="xxxx.apps.googleusercontent.com"
                value={settings.googleClientId}
                onChange={(e) => onUpdateSettings({ googleClientId: e.target.value })}
              />
            </div>
            <div className="form-row-2">
              <div className="field">
                <label htmlFor="gcal-from">From Date</label>
                <input
                  id="gcal-from"
                  type="date"
                  className="input"
                  value={gcalStart}
                  onChange={(e) => setGcalStart(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="gcal-to">To Date</label>
                <input
                  id="gcal-to"
                  type="date"
                  className="input"
                  value={gcalEnd}
                  onChange={(e) => setGcalEnd(e.target.value)}
                />
              </div>
            </div>
            <button
              id="connect-gcal-btn"
              className="btn-primary"
              disabled={gcalLoading}
              onClick={handleGoogleSync}
            >
              <Calendar size={15} /> {gcalLoading ? 'Connecting…' : 'Connect & Fetch Google Calendar'}
            </button>
          </div>

          <div className="panel">
            <h2 className="panel-title">
              <FileUp size={16} /> Instant .ics Calendar Import (Zero Setup)
            </h2>
            <p className="panel-desc">
              Import any `.ics` file exported from Google Calendar or airline confirmation emails offline.
            </p>
            <div className="btn-row">
              <label className="btn-secondary" style={{ cursor: 'pointer' }}>
                <FileUp size={14} /> Upload .ics File
                <input
                  type="file"
                  accept=".ics,text/calendar"
                  style={{ display: 'none' }}
                  onChange={handleIcsFile}
                />
              </label>
              <button
                id="load-sample-ics-btn"
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setIcsText(SAMPLE_GOOGLE_CALENDAR_ICS);
                  handleParseIcs(SAMPLE_GOOGLE_CALENDAR_ICS, 'google_calendar');
                }}
              >
                <Sparkles size={14} /> Try Sample .ics
              </button>
            </div>
            <textarea
              id="ics-paste-input"
              className="textarea mono"
              style={{ fontSize: 12 }}
              placeholder="Or paste BEGIN:VCALENDAR ... END:VCALENDAR"
              value={icsText}
              onChange={(e) => setIcsText(e.target.value)}
            />
            {icsText.trim() && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => handleParseIcs(icsText, 'google_calendar')}
              >
                Parse & Preview Events
              </button>
            )}
            {gcalError && (
              <p className="panel-desc" style={{ color: 'var(--sev-urgent-fg)', fontWeight: 600 }}>
                {gcalError}
              </p>
            )}
          </div>

          {previewItems.length > 0 && (
            <div className="panel">
              <h3 className="panel-title">
                Detected Travel Items ({selectedIds.size}/{previewItems.length})
              </h3>
              <div className="preview-list">
                {previewItems.map((item) => {
                  const checked = selectedIds.has(item.id);
                  return (
                    <label key={item.id} className="preview-row" style={{ cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = new Set(selectedIds);
                          if (next.has(item.id)) next.delete(item.id);
                          else next.add(item.id);
                          setSelectedIds(next);
                        }}
                        style={{ marginTop: 3 }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                          <span className={`cat-badge ${item.category}`}>
                            <CategoryIcon category={item.category} size={11} />
                            {categoryLabel(item.category)}
                          </span>
                          <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                            {item.startTime.slice(0, 10)} · {formatTime(item.startTime)}
                          </span>
                        </div>
                        <div style={{ fontWeight: 700, fontSize: 14 }}>{item.title}</div>
                        {item.confirmationCode && (
                          <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                            Ref: {item.confirmationCode}
                          </div>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>
              <button id="confirm-ics-import-btn" className="btn-primary" onClick={handleConfirmImport}>
                <Check size={16} /> Import Selected
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}
