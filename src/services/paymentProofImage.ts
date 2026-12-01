export const PAYMENT_PROOF_MAX_BYTES = 8 * 1024 * 1024;

export type PaymentProofReadSource = 'web-file';

type SupportedImage = {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/heic' | 'image/heif';
  extension: 'png' | 'jpg' | 'webp' | 'heic' | 'heif';
};

type ReadMethod = 'blob-arraybuffer' | 'filereader';
type DecodeMethod = 'create-image-bitmap' | 'object-url' | 'data-url';

const imageFormats: SupportedImage[] = [
  { mimeType: 'image/png', extension: 'png' },
  { mimeType: 'image/jpeg', extension: 'jpg' },
  { mimeType: 'image/webp', extension: 'webp' },
  { mimeType: 'image/heic', extension: 'heic' },
  { mimeType: 'image/heif', extension: 'heif' },
];

const heicBrands = new Set(['heic', 'heix', 'hevc', 'hevx']);
const heifBrands = new Set(['heif', 'mif1', 'msf1', 'heim', 'heis', 'hevm', 'hevs']);

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

function detectImage(bytes: Uint8Array): SupportedImage | undefined {
  if (bytes.length >= 8 && ascii(bytes, 0, 8) === '\x89PNG\r\n\x1a\n') return imageFormats[0];
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return imageFormats[1];
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return imageFormats[2];

  // HEIC/HEIF are ISO-BMFF containers. Trust their ftyp brands, not picker MIME or extension.
  if (bytes.length >= 16 && ascii(bytes, 4, 4) === 'ftyp') {
    const declaredLength = (bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3];
    const boxLength = declaredLength > 0 ? Math.min(bytes.length, declaredLength) : bytes.length;
    const brands = [ascii(bytes, 8, 4)];
    for (let offset = 16; offset + 4 <= boxLength; offset += 4) brands.push(ascii(bytes, offset, 4));
    if (brands.some(brand => heicBrands.has(brand))) return imageFormats[3];
    if (brands.some(brand => heifBrands.has(brand))) return imageFormats[4];
  }
  return undefined;
}

function logImageDiagnostic(details: Record<string, string | number | undefined>) {
  // Never include the file name, image data, account data, or upload token.
  console.info('[payment-proof-image]', details);
}

function readWithFileReader(blob: Blob, resultType: 'arraybuffer'): Promise<ArrayBuffer>;
function readWithFileReader(blob: Blob, resultType: 'dataurl'): Promise<string>;
function readWithFileReader(blob: Blob, resultType: 'arraybuffer' | 'dataurl'): Promise<ArrayBuffer | string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (resultType === 'arraybuffer' && reader.result instanceof ArrayBuffer) resolve(reader.result);
      else if (resultType === 'dataurl' && typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('unreadable'));
    };
    reader.onerror = () => reject(new Error('unreadable'));
    reader.onabort = () => reject(new Error('unreadable'));
    if (resultType === 'arraybuffer') reader.readAsArrayBuffer(blob);
    else reader.readAsDataURL(blob);
  });
}

async function readHeader(file: File): Promise<{ bytes: Uint8Array; method: ReadMethod }> {
  const prefix = file.slice(0, 4096);
  try {
    const bytes = new Uint8Array(await prefix.arrayBuffer());
    if (bytes.length) return { bytes, method: 'blob-arraybuffer' };
  } catch {
    // Provider-backed Android Chrome files may require FileReader.
  }
  try {
    const bytes = new Uint8Array(await readWithFileReader(prefix, 'arraybuffer'));
    if (bytes.length) return { bytes, method: 'filereader' };
  } catch {
    // Keep the error generic; never expose browser or provider details.
  }
  logImageDiagnostic({ stage: 'header-read', result: 'failed', fileType: file.type || '(empty)',
    extension: file.name.split('.').pop()?.toLowerCase() || '(none)', sizeBytes: file.size });
  throw new Error('unreadable');
}

