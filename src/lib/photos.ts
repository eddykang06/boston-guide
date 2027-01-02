import { existsSync, promises as fs } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import decodeHeic from 'heic-decode';
import sharp, { type Sharp } from 'sharp';
import type { AstroIntegrationLogger } from 'astro';

type Logger = Pick<AstroIntegrationLogger, 'info' | 'warn'>;

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.bmp', '.tiff', '.tif', '.heic', '.heif']);

/**
 * Every photo under src/assets/photos should end in exactly `.jpg`, so a
 * place's Photos line never has to care what format an image was dropped in
 * as (a cafe-2.jpeg on disk once silently broke an entry that said
 * cafe-2.jpg). Files already stored as real JPEG bytes just get renamed;
 * anything else gets transcoded through sharp.
 */
async function ensurePhotoIsJpg(photosDir: string, filename: string, logger: Logger): Promise<void> {
  const ext = path.extname(filename);
  if (ext === '.jpg') return;
  if (!IMAGE_EXTENSIONS.has(ext.toLowerCase())) return;

  const sourcePath = path.join(photosDir, filename);
  const targetName = `${filename.slice(0, -ext.length)}.jpg`;
  const targetPath = path.join(photosDir, targetName);

  if (existsSync(targetPath)) {
    logger.warn(`Can't convert photos/${filename} -> photos/${targetName}: that name is already taken.`);
    return;
  }

  if (ext.toLowerCase() === '.jpg') {
    // Already real JPEG bytes, just non-lowercase extension - a plain rename
    // avoids a pointless lossy re-encode.
    await removeWithRetry(() => fs.rename(sourcePath, targetPath));
  } else {
    await (await openImage(sourcePath)).flatten({ background: '#ffffff' }).jpeg({ quality: 90 }).toFile(targetPath);
    // On Windows, a file just written by another process (or still open in
    // an editor/antivirus scan/Explorer preview) can briefly fail to unlink
    // with EBUSY/EPERM - retry instead of letting that reject and take down
    // the whole dev server.
    await removeWithRetry(() => fs.unlink(sourcePath));
  }
  logger.info(`photos/${filename} -> photos/${targetName}`);
}

// Prebuilt sharp reads no HEIC (its HEVC codec is patent-encumbered), so iPhone photos decode through libheif's WebAssembly build.
async function openImage(file: string): Promise<Sharp> {
  if (!/\.hei[cf]$/i.test(file)) return sharp(file);
  const { width, height, data } = await decodeHeic({ buffer: await fs.readFile(file) });
  return sharp(data, { raw: { width, height, channels: 4 } });
}

function isTransientFsError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return code === 'EBUSY' || code === 'EPERM' || code === 'EACCES';
}

async function removeWithRetry(op: () => Promise<void>, attempts = 5, delayMs = 200): Promise<void> {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      await op();
      return;
    } catch (err) {
      if (!isTransientFsError(err) || attempt === attempts) throw err;
      await sleep(delayMs);
    }
  }
}

/**
 * Turns every photo in `photosDir` and the place folders inside it into a .jpg, then lists the photos as
 * paths inside `photosDir` with forward slashes, such as `Happy Lamb/IMG_1234.jpg`.
 */
export async function preparePhotos(photosDir: string, logger: Logger): Promise<string[]> {
  if (!existsSync(photosDir)) return [];
  const photos = async () =>
    (await fs.readdir(photosDir, { recursive: true }))
      .filter((file) => IMAGE_EXTENSIONS.has(path.extname(file).toLowerCase()))
      .map((file) => file.split(path.sep).join('/'));
  for (const photo of await photos()) {
    try {
      await ensurePhotoIsJpg(photosDir, photo, logger);
    } catch (err) {
      // One locked/broken file shouldn't take down the whole dev server or
      // build - log it and keep going.
      logger.warn(`Couldn't normalize photos/${photo}: ${(err as Error).message}`);
    }
  }
  return photos();
}
