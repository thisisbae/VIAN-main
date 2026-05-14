const {
  normalizeProduct,
  normalizeVariantLabel,
  findMenuMatch,
  normalizeLegacyMenuContext,
  parsePriceValues,
  dedupeBlocksByName
} = require('../utils');

// Whitebox testing focuses on the internal paths, branches, and complex 
// logic within the code to ensure 100% structural correctness.

describe('Vivian AI Whitebox Tests', () => {
  describe('normalizeProduct Branch Coverage', () => {
    test('should handle missing name/title/productName', () => {
      const item = { description: 'test' };
      const result = normalizeProduct(item);
      expect(result.name).toBe('');
    });

    test('should handle various category field names', () => {
      expect(normalizeProduct({ categoryId: 'C1' }).category).toBe('c1');
      expect(normalizeProduct({ category: 'C2' }).category).toBe('c2');
      expect(normalizeProduct({ type: 'C3' }).category).toBe('c3');
    });

    test('should correctly identify best sellers via tags', () => {
      expect(normalizeProduct({ tags: ['bestseller'] }).isBestSeller).toBe(true);
      expect(normalizeProduct({ tags: ['best seller'] }).isBestSeller).toBe(true);
      expect(normalizeProduct({ isBestSeller: true }).isBestSeller).toBe(true);
    });
  });

  describe('findMenuMatch Scoring Logic', () => {
    const menu = "1. Cappuccino\nCategory: Coffee\nTags: creamy, popular\n\n2. Espresso\nCategory: Coffee\nTags: strong";

    test('should prioritize exact name match (Score 100)', () => {
      // "Cappuccino" should match block 1 with highest score
      const match = findMenuMatch('I want a Cappuccino', menu);
      expect(match).toContain('Cappuccino');
    });

    test('should handle tag-based matching (Score 5 per tag)', () => {
      const match = findMenuMatch('Give me something creamy', menu);
      expect(match).toContain('Cappuccino');
    });

    test('should handle word-based matching (Score 10 per word)', () => {
      const match = findMenuMatch('Do you have strong drinks?', menu);
      expect(match).toContain('Espresso');
    });
  });

  describe('normalizeLegacyMenuContext Regex Paths', () => {
    test('should correctly parse all fields from pipe-delimited text', () => {
      const legacy = "1. Mocha | Category: Drinks | Description: Sweet coffee | Variants: Hot, Iced | Price: ₱150 | Tags: coffee, sweet | Bestseller: true";
      const result = normalizeLegacyMenuContext(legacy);
      
      expect(result).toContain('Category: Drinks');
      expect(result).toContain('Description: Sweet coffee');
      expect(result).toContain('Variants: Hot, Iced');
      expect(result).toContain('Price: ₱150');
      expect(result).toContain('Tags: coffee, sweet');
      expect(result).toContain('Best Seller: Yes');
    });
  });

  describe('Edge Case Logic', () => {
    test('parsePriceValues should handle multiple currencies and decimals', () => {
      const block = "Price: ₱100.50, ₱200";
      expect(parsePriceValues(block)).toEqual([100.5, 200]);
    });

    test('dedupeBlocksByName should be case-insensitive', () => {
      const blocks = [
        "1. Coffee\nDetails...",
        "2. COFFEE\nOther details..."
      ];
      const deduped = dedupeBlocksByName(blocks);
      expect(deduped).toHaveLength(1);
      expect(deduped[0]).toContain('1. Coffee');
    });
  });
});
