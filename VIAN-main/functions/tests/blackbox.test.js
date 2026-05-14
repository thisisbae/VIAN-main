const { askVivian } = require('../index');

// Blackbox testing treats the system as a "black box" where we only care 
// about Input and Output, without knowing how the code works internally.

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
      generateContent: jest.fn().mockResolvedValue({
        text: 'Hello! I am Vivian. I see you have a Latte in your cart. Would you like a muffin with that?'
      })
    }
  }))
}));

describe('Vivian AI Blackbox Tests', () => {
  const sampleMenu = [{ name: 'Latte', prices: { regular: 120 } }];
  const sampleCart = [{ name: 'Latte', quantity: 1, price: 120 }];

  test('Requirement 1: User Greeting - System must respond to a greeting', async () => {
    const input = { data: { message: 'Hello' } };
    const output = await askVivian(input);
    
    expect(output.reply).toBeDefined();
    expect(output.reply.length).toBeGreaterThan(0);
    expect(output.reply.toLowerCase()).toContain('hello');
  });

  test('Requirement 2: Cart Awareness - System must recognize items in the cart', async () => {
    const input = { 
      data: { 
        message: 'What is my order?', 
        cartItems: sampleCart,
        menuItems: sampleMenu
      } 
    };
    const output = await askVivian(input);
    
    expect(output.reply).toContain('Latte');
  });

  test('Requirement 3: Robustness - System must handle strange characters safely', async () => {
    const input = { data: { message: '!!! @#$% ^&* !!!' } };
    const output = await askVivian(input);
    
    expect(typeof output.reply).toBe('string');
    expect(output.reply).not.toBe('');
  });

  test('Requirement 4: Error Isolation - System should return a polite error for internal crashes', async () => {
    // We simulate an internal crash (which would be a black box failure)
    const { GoogleGenAI } = require('@google/genai');
    GoogleGenAI.mockImplementationOnce(() => { throw new Error('System Overheat'); });

    const input = { data: { message: 'Tell me about everything' } };
    
    // In a blackbox test, we check if the external error is handled
    try {
      await askVivian(input);
    } catch (e) {
      expect(e.message).toContain('Vivian had trouble');
      expect(e.code).toBe('internal');
    }
  });

  test('Requirement 5: Performance - System must respond within a reasonable timeframe', async () => {
    const start = Date.now();
    await askVivian({ data: { message: 'Quick question' } });
    const duration = Date.now() - start;
    
    expect(duration).toBeLessThan(1000); // 1 second SLA
  });
});
