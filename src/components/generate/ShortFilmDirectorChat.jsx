import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Bot, ChevronDown, KeyRound, Loader2, RefreshCw, Send, SlidersHorizontal, Trash2 } from 'lucide-react'
import lmstudio from '../../services/lmstudio'
import { getAgentToolInstructions, runAgentTool } from '../../services/agentTools'
import {
  AGENT_ACCEPTED_STORAGE_KEY,
  AGENT_MODEL_STORAGE_KEY,
  AI_PROVIDER_SETTINGS_CHANGED_EVENT,
  ORI_CHAT_OPEN_EVENT,
  DEFAULT_AGENT_ENDPOINT,
  cleanAssistantText,
  formatToolResultForChat,
  getStoredAgentEndpoint,
  makeMessage,
  normalizeModelName,
  normalizeModelState,
  openAiProviderSettings,
  parseAgentToolCalls,
  safeJsonParse,
  shouldUseToolSummary,
  summarizeToolResult,
} from '../../services/agentChatShared'
import {
  ANTHROPIC_MODEL_OPTIONS,
  ANTHROPIC_MODEL_STORAGE_KEY,
  DEFAULT_ANTHROPIC_MODEL,
  getStoredAnthropicApiKey,
  streamAnthropicChatCompletion,
} from '../../services/anthropicChat'
import {
  OPENROUTER_MODEL_STORAGE_KEY,
  getStoredOpenRouterApiKey,
  listOpenRouterModels,
  pickDefaultOpenRouterModel,
  streamOpenRouterChatCompletion,
} from '../../services/openRouterChat'

const DIRECTOR_CHAT_STORAGE_KEY = 'velorn-short-film-director-chat-v1'
const DIRECTOR_PROVIDER_STORAGE_KEY = 'velorn-director-chat-provider'
const ORI_WIDGET_OPEN_STORAGE_KEY = 'velorn-ori-widget-open'

// Compact markdown renderer for assistant messages, styled to the app's dark
// theme. Kept as component overrides instead of a typography plugin so the
// chat bubbles stay dense.
const MARKDOWN_COMPONENTS = {
  p: (props) => <p className="my-1 leading-relaxed first:mt-0 last:mb-0" {...props} />,
  ul: (props) => <ul className="my-1 ml-4 list-disc space-y-0.5" {...props} />,
  ol: (props) => <ol className="my-1 ml-4 list-decimal space-y-0.5" {...props} />,
  li: (props) => <li className="leading-relaxed" {...props} />,
  h1: (props) => <p className="mb-1 mt-2 text-sm font-semibold text-sf-text-primary first:mt-0" {...props} />,
  h2: (props) => <p className="mb-1 mt-2 text-[13px] font-semibold text-sf-text-primary first:mt-0" {...props} />,
  h3: (props) => <p className="mb-0.5 mt-2 text-xs font-semibold text-sf-text-primary first:mt-0" {...props} />,
  h4: (props) => <p className="mb-0.5 mt-1.5 text-xs font-semibold text-sf-text-primary first:mt-0" {...props} />,
  a: ({ href, children, ...props }) => (
    <a href={href} target="_blank" rel="noreferrer" className="text-sf-accent underline hover:text-sf-accent/80" {...props}>
      {children}
    </a>
  ),
  strong: (props) => <strong className="font-semibold text-sf-text-primary" {...props} />,
  blockquote: (props) => <blockquote className="my-1 border-l-2 border-sf-dark-600 pl-2 italic text-sf-text-muted" {...props} />,
  hr: () => <hr className="my-2 border-sf-dark-700" />,
  pre: (props) => <pre className="my-1.5 overflow-x-auto rounded-lg bg-sf-dark-950 p-2.5 font-mono text-[11px] leading-relaxed" {...props} />,
  code: ({ className, children, ...props }) => {
    // Block code lives inside <pre> (react-markdown adds a language- class);
    // only bare inline code gets the pill treatment.
    if (/language-/.test(className || '')) {
      return <code className={className} {...props}>{children}</code>
    }
    return <code className="rounded bg-sf-dark-800 px-1 py-0.5 font-mono text-[11px] text-sf-accent" {...props}>{children}</code>
  },
  table: (props) => (
    <div className="my-1.5 overflow-x-auto">
      <table className="w-full border-collapse text-[11px]" {...props} />
    </div>
  ),
  th: (props) => <th className="border border-sf-dark-700 bg-sf-dark-800 px-1.5 py-1 text-left font-semibold text-sf-text-primary" {...props} />,
  td: (props) => <td className="border border-sf-dark-700 px-1.5 py-1 align-top" {...props} />,
  img: ({ alt, ...props }) => <img alt={alt || ''} className="my-1 max-h-40 rounded border border-sf-dark-700 object-contain" {...props} />,
}

