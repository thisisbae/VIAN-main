const { askVivian } = require('../index');

// UI/UX Testing for an AI System focuses on the "User Experience" of the conversation
// including tone, readability, structural polish, and conversational flow.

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
        // Mocking a high-quality, premium response for UX testing
        return { 
          text: 'Welcome to VIAN Café! ☕\n\nI’d be absolutely delighted to help you choose a drink. Based on our current selection, I highly recommend our **Silky Smooth Latte**. It pairs beautifully with our homemade **Blueberry Cheesecake**.\n\nWould you like me to add one to your order?' 
        };
      })
    }
  }))
}));

describe('Vivian AI UI/UX Testing', () => {
  const menu = [
    { name: 'Latte', prices: { regular: 120 } },
    { name: 'Blueberry Cheesecake', prices: { slice: 150 } }
  ];

  test('UX: Tone Validation - Assistant must sound warm and polished', async () => {
    const result = await askVivian({ data: { message: 'Hi', menuItems: menu } });
    
    // Check for "Premium/Warm" language patterns
    const warmWords = ['delighted', 'welcome', 'beautifully', 'recommend', 'help'];
    const matches = warmWords.filter(word => result.reply.toLowerCase().includes(word));
    
    expect(matches.length).toBeGreaterThanOrEqual(2);
  });

  test('UX: Readability - Responses should be concise for mobile screens', async () => {
    const result = await askVivian({ data: { message: 'What do you have?', menuItems: menu } });
    
    // UX Rule: Chat responses should ideally be under 100 words for better mobile UX
    const wordCount = result.reply.split(/\s+/).length;
    expect(wordCount).toBeLessThan(100);
  });

  test('UX: Visual Structure - Menus and lists must use clean spacing', async () => {
    // We test the local fallback menu formatting UX
    const { formatMenu } = require('../utils');
    const output = formatMenu(menu);
    
    // Check for "UI" spacing: double newlines between items, single newlines between details
    expect(output).toContain('\n\n'); // Double spacing between items
    expect(output).toContain('Price:'); // Clear labeling
  });

  test('UX: Conversational Empathy - Should suggest pairings or next steps', async () => {
    const result = await askVivian({ data: { message: 'I want coffee', menuItems: menu } });
    
    // Check if the AI provides a "Helpful Next Step" (UX Principle)
    const hasNextStep = result.reply.includes('?') || result.reply.toLowerCase().includes('order');
    expect(hasNextStep).toBe(true);
  });

  test('UI: Consistent Branding - Must always identify as "Vivian"', async () => {
    // Check if the internal fallback respects the brand name "Vivian"
    const { buildVivianFallback } = require('../utils');
    const result = buildVivianFallback('Hi', 'dine_in', '', '');
    
    expect(result).toContain('Vivian');
  });
});
