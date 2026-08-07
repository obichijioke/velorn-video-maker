// Shared module-level helpers for the Generate workspace, extracted from
// GenerateWorkspace.jsx (pure functions and constants only — no hooks).
import { CUSTOM_AD_KEYFRAME_WORKFLOW_ID, CUSTOM_GENERATE_VIDEO_WORKFLOW_ID, CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID, CUSTOM_MUSIC_VIDEO_WORKFLOW_ID, getWorkflowDisplayLabel, GPT_IMAGE_2_UGC_KEYFRAME_WORKFLOW_ID, YOLO_CAMERA_PRESET_OPTIONS } from '../../config/generateWorkspaceConfig'
import { MUSIC_VIDEO_SHOT_WORKFLOW_ID } from '../../config/musicVideoShotConfig'
import { CUSTOM_SHORT_FILM_KEYFRAME_WORKFLOW_ID, CUSTOM_SHORT_FILM_VIDEO_WORKFLOW_ID, SHORT_FILM_DIALOGUE_VIDEO_WORKFLOW_ID } from '../../config/shortFilmConfig'
import { loadProject as loadProjectFile, saveProject as saveProjectFile } from '../../services/fileSystem'
import useAssetsStore from '../../stores/assetsStore'
import { Image as ImageIcon, Music, Video } from 'lucide-react'

export const CATEGORY_ICONS = { video: Video, image: ImageIcon, audio: Music }
export const STORYBOARD_REFERENCE_WORKFLOW_IDS = new Set([
  'image-edit',
  'nano-banana-2',
  'nano-banana-pro',
  GPT_IMAGE_2_UGC_KEYFRAME_WORKFLOW_ID,
  CUSTOM_AD_KEYFRAME_WORKFLOW_ID,
  'image-edit-model-product',
  'seedream-5-lite-image-edit',
  'grok-text-to-image',
  'grok-image-quality',
])
export const DIRECTOR_SUBTABS = [
  {
    id: 'setup',
    label: '1. Setup',
    helper: 'Step 1: Structure, Quality, and Set References.',
  },
  {
    id: 'plan-script',
    label: '2. Script',
    helper: 'Step 2: define script/lyrics, then build your plan.',
  },
  {
    id: 'scene-shot',
    label: '3. Keyframes',
    helper: 'Step 3: review shots and create keyframe images.',
  },
  {
    id: 'video-pass',
    label: '4. Videos',
    helper: 'Step 4: create videos from keyframe images.',
  },
]

export const EMPTY_CUSTOM_KEYFRAME_WORKFLOW = Object.freeze({
  name: '',
  jsonText: '',
  updatedAt: 0,
})

export const COMFYSTUDIO_BRIDGE_SOURCE = 'comfystudio-comfyui-bridge'
export const EMPTY_COMFYSTUDIO_BRIDGE_STATUS = Object.freeze({
  state: 'unknown',
  installed: false,
  version: '',
  expectedVersion: '',
  targetDir: '',
  comfyRootPath: '',
  customNodesPath: '',
  message: 'Bridge status has not been checked yet.',
  error: '',
  restartRequired: false,
})

