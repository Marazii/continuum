/**
 * Shared API callers for OpenAI, Anthropic, and Gemini.
 * Used by both bridge.ts and SyncEngine.
 */

export async function callOpenAI(apiKey: string, prompt: string): Promise<string> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3,
      max_tokens: 4000,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`OpenAI API error (${res.status}): ${body.slice(0, 200)}`);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? '';
}

export async function callAnthropic(apiKey: string, systemPrompt: string, userMessage: string): Promise<string> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2000,
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }],
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Anthropic API error (${res.status}): ${body.slice(0, 200)}`);
  }

  const data = await res.json();
  return data.content?.[0]?.text ?? '';
}

export async function callGemini(apiKey: string, prompt: string): Promise<string> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 4000 },
      }),
    },
  );

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Gemini API error (${res.status}): ${body.slice(0, 200)}`);
  }

  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
}

export async function callProvider(provider: string, apiKey: string, prompt: string): Promise<string> {
  switch (provider) {
    case 'chatgpt':
      return callOpenAI(apiKey, prompt);
    case 'claude':
      return callAnthropic(apiKey, '', prompt);
    case 'gemini':
      return callGemini(apiKey, prompt);
    default:
      throw new Error(`Unsupported provider: ${provider}`);
  }
}

export async function sendToProvider(
  provider: string,
  apiKey: string,
  systemPrompt: string,
  userMessage: string,
): Promise<string> {
  switch (provider) {
    case 'claude':
      return callAnthropic(apiKey, systemPrompt, userMessage);
    case 'chatgpt':
      return callOpenAI(apiKey, systemPrompt + '\n\n---\n\n' + userMessage);
    case 'gemini':
      return callGemini(apiKey, systemPrompt + '\n\n---\n\n' + userMessage);
    default:
      throw new Error(`Unsupported provider: ${provider}`);
  }
}
