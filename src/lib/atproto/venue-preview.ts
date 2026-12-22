import { MENU_COLLECTION, VENUE_COLLECTION, type MenuRecord, type VenueRecord } from './records';
import { readVenueRecords } from './venue-read';

// This fixture is only read by /bars/preview. It is not a resolvable actor,
// takes no input from the request, and is never written to an account.
const did = 'did:web:longwake.example';
const key = '3mfbp3r42nk22';
const publishedAt = '2026-12-01T00:00:00.000Z';

const venue = {
  $type: VENUE_COLLECTION,
  name: 'The Long Wake',
  description: 'A six-stool bar on a street that ends at the water. Cold martinis, good ice, and a kitchen that stays open late.',
  location: {
    $type: 'community.lexicon.location.address',
    street: '8 Lantern Lane',
    locality: 'Stillwater Harbor',
    country: 'US',
  },
  hours: 'Wed–Thu, 5–11 pm\nFri–Sat, 5 pm–midnight\nSun, 4–9 pm',
  currentMenu: { name: 'Winter drinks', uri: `at://${did}/${MENU_COLLECTION}/${key}` },
  createdAt: publishedAt,
} satisfies VenueRecord;

const menu = {
  $type: MENU_COLLECTION,
  venue: { entity: { name: venue.name, did } },
  title: venue.currentMenu.name,
  publishedAt,
  sections: [
    {
      name: 'Cold and bright',
      items: [
        { drink: { name: 'Daiquiri' }, description: 'White rum, fresh lime, cane sugar', price: { amount: 1400, currency: 'USD' } },
        { drink: { name: 'Gimlet' }, description: 'London dry gin, lime cordial', price: { amount: 1500, currency: 'USD' } },
        { drink: { name: 'Tom Collins' }, description: 'Gin, lemon, sugar, soda', price: { amount: 1400, currency: 'USD' } },
      ],
    },
    {
      name: 'Dark and stirred',
      items: [
        { drink: { name: 'Manhattan' }, description: 'Rye, sweet vermouth, Angostura bitters', price: { amount: 1600, currency: 'USD' } },
        { drink: { name: 'Negroni' }, description: 'Gin, Campari, sweet vermouth', price: { amount: 1500, currency: 'USD' } },
        { drink: { name: 'Boulevardier' }, description: 'Bourbon, Campari, sweet vermouth', price: { amount: 1600, currency: 'USD' } },
      ],
    },
  ],
} satisfies MenuRecord;

export function readVenuePreview() {
  return readVenueRecords({
    actor: { did, handle: null, sample: true },
    async getRecord(collection, rkey) {
      if (collection === VENUE_COLLECTION && rkey === 'self') return { status: 200, value: venue };
      if (collection === MENU_COLLECTION && rkey === key) return { status: 200, value: menu };
      return { status: 404, value: null };
    },
  });
}
