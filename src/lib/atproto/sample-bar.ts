import { MENU_COLLECTION, VENUE_COLLECTION, SELF_RKEY } from './vocab';
import type { MenuRecord, VenueRecord } from './records';

/**
 * A made-up bar's records, as its repository would hold them: 174 Rich, at
 * `/bars/174rich.test` (`sample-people.ts`). It shows a bar site without
 * standing in for any real bar. How it works opens on its menu, so the menu
 * is one that is hard to read: eight drinks of its own, two in each quarter of
 * the map, placed from their ingredients. Names alike taste apart (Quiet Hours
 * and Small Hours), one spirit is three different drinks (mezcal), and two
 * with nothing in common on paper sit side by side (Low Tide, Tomato Season):
 * `tests/unit/sample-bar.test.ts` holds it to that.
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
        { drink: { name: 'Low Tide' }, description: 'Mezcal, fino sherry, dry vermouth, saline', price: usd(17) },
        { drink: { name: 'Quiet Hours' }, description: 'Rye, Averna, fernet, orange bitters', price: usd(16) },
        { drink: { name: 'Paper Lanterns' }, description: 'Gin, lemon, elderflower, cucumber, soda', price: usd(15) },
        { drink: { name: 'Old Rope' }, description: 'Mezcal, Campari, sweet vermouth', price: usd(16) },
        { drink: { name: 'Small Hours' }, description: 'Cognac, crème de cacao, cream', price: usd(16) },
        { drink: { name: 'Tomato Season' }, description: 'Vodka, tomato water, dry vermouth, basil, saline', price: usd(15) },
        { drink: { name: 'Black Ice' }, description: 'Vodka, coffee liqueur, crème de cacao', price: usd(15) },
        { drink: { name: 'Kind Regards' }, description: 'Mezcal, pineapple, lime, honey', price: usd(16) },
      ],
    },
  ],
} satisfies MenuRecord;

export const SAMPLE_BAR_RECORDS: Record<string, unknown> = {
  [`${VENUE_COLLECTION}/${SELF_RKEY}`]: venue,
  [`${MENU_COLLECTION}/${MENU_KEY}`]: menu,
};
