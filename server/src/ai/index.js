// M8 – AI client (SCRUM-88)
// The only place in the app that talks to an AI provider. The frontend never calls the AI directly.
//
// Modes (environment variable AI_MODE):
//   mock   (default) – returns a fixed summary, no network call, no API key needed.
//                      Tests and CI always run in this mode (NFR-04).
//   gemini            – calls the Gemini API with GEMINI_API_KEY.
//
// The API key lives only in server/.env, which is in .gitignore. Never commit it.
// To try the real AI locally:  server/.env  ->  AI_MODE=gemini
//                                               GEMINI_API_KEY=<your key>
// and start the server with:   node --env-file=.env src/index.js
//
// Usage (SCRUM-90):
//   const ai = createAiClient();
//   const text = await ai.generate({ system: '<role prompt>', prompt: '<the week\'s records>' });

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const TIMEOUT_MS = 20000;

const MOCK_SUMMARY =
  'Mock summary: this week the child had scheduled events, worked on tasks and received specialist entries. ' +
  'This text is a fixed test response, not a real AI result.';

// An error the app's error handler shows to the user (FR-M8-07: the rest of the app keeps working).
function aiUnavailable(reason) {
  const err = new Error('AI service is not available right now');
  err.status = 503;
  err.reason = reason;
  return err;
}

function createMockClient() {
  return {
    mode: 'mock',
    async generate({ prompt } = {}) {
      if (typeof prompt !== 'string' || !prompt.trim()) {
        throw new Error('prompt is required');
      }
      return MOCK_SUMMARY;
    },
  };
}

function createGeminiClient({ apiKey, model, fetchImpl }) {
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing. Put it in server/.env or use AI_MODE=mock.');
  }

  return {
    mode: 'gemini',
    async generate({ system, prompt } = {}) {
      if (typeof prompt !== 'string' || !prompt.trim()) {
        throw new Error('prompt is required');
      }

      const body = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2 },
      };
      if (system) {
        body.systemInstruction = { parts: [{ text: system }] };
      }

      let res;
      try {
        res = await fetchImpl(`${GEMINI_URL}/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch (e) {
        throw aiUnavailable(`network error: ${e.message}`);
      }

      if (!res.ok) {
        throw aiUnavailable(`Gemini returned HTTP ${res.status}`);
      }

      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim();
      if (!text) {
        throw aiUnavailable('Gemini returned no text');
      }
      return text;
    },
  };
}

// Options are for tests; the app uses the environment variables.
function createAiClient({
  mode = process.env.AI_MODE || 'mock',
  apiKey = process.env.GEMINI_API_KEY,
  model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (mode === 'mock') return createMockClient();
  if (mode === 'gemini') return createGeminiClient({ apiKey, model, fetchImpl });
  throw new Error(`Unknown AI_MODE "${mode}", use "mock" or "gemini"`);
}

module.exports = { createAiClient, MOCK_SUMMARY };
