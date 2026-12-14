# Waypoint — 100% Phone-Only Offline Travel PWA

Waypoint is an installable mobile travel app (PWA) for iPhone and Android—**zero backend, zero accounts, 100% on-device storage**.

## Key Features
- **5-Bubble Home Screen**: Glanceable bubbles for **Flight**, **Accommodation**, **Transportation**, **Event**, and **Food**. Tap any bubble to inspect full details, confirmation codes, addresses, and notes.
- **Auto-Loaded Today View**: Opens automatically to your current trip and today's schedule, with a one-tap day strip for other days.
- **Light & Dark Mode Switch**: Instant toggle in the header, persisted on-device.
- **Phone-Only AI Import (No Computer / No MCP Needed)**:
  1. **Paste from Any Phone AI App**: Copy Waypoint's built-in AI Collector Prompt into Gemini, ChatGPT, or Claude on your phone, let the AI collect your emails/screenshots/itinerary, then paste the reply (or tap a `#import=...` **Magic Import Link**) straight into Waypoint.
  2. **Built-In Gemini Screenshot & Email Extractor**: Optionally add your own free Gemini API key (stored only on-device) to upload boarding passes, hotel screenshots, PDFs, or messy confirmation emails directly inside Waypoint.
  3. **Android Web Share Target**: Share text or links straight from other apps into Waypoint.
- **Google Calendar + `.ics` Import**: Direct in-browser Google Calendar OAuth sync plus offline `.ics` file import & export.
- **Offline-First PWA**: IndexedDB persistence + caching Service Worker for *Add to Home Screen* on iOS & Android.

## Local Development & Static Deployment
```bash
npm --prefix web install
npm run dev       # Local dev server
npm run build     # Outputs static PWA bundle to web/dist/
```

Deploy `web/dist/` to any free static host (**Cloudflare Pages**, **Vercel**, **Netlify**, or **GitHub Pages**), open the HTTPS URL on your phone, and tap **Add to Home Screen** (iOS Safari) or **Install App** (Android Chrome).
