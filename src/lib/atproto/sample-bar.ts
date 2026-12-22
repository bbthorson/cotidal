import { MENU_COLLECTION, VENUE_COLLECTION, SELF_RKEY } from './vocab';
import type { MenuRecord, VenueRecord } from './records';

/**
 * A made-up bar's records, as its repository would hold them: 174 Rich, at
 * `/bars/174rich.test` (`sample-people.ts`). It shows a bar site without
 * standing in for any real bar. Three of its drinks are its own (Harbor Light,
 * Last Ferry, Low Tide), so the map places them from their ingredients.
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
      name: 'Martinis, very cold',
      items: [
        { drink: { name: 'Dry Martini' }, description: 'London dry gin, dry vermouth, lemon twist', price: usd(16) },
        { drink: { name: 'Gibson' }, description: 'Gin, dry vermouth, onions pickled here', price: usd(16) },
        { drink: { name: 'Vesper' }, description: 'Gin, vodka, Lillet Blanc', price: usd(17) },
      ],
    },
    {
      name: 'Cold and bright',
      items: [
        { drink: { name: 'Daiquiri' }, description: 'White rum, fresh lime, cane sugar', price: usd(14) },
        { drink: { name: 'Southside' }, description: 'Gin, lime, mint', price: usd(15) },
        { drink: { name: 'Harbor Light' }, description: 'Gin, grapefruit, lime, honey, sea salt', price: usd(15) },
      ],
    },
    {
      name: 'Dark and stirred',
      items: [
        { drink: { name: 'Manhattan' }, description: 'Rye, sweet vermouth, Angostura bitters', price: usd(16) },
        { drink: { name: 'Boulevardier' }, description: 'Bourbon, Campari, sweet vermouth', price: usd(16) },
        { drink: { name: 'Last Ferry' }, description: 'Rye, Averna, maple syrup, black walnut bitters', price: usd(17) },
      ],
    },
    {
      name: 'Easy, or none',
      items: [
        { drink: { name: 'Bamboo' }, description: 'Fino sherry, dry vermouth, orange bitters', price: usd(13) },
        { drink: { name: 'Pilsner' }, description: 'From the tap, in a cold glass', price: usd(8) },
        { drink: { name: 'Low Tide' }, description: 'Grapefruit juice, rosemary syrup, tonic, sea salt. No alcohol', price: usd(10) },
      ],
    },
  ],
} satisfies MenuRecord;

export const SAMPLE_BAR_RECORDS: Record<string, unknown> = {
  [`${VENUE_COLLECTION}/${SELF_RKEY}`]: venue,
  [`${MENU_COLLECTION}/${MENU_KEY}`]: menu,
};
