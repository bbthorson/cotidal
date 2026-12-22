import { MENU_COLLECTION, VENUE_COLLECTION, SELF_RKEY } from './vocab';
import type { MenuRecord, VenueRecord } from './records';

/**
 * A made-up bar's records, as its repository would hold them: 174 Rich, at
 * `/bars/174rich.test` (`sample-people.ts`). It shows a bar site without
 * standing in for any real bar. Its four cocktails are its own, one for each
 * region, so the map places them from their ingredients.
 */

export const SAMPLE_BAR_DID = 'did:plc:samplebarrichaaaaaaaaaaa';
const MENU_KEY = '3mfbp3r42nk22';
const publishedAt = '2026-12-01T00:00:00.000Z';
const usd = (dollars: number) => ({ amount: dollars * 100, currency: 'USD' });

const venue = {
  $type: VENUE_COLLECTION,
  name: '174 Rich',
  description: 'A six-stool bar on a street that ends at the water. Cold martinis, good ice, and a kitchen that stays open late.',
  location: {
    $type: 'community.lexicon.location.address',
    street: '8 Lantern Lane',
    locality: 'Stillwater Harbor',
    country: 'US',
  },
  hours: 'Wed–Thu, 5–11 pm\nFri–Sat, 5 pm–midnight\nSun, 4–9 pm',
  look: { color: { r: 32, g: 56, b: 84 } },
  currentMenu: { name: 'Winter drinks', uri: `at://${SAMPLE_BAR_DID}/${MENU_COLLECTION}/${MENU_KEY}` },
  createdAt: publishedAt,
} satisfies VenueRecord;

const menu = {
  $type: MENU_COLLECTION,
  venue: { entity: { name: venue.name, did: SAMPLE_BAR_DID } },
  title: venue.currentMenu.name,
  publishedAt,
  createdAt: publishedAt,
  sections: [
    {
      name: 'Cocktails',
      items: [
        { drink: { name: 'Pepperoncini Martini' }, description: 'Gin, dry vermouth, pepperoncini brine', price: usd(16) },
        { drink: { name: 'Fire Escape' }, description: 'Tequila, grapefruit, lime, honey, chili', price: usd(15) },
        { drink: { name: 'Quiet Hours' }, description: 'Rye, Averna, fernet, orange bitters', price: usd(16) },
        { drink: { name: 'Last Call' }, description: 'Bourbon, coffee liqueur, maple syrup, black walnut bitters', price: usd(16) },
      ],
    },
    {
      name: 'Wine, beer and cider',
      items: [
        { drink: { name: 'Grüner Veltliner' }, description: 'The house white', price: usd(12) },
        { drink: { name: 'Beaujolais' }, description: 'The house red, served with a chill', price: usd(12) },
        { drink: { name: 'Dutchess Ales Ghost Beer' }, description: 'Pale ale, 4.8%', price: usd(9) },
        { drink: { name: 'Dry Cider' }, description: 'Crisp, and not at all sweet', price: usd(9) },
      ],
    },
  ],
} satisfies MenuRecord;

export const SAMPLE_BAR_RECORDS: Record<string, unknown> = {
  [`${VENUE_COLLECTION}/${SELF_RKEY}`]: venue,
  [`${MENU_COLLECTION}/${MENU_KEY}`]: menu,
};
