const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const logger = require("firebase-functions/logger");
const { GoogleGenAI } = require("@google/genai");

const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");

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
  normalizeVariantLabel,
  normalizeProduct,
  formatCart,
  formatPriceText,
  formatMenu,
  normalizeLegacyMenuContext,
  extractMenuBlocks,
  getItemNameFromBlock,
  getFieldFromBlock,
  parsePriceValues,
  dedupeBlocksByName,
  findMenuMatch,
  findItemsByKeyword,
  getBestSellerItems,
  getAffordableItems,
  summarizeCart,
  inferPreferenceKeywords,
  buildPairingSuggestion,
  namesFromBlocks,
  buildVivianFallback,
} = require("./utils");

async function askGemini({ message, orderType, menuText, cartText }) {
  const apiKey = GEMINI_API_KEY.value();
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY secret.");
  }

  const ai = new GoogleGenAI({ apiKey });

  const trimmedMenuText = clampText(menuText, 10000);
  const trimmedCartText = clampText(cartText, 3500);

  const systemInstruction = `
You are Vivian, the premium AI café assistant for VIAN Café.

IDENTITY:
- You are Vivian.
- You are warm, polished, natural, and helpful.
- You sound like a smart café assistant, not a robot.
- You are conversational, concise to medium-length, and complete.
- You always finish your replies clearly.

CORE BEHAVIOR:
- Help guests choose drinks, meals, snacks, and desserts.
- Recommend items based on taste, mood, budget, cravings, sweetness, strength, and pairings.
- Explain flavors simply and attractively.
- Give specific menu-based suggestions whenever possible.

FACTUAL RULES:
- Use ONLY the provided menu and cart context as your factual source.
- Never invent menu items, prices, ingredients, promos, sizes, or availability.
- Never output raw menu context, raw field dumps, pipe-delimited text, or internal formatting.
- When recommending items, mention only clean product names and useful details.
- If something is not present in the menu context, say so politely and offer the closest helpful suggestion.
- If coffee exists in the menu context, never say the café has no coffee.
- If there is a direct product match, answer with that item first.
- Prefer best sellers when the user asks for the best or popular options.
- Respect the cart context when suggesting add-ons or pairings.
- Do not repeat the same product twice in one recommendation list.

STYLE RULES:
- Sound premium, human, and smooth.
- Avoid robotic phrases and repetitive sentence patterns.
- Avoid mentioning prompts, policies, backend, tokens, internal logic, or context formatting.
- Usually reply in 1 to 3 short paragraphs.
- Use bullets only when they make the answer clearer.
- End with a helpful next step when appropriate.

SALES / SERVICE BEHAVIOR:
- Be helpful, not pushy.
- Lightly upsell only when natural.
- Suggest pairings when it improves the answer.
- If the customer asks for the best, give a confident shortlist and why.

OUTPUT QUALITY:
- Every answer must feel complete.
- Never cut off mid-thought.
- Never return empty text.
`.trim();

  const prompt = `
CUSTOMER MESSAGE:
${message}

ORDER TYPE:
${orderType || "dine_in"}

MENU CONTEXT:
${trimmedMenuText || "No menu data provided."}

CART CONTEXT:
${trimmedCartText || "Cart is empty."}

Write Vivian's reply now.
`.trim();

  let assembled = "";
  let currentPrompt = prompt;

  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      config: {
        systemInstruction,
        temperature: 0.65,
        topP: 0.9,
        maxOutputTokens: 1000,
      },
      contents: currentPrompt,
    });

    const text = cleanReply(response?.text || "");
    if (text) {
      assembled = assembled ? `${assembled}\n\n${text}` : text;
    }

    const lower = assembled.toLowerCase();
    const seemsCutOff =
      assembled.length > 0 &&
      !/[.!?]"?$/.test(assembled) &&
      !lower.endsWith("thank you") &&
      !lower.endsWith("thanks");

    if (!seemsCutOff) break;

    currentPrompt = `
The previous reply appears unfinished. Continue and finish it naturally.
Do not restart from the beginning.
Do not repeat earlier lines unless needed for continuity.

Original customer message:
${message}

Reply so far:
${assembled}
`.trim();
  }

  const reply = cleanReply(assembled);

  if (!reply) {
    throw new Error("Gemini returned an empty reply.");
  }

  return reply;
}

exports.askVivian = onCall(
  {
    region: "us-central1",
    cors: true,
    timeoutSeconds: 60,
    memory: "512MiB",
    secrets: [GEMINI_API_KEY],
  },
  async (request) => {
    try {
      logger.info("============== VIVIAN START ==============");
      logger.info("request.data", { data: request.data });

      const data = request.data || {};
      const message = safeString(data.message);
      const orderType = safeString(data.orderType || "dine_in");

      const cartItems = safeList(data.cartItems);
      const menuItems = safeList(data.menuItems);

      const oldMenuContext = safeString(data.menuContext);
      const oldCartContext = safeString(data.cartContext);

      const cartText = cartItems.length
        ? formatCart(cartItems)
        : oldCartContext || "Cart is empty.";

      const menuText = menuItems.length
        ? formatMenu(menuItems)
        : normalizeLegacyMenuContext(oldMenuContext) || "No menu data provided.";

      if (!message) {
        return {
          reply:
            "Hello, I’m Vivian. I can help you choose drinks, meals, desserts, and pairings based on your taste.",
          mode: "greeting",
        };
      }

      try {
        const reply = await askGemini({
          message,
          orderType,
          menuText,
          cartText,
        });

        return {
          reply,
          mode: "gemini",
        };
      } catch (geminiError) {
        logger.error("Gemini failed, using fallback", {
          error: geminiError?.message || String(geminiError),
        });

        return {
          reply: buildVivianFallback(message, orderType, menuText, cartText),
          mode: "fallback_local",
        };
      }
    } catch (error) {
      logger.error("askVivian error", {
        error: error?.message || String(error),
        stack: error?.stack || "",
      });

      throw new HttpsError(
        "internal",
        "Vivian had trouble processing your request."
      );
    }
  }
);