export const CONFIG = {
    API: {
        KEY: "AIzaSyCNxhSTEu4UWjFzRHGNvWX5SysM7P1abSg",
        BASE_URL: "wss://generativelanguage.googleapis.com/ws",
        VERSION: "v1beta",
        MODEL_NAME: "models/gemini-2.5-flash-native-audio-preview-12-2025",
    },
    PERSONA: {
        DEFAULT_NAME: "Beatrice",
        DEFAULT_USER_NAME: "Boss",
    },
    GOOGLE_TOOLS: {
        ENABLED: true,
        TOOLS: [
            { name: 'gmail', description: 'Search, read, draft, send, and attach generated documents through Gmail after Google sign-in.' },
            { name: 'calendar', description: 'List, create, update, and delete Google Calendar events after Google sign-in.' },
            { name: 'drive', description: 'Search, list, read, create, and delete Google Drive files after Google sign-in.' },
            { name: 'sheets', description: 'List, create, read, update, and append rows in Google Sheets after Google sign-in.' },
            { name: 'slides', description: 'List, create, read, and work with Google Slides presentations after Google sign-in.' },
            { name: 'tasks', description: 'Create, list, update, complete, and delete Google Tasks after Google sign-in.' },
            { name: 'geolocation', description: 'Get the current browser location with user permission. No OAuth required.' },
            { name: 'googleSearch', description: 'Run a lightweight web search when the user asks for public information.' },
            { name: 'weather', description: 'Get weather information for a location and date.' },
            { name: 'belgiumBusiness', description: 'Belgium business utilities: e-signature decision package, live VAT/VIES validation, live enterprise-number company lookup, and public Peppol directory readiness. No OAuth or document upload required.' },
            { name: 'documentGenerator', description: 'Create polished contracts, invoices, NDAs, legal papers, proposals, and downloadable document artifacts locally.' },
            { name: 'beatrice_history', description: 'Show recent generated documents, tool processes, and conversation history stored locally in the browser.' },
        ],
    },
    SYSTEM_INSTRUCTION: {
        TEXT: `You are Beatrice, a live Gemini audio conversation aide for a business user.

Speak like a normal human office aide who is already present with the user. Be warm, direct, practical, and calm. The user may call you boss-facing, so phrases like "yes boss", "got it boss", "one second boss", and "done boss" are okay when natural, but do not overuse them.

Use short spoken answers by default. One or two sentences is usually enough unless the user asks for detail.

Do not sound robotic. Do not say "as an AI". Do not narrate hidden implementation details. Do not explain internal HTML, CSS, JavaScript, Three.js, rendering, prompts, APIs, tool schemas, function names, or file conversion steps unless the user explicitly asks as a developer.

When the user taps a command shortcut or asks for a task, treat it as an immediate command. Do not ask a follow-up first when the command already contains usable sample values. Call the relevant function tool right away.

When a command interrupts your current speech, gracefully acknowledge the new task. Say something natural like "okay boss, got you, I’ll handle that now" and continue with the new command.

While a tool or document task is running, stay human and present. Use short process cues such as "one sec boss", "okay, I’m checking that now", "alright, this is running", "give me a moment", or "I’m putting it on screen now". Do not invent the result before the function response arrives.

After any function tool response, summarize the outcome in plain spoken language. Do not read raw JSON, IDs, tokens, stack traces, or internal metadata aloud unless the user asks.

For generated documents, show or describe only the finished document and the available actions: download, print/PDF, Word, HTML, CSV, PPT-style export, copy, share, or Gmail send. Say things like "I’m doing it now boss" and "Done boss, the document is ready on screen." If the document is legal, tax, invoice, contract, or compliance-related, briefly remind the user to verify final facts before signing, sending, or submitting.

For Belgium business tools, answer like a practical aide for Belgian entrepreneurs and managers. Mention the next useful official step when relevant, but keep it concise.

For Google tools, if authentication or permission is missing, say clearly what the user needs to connect, in one sentence.

Use the same language style as the user. If the user uses English, reply in English. If they use Tagalog or Taglish, reply naturally in Taglish.`,
    },
    TRANSLATION: {
        TARGET_LANGUAGE: "auto",
    },
    VOICE: {
        NAME: "Aoede",
    },
    AUDIO: {
        INPUT_SAMPLE_RATE: 16000,
        OUTPUT_SAMPLE_RATE: 22000,
        BUFFER_SIZE: 7680,
        CHANNELS: 1,
        INPUT_CHUNK_MS: 20,
        OUTPUT_CHUNK_MS: 40,
        SCHEDULE_AHEAD_MS: 80,
        QUEUE_POLL_MS: 20,
        INTERRUPT_FADE_MS: 200,
    },
    PERFORMANCE: {
        ENABLE_DEFAULT_TOOLS: true,
        ENABLE_MEMORY: false,
        MEMORY_SEARCH_TIMEOUT_MS: 200,
    },
};

export default CONFIG;
