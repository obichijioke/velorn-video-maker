/**
 * OpenRouter provider for Velorn's chat agents — one API key for hundreds of
 * hosted models (Claude, GPT, Gemini, Llama, Qwen, ...). Accepts the same
 * neutral message shape the chat panels build — {role, content: string | parts}
 * where parts are {type: 'text', text} or {type: 'image', dataUrl} — and
 * translates it to OpenRouter's OpenAI-compatible chat completions API.
 *
 * The user supplies their own API key (stored locally); requests go directly
 * from this desktop app to openrouter.ai.
 */

import { notifyAiProviderSettingsChanged } from './agentChatShared'

const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1'

export const OPENROUTER_API_KEY_STORAGE_KEY = 'velorn-openrouter-api-key'
export const OPENROUTER_MODEL_STORAGE_KEY = 'velorn-openrouter-model'

export function getStoredOpenRouterApiKey() {
  try {
    return localStorage.getItem(OPENROUTER_API_KEY_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

export function setStoredOpenRouterApiKey(key) {
  try {
    if (key) {
      localStorage.setItem(OPENROUTER_API_KEY_STORAGE_KEY, key)
    } else {
      localStorage.removeItem(OPENROUTER_API_KEY_STORAGE_KEY)
    }
  } catch {
    // ignore localStorage write failures
  }
  notifyAiProviderSettingsChanged()
}

// Neutral message parts -> OpenAI-compatible content. Unlike the Claude API,
// system messages stay in the messages array and images ride as image_url.
export function toOpenAiChatMessages(messages) {
  const result = []
  for (const message of messages || []) {
    if (!message) continue
    const role = message.role === 'system' || message.role === 'assistant' ? message.role : 'user'
    if (!Array.isArray(message.content)) {
      result.push({ role, content: String(message.content ?? '') })
      continue
    }
    const parts = []
    for (const part of message.content) {
      if (!part) continue
      if (part.type === 'text' && String(part.text || '').trim()) {
        parts.push({ type: 'text', text: part.text })
      } else if (part.type === 'image' && part.dataUrl) {
        parts.push({ type: 'image_url', image_url: { url: part.dataUrl } })
      }
    }
    result.push({ role, content: parts.length > 0 ? parts : ' ' })
  }
  return result
}

/**
 * Fetch the live model catalog. Public endpoint — no key needed.
 * Returns [{id, label, vision, created, contextLength, promptPrice}] sorted
 * newest first, so fresh releases surface at the top of the picker.
 */
export async function listOpenRouterModels() {
  const response = await fetch(`${OPENROUTER_BASE_URL}/models`)
  if (!response.ok) {
    throw new Error(`Failed to load the OpenRouter model catalog (${response.status}).`)
  }
  const data = await response.json()
  const models = Array.isArray(data?.data) ? data.data : []
  return models
    .map((model) => ({
      id: String(model?.id || '').trim(),
      label: String(model?.name || model?.id || '').trim(),
      vision: Array.isArray(model?.architecture?.input_modalities)
        && model.architecture.input_modalities.includes('image'),
      created: Number(model?.created) || 0,
      contextLength: Number(model?.context_length) || 0,
      // USD per prompt token; null when unpriced.
      promptPrice: Number.isFinite(Number(model?.pricing?.prompt)) ? Number(model.pricing.prompt) : null,
    }))
    .filter((model) => model.id)
    .sort((a, b) => b.created - a.created)
}

// The default model is derived from the live catalog rather than hardcoded, so
// new releases become the default without a code change: newest vision-capable
// model from a frontier lab, with a workable context window, paid but not
// premium-priced (free variants are heavily rate limited; premium ones are an
// expensive surprise), skipping preview/beta/experimental variants.
const FRONTIER_VENDORS = new Set(['anthropic', 'openai', 'google', 'x-ai', 'meta-llama', 'qwen', 'mistralai', 'deepseek'])
const MAX_DEFAULT_PROMPT_PRICE = 0.000005 // $5 per million prompt tokens

export function pickDefaultOpenRouterModel(models) {
  const list = Array.isArray(models) ? models : []
  const newestFirst = (candidates) => candidates.slice().sort((a, b) => (b.created || 0) - (a.created || 0))
  const frontier = list.filter((model) => model.vision
    && FRONTIER_VENDORS.has(model.id.split('/')[0])
    && (model.contextLength || 0) >= 32000
    && model.promptPrice !== null && model.promptPrice > 0 && model.promptPrice <= MAX_DEFAULT_PROMPT_PRICE
    && !/(:free|preview|exp|beta|alpha)/i.test(model.id))
  const best = newestFirst(frontier)[0] || newestFirst(list.filter((model) => model.vision))[0] || list[0]
  return best?.id || ''
}

async function readErrorMessage(response) {
  let detail = ''
  try {
    const text = await response.text()
    try {
      detail = JSON.parse(text)?.error?.message || text
    } catch {
      detail = text
    }
  } catch {
    // response body unreadable
  }
  if (response.status === 401) {
    return 'OpenRouter rejected the API key (401). Check the key in the provider settings.'
  }
  if (response.status === 402) {
    return 'OpenRouter reports no remaining credits (402). Top up at openrouter.ai.'
  }
  if (response.status === 404) {
    return `OpenRouter could not find that model (404)${detail ? `: ${detail}` : ''}. Pick one from the model list.`
  }
  return `OpenRouter request failed (${response.status})${detail ? `: ${detail}` : ''}`
}

// SSE lines can split anywhere across network chunks, so buffer until each
// newline. OpenRouter also interleaves ": OPENROUTER PROCESSING" keep-alive
// comments that must be skipped.
async function readSseStream(response, onData) {
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  const handleLine = (rawLine) => {
    const line = rawLine.replace(/\r$/, '')
    if (!line || line.startsWith(':') || !line.startsWith('data:')) return false
    const data = line.slice(5).trim()
    if (data === '[DONE]') return true
    onData(data)
    return false
  }

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let newlineIndex = buffer.indexOf('\n')
    while (newlineIndex !== -1) {
      const line = buffer.slice(0, newlineIndex)
      buffer = buffer.slice(newlineIndex + 1)
      if (handleLine(line)) return
      newlineIndex = buffer.indexOf('\n')
    }
  }
  if (buffer) handleLine(buffer)
}

export async function streamOpenRouterChatCompletion(apiKey, model, messages, onChunk, options = {}) {
  const key = String(apiKey || '').trim()
  if (!key) throw new Error('No OpenRouter API key set. Add one in the provider settings.')
  const modelId = String(model || '').trim()
  if (!modelId) throw new Error('No OpenRouter model selected. Pick one in the chat header.')

  const response = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
      'X-Title': 'Velorn',
    },
    body: JSON.stringify({
      model: modelId,
      messages: toOpenAiChatMessages(messages),
      stream: true,
      ...(Number.isFinite(options.temperature) ? { temperature: options.temperature } : {}),
      ...(Number.isFinite(options.max_tokens) ? { max_tokens: Math.max(256, options.max_tokens) } : {}),
    }),
  })
  if (!response.ok) {
    throw new Error(await readErrorMessage(response))
  }

  let fullText = ''
  await readSseStream(response, (data) => {
    let json
    try {
      json = JSON.parse(data)
    } catch {
      return
    }
    // OpenRouter can surface provider failures as an error object mid-stream.
    if (json?.error) {
      throw new Error(json.error.message || 'OpenRouter stream error.')
    }
    const delta = json?.choices?.[0]?.delta?.content
    if (typeof delta === 'string' && delta) {
      fullText += delta
      try {
        onChunk?.(delta)
      } catch {
        // ignore consumer errors so the stream keeps flowing
      }
    }
  })
  return fullText
}
