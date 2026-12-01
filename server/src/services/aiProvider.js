const env = require('../config/env');
const { AppError } = require('../middleware/errorHandler');
const keyManager = require('./aiKeyManager');

async function callGeminiWithKey({ apiKey, model, systemPrompt, userPrompt, expectJson, temperature }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature,
        ...(expectJson ? { responseMimeType: 'application/json' } : {}),
      },
    }),
  });
}

async function generateWithGeminiPool({ model, systemPrompt, userPrompt, expectJson, temperature }) {
  // Fallback to single configured key if ai_api_keys table is not migrated yet
  if (!keyManager.isPoolEnabled()) {
    const singleKey =
      env.ai.apiKey ||
      env.ai.geminiApiKeys
        .split(',')
        .map((k) => k.trim())
        .find(Boolean);

    if (!singleKey) {
      throw new AppError(
        'AI assistant is not configured (missing AI_API_KEY / GEMINI_API_KEYS).',
        503,
        'AI_NOT_CONFIGURED'
      );
    }

    const res = await callGeminiWithKey({
      apiKey: singleKey,
      model,
      systemPrompt,
      userPrompt,
      expectJson,
      temperature,
    });

    if (!res.ok) {
      const details = await res.text();
      throw new AppError(
        `AI provider request failed (${res.status}): ${details.slice(0, 200)}`,
        502,
        'AI_PROVIDER_ERROR'
      );
    }

    const data = await res.json();
    return (data.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
  }

  const triedIds = [];
  const maxAttempts = 25;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const keyRow = await keyManager.getWorkingKey(triedIds);
    if (!keyRow) {
      throw new AppError(
        'All AI API keys are currently exhausted or on cooldown.',
        503,
        'AI_KEYS_EXHAUSTED'
      );
    }

    triedIds.push(keyRow.id);

    const res = await callGeminiWithKey({
      apiKey: keyRow.api_key,
      model,
      systemPrompt,
      userPrompt,
      expectJson,
      temperature,
    });

    if (res.ok) {
      await keyManager.recordSuccess(keyRow.id);
      const data = await res.json();
      return (data.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
    }

    const bodyText = await res.text();
    const kind = await keyManager.recordFailure(keyRow.id, res.status, bodyText);
    console.warn(
      `[aiProvider] ${keyRow.label} failed (${kind}, HTTP ${res.status}); trying next key...`
    );

    if (res.status === 400 && kind !== 'invalid') {
      throw new AppError(
        `Gemini rejected request: ${bodyText.slice(0, 200)}`,
        400,
        'VALIDATION_ERROR'
      );
    }
  }

  throw new AppError(
    'No working AI API key could complete the request.',
    503,
    'AI_KEYS_EXHAUSTED'
  );
}

/**
 * Calls the configured LLM provider (Gemini with key-pool failover, or OpenAI-compatible).
 */
async function generateCompletion({
  systemPrompt,
  userPrompt,
  expectJson = false,
  temperature = 0.4,
}) {
  const { provider, apiKey, model, baseUrl } = env.ai;

  if (provider === 'gemini') {
    return generateWithGeminiPool({
      model,
      systemPrompt,
      userPrompt,
      expectJson,
      temperature,
    });
  }

  if (provider === 'openai-compatible') {
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature,
        ...(expectJson ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      const details = await res.text();
      throw new AppError(
        `AI provider request failed (${res.status}): ${details.slice(0, 200)}`,
        502,
        'AI_PROVIDER_ERROR'
      );
    }

    const data = await res.json();
    return (data.choices?.[0]?.message?.content || '').trim();
  }

  throw new AppError(
    `Unsupported AI_PROVIDER "${provider}". Expected "gemini" or "openai-compatible".`,
    500,
    'AI_PROVIDER_INVALID'
  );
}

/**
 * Strips optional markdown code fences and parses a JSON response from the LLM.
 */
function parseJsonSafely(raw) {
  const cleaned = String(raw || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    throw new AppError(
      'AI returned an unexpected non-JSON response.',
      502,
      'AI_INVALID_RESPONSE'
    );
  }
}

module.exports = {
  generateCompletion,
  parseJsonSafely,
};
