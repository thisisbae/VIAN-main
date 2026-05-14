const { askVivian } = require('../index');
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
jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: {
      generateContent: jest.fn().mockResolvedValue({
        text: 'Hello! I am Vivian, your AI assistant. How can I help you today?'
      })
    }
  }))
}));

describe('Vivian AI Integration Tests', () => {
  const mockMenuItems = [
    {
      id: '1',
      name: 'Espresso',
      description: 'Strong and bold',
      prices: { regular: 100 },
      isAvailable: true,
      tags: ['coffee', 'strong']
    },
    {
      id: '2',
      name: 'Blueberry Cheesecake',
      description: 'Sweet and creamy',
      prices: { slice: 150 },
      isAvailable: true,
      tags: ['dessert', 'sweet', 'bestseller']
    }
  ];

  const mockCartItems = [
    {
      name: 'Espresso',
      quantity: 1,
      price: 100
    }
  ];

  test('should return greeting when message is empty', async () => {
    const request = {
      data: {
        message: '',
        menuItems: mockMenuItems
      }
    };

    const result = await askVivian(request);
    expect(result.mode).toBe('greeting');
    expect(result.reply).toContain('Hello, I’m Vivian');
  });

  test('should return Gemini response for valid message', async () => {
    const request = {
      data: {
        message: 'I want some coffee',
        menuItems: mockMenuItems,
        cartItems: mockCartItems
      }
    };

    const result = await askVivian(request);
    expect(result.mode).toBe('gemini');
    expect(result.reply).toBe('Hello! I am Vivian, your AI assistant. How can I help you today?');
  });

  test('should use fallback when Gemini fails', async () => {
    const { GoogleGenAI } = require('@google/genai');
    GoogleGenAI.mockImplementationOnce(() => ({
      models: {
        generateContent: jest.fn().mockRejectedValue(new Error('API Error'))
      }
    }));

    const request = {
      data: {
        message: 'What is the best seller?',
        menuItems: mockMenuItems
      }
    };

    const result = await askVivian(request);
    expect(result.mode).toBe('fallback_local');
    expect(result.reply).toContain('Blueberry Cheesecake');
  });

  test('should handle specific menu item match in fallback', async () => {
    const { GoogleGenAI } = require('@google/genai');
    GoogleGenAI.mockImplementationOnce(() => ({
      models: {
        generateContent: jest.fn().mockRejectedValue(new Error('API Error'))
      }
    }));

    // Use a message that doesn't trigger category keywords but matches an item
    const request = {
      data: {
        message: 'Info on Espresso', // "Info" doesn't trigger category, but "Espresso" does. 
        // Let's use a non-keyworded item for testing details.
        menuItems: [
          ...mockMenuItems,
          {
            id: '3',
            name: 'Special Tea',
            description: 'Rare herbal tea',
            prices: { cup: 50 },
            isAvailable: true,
            tags: ['tea']
          }
        ],
        message: 'Special Tea' 
      }
    };

    const result = await askVivian(request);
    expect(result.reply).toContain('Special Tea');
    expect(result.reply).toContain('Rare herbal tea');
  });
});
