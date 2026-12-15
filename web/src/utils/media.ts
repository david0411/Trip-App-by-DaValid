/**
 * Normalizes a user- or AI-provided URL so it safely opens in the phone's default browser.
 * Returns null if the protocol is unsafe (e.g. javascript:).
 */
export function normalizeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return null;
  if (/^(https?:|mailto:|tel:)/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/**
 * On Android, wraps http/https URLs in an Android intent:// URI targeting Brave
 * (com.brave.browser) with S.browser_fallback_url so links open directly in Brave
 * instead of an in-app Custom Tab overlay. Falls back to standard target="_blank"
 * on iOS and desktop.
 */
export function getBraveLinkProps(url: string): {
  href: string;
  target?: string;
  rel: string;
} {
  const isAndroid =
    typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
  if (isAndroid && /^https?:\/\//i.test(url)) {
    const scheme = url.toLowerCase().startsWith('http://') ? 'http' : 'https';
    const body = url.replace(/^https?:\/\//i, '').split('#')[0];
    const fallback = encodeURIComponent(url);
    return {
      href: `intent://${body}#Intent;scheme=${scheme};package=com.brave.browser;S.browser_fallback_url=${fallback};end`,
      rel: 'noopener noreferrer',
    };
  }
  return {
    href: url,
    target: '_blank',
    rel: 'noopener noreferrer',
  };
}

export function normalizeImageSrc(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(trimmed)) return trimmed;
  if (/^data:image\/svg\+xml;utf8,/i.test(trimmed)) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

/**
 * Compresses an uploaded phone photo/screenshot into a lightweight JPEG data URL
 * so multiple tickets/boarding passes store fast and safely in offline IndexedDB/localStorage.
 */
export async function compressImageFileToDataUrl(
  file: File,
  maxDimension = 1280,
  quality = 0.82
): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });

  // Skip canvas re-encoding for SVGs or tiny images (< 180 KB)
  if (file.type === 'image/svg+xml' || file.size < 180 * 1024) {
    return rawDataUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width >= height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      try {
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

/**
 * Generates a crisp offline SVG boarding-pass visual for the demo flight item
 * so users can immediately test the full-screen image viewer.
 */
export function createSampleBoardingPassDataUrl(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
  <rect width="640" height="360" rx="24" fill="#1C252C"/>
  <rect x="24" y="24" width="592" height="312" rx="18" fill="#FAF7F2"/>
  <rect x="24" y="24" width="592" height="66" rx="18" fill="#1D4E89"/>
  <rect x="24" y="68" width="592" height="22" fill="#1D4E89"/>
  <text x="48" y="64" fill="#FFFFFF" font-family="system-ui,sans-serif" font-size="22" font-weight="700">CATHAY PACIFIC · CX 506</text>
  <text x="590" y="62" text-anchor="end" fill="#CFE2FA" font-family="monospace" font-size="16" font-weight="600">BOARDING PASS</text>
  <text x="52" y="154" fill="#1C252C" font-family="monospace" font-size="52" font-weight="700">HKG</text>
  <text x="52" y="178" fill="#5B6670" font-family="system-ui,sans-serif" font-size="14">Hong Kong T1</text>
  <line x1="190" y1="140" x2="310" y2="140" stroke="#C85A32" stroke-width="3" stroke-dasharray="6 6"/>
  <text x="250" y="130" text-anchor="middle" fill="#C85A32" font-family="system-ui,sans-serif" font-size="22">✈</text>
  <text x="330" y="154" fill="#1C252C" font-family="monospace" font-size="52" font-weight="700">KIX</text>
  <text x="330" y="178" fill="#5B6670" font-family="system-ui,sans-serif" font-size="14">Osaka Kansai T1</text>
  <line x1="48" y1="206" x2="430" y2="206" stroke="#E2DDD4" stroke-width="2"/>
  <text x="52" y="236" fill="#848E96" font-family="system-ui,sans-serif" font-size="12" font-weight="700">GATE</text>
  <text x="52" y="266" fill="#1C252C" font-family="monospace" font-size="26" font-weight="700">42</text>
  <text x="150" y="236" fill="#848E96" font-family="system-ui,sans-serif" font-size="12" font-weight="700">SEAT</text>
  <text x="150" y="266" fill="#1C252C" font-family="monospace" font-size="26" font-weight="700">14A</text>
  <text x="260" y="236" fill="#848E96" font-family="system-ui,sans-serif" font-size="12" font-weight="700">PNR</text>
  <text x="260" y="266" fill="#C85A32" font-family="monospace" font-size="26" font-weight="700">WYP74K</text>
  <text x="52" y="308" fill="#5B6670" font-family="monospace" font-size="13">DEP 10:15 · PREMIUM ECONOMY · 2x23KG</text>
  <rect x="466" y="120" width="124" height="124" rx="12" fill="#FFFFFF" stroke="#E2DDD4" stroke-width="2"/>
  <g fill="#1C252C">
    <rect x="480" y="134" width="28" height="28" rx="3"/>
    <rect x="486" y="140" width="16" height="16" fill="#FFFFFF"/>
    <rect x="490" y="144" width="8" height="8"/>
    <rect x="548" y="134" width="28" height="28" rx="3"/>
    <rect x="554" y="140" width="16" height="16" fill="#FFFFFF"/>
    <rect x="558" y="144" width="8" height="8"/>
    <rect x="480" y="202" width="28" height="28" rx="3"/>
    <rect x="486" y="208" width="16" height="16" fill="#FFFFFF"/>
    <rect x="490" y="212" width="8" height="8"/>
    <rect x="518" y="140" width="10" height="10"/><rect x="532" y="152" width="10" height="10"/>
    <rect x="516" y="170" width="14" height="14"/><rect x="540" y="172" width="12" height="12"/>
    <rect x="558" y="178" width="14" height="14"/><rect x="486" y="172" width="18" height="10"/>
    <rect x="520" y="196" width="12" height="12"/><rect x="540" y="204" width="18" height="10"/>
    <rect x="522" y="218" width="14" height="10"/><rect x="554" y="218" width="20" height="12"/>
  </g>
  <text x="528" y="272" text-anchor="middle" fill="#5B6670" font-family="monospace" font-size="12">SCAN AT GATE</text>
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
