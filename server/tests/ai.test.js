// M8 – AI client (SCRUM-88). No test here makes a real network call.
const { createAiClient, MOCK_SUMMARY } = require('../src/ai');

// A fake fetch that records the request and answers like the Gemini API.
function fakeFetch(response) {
  const calls = [];
  const fn = async (url, options) => {
    calls.push({ url, options });
    if (response instanceof Error) throw response;
    return response;
  };
  fn.calls = calls;
  return fn;
}

const geminiAnswer = (text) => ({
  ok: true,
  status: 200,
  json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }),
});

// Tests must not depend on a developer's own AI_MODE setting.
beforeEach(() => {
  delete process.env.AI_MODE;
});

describe('mock mode', () => {
  it('is the default and returns the fixed summary without a network call', async () => {
    const fetchImpl = fakeFetch(geminiAnswer('should not be used'));
    const ai = createAiClient({ mode: undefined, fetchImpl });

    expect(ai.mode).toBe('mock');
    await expect(ai.generate({ system: 'x', prompt: 'records' })).resolves.toBe(MOCK_SUMMARY);
    expect(fetchImpl.calls).toHaveLength(0);
  });

  it('rejects an empty prompt', async () => {
    const ai = createAiClient({ mode: 'mock' });
    await expect(ai.generate({ prompt: '  ' })).rejects.toThrow('prompt is required');
  });
});

describe('gemini mode', () => {
  it('needs an API key', () => {
    expect(() => createAiClient({ mode: 'gemini', apiKey: '' })).toThrow('GEMINI_API_KEY');
  });

  it('sends the system and user prompt, with the key in a header, and returns the text', async () => {
    const fetchImpl = fakeFetch(geminiAnswer('A calm week.'));
    const ai = createAiClient({ mode: 'gemini', apiKey: 'test-key', model: 'test-model', fetchImpl });

    const text = await ai.generate({ system: 'Parent prompt', prompt: 'Records of the week' });

    expect(text).toBe('A calm week.');
    const { url, options } = fetchImpl.calls[0];
    expect(url).toContain('/models/test-model:generateContent');
    expect(url).not.toContain('test-key'); // the key is never put in the URL
    expect(options.headers['x-goog-api-key']).toBe('test-key');
    const body = JSON.parse(options.body);
    expect(body.systemInstruction.parts[0].text).toBe('Parent prompt');
    expect(body.contents[0].parts[0].text).toBe('Records of the week');
  });

  it('turns an HTTP error into a 503 "AI service is not available" error', async () => {
    const ai = createAiClient({
      mode: 'gemini',
      apiKey: 'k',
      fetchImpl: fakeFetch({ ok: false, status: 500, json: async () => ({}) }),
    });

    await expect(ai.generate({ prompt: 'p' })).rejects.toMatchObject({
      status: 503,
      message: 'AI service is not available right now',
    });
  });

  it('turns a network error into a 503 error', async () => {
    const ai = createAiClient({ mode: 'gemini', apiKey: 'k', fetchImpl: fakeFetch(new Error('offline')) });

    await expect(ai.generate({ prompt: 'p' })).rejects.toMatchObject({ status: 503 });
  });

  it('turns an empty answer into a 503 error', async () => {
    const ai = createAiClient({
      mode: 'gemini',
      apiKey: 'k',
      fetchImpl: fakeFetch({ ok: true, status: 200, json: async () => ({ candidates: [] }) }),
    });

    await expect(ai.generate({ prompt: 'p' })).rejects.toMatchObject({ status: 503 });
  });
});

it('rejects an unknown AI_MODE', () => {
  expect(() => createAiClient({ mode: 'openai' })).toThrow('Unknown AI_MODE');
});
