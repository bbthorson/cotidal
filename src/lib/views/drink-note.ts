import { chart, compass } from '@/lib/copy';
import { degreesTo } from '@/lib/drinks/search';
import type { Side } from '@/lib/palate/compare';
import { nearestOf } from '@/lib/palate/taste-reading';
import { peaks } from '@/lib/palate/terrain';

type Point = { x: number; y: number };

const sentenceCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * The few words a listed drink has on how it lies from your taste, on one
 * line of a phone: a drink you liked when it is right by it ("Like your
 * Manhattan"), else which way and how much ("Much crisper"). The hills are the
 * same for every row and finding them is the work, so it is made once a list.
 */
export function noteFrom(side: Pick<Side, 'terrain' | 'point'>, likeFor: (drink: Point & { name: string }) => string | null) {
  const hills = peaks(side.terrain);
  return (drink: Point & { name: string }): string => {
    const way = degreesTo(nearestOf(hills, drink, side.point), drink);
    const like = way === chart.aroundTaste ? likeFor(drink) : null;
    return like ? compass.like(like) : sentenceCase(way);
  };
}