function normalizedFile(file: File, blob: Blob, image: SupportedImage): File {
  const baseName = (file.name.split(/[\\/]/).pop() ?? '').replace(/\.[^.]*$/, '') || 'payment-proof';
  return new File([blob], `${baseName}.${image.extension}`, {
    type: image.mimeType,
    lastModified: file.lastModified,
  });
}

async function loadImage(source: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const image = new Image();
    image.onload = () => image.naturalWidth > 0 && image.naturalHeight > 0
      ? resolve()
      : reject(new Error('unreadable'));
    image.onerror = () => reject(new Error('unreadable'));
    image.src = source;
  });
}

async function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return readWithFileReader(blob, 'dataurl');
}

export async function readPaymentProofAsDataUrl(file: File): Promise<string> {
  return readBlobAsDataUrl(file);
}

async function verifyDecodable(blob: Blob, file: File): Promise<DecodeMethod> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      const valid = bitmap.width > 0 && bitmap.height > 0;
      bitmap.close();
      if (valid) return 'create-image-bitmap';
    } catch {
      // Continue with browser Image so older Safari and WebView decoders can be used.
      logImageDiagnostic({ stage: 'decode-createImageBitmap', result: 'failed' });
    }
  } else {
    logImageDiagnostic({ stage: 'decode-createImageBitmap', result: 'unavailable' });
  }

  let objectUrl: string | undefined;
  try {
    objectUrl = URL.createObjectURL(blob);
    await loadImage(objectUrl);
    return 'object-url';
  } catch {
    // A strict img-src policy can reject blob: URLs; retry using FileReader data URL.
    logImageDiagnostic({ stage: 'decode-object-url', result: 'failed-or-blocked' });
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }

  try {
    await loadImage(await readBlobAsDataUrl(blob));
    return 'data-url';
  } catch {
    logImageDiagnostic({ stage: 'image-decode', result: 'failed', fileType: file.type || '(empty)',
      extension: file.name.split('.').pop()?.toLowerCase() || '(none)', sizeBytes: file.size });
    throw new Error('unreadable');
  }
}

export async function preparePaymentProofImage(file: File,
  source: PaymentProofReadSource = 'web-file'): Promise<File> {
  if (!file.size) {
    logImageDiagnostic({ stage: 'size-check', result: 'empty', source });
    throw new Error('invalid');
  }
  if (file.size > PAYMENT_PROOF_MAX_BYTES) {
    logImageDiagnostic({ stage: 'size-check', result: 'too-large', source, sizeBytes: file.size });
    throw new Error('tooLarge');
  }

  const { bytes: header, method } = await readHeader(file);
  const detected = detectImage(header);
  logImageDiagnostic({ stage: 'format-detect', result: detected ? 'supported' : 'unsupported', source,
    declaredMime: file.type || '(empty)', extension: file.name.split('.').pop()?.toLowerCase() || '(none)',
    sizeBytes: file.size, readMethod: method, detectedMime: detected?.mimeType });
  if (!detected) throw new Error('invalid');

  if (detected.mimeType === 'image/heic' || detected.mimeType === 'image/heif') {
    try {
      const { heicTo } = await import('heic-to/csp');
      const converted = await heicTo({ blob: file, type: 'image/jpeg', quality: 0.96 });
      if (!converted.size || converted.size > PAYMENT_PROOF_MAX_BYTES) throw new Error('tooLarge');
      const decodedBy = await verifyDecodable(converted, file);
      logImageDiagnostic({ stage: 'heic-convert', result: 'success', source, decodedBy,
        convertedBytes: converted.size });
      return normalizedFile(file, converted, imageFormats[1]);
    } catch (error) {
      if (error instanceof Error && error.message === 'tooLarge') throw error;
      logImageDiagnostic({ stage: 'heic-convert', result: 'failed', source });
      throw new Error('unreadable');
    }
  }

  const normalized = normalizedFile(file, file, detected);
  const decodedBy = await verifyDecodable(normalized, normalized);
  logImageDiagnostic({ stage: 'image-decode', result: 'success', source, decodedBy,
    detectedMime: detected.mimeType });
  return normalized;
}
