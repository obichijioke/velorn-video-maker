import Anthropic from '@anthropic-ai/sdk'
import { notifyAiProviderSettingsChanged } from './agentChatShared'

/**
 * Claude API provider for Velorn's chat agents (the cloud alternative to the
 * local LM Studio provider). Accepts the same neutral message shape the chat
 * panels build — {role: 'system'|'user'|'assistant', content: string | parts}
 * where parts are {type: 'text', text} or {type: 'image', dataUrl} — and
 * translates it to the Messages API.
 *
 * The user supplies their own API key (stored locally); requests go directly
 * from this desktop app to the Claude API, which is why the client runs with
 * dangerouslyAllowBrowser.
 */

export const ANTHROPIC_API_KEY_STORAGE_KEY = 'velorn-anthropic-api-key'
export const ANTHROPIC_MODEL_STORAGE_KEY = 'velorn-anthropic-model'

export const ANTHROPIC_MODEL_OPTIONS = [
  { id: 'claude-opus-4-8', label: 'Claude Opus 4.8', vision: true },
  { id: 'claude-sonnet-5', label: 'Claude Sonnet 5', vision: true },
  { id: 'claude-haiku-4-5', label: 'Claude Haiku 4.5', vision: true },
]

export const DEFAULT_ANTHROPIC_MODEL = 'claude-opus-4-8'

export function getStoredAnthropicApiKey() {
  try {
    return localStorage.getItem(ANTHROPIC_API_KEY_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

export function setStoredAnthropicApiKey(key) {
  try {
    if (key) {
      localStorage.setItem(ANTHROPIC_API_KEY_STORAGE_KEY, key)
    } else {
      localStorage.removeItem(ANTHROPIC_API_KEY_STORAGE_KEY)
    }
  } catch {
    // ignore localStorage write failures
  }
  notifyAiProviderSettingsChanged()
}

function parseDataUrl(dataUrl) {
  const match = String(dataUrl || '').match(/^data:([^;,]+);base64,(.+)$/)
  if (!match) return null
  return { mediaType: match[1], data: match[2] }
}

function toAnthropicContent(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return String(content || '')
  const blocks = []
  for (const part of content) {
    if (!part) continue
    if (part.type === 'text' && String(part.text || '').trim()) {
      blocks.push({ type: 'text', text: part.text })
    } else if (part.type === 'image' && part.dataUrl) {
      const parsed = parseDataUrl(part.dataUrl)
      if (parsed) {
        blocks.push({
          type: 'image',
          source: { type: 'base64', media_type: parsed.mediaType, data: parsed.data },
        })
      }
    }
  }
  return blocks.length > 0 ? blocks : ' '
}

// The Messages API takes the system prompt as a top-level field and requires
// the first conversational message to be from the user.
function toAnthropicRequestMessages(messages) {
  const systemParts = []
  const conversation = []
  for (const message of messages || []) {
    if (message.role === 'system') {
      if (typeof message.content === 'string' && message.content.trim()) {
        systemParts.push(message.content)
      }
      continue
    }
    conversation.push({
      role: message.role === 'assistant' ? 'assistant' : 'user',
      content: toAnthropicContent(message.content),
    })
  }
  while (conversation.length > 0 && conversation[0].role !== 'user') {
    conversation.shift()
  }
  if (conversation.length === 0) {
    conversation.push({ role: 'user', content: 'Hello' })
  }
  return { system: systemParts.join('\n\n'), messages: conversation }
}

// Thinking config per model: the fenced velorn-tool protocol needs the reply as
// plain text, so thinking stays off. Opus 4.8 / Sonnet 5 accept an explicit
// disabled; Haiku 4.5 runs without thinking when the field is omitted.
function thinkingConfigFor(model) {
  if (model === 'claude-opus-4-8' || model === 'claude-sonnet-5') {
    return { type: 'disabled' }
  }
  return null
}

export async function streamAnthropicChatCompletion(apiKey, model, messages, onChunk, options = {}) {
  const key = String(apiKey || '').trim()
  if (!key) throw new Error('No Claude API key set. Add one in the provider settings.')

  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true })
  const { system, messages: requestMessages } = toAnthropicRequestMessages(messages)
  const thinking = thinkingConfigFor(model)

  const stream = client.messages.stream({
    model: model || DEFAULT_ANTHROPIC_MODEL,
    max_tokens: Math.max(256, Number(options.max_tokens) || 8000),
    ...(system ? { system } : {}),
    ...(thinking ? { thinking } : {}),
    messages: requestMessages,
  })

  stream.on('text', (delta) => {
    try {
      onChunk?.(delta)
    } catch {
      // ignore consumer errors so the stream keeps flowing
    }
  })

  const finalMessage = await stream.finalMessage()
  if (finalMessage.stop_reason === 'refusal') {
    throw new Error('Claude declined this request (safety refusal). Rephrase and try again.')
  }
  return finalMessage.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('')
}
