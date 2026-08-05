/**
 * Shared building blocks for Velorn's local-LLM chat agents: the Agent tab
 * (AgentWorkspace) and embedded agent panels like the Short Film director chat.
 * Keeps tool-call parsing, response cleaning, and result formatting identical
 * across every chat surface. Connection settings (endpoint, model, disclaimer
 * acceptance) share storage keys so the user configures them once.
 */

export const AGENT_ACCEPTED_STORAGE_KEY = 'velorn-agent-disclaimer-accepted'
export const AGENT_MODEL_STORAGE_KEY = 'velorn-agent-selected-model'
export const AGENT_ENDPOINT_STORAGE_KEY = 'velorn-agent-endpoint'
export const DEFAULT_AGENT_ENDPOINT = 'http://localhost:1234'

// Fired on window whenever provider config changes in Settings -> AI Providers
// (a cloud API key saved/cleared, or the local endpoint edited), so open chat
// panels can pick up the change live.
export const AI_PROVIDER_SETTINGS_CHANGED_EVENT = 'velorn-ai-provider-settings-changed'

// Fired by any UI that wants to pop open the floating Ori chat widget.
export const ORI_CHAT_OPEN_EVENT = 'velorn-ori-chat-open'

export function notifyAiProviderSettingsChanged() {
  if (typeof window === 'undefined') return
  try {
    window.dispatchEvent(new CustomEvent(AI_PROVIDER_SETTINGS_CHANGED_EVENT))
  } catch {
    // ignore environments without CustomEvent
  }
}

// Opens Settings at the AI Providers section from any nested surface.
export function openAiProviderSettings() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('comfystudio-open-settings', { detail: { section: 'ai-providers' } }))
}

export function getStoredAgentEndpoint() {
  try {
    return localStorage.getItem(AGENT_ENDPOINT_STORAGE_KEY) || DEFAULT_AGENT_ENDPOINT
  } catch {
    return DEFAULT_AGENT_ENDPOINT
  }
}

// Normalizes (trims, strips trailing slashes), persists, broadcasts, and
// returns the endpoint actually stored. Empty input restores the default.
export function setStoredAgentEndpoint(endpoint) {
  const normalized = String(endpoint || '').trim().replace(/\/+$/, '') || DEFAULT_AGENT_ENDPOINT
  try {
    localStorage.setItem(AGENT_ENDPOINT_STORAGE_KEY, normalized)
  } catch {
    // ignore localStorage write failures
  }
  notifyAiProviderSettingsChanged()
  return normalized
}

export function makeMessage(role, content, extra = {}) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    role,
    content,
    createdAt: new Date().toISOString(),
    ...extra,
  }
}

export function safeJsonParse(value, fallback = null) {
  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}

export function normalizeModelName(model) {
  if (!model) return ''
  return model.id || model.model || model.name || model.path || ''
}

export function normalizeModelState(model) {
  if (!model) return ''
  return model.state || model.status || ''
}

export function sanitizeToolResult(value) {
  const seen = new WeakSet()
  return JSON.parse(JSON.stringify(value, (key, rawValue) => {
    const lowerKey = String(key || '').toLowerCase()
    if (
      lowerKey.includes('base64') ||
      lowerKey.includes('dataurl') ||
      lowerKey.includes('imagedata') ||
      lowerKey === 'data'
    ) {
      if (typeof rawValue === 'string' && rawValue.length > 500) {
        return `[${rawValue.length} chars omitted]`
      }
    }
    if (typeof rawValue === 'string' && rawValue.length > 8000) {
      return `${rawValue.slice(0, 8000)}... [truncated]`
    }
    if (rawValue && typeof rawValue === 'object') {
      if (seen.has(rawValue)) return '[circular]'
      seen.add(rawValue)
    }
    return rawValue
  }))
}

export function formatToolResultForChat(toolName, result, summary = '') {
  const sanitized = sanitizeToolResult(result)
  return [
    `Velorn tool result for ${toolName}:`,
    summary ? `Summary: ${summary}` : '',
    `Technical result JSON:\n${JSON.stringify(sanitized, null, 2)}`,
  ].filter(Boolean).join('\n')
}

export function parseAgentToolCalls(text) {
  const calls = []
  const blockPattern = /```(?:velorn-tool|velorn_tool)\s*([\s\S]*?)```/gi
  let match
  while ((match = blockPattern.exec(text || '')) !== null) {
    const body = match[1].trim()
    const parsed = safeJsonParse(body)
    const items = Array.isArray(parsed) ? parsed : [parsed]
    items.filter(Boolean).forEach((item) => {
      const tool = item.tool || item.name
      if (!tool) return
      calls.push({
        tool,
        arguments: item.arguments || item.args || {},
      })
    })
  }
  return calls
}

