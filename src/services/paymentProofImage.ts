export const PAYMENT_PROOF_MAX_BYTES = 8 * 1024 * 1024;

type SupportedImage = {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/heic' | 'image/heif';
  extension: 'png' | 'jpg' | 'webp' | 'heic' | 'heif';
};

const imageFormats: SupportedImage[] = [
  { mimeType: 'image/png', extension: 'png' },
  { mimeType: 'image/jpeg', extension: 'jpg' },
  { mimeType: 'image/webp', extension: 'webp' },
  { mimeType: 'image/heic', extension: 'heic' },
  { mimeType: 'image/heif', extension: 'heif' },
];

const heifBrands = new Set(['heic', 'heix', 'hevc', 'hevx', 'heif', 'mif1', 'msf1', 'heim', 'heis', 'hevm', 'hevs']);

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

function detectImage(bytes: Uint8Array): SupportedImage | undefined {
  if (bytes.length >= 8 && ascii(bytes, 0, 8) === '\x89PNG\r\n\x1a\n') return imageFormats[0];
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return imageFormats[1];
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return imageFormats[2];

  // HEIC/HEIF is an ISO-BMFF container. Inspect its ftyp brands instead of
  // trusting an extension or a picker supplied MIME type.
  if (bytes.length >= 16 && ascii(bytes, 4, 4) === 'ftyp') {
    const declaredLength = (bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3];
    const boxLength = declaredLength > 0 ? Math.min(bytes.length, declaredLength) : bytes.length;
    const brands = [ascii(bytes, 8, 4)];
    for (let offset = 16; offset + 4 <= boxLength; offset += 4) brands.push(ascii(bytes, offset, 4));
    const matchingBrand = brands.find(brand => heifBrands.has(brand));
    if (matchingBrand) return matchingBrand.startsWith('hei') || matchingBrand === 'mif1' || matchingBrand === 'msf1'
      ? imageFormats[4]
      : imageFormats[3];
  }
  return undefined;
}

async function verifyDecodable(blob: Blob): Promise<void> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      const valid = bitmap.width > 0 && bitmap.height > 0;
      bitmap.close();
      if (valid) return;
    } catch {
      // Some Android WebViews do not implement createImageBitmap for every
      // supported raster format. Fall back to their regular image decoder.
    }
  }

  const url = URL.createObjectURL(blob);
  try {
    await new Promise<void>((resolve, reject) => {
      const image = new Image();
      image.onload = () => image.naturalWidth > 0 && image.naturalHeight > 0
        ? resolve()
        : reject(new Error('unreadable'));
      image.onerror = () => reject(new Error('unreadable'));
      image.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function normalizedFile(file: File, blob: Blob, image: SupportedImage): File {
  const baseName = file.name.replace(/\.[^.]*$/, '') || 'payment-proof';
  return new File([blob], `${baseName}.${image.extension}`, {
    type: image.mimeType,
    lastModified: file.lastModified,
  });
}

export async function preparePaymentProofImage(file: File): Promise<File> {
  if (!file.size) throw new Error('invalid');
  if (file.size > PAYMENT_PROOF_MAX_BYTES) throw new Error('tooLarge');

  // ISO-BMFF compatible brands and some container headers extend beyond 64 B.
  const header = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  const detected = detectImage(header);
  if (!detected) throw new Error('invalid');

  if (detected.mimeType === 'image/heic' || detected.mimeType === 'image/heif') {
    try {
      // The CSP build avoids eval-based WASM initialization in Android WebView.
      const { heicTo } = await import('heic-to/csp');
      // const converted = await heicTo({ blob: file, type: 'image/jpeg', quality: 0.96 });
      const source = normalizedFile(file, file, detected);
      const converted = await heicTo({ blob: source, type: 'image/jpeg', quality: 0.96 });
      if (!converted.size || converted.size > PAYMENT_PROOF_MAX_BYTES) throw new Error('tooLarge');
      await verifyDecodable(converted);
      return normalizedFile(file, converted, imageFormats[1]);
    } catch (error) {
      if (error instanceof Error && error.message === 'tooLarge') throw error;
      throw new Error('unreadable');
    }
  }

  const normalized = normalizedFile(file, file, detected);
  await verifyDecodable(normalized);
  return normalized;
}
