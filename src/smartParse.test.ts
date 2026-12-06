import { describe, expect, it } from 'vitest';
import { parseSmartCardInput } from './smartParse';
import type { Tag } from './types';

const tags: Record<string, Tag> = {
  t1: { id: 't1', name: 'Bug', color: '#e5484d' },
  t2: { id: 't2', name: 'Design System', color: '#6e56cf' },
};

describe('parseSmartCardInput', () => {
  const fixedNow = new Date(2026, 11, 6, 10, 0, 0); // Sun Dec 6, 2026 (local)

  it('extracts matching #tags, priority (!), and @tomorrow while preserving title', () => {
    const res = parseSmartCardInput(
      'Fix Safari popover alignment #bug #design-system ! @tomorrow',
      tags,
      fixedNow,
    );
    expect(res.title).toBe('Fix Safari popover alignment');
    expect(res.tagIds).toEqual(['t1', 't2']);
    expect(res.priority).toBe(true);
    expect(res.dueDate).toBe('2026-12-07');
    expect(res.hasSmartTokens).toBe(true);
  });

  it('supports relative @+3d, weekday @fri, and explicit @YYYY-MM-DD dates', () => {
    expect(parseSmartCardInput('Ship release @+3d', tags, fixedNow).dueDate).toBe('2026-12-09');
    // Dec 6, 2026 is Sunday (0), so @fri (5) is +5 days -> Dec 11
    expect(parseSmartCardInput('Demo @fri', tags, fixedNow).dueDate).toBe('2026-12-11');
    expect(parseSmartCardInput('Milestone @2027-01-15', tags, fixedNow).dueDate).toBe('2027-01-15');
  });

  it('leaves unmatched hashtags and @mentions intact in the title', () => {
    const res = parseSmartCardInput('Review PR #142 with @carson', tags, fixedNow);
    expect(res.title).toBe('Review PR #142 with @carson');
    expect(res.tagIds).toEqual([]);
    expect(res.dueDate).toBeUndefined();
    expect(res.priority).toBeUndefined();
    expect(res.hasSmartTokens).toBe(false);
  });
});
