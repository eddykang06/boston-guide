import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { attachPhotos, readPlaces } from '../src/lib/placeFiles';
import { preparePhotos } from '../src/lib/photos';

// Intent: adding a place's photos takes no renaming. Photos dropped under any name into a folder named after
// the place join it, iPhone HEIC photos work, existing Photos lines keep working, and a photo that matches
// no place stops the build naming the file (the add photos without renaming ask).
const places = readPlaces('src/content/places');
const photosOf = (id: string, files: string[]) => attachPhotos(places, files).find((p) => p.id === id)?.photos;

test('photos in a folder named after a place join it under any name, after its Photos line', () => {
  const files = ['happy-lamb-1.jpg', 'happy-lamb-2.jpg', 'Happy Lamb/IMG_1205.jpg', 'Happy Lamb/IMG_998.jpg', "Joe's Pizza/IMG_0042.jpg"];
  expect(photosOf('happy-lamb', files)).toEqual(['happy-lamb-1.jpg', 'happy-lamb-2.jpg', 'Happy Lamb/IMG_998.jpg', 'Happy Lamb/IMG_1205.jpg']);
  expect(photosOf('joe-s-pizza', files)).toEqual(['joes-2.jpg', 'joes-1.jpg', "Joe's Pizza/IMG_0042.jpg"]);
});

test('a photo that matches no place stops the build and names the file', () => {
  expect(() => attachPhotos(places, ['Happy Lam/IMG_1205.jpg'])).toThrow(
    'src/assets/photos/Happy Lam/IMG_1205.jpg matches no place. Move it into a folder named after its place.',
  );
  expect(() => attachPhotos(places, ['IMG_1205.jpg'])).toThrow('src/assets/photos/IMG_1205.jpg matches no place.');
});

test('an iPhone HEIC photo in a place folder becomes a JPG there', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'photos-'));
  const folder = path.join(dir, "Amorino's");
  try {
    mkdirSync(folder);
    copyFileSync('tests/fixtures/amorinos.heic', path.join(folder, 'IMG_1205.HEIC'));

    expect(await preparePhotos(dir, console)).toEqual(["Amorino's/IMG_1205.jpg"]);
    expect(existsSync(path.join(folder, 'IMG_1205.HEIC'))).toBe(false);
    const { format, width, height } = await sharp(path.join(folder, 'IMG_1205.jpg')).metadata();
    expect({ format, width, height }).toEqual({ format: 'jpeg', width: 320, height: 240 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
