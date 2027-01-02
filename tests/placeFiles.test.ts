import { expect, test } from '@playwright/test';
import { parsePlaceFile } from '../src/lib/placeFiles';

// Intent: each category of place is one Markdown file, and a new place is added by filling in the slots of
// the blank place at its top, with no formatting to worry about (the one file per category ask).
const cafes = `# Cafes and desserts

Copy the blank place below to the end of the file and fill in what you know. Empty slots are fine.

Name:
Description:
Tags:
Photos:
Bucket list:
Region:

Name: PRB Boulangerie
Description: French bakery that I've passed by
and it looks super aesthetic and fun.
Tags: french, pastries
Photos: prb-1.png, prb-2.JPEG
Bucket list: yes
Region:

Name: Tatte
Description: Mediterranean-inspired cafe with pastries and fantastic brunch options.
Photos: tatte-1.jpg, tatte-2.jpg
Neighborhood: Harvard Square

Name: Magnolia Bakery
Description: The original one, get the banana pudding.
Region: nyc
`;

test('the blank place is skipped and each filled-in place becomes its slots', () => {
  expect(parsePlaceFile(cafes, 'cafes-and-desserts.md')).toEqual([
    {
      name: 'PRB Boulangerie',
      description: "French bakery that I've passed by and it looks super aesthetic and fun.",
      tags: ['french', 'pastries'],
      photos: ['prb-1.jpg', 'prb-2.jpg'],
      bucketList: true,
    },
    {
      name: 'Tatte',
      description: 'Mediterranean-inspired cafe with pastries and fantastic brunch options.',
      tags: [],
      photos: ['tatte-1.jpg', 'tatte-2.jpg'],
      bucketList: false,
      neighborhood: 'harvard-square',
    },
    {
      name: 'Magnolia Bakery',
      description: 'The original one, get the banana pudding.',
      tags: [],
      photos: [],
      bucketList: false,
      region: 'nyc',
    },
  ]);
});

test('a place with its Name left empty stops the build, naming the file and line', () => {
  const unnamed = cafes.replace('Name: Tatte', 'Name:');
  expect(() => parsePlaceFile(unnamed, 'cafes-and-desserts.md')).toThrow('cafes-and-desserts.md line 20: this place has no Name.');
});

test('a place missing its Name line stops the build at the slot it would repeat', () => {
  const merged = cafes.replace('Name: Tatte\n', '');
  expect(() => parsePlaceFile(merged, 'cafes-and-desserts.md')).toThrow(
    'cafes-and-desserts.md line 20: this place already has Description. Start each new place with a Name line.',
  );
});
