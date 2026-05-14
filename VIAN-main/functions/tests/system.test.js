const { askVivian } = require('../index');

// System testing focuses on end-to-end scenarios and "black-box" behavior
// We mock the external dependencies but keep the internal system logic intact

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
        // System level simulation of AI response based on intent
        if (prompt.contents.includes('recommend')) {
          return { text: 'I recommend our best-selling Blueberry Cheesecake paired with a Hot Espresso.' };
        }
        return { text: 'How can I help you with your order?' };
      })
    }
  }))
}));

describe('Vivian AI System Tests', () => {
  const fullMenu = [
    { name: 'Espresso', category: 'Coffee', prices: { regular: 100 }, tags: ['strong'] },
    { name: 'Latte', category: 'Coffee', prices: { regular: 120 }, tags: ['creamy'] },
    { name: 'Blueberry Cheesecake', category: 'Dessert', prices: { slice: 150 }, tags: ['bestseller'] },
    { name: 'Chicken Katsu Rice', category: 'Meal', prices: { regular: 250 }, tags: ['filling'] }
  ];

  test('Scenario 1: New customer seeking recommendations', async () => {
    const request = {
      data: {
        message: 'I am new here, what do you recommend for a first-timer?',
        menuItems: fullMenu,
        orderType: 'dine_in'
      }
    };

    const result = await askVivian(request);
    expect(result.reply).toContain('recommend');
    expect(result.reply).toContain('Blueberry Cheesecake');
    expect(result.mode).toBe('gemini');
  });

  test('Scenario 2: Customer checking their order status and cart', async () => {
    // We expect the AI to handle this normally, but if it fails, the system shows the cart.
    // Let's mock a failure to test the "System" fallback for cart display.
    const { GoogleGenAI } = require('@google/genai');
    GoogleGenAI.mockImplementationOnce(() => ({
      models: {
        generateContent: jest.fn().mockRejectedValue(new Error('AI Error'))
      }
    }));

    const request = {
      data: {
        message: 'What is in my cart right now?',
        cartItems: [
          { name: 'Espresso', quantity: 1, price: 100 },
          { name: 'Latte', quantity: 2, price: 120 }
        ],
        menuItems: fullMenu
      }
    };

    const result = await askVivian(request);
    expect(result.mode).toBe('fallback_local');
    expect(result.reply).toContain('Espresso');
    expect(result.reply).toContain('Latte');
    expect(result.reply).toContain('Quantity: 2');
  });

  test('Scenario 3: Stress testing multiple concurrent requests', async () => {
    const messages = [
      'Tell me about coffee',
      'Is there any dessert?',
      'I want something affordable',
      'Hi Vivian'
    ];

    const results = await Promise.all(messages.map(msg => 
      askVivian({ data: { message: msg, menuItems: fullMenu } })
    ));

    expect(results).toHaveLength(4);
    results.forEach(res => {
      expect(res.reply).toBeDefined();
    });
  });

  test('Scenario 4: Handling System Resilience (AI Timeout/Error)', async () => {
    const { GoogleGenAI } = require('@google/genai');
    GoogleGenAI.mockImplementationOnce(() => ({
      models: {
        generateContent: jest.fn().mockRejectedValue(new Error('Gemini Overloaded'))
      }
    }));

    const request = {
      data: {
        message: 'I want a strong coffee', // Included "coffee" to trigger specific fallback
        menuItems: fullMenu
      }
    };

    const result = await askVivian(request);
    expect(result.mode).toBe('fallback_local');
    expect(result.reply).toContain('Espresso');
  });
});