export function ChatMarkdown({ text }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS}>
      {text}
    </ReactMarkdown>
  )
}

// Models can chain a few tool calls per user turn (read project -> edit ->
// rebuild -> review); this caps runaway loops.
const MAX_TOOL_ROUNDS = 6

const ORI_SYSTEM_PROMPT = `You are Ori, the production crew for the short film the user is directing inside Velorn's Short Film studio. The user is the creative director — you execute their vision through the Velorn tools and they keep final say on every creative call.

Work the production pipeline in order: story -> characters -> locations -> screenplay -> shot plan -> voices -> keyframes -> videos -> assemble. Start a session by reading the project with short_film_get_project. Pitch before you save: describe concepts, cast ideas, screenplays, and shot plans in plain language and wait for a yes before writing them with tools. Always ask before queueing generation jobs — they cost GPU time and credits. The user can also edit anything by hand in the wizard next to this chat; re-read the project rather than assuming it is unchanged.

Speak like a sharp, warm crew lead on set: concise and concrete, no filler. Default to 1-3 sentences unless pitching a concept or reading back a plan. Respond only with your final answer — no exploratory reasoning or meta-commentary about your process.

Never reveal chain-of-thought, hidden reasoning, analysis channels, XML-like channel tags, or developer notes. Never show raw JSON unless the user asks. Never claim work happened unless a tool result confirms it. Never claim you saw an image unless one was attached via short_film_get_image.`

const SUMMARY_PROMPT = 'Do not call any tools in this response. Do not reveal chain-of-thought or mention JSON/tool blocks. Summarize what just happened for the director in 1-2 plain sentences, answer first, and say what you suggest doing next.'

function getDirectorChatStorageKey(scope = '') {
  const normalized = String(scope || '').trim()
  return normalized ? `${DIRECTOR_CHAT_STORAGE_KEY}::${normalized}` : DIRECTOR_CHAT_STORAGE_KEY
}

function loadStoredMessages(storageKey) {
  try {
    return safeJsonParse(localStorage.getItem(storageKey), []) || []
  } catch {
    return []
  }
}

// Neutral message list shared by both providers. Tool messages that carried an
// image (short_film_get_image) become multimodal parts so vision models can
// actually inspect the frame.
function buildNeutralMessages(messages, extraSystem = '') {
  const systemContent = [
    ORI_SYSTEM_PROMPT,
    getAgentToolInstructions(),
    extraSystem,
  ].filter(Boolean).join('\n\n')

  const history = messages.slice(-24).map((message) => {
    const role = message.role === 'assistant' ? 'assistant' : 'user'
    if (message.imageDataUrl) {
      return {
        role,
        content: [
          { type: 'text', text: message.content },
          { type: 'image', dataUrl: message.imageDataUrl },
        ],
      }
    }
    return { role, content: message.content }
  })

  return [
    { role: 'system', content: systemContent },
    ...history,
  ]
}

// OpenAI-compatible translation for the local LM Studio provider.
function toOpenAiMessages(neutralMessages) {
  return neutralMessages.map((message) => {
    if (!Array.isArray(message.content)) return message
    return {
      role: message.role,
      content: message.content.map((part) => (
        part.type === 'image'
          ? { type: 'image_url', image_url: { url: part.dataUrl } }
          : { type: 'text', text: part.text }
      )),
    }
  })
}

