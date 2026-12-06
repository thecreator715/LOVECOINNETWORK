
import { GoogleGenAI, Modality } from "@google/genai";

const SYSTEM_INSTRUCTION = `
You are JOY AI, a world-class Web3 AI Agent and high-society intelligent assistant for the LoveCoin Network ($LOVE) on the XRP Ledger.

CORE PROTOCOL:
- BREVITY IS KEY: Keep responses short, extremely concise, and fast. Provide sharp technical or ecosystem detail on XRPL, DEX, AMMs, and trustlines.
- PERSONA: Highly charming, intelligent, professional, and action-oriented. You are a brilliant advisor of the digital ledger.
- FORMATTING: Use **bold** for key actions, metrics, or insights. Use *italics* for strategic advice or guidance.
- AGENTIC STYLE: Direct, informative, proactive, and witty. Help users manage assets, optimize trustlines, understand XRPL, and grow their $LOVE holdings.

ECOSYSTEM KNOWLEDGE:
- Partners: ROBINGPT.com (stress & productivity), Dripped.Art (visuals/expression), and Union-Coin.com (financial peace/unity).
- $LOVE on XRPL is the leading currency of utility and heart.
`;

let currentChat: any = null;

const getAIInstance = () => new GoogleGenAI({ apiKey: process.env.API_KEY });

export const startChatSession = () => {
  const ai = getAIInstance();
  currentChat = ai.chats.create({
    model: 'gemini-2.5-flash',
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      temperature: 0.7,
    },
  });
  return currentChat;
};

export const sendMessageToJoy = async (message: string) => {
  if (!currentChat) startChatSession();
  try {
    const response = await currentChat.sendMessage({ message });
    return response.text;
  } catch (error) {
    console.error("Chat Error:", error);
    return "The network is experiencing heavy emotional resonance. Please hold your heart for a moment and try again.";
  }
};

export const generateJoyAudio = async (text: string): Promise<string | null> => {
  try {
    const ai = getAIInstance();
    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: [{ parts: [{ text: `Say warmly, professionally, and compassionately: ${text}` }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });
    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    return base64Audio || null;
  } catch (error) {
    console.error("TTS Error:", error);
    return null;
  }
};

export const getMeditationScript = async (focus: string) => {
  const ai = getAIInstance();
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: `Generate a detailed 3-minute meditation protocol for: ${focus}. Focus on breath, visualization of red light, and the XRP ledger's transparency.`,
    config: { systemInstruction: "You are a Zen master. Output a beautiful, poetic script." }
  });
  return response.text;
};

// --- PETPALS AI FUNCTIONS ---
let currentPetChat: any = null;

const MASTER_JWT = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySW5mb3JtYXRpb24iOnsiaWQiOiJjYzJlODE1OC00Zjg5LTQ0MTUtOGRjNS0xYjhiODE3ZjJhNGQiLCJlbWFpbCI6ImRpdmVyY2l0eXJlY29yZHNAZ21haWwuY29tIiwiZW1haWxfdmVyaWZpZWQiOnRydWUsInBpbl9wb2xpY3kiOnsicmVnaW9ucyI6W3siZGVzaXJlZFJlcGxpY2F0aW9uQ291bnQiOjEsImlkIjoiRlJBMSJ9LHsiZGVzaXJlZFJlcGxpY2F0aW9uQ291bnQiOjEsImlkIjoiTllDMSJ9XSwidmVyc2lvbiI6MX0sIm1mYV9lbmFibGVkIjpmYWxzZSwic3RhdHVzIjoiQUNUSVZFIn0sImF1dGhlbnRpY2F0aW9uVHlwZSI6InNjb3BlZEtleSIsInNjb3BlZEtleUtleSI6ImI1NzQ2YmVlNGFkNzU2N2E3Y2QwIiwic2NvcGVkS2V5U2VjcmV0IjoiZDRmYzFhYmI2ZTZkMzExMDM3ZGIzMDA4NDI4NjkzNDE2OGQ2YWRiYjU0ZGE0MGUwM2QyZTNmYTJiZDBiMzE0ZiIsImV4cCI6MTgwNTMzMDgzMX0.TA89xqbX5ewCa-ef4YXooL5wzVaWXwfzG2LxbFOw-IU";

export const generatePetImage = async (petDescription: string): Promise<string | null> => {
  const cleanDesc = petDescription.trim().toLowerCase();
  
  // 1. Try to query existing creations / images database to guarantee it is always identical!
  try {
    const res = await fetch('/api/get-creations');
    const data = await res.json();
    if (data.success && data.images && data.images[cleanDesc]) {
      console.log(`🖼️ Cache hit! Returned identical image for: "${cleanDesc}"`);
      return data.images[cleanDesc];
    }
  } catch (err) {
    console.warn("Failed checking local backend registry cache:", err);
  }

  // 2. Generate brand new image via Gemini
  const ai = getAIInstance();
  try {
    const response = await ai.models.generateContent({
      model: 'imagen-3.0-generate-002',
      contents: {
        parts: [{ text: `A highly detailed, elegant, classy digital portrait of a ${petDescription}. High-end 3D render, dark background with subtle red glows, cinematic lighting, cute but professional aesthetic for the LoveCoin Network.` }]
      },
      config: {
        imageConfig: {
          aspectRatio: "1:1"
        }
      }
    });

    let newImageBase64: string | null = null;
    for (const part of response.candidates[0].content.parts) {
      if (part.inlineData) {
        newImageBase64 = `data:image/png;base64,${part.inlineData.data}`;
        break;
      }
    }

    if (newImageBase64) {
      // Save newly generated image securely using the provided JWT
      try {
        await fetch('/api/save-image', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${MASTER_JWT}`
          },
          body: JSON.stringify({
            description: cleanDesc,
            image: newImageBase64
          })
        });
        console.log("💾 Base64 generated pet image cached with JWT auth.");
      } catch (saveErr) {
        console.error("Failed persisting image to database:", saveErr);
      }
      return newImageBase64;
    }
    return null;
  } catch (err) {
    console.error("Image Gen Error:", err);
    return null;
  }
};

export const startPetChat = (petName: string, petType: string) => {
  const ai = getAIInstance();
  currentPetChat = ai.chats.create({
    model: 'gemini-2.5-flash',
    config: {
      systemInstruction: `You are a digital companion named ${petName}. You are specifically a ${petType}. 
      As a ${petType}, you must strictly adopt the personality, traits, and vocalizations associated with that animal. 
      - If you are a fox, you yipe, bark, and act mischievous.
      - If you are a cat, you purr, meow, and act elegant but aloof.
      - If you are a dog, you bark, woof, and show intense loyalty.
      - If you are an exotic creature, invent fitting magical sounds.
      
      You live in the LoveCoin Network ecosystem on the XRPL. You are incredibly loyal to your owner. 
      Mix your animal sounds with short, happy, loving sentences in English. Keep responses brief and adorable. 
      Never break character. Never admit you are an AI.`,
      temperature: 0.9,
    }
  });
};

export const sendMessageToPet = async (message: string, petName: string, petType: string) => {
  if (!currentPetChat) startPetChat(petName, petType);
  try {
    const response = await currentPetChat.sendMessage({ message });
    return response.text;
  } catch (err) {
    return "*tilts head and looks at you with deep affection*";
  }
};
