import { compare, overlays as copy } from '@/lib/copy';
import type { TableMember } from '@/lib/palate/overlays';

/** Whether anyone but you is on the map, with or without a taste of your own. */
export const hasCompany = (members: readonly TableMember[] = []): boolean => members.some((m) => m.id !== 'self');

/** Whose tastes a list is ranked by, said when anyone but you is among them; null when it is yours alone, which goes without saying. */
export const rankedForLine = (members: readonly TableMember[] = []): string | null =>
  hasCompany(members) ? copy.rankedFor(members.map((m) => (m.id === 'self' ? compare.you : m.label))) : null;
