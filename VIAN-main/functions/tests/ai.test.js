const { askVivian } = require('../index');
const { buildVivianFallback } = require('../utils');
const logger = require('firebase-functions/logger');

// Mock firebase-functions
jest.mock('firebase-functions/v2/https', () => ({
  onCall: (options, handler) => handler,
}));

jest.mock('firebase-functions/params', () => ({
  defineSecret: (name) => ({ value: () => 'mock-api-key' }),
}));

jest.mock('firebase-functions/logger', () => ({
  info: jest.fn(),
  error: jest.fn(),
}));

// Mock Gemini AI
const mockGenerateContent = jest.fn();
jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: {
      generateContent: mockGenerateContent
    }
  }))
}));

describe('Vivian AI System Tests', () => {
  const mockMenuItems = [
    {
      id: '1',
      name: 'Caramel Macchiato',
      description: 'Sweet and creamy coffee',
      prices: { regular: 120, large: 150 },
      isAvailable: true,
      tags: ['coffee', 'sweet', 'bestseller'],
      isBestSeller: true
    },
    {
      id: '2',
      name: 'Dark Mocha',
      description: 'Rich chocolate coffee',
      prices: { regular: 130 },
      isAvailable: true,
      tags: ['coffee', 'strong']
    },
    {
      id: '3',
      name: 'Red Velvet Cake',
      description: 'Classic red velvet',
      prices: { slice: 100 },
      isAvailable: true,
      tags: ['dessert', 'sweet']
    }
  ];

  const mockCartItems = [
    {
      name: 'Caramel Macchiato',
      quantity: 1,
      price: 120
    }
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    mockGenerateContent.mockResolvedValue({
      text: 'Hello! This is a mock Gemini response.'
    });
  });

  describe('Core Logic & Routing', () => {
    test('should return greeting mode for empty message', async () => {
      const result = await askVivian({ data: { message: '' } });
      expect(result.mode).toBe('greeting');
      expect(result.reply).toContain('Vivian');
    });

    test('should route to gemini mode for valid user message', async () => {
      const result = await askVivian({ 
        data: { 
          message: 'What coffee do you have?',
          menuItems: mockMenuItems
        } 
      });
      expect(result.mode).toBe('gemini');
      expect(mockGenerateContent).toHaveBeenCalled();
    });

    test('should route to fallback mode if Gemini API fails', async () => {
      mockGenerateContent.mockRejectedValueOnce(new Error('API Down'));
      
      const result = await askVivian({ 
        data: { 
          message: 'Tell me about Caramel Macchiato',
          menuItems: mockMenuItems
        } 
      });
      expect(result.mode).toBe('fallback_local');
      expect(result.reply).toContain('Caramel Macchiato');
    });
  });

  describe('Local AI Fallback Logic (Vivian Local Intelligence)', () => {
    const menuText = `1. Caramel Macchiato\nDescription: Sweet coffee\nPrice: ₱120.00\nBest Seller: Yes\n\n2. Red Velvet Cake\nDescription: Classic cake\nPrice: ₱100.00\nTags: dessert, sweet`;

    test('should handle "hi/hello" greetings', () => {
      const reply = buildVivianFallback('hello', 'dine_in', menuText, '');
      expect(reply).toContain('Hello, I’m Vivian');
    });

    test('should provide cart summary when asked', () => {
      const cartText = '1. Caramel Macchiato | Quantity: 1 | Price: ₱120.00';
      const reply = buildVivianFallback('show my cart', 'dine_in', menuText, cartText);
      expect(reply).toContain('1 item');
      expect(reply).toContain('Caramel Macchiato');
    });

    test('should handle budget queries', () => {
      const reply = buildVivianFallback('something cheap', 'dine_in', menuText, '');
      expect(reply).toContain('Red Velvet Cake');
      expect(reply).toContain('₱100.00');
    });

    test('should recommend best sellers', () => {
      const reply = buildVivianFallback('what is popular?', 'dine_in', menuText, '');
      expect(reply).toContain('Caramel Macchiato');
    });

    test('should find specific item matches', () => {
      const reply = buildVivianFallback('Tell me about Red Velvet', 'dine_in', menuText, '');
      expect(reply).toContain('Red Velvet Cake');
      expect(reply).toContain('Classic cake');
    });

    test('should categorize coffee requests', () => {
      const reply = buildVivianFallback('I want some coffee', 'dine_in', menuText, '');
      expect(reply).toContain('Caramel Macchiato');
    });
  });

  describe('Gemini Response Handling', () => {
    test('should handle and clean Gemini response', async () => {
      mockGenerateContent.mockResolvedValueOnce({
        text: '**Hello!** | This is a | test.'
      });

      const result = await askVivian({ 
        data: { message: 'hi', menuItems: mockMenuItems } 
      });
      // cleanReply removes ** and | but preserves the resulting double spaces
      expect(result.reply).toBe('Hello!  This is a  test.');
    });

    test('should attempt to finish cut-off responses', async () => {
      // First call returns cut-off text (no punctuation)
      mockGenerateContent
        .mockResolvedValueOnce({ text: 'I recommend the coffee because it is' })
        .mockResolvedValueOnce({ text: 'very strong and delicious.' });

      const result = await askVivian({ 
        data: { message: 'Recommend something', menuItems: mockMenuItems } 
      });

      expect(mockGenerateContent).toHaveBeenCalledTimes(2);
      expect(result.reply).toContain('I recommend the coffee because it is');
      expect(result.reply).toContain('very strong and delicious.');
    });
  });
});
