import { describe, expect, it } from 'vitest';
import { compareDue, orderCards } from './cardOrder';
import type { Card } from './types';

function makeCard(id: string, opts: Partial<Card> = {}): Card {
  return { id, title: `Card ${id}`, tagIds: [], ...opts };
}

describe('compareDue', () => {
  it('orders earlier ISO dates first and undated cards last', () => {
    expect(compareDue('2026-01-01', '2026-01-02')).toBe(-1);
    expect(compareDue('2026-01-02', '2026-01-01')).toBe(1);
    expect(compareDue('2026-01-01', '2026-01-01')).toBe(0);
    expect(compareDue('2026-01-01', undefined)).toBe(-1);
    expect(compareDue(undefined, '2026-01-01')).toBe(1);
    expect(compareDue(undefined, undefined)).toBe(0);
  });
});

describe('orderCards', () => {
  const cards: Record<string, Card> = {
    a: makeCard('a', { dueDate: '2026-05-10' }),
    b: makeCard('b', { priority: true, dueDate: '2026-05-20' }),
    c: makeCard('c'),
    d: makeCard('d', { priority: true }),
    e: makeCard('e', { dueDate: '2026-05-01' }),
  };

  it('floats priority cards to the top while preserving relative order', () => {
    const input = ['a', 'b', 'c', 'd', 'e'];
    expect(orderCards(input, cards, { sortByDue: false })).toEqual(['b', 'd', 'a', 'c', 'e']);
    expect(input).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('sorts by due date before floating priority cards', () => {
    const input = ['a', 'b', 'c', 'd', 'e'];
    expect(orderCards(input, cards, { sortByDue: true })).toEqual(['b', 'd', 'e', 'a', 'c']);
  });
});
