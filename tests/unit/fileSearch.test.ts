import { describe, expect, it } from 'vitest';
import { HOME_PATH } from '../../src/data/filesystem';
import { hitLocation, searchFiles } from '../../src/lib/fileSearch';

describe('file search', () => {
  it('finds files and folders under Home by every word of the query', () => {
    const hits = searchFiles('resume');
    expect(hits.map((hit) => hit.node.name)).toContain('Resume.pdf');
    expect(searchFiles('readme', 50).every((hit) => hit.node.name.toLowerCase().includes('readme'))).toBe(true);
    expect(searchFiles('   ')).toEqual([]);
  });

  it('ranks names that start with the query first, then shallower paths', () => {
    const hits = searchFiles('readme', 50);
    expect(hits[0]!.path).toEqual([...HOME_PATH, 'README.md']);
    const depths = hits.map((hit) => hit.path.length);
    expect(depths).toEqual([...depths].sort((a, b) => a - b));
  });

  it('caps results and can search inside one folder', () => {
    expect(searchFiles('e', 3)).toHaveLength(3);
    const inside = searchFiles('readme', 50, [...HOME_PATH, 'Development']);
    expect(inside.length).toBeGreaterThan(0);
    expect(inside.every((hit) => hit.path.includes('Development'))).toBe(true);
  });

  it('describes where a hit lives', () => {
    const [hit] = searchFiles('Resume.pdf');
    expect(hitLocation(hit!)).toBe('~');
  });
});
