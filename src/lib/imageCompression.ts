// src/lib/imageCompression.ts
// Compresses images before upload and converts them to WebP (or PNG for
// documents that must stay lossless). Falls back to the original file if the
// platform manipulator fails for any reason.

import { Image } from 'react-native';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export type CompressionFormat = 'webp' | 'png';

export interface CompressedImage {
  uri: string;
  contentType: string;
  extension: CompressionFormat | 'jpg';
  width: number | null;
  height: number | null;
}

export interface CompressImageOptions {
  maxDimension?: number;
  compress?: number;
  format?: CompressionFormat;
}

const CONTENT_TYPES: Record<CompressionFormat, string> = {
  webp: 'image/webp',
  png: 'image/png',
};

function guessContentType(uri: string): string {
  const lower = uri.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function getImageSize(
  uri: string,
): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      () => resolve(null),
    );
  });
}

export async function compressImage(
  uri: string,
  options: CompressImageOptions = {},
): Promise<CompressedImage> {
  const { maxDimension = 1600, compress = 0.8, format = 'webp' } = options;

  try {
    const context = ImageManipulator.manipulate(uri);
    const size = await getImageSize(uri);

    if (size && Math.max(size.width, size.height) > maxDimension) {
      const scale = maxDimension / Math.max(size.width, size.height);
      context.resize({
        width: Math.max(1, Math.round(size.width * scale)),
        height: Math.max(1, Math.round(size.height * scale)),
      });
    }

    const image = await context.renderAsync();
    const result = await image.saveAsync({
      compress,
      format: format === 'png' ? SaveFormat.PNG : SaveFormat.WEBP,
    });

    return {
      uri: result.uri,
      contentType: CONTENT_TYPES[format],
      extension: format,
      width: result.width,
      height: result.height,
    };
  } catch (error) {
    if (__DEV__) {
      console.warn('Image compression failed, using original file:', error);
    }
    return {
      uri,
      contentType: guessContentType(uri),
      extension: 'jpg',
      width: null,
      height: null,
    };
  }
}

export function replaceFileExtension(path: string, extension: string): string {
  return path.replace(/\.[a-z0-9]+$/i, `.${extension}`);
}
