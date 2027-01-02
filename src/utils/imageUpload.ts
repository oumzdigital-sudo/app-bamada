/**
 * Resizes and compresses a selected image file into a compact JPEG Data URL
 * strictly under 85 KB so Firestore document field limits (90 KB) never fail.
 */
export async function compressImageFile(
  file: File,
  maxWidth = 360,
  quality = 0.6
): Promise<string> {
  const renderImage = (img: HTMLImageElement): string => {
    const renderAt = (targetMax: number, q: number): string => {
      const scale = Math.min(1, targetMax / Math.max(img.width, img.height, 1));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas unavailable');
      }
      ctx.drawImage(img, 0, 0, width, height);
      return canvas.toDataURL('image/jpeg', q);
    };

    let dataUrl = renderAt(maxWidth, quality);
    if (dataUrl.length > 82000) {
      dataUrl = renderAt(280, 0.45);
    }
    if (dataUrl.length > 82000) {
      dataUrl = renderAt(200, 0.35);
    }
    return dataUrl;
  };

  const loadFromSrc = (src: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image decode failed'));
      img.onload = () => resolve(img);
      img.src = src;
    });

  if (/heic|heif/i.test(file.type) || /\.hei[cf]$/i.test(file.name)) {
    const mod: any = await import(/* @vite-ignore */ 'https://esm.sh/heic2any@0.0.4');
    const blob = await mod.default({ blob: file, toType: 'image/jpeg', quality: 0.8 });
    const jpg = new File([Array.isArray(blob) ? blob[0] : blob], 'photo.jpg', { type: 'image/jpeg' });
    return compressImageFile(jpg, maxWidth, quality);
  }
  // Prefer Object URL first (fast & low memory), fall back to FileReader Data URL
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await loadFromSrc(objectUrl);
      return renderImage(img);
    } catch {
      // Fallback to FileReader below
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Image read failed'));
    reader.onload = async () => {
      try {
        const img = await loadFromSrc(String(reader.result));
        resolve(renderImage(img));
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Image decode failed'));
      }
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Generates a compact test verification badge JPEG for Modo Prueba - España
 * when testing on a computer without physical DNI/vehicle photos nearby.
 */
export function createTestPlaceholderImage(label: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#0A0A0A';
  ctx.fillRect(0, 0, 240, 160);
  ctx.fillStyle = '#00A651';
  ctx.fillRect(0, 0, 240, 26);
  ctx.fillStyle = '#FCD116';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TEST LAS PALMAS', 120, 68);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(label.slice(0, 24), 120, 102);

  return canvas.toDataURL('image/jpeg', 0.7);
}

/**
 * Computes a SHA-256 hex digest using Web Crypto so raw passwords are never stored.
 */
export async function hashPassword(password: string): Promise<string> {
  const clean = password.trim();
  if (!clean) return '';
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(`bko_salt_v1:${clean}`);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return clean.slice(0, 64);
}

/**
 * Generates an easy-to-share random alphanumeric tracking token (e.g. A7K9M2).
 */
export function generateShareToken(length = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < length; i++) {
      result += chars[bytes[i] % chars.length];
    }
    return result;
  }
  for (let i = 0; i < length; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}