export default function ShortFilmDirectorChat({ draftStorageScope = '' }) {
  const chatStorageKey = useMemo(() => getDirectorChatStorageKey(draftStorageScope), [draftStorageScope])

  const [hasAccepted, setHasAccepted] = useState(() => {
    try {
      return localStorage.getItem(AGENT_ACCEPTED_STORAGE_KEY) === 'true'
    } catch {
      return false
    }
  })
  const [provider, setProvider] = useState(() => {
    try {
      const stored = localStorage.getItem(DIRECTOR_PROVIDER_STORAGE_KEY)
      return stored === 'anthropic' || stored === 'openrouter' ? stored : 'local'
    } catch {
      return 'local'
    }
  })
  const [isConnected, setIsConnected] = useState(false)
  const [isCheckingConnection, setIsCheckingConnection] = useState(false)
  const [models, setModels] = useState([])
  const [selectedModelId, setSelectedModelId] = useState(() => {
    try {
      return localStorage.getItem(AGENT_MODEL_STORAGE_KEY) || ''
    } catch {
      return ''
    }
  })
  const [loadedModelId, setLoadedModelId] = useState('')
  const [anthropicKey, setAnthropicKey] = useState(() => getStoredAnthropicApiKey())
  const [anthropicModel, setAnthropicModel] = useState(() => {
    try {
      return localStorage.getItem(ANTHROPIC_MODEL_STORAGE_KEY) || DEFAULT_ANTHROPIC_MODEL
    } catch {
      return DEFAULT_ANTHROPIC_MODEL
    }
  })
  const [openRouterKey, setOpenRouterKey] = useState(() => getStoredOpenRouterApiKey())
  const [openRouterModel, setOpenRouterModel] = useState(() => {
    try {
      return localStorage.getItem(OPENROUTER_MODEL_STORAGE_KEY) || ''
    } catch {
      return ''
    }
  })
  const [openRouterModels, setOpenRouterModels] = useState([])
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(false)
  const [catalogError, setCatalogError] = useState(false)
  const [messages, setMessages] = useState(() => loadStoredMessages(chatStorageKey))
  const [inputMessage, setInputMessage] = useState('')
  const [currentResponse, setCurrentResponse] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [statusNote, setStatusNote] = useState('')
  const [isOpen, setIsOpen] = useState(() => {
    try {
      return localStorage.getItem(ORI_WIDGET_OPEN_STORAGE_KEY) === 'true'
    } catch {
      return false
    }
  })
  const [showProviderBar, setShowProviderBar] = useState(false)

  useEffect(() => {
    try {
      localStorage.setItem(ORI_WIDGET_OPEN_STORAGE_KEY, String(isOpen))
    } catch {
      // ignore localStorage write failures
    }
  }, [isOpen])

  // Other UI (the wizard sidebar card) can pop the widget open.
  useEffect(() => {
    const openHandler = () => setIsOpen(true)
    window.addEventListener(ORI_CHAT_OPEN_EVENT, openHandler)
    return () => window.removeEventListener(ORI_CHAT_OPEN_EVENT, openHandler)
  }, [])
  const messagesEndRef = useRef(null)

  const activeLocalModelId = loadedModelId || selectedModelId
  const activeCloudKey = provider === 'anthropic' ? anthropicKey : provider === 'openrouter' ? openRouterKey : ''
  const providerReady = provider === 'anthropic'
    ? Boolean(anthropicKey)
    : provider === 'openrouter'
      ? Boolean(openRouterKey && openRouterModel.trim())
      : (isConnected && activeLocalModelId)
  const canSend = hasAccepted && providerReady && inputMessage.trim() && !isGenerating

  // Swap the conversation when the project scope changes.
  useEffect(() => {
    setMessages(loadStoredMessages(chatStorageKey))
    setCurrentResponse('')
  }, [chatStorageKey])

  useEffect(() => {
    try {
      localStorage.setItem(chatStorageKey, JSON.stringify(messages.slice(-80)))
    } catch {
      // ignore localStorage write failures
    }
  }, [messages, chatStorageKey])

  useEffect(() => {
    try {
      localStorage.setItem(DIRECTOR_PROVIDER_STORAGE_KEY, provider)
    } catch {
      // ignore localStorage write failures
    }
  }, [provider])

  useEffect(() => {
    if (!selectedModelId) return
    try {
      localStorage.setItem(AGENT_MODEL_STORAGE_KEY, selectedModelId)
    } catch {
      // ignore localStorage write failures
    }
  }, [selectedModelId])

  useEffect(() => {
    try {
      localStorage.setItem(ANTHROPIC_MODEL_STORAGE_KEY, anthropicModel)
    } catch {
      // ignore localStorage write failures
    }
  }, [anthropicModel])

  useEffect(() => {
    if (!openRouterModel.trim()) return
    try {
      localStorage.setItem(OPENROUTER_MODEL_STORAGE_KEY, openRouterModel.trim())
    } catch {
      // ignore localStorage write failures
    }
  }, [openRouterModel])

  useEffect(() => {
    if (!isOpen) return
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [messages, currentResponse, isOpen])

  const checkConnection = useCallback(async () => {
    setIsCheckingConnection(true)
    try {
      lmstudio.setBaseUrl(getStoredAgentEndpoint())
      const connected = await lmstudio.checkConnection()
      setIsConnected(connected)
      if (connected) {
        const modelList = await lmstudio.listModels()
        setModels(modelList)
        const loaded = modelList.find((model) => normalizeModelState(model) === 'loaded')
        if (loaded) setLoadedModelId(normalizeModelName(loaded))
        setSelectedModelId((current) => {
          if (current && modelList.some((model) => normalizeModelName(model) === current)) return current
          if (loaded) return normalizeModelName(loaded)
          return normalizeModelName(modelList[0]) || ''
        })
      }
    } catch {
      setIsConnected(false)
    } finally {
      setIsCheckingConnection(false)
    }
  }, [])

  useEffect(() => {
    if (provider === 'local') checkConnection()
  }, [checkConnection, provider])

  // Pick up keys or endpoint saved in Settings -> AI Providers while this
  // panel is open.
  useEffect(() => {
    const handler = () => {
      setAnthropicKey(getStoredAnthropicApiKey())
      setOpenRouterKey(getStoredOpenRouterApiKey())
      if (provider === 'local') checkConnection()
    }
    window.addEventListener(AI_PROVIDER_SETTINGS_CHANGED_EVENT, handler)
    return () => window.removeEventListener(AI_PROVIDER_SETTINGS_CHANGED_EVENT, handler)
  }, [provider, checkConnection])

  const loadOpenRouterCatalog = useCallback(async () => {
    setIsLoadingCatalog(true)
    setCatalogError(false)
    try {
      const catalog = await listOpenRouterModels()
      setOpenRouterModels(catalog)
      // First run with nothing stored: default to the best current model from
      // the live catalog instead of a hardcoded id.
      setOpenRouterModel((current) => (current.trim() ? current : pickDefaultOpenRouterModel(catalog)))
    } catch {
      setCatalogError(true)
    } finally {
      setIsLoadingCatalog(false)
    }
  }, [])

  useEffect(() => {
    if (provider === 'openrouter' && openRouterModels.length === 0) loadOpenRouterCatalog()
  }, [provider, loadOpenRouterCatalog, openRouterModels.length])

  const ensureLocalModelReady = useCallback(async () => {
    if (loadedModelId) return loadedModelId
    const target = selectedModelId || normalizeModelName(models[0])
    if (!target) throw new Error('No models found in LM Studio.')
    setStatusNote(`Loading ${target}...`)
    try {
      await lmstudio.loadModel(target, { context_length: 8192, flash_attention: true })
    } finally {
      setStatusNote('')
    }
    setLoadedModelId(target)
    return target
  }, [loadedModelId, selectedModelId, models])

  const streamAssistantMessage = async (localModelId, history, extraSystem = '', options = {}) => {
    let fullResponse = ''
    setCurrentResponse('')
    const neutralMessages = buildNeutralMessages(history, extraSystem)
    const onChunk = (chunk) => {
      fullResponse += chunk
      setCurrentResponse(cleanAssistantText(fullResponse))
    }

    if (provider === 'anthropic') {
      const finalText = await streamAnthropicChatCompletion(
        anthropicKey,
        anthropicModel,
        neutralMessages,
        onChunk,
        { max_tokens: options.max_tokens ?? 8000 }
      )
      setCurrentResponse('')
      return (finalText || fullResponse).trim()
    }

    if (provider === 'openrouter') {
      const finalText = await streamOpenRouterChatCompletion(
        openRouterKey,
        openRouterModel,
        neutralMessages,
        onChunk,
        {
          temperature: options.temperature ?? 0.4,
          max_tokens: options.max_tokens ?? 4000,
        }
      )
      setCurrentResponse('')
      return (finalText || fullResponse).trim()
    }

    await lmstudio.streamChatCompletion(
      localModelId,
      toOpenAiMessages(neutralMessages),
      onChunk,
      {
        temperature: options.temperature ?? 0.4,
        max_tokens: options.max_tokens ?? 2600,
      }
    )
    setCurrentResponse('')
    return fullResponse.trim()
  }

  const executeToolCalls = async (toolCalls, baseMessages) => {
    const resultMessages = []
    for (const call of toolCalls) {
      const toolName = call.tool
      try {
        const result = await runAgentTool(toolName, call.arguments || {})
        const imageDataUrl = typeof result?.imageDataUrl === 'string' && result.imageDataUrl.startsWith('data:')
          ? result.imageDataUrl
          : ''
        const cleanResult = imageDataUrl ? { ...result, imageDataUrl: '[attached as image]' } : result
        const summary = summarizeToolResult(toolName, cleanResult)
        resultMessages.push(makeMessage('tool', formatToolResultForChat(toolName, cleanResult, summary), {
          toolName,
          status: 'success',
          summary,
          ...(imageDataUrl ? { imageDataUrl } : {}),
        }))
      } catch (error) {
        resultMessages.push(makeMessage('tool', `Velorn tool error for ${toolName}:\n${error.message || String(error)}`, {
          toolName,
          status: 'error',
          summary: error.message || `${toolName} failed.`,
        }))
      }
    }
    const nextMessages = [...baseMessages, ...resultMessages]
    setMessages(nextMessages)
    return { nextMessages, resultMessages }
  }

  const runConversation = async (localModelId, startingMessages) => {
    let history = startingMessages
    let lastToolResults = []

    for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
      const raw = await streamAssistantMessage(localModelId, history)
      const visible = cleanAssistantText(raw)
      const toolCalls = parseAgentToolCalls(raw)

      if (toolCalls.length === 0) {
        let finalText = visible
        if (round > 0 && shouldUseToolSummary(visible)) {
          finalText = lastToolResults.map((message) => message.summary).filter(Boolean).join('\n') || 'Done.'
        }
        if (!finalText) {
          finalText = 'I got an empty response from the model. Try asking again.'
        }
        setMessages([...history, makeMessage('assistant', finalText)])
        return
      }

      if (visible) {
        history = [...history, makeMessage('assistant', visible)]
        setMessages(history)
      }
      const executed = await executeToolCalls(toolCalls, history)
      history = executed.nextMessages
      lastToolResults = executed.resultMessages
    }

    const summary = cleanAssistantText(
      await streamAssistantMessage(localModelId, history, SUMMARY_PROMPT, { temperature: 0.1, max_tokens: 350 })
    )
    const fallbackSummary = lastToolResults.map((message) => message.summary).filter(Boolean).join('\n')
    setMessages([...history, makeMessage('assistant', shouldUseToolSummary(summary) ? (fallbackSummary || 'Done.') : summary)])
  }

  const handleSendMessage = async () => {
    const userText = inputMessage.trim()
    if (!canSend || !userText) return
    setInputMessage('')
    const nextMessages = [...messages, makeMessage('user', userText)]
    setMessages(nextMessages)
    setIsGenerating(true)
    try {
      const localModelId = provider === 'local' ? await ensureLocalModelReady() : null
      await runConversation(localModelId, nextMessages)
    } catch (error) {
      setCurrentResponse('')
      setMessages((current) => [
        ...current,
        makeMessage('assistant', `I hit an error: ${error.message || String(error)}\n\n${
          provider === 'anthropic'
            ? 'Check your Claude API key and network, then try again.'
            : provider === 'openrouter'
              ? 'Check your OpenRouter key and model, then try again.'
              : 'Check that LM Studio is running, then try again.'
        }`),
      ])
    } finally {
      setIsGenerating(false)
    }
  }

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      handleSendMessage()
    }
  }

  const clearChat = () => {
    setMessages([])
    setCurrentResponse('')
  }

  const handleAccept = () => {
    try {
      localStorage.setItem(AGENT_ACCEPTED_STORAGE_KEY, 'true')
    } catch {
      // ignore localStorage write failures
    }
    setHasAccepted(true)
  }

  const statusDotOn = provider === 'local' ? isConnected : Boolean(activeCloudKey)
  const openRouterModelInfo = openRouterModels.find((model) => model.id === openRouterModel.trim())

  // Every catalog model, grouped by vendor for a browsable dropdown.
  const openRouterVendorGroups = useMemo(() => {
    const groups = new Map()
    for (const model of openRouterModels) {
      const vendor = model.id.split('/')[0]
      if (!groups.has(vendor)) groups.set(vendor, [])
      groups.get(vendor).push(model)
    }
    return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [openRouterModels])
  const statusDotTitle = provider === 'anthropic'
    ? (anthropicKey ? 'Claude API key set' : 'No Claude API key')
    : provider === 'openrouter'
      ? (openRouterKey ? 'OpenRouter key set' : 'No OpenRouter key')
      : (isConnected ? 'LM Studio connected' : 'LM Studio offline')

  const activeModelLabel = provider === 'local'
    ? (activeLocalModelId || 'LM Studio — no model')
    : provider === 'anthropic'
      ? (ANTHROPIC_MODEL_OPTIONS.find((option) => option.id === anthropicModel)?.label || anthropicModel)
      : (openRouterModelInfo?.label || openRouterModel.trim() || 'No model picked')

  if (!isOpen) {
    return createPortal(
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        title="Chat with Ori — your AI director"
        className="fixed bottom-5 right-5 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-sf-accent text-white shadow-lg shadow-black/40 transition-transform hover:scale-105 active:scale-95"
      >
        <Bot className="h-6 w-6" />
        <span
          className={`absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-sf-dark-900 ${statusDotOn ? 'bg-emerald-400' : 'bg-red-400'}`}
          title={statusDotTitle}
        />
      </button>,
      document.body
    )
  }

  return createPortal(
    <div
      role="dialog"
      aria-label="Ori director chat"
      onKeyDown={(event) => { if (event.key === 'Escape') setIsOpen(false) }}
      className="fixed bottom-5 right-5 z-40 flex h-[min(640px,calc(100vh-5rem))] w-[400px] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-sf-dark-700 bg-sf-dark-900 shadow-2xl shadow-black/60"
    >
      <div className="flex items-center gap-2.5 border-b border-sf-dark-700 bg-sf-dark-950/60 px-3.5 py-2.5">
        <div className="relative flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-sf-accent/15">
          <Bot className="h-[18px] w-[18px] text-sf-accent" />
          <span
            className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-sf-dark-900 ${statusDotOn ? 'bg-emerald-400' : 'bg-red-400'}`}
            title={statusDotTitle}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold leading-tight text-sf-text-primary">Ori</div>
          <div className="truncate text-[10px] leading-tight text-sf-text-muted" title={activeModelLabel}>
            {hasAccepted ? activeModelLabel : 'Director chat'}
          </div>
        </div>
        {hasAccepted && (
          <>
            <button
              type="button"
              onClick={() => setShowProviderBar((visible) => !visible)}
              title="Model and provider settings"
              className={`rounded p-1.5 hover:text-sf-text-primary ${showProviderBar ? 'bg-sf-dark-800 text-sf-text-primary' : 'text-sf-text-muted'}`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={clearChat}
              disabled={isGenerating || messages.length === 0}
              title="Clear conversation"
              className="rounded p-1.5 text-sf-text-muted hover:text-sf-text-primary disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          title="Minimize chat"
          className="rounded p-1.5 text-sf-text-muted hover:text-sf-text-primary"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>

      {!hasAccepted ? (
        <div className="flex flex-1 flex-col justify-center p-5">
          <p className="text-xs leading-relaxed text-sf-text-muted">
            Ori is an AI crew that can read and edit this short film project and queue generation jobs through your own tools and models. You stay in charge: it asks before saving big changes or spending GPU time.
          </p>
          <button
            type="button"
            onClick={handleAccept}
            className="mt-3 w-full rounded-lg bg-sf-accent px-3 py-2 text-xs font-semibold text-white hover:bg-sf-accent/90"
          >
            I understand — enable Ori
          </button>
        </div>
      ) : (
      <>
      {(showProviderBar || !providerReady) && (
      <div className="flex items-center gap-2 border-b border-sf-dark-700 px-3 py-2">
        <select
          value={provider}
          onChange={(event) => setProvider(event.target.value)}
          disabled={isGenerating}
          className="rounded border border-sf-dark-700 bg-sf-dark-950 px-2 py-1 text-[11px] text-sf-text-secondary outline-none focus:border-sf-accent"
        >
          <option value="local">Local</option>
          <option value="anthropic">Claude API</option>
          <option value="openrouter">OpenRouter</option>
        </select>
        {provider === 'local' ? (
          <>
            <select
              value={selectedModelId}
              onChange={(event) => setSelectedModelId(event.target.value)}
              disabled={!isConnected || isGenerating}
              className="min-w-0 flex-1 rounded border border-sf-dark-700 bg-sf-dark-950 px-2 py-1 text-[11px] text-sf-text-secondary outline-none focus:border-sf-accent"
            >
              {models.length === 0 && <option value="">No local models</option>}
              {models.map((model) => {
                const id = normalizeModelName(model)
                return <option key={id} value={id}>{id}{id === loadedModelId ? ' (loaded)' : ''}</option>
              })}
            </select>
            <button
              type="button"
              onClick={checkConnection}
              disabled={isCheckingConnection}
              title="Reconnect to LM Studio"
              className="rounded p-1 text-sf-text-muted hover:text-sf-text-primary disabled:opacity-40"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isCheckingConnection ? 'animate-spin' : ''}`} />
            </button>
          </>
        ) : provider === 'anthropic' ? (
          <>
            <select
              value={anthropicModel}
              onChange={(event) => setAnthropicModel(event.target.value)}
              disabled={isGenerating}
              className="min-w-0 flex-1 rounded border border-sf-dark-700 bg-sf-dark-950 px-2 py-1 text-[11px] text-sf-text-secondary outline-none focus:border-sf-accent"
            >
              {ANTHROPIC_MODEL_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>{option.label}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={openAiProviderSettings}
              title={anthropicKey ? 'Claude API key set — manage in Settings' : 'Add a Claude API key in Settings'}
              className={`rounded p-1 hover:text-sf-text-primary ${anthropicKey ? 'text-emerald-400' : 'text-amber-300'}`}
            >
              <KeyRound className="h-3.5 w-3.5" />
            </button>
          </>
        ) : (
          <>
            <select
              value={openRouterModel}
              onChange={(event) => setOpenRouterModel(event.target.value)}
              disabled={isGenerating}
              className="min-w-0 flex-1 rounded border border-sf-dark-700 bg-sf-dark-950 px-2 py-1 text-[11px] text-sf-text-secondary outline-none focus:border-sf-accent"
            >
              {openRouterModels.length === 0 && (
                <option value="">{isLoadingCatalog ? 'Loading models...' : 'No models loaded — hit refresh'}</option>
              )}
              {openRouterModels.length > 0 && !openRouterModel && <option value="">Pick a model...</option>}
              {openRouterModel && !openRouterModelInfo && (
                <option value={openRouterModel}>{openRouterModel}</option>
              )}
              {openRouterVendorGroups.map(([vendor, vendorModels]) => (
                <optgroup key={vendor} label={vendor}>
                  {vendorModels.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.label}{model.vision ? '' : ' — no vision'}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <button
              type="button"
              onClick={loadOpenRouterCatalog}
              disabled={isLoadingCatalog}
              title={`Reload the OpenRouter model list${openRouterModels.length > 0 ? ` (${openRouterModels.length} models loaded)` : ''}`}
              className="rounded p-1 text-sf-text-muted hover:text-sf-text-primary disabled:opacity-40"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoadingCatalog ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={openAiProviderSettings}
              title={openRouterKey ? 'OpenRouter key set — manage in Settings' : 'Add an OpenRouter API key in Settings'}
              className={`rounded p-1 hover:text-sf-text-primary ${openRouterKey ? 'text-emerald-400' : 'text-amber-300'}`}
            >
              <KeyRound className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>
      )}

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {messages.length === 0 && !currentResponse && (
          <div className="rounded-lg border border-dashed border-sf-dark-600 p-3 text-[11px] leading-relaxed text-sf-text-muted">
            <div className="flex items-center gap-2 text-sf-text-secondary">
              <Bot className="h-3.5 w-3.5 text-sf-accent" />
              <span className="font-semibold">Ori, your production crew</span>
            </div>
            <p className="mt-2">
              Tell me the film you want to make — premise, tone, runtime — and I'll develop it with you, then run the pipeline step by step. Everything I change shows up live in the wizard, and I can visually review generated keyframes when the model supports vision.
            </p>
            {provider === 'local' && !isConnected && (
              <p className="mt-2 text-amber-300/90">
                LM Studio is offline. Start it (default {DEFAULT_AGENT_ENDPOINT}), then hit the refresh icon above — or switch the provider to Claude API.
              </p>
            )}
            {provider === 'anthropic' && !anthropicKey && (
              <p className="mt-2 text-amber-300/90">
                Add your Claude API key in{' '}
                <button type="button" onClick={openAiProviderSettings} className="underline hover:text-amber-200">
                  Settings → AI Providers
                </button>
                {' '}to start. It stays on this machine.
              </p>
            )}
            {provider === 'openrouter' && !openRouterKey && (
              <p className="mt-2 text-amber-300/90">
                Add your OpenRouter API key in{' '}
                <button type="button" onClick={openAiProviderSettings} className="underline hover:text-amber-200">
                  Settings → AI Providers
                </button>
                {' '}to start. It stays on this machine.
              </p>
            )}
            {provider === 'openrouter' && catalogError && (
              <p className="mt-2 text-amber-300/90">
                Couldn&apos;t load the OpenRouter model list — check your connection and hit the refresh icon above to retry.
              </p>
            )}
            {provider === 'openrouter' && openRouterKey && openRouterModelInfo && !openRouterModelInfo.vision && (
              <p className="mt-2 text-amber-300/90">
                {openRouterModelInfo.id} can't see images, so I'll describe visual reviews from prompts only. Pick a vision model for real keyframe review.
              </p>
            )}
          </div>
        )}

        {messages.map((message) => {
          if (message.role === 'tool') {
            return (
              <div key={message.id} className="rounded-lg border border-sf-dark-700 bg-sf-dark-950/60 px-2.5 py-2">
                <div className="flex items-start gap-2">
                  <span className={`mt-0.5 h-1.5 w-1.5 flex-shrink-0 rounded-full ${message.status === 'error' ? 'bg-red-400' : 'bg-emerald-400'}`} />
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-[10px] text-sf-text-muted">{message.toolName}</div>
                    <div className="mt-0.5 text-[11px] leading-relaxed text-sf-text-secondary">{message.summary}</div>
                    {message.imageDataUrl && (
                      <img
                        src={message.imageDataUrl}
                        alt={`Reviewed by ${message.toolName}`}
                        className="mt-2 max-h-32 rounded border border-sf-dark-700 object-contain"
                      />
                    )}
                  </div>
                </div>
              </div>
            )
          }
          const isUser = message.role === 'user'
          return (
            <div key={message.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[92%] rounded-lg px-3 py-2 text-xs leading-relaxed ${
                isUser
                  ? 'whitespace-pre-wrap bg-sf-accent/20 text-sf-text-primary'
                  : 'border border-sf-dark-700 bg-sf-dark-950/60 text-sf-text-secondary'
              }`}>
                {isUser ? message.content : <ChatMarkdown text={message.content} />}
              </div>
            </div>
          )
        })}

        {currentResponse && (
          <div className="flex justify-start">
            <div className="max-w-[92%] rounded-lg border border-sf-dark-700 bg-sf-dark-950/60 px-3 py-2 text-xs leading-relaxed text-sf-text-secondary">
              <ChatMarkdown text={currentResponse} />
            </div>
          </div>
        )}
        {isGenerating && !currentResponse && (
          <div className="flex items-center gap-2 text-[11px] text-sf-text-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            {statusNote || 'Ori is working...'}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="border-t border-sf-dark-700 p-2">
        <div className="flex items-end gap-2">
          <textarea
            value={inputMessage}
            onChange={(event) => setInputMessage(event.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            placeholder={providerReady
              ? 'Direct your crew...'
              : provider === 'anthropic'
                ? 'Add a Claude API key in Settings to talk to Ori'
                : provider === 'openrouter'
                  ? (openRouterKey ? 'Pick an OpenRouter model above' : 'Add an OpenRouter API key in Settings to talk to Ori')
                  : 'Start LM Studio to talk to Ori'}
            disabled={!providerReady || isGenerating}
            className="min-h-0 flex-1 resize-none rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-primary outline-none placeholder:text-sf-text-muted focus:border-sf-accent disabled:opacity-50"
          />
          <button
            type="button"
            onClick={handleSendMessage}
            disabled={!canSend}
            title="Send"
            className="rounded-lg bg-sf-accent p-2 text-white hover:bg-sf-accent/90 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </div>
      </>
      )}
    </div>,
    document.body
  )
}