export function normalizeTemplateSearchText(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function compactTemplateSearchText(value) {
  return normalizeTemplateSearchText(value).replace(/\s+/g, '')
}

export function scoreTemplateMatch(template, query) {
  const normalizedQuery = normalizeTemplateSearchText(query)
  const compactQuery = compactTemplateSearchText(query)
  if (!normalizedQuery && !compactQuery) return 0

  const normalizedName = normalizeTemplateSearchText(template?.name)
  const normalizedTitle = normalizeTemplateSearchText(template?.title)
  const normalizedCategory = normalizeTemplateSearchText(template?.categoryLabel)
  const normalizedTags = normalizeTemplateSearchText((template?.tags || []).join(' '))
  const normalizedModels = normalizeTemplateSearchText((template?.models || []).join(' '))
  const haystack = [normalizedName, normalizedTitle, normalizedCategory, normalizedTags, normalizedModels]
    .filter(Boolean)
    .join(' ')
  const compactName = compactTemplateSearchText(template?.name)
  const compactTitle = compactTemplateSearchText(template?.title)
  const compactHaystack = compactTemplateSearchText(haystack)

  if (normalizedName === normalizedQuery || normalizedTitle === normalizedQuery) return 1000
  if (compactName === compactQuery || compactTitle === compactQuery) return 950
  if (normalizedName.includes(normalizedQuery) || normalizedTitle.includes(normalizedQuery)) return 800
  if (compactName.includes(compactQuery) || compactTitle.includes(compactQuery)) return 760

  const tokens = normalizedQuery.split(' ').filter(Boolean)
  if (tokens.length > 0) {
    const matched = tokens.filter((token) => haystack.includes(token) || compactHaystack.includes(token)).length
    if (matched === tokens.length) return 600 + matched
    if (matched > 0) return 250 + matched
  }

  return 0
}

export function resolveComfyTemplateFromCatalog(templates = [], query = '') {
  const scored = templates
    .map((template) => ({ template, score: scoreTemplateMatch(template, query) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || (b.template?.usage || 0) - (a.template?.usage || 0))
  return scored[0]?.template || null
}

export function normalizeCustomKeyframeWorkflow(value) {
  if (!value || typeof value !== 'object') return { ...EMPTY_CUSTOM_KEYFRAME_WORKFLOW }
  return {
    name: String(value.name || '').trim(),
    jsonText: String(value.jsonText || ''),
    updatedAt: Number(value.updatedAt) || 0,
  }
}

export function normalizeComfyStudioBridgeStatus(value) {
  if (!value || typeof value !== 'object') return { ...EMPTY_COMFYSTUDIO_BRIDGE_STATUS }
  const state = String(value.state || (value.installed ? 'installed' : 'not_installed') || 'unknown').trim()
  return {
    ...EMPTY_COMFYSTUDIO_BRIDGE_STATUS,
    ...value,
    state: state || 'unknown',
    installed: Boolean(value.installed),
    version: String(value.version || ''),
    expectedVersion: String(value.expectedVersion || ''),
    targetDir: String(value.targetDir || ''),
    comfyRootPath: String(value.comfyRootPath || ''),
    customNodesPath: String(value.customNodesPath || ''),
    message: String(value.message || value.error || EMPTY_COMFYSTUDIO_BRIDGE_STATUS.message),
    error: String(value.error || ''),
    restartRequired: Boolean(value.restartRequired),
  }
}

export const SINGLE_VIDEO_WORKFLOW_IDS = new Set([
  'wan22-i2v',
  'ltx23-i2v',
  'ltx23-ia2v',
  SHORT_FILM_DIALOGUE_VIDEO_WORKFLOW_ID,
  'frame-interpolation',
  'kling-o3-i2v',
  'grok-video-i2v',
  'vidu-q2-i2v',
  MUSIC_VIDEO_SHOT_WORKFLOW_ID,
  CUSTOM_MUSIC_VIDEO_WORKFLOW_ID,
  CUSTOM_SHORT_FILM_VIDEO_WORKFLOW_ID,
  CUSTOM_GENERATE_VIDEO_WORKFLOW_ID,
])

export const WORKFLOW_RUNTIME_GROUPS = Object.freeze({
  local: Object.freeze({
    id: 'local',
    label: 'Local',
    helper: 'Runs on your GPU through local ComfyUI.',
  }),
  cloud: Object.freeze({
    id: 'cloud',
    label: 'Cloud',
    helper: 'Uses ComfyUI partner-node credits.',
  }),
})

export function isSingleVideoWorkflowId(workflowId = '') {
  return SINGLE_VIDEO_WORKFLOW_IDS.has(String(workflowId || '').trim())
}

export const YOLO_AD_STAGE_TIER_OPTIONS = Object.freeze({
  local: Object.freeze([
    { id: 'low', label: 'Low VRAM' },
    { id: 'quality', label: 'Quality' },
  ]),
  cloud: Object.freeze([
    { id: 'low', label: 'Low Cost' },
    { id: 'quality', label: 'Quality' },
  ]),
})

export const DIRECTOR_VIDEO_FPS_OPTIONS = Object.freeze([24, 25, 30])
export const IMAGE_RESOLUTION_PRESET_GROUPS = Object.freeze({
  standard: Object.freeze([
    { id: 'landscape_720', label: '720p Landscape', width: 1280, height: 720 },
    { id: 'landscape_1080', label: '1080p Landscape', width: 1920, height: 1080 },
    { id: 'portrait_720', label: '720p Portrait', width: 720, height: 1280 },
    { id: 'portrait_1080', label: '1080p Portrait', width: 1080, height: 1920 },
    { id: 'square_1k', label: 'Square 1K', width: 1024, height: 1024 },
  ]),
  enhanced: Object.freeze([
    { id: 'landscape_720', label: '720p Landscape', width: 1280, height: 720 },
    { id: 'landscape_1080', label: '1080p Landscape', width: 1920, height: 1080 },
    { id: 'portrait_720', label: '720p Portrait', width: 720, height: 1280 },
    { id: 'portrait_1080', label: '1080p Portrait', width: 1080, height: 1920 },
    { id: 'square_1k', label: 'Square 1K', width: 1024, height: 1024 },
    { id: 'square_2k', label: 'Square 2K', width: 2048, height: 2048 },
  ]),
  gptImage2: Object.freeze([
    { id: 'landscape_4k', label: '4K Landscape', width: 3840, height: 2160 },
    { id: 'landscape_2k', label: '2K Landscape', width: 2048, height: 1152 },
    { id: 'landscape_3x2', label: '3:2 Landscape', width: 1536, height: 1024 },
    { id: 'square_1k', label: 'Square 1K', width: 1024, height: 1024 },
    { id: 'square_2k', label: 'Square 2K', width: 2048, height: 2048 },
    { id: 'portrait_2x3', label: '2:3 Portrait', width: 1024, height: 1536 },
    { id: 'portrait_2k', label: '2K Portrait', width: 1152, height: 2048 },
    { id: 'portrait_4k', label: '4K Portrait', width: 2160, height: 3840 },
  ]),
})

export const DIRECTOR_SCRIPT_TEMPLATE = `Scene 1: Neon Arrival
Scene context: Futuristic transit terminal, blue and coral neon, reflective black tile, premium cinematic sneaker ad.

Shot 1:
Ad beat: hook
Product mode: hero
Talent mode: lifestyle model
Shot type: Wide shot
Keyframe prompt: Wide shot of the model stepping through sliding glass doors into a futuristic transit terminal, blue and coral neon reflecting across glossy black tile, coral-and-cream sneaker clearly visible.
Motion prompt: Starting from this exact keyframe, the model takes 2 confident steps forward while neon reflections slide across the floor. Keep the sneaker, outfit, and terminal lighting consistent.
Camera: Gentle backward tracking shot
Text overlay: Step into the future.
Duration: 3

Shot 2:
Ad beat: demo
Product mode: macro detail
Talent mode: none
Shot type: Close-up
Keyframe prompt: Close-up of the sneaker landing on reflective black tile, sharp product detail, dramatic neon reflections, premium commercial lighting.
Motion prompt: Starting from this exact close-up, the foot lands fully and rolls forward slightly while reflections shimmer across the tile surface.
Camera: Locked close-up with subtle micro push-in
Duration: 2

Shot 3:
Ad beat: end card
Product mode: packaging
Talent mode: none
Shot type: Locked packshot
Keyframe prompt: Clean hero product packshot on reflective black tile with neon edge light and generous negative space.
Motion prompt: Hold steady for a clean final brand impression.
Camera: Locked packshot
End card: ComfySneak, FutureStep Runner, Shop now, comfysneak.example
Duration: 3`

export const GENERATION_QUEUE_STORAGE_KEY = 'generate-workspace-generation-queue'
export const PERSISTED_GENERATION_QUEUE_LIMIT = 100
export const RECOVERABLE_JOB_STATUSES = new Set(['queued', 'uploading', 'configuring', 'queuing', 'running', 'saving', 'paused'])

export async function copyTextToClipboard(text) {
  if (navigator?.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const textarea = document.createElement('textarea')
  textarea.value = String(text || '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.focus()
  textarea.select()
  document.execCommand('copy')
  document.body.removeChild(textarea)
}

export function buildGenerationErrorTroubleshootingHints(errorText = '') {
  const text = String(errorText || '')
  const lower = text.toLowerCase()
  const hints = []

  const looksLikeQwenAsr = (
    lower.includes('unifiedasrtranscribenode')
    || lower.includes('qwen3asr')
    || lower.includes('tts-audio-suite')
    || lower.includes('caption transcription')
  )

  if (looksLikeQwenAsr) {
    hints.push('This reached the Caption Transcription (Qwen ASR) workflow and failed inside ComfyUI, not inside the Music Video planner.')
    hints.push('Open the bundled caption_qwen_asr_transcription.json workflow in ComfyUI and run it there to debug the local Python/node/model environment.')
  }

  if (lower.includes('check_model_inputs') && lower.includes('missing 1 required positional argument')) {
    hints.push('The check_model_inputs error points to a Qwen3-ASR / transformers compatibility problem in the ComfyUI Python environment.')
  }

  if (lower.includes('node') && lower.includes('not found')) {
    hints.push('If this happened after installing nodes, restart ComfyUI and re-check Workflow Setup so ComfyUI reloads the new node classes.')
  }

  return hints
}

export function buildGenerationErrorClipboardText({
  errorText = '',
  hints = [],
  workflow = null,
  generationMode = '',
} = {}) {
  const lines = [
    'Velorn error report',
    `Timestamp: ${new Date().toISOString()}`,
  ]

  if (workflow?.id || workflow?.label) {
    lines.push(`Workflow: ${workflow?.label || workflow?.id} (${workflow?.id || 'unknown'})`)
  }
  if (generationMode) lines.push(`Mode: ${generationMode}`)

  lines.push('', 'Error:', String(errorText || '').trim() || '(empty)')

  if (Array.isArray(hints) && hints.length > 0) {
    lines.push('', 'Troubleshooting hints:')
    for (const hint of hints) lines.push(`- ${hint}`)
  }

  return lines.join('\n')
}

export function formatCountLabel(count, singular, plural = `${singular}s`) {
  const value = Number(count) || 0
  return `${value} ${value === 1 ? singular : plural}`
}

export function formatCreditsValue(value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return 'Unknown'
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(numeric)
}

export const COMFY_CREDITS_PER_USD = 211

export function formatUsdValue(value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return 'Unknown'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 3,
  }).format(numeric)
}

export function formatUsdRangeFromCredits(estimatedCredits, multiplier = 1) {
  if (!estimatedCredits || typeof estimatedCredits !== 'object') return 'Unknown'
  const min = Number(estimatedCredits.min)
  const max = Number(estimatedCredits.max)
  if (!Number.isFinite(min) || !Number.isFinite(max)) return 'Unknown'
  const scaledMin = min * Math.max(0, Number(multiplier) || 0)
  const scaledMax = max * Math.max(0, Number(multiplier) || 0)
  const usdMin = scaledMin / COMFY_CREDITS_PER_USD
  const usdMax = scaledMax / COMFY_CREDITS_PER_USD
  if (Math.abs(usdMax - usdMin) < 1e-9) return `~${formatUsdValue(usdMin)}`
  return `~${formatUsdValue(usdMin)}-${formatUsdValue(usdMax)}`
}

export function formatCreditsRange(estimatedCredits, multiplier = 1) {
  if (!estimatedCredits || typeof estimatedCredits !== 'object') return 'Unknown'
  const min = Number(estimatedCredits.min)
  const max = Number(estimatedCredits.max)
  if (!Number.isFinite(min) || !Number.isFinite(max)) return 'Unknown'
  const scaledMin = min * Math.max(0, Number(multiplier) || 0)
  const scaledMax = max * Math.max(0, Number(multiplier) || 0)
  if (Math.abs(scaledMax - scaledMin) < 1e-9) return `${formatCreditsValue(scaledMin)} credits`
  return `${formatCreditsValue(scaledMin)}-${formatCreditsValue(scaledMax)} credits`
}

export function summarizeBlockingDependency(checkResult) {
  const workflowLabel = checkResult?.pack?.displayName
    || getWorkflowDisplayLabel(checkResult?.workflowId)
    || String(checkResult?.workflowId || 'workflow')

  const issues = []
  if ((checkResult?.missingNodes?.length || 0) > 0) {
    issues.push(formatCountLabel(checkResult.missingNodes.length, 'node'))
  }
  if ((checkResult?.missingModels?.length || 0) > 0) {
    issues.push(formatCountLabel(checkResult.missingModels.length, 'model'))
  }
  if (checkResult?.missingAuth) {
    issues.push('API key')
  }
  return `${workflowLabel} (${issues.join(', ') || 'requirements missing'})`
}

export function buildDependencyResultMap(results = []) {
  const byWorkflow = {}
  for (const result of results) {
    const workflow = String(result?.workflowId || '').trim()
    if (!workflow) continue
    byWorkflow[workflow] = result
  }
  return byWorkflow
}

export function getDependencyAggregateStatus(results = []) {
  if (!Array.isArray(results) || results.length === 0) return 'idle'
  if (results.some((result) => result?.hasPack && result?.hasBlockingIssues)) return 'missing'
  if (results.some((result) => result?.status === 'error')) return 'error'
  if (results.some((result) => result?.status === 'partial')) return 'partial'
  if (results.some((result) => result?.status === 'no-pack')) return 'no-pack'
  return 'ready'
}

export function ensureAssetFolderPath(pathSegments = []) {
  const segments = (Array.isArray(pathSegments) ? pathSegments : [])
    .map((segment) => String(segment || '').trim())
    .filter(Boolean)

  if (segments.length === 0) return null

  let parentId = null
  for (const segment of segments) {
    const { folders = [], addFolder } = useAssetsStore.getState()
    if (typeof addFolder !== 'function') return parentId

    const segmentKey = segment.toLowerCase()
    let folder = folders.find((entry) => {
      const entryParentId = entry?.parentId || null
      const entryName = String(entry?.name || '').trim().toLowerCase()
      return entryParentId === parentId && entryName === segmentKey
    })

    if (!folder) {
      folder = addFolder({ name: segment, parentId })
    }

    parentId = folder?.id || parentId
  }

  return parentId
}

export function normalizeProjectHandleKey(handle) {
  if (!handle) return ''
  if (typeof handle === 'string') {
    return handle.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
  }
  return handle
}

export function areProjectHandlesSame(a, b) {
  if (!a || !b) return false
  const keyA = normalizeProjectHandleKey(a)
  const keyB = normalizeProjectHandleKey(b)
  return keyA === keyB
}

export function snapshotGenerationAsset(asset) {
  if (!asset) return null
  return {
    id: asset.id,
    name: asset.name,
    type: asset.type,
    url: asset.url,
    path: asset.path,
    absolutePath: asset.absolutePath,
    isImported: asset.isImported,
    mimeType: asset.mimeType,
  }
}

export function sanitizeProjectOriginForStorage(originProject) {
  if (!originProject) return null
  const path = typeof originProject.path === 'string'
    ? originProject.path
    : (typeof originProject.handle === 'string' ? originProject.handle : null)
  return {
    name: originProject.name || '',
    path,
    handle: path,
    created: originProject.created || null,
  }
}

export function sanitizeAssetSnapshotForStorage(asset) {
  if (!asset) return null
  return {
    id: asset.id || null,
    name: asset.name || '',
    type: asset.type || '',
    path: asset.path || null,
    absolutePath: asset.absolutePath || null,
    url: asset.url && !String(asset.url).startsWith('blob:') ? asset.url : null,
    isImported: Boolean(asset.isImported),
    mimeType: asset.mimeType || '',
  }
}

export function sanitizeGenerationJobForStorage(job) {
  if (!job?.id) return null
  const assetFields = job.sourceAssets?.assetFields && typeof job.sourceAssets.assetFields === 'object'
    ? Object.fromEntries(
      Object.entries(job.sourceAssets.assetFields)
        .map(([key, asset]) => [key, sanitizeAssetSnapshotForStorage(asset)])
        .filter(([, asset]) => Boolean(asset))
    )
    : null
  const sourceAssets = job.sourceAssets && typeof job.sourceAssets === 'object'
    ? {
      input: sanitizeAssetSnapshotForStorage(job.sourceAssets.input),
      reference1: sanitizeAssetSnapshotForStorage(job.sourceAssets.reference1),
      reference2: sanitizeAssetSnapshotForStorage(job.sourceAssets.reference2),
      audio: sanitizeAssetSnapshotForStorage(job.sourceAssets.audio),
      assetFields,
    }
    : null

  return {
    ...job,
    originProject: sanitizeProjectOriginForStorage(job.originProject),
    sourceAssets,
    node: null,
  }
}

export function normalizePersistedGenerationJob(job) {
  if (!job?.id || !RECOVERABLE_JOB_STATUSES.has(job.status)) return null
  const originProject = sanitizeProjectOriginForStorage(job.originProject)
  const hasPromptId = Boolean(job.promptId)
  const status = job.status === 'paused'
    ? 'paused'
    : 'queued'
  const assetFields = job.sourceAssets?.assetFields && typeof job.sourceAssets.assetFields === 'object'
    ? Object.fromEntries(
      Object.entries(job.sourceAssets.assetFields)
        .map(([key, asset]) => [key, sanitizeAssetSnapshotForStorage(asset)])
        .filter(([, asset]) => Boolean(asset))
    )
    : null

  return {
    ...job,
    originProject,
    sourceAssets: job.sourceAssets && typeof job.sourceAssets === 'object'
      ? {
        input: sanitizeAssetSnapshotForStorage(job.sourceAssets.input),
        reference1: sanitizeAssetSnapshotForStorage(job.sourceAssets.reference1),
        reference2: sanitizeAssetSnapshotForStorage(job.sourceAssets.reference2),
        audio: sanitizeAssetSnapshotForStorage(job.sourceAssets.audio),
        assetFields,
      }
      : null,
    status,
    progress: hasPromptId ? Math.max(Number(job.progress) || 0, 45) : 0,
    error: null,
    node: null,
    restoredFromLedger: true,
  }
}

export function loadPersistedGenerationQueue() {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(GENERATION_QUEUE_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map(normalizePersistedGenerationJob)
      .filter(Boolean)
      .slice(-PERSISTED_GENERATION_QUEUE_LIMIT)
  } catch (error) {
    console.error('Failed to load persisted generation queue:', error)
    return []
  }
}

export function ensureProjectDataFolderPath(projectData, pathSegments = []) {
  const segments = (Array.isArray(pathSegments) ? pathSegments : [])
    .map((segment) => String(segment || '').trim())
    .filter(Boolean)

  if (segments.length === 0) {
    return { projectData, folderId: null }
  }

  const existingFolders = Array.isArray(projectData?.folders) ? [...projectData.folders] : []
  const nextFolderCounter = existingFolders.reduce((maxId, folder) => {
    const idNumber = String(folder?.id || '').match(/^folder-(\d+)$/)?.[1]
    return Math.max(maxId, Number(idNumber) || 0)
  }, 0) + 1
  const nextProject = {
    ...(projectData || {}),
    folders: existingFolders,
    folderCounter: Math.max(Number(projectData?.folderCounter) || 1, nextFolderCounter),
  }

  let parentId = null
  for (const segment of segments) {
    const segmentKey = segment.toLowerCase()
    let folder = nextProject.folders.find((entry) => {
      const entryParentId = entry?.parentId || null
      const entryName = String(entry?.name || '').trim().toLowerCase()
      return entryParentId === parentId && entryName === segmentKey
    })

    if (!folder) {
      folder = {
        id: `folder-${nextProject.folderCounter}`,
        name: segment,
        parentId,
        color: null,
        createdAt: new Date().toISOString(),
      }
      nextProject.folders.push(folder)
      nextProject.folderCounter += 1
    }

    parentId = folder?.id || parentId
  }

  return { projectData: nextProject, folderId: parentId }
}

export async function appendAssetToProjectFile(projectHandle, asset, folderPathSegments = []) {
  const projectData = await loadProjectFile(projectHandle)
  if (!projectData) {
    throw new Error('Origin project file is unavailable')
  }

  const { projectData: projectWithFolders, folderId } = ensureProjectDataFolderPath(projectData, folderPathSegments)
  const persistedAsset = {
    ...asset,
    createdAt: asset.createdAt || new Date().toISOString(),
    folderId: asset.folderId ?? folderId,
    url: asset.isImported ? null : asset.url,
    playbackCacheUrl: undefined,
    proxyUrl: undefined,
  }
  const updatedProject = {
    ...projectWithFolders,
    assets: [persistedAsset, ...(Array.isArray(projectWithFolders.assets) ? projectWithFolders.assets : [])],
    modified: new Date().toISOString(),
  }

  await saveProjectFile(projectHandle, updatedProject)
  return persistedAsset
}

export function getDirectorAngleShortToken(angle = '') {
  const normalized = String(angle || '').trim().toLowerCase()
  if (!normalized) return 'ANG'
  if (normalized.includes('over-the-shoulder') || normalized === 'ots') return 'OTS'
  if (normalized.includes('close')) return 'CU'
  if (normalized.includes('medium')) return 'MS'
  if (normalized.includes('wide') || normalized.includes('establish')) return 'WS'
  if (normalized.includes('low')) return 'LOW'
  if (normalized.includes('high')) return 'HIGH'
  if (normalized.includes('pov')) return 'POV'
  if (normalized.includes('track')) return 'TRK'
  if (normalized.includes('handheld')) return 'HAND'
  if (normalized.includes('eye')) return 'EYE'
  return slugifyNameToken(angle, { fallback: 'ANG', maxLength: 6 }).toUpperCase()
}

export function getDirectorWorkflowShortToken(workflowId = '', stage = '') {
  if (stage === 'storyboard') return 'keyframe'
  switch (workflowId) {
    case 'ltx23-i2v':
      return 'ltx23'
    case 'wan22-i2v':
      return 'wan22'
    case 'kling-o3-i2v':
      return 'kling'
    case 'grok-video-i2v':
      return 'grok'
    case 'vidu-q2-i2v':
      return 'vidu'
    case MUSIC_VIDEO_SHOT_WORKFLOW_ID:
      return 'ltx23_audio'
    case CUSTOM_MUSIC_VIDEO_WORKFLOW_ID:
    case CUSTOM_SHORT_FILM_VIDEO_WORKFLOW_ID:
      return 'custom_video'
    case CUSTOM_SHORT_FILM_KEYFRAME_WORKFLOW_ID:
      return 'custom_keyframe'
    case SHORT_FILM_DIALOGUE_VIDEO_WORKFLOW_ID:
      return 'ltx23_dialogue'
    case 'nano-banana-2':
    case 'nano-banana-pro':
      return 'keyframe'
    case 'z-image-turbo':
      return 'keyframe'
    case 'grok-text-to-image':
    case 'grok-image-quality':
      return 'keyframe'
    case 'seedream-5-lite-image-edit':
    case 'image-edit':
    case 'image-edit-model-product':
      return 'keyframe'
    default:
      return slugifyNameToken(workflowId || stage, { fallback: 'gen', maxLength: 12 })
  }
}

export function buildDirectorAssetDisplayName(directorMeta, workflowId = '') {
  if (!directorMeta) return ''
  const sceneNumber = String(directorMeta?.sceneId || '').match(/\d+/)?.[0] || ''
  const shotNumber = String(directorMeta?.shotId || '').match(/\d+/)?.[0] || ''
  const sceneToken = sceneNumber ? `S${sceneNumber.padStart(2, '0')}` : slugifyNameToken(directorMeta?.sceneId, { fallback: 'S', maxLength: 8 }).toUpperCase()
  const shotToken = shotNumber ? `SH${shotNumber.padStart(2, '0')}` : slugifyNameToken(directorMeta?.shotId, { fallback: 'SH', maxLength: 8 }).toUpperCase()
  const angleToken = getDirectorAngleShortToken(directorMeta?.angle)
  const takeToken = `T${Math.max(1, Number(directorMeta?.take) || 1)}`
  const passType = String(directorMeta?.pass?.type || '')
  const passToken = (() => {
    if (!passType || passType === 'master') return ''
    if (passType === 'environmental_broll') return 'env'
    if (passType === 'detail_broll') return 'det'
    if (passType === 'alt_performance') return 'alt'
    return slugifyNameToken(passType, { fallback: '', maxLength: 8 })
  })()
  const workflowToken = getDirectorWorkflowShortToken(directorMeta?.workflowId || workflowId, directorMeta?.stage)

  // Ads (UGC / Business) are single-scene by nature, so drop the scene token and
  // lead with the shot. The shot number lives after "SH" in shotId (e.g. "S1_SH2"
  // -> "2"); the generic first-digit match used above grabs the scene number, which
  // is why every ad shot was coming out as SH01. Music video and short film keep the
  // scene token and their existing behavior untouched.
  if (directorMeta?.mode === 'ad') {
    const adShotNumber = String(directorMeta?.shotId || '').match(/sh(\d+)/i)?.[1] || ''
    const adShotToken = adShotNumber ? `SH${adShotNumber.padStart(2, '0')}` : shotToken
    return [adShotToken, angleToken, takeToken, passToken, workflowToken]
      .filter(Boolean)
      .join('_')
  }

  return [sceneToken, shotToken, angleToken, takeToken, passToken, workflowToken]
    .filter(Boolean)
    .join('_')
}

// Ad-mode (UGC / Business) folder names. The asset already lives under
// Generated/Images or Generated/Videos, so the folder is named after the model
// only — no "Director Mode beta Ad Video (…)" prefix — and with crisp names
// instead of the verbose display labels (e.g. "Seedance 2.0" rather than
// "Seedance 2.0 Reference to Video").
export const AD_MODEL_FOLDER_NAMES = {
  'ltx23-i2v': 'LTX 2.3',
  'wan22-i2v': 'WAN 2.2',
  'seedance2-r2v': 'Seedance 2.0',
  'seedance2-mini-r2v': 'Seedance 2.0 Mini',
  'music-video-shot-ltx23': 'LTX 2.3 Lip Sync',
  'nano-banana-2': 'Nano Banana 2',
  'image-edit-model-product': 'Qwen Image Edit',
  'gpt-image-2-ugc-keyframe': 'GPT Image 2',
  'seedream-5-lite-image-edit': 'Seedream 5.0 Lite',
  'grok-text-to-image': 'Grok Imagine',
  'grok-image-quality': 'Grok Imagine Quality',
  'custom-ad-keyframe': 'Custom Workflow',
}

export function getAdModelFolderName(workflowId = '') {
  const id = String(workflowId || '').trim()
  if (AD_MODEL_FOLDER_NAMES[id]) return AD_MODEL_FOLDER_NAMES[id]
  // Unknown ad model: clean the display label by dropping parenthetical tails.
  const label = String(getWorkflowDisplayLabel(id) || id || 'Workflow')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return label || 'Workflow'
}

export function buildDirectorGeneratedFolderName(directorMeta, workflowId = '', mediaKind = '') {
  // Ad mode (UGC / Business): name the folder after the model only. Music video
  // and short film keep the MVC folder scheme below.
  if (directorMeta?.mode === 'ad') {
    return getAdModelFolderName(String(directorMeta?.workflowId || workflowId || '').trim())
  }
  if (!directorMeta || directorMeta?.mode !== 'music') return ''
  const normalizedWorkflowId = String(directorMeta?.workflowId || workflowId || '').trim()
  if (
    normalizedWorkflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
    || normalizedWorkflowId === CUSTOM_MUSIC_VIDEO_WORKFLOW_ID
  ) {
    return 'MVC Custom Workflow'
  }

  const stage = String(directorMeta?.stage || '').trim()
  if (stage === 'storyboard' || mediaKind === 'image') return 'MVC Keyframes'
  if (stage === 'video' || mediaKind === 'video') return 'MVC Video'
  if (mediaKind === 'audio') return 'MVC Audio'
  return 'MVC'
}

export function clampNumberValue(value, min, max, fallback) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return fallback
  return Math.min(max, Math.max(min, numeric))
}

export function parseAnglesInput(value) {
  if (Array.isArray(value)) {
    return value
      .map((entry) => String(entry || '').trim())
      .filter(Boolean)
      .slice(0, 8)
  }
  return String(value || '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .slice(0, 8)
}

export function summarizeSceneText(value = '', fallback = '') {
  const lines = String(value || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  if (lines.length === 0) return String(fallback || '').trim()

  let candidate = lines[0]
  candidate = candidate.replace(/^(?:scene\s+\d+|sc\s*\d+|#\s*scene|\d+\.)\s*[:\-]?\s*/i, '').trim()
  if (!candidate && lines.length > 1) candidate = lines[1]

  const firstSentence = (candidate || lines[0]).split(/(?<=[.!?])\s+/)[0]
  const compact = String(firstSentence || '').replace(/\s+/g, ' ').trim()
  if (compact.length <= 140) return compact
  return `${compact.slice(0, 137)}...`
}

export function stripFileExtension(value = '') {
  return String(value || '').replace(/\.[^/.]+$/, '')
}

export function slugifyNameToken(value = '', options = {}) {
  const fallback = Object.prototype.hasOwnProperty.call(options, 'fallback')
    ? String(options.fallback || '')
    : 'item'
  const maxLength = Math.max(1, Number(options.maxLength) || 32)
  let normalized = String(value || '').trim()

  try {
    normalized = normalized.normalize('NFKD')
  } catch (_) {
    // Keep original if unicode normalization is unavailable.
  }

  const slug = normalized
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase()

  if (!slug) return fallback
  return slug.slice(0, maxLength)
}

export function buildAdReferenceStyleNotes({
  hasProduct = false,
  hasModel = false,
  productName = '',
  modelName = '',
  brandName = '',
  productDisplayName = '',
  palette = '',
  constraints = '',
  spokespersonRole = '',
  wardrobeNotes = '',
  formatLabel = '',
  platformLabel = '',
  consistency = 'medium',
} = {}) {
  if (!hasProduct && !hasModel && !brandName && !productDisplayName && !palette && !constraints && !spokespersonRole && !wardrobeNotes && !formatLabel && !platformLabel) return ''

  const notes = []
  if (brandName || productDisplayName) {
    notes.push(`Brand/product brief: ${[brandName, productDisplayName].filter(Boolean).join(' — ')}.`)
  }
  if (formatLabel) {
    notes.push(`Ad format: ${formatLabel}.`)
  }
  if (platformLabel) {
    notes.push(`Target platform: ${platformLabel}. Compose for this delivery shape and leave safe negative space for editor-added graphics.`)
  }
  if (palette) {
    notes.push(`Brand color palette: ${palette}. Use these colors consistently in lighting, backgrounds, wardrobe accents, and editor-added graphics.`)
  }
  if (constraints) {
    notes.push(`Required brand-graphic constraints for the editor stage: ${constraints}. Do not invent claims, captions, labels, or added typography inside generated frames.`)
  }
  if (hasProduct) {
    notes.push(
      `Use the product from the reference image${productName ? ` (${productName})` : ''}. Keep packaging shape, brand colors, logo placement, and label details consistent across all shots.`
    )
  }
  if (hasModel) {
    notes.push(
      `Use the same person from the model reference${modelName ? ` (${modelName})` : ''}. Keep facial identity, hairstyle, skin tone, body proportions, and wardrobe consistent in every shot.`
    )
  }
  if (spokespersonRole) {
    notes.push(`Spokesperson/model role: ${spokespersonRole}.`)
  }
  if (wardrobeNotes) {
    notes.push(`Wardrobe/identity notes: ${wardrobeNotes}.`)
  }
  if (hasProduct && hasModel) {
    notes.push('When both appear, keep the product scale natural in hand and preserve believable interaction between model and product.')
  }

  if (consistency === 'strict') {
    notes.push('Consistency mode: strict. Prioritize matching the references over adding stylistic variation.')
    notes.push('Identity lock: this must be the exact same person in every shot and take. No identity drift, no face morphing, no hairstyle changes, and no wardrobe swaps.')
  } else if (consistency === 'soft') {
    notes.push('Consistency mode: soft. Keep identity anchors but allow moderate styling changes between shots.')
  } else {
    notes.push('Consistency mode: medium. Balance identity consistency with natural cinematic variation.')
  }
  notes.push('Keyframe rule: render a single continuous frame per prompt (no split-screen, no collage, no storyboard grids).')

  return notes.join(' ')
}

export const AD_VIDEO_NO_TEXT_GUARD = [
  'Clean natural product footage only.',
  'Preserve the first frame composition, subject identity, product shape, lighting, and camera setup.',
  'Animate only the described subject motion and camera motion.',
].join(' ')

export function buildAdVideoPromptWithNoTextGuard(prompt = '', options = {}) {
  const bannedLinePattern = /(text\s*overlay|overlay\s*text|end\s*card|endcard|typograph|caption|subtitle|lower\s*third|title\s*card|cta|call\s*to\s*action|brand\/product\s*brief|required\s*brand-graphic|target\s*platform|editor-added|editor-native|commercial\s*beat|ad\s*format|safe\s*area)/i
  let cleaned = String(prompt || '')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((part) => part.trim())
    .filter((part) => part && !bannedLinePattern.test(part))
    .join(' ')
  for (const term of options.omitTerms || []) {
    const text = String(term || '').trim()
    if (!text) continue
    cleaned = cleaned.replace(new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '')
  }
  cleaned = cleaned
    .replace(/\b(?:advertisement|commercial|ad)\b/gi, 'product film')
    .replace(/\s{2,}/g, ' ')
    .trim()
  return [cleaned, AD_VIDEO_NO_TEXT_GUARD].filter(Boolean).join(' ')
}

export function stripUgcDialogueQuotes(value = '') {
  return String(value || '').trim().replace(/^["“”]+|["“”]+$/g, '').trim()
}

// Global (cross-project) cache of voice audition clips, keyed by ElevenLabs
// voice name -> base64 data URL. Lives in localStorage so it persists across
// projects and restarts; generated once via the Voiceover step.
export const VOICE_PREVIEW_STORAGE_KEY = 'comfystudio-voice-previews-v1'

export function readVoicePreviewCache() {
  if (typeof localStorage === 'undefined') return {}
  try {
    const parsed = JSON.parse(localStorage.getItem(VOICE_PREVIEW_STORAGE_KEY) || '{}')
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch (_) {
    return {}
  }
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

export function isSilentUgcDialogue(value = '') {
  return /^(?:no\s+spoken\s+line|no\s+spoken\s+dialogue|no\s+dialogue|silent)\b/i.test(stripUgcDialogueQuotes(value))
}

export function extractUgcDialogueFromText(value = '') {
  const text = String(value || '').replace(/\s+/g, ' ').trim()
  if (!text) return ''
  const patterns = [
    /creator\s*dialogue\s*:\s*(.+?)(?=\s+(?:product\s*action|camera\s*mode|keyframe\s*prompt|motion\s*prompt|duration)\s*:|$)/i,
    /dialogue\s+cue\s+for\s+performance\s+timing\s*:\s*["“]([^"”]+)["”]/i,
    /spoken\s+dialogue\s+exactly\s*:\s*["“]([^"”]+)["”]/i,
    /(?:creator|spokesperson)\s+(?:says|speaks|lip-syncs)[^"“]*["“]([^"”]+)["”]/i,
  ]
  for (const pattern of patterns) {
    const match = text.match(pattern)
    const candidate = stripUgcDialogueQuotes(match?.[1] || '')
    if (candidate && !isSilentUgcDialogue(candidate)) return candidate
  }
  return ''
}

export function extractUgcDialogueFromVariant(variant = {}) {
  const direct = stripUgcDialogueQuotes(variant?.dialogue || '')
  if (direct && !isSilentUgcDialogue(direct)) return direct
  const sources = [
    variant?.videoPrompt,
    variant?.prompt,
    variant?.angle,
    variant?.storyboardPrompt,
  ]
  for (const source of sources) {
    const candidate = extractUgcDialogueFromText(source)
    if (candidate) return candidate
  }
  return ''
}

export function removeUgcDialogueFragments(value = '') {
  return String(value || '')
    .replace(/creator\s*dialogue\s*:\s*.+?(?=\s+(?:product\s*action|camera\s*mode|keyframe\s*prompt|motion\s*prompt|duration)\s*:|$)/gi, ' ')
    .replace(/dialogue\s+cue\s+for\s+performance\s+timing\s*:\s*["“][^"”]+["”]\.?/gi, ' ')
    .replace(/spoken\s+dialogue\s+exactly\s*:\s*["“][^"”]+["”]\.?/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

// UGC + LTX 2.3 ONLY. LTX 2.3 is audio-native: it generates the spoken audio
// (and lip motion) from its text prompt, so any sentence-like text in the prompt
// can get VOCALIZED by the creator. The UGC director-script "Scene context:" line
// carries marketing copy — an audience descriptor plus Hook / Core reason to care
// / Proof moment / CTA / Destination — and that copy is prepended to every shot's
// video prompt. The result: the creator says the real line and then keeps talking,
// reading the brief aloud (e.g. the line, then "...A lightweight face lotion that
// makes..."). This strips those marketing fields so LTX speaks only the shot's own
// dialogue line. It KEEPS the visual/identity fields (Product, Setting, Visual
// rules, Creator direction, Tone) and everything after the scene context (product
// action, talent mode, the dialogue cue, the motion beat, camera).
//
// Only ever invoked from the gated UGC-LTX branch in queueYoloVideoVariants, so
// Seedance, WAN 2.2, the music-video creator, short film, the Business creator,
// and keyframes are untouched. Each label match requires a FOLLOWING label (no
// `$` fallback) so a malformed/reordered scene context fails safe — it leaves the
// fragment rather than deleting the rest of the prompt. The quoted dialogue line
// itself is intentionally preserved: audio-native LTX needs it in the prompt to
// speak the line (the pre-existing removeUgcDialogueFragments does not strip a
// script-quoted line, which is what lets LTX say it at all).
export function removeUgcSceneBriefFragments(value = '') {
  return String(value || '')
    // Marketing-copy fields LTX would otherwise speak as extra dialogue.
    .replace(/\b(?:hook|core\s+reason\s+to\s+care|reason\s+to\s+care|proof\s+moment|cta|call\s+to\s+action|destination)\s*:\s*.+?(?=\s+(?:product\s*action|product\s*mode|talent\s*mode|camera\s*mode|camera\s*direction|shot\s*type|keyframe\s*prompt|motion\s*prompt|duration|core\s+reason\s+to\s+care|reason\s+to\s+care|proof\s+moment|cta|call\s+to\s+action|destination|setting|visual\s+rules|creator\s+direction|tone|product)\s*:)/gi, ' ')
    // Audience descriptor that opens the scene context.
    .replace(/\bcreator-style\s+vertical\s+ugc\s+for\s+.+?(?=\s+product\s*:)/gi, 'Creator-style vertical UGC.')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

export function buildAdVideoNegativePrompt(baseNegativePrompt = '') {
  return [
    baseNegativePrompt,
    'text, typography, captions, subtitles, lower thirds, title card, end card text, overlay text, fake text, gibberish text, random letters, unreadable words, watermark, logo overlay, labels, price tag, UI text, handwriting, signage',
  ]
    .map((part) => String(part || '').trim())
    .filter(Boolean)
    .join(', ')
}

export const DIRECTOR_STYLE_NOTE_CONTAMINATION_PATTERNS = Object.freeze([
  /strict continuity:\s*same person identity,\s*same hairstyle,\s*same outfit colors and fit,\s*same coral\/pink sneaker with teal swoosh;\s*no logo\/color\/shape drift\.?/gi,
])

export function sanitizeDirectorStyleNotesInput(value = '') {
  let cleaned = String(value || '')
  for (const pattern of DIRECTOR_STYLE_NOTE_CONTAMINATION_PATTERNS) {
    cleaned = cleaned.replace(pattern, ' ')
  }
  return cleaned.replace(/\s{2,}/g, ' ').trim()
}

export function createYoloPlanSignature(payload = {}) {
  try {
    return JSON.stringify(payload)
  } catch (_) {
    return ''
  }
}

export function formatReferenceConsistencyLabel(consistency = 'medium') {
  if (consistency === 'strict') return 'Strict'
  if (consistency === 'soft') return 'Soft'
  return 'Medium'
}

export function getOwnTextFieldValue(source, key) {
  if (!source || typeof source !== 'object' || !Object.prototype.hasOwnProperty.call(source, key)) {
    return undefined
  }
  return source[key] == null ? '' : String(source[key])
}

export function firstDefinedTextValue(...values) {
  const found = values.find((value) => value !== undefined && value !== null)
  return found == null ? '' : String(found)
}

export function normalizeShotForScene(sceneId, shot, shotIndex, fallback = {}, options = {}) {
  const minDurationSeconds = Math.max(0.1, Number(options.minDurationSeconds) || 2)
  const maxDurationSeconds = Math.max(minDurationSeconds, Number(options.maxDurationSeconds) || 5)
  const fallbackAngles = parseAnglesInput(fallback?.angles || ['Medium shot'])
  const parsedAngles = parseAnglesInput(shot?.angles)
  // Preserve free-text fields exactly while editing. Prompt builders trim at queue time.
  const fallbackBeat = firstDefinedTextValue(
    getOwnTextFieldValue(fallback, 'videoBeat'),
    getOwnTextFieldValue(fallback, 'imageBeat'),
    getOwnTextFieldValue(fallback, 'beat')
  )
  const imageBeat = firstDefinedTextValue(
    getOwnTextFieldValue(shot, 'imageBeat'),
    getOwnTextFieldValue(shot, 'beat'),
    getOwnTextFieldValue(fallback, 'imageBeat'),
    getOwnTextFieldValue(fallback, 'beat')
  )
  const videoBeat = firstDefinedTextValue(
    getOwnTextFieldValue(shot, 'videoBeat'),
    getOwnTextFieldValue(shot, 'beat'),
    getOwnTextFieldValue(fallback, 'videoBeat'),
    fallbackBeat
  )
  const shotType = String(shot?.shotType || fallback?.shotType || '').trim()
  const cameraDirection = firstDefinedTextValue(
    getOwnTextFieldValue(shot, 'cameraDirection'),
    getOwnTextFieldValue(fallback, 'cameraDirection')
  )
  const duration = clampNumberValue(
    shot?.durationSeconds,
    minDurationSeconds,
    maxDurationSeconds,
    clampNumberValue(fallback?.durationSeconds, minDurationSeconds, maxDurationSeconds, 3)
  )
  const takes = clampNumberValue(
    shot?.takesPerAngle,
    1,
    4,
    clampNumberValue(fallback?.takesPerAngle, 1, 4, 1)
  )

  return {
    // Preserve unknown keys first (music-video payload like musicShotType,
    // audioStart, length, shotPrompt, referenceImagePrompt lives here).
    // Known keys below override so the normalizer stays authoritative for
    // pipeline-critical fields.
    ...(shot && typeof shot === 'object' ? shot : {}),
    id: `${sceneId}_SH${shotIndex + 1}`,
    index: shotIndex + 1,
    beat: videoBeat, // Legacy alias retained for old persisted plans.
    imageBeat,
    videoBeat,
    shotType,
    cameraDirection,
    durationSeconds: Number(duration.toFixed(2)),
    takesPerAngle: Math.round(takes),
    angles: parsedAngles.length > 0 ? parsedAngles : (fallbackAngles.length > 0 ? fallbackAngles : ['Medium shot']),
    cameraPresetId: String(shot?.cameraPresetId || fallback?.cameraPresetId || 'auto'),
  }
}

export function resolveCameraPresetAngles(presetId, targetCount = 2) {
  const preset = YOLO_CAMERA_PRESET_OPTIONS.find((option) => option.id === presetId)
  const preferred = Array.isArray(preset?.angles) ? preset.angles : []
  const fallbackPool = ['Medium shot', 'Wide shot', 'Close-up', 'Eye level', 'Low angle', 'High angle', 'POV', 'Tracking shot']
  const count = Math.max(1, Math.min(8, Number(targetCount) || preferred.length || 1))
  return Array.from({ length: count }, (_, index) => preferred[index] || fallbackPool[index % fallbackPool.length])
}

export function normalizePersistedYoloPlan(rawPlan = []) {
  if (!Array.isArray(rawPlan)) return []
  return rawPlan.map((scene, sceneIndex) => {
    const sceneId = String(scene?.id || `S${sceneIndex + 1}`)
    const shots = Array.isArray(scene?.shots) ? scene.shots : []
    return {
      ...scene,
      id: sceneId,
      index: Number(scene?.index) || (sceneIndex + 1),
      shots: shots.map((shot, shotIndex) => normalizeShotForScene(sceneId, shot, shotIndex, shot)),
    }
  })
}

export const GENERATE_WORKSPACE_LEGACY_STORAGE_KEY = 'generate-workspace-state'
export const GENERATE_WORKSPACE_PROJECT_STORAGE_PREFIX = 'generate-workspace-state:project:'

export function migrateGenerateWorkspaceState(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const migrated = { ...value }
  if (migrated.workflowId === 'nano-banana-pro') {
    migrated.workflowId = 'nano-banana-2'
  }
  if (migrated.workflowId === 'ltx2-t2v' || migrated.workflowId === 'ltx2-i2v') {
    migrated.workflowId = 'wan22-i2v'
  }
  if (migrated.yoloVideoWorkflowTarget === 'ltx2-i2v' || migrated.yoloVideoWorkflowTarget === 'both') {
    migrated.yoloVideoWorkflowTarget = 'wan22-i2v'
  }
  return migrated
}

export function getGenerateWorkspaceProjectScope(projectHandle, project) {
  if (typeof projectHandle === 'string' && projectHandle.trim()) {
    return `path:${projectHandle.trim()}`
  }
  if (project?.created) return `created:${project.created}`
  if (project?.name) return `name:${project.name}`
  return ''
}

export function getGenerateWorkspaceProjectStorageKey(projectScope) {
  return projectScope ? `${GENERATE_WORKSPACE_PROJECT_STORAGE_PREFIX}${projectScope}` : ''
}

export function getProjectAssetIdSet(project) {
  return new Set((Array.isArray(project?.assets) ? project.assets : [])
    .map((asset) => String(asset?.id || '').trim())
    .filter(Boolean))
}

export function collectGenerateWorkspaceAssetIds(state) {
  const ids = [
    state?.selectedAssetId,
    state?.selectedAudioAssetId,
    state?.referenceAssetId1,
    state?.referenceAssetId2,
    state?.yoloAdProductAssetId,
    state?.yoloAdModelAssetId,
    state?.yoloAdVoiceoverAssetId,
    state?.yoloMusicAudioAssetId,
    state?.yoloMusicArtistAssetId,
  ]
  Object.values(state?.selectedAssetFieldIds || {}).forEach((assetId) => ids.push(assetId))
  ;(Array.isArray(state?.yoloMusicCast) ? state.yoloMusicCast : []).forEach((entry) => ids.push(entry?.assetId))
  return ids.map((id) => String(id || '').trim()).filter(Boolean)
}

export function legacyGenerateStateMatchesProject(state, project) {
  const assetIds = collectGenerateWorkspaceAssetIds(state)
  if (assetIds.length === 0) return false
  const projectAssetIds = getProjectAssetIdSet(project)
  if (projectAssetIds.size === 0) return false
  return assetIds.every((assetId) => projectAssetIds.has(assetId))
}

export function readGenerateWorkspaceStorage(storageKey) {
  if (!storageKey || typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(storageKey)
    return raw ? migrateGenerateWorkspaceState(JSON.parse(raw)) : null
  } catch (error) {
    console.error('Failed to load persisted Generate workspace state:', error)
    return null
  }
}

export function loadPersistedGenerateWorkspaceState(project, projectHandle) {
  if (project && Object.prototype.hasOwnProperty.call(project, 'generateWorkspace')) {
    return migrateGenerateWorkspaceState(project.generateWorkspace)
  }

  const projectStorageKey = getGenerateWorkspaceProjectStorageKey(
    getGenerateWorkspaceProjectScope(projectHandle, project)
  )
  const projectState = readGenerateWorkspaceStorage(projectStorageKey)
  if (projectState) return projectState

  const legacyState = readGenerateWorkspaceStorage(GENERATE_WORKSPACE_LEGACY_STORAGE_KEY)
  return legacyGenerateStateMatchesProject(legacyState, project) ? legacyState : null
}


// ============================================
// Helper: Extract frame from video as File
// ============================================
export async function extractFrameAsFile(videoUrl, time, filename = 'frame.png') {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.crossOrigin = 'anonymous'
    video.muted = true
    video.preload = 'auto'
    video.src = videoUrl

    video.onloadedmetadata = () => {
      video.currentTime = Math.min(time, video.duration - 0.01)
    }

    video.onseeked = () => {
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      canvas.getContext('2d').drawImage(video, 0, 0)
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(new File([blob], filename, { type: 'image/png' }))
        } else {
          reject(new Error('Failed to extract frame'))
        }
      }, 'image/png')
    }

    video.onerror = () => reject(new Error('Failed to load video for frame extraction'))
  })
}

