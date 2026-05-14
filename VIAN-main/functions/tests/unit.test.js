const {
  safeString,
  safeList,
  toNumber,
  peso,
  cleanReply,
  clampText,
  normalizeKeyword,
  uniqueStrings,
  titleCaseWords,
  normalizeVariantLabel
} = require('../utils');

describe('Vivian AI Unit Tests', () => {
  describe('Basic Helpers', () => {
    test('safeString should handle null and trim whitespace', () => {
      expect(safeString(null)).toBe('');
      expect(safeString(undefined)).toBe('');
      expect(safeString('  hello  ')).toBe('hello');
    });

    test('safeList should return array or empty array', () => {
      expect(safeList([1, 2])).toEqual([1, 2]);
      expect(safeList(null)).toEqual([]);
      expect(safeList('not a list')).toEqual([]);
    });

    test('toNumber should parse numbers and use fallback', () => {
      expect(toNumber('10')).toBe(10);
      expect(toNumber('abc', 5)).toBe(5);
      expect(toNumber(null)).toBe(0);
    });

    test('peso should format currency correctly', () => {
      expect(peso(100)).toBe('₱100.00');
      expect(peso(50.5)).toBe('₱50.50');
    });
  });

  describe('Text Processing', () => {
    test('cleanReply should remove markdown and normalize newlines', () => {
      const input = '**Hello** \n\n\nWorld';
      expect(cleanReply(input)).toBe('Hello\n\nWorld');
    });

    test('clampText should truncate long text', () => {
      const input = 'a'.repeat(20);
      expect(clampText(input, 10)).toContain('[Context trimmed for length]');
      expect(clampText(input, 30)).toBe(input);
    });

    test('normalizeKeyword should lowercase and trim', () => {
      expect(normalizeKeyword('  COFFEE  ')).toBe('coffee');
    });

    test('uniqueStrings should remove duplicates and empty values', () => {
      const input = ['coffee', 'COFFEE', '', 'tea', 'coffee'];
      expect(uniqueStrings(input)).toEqual(['coffee', 'COFFEE', 'tea']);
    });

    test('titleCaseWords should capitalize each word', () => {
      expect(titleCaseWords('hello_world')).toBe('Hello World');
      expect(titleCaseWords('iced latte')).toBe('Iced Latte');
    });
  });

  describe('Menu Labeling', () => {
    test('normalizeVariantLabel should map known labels', () => {
      expect(normalizeVariantLabel('iced22')).toBe('Iced 22oz');
      expect(normalizeVariantLabel('withdrink')).toBe('With Drink');
      expect(normalizeVariantLabel('custom')).toBe('Custom');
    });
  });
});
