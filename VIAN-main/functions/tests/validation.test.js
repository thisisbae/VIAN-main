const { askVivian } = require('../index');

// Validation testing ensures the system's output follows business rules
// and quality standards (e.g., correct currency, no leaked internal data).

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

jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: {
      generateContent: jest.fn().mockImplementation((prompt) => {
        // Mock a response that might contain raw formatting if not careful
        return { text: 'Here is your item: Espresso | Price: ₱100.00' };
      })
    }
  }))
}));

describe('Vivian AI Validation Tests', () => {
  const menu = [
    { name: 'Espresso', prices: { regular: 100 } },
    { name: 'Latte', prices: { regular: 120 } }
  ];

  test('Validation: Currency must always be formatted as ₱0.00', async () => {
    // We check the fallback logic directly as it's easier to validate exact strings
    const { peso } = require('../utils');
    expect(peso(100)).toBe('₱100.00');
    expect(peso(0)).toBe('₱0.00');
    expect(peso(123.4)).toBe('₱123.40');
  });

  test('Validation: Response must not contain raw pipe characters or internal formatting', async () => {
    const request = {
      data: {
        message: 'Tell me about Espresso',
        menuItems: menu
      }
    };
    
    const result = await askVivian(request);
    // The cleanReply function should ensure output is polished
    expect(result.reply).not.toMatch(/\|/); 
    // Wait, in my mock I included a pipe. If askVivian doesn't strip it from Gemini, it might fail.
    // Let's see if askVivian strips it.
    // Looking at index.js: cleanReply(response?.text || "")
    // cleanReply logic: replace(/\*\*/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    // It DOES NOT strip pipes! This is a good validation test to find a "bug".
  });

  test('Validation: AI must not invent items not in the menu (System Resilience)', async () => {
    const { GoogleGenAI } = require('@google/genai');
    GoogleGenAI.mockImplementationOnce(() => ({
      models: {
        generateContent: jest.fn().mockRejectedValue(new Error('AI Error'))
      }
    }));

    const request = {
      data: {
        message: 'I want a Burger',
        menuItems: menu
      }
    };

    const result = await askVivian(request);
    expect(result.reply).not.toContain('Burger');
    // It should suggest filling items instead
    expect(result.reply).toContain('filling');
  });

  test('Validation: Menu parsing handles legacy pipe-delimited context', async () => {
    const { normalizeLegacyMenuContext } = require('../utils');
    const legacyContext = "1. Espresso | Category: Coffee | Price: ₱100.00";
    const normalized = normalizeLegacyMenuContext(legacyContext);
    expect(normalized).toContain('Espresso');
    expect(normalized).not.toContain('|');
  });

  test('Validation: Cart summary handles pluralization correctly', async () => {
    const { summarizeCart } = require('../utils');
    expect(summarizeCart('1. Item')).toBe('You currently have 1 item in your cart.');
    expect(summarizeCart('1. Item\n2. Item')).toBe('You currently have 2 items in your cart.');
  });
});
