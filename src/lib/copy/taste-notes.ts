/**
 * What is known of how taste works, a sentence at a time. Each is said once
 * its question is answered, never before, so it can't lean on the answer;
 * all of them, with where they come from, are on `/how-it-works`. What may be
 * said, and what was left out, is `docs/sensory-science.md`, Taste notes.
 */
export interface TasteNote {
  /** The question it follows (`palate/discovery-questions.ts`). */
  after: string;
  text: string;
  sources: readonly { title: string; author: string; year: number; url: string }[];
}

export const tasteNotes: readonly TasteNote[] = [
  {
    after: 'flavor_best',
    text: 'Flavor is partly smell: aromas pass from your mouth to your nose, and seem to come from your mouth.',
    sources: [
      { title: 'Differential neural responses evoked by orthonasal versus retronasal odorant perception in humans', author: 'Small et al.', year: 2005, url: 'https://doi.org/10.1016/j.neuron.2005.07.022' },
      { title: 'The role of congruency in retronasal odor referral to the mouth', author: 'Lim and Johnson', year: 2012, url: 'https://doi.org/10.1093/chemse/bjs003' },
    ],
  },
  {
    after: 'triad_sugar_texture',
    text: 'Sweet and sour can each hide some of the other, so a drink can hold more sugar than it seems to.',
    sources: [
      { title: 'Taste interactions between sweetness of sucrose and sourness of citric and tartaric acid among Chinese and Danish consumers', author: 'Junge et al.', year: 2020, url: 'https://doi.org/10.3390/foods9101425' },
    ],
  },
  {
    after: 'triad_bitter_botanical',
    text: 'Salt can make many bitter things taste less bitter.',
    sources: [
      { title: 'Suppression of bitterness by sodium: variation among bitter taste stimuli', author: 'Breslin and Beauchamp', year: 1995, url: 'https://doi.org/10.1093/chemse/20.6.609' },
    ],
  },
  {
    after: 'triad_smoke_oak',
    text: 'The smell of vanilla can make a sweet drink taste sweeter.',
    sources: [
      { title: 'Enhancement of sweetness ratings of aspartame by a vanilla odor presented either by orthonasal or retronasal routes', author: 'Sakai et al.', year: 2001, url: 'https://doi.org/10.2466/pms.2001.92.3c.1002' },
    ],
  },
  {
    after: 'coffee',
    text: 'The dry feel of coffee, tea or red wine is mostly touch, not taste.',
    sources: [
      { title: 'Oral astringency: a tactile component of flavor', author: 'Green', year: 1993, url: 'https://doi.org/10.1016/0001-6918(93)90078-6' },
      { title: 'Astringency is a trigeminal sensation that involves the activation of G protein-coupled signaling by phenolic compounds', author: 'Schöbel et al.', year: 2014, url: 'https://doi.org/10.1093/chemse/bju014' },
    ],
  },
  {
    after: 'dessert',
    text: 'The smell of caramel can make sugar taste sweeter and acid taste less sour.',
    sources: [
      { title: 'Confusing tastes and smells: how odours can influence the perception of sweet and sour tastes', author: 'Stevenson, Prescott and Boakes', year: 1999, url: 'https://doi.org/10.1093/chemse/24.6.627' },
    ],
  },
  {
    after: 'bitter_tol',
    text: 'How bitter quinine tastes differs from person to person, and genes seem to be part of why.',
    sources: [
      { title: 'Quinine bitterness and grapefruit liking associate with allelic variants in TAS2R31', author: 'Hayes et al.', year: 2015, url: 'https://doi.org/10.1093/chemse/bjv027' },
    ],
  },
  {
    after: 'texture',
    text: 'Fizz is both a feeling and a taste.',
    sources: [
      { title: 'The taste of carbonation', author: 'Chandrashekar et al.', year: 2009, url: 'https://doi.org/10.1126/science.1174601' },
    ],
  },
  {
    after: 'method',
    text: 'Sugar can taste less sweet when a drink is very cold.',
    sources: [
      { title: 'Temperature affects human sweet taste via at least two mechanisms', author: 'Green and Nachtigal', year: 2015, url: 'https://doi.org/10.1093/chemse/bjv021' },
    ],
  },
];
