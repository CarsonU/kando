import type { Tag } from './types';
import { toISODate } from './dateUtils';

export interface SmartCardParsed {
  title: string;
  tagIds: string[];
  dueDate?: string;
  priority?: boolean;
  hasSmartTokens: boolean;
}

const WEEKDAYS: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

function resolveDateToken(token: string, now: Date): string | null {
  const lower = token.toLowerCase();
  const base = new Date(now);
  base.setHours(0, 0, 0, 0);

  if (lower === 'today' || lower === 'tod') {
    return toISODate(base);
  }
  if (lower === 'tomorrow' || lower === 'tmrw' || lower === 'tmw') {
    const d = new Date(base);
    d.setDate(d.getDate() + 1);
    return toISODate(d);
  }
  if (lower === 'nextweek' || lower === '1w') {
    const d = new Date(base);
    d.setDate(d.getDate() + 7);
    return toISODate(d);
  }
  const relMatch = /^\+?(\d+)([dw])$/.exec(lower);
  if (relMatch) {
    const amount = Number(relMatch[1]);
    const mult = relMatch[2] === 'w' ? 7 : 1;
    const d = new Date(base);
    d.setDate(d.getDate() + amount * mult);
    return toISODate(d);
  }
  if (lower in WEEKDAYS) {
    const targetDay = WEEKDAYS[lower];
    const d = new Date(base);
    let diff = (targetDay - d.getDay() + 7) % 7;
    if (diff === 0) diff = 7; // next occurrence of that weekday
    d.setDate(d.getDate() + diff);
    return toISODate(d);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(lower)) {
    return lower;
  }
  return null;
}

/**
 * Parse inline composer tokens from a card draft:
 * - `!`, `!!!`, `!p`, `!priority` -> marks priority
 * - `#tag` -> attaches matching existing tag (by case-insensitive name or hyphen-slug)
 * - `@today`, `@tomorrow`, `@fri`, `@+3d`, `@2026-12-25` -> sets dueDate
 *
 * Unrecognized `#123` or `@alice` tokens remain untouched in the title.
 */
export function parseSmartCardInput(
  raw: string,
  tags: Record<string, Tag>,
  now: Date = new Date(),
): SmartCardParsed {
  const tagByLookup = new Map<string, string>();
  for (const tag of Object.values(tags)) {
    const lower = tag.name.trim().toLowerCase();
    tagByLookup.set(lower, tag.id);
    tagByLookup.set(lower.replace(/\s+/g, '-'), tag.id);
    tagByLookup.set(lower.replace(/\s+/g, ''), tag.id);
  }

  const tagIds: string[] = [];
  let dueDate: string | undefined;
  let priority: boolean | undefined;
  let hasSmartTokens = false;

  // Preserve line breaks while inspecting whitespace-separated words per line.
  const lines = raw.split('\n').map((line) => {
    const kept: string[] = [];
    for (const word of line.split(/\s+/)) {
      if (!word) continue;
      if (
        word === '!' ||
        word === '!!!' ||
        word.toLowerCase() === '!p' ||
        word.toLowerCase() === '!priority'
      ) {
        priority = true;
        hasSmartTokens = true;
        continue;
      }
      if (word.startsWith('#') && word.length > 1) {
        const key = word.slice(1).toLowerCase();
        const matchedId = tagByLookup.get(key);
        if (matchedId) {
          if (!tagIds.includes(matchedId)) tagIds.push(matchedId);
          hasSmartTokens = true;
          continue;
        }
      }
      if (word.startsWith('@') && word.length > 1) {
        const resolved = resolveDateToken(word.slice(1), now);
        if (resolved) {
          dueDate = resolved;
          hasSmartTokens = true;
          continue;
        }
      }
      kept.push(word);
    }
    return kept.join(' ');
  });

  const title = lines.join('\n').trim();
  return { title, tagIds, dueDate, priority, hasSmartTokens };
}
