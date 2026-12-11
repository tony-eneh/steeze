import { DesignImage } from '../models/design.models';

/** The thumbnail: the image flagged primary, else the first by sort order. */
export function primaryImageUrl(
  images: DesignImage[] | null | undefined
): string | null {
  if (!images?.length) {
    return null;
  }
  return (images.find((image) => image.isPrimary) ?? images[0]).url;
}

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

// Long edge after downscaling: plenty for a phone screen and a zoomed photo.
const MAX_EDGE = 2048;

export class UploadRejectedError extends Error {}

/**
 * Checks a picked photo against the API's limits (5 MB; JPEG, PNG, WebP or
 * AVIF) and downscales large ones with a canvas so phone camera shots fit.
 * Throws UploadRejectedError with a message the user can act on.
 */
export async function prepareImageForUpload(file: File): Promise<File> {
  if (!UPLOAD_TYPES.includes(file.type)) {
    throw new UploadRejectedError('Choose a JPEG, PNG, WebP or AVIF photo.');
  }

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    // The browser cannot decode it (AVIF on older WebViews); send it as is.
  }

  const needsResize =
    !!bitmap && Math.max(bitmap.width, bitmap.height) > MAX_EDGE;

  if (!bitmap || (!needsResize && file.size <= MAX_UPLOAD_BYTES)) {
    bitmap?.close();
    return assertSize(file);
  }

  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    bitmap.close();
    return assertSize(file);
  }
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.85)
  );
  if (!blob) {
    return assertSize(file);
  }

  const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
  return assertSize(new File([blob], name, { type: 'image/jpeg' }));
}

function assertSize(file: File): File {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new UploadRejectedError(
      'That photo is larger than 5 MB. Choose a smaller one.'
    );
  }
  return file;
}