export function cleanAssistantText(text) {
  let cleaned = String(text || '')
  cleaned = cleaned.replace(/```(?:velorn-tool|velorn_tool)\s*[\s\S]*?```/gi, '')
  cleaned = cleaned.replace(/<think>[\s\S]*?<\/think>/gi, '')
  cleaned = cleaned.replace(/<\|(?:analysis|thought|reasoning)\|>[\s\S]*?(?=<\|(?:final|answer|assistant)\|>|$)/gi, '')
  cleaned = cleaned.replace(/<\|(?:final|answer|assistant)\|>/gi, '')
  cleaned = cleaned.replace(/<\|channel\>\s*(?:thought|analysis|reasoning)[\s\S]*?(?=<\|channel\>\s*(?:final|answer|assistant)|$)/gi, '')
  cleaned = cleaned.replace(/<\|channel\>\s*(?:final|answer|assistant)\s*/gi, '')
  cleaned = cleaned.replace(/<\|?\/?channel\|?>/gi, '')
  cleaned = cleaned.replace(/<channel>\s*(?:thought|analysis|reasoning)[\s\S]*?(?=<channel>\s*(?:final|answer|assistant)|$)/gi, '')
  cleaned = cleaned.replace(/<channel>\s*(?:final|answer|assistant)\s*/gi, '')
  cleaned = cleaned.replace(/<\/?channel[^>]*>/gi, '')
  cleaned = cleaned.replace(/Velorn tool result for [\s\S]*$/gi, '')
  cleaned = cleaned.replace(/^\s*(?:tool call|tool use)\s*:?.*$/gim, '')
  cleaned = cleaned.replace(/^\s*\d+\.\s*\*\*Tool Call\*\*[\s\S]*$/gim, '')
  cleaned = cleaned.replace(/^\s*["']?velorn-tool["']?\s*$/gim, '')
  cleaned = cleaned.replace(/^\s*["']?tool["']?\s*:\s*["'][^"']+["'].*$/gim, '')
  cleaned = cleaned.replace(/^\s*["']?arguments["']?\s*:\s*\{.*$/gim, '')
  cleaned = cleaned.replace(/^\s*(?:I should|I need to|The user is asking|The user asked|I have the result|The summary states|I will state|We need to).*$/gim, '')
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n')
  return cleaned.trim()
}

export function summarizeToolResult(toolName, result) {
  if (!result || typeof result !== 'object') return `Ran ${toolName}.`
  if (toolName === 'analyze_timeline' && result.counts) {
    const total = result.counts.clips ?? 0
    const active = result.counts.activeClips ?? Math.max(0, total - (result.counts.disabledClips || 0))
    const disabled = result.counts.disabledClips ?? 0
    return `There are ${active} active clips on the active timeline (${total} total, ${disabled} disabled).`
  }
  if (toolName === 'get_timeline' && result.timeline) {
    const timeline = result.timeline
    const total = timeline.clipCount ?? timeline.clips?.length ?? 0
    const active = timeline.activeClipCount ?? total
    return `The active timeline "${timeline.name || 'Untitled'}" has ${active} active clips (${total} total).`
  }
  if (toolName === 'find_timeline_items') {
    return `Found ${result.count ?? result.items?.length ?? 0} matching item(s).`
  }
  if (toolName === 'get_project' && result.project) {
    return `Project loaded: ${result.project.name || 'Untitled'}${result.currentTimeline ? `, active timeline ${result.currentTimeline.name}` : ''}.`
  }
  if (result.previewOnly) return `Preview ready for ${toolName}; nothing was applied yet.`
  if (typeof result.message === 'string' && result.message.trim()) return result.message.trim()
  if (result.created || result.updated || result.success) return `${toolName} completed.`
  return `Ran ${toolName}.`
}

export function shouldUseToolSummary(response) {
  const text = String(response || '').trim()
  if (!text) return true
  if (text.length > 900) return true
  if (/```|<channel>|<think>|Velorn tool result|Technical result JSON/i.test(text)) return true
  if (/"tool"\s*:|\"arguments\"\s*:|^\s*\{[\s\S]*\}\s*$/m.test(text)) return true
  return false
}
