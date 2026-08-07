import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import {
  Sparkles, Video, Image as ImageIcon, Music, RefreshCw, Loader2,
  ChevronLeft, ChevronRight, Play, Pause, Upload, X, Film, Search,
  FolderOpen, Wand2, Volume2, Mic, Clock, Settings, Terminal, ChevronDown, ChevronUp, PenLine, KeyRound,
  Copy,
} from 'lucide-react'
import { jsPDF } from 'jspdf'
import ImageAnnotationModal from './ImageAnnotationModal'
import ConfirmDialog from './ConfirmDialog'
import ApiKeyDialog from './ApiKeyDialog'
import AdEasyMode from './generate/AdEasyMode'
import BusinessAdCreator from './generate/BusinessAdCreator'
import UGCAdCreator from './generate/UGCAdCreator'
import MusicVideoEasyMode from './generate/MusicVideoEasyMode'
import ShortFilmEasyMode from './generate/ShortFilmEasyMode'
import WorkflowBrowser from './generate/WorkflowBrowser'
import WorkflowDetail from './generate/WorkflowDetail'
import TemplateDetail from './generate/TemplateDetail'
import {
  IMPORTED_WORKFLOWS_CHANGED_EVENT,
  IMPORTED_WORKFLOW_ID_PREFIX,
  getImportedManifestById,
  getImportedManifestByWorkflowId,
  getImportedManifests,
  getImportedWorkflowEntry,
  isImportedWorkflowId,
  loadImportedWorkflowsFromDisk,
} from '../config/importedWorkflowRegistry'
import { applyImportedWorkflowBindings } from '../services/importedWorkflowBindings'
import { fetchComfyTemplateCatalog } from '../services/comfyTemplateCatalog'
import { importComfyTemplate, reimportImportedWorkflow } from '../services/templateImporter'
import { COMFY_PARTNER_KEY_CHANGED_EVENT } from '../services/comfyPartnerAuth'
import useComfyUI from '../hooks/useComfyUI'
import useAssetsStore from '../stores/assetsStore'
import useProjectStore from '../stores/projectStore'
import useTimelineStore from '../stores/timelineStore'
import useGenerationMonitorStore from '../stores/generationMonitorStore'
import { useFrameForAIStore } from '../stores/frameForAIStore'
import { useShortFilmStore } from '../stores/shortFilmStore'
import { registerShortFilmHandlers } from '../services/shortFilmDirectorBridge'
import { BUILTIN_WORKFLOW_PATHS } from '../config/workflowRegistry'
import { comfyui, validateCustomKeyframeWorkflow, validateCustomVideoWorkflow } from '../services/comfyui'
import { convertCustomLibraryWorkflowToApi } from '../services/customWorkflowLibrary'
import { markPromptHandledByApp } from '../services/comfyPromptGuard'
import {
  GENERATION_COMPLETION_SOUND_CHANGED_EVENT,
  getGenerationCompletionSoundSettings,
  playGenerationCompletionSound,
} from '../services/generationCompletionSoundSettings'
import {
  getProjectFileUrl,
  importAsset,
  isElectron,
  loadProject as loadProjectFile,
  saveProject as saveProjectFile,
} from '../services/fileSystem'
import { enqueuePlaybackTranscode } from '../services/playbackCache'
import { enqueueProxyTranscode, isProxyPlaybackEnabled } from '../services/proxyCache'
import { formatCaptionCuesAsSrt, transcribeAsset } from '../services/captionTranscription'
import {
  buildYoloPlanFromScript,
  flattenYoloPlanVariants,
  parseStructuredDirectorScript,
} from '../utils/yoloPlanning'
import { checkWorkflowDependencies, buildMissingDependencyClipboardText } from '../services/workflowDependencies'
import { openApiWorkflowInComfyUi, openBundledWorkflowInComfyUi } from '../services/workflowSetupManager'
import { useWorkflowSetupFlow } from '../hooks/useWorkflowSetupFlow'
import {
  getComfyLauncherSnapshot,
  isComfyLauncherAvailable,
  restartComfyLauncher,
  startComfyLauncher,
  subscribeComfyLauncherState,
  waitForComfyLauncherState,
} from '../services/comfyLauncher'
import {
  GENERATE_WORKFLOW_CATALOG,
  getWorkflowManifestByWorkflowId,
} from '../config/generateWorkflowCatalog'
import {
  ACTIVE_JOB_STATUSES,
  CATEGORY_ORDER,
  CUSTOM_AD_KEYFRAME_WORKFLOW_ID,
  CUSTOM_GENERATE_IMAGE_WORKFLOW_ID,
  CUSTOM_GENERATE_VIDEO_WORKFLOW_ID,
  CUSTOM_MUSIC_BROLL_FALLBACK_WORKFLOW_ID,
  CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID,
  CUSTOM_MUSIC_VIDEO_WORKFLOW_ID,
  DIRECTOR_MODE_BETA_LABEL,
  GENERATED_ASSET_FOLDERS,
  GPT_IMAGE_2_UGC_KEYFRAME_WORKFLOW_ID,
  HARDWARE_TIERS,
  NON_TERMINAL_JOB_STATUSES,
  SHOT_CATEGORIES,
  SEEDANCE_UGC_VIDEO_WORKFLOW_ID,
  WORKFLOWS,
  YOLO_AD_CAMERA_CHIP_OPTIONS,
  YOLO_AD_COMMERCIAL_BEAT_OPTIONS,
  YOLO_AD_ENERGY_OPTIONS,
  YOLO_AD_FORMAT_PRESETS,
  YOLO_AD_LOCAL_VIDEO_WORKFLOW_OPTIONS,
  YOLO_AD_PLATFORM_PRESETS,
  YOLO_AD_PROFILES,
  YOLO_AD_PROFILE_RUNTIME_OPTIONS,
  YOLO_AD_PRODUCT_VIEW_OPTIONS,
  YOLO_AD_REFERENCE_CONSISTENCY_OPTIONS,
  YOLO_AD_TALENT_MODE_OPTIONS,
  YOLO_CAMERA_PRESET_OPTIONS,
  YOLO_MUSIC_KEYFRAME_WORKFLOW_OPTIONS,
  YOLO_MUSIC_VIDEO_WORKFLOW_OPTIONS,
  YOLO_MUSIC_PROFILES,
  YOLO_QUEUE_CONFIRM_THRESHOLD,
  formatWorkflowHardwareRuntime,
  formatWorkflowTierSummary,
  getVideoDurationPresets,
  getWorkflowDisplayLabel,
  getWorkflowHardwareInfo,
  getWorkflowTierMeta,
  usesReferenceSlotKeyframeWorkflow,
} from '../config/generateWorkspaceConfig'
import {
  MUSIC_VIDEO_AUDIO_KIND_OPTIONS,
  MUSIC_VIDEO_CAMERA_MOVE_OPTIONS,
  MUSIC_VIDEO_CAST_ROLE_OPTIONS,
  MUSIC_VIDEO_ENERGY_OPTIONS,
  MUSIC_VIDEO_PERFORMANCE_MODE_OPTIONS,
  MUSIC_VIDEO_SCRIPT_TEMPLATE,
  MUSIC_VIDEO_SHOT_DEFAULTS,
  MUSIC_VIDEO_SHOT_WORKFLOW_ID,
  MUSIC_VIDEO_SHOT_SIZE_OPTIONS,
  MUSIC_VIDEO_STYLE_CARD_OPTIONS,
  VOCAL_EXTRACT_WORKFLOW_ID,
  clampMusicVideoShotLength,
  computeCoverageGaps,
  detectTimedLyricsFormat,
  estimateLyricLineStartSeconds,
  findLyricLineIndex,
  findTimedLyricLineByText,
  formatSecondsAsMMSS,
  getMusicVideoAudioKindOption,
  getMusicVideoShotTypeOption,
  normalizeCastSlug,
  normalizeMusicVideoShot,
  parseLyricLines,
  parseLyricsWithTags,
  parseTimedLyrics,
  parseTimeSpecToSeconds,
  resolveCastMembersFromNameList,
  resolveMusicVideoShotTypeFromText,
  splitCastNameList,
} from '../config/musicVideoShotConfig'
import { TOPAZ_VIDEO_UPSCALE_WORKFLOW_ID } from '../config/topazVideoUpscaleConfig'
import {
  buildShortFilmVideoPrompt,
  CUSTOM_SHORT_FILM_KEYFRAME_WORKFLOW_ID,
  CUSTOM_SHORT_FILM_VIDEO_WORKFLOW_ID,
  ELEVENLABS_TTS_WORKFLOW_ID,
  SHORT_FILM_DIALOGUE_VIDEO_WORKFLOW_ID,
  SHORT_FILM_KEYFRAME_WORKFLOW_OPTIONS,
  SHORT_FILM_VIDEO_WORKFLOW_ID,
  SHORT_FILM_VIDEO_WORKFLOW_OPTIONS,
  SHORT_FILM_TIMELINE_ASSEMBLY_MODE,
  SHORT_FILM_PICTURE_TRACK_NAME,
  SHORT_FILM_NARRATION_TRACK_NAME,
  SHORT_FILM_SFX_TRACK_NAME,
  getShortFilmVoTrackName,
} from '../config/shortFilmConfig'

import { AD_TIMELINE_ASSEMBLY_MODE, buildGeneratedEditTimelineName, buildMusicVideoLLMPrompt, buildMusicVideoNegativePrompt, buildMusicVideoPlanFromScript, buildSrtFromProvidedLyricsAndAsrTiming, deriveAltScriptLabel, ensureGeneratedEditTimeline, getAdVideoVariantWorkflowKey, getMusicVideoPassBadge, getMusicVideoPassDisplayName, getMusicVideoTimelineCoverageLabel, getMusicVideoTimelineTrackName, getMusicVideoVariantWorkflowKey, getPlainMusicLyricLines, hasMusicVideoCoverageSectionHeaders, makeAltScriptId, MUSIC_VIDEO_TIMELINE_ASSEMBLY_MODE, normalizeMusicVideoCoverageTrackKey } from '../services/musicVideoPlanning'
import { appendAssetToProjectFile, extractFrameAsFile, areProjectHandlesSame, blobToDataUrl, buildAdReferenceStyleNotes, buildAdVideoNegativePrompt, buildAdVideoPromptWithNoTextGuard, buildDependencyResultMap, buildDirectorAssetDisplayName, buildDirectorGeneratedFolderName, buildGenerationErrorClipboardText, buildGenerationErrorTroubleshootingHints, clampNumberValue, COMFYSTUDIO_BRIDGE_SOURCE, copyTextToClipboard, createYoloPlanSignature, DIRECTOR_SCRIPT_TEMPLATE, DIRECTOR_SUBTABS, DIRECTOR_VIDEO_FPS_OPTIONS, EMPTY_CUSTOM_KEYFRAME_WORKFLOW, ensureAssetFolderPath, extractUgcDialogueFromVariant, formatCreditsRange, formatReferenceConsistencyLabel, formatUsdRangeFromCredits, GENERATION_QUEUE_STORAGE_KEY, getDependencyAggregateStatus, getGenerateWorkspaceProjectScope, getGenerateWorkspaceProjectStorageKey, IMAGE_RESOLUTION_PRESET_GROUPS, isSilentUgcDialogue, isSingleVideoWorkflowId, loadPersistedGenerateWorkspaceState, loadPersistedGenerationQueue, normalizeComfyStudioBridgeStatus, normalizeCustomKeyframeWorkflow, normalizePersistedYoloPlan, normalizeShotForScene, PERSISTED_GENERATION_QUEUE_LIMIT, readVoicePreviewCache, RECOVERABLE_JOB_STATUSES, removeUgcDialogueFragments, removeUgcSceneBriefFragments, resolveCameraPresetAngles, resolveComfyTemplateFromCatalog, sanitizeDirectorStyleNotesInput, sanitizeGenerationJobForStorage, slugifyNameToken, snapshotGenerationAsset, STORYBOARD_REFERENCE_WORKFLOW_IDS, stripFileExtension, summarizeBlockingDependency, summarizeSceneText, VOICE_PREVIEW_STORAGE_KEY, WORKFLOW_RUNTIME_GROUPS, YOLO_AD_STAGE_TIER_OPTIONS } from './generate/generateWorkspaceHelpers'
import AssetInputBrowser from './generate/AssetInputBrowser'
import { createGenerationJobRunner } from '../services/generationJobRunner'
import DirectorManualWorkspace from './generate/DirectorManualWorkspace'
import GenerationSidePanel from './generate/GenerationSidePanel'

const MUSIC_VIDEO_AGENT_PHASES = new Set([
  'intake',
  'song',
  'artist',
  'creative_direction',
  'director_plan',
  'keyframes',
  'videos',
  'edit',
  'review',
  'complete',
])

function normalizeMusicVideoAgentSession(value = {}) {
  const source = value && typeof value === 'object' ? value : {}
  const phase = MUSIC_VIDEO_AGENT_PHASES.has(String(source.phase || '').trim())
    ? String(source.phase).trim()
    : 'intake'
  const normalizeTextList = (items, maxItems = 50) => (
    Array.isArray(items)
      ? items.map((item) => String(item || '').trim()).filter(Boolean).slice(0, maxItems)
      : []
  )
  return {
    phase,
    title: String(source.title || '').trim().slice(0, 120),
    goal: String(source.goal || '').trim().slice(0, 1000),
    summary: String(source.summary || '').trim().slice(0, 4000),
    nextQuestion: String(source.nextQuestion || '').trim().slice(0, 1000),
    decisions: normalizeTextList(source.decisions),
    approvals: normalizeTextList(source.approvals),
    notes: normalizeTextList(source.notes, 100),
    updatedAt: Number(source.updatedAt) || 0,
  }
}

function buildPromptOnlyBrollFallbackPrompt(variant = {}) {
  const sourcePrompt = String(
    variant?.keyframePrompt
      || variant?.storyboardPrompt
      || variant?.prompt
      || ''
  ).trim()
  const exclusionPattern = /\b(?:collage|split[- ]screen|multiple panels?|diptych|triptych|storyboard grid|comic panels?|before\/after|montage|performer singing|on-screen text|captions?|subtitles?|labels?|watermarks?|random letters?|fake typography|overlay words?|end-card words?|adjacent shots?)\b/i
  const cleanedPrompt = sourcePrompt
    .split(/(?<=[.!?])\s+|\n+/)
    .map((part) => part.trim())
    .filter((part) => part && !exclusionPattern.test(part))
    .join(' ')
    .replace(/^Single cinematic keyframe still for\s+\S+\s+\S+\.\s*/i, '')
    .replace(/^Use this full keyframe prompt:\s*/i, '')
    .replace(/\bCamera setup:\s*/gi, 'Viewpoint: ')
    .trim()
  const framing = String(variant?.angle || '').trim()

  return [
    cleanedPrompt,
    framing ? `${framing} composition.` : '',
    'Full-frame cinematic photograph with one uninterrupted camera view, cohesive lighting, natural depth, and a clearly defined focal point.',
  ].filter(Boolean).join(' ')
}

// ============================================
// Main GenerateWorkspace Component
// ============================================
function GenerateWorkspace({ onOpenWorkflowSetup = null }) {
  const {
    currentProjectHandle,
    currentProject,
    saveProject,
    setGenerateWorkspaceState,
  } = useProjectStore()
  const generateWorkspaceProjectScope = useMemo(() => (
    getGenerateWorkspaceProjectScope(currentProjectHandle, currentProject)
  ), [currentProject?.created, currentProject?.name, currentProjectHandle])
  // Keep the short-film store hydrated for this project even before the wizard
  // opens, so agent surfaces and the easy mode read the same per-project draft.
  useEffect(() => {
    useShortFilmStore.getState().setScope(generateWorkspaceProjectScope)
  }, [generateWorkspaceProjectScope])
  const generateWorkspaceProjectStorageKey = useMemo(() => (
    getGenerateWorkspaceProjectStorageKey(generateWorkspaceProjectScope)
  ), [generateWorkspaceProjectScope])
  const persistedState = useMemo(() => (
    loadPersistedGenerateWorkspaceState(currentProject, currentProjectHandle)
  ), [currentProject?.created, currentProject?.name, currentProjectHandle])

  // UI mode
  const [generationMode, setGenerationMode] = useState(persistedState?.generationMode || 'single')

  // Category + workflow selection
  const [category, setCategory] = useState(persistedState?.category || 'video')
  const [workflowId, setWorkflowId] = useState(persistedState?.workflowId || 'wan22-i2v')
  const [selectedWorkflowManifestId, setSelectedWorkflowManifestId] = useState(persistedState?.selectedWorkflowManifestId || persistedState?.workflowId || 'wan22-i2v')
  const [workflowRoute, setWorkflowRoute] = useState(() => {
    // Manifests keep data-level local/cloud routes; the browser shows both
    // under the single "Featured" tab.
    const manifestRoute = getWorkflowManifestByWorkflowId(persistedState?.workflowId || 'wan22-i2v')?.route || 'local'
    return manifestRoute === 'local' || manifestRoute === 'cloud' ? 'featured' : manifestRoute
  })
  const [workflowDetailOpen, setWorkflowDetailOpen] = useState(false)
  const [selectedComfyTemplate, setSelectedComfyTemplate] = useState(null)
  const [importedWorkflowsVersion, setImportedWorkflowsVersion] = useState(0)
  const [latestWorkflowPreview, setLatestWorkflowPreview] = useState(null)

  // Input asset (store ID, will resolve to object)
  const [selectedAssetId, setSelectedAssetId] = useState(persistedState?.selectedAssetId || null)
  const [selectedAsset, setSelectedAsset] = useState(null)
  const [selectedAudioAssetId, setSelectedAudioAssetId] = useState(persistedState?.selectedAudioAssetId || null)
  const [selectedAudioAsset, setSelectedAudioAsset] = useState(null)
  const [selectedAssetFieldIds, setSelectedAssetFieldIds] = useState(
    persistedState?.selectedAssetFieldIds && typeof persistedState.selectedAssetFieldIds === 'object'
      ? persistedState.selectedAssetFieldIds
      : {}
  )
  const [selectedAssetFields, setSelectedAssetFields] = useState({})
  const [templateParameterValues, setTemplateParameterValues] = useState(
    persistedState?.templateParameterValues && typeof persistedState.templateParameterValues === 'object'
      ? persistedState.templateParameterValues
      : {}
  )
  const [activeAssetSlotId, setActiveAssetSlotId] = useState(persistedState?.activeAssetSlotId || 'asset')
  const [frameTime, setFrameTime] = useState(persistedState?.frameTime || 0)

  // Common generation state
  const [prompt, setPrompt] = useState(persistedState?.prompt || '')
  const [negativePrompt, setNegativePrompt] = useState(persistedState?.negativePrompt || 'blurry, low quality, watermark')
  const [seed, setSeed] = useState(persistedState?.seed || Math.floor(Math.random() * 1000000))
  const [selectedTags, setSelectedTags] = useState(persistedState?.selectedTags || [])

  // Video settings
  const [duration, setDuration] = useState(persistedState?.duration || 5)
  const [resolution, setResolution] = useState(persistedState?.resolution || { width: 1280, height: 720 })
  const [imageResolution, setImageResolution] = useState(persistedState?.imageResolution || { width: 1280, height: 720 })
  const [fps, setFps] = useState(persistedState?.fps || 24)
  const [interpolationMultiplier, setInterpolationMultiplier] = useState(persistedState?.interpolationMultiplier || 4)
  const [enableFpsMultiplier, setEnableFpsMultiplier] = useState(persistedState?.enableFpsMultiplier || false)
  const [wanQualityPreset, setWanQualityPreset] = useState(persistedState?.wanQualityPreset || 'balanced')

  // Image edit settings
  const [editSteps, setEditSteps] = useState(persistedState?.editSteps || 40)
  const [editCfg, setEditCfg] = useState(persistedState?.editCfg || 4)
  const [referenceAssetId1, setReferenceAssetId1] = useState(persistedState?.referenceAssetId1 ?? null)
  const [referenceAssetId2, setReferenceAssetId2] = useState(persistedState?.referenceAssetId2 ?? null)
  const [annotationModalOpen, setAnnotationModalOpen] = useState(false)
  const [annotationInitialUrl, setAnnotationInitialUrl] = useState(null)
  const [annotationPreparing, setAnnotationPreparing] = useState(false)
  const annotationBlobUrlRef = useRef(null)

  // Music settings
  const [musicTags, setMusicTags] = useState(persistedState?.musicTags || '')
  const [lyrics, setLyrics] = useState(persistedState?.lyrics || '')
  const [musicDuration, setMusicDuration] = useState(persistedState?.musicDuration || 30)
  const [bpm, setBpm] = useState(persistedState?.bpm || 120)
  const [keyscale, setKeyscale] = useState(persistedState?.keyscale || 'C major')

  // Director mode state
  const [yoloCreationType, setYoloCreationType] = useState(persistedState?.yoloCreationType || 'ad')
  const [directorSubTab, setDirectorSubTab] = useState('setup')
  const [yoloScript, setYoloScript] = useState(persistedState?.yoloScript || '')
  const [directorFormatExpanded, setDirectorFormatExpanded] = useState(false)
  // Expanded state for the alt-pass shot breakdown list. Toggled per-user;
  // not persisted (these panels should collapse between sessions to keep the
  // textarea as the primary focus).
  const [altPassBreakdownExpanded, setAltPassBreakdownExpanded] = useState(false)
  const [yoloStyleNotes, setYoloStyleNotes] = useState('')
  const [yoloAdProductAssetId, setYoloAdProductAssetId] = useState(persistedState?.yoloAdProductAssetId ?? null)
  const [yoloAdModelAssetId, setYoloAdModelAssetId] = useState(persistedState?.yoloAdModelAssetId ?? null)
  const [yoloAdVoiceoverAssetId, setYoloAdVoiceoverAssetId] = useState(persistedState?.yoloAdVoiceoverAssetId ?? null)
  const [yoloAdProductName, setYoloAdProductName] = useState(persistedState?.yoloAdProductName || '')
  const [yoloAdBrandName, setYoloAdBrandName] = useState(persistedState?.yoloAdBrandName || '')
  const [yoloAdColorPalette, setYoloAdColorPalette] = useState(persistedState?.yoloAdColorPalette || '')
  const [yoloAdLogoConstraints, setYoloAdLogoConstraints] = useState(persistedState?.yoloAdLogoConstraints || '')
  const [yoloAdSpokespersonRole, setYoloAdSpokespersonRole] = useState(persistedState?.yoloAdSpokespersonRole || '')
  const [yoloAdWardrobeNotes, setYoloAdWardrobeNotes] = useState(persistedState?.yoloAdWardrobeNotes || '')
  const [yoloAdFormatPreset, setYoloAdFormatPreset] = useState(persistedState?.yoloAdFormatPreset || YOLO_AD_FORMAT_PRESETS[0]?.id || 'product_demo')
  const [yoloAdPlatformPreset, setYoloAdPlatformPreset] = useState(persistedState?.yoloAdPlatformPreset || YOLO_AD_PLATFORM_PRESETS[0]?.id || 'landscape_16x9')
  const [yoloAdLocalVideoWorkflowId, setYoloAdLocalVideoWorkflowId] = useState(() => {
    const saved = String(persistedState?.yoloAdLocalVideoWorkflowId || '').trim()
    return YOLO_AD_LOCAL_VIDEO_WORKFLOW_OPTIONS.some((option) => option.id === saved)
      ? saved
      : 'ltx23-i2v'
  })
  const [yoloAdConsistency, setYoloAdConsistency] = useState(persistedState?.yoloAdConsistency || 'medium')
  const [yoloTargetDuration, setYoloTargetDuration] = useState(persistedState?.yoloTargetDuration || 30)
  const [yoloShotsPerScene, setYoloShotsPerScene] = useState(persistedState?.yoloShotsPerScene || 3)
  const [yoloAnglesPerShot, setYoloAnglesPerShot] = useState(persistedState?.yoloAnglesPerShot || 2)
  const [yoloTakesPerAngle, setYoloTakesPerAngle] = useState(persistedState?.yoloTakesPerAngle || 1)
  const [yoloPlanSignature, setYoloPlanSignature] = useState(persistedState?.yoloPlanSignature || '')
  const [yoloVideoFps, setYoloVideoFps] = useState(() => {
    const parsed = Number(persistedState?.yoloVideoFps)
    return DIRECTOR_VIDEO_FPS_OPTIONS.includes(parsed) ? parsed : 24
  })
  const [yoloAdStoryboardSource, setYoloAdStoryboardSource] = useState(() => {
    const saved = String(persistedState?.yoloAdStoryboardSource || '').trim().toLowerCase()
    if (saved === 'local' || saved === 'cloud') return saved
    const legacyOverride = String(persistedState?.yoloAdStoryboardRuntimeOverride || '').trim().toLowerCase()
    if (legacyOverride === 'local' || legacyOverride === 'cloud') return legacyOverride
    return persistedState?.yoloAdProfileRuntime === 'cloud' ? 'cloud' : 'local'
  })
  const [yoloAdVideoSource, setYoloAdVideoSource] = useState(() => {
    const saved = String(persistedState?.yoloAdVideoSource || '').trim().toLowerCase()
    if (saved === 'local' || saved === 'cloud') return saved
    const legacyOverride = String(persistedState?.yoloAdVideoRuntimeOverride || '').trim().toLowerCase()
    if (legacyOverride === 'local' || legacyOverride === 'cloud') return legacyOverride
    return persistedState?.yoloAdProfileRuntime === 'cloud' ? 'cloud' : 'local'
  })
  const [yoloAdStoryboardTier, setYoloAdStoryboardTier] = useState(() => {
    const saved = String(persistedState?.yoloAdStoryboardTier || '').trim().toLowerCase()
    if (saved === 'low' || saved === 'quality') return saved
    if (saved === 'draft') return 'low'
    if (saved === 'balanced' || saved === 'premium') return 'quality'
    const legacyProfile = String(persistedState?.yoloQualityProfile || '').trim().toLowerCase()
    if (legacyProfile === 'draft') return 'low'
    if (legacyProfile === 'balanced' || legacyProfile === 'premium') return 'quality'
    return 'low'
  })
  const [yoloAdVideoTier, setYoloAdVideoTier] = useState(() => {
    const saved = String(persistedState?.yoloAdVideoTier || '').trim().toLowerCase()
    if (saved === 'low' || saved === 'quality') return saved
    if (saved === 'draft') return 'low'
    if (saved === 'balanced' || saved === 'premium') return 'quality'
    const legacyProfile = String(persistedState?.yoloQualityProfile || '').trim().toLowerCase()
    if (legacyProfile === 'draft') return 'low'
    if (legacyProfile === 'balanced' || legacyProfile === 'premium') return 'quality'
    return 'low'
  })
  const [yoloPlan, setYoloPlan] = useState(() => normalizePersistedYoloPlan(persistedState?.yoloPlan || []))

  // Director Mode Music Video state.
  // Schema mirrors the Ad script-first pattern: one big director script is the
  // source of truth for shot breakdown + per-shot prompts, with side inputs
  // for audio, lyrics, artist reference, and top-level style continuity notes.
  // Ad Creation state is completely independent (yoloAd*) — do not cross
  // the streams when editing either side.
  const [yoloMusicAudioAssetId, setYoloMusicAudioAssetId] = useState(persistedState?.yoloMusicAudioAssetId || null)
  const [yoloMusicAudioKind, setYoloMusicAudioKind] = useState(persistedState?.yoloMusicAudioKind || 'mixed_track')
  const [yoloMusicAsrLanguage, setYoloMusicAsrLanguage] = useState(persistedState?.yoloMusicAsrLanguage || 'English')
  // Lyrics field accepts plain text, SRT, or LRC — auto-detected by
  // detectTimedLyricsFormat. When the paste is SRT/LRC the planner uses real
  // per-line timings (tier 2 of audioStart resolution); when it's plain
  // text we fall back to the legacy tagged/linear-estimate path.
  //
  // `yoloMusicLyrics` is the generated timing output area. Plain source lyrics
  // live separately in `yoloMusicProvidedLyrics` when the user opts into the
  // alignment flow.
  // One-time migration: a Phase 8a intermediate state used a separate
  // `yoloMusicLyricsSrt` textarea. If an old persisted blob has that field
  // populated while the plain `yoloMusicLyrics` is empty, we promote the
  // SRT into the main lyrics slot so the format auto-detect picks it up.
  // If both were populated we keep the SRT as the generated output and move
  // the plain lyrics into the opt-in source input.
  const [yoloMusicLyrics, setYoloMusicLyrics] = useState(() => {
    const plain = String(persistedState?.yoloMusicLyrics || '')
    const legacySrt = String(persistedState?.yoloMusicLyricsSrt || '')
    if (detectTimedLyricsFormat(plain) === 'srt' || detectTimedLyricsFormat(plain) === 'lrc') return plain
    if (legacySrt.trim()) return legacySrt
    return ''
  })
  const [yoloMusicProvidedLyrics, setYoloMusicProvidedLyrics] = useState(() => {
    const plain = String(persistedState?.yoloMusicLyrics || '')
    if (detectTimedLyricsFormat(plain) === 'srt' || detectTimedLyricsFormat(plain) === 'lrc') return ''
    return plain
  })
  const [yoloMusicAlignProvidedLyrics, setYoloMusicAlignProvidedLyrics] = useState(() => {
    const plain = String(persistedState?.yoloMusicLyrics || '')
    return detectTimedLyricsFormat(plain) === 'srt' || detectTimedLyricsFormat(plain) === 'lrc'
  })
  const [yoloMusicConcept, setYoloMusicConcept] = useState(persistedState?.yoloMusicConcept || '')
  const [yoloMusicStyleNotes, setYoloMusicStyleNotes] = useState(persistedState?.yoloMusicStyleNotes || '')
  // Director script in the ad format (Scene/Shot/Shot type/Keyframe prompt/
  // Motion prompt/Camera/Length + optional Lyric moment). Parsed by
  // buildMusicVideoPlanFromScript. Empty by default — users click "Start from
  // template" or paste their own.
  const [yoloMusicScript, setYoloMusicScript] = useState(persistedState?.yoloMusicScript || '')
  // Alt-pass script library. Each alt script is a second-unit coverage pass
  // of the same song — alt performance (different setting), environmental
  // b-roll (no performers), or detail b-roll (macro inserts). They all share
  // the master's song/cast/concept context but get their own script blob.
  //
  // Shape: [{ id, passType, label, variantDescriptor, script, createdAt,
  //          plan, planSignature, planWarnings }]
  //   - passType: 'alt_performance' | 'environmental_broll' | 'detail_broll'
  //   - variantDescriptor: only meaningful for 'alt_performance' (e.g. "Jake in the car at night")
  //   - label: user-visible tab name; auto-derived on create, editable later
  //   - script: the pasted-back LLM output for this pass (empty until pasted)
  //   - plan: normalized scenes[] produced by "Build Plan" on the alt tab;
  //           empty until the user explicitly builds. Persisted.
  //   - planSignature: signature at the time of last build; compared against
  //                    makeMusicPlanSignature({ script: alt.script }) to detect
  //                    "script edited since build" → stale-plan banner. Persisted.
  //   - planWarnings: transient warnings surfaced by the last build. NOT
  //                    persisted (matches master behavior); regenerated on
  //                    rebuild. Always hydrated as [] on load.
  //
  // Each alt slot now owns its own plan state. The active-target dispatcher
  // (yoloMusicActiveTargetId = null means master, else alt.id) routes plan
  // reads/writes to the right place, so the existing storyboard + shot editor
  // + generation flow can operate on an alt pass without any code that knows
  // "oh we're on an alt" — it just reads yoloActivePlan.
  const [yoloMusicAltScripts, setYoloMusicAltScripts] = useState(() => {
    const saved = Array.isArray(persistedState?.yoloMusicAltScripts) ? persistedState.yoloMusicAltScripts : []
    return saved
      .map((entry, idx) => ({
        id: String(entry?.id || `alt-script-${Date.now()}-${idx}`),
        passType: String(entry?.passType || 'alt_performance'),
        label: String(entry?.label || '').slice(0, 80),
        variantDescriptor: String(entry?.variantDescriptor || ''),
        script: String(entry?.script || ''),
        createdAt: Number(entry?.createdAt) || Date.now(),
        plan: normalizePersistedYoloPlan(Array.isArray(entry?.plan) ? entry.plan : []),
        planSignature: String(entry?.planSignature || ''),
        planWarnings: [],
      }))
      .filter((entry) => entry.passType && entry.label)
  })
  // Null → viewing/editing the master script. Otherwise the id of an alt
  // script. Kept out of persistence so the tab selection resets to Master
  // on a fresh page load; alt scripts themselves survive.
  const [yoloMusicActiveScriptId, setYoloMusicActiveScriptId] = useState(null)
  // Legacy single-artist reference — still honored as a fallback when the
  // cast roster (below) is empty. Phase 6 surfaced it as "Artist Reference";
  // phase 7 treats it as an auto-seeded cast[0] so multi-singer scripts can
  // extend past a single performer.
  const [yoloMusicArtistAssetId, setYoloMusicArtistAssetId] = useState(persistedState?.yoloMusicArtistAssetId ?? null)
  // Cast roster — an ordered list of named performers (singer, duet partner,
  // backing vocalist, band member...). Each entry is:
  //   { id, slug, label, assetId, role, notes }
  // Scripts reference cast members via `Artist: rose`, `Artist: both`, or
  // lyric `[Rose]` / `[Rose, Jake]` tag lines. When a shot can't resolve an
  // explicit name, it falls back to cast[0] (the "default lead").
  const [yoloMusicCast, setYoloMusicCast] = useState(() => {
    const saved = Array.isArray(persistedState?.yoloMusicCast) ? persistedState.yoloMusicCast : []
    return saved
      .map((entry, idx) => ({
        id: String(entry?.id || `cast-${Date.now()}-${idx}`),
        slug: String(entry?.slug || '').trim(),
        label: String(entry?.label || '').trim(),
        assetId: entry?.assetId ?? null,
        role: String(entry?.role || 'lead'),
        notes: String(entry?.notes || '').trim(),
      }))
      .filter((entry) => entry.assetId || entry.label || entry.slug)
  })
  const [yoloMusicTargetDuration, setYoloMusicTargetDuration] = useState(persistedState?.yoloMusicTargetDuration || 30)
  const [yoloMusicQualityProfile, setYoloMusicQualityProfile] = useState(persistedState?.yoloMusicQualityProfile || 'balanced')
  const [yoloMusicKeyframeWorkflowId, setYoloMusicKeyframeWorkflowId] = useState(() => {
    const saved = String(persistedState?.yoloMusicKeyframeWorkflowId || '').trim()
    if (saved === 'z-image-turbo') return 'image-edit'
    if (YOLO_MUSIC_KEYFRAME_WORKFLOW_OPTIONS.some((option) => option.id === saved)) return saved
    const legacyProfileId = String(persistedState?.yoloMusicQualityProfile || '').trim()
    const legacyWorkflowId = String(YOLO_MUSIC_PROFILES[legacyProfileId]?.storyboardWorkflowId || '').trim()
    if (YOLO_MUSIC_KEYFRAME_WORKFLOW_OPTIONS.some((option) => option.id === legacyWorkflowId)) return legacyWorkflowId
    if (legacyProfileId === 'draft') return 'image-edit'
    return 'nano-banana-2'
  })
  const [yoloMusicCustomKeyframeWorkflow, setYoloMusicCustomKeyframeWorkflow] = useState(() => (
    normalizeCustomKeyframeWorkflow(persistedState?.yoloMusicCustomKeyframeWorkflow)
  ))
  // Dedicated slot for the reference-free b-roll fallback (prompt-only custom
  // workflow). Kept separate from yoloMusicCustomKeyframeWorkflow so the main
  // keyframe engine can itself be a (reference-based) custom workflow.
  const [yoloMusicBrollFallbackWorkflow, setYoloMusicBrollFallbackWorkflow] = useState(() => (
    normalizeCustomKeyframeWorkflow(persistedState?.yoloMusicBrollFallbackWorkflow)
  ))
  const [yoloMusicBrollFallbackWorkflowId, setYoloMusicBrollFallbackWorkflowId] = useState(() => {
    const saved = String(persistedState?.yoloMusicBrollFallbackWorkflowId || '').trim()
    return saved === CUSTOM_MUSIC_BROLL_FALLBACK_WORKFLOW_ID ? saved : 'z-image-turbo'
  })
  const [yoloMusicCustomVideoWorkflow, setYoloMusicCustomVideoWorkflow] = useState(() => (
    normalizeCustomKeyframeWorkflow(persistedState?.yoloMusicCustomVideoWorkflow)
  ))
  const [shortFilmCustomKeyframeWorkflow, setShortFilmCustomKeyframeWorkflow] = useState(() => (
    normalizeCustomKeyframeWorkflow(persistedState?.shortFilmCustomKeyframeWorkflow)
  ))
  const [shortFilmCustomVideoWorkflow, setShortFilmCustomVideoWorkflow] = useState(() => (
    normalizeCustomKeyframeWorkflow(persistedState?.shortFilmCustomVideoWorkflow)
  ))
  // Which engines the short-film wizard has selected (drives the custom-slot
  // bridge auto-check below; the short film store is the source of truth).
  const shortFilmKeyframeWorkflowSelection = useShortFilmStore((state) => state.draft.keyframeWorkflow)
  const shortFilmVideoWorkflowSelection = useShortFilmStore((state) => state.draft.videoWorkflow)
  const [yoloAdCustomKeyframeWorkflow, setYoloAdCustomKeyframeWorkflow] = useState(() => (
    normalizeCustomKeyframeWorkflow(persistedState?.yoloAdCustomKeyframeWorkflow)
  ))
  const [customGenerateImageWorkflow, setCustomGenerateImageWorkflow] = useState(() => (
    normalizeCustomKeyframeWorkflow(persistedState?.customGenerateImageWorkflow)
  ))
  const [customGenerateVideoWorkflow, setCustomGenerateVideoWorkflow] = useState(() => (
    normalizeCustomKeyframeWorkflow(persistedState?.customGenerateVideoWorkflow)
  ))
  const [customWorkflowBridgeTarget, setCustomWorkflowBridgeTarget] = useState('music-keyframe')
  const [yoloMusicCustomKeyframeBridgeStatus, setYoloMusicCustomKeyframeBridgeStatus] = useState(() => (
    normalizeComfyStudioBridgeStatus()
  ))
  const [yoloMusicCustomKeyframeBridgeBusy, setYoloMusicCustomKeyframeBridgeBusy] = useState(false)
  const [yoloMusicVideoWorkflowId, setYoloMusicVideoWorkflowId] = useState(() => {
    const saved = String(persistedState?.yoloMusicVideoWorkflowId || '').trim()
    return YOLO_MUSIC_VIDEO_WORKFLOW_OPTIONS.some((option) => option.id === saved)
      ? saved
      : YOLO_MUSIC_VIDEO_WORKFLOW_OPTIONS[0]?.id || MUSIC_VIDEO_SHOT_WORKFLOW_ID
  })
  const [yoloMusicPlan, setYoloMusicPlan] = useState(() => normalizePersistedYoloPlan(persistedState?.yoloMusicPlan || []))
  const [yoloMusicPlanSignature, setYoloMusicPlanSignature] = useState(persistedState?.yoloMusicPlanSignature || '')
  const [yoloMusicAgentSession, setYoloMusicAgentSession] = useState(() => (
    normalizeMusicVideoAgentSession(persistedState?.yoloMusicAgentSession)
  ))
  // Planner warnings surfaced next to the build button: unresolved Artist: /
  // [Name] tags, too-many-artists overflow, etc. Advisory — does not block.
  const [yoloMusicPlanWarnings, setYoloMusicPlanWarnings] = useState([])

  // Generation queue state
  const [generationQueue, setGenerationQueue] = useState(() => loadPersistedGenerationQueue())
  const [generationCompletionSoundSettings, setGenerationCompletionSoundSettingsState] = useState(() => (
    getGenerationCompletionSoundSettings()
  ))
  const [activeJobId, setActiveJobId] = useState(null)
  const publishGenerationMonitorQueue = useGenerationMonitorStore((state) => state.publishQueue)
  const resetGenerationMonitor = useGenerationMonitorStore((state) => state.reset)
  const processingRef = useRef(false)
  const queueRef = useRef([])
  const startedJobIdsRef = useRef(new Set())
  const queuePausedRef = useRef(false)
  const consecutiveRapidFailsRef = useRef(0)
  const lastJobFinishTimeRef = useRef(0)
  const generationCompletionSoundSettingsRef = useRef(generationCompletionSoundSettings)
  const queueCompletionSoundInitializedRef = useRef(false)
  const previousNonTerminalQueueCountRef = useRef(0)
  const lastQueueCompletionSoundSignatureRef = useRef('')
  const RAPID_FAIL_THRESHOLD_MS = 5000
  const MAX_CONSECUTIVE_RAPID_FAILS = 3
  const MIN_JOB_INTERVAL_MS = 2000
  const [formError, setFormError] = useState(null)
  const [formErrorCopyStatus, setFormErrorCopyStatus] = useState('')
  const [creatingStoryboardPdf, setCreatingStoryboardPdf] = useState(false)
  const [yoloMusicAudioImporting, setYoloMusicAudioImporting] = useState(false)
  const [yoloMusicCastImageImporting, setYoloMusicCastImageImporting] = useState(false)
  const [yoloMusicTranscribingSrt, setYoloMusicTranscribingSrt] = useState(false)
  const [yoloMusicTranscriptionStatus, setYoloMusicTranscriptionStatus] = useState('')
  const [confirmDialog, setConfirmDialog] = useState(null) // { title, message, confirmLabel, cancelLabel, tone }
  const confirmResolverRef = useRef(null)
  const [openWorkflowHint, setOpenWorkflowHint] = useState('')
  const [yoloDependencyCheckInProgress, setYoloDependencyCheckInProgress] = useState(false)
  const [yoloDependencyPanel, setYoloDependencyPanel] = useState({
    status: 'idle',
    byWorkflow: {},
    checkedAt: 0,
    error: '',
  })
  const yoloDependencyPanelVersionRef = useRef(0)
  const [dependencyCheck, setDependencyCheck] = useState({
    status: 'idle',
    hasPack: false,
    hasBlockingIssues: false,
    missingNodes: [],
    missingModels: [],
    unresolvedModels: [],
    missingAuth: false,
    error: '',
    pack: null,
    checkedAt: 0,
    workflowId: '',
  })
  const dependencyCheckVersionRef = useRef(0)
  const [apiKeyDialogOpen, setApiKeyDialogOpen] = useState(false)
  const [comfyLogExpanded, setComfyLogExpanded] = useState(false)
  const [comfyLogLines, setComfyLogLines] = useState([])
  const [rightSidebarCollapsed, setRightSidebarCollapsed] = useState(false)
  const [workflowInfoExpanded, setWorkflowInfoExpanded] = useState(true)
  const comfyLogEndRef = useRef(null)
  const importedMediaSignaturesRef = useRef(new Set())
  const storyboardPdfBatchesRef = useRef(new Map())
  const COMFY_LOG_MAX = 400
  const addComfyLog = useCallback((type, msg) => {
    const ts = new Date().toLocaleTimeString('en-GB', { hour12: false })
    setComfyLogLines(prev => {
      const next = [...prev, { ts, type, msg }]
      return next.slice(-COMFY_LOG_MAX)
    })
  }, [])

  // Hooks
  const { isConnected, wsConnected, queueCount, recheckConnection } = useComfyUI()
  const { addAsset, generateName, assets } = useAssetsStore()
  const timelineTracks = useTimelineStore((s) => s.tracks)
  const timelineAddTextClip = useTimelineStore((s) => s.addTextClip)
  const timelineAddTrack = useTimelineStore((s) => s.addTrack)
  const timelineAddClip = useTimelineStore((s) => s.addClip)
  const timelineFps = useTimelineStore((s) => s.timelineFps)
  const frameForAI = useFrameForAIStore((s) => s.frame)
  const clearFrameForAI = useFrameForAIStore((s) => s.clearFrame)

  // ComfyUI launcher state (drives gating banner and auto-dispatch behavior)
  const [launcherState, setLauncherState] = useState(() => (
    isComfyLauncherAvailable() ? getComfyLauncherSnapshot() : null
  ))
  useEffect(() => {
    if (!isComfyLauncherAvailable()) return undefined
    return subscribeComfyLauncherState((next) => setLauncherState(next))
  }, [])
  // When the launcher reports the process is up, immediately re-check the
  // ComfyUI HTTP/WebSocket so the queue can drain without waiting for the next
  // 10-30s polling tick.
  useEffect(() => {
    if (!launcherState) return
    if (launcherState.state === 'running' || launcherState.state === 'external') {
      void recheckConnection?.()
    }
  }, [launcherState?.state, recheckConnection])

  const launcherIsBooting = Boolean(launcherState && (launcherState.state === 'starting' || launcherState.state === 'stopping'))
  const launcherCanAutoStart = Boolean(launcherState
    && (launcherState.state === 'idle' || launcherState.state === 'stopped' || launcherState.state === 'crashed')
    && launcherState.launcherScript)
  const launcherWaitingForExternal = Boolean(launcherState && launcherState.state === 'external' && !isConnected)
  const showComfyGatingBanner = !isConnected && (launcherIsBooting || launcherWaitingForExternal || launcherCanAutoStart)
  const allowQueueWhileWaiting = !isConnected && (launcherIsBooting || launcherCanAutoStart || launcherWaitingForExternal)

  // When opened with a timeline frame, switch to the frame's staged
  // category/workflow and use that frame as input. MCP prepare can stage an
  // image-category request (e.g. image-edit consuming the frame), so honor
  // the frame's category instead of forcing video — forcing video here
  // stomped staged image requests (#86). Frames without a category (the
  // in-app "use frame" flows) keep the historical video default.
  useEffect(() => {
    if (frameForAI) {
      const nextCategory = String(frameForAI.category || 'video').trim().toLowerCase() || 'video'
      const nextWorkflowId = String(frameForAI.workflowId || '').trim()
        || (nextCategory === 'image' ? 'image-edit' : 'wan22-i2v')
      const manifest = getWorkflowManifestByWorkflowId(nextWorkflowId)
      setGenerationMode('single')
      setCategory(nextCategory)
      setWorkflowId(nextWorkflowId)
      if (manifest) {
        setSelectedWorkflowManifestId(manifest.id)
        setWorkflowRoute(manifest.route || 'local')
      }
      setFormError(null)
    }
  }, [frameForAI?.blobUrl, frameForAI?.workflowId, frameForAI?.category])

  useEffect(() => {
    const handler = (event) => {
      const detail = event?.detail || {}
      const nextWorkflowId = String(detail.workflowId || frameForAI?.workflowId || 'ltx23-i2v').trim() || 'ltx23-i2v'
      const manifest = getWorkflowManifestByWorkflowId(nextWorkflowId)
      setGenerationMode('single')
      setCategory(String(detail.category || 'video').trim().toLowerCase() || 'video')
      setWorkflowId(nextWorkflowId)
      if (manifest) {
        setSelectedWorkflowManifestId(manifest.id)
        setWorkflowRoute(manifest.route || 'local')
      }
      setSelectedAssetId(null)
      setSelectedAsset(null)
      if (typeof detail.prompt === 'string' && detail.prompt.trim()) setPrompt(detail.prompt)
      if (typeof detail.negativePrompt === 'string' && detail.negativePrompt.trim()) setNegativePrompt(detail.negativePrompt)
      if (Number.isFinite(Number(detail.duration)) && Number(detail.duration) > 0) setDuration(Number(detail.duration))
      if (Number.isFinite(Number(detail.fps)) && Number(detail.fps) > 0) setFps(Number(detail.fps))
      if (detail.resolution && Number.isFinite(Number(detail.resolution.width)) && Number.isFinite(Number(detail.resolution.height))) {
        setResolution({
          width: Number(detail.resolution.width),
          height: Number(detail.resolution.height),
        })
      }
      setFormError(null)
      addComfyLog('status', `MCP prepared timeline frame for ${getWorkflowDisplayLabel(nextWorkflowId) || nextWorkflowId}. Review settings, then click Generate when ready.`)
    }
    window.addEventListener('comfystudio-mcp-prepare-generation', handler)
    return () => window.removeEventListener('comfystudio-mcp-prepare-generation', handler)
  }, [addComfyLog, frameForAI?.workflowId])

  // Restore selected asset from ID when assets are available
  useEffect(() => {
    if (selectedAssetId && assets.length > 0) {
      const asset = assets.find(a => a.id === selectedAssetId)
      if (asset) {
        setSelectedAsset(asset)
      } else {
        // Asset no longer exists, clear selection
        setSelectedAssetId(null)
        setSelectedAsset(null)
      }
    }
  }, [selectedAssetId, assets])

  useEffect(() => {
    if (selectedAudioAssetId && assets.length > 0) {
      const asset = assets.find(a => a.id === selectedAudioAssetId && a.type === 'audio')
      if (asset) {
        setSelectedAudioAsset(asset)
      } else {
        setSelectedAudioAssetId(null)
        setSelectedAudioAsset(null)
      }
    } else if (!selectedAudioAssetId) {
      setSelectedAudioAsset(null)
    }
  }, [selectedAudioAssetId, assets])

  useEffect(() => {
    const nextFields = {}
    let changed = false
    for (const [fieldId, assetId] of Object.entries(selectedAssetFieldIds || {})) {
      if (!assetId) continue
      const asset = assets.find((entry) => entry.id === assetId) || null
      if (asset) {
        nextFields[fieldId] = asset
      } else {
        changed = true
      }
    }
    setSelectedAssetFields(nextFields)
    if (changed) {
      setSelectedAssetFieldIds((prev) => {
        const nextIds = {}
        for (const [fieldId, assetId] of Object.entries(prev || {})) {
          if (assetId && assets.some((entry) => entry.id === assetId)) nextIds[fieldId] = assetId
        }
        return nextIds
      })
    }
  }, [selectedAssetFieldIds, assets])

  // Persist state to localStorage whenever it changes
  useEffect(() => {
    try {
      const stateToSave = {
        version: 2,
        projectScope: generateWorkspaceProjectScope,
        generationMode,
        category,
        workflowId,
        selectedWorkflowManifestId,
        workflowRoute,
        selectedAssetId,
        selectedAudioAssetId,
        selectedAssetFieldIds,
        templateParameterValues,
        activeAssetSlotId,
        frameTime,
        prompt,
        negativePrompt,
        seed,
        selectedTags,
        duration,
        resolution,
        imageResolution,
        fps,
        interpolationMultiplier,
        enableFpsMultiplier,
        wanQualityPreset,
        editSteps,
        editCfg,
        referenceAssetId1,
        referenceAssetId2,
        musicTags,
        lyrics,
        musicDuration,
        bpm,
        keyscale,
        yoloCreationType,
        yoloScript,
        yoloAdProductAssetId,
        yoloAdModelAssetId,
        yoloAdVoiceoverAssetId,
        yoloAdProductName,
        yoloAdBrandName,
        yoloAdColorPalette,
        yoloAdLogoConstraints,
        yoloAdSpokespersonRole,
        yoloAdWardrobeNotes,
        yoloAdFormatPreset,
        yoloAdPlatformPreset,
        yoloAdLocalVideoWorkflowId,
        yoloAdConsistency,
        yoloTargetDuration,
        yoloShotsPerScene,
        yoloAnglesPerShot,
        yoloTakesPerAngle,
        yoloPlanSignature,
        yoloVideoFps,
        yoloAdStoryboardSource,
        yoloAdVideoSource,
        yoloAdStoryboardTier,
        yoloAdVideoTier,
        yoloPlan,
        yoloMusicAudioAssetId,
        yoloMusicAudioKind,
        yoloMusicAsrLanguage,
        yoloMusicLyrics,
        yoloMusicProvidedLyrics,
        yoloMusicAlignProvidedLyrics,
        yoloMusicConcept,
        yoloMusicStyleNotes,
        yoloMusicScript,
        yoloMusicAltScripts,
        yoloMusicArtistAssetId,
        yoloMusicCast,
        yoloMusicTargetDuration,
        yoloMusicQualityProfile,
        yoloMusicKeyframeWorkflowId,
        yoloMusicCustomKeyframeWorkflow,
        yoloMusicBrollFallbackWorkflow,
        yoloMusicBrollFallbackWorkflowId,
        yoloMusicCustomVideoWorkflow,
        shortFilmCustomKeyframeWorkflow,
        shortFilmCustomVideoWorkflow,
        yoloAdCustomKeyframeWorkflow,
        customGenerateImageWorkflow,
        customGenerateVideoWorkflow,
        yoloMusicVideoWorkflowId,
        yoloMusicPlan,
        yoloMusicPlanSignature,
        yoloMusicAgentSession,
      }
      if (generateWorkspaceProjectStorageKey && typeof localStorage !== 'undefined') {
        localStorage.setItem(generateWorkspaceProjectStorageKey, JSON.stringify(stateToSave))
      }
      setGenerateWorkspaceState?.(stateToSave)
    } catch (error) {
      console.error('Failed to save Generate workspace state:', error)
    }
  }, [
    generateWorkspaceProjectScope,
    generateWorkspaceProjectStorageKey,
    setGenerateWorkspaceState,
    generationMode,
    category,
    workflowId,
    selectedWorkflowManifestId,
    workflowRoute,
    selectedAssetId,
    selectedAudioAssetId,
    selectedAssetFieldIds,
    templateParameterValues,
    activeAssetSlotId,
    frameTime,
    prompt,
    negativePrompt,
    seed,
    selectedTags,
    duration,
    resolution,
    imageResolution,
    fps,
    interpolationMultiplier,
    enableFpsMultiplier,
    wanQualityPreset,
    editSteps,
    editCfg,
    referenceAssetId1,
    referenceAssetId2,
    musicTags,
    lyrics,
    musicDuration,
    bpm,
    keyscale,
    yoloCreationType,
    yoloScript,
    yoloAdProductAssetId,
    yoloAdModelAssetId,
    yoloAdVoiceoverAssetId,
    yoloAdProductName,
    yoloAdBrandName,
    yoloAdColorPalette,
    yoloAdLogoConstraints,
    yoloAdSpokespersonRole,
    yoloAdWardrobeNotes,
    yoloAdFormatPreset,
    yoloAdPlatformPreset,
    yoloAdLocalVideoWorkflowId,
    yoloAdConsistency,
    yoloTargetDuration,
    yoloShotsPerScene,
    yoloAnglesPerShot,
    yoloTakesPerAngle,
    yoloPlanSignature,
    yoloVideoFps,
    yoloAdStoryboardSource,
    yoloAdVideoSource,
    yoloAdStoryboardTier,
    yoloAdVideoTier,
    yoloPlan,
    yoloMusicAudioAssetId,
    yoloMusicAudioKind,
    yoloMusicAsrLanguage,
    yoloMusicLyrics,
    yoloMusicProvidedLyrics,
    yoloMusicAlignProvidedLyrics,
    yoloMusicConcept,
    yoloMusicStyleNotes,
    yoloMusicScript,
    yoloMusicAltScripts,
    yoloMusicArtistAssetId,
    yoloMusicCast,
    yoloMusicTargetDuration,
    yoloMusicQualityProfile,
    yoloMusicKeyframeWorkflowId,
    yoloMusicCustomKeyframeWorkflow,
    yoloMusicBrollFallbackWorkflow,
    yoloMusicBrollFallbackWorkflowId,
    yoloMusicCustomVideoWorkflow,
    shortFilmCustomKeyframeWorkflow,
    shortFilmCustomVideoWorkflow,
    yoloAdCustomKeyframeWorkflow,
    customGenerateImageWorkflow,
    customGenerateVideoWorkflow,
    yoloMusicVideoWorkflowId,
    yoloMusicPlan,
    yoloMusicPlanSignature,
    yoloMusicAgentSession,
  ])

  // Keep queue ref in sync
  useEffect(() => {
    queueRef.current = generationQueue
  }, [generationQueue])

  useEffect(() => {
    publishGenerationMonitorQueue({
      jobs: generationQueue,
      activeJobId,
      isConnected,
    })
  }, [activeJobId, generationQueue, isConnected, publishGenerationMonitorQueue])

  useEffect(() => () => {
    resetGenerationMonitor()
  }, [resetGenerationMonitor])

  useEffect(() => {
    generationCompletionSoundSettingsRef.current = generationCompletionSoundSettings
  }, [generationCompletionSoundSettings])

  useEffect(() => {
    const handleCompletionSoundSettingsChanged = (event) => {
      const nextSettings = event?.detail || getGenerationCompletionSoundSettings()
      generationCompletionSoundSettingsRef.current = nextSettings
      setGenerationCompletionSoundSettingsState(nextSettings)
    }

    window.addEventListener(GENERATION_COMPLETION_SOUND_CHANGED_EVENT, handleCompletionSoundSettingsChanged)
    return () => {
      window.removeEventListener(GENERATION_COMPLETION_SOUND_CHANGED_EVENT, handleCompletionSoundSettingsChanged)
    }
  }, [])

  useEffect(() => {
    const nonTerminalCount = generationQueue.filter((job) => (
      NON_TERMINAL_JOB_STATUSES.includes(job.status)
    )).length
    const terminalJobs = generationQueue.filter((job) => job.status === 'done' || job.status === 'error')
    const terminalSignature = terminalJobs
      .map((job) => [
        job.id,
        job.status,
        Array.isArray(job.resultAssetIds) ? job.resultAssetIds.join(',') : '',
        job.error || '',
      ].join(':'))
      .join('|')

    if (!queueCompletionSoundInitializedRef.current) {
      queueCompletionSoundInitializedRef.current = true
      previousNonTerminalQueueCountRef.current = nonTerminalCount
      lastQueueCompletionSoundSignatureRef.current = terminalSignature
      return
    }

    if (
      previousNonTerminalQueueCountRef.current > 0
      && nonTerminalCount === 0
      && terminalJobs.length > 0
      && terminalSignature
      && terminalSignature !== lastQueueCompletionSoundSignatureRef.current
    ) {
      playGenerationCompletionSound(generationCompletionSoundSettingsRef.current)
      lastQueueCompletionSoundSignatureRef.current = terminalSignature
    }

    previousNonTerminalQueueCountRef.current = nonTerminalCount
  }, [generationQueue])

  useEffect(() => {
    try {
      const jobsToPersist = generationQueue
        .filter((job) => RECOVERABLE_JOB_STATUSES.has(job.status))
        .map(sanitizeGenerationJobForStorage)
        .filter(Boolean)
        .slice(-PERSISTED_GENERATION_QUEUE_LIMIT)
      if (jobsToPersist.length === 0) {
        localStorage.removeItem(GENERATION_QUEUE_STORAGE_KEY)
      } else {
        localStorage.setItem(GENERATION_QUEUE_STORAGE_KEY, JSON.stringify(jobsToPersist))
      }
    } catch (error) {
      console.error('Failed to persist generation queue:', error)
    }
  }, [generationQueue])

  useEffect(() => {
    const restoredCount = generationQueue.filter((job) => job.restoredFromLedger).length
    if (restoredCount > 0) {
      addComfyLog('status', `Restored ${restoredCount} unfinished generation job${restoredCount === 1 ? '' : 's'} from the local ledger`)
    }
  }, [])

  // Open annotation modal with current input image (or extracted video frame)
  const openAnnotationModal = useCallback(async () => {
    if (annotationBlobUrlRef.current) {
      URL.revokeObjectURL(annotationBlobUrlRef.current)
      annotationBlobUrlRef.current = null
    }
    if (!selectedAsset) {
      setAnnotationInitialUrl(null)
      setAnnotationModalOpen(true)
      return
    }
    if (selectedAsset.type === 'image') {
      setAnnotationInitialUrl(selectedAsset.url)
      setAnnotationModalOpen(true)
      return
    }
    if (selectedAsset.type === 'video') {
      setAnnotationPreparing(true)
      try {
        const file = await extractFrameAsFile(selectedAsset.url, frameTime || 0, `frame_${Date.now()}.png`)
        const url = URL.createObjectURL(file)
        annotationBlobUrlRef.current = url
        setAnnotationInitialUrl(url)
        setAnnotationModalOpen(true)
      } catch (e) {
        console.error('Failed to extract frame for annotation', e)
      }
      setAnnotationPreparing(false)
    } else {
      setAnnotationInitialUrl(null)
      setAnnotationModalOpen(true)
    }
  }, [selectedAsset, frameTime])

  const closeAnnotationModal = useCallback(() => {
    setAnnotationModalOpen(false)
    if (annotationBlobUrlRef.current) {
      URL.revokeObjectURL(annotationBlobUrlRef.current)
      annotationBlobUrlRef.current = null
    }
  }, [])

  const handleAnnotationUseAsRef = useCallback((blob, slot) => {
    const url = URL.createObjectURL(blob)
    const name = `Annotated ref ${slot}_${Date.now()}.png`
    const newAsset = addAsset({ name, type: 'image', url })
    if (slot === 1) setReferenceAssetId1(newAsset.id)
    if (slot === 2) setReferenceAssetId2(newAsset.id)
  }, [addAsset])

  const currentCategoryWorkflows = useMemo(
    () => WORKFLOWS[category] || [],
    [category]
  )

  // Current workflow info
  const currentWorkflow = useMemo(() => {
    const staticMatch = currentCategoryWorkflows.find((workflow) => workflow.id === workflowId)
    if (staticMatch) return staticMatch
    // Imported templates aren't in the static category lists — synthesize
    // their info from the manifest so the sidebar doesn't show a builtin's.
    const importedManifest = getImportedManifestByWorkflowId(workflowId)
    if (importedManifest) {
      return {
        id: importedManifest.workflowId,
        label: importedManifest.title,
        category: importedManifest.outputType === 'audio' ? 'audio' : importedManifest.outputType === 'image' ? 'image' : 'video',
        needsImage: Boolean(importedManifest.needsImage),
        description: importedManifest.description,
      }
    }
    return currentCategoryWorkflows[0]
    // eslint-disable-next-line react-hooks/exhaustive-deps -- importedWorkflowsVersion invalidates the registry lookup
  }, [currentCategoryWorkflows, workflowId, importedWorkflowsVersion])
  const errorReportWorkflow = useMemo(() => {
    const isMusicKeyframeError = generationMode === 'yolo'
      && yoloCreationType === 'music'
      && /\b(?:keyframe|storyboard|input image|cast\/reference image)\b/i.test(String(formError || ''))
    if (!isMusicKeyframeError) return currentWorkflow

    const keyframeWorkflowId = String(yoloMusicKeyframeWorkflowId || '').trim()
    if (keyframeWorkflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID) {
      return {
        id: keyframeWorkflowId,
        label: yoloMusicCustomKeyframeWorkflow?.name || 'Custom keyframe workflow',
      }
    }
    return {
      id: keyframeWorkflowId || 'unknown',
      label: getWorkflowDisplayLabel(keyframeWorkflowId) || keyframeWorkflowId || 'Unknown keyframe workflow',
    }
  }, [
    currentWorkflow,
    formError,
    generationMode,
    yoloCreationType,
    yoloMusicCustomKeyframeWorkflow?.name,
    yoloMusicKeyframeWorkflowId,
  ])
  const formErrorTroubleshootingHints = useMemo(
    () => buildGenerationErrorTroubleshootingHints(formError),
    [formError]
  )
  useEffect(() => {
    setFormErrorCopyStatus('')
  }, [formError])
  const handleCopyFormError = useCallback(async () => {
    if (!formError) return
    const text = buildGenerationErrorClipboardText({
      errorText: formError,
      hints: formErrorTroubleshootingHints,
      workflow: errorReportWorkflow,
      generationMode,
    })
    try {
      await copyTextToClipboard(text)
      setFormErrorCopyStatus('Copied')
      setTimeout(() => setFormErrorCopyStatus(''), 1600)
    } catch {
      setFormErrorCopyStatus('Copy failed')
      setTimeout(() => setFormErrorCopyStatus(''), 1600)
    }
  }, [errorReportWorkflow, formError, formErrorTroubleshootingHints, generationMode])
  const activeWorkflowBrowserMode = generationMode === 'yolo' ? 'create' : 'generate'
  const visibleWorkflowManifests = useMemo(() => {
    // Curated manifests plus registered imports (catalog templates and
    // MCP/community workflows, badge "Imported"). The ComfyUI templates route
    // stays a launcher into the embedded ComfyUI tab.
    const curated = GENERATE_WORKFLOW_CATALOG.filter((workflow) => (
      !workflow.hidden
        && workflow.mode === activeWorkflowBrowserMode
        && (activeWorkflowBrowserMode === 'create'
          ? workflow.route === 'local'
          : workflowRoute === 'featured'
            ? (workflow.route === 'local' || workflow.route === 'cloud')
            : workflow.route === workflowRoute)
    ))
    if (activeWorkflowBrowserMode !== 'generate') return curated
    const imported = getImportedManifests().filter((manifest) => (
      !manifest.hidden
        && manifest.mode === 'generate'
        && (workflowRoute === 'featured'
          ? (manifest.route === 'local' || manifest.route === 'cloud')
          : manifest.route === workflowRoute)
    ))
    return [...curated, ...imported]
    // eslint-disable-next-line react-hooks/exhaustive-deps -- importedWorkflowsVersion invalidates the registry lookup
  }, [activeWorkflowBrowserMode, workflowRoute, importedWorkflowsVersion])
  const selectedWorkflowManifest = useMemo(() => (
    GENERATE_WORKFLOW_CATALOG.find((workflow) => !workflow.hidden && workflow.id === selectedWorkflowManifestId)
      || getImportedManifestById(selectedWorkflowManifestId)
      || (() => {
        const manifest = getWorkflowManifestByWorkflowId(workflowId)
        return manifest?.hidden ? null : manifest
      })()
      || visibleWorkflowManifests[0]
      || null
  ), [selectedWorkflowManifestId, visibleWorkflowManifests, workflowId])

  useEffect(() => {
    const parameterFields = (selectedWorkflowManifest?.fields || [])
      .filter((field) => field?.templateParameter)
    if (parameterFields.length === 0) return

    setTemplateParameterValues((prev) => {
      let changed = false
      const next = { ...(prev || {}) }
      for (const field of parameterFields) {
        if (!field?.id || Object.prototype.hasOwnProperty.call(next, field.id)) continue
        if (typeof field.defaultValue === 'undefined') continue
        next[field.id] = field.defaultValue
        changed = true
      }
      return changed ? next : prev
    })
  }, [selectedWorkflowManifest])

  const assetInputSlots = useMemo(() => (
    (selectedWorkflowManifest?.fields || [])
      .filter((field) => (
        (field?.type === 'asset' || field?.type === 'assetSelect') &&
        field.id !== 'audioAsset'
      ))
      .map((field) => ({
        id: field.id || 'asset',
        label: field.label || (field.id === 'asset' ? 'Input asset' : field.id),
        assetType: field.assetType || selectedWorkflowManifest?.inputAssetType || 'image',
        isPrimary: field.type === 'asset' || field.id === 'asset',
      }))
  ), [selectedWorkflowManifest])
  const activeAssetSlot = useMemo(() => (
    assetInputSlots.find((slot) => slot.id === activeAssetSlotId) || assetInputSlots[0] || null
  ), [activeAssetSlotId, assetInputSlots])
  const primaryAssetSlot = useMemo(() => (
    assetInputSlots.find((slot) => slot.isPrimary) || null
  ), [assetInputSlots])
  const videoDurationPresets = useMemo(
    () => getVideoDurationPresets(workflowId),
    [workflowId]
  )

  useEffect(() => {
    if (assetInputSlots.length === 0) return
    if (assetInputSlots.some((slot) => slot.id === activeAssetSlotId)) return
    setActiveAssetSlotId(assetInputSlots[0].id)
  }, [activeAssetSlotId, assetInputSlots])

  const currentCategoryWorkflowGroups = useMemo(() => {
    const groups = {
      local: [],
      cloud: [],
    }

    currentCategoryWorkflows.forEach((workflow) => {
      const runtime = getWorkflowHardwareInfo(workflow.id)?.runtime === 'cloud' ? 'cloud' : 'local'
      groups[runtime].push(workflow)
    })

    return ['local', 'cloud']
      .map((groupId) => {
        const workflows = groups[groupId]
        if (workflows.length === 0) return null
        return {
          ...WORKFLOW_RUNTIME_GROUPS[groupId],
          workflows,
        }
      })
      .filter(Boolean)
  }, [currentCategoryWorkflows])

  // When category changes, pick default workflow
  useEffect(() => {
    // Imported template ids live outside the static category lists — don't
    // stomp them back to a builtin default.
    if (isImportedWorkflowId(workflowId)) return
    if (currentCategoryWorkflows.length > 0 && !currentCategoryWorkflows.find((workflow) => workflow.id === workflowId)) {
      setWorkflowId(currentCategoryWorkflows[0].id)
    }
  }, [currentCategoryWorkflows, workflowId])

  const handleWorkflowManifestSelect = useCallback((manifest) => {
    if (!manifest) return

    setSelectedWorkflowManifestId(manifest.id)
    setWorkflowRoute(manifest.route === 'local' || manifest.route === 'cloud' ? 'featured' : (manifest.route || 'featured'))
    setFormError(null)
    setWorkflowDetailOpen(true)

    if (manifest.mode === 'create') {
      setGenerationMode('yolo')
      const createTitle = String(manifest.title || '').toLowerCase()
      setYoloCreationType(
        manifest.id === 'short-film-easy-mode' || createTitle.includes('short')
          ? 'short-film'
          : createTitle.includes('music')
            ? 'music'
            : 'ad'
      )
      if (manifest.id === 'product-ad-easy-mode' || manifest.id === 'business-ad-creator' || manifest.id === 'ugc-ad-creator') {
        setYoloAdStoryboardSource('cloud')
        setYoloAdStoryboardTier('quality')
        setYoloAdVideoSource('local')
        setYoloAdVideoTier('quality')
        setYoloAdLocalVideoWorkflowId('ltx23-i2v')
        setYoloAnglesPerShot(1)
        setYoloTakesPerAngle(1)
        setYoloVideoFps(24)
        setResolution({ width: 720, height: 1280 })
        setImageResolution({ width: 720, height: 1280 })
      }
      return
    }

    setGenerationMode('single')
    // Imported templates are not queueable until their field bindings land,
    // but selecting one must still drive the dependency check so Set up works.
    if (!manifest.workflowId || (!manifest.runnable && !manifest.imported)) {
      setFormError('This workflow is in the catalog as a preview. Add its workflow graph and bindings before queueing it.')
      return
    }

    const nextCategory = manifest.outputType === 'audio'
      ? 'audio'
      : manifest.outputType === 'image'
        ? 'image'
        : 'video'
    setCategory(nextCategory)
    setWorkflowId(manifest.workflowId)
  }, [])

  const handleWorkflowRouteChange = useCallback((nextRoute) => {
    setWorkflowRoute(nextRoute)
    setWorkflowDetailOpen(false)
    setSelectedComfyTemplate(null)
  }, [])


  useEffect(() => {
    if (generationMode !== 'single' || category !== 'video' || videoDurationPresets.length === 0) return
    if (videoDurationPresets.includes(Number(duration))) return

    setDuration(videoDurationPresets.reduce((closest, candidate) => (
      Math.abs(candidate - duration) < Math.abs(closest - duration) ? candidate : closest
    ), videoDurationPresets[0]))
  }, [category, duration, generationMode, videoDurationPresets])

  useEffect(() => {
    if (generationMode !== 'single' || category !== 'video' || ['ltx23-i2v', 'ltx23-ia2v', 'ltx23-t2v'].includes(workflowId)) return
    if (resolution.width === 3840 && resolution.height === 2160) {
      setResolution({ width: 1920, height: 1080 })
    } else if (resolution.width === 2160 && resolution.height === 3840) {
      setResolution({ width: 1080, height: 1920 })
    }
  }, [category, generationMode, resolution.height, resolution.width, workflowId])

  useEffect(() => {
    setFormError(null)
  }, [generationMode, yoloCreationType])

  useEffect(() => {
    if (generationMode !== 'yolo') return
    setDirectorSubTab((prev) => (prev === 'setup' ? prev : 'setup'))
  }, [generationMode, yoloCreationType])

  useEffect(() => {
    setOpenWorkflowHint('')
  }, [workflowId, generationMode, category])

  useEffect(() => {
    const manifest = getWorkflowManifestByWorkflowId(workflowId)
    if (!manifest) return
    setSelectedWorkflowManifestId(manifest.id)
    setWorkflowRoute(manifest.route === 'local' || manifest.route === 'cloud' ? 'featured' : (manifest.route || 'featured'))
  }, [workflowId])

  const runWorkflowDependencyCheck = useCallback(async () => {
    const requestVersion = dependencyCheckVersionRef.current + 1
    dependencyCheckVersionRef.current = requestVersion

    if (generationMode !== 'single' || !workflowId) {
      setDependencyCheck({
        status: 'idle',
        hasPack: false,
        hasBlockingIssues: false,
        missingNodes: [],
        missingModels: [],
        unresolvedModels: [],
        missingAuth: false,
        error: '',
        pack: null,
        checkedAt: Date.now(),
        workflowId: workflowId || '',
      })
      return null
    }

    if (!isConnected) {
      setDependencyCheck((prev) => ({
        ...prev,
        status: 'offline',
        error: '',
        checkedAt: Date.now(),
        workflowId,
      }))
      return null
    }

    setDependencyCheck((prev) => ({
      ...prev,
      status: 'checking',
      error: '',
      checkedAt: Date.now(),
      workflowId,
    }))

    const result = await checkWorkflowDependencies(workflowId)
    if (dependencyCheckVersionRef.current !== requestVersion) return null
    setDependencyCheck(result)
    return result
  }, [generationMode, workflowId, isConnected])

  useEffect(() => {
    void runWorkflowDependencyCheck()
  }, [runWorkflowDependencyCheck])

  useEffect(() => {
    const handler = () => { void runWorkflowDependencyCheck() }
    window.addEventListener(COMFY_PARTNER_KEY_CHANGED_EVENT, handler)
    return () => window.removeEventListener(COMFY_PARTNER_KEY_CHANGED_EVENT, handler)
  }, [runWorkflowDependencyCheck])

  const workflowSetupFlow = useWorkflowSetupFlow({
    dependencyCheck,
    isConnected,
    recheck: runWorkflowDependencyCheck,
  })

  useEffect(() => {
    void loadImportedWorkflowsFromDisk()
  }, [])

  useEffect(() => {
    const handler = () => setImportedWorkflowsVersion((version) => version + 1)
    window.addEventListener(IMPORTED_WORKFLOWS_CHANGED_EVENT, handler)
    return () => window.removeEventListener(IMPORTED_WORKFLOWS_CHANGED_EVENT, handler)
  }, [])


  const validateDependenciesForQueue = useCallback(async (workflowIds, queueLabel) => {
    const normalizedIds = Array.from(new Set(
      (Array.isArray(workflowIds) ? workflowIds : [])
        .map((workflow) => String(workflow || '').trim())
        .filter(Boolean)
    ))
    if (normalizedIds.length === 0) return true

    setYoloDependencyCheckInProgress(true)
    try {
      const results = await Promise.all(normalizedIds.map((workflow) => checkWorkflowDependencies(workflow)))
      setYoloDependencyPanel({
        status: getDependencyAggregateStatus(results),
        byWorkflow: buildDependencyResultMap(results),
        checkedAt: Date.now(),
        error: '',
      })

      const blocked = results.filter((result) => result?.hasPack && result?.hasBlockingIssues)
      if (blocked.length > 0) {
        const summary = blocked.map(summarizeBlockingDependency).join('; ')
        setFormError(`Cannot queue ${queueLabel}. Missing dependencies: ${summary}.`)
        addComfyLog('error', `Blocked ${queueLabel}: ${summary}`)
        return false
      }

      const failures = results.filter((result) => result?.status === 'error')
      if (failures.length > 0) {
        addComfyLog(
          'error',
          `${queueLabel}: dependency check unavailable for ${failures.length} workflow${failures.length === 1 ? '' : 's'}. Queueing continues.`
        )
      }
      return true
    } catch (error) {
      setYoloDependencyPanel((prev) => ({
        ...prev,
        status: 'error',
        checkedAt: Date.now(),
        error: error instanceof Error ? error.message : String(error || 'Dependency check failed'),
      }))
      addComfyLog('error', `${queueLabel}: dependency check failed. Queueing continues.`)
      return true
    } finally {
      setYoloDependencyCheckInProgress(false)
    }
  }, [addComfyLog])

  const handleCopyDependencyReport = useCallback(async () => {
    const text = buildMissingDependencyClipboardText(dependencyCheck)
    try {
      await copyTextToClipboard(text)
      addComfyLog('info', 'Dependency report copied to clipboard.')
    } catch (_) {
      setFormError('Could not copy dependency report. Copy manually from the checklist.')
    }
  }, [addComfyLog, dependencyCheck])

  const handleOpenCurrentWorkflowInComfyUi = useCallback(async () => {
    if (generationMode !== 'single') return

    const result = await openBundledWorkflowInComfyUi(workflowId)
    if (result.success) {
      setOpenWorkflowHint(result.hint || 'Loaded workflow in the embedded ComfyUI tab.')
      setFormError(null)
      addComfyLog('info', `Loaded ${getWorkflowDisplayLabel(workflowId)} into the embedded ComfyUI tab.`)
      return
    }

    setFormError(result.error || 'Could not open workflow in ComfyUI.')
    setOpenWorkflowHint('')
  }, [addComfyLog, generationMode, workflowId])

  const dependencyCheckInProgress = generationMode === 'single' && dependencyCheck.status === 'checking'
  const hasBlockingDependencies = generationMode === 'single' && dependencyCheck.hasBlockingIssues
  const baseGenerateDisabled = (
    (!isConnected && !allowQueueWhileWaiting)
    || (generationMode === 'single' && selectedWorkflowManifest && !selectedWorkflowManifest.runnable)
    || (generationMode === 'single' && (dependencyCheckInProgress || hasBlockingDependencies))
    || (generationMode === 'yolo' && yoloDependencyCheckInProgress)
  )

  // Build full prompt with tags
  const fullPrompt = useMemo(() => {
    const tagStr = selectedTags.length > 0 ? selectedTags.join(', ') + '. ' : ''
    return tagStr + prompt
  }, [prompt, selectedTags])

  // Frame count helper
  const getFrameCount = () => Math.round(duration * fps) + 1

  const isYoloMusicMode = generationMode === 'yolo' && yoloCreationType === 'music'
  const isYoloShortFilmMode = generationMode === 'yolo' && yoloCreationType === 'short-film'
  const yoloModeKey = isYoloMusicMode ? 'music' : isYoloShortFilmMode ? 'short-film' : 'ad'
  const yoloModeLabel = isYoloMusicMode ? 'Music Video' : isYoloShortFilmMode ? 'Short Film' : 'Ad'
  const isAdEasyMode = generationMode === 'yolo'
    && yoloCreationType === 'ad'
    && selectedWorkflowManifest?.id === 'product-ad-easy-mode'
  const isBusinessAdCreator = generationMode === 'yolo'
    && yoloCreationType === 'ad'
    && selectedWorkflowManifest?.id === 'business-ad-creator'
  const isUgcAdCreator = generationMode === 'yolo'
    && yoloCreationType === 'ad'
    && selectedWorkflowManifest?.id === 'ugc-ad-creator'
  const ActiveAdEasyComponent = isUgcAdCreator ? UGCAdCreator : isBusinessAdCreator ? BusinessAdCreator : AdEasyMode
  // Active-target plan for music mode: null id → master, otherwise the alt
  // slot's own plan[]. Defined inline here (instead of reusing the richer
  // yoloMusicActiveAltScript memo below) to avoid a declaration-order
  // dependency — this block runs before that memo is defined.
  const yoloMusicActiveTargetPlan = useMemo(() => {
    if (!yoloMusicActiveScriptId) return yoloMusicPlan
    const slot = yoloMusicAltScripts.find((entry) => entry.id === yoloMusicActiveScriptId)
    return Array.isArray(slot?.plan) ? slot.plan : []
  }, [yoloMusicActiveScriptId, yoloMusicAltScripts, yoloMusicPlan])
  const yoloActivePlan = isYoloMusicMode ? yoloMusicActiveTargetPlan : yoloPlan
  const yoloCanEditScenes = yoloActivePlan.length > 0
  // Music-mode plan setter: dispatches writes to master state or the active
  // alt slot's plan[]. Supports both "new value" and "(prev) => next" forms so
  // it's a drop-in replacement for the raw React setter used by updateYoloShot.
  const setYoloActiveMusicPlan = useCallback((planOrUpdater) => {
    if (!yoloMusicActiveScriptId) {
      setYoloMusicPlan(planOrUpdater)
      return
    }
    const targetId = yoloMusicActiveScriptId
    setYoloMusicAltScripts((prev) => prev.map((entry) => {
      if (entry.id !== targetId) return entry
      const nextPlan = typeof planOrUpdater === 'function'
        ? planOrUpdater(Array.isArray(entry.plan) ? entry.plan : [])
        : planOrUpdater
      return { ...entry, plan: Array.isArray(nextPlan) ? nextPlan : [] }
    }))
  }, [yoloMusicActiveScriptId])
  const setYoloActivePlan = isYoloMusicMode ? setYoloActiveMusicPlan : setYoloPlan
  const yoloActiveTargetDuration = isYoloMusicMode ? yoloMusicTargetDuration : yoloTargetDuration
  // Music-video mode flattens to exactly one shot per scene, one angle, one take.
  // Per-shot length is driven by the `Length:` field inside the director script
  // (parsed per-shot) instead of multiplication across angle/take dimensions.
  // These `yoloActive*` forks are only read by the Ad-style UI which is hidden
  // in music mode, but we still surface sane values so any shared progress/
  // summary code that reads them does not explode on nulls.
  const yoloActiveShotsPerScene = isYoloMusicMode ? 1 : yoloShotsPerScene
  const yoloActiveAnglesPerShot = isYoloMusicMode ? 1 : yoloAnglesPerShot
  const yoloActiveTakesPerAngle = isYoloMusicMode ? 1 : yoloTakesPerAngle
  const yoloActiveStyleNotes = isYoloMusicMode ? yoloMusicStyleNotes : yoloStyleNotes
  const yoloAdProductAsset = useMemo(
    () => assets.find((asset) => asset?.id === yoloAdProductAssetId && asset?.type === 'image') || null,
    [assets, yoloAdProductAssetId]
  )
  const yoloAdModelAsset = useMemo(
    () => assets.find((asset) => asset?.id === yoloAdModelAssetId && asset?.type === 'image') || null,
    [assets, yoloAdModelAssetId]
  )
  const yoloAdVoiceoverAsset = useMemo(
    () => assets.find((asset) => asset?.id === yoloAdVoiceoverAssetId && asset?.type === 'audio') || null,
    [assets, yoloAdVoiceoverAssetId]
  )
  const yoloSelectedAdFormatPreset = useMemo(
    () => YOLO_AD_FORMAT_PRESETS.find((preset) => preset.id === yoloAdFormatPreset) || YOLO_AD_FORMAT_PRESETS[0],
    [yoloAdFormatPreset]
  )
  const yoloSelectedAdPlatformPreset = useMemo(
    () => YOLO_AD_PLATFORM_PRESETS.find((preset) => preset.id === yoloAdPlatformPreset) || YOLO_AD_PLATFORM_PRESETS[0],
    [yoloAdPlatformPreset]
  )
  const yoloAdHasReferenceAnchors = Boolean(yoloAdProductAsset || yoloAdModelAsset)
  // Music-video artist reference (legacy single-artist field). Auto-migrated
  // into the cast on first render — see the effect just below.
  const yoloMusicArtistAsset = useMemo(
    () => assets.find((asset) => asset?.id === yoloMusicArtistAssetId && asset?.type === 'image') || null,
    [assets, yoloMusicArtistAssetId]
  )
  // Audio asset for the currently-selected song. Used by the planner to
  // bound the coverage report against the real song length (Phase 8) and
  // by the LLM-prompt builder to mention duration in the brief.
  const yoloMusicAudioAssets = useMemo(
    () => assets.filter((asset) => asset?.type === 'audio'),
    [assets]
  )
  const yoloMusicAudioAsset = useMemo(
    () => yoloMusicAudioAssets.find((asset) => asset?.id === yoloMusicAudioAssetId) || null,
    [yoloMusicAudioAssets, yoloMusicAudioAssetId]
  )
  const yoloMusicSongDurationSeconds = useMemo(() => {
    const d = Number(yoloMusicAudioAsset?.duration)
    if (Number.isFinite(d) && d > 0) return d
    const settingsD = Number(yoloMusicAudioAsset?.settings?.duration)
    return Number.isFinite(settingsD) && settingsD > 0 ? settingsD : 0
  }, [yoloMusicAudioAsset])
  const yoloMusicBriefStyleNotes = useMemo(() => {
    const manual = String(yoloMusicStyleNotes || '').trim()
    if (manual) return manual
    const assetStyle = String(
      yoloMusicAudioAsset?.settings?.musicTags
      || yoloMusicAudioAsset?.musicTags
      || yoloMusicAudioAsset?.prompt
      || ''
    ).trim()
    const currentTags = String(musicTags || '').trim()
    const inferred = assetStyle || currentTags
    return inferred ? `Song style / genre tags: ${inferred}` : ''
  }, [musicTags, yoloMusicAudioAsset, yoloMusicStyleNotes])
  // Single-source-of-truth parse of the user-pasted Lyrics field. The field
  // auto-detects whether the paste is plain text, SRT, or LRC. When the
  // format is 'srt' or 'lrc', we consider the lyrics "timed" and the
  // planner uses the per-line timings; when the format is 'unknown' or
  // 'empty' we treat the paste as plain lyrics and fall through to the
  // legacy tagged/linear-estimate resolver.
  const yoloMusicParsedLyrics = useMemo(() => {
    const format = detectTimedLyricsFormat(yoloMusicLyrics)
    if (format === 'srt' || format === 'lrc') {
      return { ...parseTimedLyrics(yoloMusicLyrics), isTimed: true }
    }
    return { format, lines: [], error: null, isTimed: false }
  }, [yoloMusicLyrics])
  const yoloMusicProvidedLyricsLines = useMemo(
    () => getPlainMusicLyricLines(yoloMusicProvidedLyrics),
    [yoloMusicProvidedLyrics]
  )
  const handleImportYoloMusicAudio = useCallback(async () => {
    if (yoloMusicAudioImporting) return
    if (!currentProjectHandle) {
      setFormError('Open or create a project first so Velorn can import the song file.')
      addComfyLog('error', 'Song audio import requires an open project folder.')
      return
    }

    let selectedFile = null
    try {
      if (isElectron() && window.electronAPI?.selectFile) {
        selectedFile = await window.electronAPI.selectFile({
          title: 'Select song audio',
          filters: [
            { name: 'Audio Files', extensions: ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'opus'] },
            { name: 'All Files', extensions: ['*'] },
          ],
        })
      } else {
        selectedFile = await new Promise((resolve) => {
          const input = document.createElement('input')
          input.type = 'file'
          input.accept = 'audio/*,.mp3,.wav,.m4a,.aac,.flac,.ogg,.opus'
          input.onchange = () => resolve(input.files?.[0] || null)
          input.click()
        })
      }
    } catch (error) {
      const message = error?.message || 'Unknown file picker error'
      setFormError(`Could not open song audio picker: ${message}`)
      addComfyLog('error', `Could not open song audio picker: ${message}`)
      return
    }
    if (!selectedFile) return

    setFormError(null)
    setYoloMusicAudioImporting(true)

    try {
      const assetInfo = await importAsset(currentProjectHandle, selectedFile, 'audio')
      const sessionUrl = typeof selectedFile !== 'string' ? URL.createObjectURL(selectedFile) : null
      const newAsset = addAsset({
        ...assetInfo,
        type: 'audio',
        url: sessionUrl || assetInfo.url,
        settings: {
          ...(assetInfo.settings || {}),
          duration: assetInfo.duration,
        },
      })
      setYoloMusicAudioAssetId(newAsset.id)
      await saveProject?.()
      addComfyLog('status', `Imported song audio: ${newAsset.name || 'audio file'}`)
    } catch (error) {
      const message = error?.message || 'Unknown import error'
      setFormError(`Could not import song audio: ${message}`)
      addComfyLog('error', `Could not import song audio: ${message}`)
    } finally {
      setYoloMusicAudioImporting(false)
    }
  }, [
    addAsset,
    addComfyLog,
    currentProjectHandle,
    saveProject,
    yoloMusicAudioImporting,
  ])
  const handleImportYoloMusicCastImage = useCallback(async () => {
    if (yoloMusicCastImageImporting) return null
    if (!currentProjectHandle) {
      setFormError('Open or create a project first so Velorn can import the reference image.')
      addComfyLog('error', 'Cast reference import requires an open project folder.')
      return null
    }

    let selectedFile = null
    try {
      if (isElectron() && window.electronAPI?.selectFile) {
        selectedFile = await window.electronAPI.selectFile({
          title: 'Select cast reference image',
          filters: [
            { name: 'Image Files', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tif', 'tiff'] },
            { name: 'All Files', extensions: ['*'] },
          ],
        })
      } else {
        selectedFile = await new Promise((resolve) => {
          const input = document.createElement('input')
          input.type = 'file'
          input.accept = 'image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp,.tif,.tiff'
          input.onchange = () => resolve(input.files?.[0] || null)
          input.click()
        })
      }
    } catch (error) {
      const message = error?.message || 'Unknown file picker error'
      setFormError(`Could not open reference image picker: ${message}`)
      addComfyLog('error', `Could not open reference image picker: ${message}`)
      return null
    }
    if (!selectedFile) return null
    if (typeof selectedFile !== 'string' && selectedFile.type && !String(selectedFile.type).startsWith('image/')) {
      const message = 'Only image files can be used as cast references.'
      setFormError(message)
      addComfyLog('error', message)
      return null
    }

    setFormError(null)
    setYoloMusicCastImageImporting(true)

    try {
      const assetInfo = await importAsset(currentProjectHandle, selectedFile, 'images')
      const sessionUrl = typeof selectedFile !== 'string'
        ? URL.createObjectURL(selectedFile)
        : assetInfo.path
          ? await getProjectFileUrl(currentProjectHandle, assetInfo.path)
          : null
      const newAsset = addAsset({
        ...assetInfo,
        type: 'image',
        url: sessionUrl || assetInfo.url || '',
        isImported: true,
        settings: {
          ...(assetInfo.settings || {}),
          width: assetInfo.width,
          height: assetInfo.height,
        },
      })
      if (!newAsset) throw new Error('Could not register imported image.')

      const rawName = String(newAsset.name || assetInfo.name || 'Cast reference')
      const displayName = rawName.replace(/\.[a-z0-9]{1,8}$/i, '').replace(/[_-]+/g, ' ').trim() || 'Cast reference'
      const slug = normalizeCastSlug(displayName) || `person_${Date.now()}`
      setYoloMusicCast((prev) => {
        const list = Array.isArray(prev) ? [...prev] : []
        list.push({
          id: `cast-${Date.now()}-${list.length}`,
          slug,
          label: displayName,
          assetId: newAsset.id,
          role: list.length === 0 ? 'lead' : 'co_lead',
          notes: '',
        })
        return list
      })
      await saveProject?.()
      addComfyLog('status', `Imported cast reference image: ${newAsset.name || displayName}`)
      return newAsset
    } catch (error) {
      const message = error?.message || 'Unknown import error'
      setFormError(`Could not import cast reference image: ${message}`)
      addComfyLog('error', `Could not import cast reference image: ${message}`)
      return null
    } finally {
      setYoloMusicCastImageImporting(false)
    }
  }, [
    addAsset,
    addComfyLog,
    currentProjectHandle,
    saveProject,
    yoloMusicCastImageImporting,
  ])
  const createYoloMusicCustomKeyframeStarter = useCallback(async () => {
    const starter = {
      '1': {
        class_type: 'LoadImage',
        inputs: {
          image: '',
        },
        _meta: {
          title: 'VELORN_INPUT_IMAGE',
        },
      },
      '2': {
        class_type: 'PrimitiveStringMultiline',
        inputs: {
          value: 'Velorn will inject the shot keyframe prompt here.',
        },
        _meta: {
          title: 'VELORN_PROMPT',
        },
      },
      '3': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 0,
        },
        _meta: {
          title: 'VELORN_SEED',
        },
      },
      '4': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 1280,
        },
        _meta: {
          title: 'VELORN_WIDTH',
        },
      },
      '5': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 720,
        },
        _meta: {
          title: 'VELORN_HEIGHT',
        },
      },
      '6': {
        class_type: 'ImageScale',
        inputs: {
          image: ['1', 0],
          upscale_method: 'lanczos',
          width: ['4', 0],
          height: ['5', 0],
          crop: 'center',
        },
        _meta: {
          title: 'Velorn Output Resize',
        },
      },
      '7': {
        class_type: 'SaveImage',
        inputs: {
          images: ['6', 0],
          filename_prefix: 'image/custom_keyframe_starter',
        },
        _meta: {
          title: 'VELORN_OUTPUT_IMAGE',
        },
      },
    }
    const validation = validateCustomKeyframeWorkflow(starter)
    return {
      name: 'Velorn custom keyframe starter',
      workflow: starter,
      jsonText: JSON.stringify(starter, null, 2),
      validation,
    }
  }, [])

  // Prompt-only starter for the reference-free b-roll fallback slot: no
  // VELORN_INPUT_IMAGE (nothing is uploaded for these shots), EmptyImage is a
  // placeholder the user swaps for their text-to-image pipeline.
  const createYoloMusicBrollFallbackStarter = useCallback(async () => {
    const starter = {
      '1': {
        class_type: 'PrimitiveStringMultiline',
        inputs: {
          value: 'Velorn will inject the b-roll keyframe prompt here.',
        },
        _meta: {
          title: 'VELORN_PROMPT',
        },
      },
      '2': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 0,
        },
        _meta: {
          title: 'VELORN_SEED',
        },
      },
      '3': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 1280,
        },
        _meta: {
          title: 'VELORN_WIDTH',
        },
      },
      '4': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 720,
        },
        _meta: {
          title: 'VELORN_HEIGHT',
        },
      },
      '5': {
        class_type: 'EmptyImage',
        inputs: {
          width: ['3', 0],
          height: ['4', 0],
          batch_size: 1,
          color: 0,
        },
        _meta: {
          title: 'Velorn Placeholder (replace with your text-to-image pipeline)',
        },
      },
      '6': {
        class_type: 'ImageScale',
        inputs: {
          image: ['5', 0],
          upscale_method: 'lanczos',
          width: ['3', 0],
          height: ['4', 0],
          crop: 'center',
        },
        _meta: {
          title: 'Velorn Output Resize',
        },
      },
      '7': {
        class_type: 'SaveImage',
        inputs: {
          images: ['6', 0],
          filename_prefix: 'image/custom_broll_fallback_starter',
        },
        _meta: {
          title: 'VELORN_OUTPUT_IMAGE',
        },
      },
    }
    const validation = validateCustomKeyframeWorkflow(starter, { requireInputImage: false, forbidInputImage: true })
    return {
      name: 'Velorn b-roll fallback starter',
      workflow: starter,
      jsonText: JSON.stringify(starter, null, 2),
      validation,
    }
  }, [])

  const createYoloAdCustomKeyframeStarter = useCallback(async () => {
    const starter = {
      '1': {
        class_type: 'LoadImage',
        inputs: {
          image: '',
        },
        _meta: {
          title: 'VELORN_INPUT_IMAGE',
        },
      },
      '2': {
        class_type: 'PrimitiveStringMultiline',
        inputs: {
          value: 'Velorn will inject the ad shot keyframe prompt here.',
        },
        _meta: {
          title: 'VELORN_PROMPT',
        },
      },
      '3': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 0,
        },
        _meta: {
          title: 'VELORN_SEED',
        },
      },
      '4': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 1280,
        },
        _meta: {
          title: 'VELORN_WIDTH',
        },
      },
      '5': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 720,
        },
        _meta: {
          title: 'VELORN_HEIGHT',
        },
      },
      '6': {
        class_type: 'ImageScale',
        inputs: {
          image: ['1', 0],
          upscale_method: 'lanczos',
          width: ['4', 0],
          height: ['5', 0],
          crop: 'center',
        },
        _meta: {
          title: 'Velorn Output Resize',
        },
      },
      '7': {
        class_type: 'SaveImage',
        inputs: {
          images: ['6', 0],
          filename_prefix: 'image/custom_ad_keyframe_starter',
        },
        _meta: {
          title: 'VELORN_OUTPUT_IMAGE',
        },
      },
    }
    const validation = validateCustomKeyframeWorkflow(starter, { requireInputImage: false })
    return {
      name: 'Velorn custom ad keyframe starter',
      workflow: starter,
      jsonText: JSON.stringify(starter, null, 2),
      validation,
    }
  }, [])

  const createYoloMusicCustomVideoStarter = useCallback(async () => {
    const starter = {
      '1': {
        class_type: 'LoadImage',
        inputs: {
          image: '',
        },
        _meta: {
          title: 'VELORN_INPUT_IMAGE',
        },
      },
      '2': {
        class_type: 'PrimitiveStringMultiline',
        inputs: {
          value: 'Velorn will inject the shot video prompt here.',
        },
        _meta: {
          title: 'VELORN_PROMPT',
        },
      },
      '3': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 0,
        },
        _meta: {
          title: 'VELORN_SEED',
        },
      },
      '4': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 1280,
        },
        _meta: {
          title: 'VELORN_WIDTH',
        },
      },
      '5': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 720,
        },
        _meta: {
          title: 'VELORN_HEIGHT',
        },
      },
      '6': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 24,
        },
        _meta: {
          title: 'VELORN_FPS',
        },
      },
      '7': {
        class_type: 'PrimitiveFloat',
        inputs: {
          value: 5,
        },
        _meta: {
          title: 'VELORN_DURATION',
        },
      },
      '8': {
        class_type: 'LoadAudio',
        inputs: {
          audio: '',
        },
        _meta: {
          title: 'VELORN_AUDIO',
        },
      },
      '9': {
        class_type: 'ImageScale',
        inputs: {
          image: ['1', 0],
          upscale_method: 'lanczos',
          width: ['4', 0],
          height: ['5', 0],
          crop: 'center',
        },
        _meta: {
          title: 'Velorn Output Resize',
        },
      },
      '10': {
        class_type: 'SaveVideo',
        inputs: {
          images: ['9', 0],
          filename_prefix: 'video/custom_video_starter',
        },
        _meta: {
          title: 'VELORN_OUTPUT_VIDEO',
        },
      },
    }
    const validation = validateCustomVideoWorkflow(starter)
    return {
      name: 'Velorn custom video starter',
      workflow: starter,
      jsonText: JSON.stringify(starter, null, 2),
      validation,
    }
  }, [])

  const selectGenerateCustomWorkflow = useCallback((kind = 'image') => {
    const isVideo = kind === 'video'
    const nextWorkflowId = isVideo ? CUSTOM_GENERATE_VIDEO_WORKFLOW_ID : CUSTOM_GENERATE_IMAGE_WORKFLOW_ID
    const manifest = getWorkflowManifestByWorkflowId(nextWorkflowId)
    setGenerationMode('single')
    setWorkflowRoute('custom')
    setCategory(isVideo ? 'video' : 'image')
    setWorkflowId(nextWorkflowId)
    setSelectedWorkflowManifestId(manifest?.id || nextWorkflowId)
  }, [])

  const readCustomWorkflowJsonFromUser = useCallback(async (title = 'Select custom ComfyUI workflow JSON') => {
    const readBrowserFile = () => new Promise((resolve) => {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = 'application/json,.json'
      input.onchange = async () => {
        const file = input.files?.[0] || null
        if (!file) {
          resolve(null)
          return
        }
        const text = await file.text()
        resolve({ name: file.name, text })
      }
      input.click()
    })

    if (isElectron() && window.electronAPI?.selectFile && window.electronAPI?.readFile) {
      const filePath = await window.electronAPI.selectFile({
        title,
        filters: [
          { name: 'ComfyUI Workflow JSON', extensions: ['json'] },
          { name: 'All Files', extensions: ['*'] },
        ],
      })
      if (!filePath) return null
      const readResult = await window.electronAPI.readFile(filePath, { encoding: 'utf8' })
      if (!readResult?.success) throw new Error(readResult?.error || 'Could not read workflow JSON')
      return {
        name: String(filePath).split(/[\\/]/).pop() || 'Custom workflow',
        text: readResult.data,
      }
    }

    return readBrowserFile()
  }, [])

  const createGenerateCustomImageStarter = useCallback(async () => {
    const starter = {
      '1': {
        class_type: 'SaveImage',
        inputs: {
          filename_prefix: 'image/custom_generate_starter',
        },
        _meta: {
          title: 'VELORN_OUTPUT_IMAGE',
        },
      },
    }
    const validation = validateCustomKeyframeWorkflow(starter, {
      requireInputImage: false,
      requirePrompt: false,
      validateOptionalEndpoints: false,
    })
    return {
      name: 'Velorn custom image starter',
      workflow: starter,
      jsonText: JSON.stringify(starter, null, 2),
      validation,
    }
  }, [])

  const createGenerateCustomVideoStarter = useCallback(async () => {
    const starter = {
      '1': {
        class_type: 'LoadImage',
        inputs: {
          image: '',
        },
        _meta: {
          title: 'VELORN_INPUT_IMAGE',
        },
      },
      '2': {
        class_type: 'PrimitiveStringMultiline',
        inputs: {
          value: 'Velorn will inject the video prompt here.',
        },
        _meta: {
          title: 'VELORN_PROMPT',
        },
      },
      '3': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 0,
        },
        _meta: {
          title: 'VELORN_SEED',
        },
      },
      '4': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 1280,
        },
        _meta: {
          title: 'VELORN_WIDTH',
        },
      },
      '5': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 720,
        },
        _meta: {
          title: 'VELORN_HEIGHT',
        },
      },
      '6': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 24,
        },
        _meta: {
          title: 'VELORN_FPS',
        },
      },
      '7': {
        class_type: 'PrimitiveFloat',
        inputs: {
          value: 5,
        },
        _meta: {
          title: 'VELORN_DURATION',
        },
      },
      '8': {
        class_type: 'LoadAudio',
        inputs: {
          audio: '',
        },
        _meta: {
          title: 'VELORN_AUDIO',
        },
      },
      '9': {
        class_type: 'ImageScale',
        inputs: {
          image: ['1', 0],
          upscale_method: 'lanczos',
          width: ['4', 0],
          height: ['5', 0],
          crop: 'center',
        },
        _meta: {
          title: 'Velorn Output Resize',
        },
      },
      '10': {
        class_type: 'SaveVideo',
        inputs: {
          images: ['9', 0],
          filename_prefix: 'video/custom_generate_starter',
        },
        _meta: {
          title: 'VELORN_OUTPUT_VIDEO',
        },
      },
    }
    const validation = validateCustomVideoWorkflow(starter, { requireInputImage: false })
    return {
      name: 'Velorn custom video starter',
      workflow: starter,
      jsonText: JSON.stringify(starter, null, 2),
      validation,
    }
  }, [])

  const handleImportCustomGenerateWorkflow = useCallback(async (kind = 'image') => {
    const isVideo = kind === 'video'
    setCustomWorkflowBridgeTarget(isVideo ? 'generate-video' : 'generate-image')
    try {
      const selected = await readCustomWorkflowJsonFromUser(`Select custom ComfyUI ${isVideo ? 'video' : 'image'} workflow JSON`)
      if (!selected) return

      const workflow = JSON.parse(selected.text)
      const validation = isVideo
        ? validateCustomVideoWorkflow(workflow, { requireInputImage: false })
        : validateCustomKeyframeWorkflow(workflow, { requireInputImage: false })
      const nextState = {
        name: selected.name || 'Custom workflow',
        jsonText: JSON.stringify(workflow, null, 2),
        updatedAt: Date.now(),
      }
      if (isVideo) {
        setCustomGenerateVideoWorkflow(nextState)
      } else {
        setCustomGenerateImageWorkflow(nextState)
      }
      selectGenerateCustomWorkflow(kind)
      setFormError(validation.ok ? null : validation.message)
      addComfyLog(validation.ok ? 'ok' : 'warning', validation.ok
        ? `Loaded custom ${isVideo ? 'video' : 'image'} workflow: ${selected.name || 'Custom workflow'}`
        : `Custom ${isVideo ? 'video' : 'image'} workflow loaded but is not ready: ${validation.message}`)
    } catch (error) {
      const message = error?.message || `Could not import custom ${isVideo ? 'video' : 'image'} workflow`
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [addComfyLog, readCustomWorkflowJsonFromUser, selectGenerateCustomWorkflow])

  const handleOpenCustomGenerateWorkflowInComfyUi = useCallback(async (kind = 'image') => {
    const isVideo = kind === 'video'
    try {
      setCustomWorkflowBridgeTarget(isVideo ? 'generate-video' : 'generate-image')
      selectGenerateCustomWorkflow(kind)
      const loaded = isVideo ? customGenerateVideoWorkflow : customGenerateImageWorkflow
      const hasLoadedWorkflow = Boolean(String(loaded?.jsonText || '').trim())
      let workflow = null
      let label = ''
      let starterLoaded = false

      if (hasLoadedWorkflow) {
        workflow = JSON.parse(loaded.jsonText || '')
        label = loaded.name || `Custom ${isVideo ? 'video' : 'image'} workflow`
      } else {
        const starter = isVideo
          ? await createGenerateCustomVideoStarter()
          : await createGenerateCustomImageStarter()
        workflow = starter.workflow
        label = starter.name
        starterLoaded = true
        const nextState = {
          name: starter.name,
          jsonText: starter.jsonText,
          updatedAt: Date.now(),
        }
        if (isVideo) {
          setCustomGenerateVideoWorkflow(nextState)
        } else {
          setCustomGenerateImageWorkflow(nextState)
        }
      }

      const validation = isVideo
        ? validateCustomVideoWorkflow(workflow, { requireInputImage: false })
        : validateCustomKeyframeWorkflow(workflow, { requireInputImage: false })
      if (!validation.ok) {
        setFormError(validation.message)
        addComfyLog('warning', `Custom ${isVideo ? 'video' : 'image'} workflow is not ready: ${validation.message}`)
        return
      }

      const result = await openApiWorkflowInComfyUi(workflow, { label })
      if (result.success) {
        setFormError(null)
        addComfyLog('info', result.hint || `${starterLoaded ? 'Loaded the starter and opened' : 'Opened'} ${label} in the embedded ComfyUI tab.`)
        return
      }

      setFormError(result.error || `Could not open custom ${isVideo ? 'video' : 'image'} workflow in ComfyUI.`)
      addComfyLog('error', result.error || `Could not open custom ${isVideo ? 'video' : 'image'} workflow in ComfyUI.`)
    } catch (error) {
      const message = error?.message || `Could not open custom ${isVideo ? 'video' : 'image'} workflow in ComfyUI.`
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [
    addComfyLog,
    createGenerateCustomImageStarter,
    createGenerateCustomVideoStarter,
    customGenerateImageWorkflow,
    customGenerateVideoWorkflow,
    selectGenerateCustomWorkflow,
  ])

  const handleClearCustomGenerateWorkflow = useCallback((kind = 'image') => {
    if (kind === 'video') {
      setCustomGenerateVideoWorkflow({ ...EMPTY_CUSTOM_KEYFRAME_WORKFLOW })
    } else {
      setCustomGenerateImageWorkflow({ ...EMPTY_CUSTOM_KEYFRAME_WORKFLOW })
    }
    setFormError(null)
    addComfyLog('status', `Cleared custom ${kind === 'video' ? 'video' : 'image'} workflow.`)
  }, [addComfyLog])

  const handleImportYoloAdCustomKeyframeWorkflow = useCallback(async () => {
    setCustomWorkflowBridgeTarget('ad-keyframe')
    try {
      const selected = await readCustomWorkflowJsonFromUser('Select custom ComfyUI ad keyframe workflow JSON')
      if (!selected) return

      const workflow = JSON.parse(selected.text)
      const validation = validateCustomKeyframeWorkflow(workflow, { requireInputImage: false })
      setYoloAdCustomKeyframeWorkflow({
        name: selected.name || 'Custom ad keyframe workflow',
        jsonText: JSON.stringify(workflow, null, 2),
        updatedAt: Date.now(),
      })
      setFormError(validation.ok ? null : validation.message)
      addComfyLog(validation.ok ? 'ok' : 'warning', validation.ok
        ? `Loaded custom ad keyframe workflow: ${selected.name || 'Custom workflow'}`
        : `Custom ad keyframe workflow loaded but is not ready: ${validation.message}`)
    } catch (error) {
      const message = error?.message || 'Could not import custom ad keyframe workflow'
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [addComfyLog, readCustomWorkflowJsonFromUser])

  const handleOpenYoloAdCustomKeyframeWorkflowInComfyUi = useCallback(async () => {
    try {
      setCustomWorkflowBridgeTarget('ad-keyframe')
      const hasLoadedWorkflow = Boolean(String(yoloAdCustomKeyframeWorkflow?.jsonText || '').trim())
      let workflow = null
      let label = ''
      let starterLoaded = false

      if (hasLoadedWorkflow) {
        workflow = JSON.parse(yoloAdCustomKeyframeWorkflow.jsonText || '')
        label = yoloAdCustomKeyframeWorkflow.name || 'Custom ad keyframe workflow'
      } else {
        const starter = await createYoloAdCustomKeyframeStarter()
        workflow = starter.workflow
        label = starter.name
        starterLoaded = true
        setYoloAdCustomKeyframeWorkflow({
          name: starter.name,
          jsonText: starter.jsonText,
          updatedAt: Date.now(),
        })
      }

      const validation = validateCustomKeyframeWorkflow(workflow, { requireInputImage: false })
      if (!validation.ok) {
        setFormError(validation.message)
        addComfyLog('warning', `Custom ad keyframe workflow is not ready: ${validation.message}`)
        return
      }

      const result = await openApiWorkflowInComfyUi(workflow, { label })
      if (result.success) {
        setFormError(null)
        addComfyLog('info', result.hint || `${starterLoaded ? 'Loaded the starter and opened' : 'Opened'} ${label} in the embedded ComfyUI tab.`)
        return
      }

      setFormError(result.error || 'Could not open custom ad keyframe workflow in ComfyUI.')
      addComfyLog('error', result.error || 'Could not open custom ad keyframe workflow in ComfyUI.')
    } catch (error) {
      const message = error?.message || 'Could not open custom ad keyframe workflow in ComfyUI.'
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [
    addComfyLog,
    createYoloAdCustomKeyframeStarter,
    yoloAdCustomKeyframeWorkflow,
  ])

  const handleClearYoloAdCustomKeyframeWorkflow = useCallback(() => {
    setYoloAdCustomKeyframeWorkflow({ ...EMPTY_CUSTOM_KEYFRAME_WORKFLOW })
    setFormError(null)
    addComfyLog('status', 'Cleared custom ad keyframe workflow.')
  }, [addComfyLog])

  const handleImportYoloMusicCustomKeyframeWorkflow = useCallback(async () => {
    setCustomWorkflowBridgeTarget('music-keyframe')
    const readBrowserFile = () => new Promise((resolve) => {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = 'application/json,.json'
      input.onchange = async () => {
        const file = input.files?.[0] || null
        if (!file) {
          resolve(null)
          return
        }
        const text = await file.text()
        resolve({ name: file.name, text })
      }
      input.click()
    })

    try {
      let selected = null
      if (isElectron() && window.electronAPI?.selectFile && window.electronAPI?.readFile) {
        const filePath = await window.electronAPI.selectFile({
          title: 'Select custom ComfyUI keyframe workflow JSON',
          filters: [
            { name: 'ComfyUI Workflow JSON', extensions: ['json'] },
            { name: 'All Files', extensions: ['*'] },
          ],
        })
        if (!filePath) return
        const readResult = await window.electronAPI.readFile(filePath, { encoding: 'utf8' })
        if (!readResult?.success) throw new Error(readResult?.error || 'Could not read workflow JSON')
        selected = {
          name: String(filePath).split(/[\\/]/).pop() || 'Custom workflow',
          text: readResult.data,
        }
      } else {
        selected = await readBrowserFile()
        if (!selected) return
      }

      const workflow = JSON.parse(selected.text)
      const validation = validateCustomKeyframeWorkflow(workflow, { requireInputImage: false })
      setYoloMusicCustomKeyframeWorkflow({
        name: selected.name || 'Custom workflow',
        jsonText: JSON.stringify(workflow, null, 2),
        updatedAt: Date.now(),
      })
      setYoloMusicKeyframeWorkflowId(CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID)
      setFormError(validation.ok ? null : validation.message)
      addComfyLog(validation.ok ? 'ok' : 'warning', validation.ok
        ? `Loaded custom keyframe workflow: ${selected.name || 'Custom workflow'}`
        : `Custom keyframe workflow loaded but is not ready: ${validation.message}`)
    } catch (error) {
      const message = error?.message || 'Could not import custom workflow'
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [addComfyLog, setYoloMusicKeyframeWorkflowId])

  const handleOpenYoloMusicCustomKeyframeWorkflowInComfyUi = useCallback(async () => {
    try {
      setCustomWorkflowBridgeTarget('music-keyframe')
      const hasLoadedWorkflow = Boolean(String(yoloMusicCustomKeyframeWorkflow?.jsonText || '').trim())
      let workflow = null
      let label = ''
      let starterLoaded = false

      if (hasLoadedWorkflow) {
        workflow = JSON.parse(yoloMusicCustomKeyframeWorkflow.jsonText || '')
        label = yoloMusicCustomKeyframeWorkflow.name || 'Custom keyframe workflow'
      } else {
        const starter = await createYoloMusicCustomKeyframeStarter()
        workflow = starter.workflow
        label = starter.name
        starterLoaded = true
        setYoloMusicCustomKeyframeWorkflow({
          name: starter.name,
          jsonText: starter.jsonText,
          updatedAt: Date.now(),
        })
        setYoloMusicKeyframeWorkflowId(CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID)
      }

      const validation = validateCustomKeyframeWorkflow(workflow, { requireInputImage: false })
      if (!validation.ok) {
        setFormError(validation.message)
        addComfyLog('warning', `Custom keyframe workflow is not ready: ${validation.message}`)
        return
      }

      const result = await openApiWorkflowInComfyUi(workflow, { label })
      if (result.success) {
        setFormError(null)
        addComfyLog('info', result.hint || `${starterLoaded ? 'Loaded the starter and opened' : 'Opened'} ${label} in the embedded ComfyUI tab.`)
        return
      }

      setFormError(result.error || 'Could not open custom workflow in ComfyUI.')
      addComfyLog('error', result.error || 'Could not open custom workflow in ComfyUI.')
    } catch (error) {
      const message = error?.message || 'Could not open custom workflow in ComfyUI.'
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [
    addComfyLog,
    createYoloMusicCustomKeyframeStarter,
    setYoloMusicKeyframeWorkflowId,
    yoloMusicCustomKeyframeWorkflow,
  ])

  const handleClearYoloMusicCustomKeyframeWorkflow = useCallback(() => {
    setYoloMusicCustomKeyframeWorkflow({ ...EMPTY_CUSTOM_KEYFRAME_WORKFLOW })
    setFormError(null)
    addComfyLog('status', 'Cleared custom keyframe workflow.')
  }, [addComfyLog])

  const handleImportYoloMusicBrollFallbackWorkflow = useCallback(async () => {
    setCustomWorkflowBridgeTarget('music-broll-fallback')
    const readBrowserFile = () => new Promise((resolve) => {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = 'application/json,.json'
      input.onchange = async () => {
        const file = input.files?.[0] || null
        if (!file) {
          resolve(null)
          return
        }
        const text = await file.text()
        resolve({ name: file.name, text })
      }
      input.click()
    })

    try {
      let selected = null
      if (isElectron() && window.electronAPI?.selectFile && window.electronAPI?.readFile) {
        const filePath = await window.electronAPI.selectFile({
          title: 'Select prompt-only ComfyUI b-roll fallback workflow JSON',
          filters: [
            { name: 'ComfyUI Workflow JSON', extensions: ['json'] },
            { name: 'All Files', extensions: ['*'] },
          ],
        })
        if (!filePath) return
        const readResult = await window.electronAPI.readFile(filePath, { encoding: 'utf8' })
        if (!readResult?.success) throw new Error(readResult?.error || 'Could not read workflow JSON')
        selected = {
          name: String(filePath).split(/[\\/]/).pop() || 'Custom workflow',
          text: readResult.data,
        }
      } else {
        selected = await readBrowserFile()
        if (!selected) return
      }

      const workflow = JSON.parse(selected.text)
      const validation = validateCustomKeyframeWorkflow(workflow, { requireInputImage: false, forbidInputImage: true })
      setYoloMusicBrollFallbackWorkflow({
        name: selected.name || 'Custom workflow',
        jsonText: JSON.stringify(workflow, null, 2),
        updatedAt: Date.now(),
      })
      setYoloMusicBrollFallbackWorkflowId(CUSTOM_MUSIC_BROLL_FALLBACK_WORKFLOW_ID)
      setFormError(validation.ok ? null : validation.message)
      addComfyLog(validation.ok ? 'ok' : 'warning', validation.ok
        ? `Loaded custom b-roll fallback workflow: ${selected.name || 'Custom workflow'}`
        : `B-roll fallback workflow loaded but is not ready: ${validation.message}`)
    } catch (error) {
      const message = error?.message || 'Could not import custom workflow'
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [addComfyLog])

  const handleOpenYoloMusicBrollFallbackWorkflowInComfyUi = useCallback(async () => {
    try {
      setCustomWorkflowBridgeTarget('music-broll-fallback')
      const hasLoadedWorkflow = Boolean(String(yoloMusicBrollFallbackWorkflow?.jsonText || '').trim())
      let workflow = null
      let label = ''
      let starterLoaded = false

      if (hasLoadedWorkflow) {
        workflow = JSON.parse(yoloMusicBrollFallbackWorkflow.jsonText || '')
        label = yoloMusicBrollFallbackWorkflow.name || 'Custom b-roll fallback workflow'
      } else {
        const starter = await createYoloMusicBrollFallbackStarter()
        workflow = starter.workflow
        label = starter.name
        starterLoaded = true
        setYoloMusicBrollFallbackWorkflow({
          name: starter.name,
          jsonText: starter.jsonText,
          updatedAt: Date.now(),
        })
        setYoloMusicBrollFallbackWorkflowId(CUSTOM_MUSIC_BROLL_FALLBACK_WORKFLOW_ID)
      }

      const validation = validateCustomKeyframeWorkflow(workflow, { requireInputImage: false, forbidInputImage: true })
      if (!validation.ok) {
        setFormError(validation.message)
        addComfyLog('warning', `B-roll fallback workflow is not ready: ${validation.message}`)
        return
      }

      const result = await openApiWorkflowInComfyUi(workflow, { label })
      if (result.success) {
        setFormError(null)
        addComfyLog('info', result.hint || `${starterLoaded ? 'Loaded the starter and opened' : 'Opened'} ${label} in the embedded ComfyUI tab.`)
        return
      }

      setFormError(result.error || 'Could not open custom workflow in ComfyUI.')
      addComfyLog('error', result.error || 'Could not open custom workflow in ComfyUI.')
    } catch (error) {
      const message = error?.message || 'Could not open custom workflow in ComfyUI.'
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [
    addComfyLog,
    createYoloMusicBrollFallbackStarter,
    yoloMusicBrollFallbackWorkflow,
  ])

  const handleClearYoloMusicBrollFallbackWorkflow = useCallback(() => {
    setYoloMusicBrollFallbackWorkflow({ ...EMPTY_CUSTOM_KEYFRAME_WORKFLOW })
    setFormError(null)
    addComfyLog('status', 'Cleared custom b-roll fallback workflow.')
  }, [addComfyLog])

  const handleImportYoloMusicCustomVideoWorkflow = useCallback(async () => {
    setCustomWorkflowBridgeTarget('music-video')
    const readBrowserFile = () => new Promise((resolve) => {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = 'application/json,.json'
      input.onchange = async () => {
        const file = input.files?.[0] || null
        if (!file) {
          resolve(null)
          return
        }
        const text = await file.text()
        resolve({ name: file.name, text })
      }
      input.click()
    })

    try {
      let selected = null
      if (isElectron() && window.electronAPI?.selectFile && window.electronAPI?.readFile) {
        const filePath = await window.electronAPI.selectFile({
          title: 'Select custom ComfyUI video workflow JSON',
          filters: [
            { name: 'ComfyUI Workflow JSON', extensions: ['json'] },
            { name: 'All Files', extensions: ['*'] },
          ],
        })
        if (!filePath) return
        const readResult = await window.electronAPI.readFile(filePath, { encoding: 'utf8' })
        if (!readResult?.success) throw new Error(readResult?.error || 'Could not read workflow JSON')
        selected = {
          name: String(filePath).split(/[\\/]/).pop() || 'Custom workflow',
          text: readResult.data,
        }
      } else {
        selected = await readBrowserFile()
        if (!selected) return
      }

      const workflow = JSON.parse(selected.text)
      const validation = validateCustomVideoWorkflow(workflow)
      setYoloMusicCustomVideoWorkflow({
        name: selected.name || 'Custom workflow',
        jsonText: JSON.stringify(workflow, null, 2),
        updatedAt: Date.now(),
      })
      setYoloMusicVideoWorkflowId(CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
      setFormError(validation.ok ? null : validation.message)
      addComfyLog(validation.ok ? 'ok' : 'warning', validation.ok
        ? `Loaded custom video workflow: ${selected.name || 'Custom workflow'}`
        : `Custom video workflow loaded but is not ready: ${validation.message}`)
    } catch (error) {
      const message = error?.message || 'Could not import custom video workflow'
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [addComfyLog, setYoloMusicVideoWorkflowId])

  const handleOpenYoloMusicCustomVideoWorkflowInComfyUi = useCallback(async () => {
    try {
      setCustomWorkflowBridgeTarget('music-video')
      const hasLoadedWorkflow = Boolean(String(yoloMusicCustomVideoWorkflow?.jsonText || '').trim())
      let workflow = null
      let label = ''
      let starterLoaded = false

      if (hasLoadedWorkflow) {
        workflow = JSON.parse(yoloMusicCustomVideoWorkflow.jsonText || '')
        label = yoloMusicCustomVideoWorkflow.name || 'Custom video workflow'
      } else {
        const starter = await createYoloMusicCustomVideoStarter()
        workflow = starter.workflow
        label = starter.name
        starterLoaded = true
        setYoloMusicCustomVideoWorkflow({
          name: starter.name,
          jsonText: starter.jsonText,
          updatedAt: Date.now(),
        })
        setYoloMusicVideoWorkflowId(CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
      }

      const validation = validateCustomVideoWorkflow(workflow)
      if (!validation.ok) {
        setFormError(validation.message)
        addComfyLog('warning', `Custom video workflow is not ready: ${validation.message}`)
        return
      }

      const result = await openApiWorkflowInComfyUi(workflow, { label })
      if (result.success) {
        setFormError(null)
        addComfyLog('info', result.hint || `${starterLoaded ? 'Loaded the starter and opened' : 'Opened'} ${label} in the embedded ComfyUI tab.`)
        return
      }

      setFormError(result.error || 'Could not open custom video workflow in ComfyUI.')
      addComfyLog('error', result.error || 'Could not open custom video workflow in ComfyUI.')
    } catch (error) {
      const message = error?.message || 'Could not open custom video workflow in ComfyUI.'
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [
    addComfyLog,
    createYoloMusicCustomVideoStarter,
    setYoloMusicVideoWorkflowId,
    yoloMusicCustomVideoWorkflow,
  ])

  const handleClearYoloMusicCustomVideoWorkflow = useCallback(() => {
    setYoloMusicCustomVideoWorkflow({ ...EMPTY_CUSTOM_KEYFRAME_WORKFLOW })
    setFormError(null)
    addComfyLog('status', 'Cleared custom video workflow.')
  }, [addComfyLog])

  const handleUseYoloMusicLibraryWorkflow = useCallback(async (libraryId, kind = 'keyframe') => {
    const isVideo = kind === 'video'
    const isBrollFallback = kind === 'broll-fallback'
    setCustomWorkflowBridgeTarget(isVideo ? 'music-video' : isBrollFallback ? 'music-broll-fallback' : 'music-keyframe')
    try {
      const converted = await convertCustomLibraryWorkflowToApi(libraryId)
      if (!converted?.success) throw new Error(converted?.error || 'Could not convert the saved workflow.')

      const validation = isVideo
        ? validateCustomVideoWorkflow(converted.apiWorkflow)
        : validateCustomKeyframeWorkflow(converted.apiWorkflow, { requireInputImage: false, forbidInputImage: isBrollFallback })
      const record = {
        name: converted.title || 'Saved workflow',
        jsonText: JSON.stringify(converted.apiWorkflow, null, 2),
        updatedAt: Date.now(),
      }
      if (isVideo) {
        setYoloMusicCustomVideoWorkflow(record)
        setYoloMusicVideoWorkflowId(CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
      } else if (isBrollFallback) {
        setYoloMusicBrollFallbackWorkflow(record)
        setYoloMusicBrollFallbackWorkflowId(CUSTOM_MUSIC_BROLL_FALLBACK_WORKFLOW_ID)
      } else {
        setYoloMusicCustomKeyframeWorkflow(record)
        setYoloMusicKeyframeWorkflowId(CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID)
      }
      setFormError(validation.ok ? null : validation.message)
      addComfyLog(validation.ok ? 'ok' : 'warning', validation.ok
        ? `Loaded saved workflow into the custom ${isVideo ? 'video' : isBrollFallback ? 'b-roll fallback' : 'keyframe'} slot: ${record.name}`
        : `Saved workflow "${record.name}" loaded but is not ready: ${validation.message}`)
      return { success: true }
    } catch (error) {
      const message = error?.message || 'Could not load the saved workflow.'
      setFormError(message)
      addComfyLog('error', message)
      return { success: false, error: message }
    }
  }, [addComfyLog, setYoloMusicKeyframeWorkflowId, setYoloMusicVideoWorkflowId])

  // --- Short film custom workflow slots (mirror of the music-video slots;
  // selection lives in the short film store, the loaded graph lives here). ---
  const setShortFilmCustomSlot = useCallback((kind, record) => {
    if (kind === 'video') {
      setShortFilmCustomVideoWorkflow(record)
      useShortFilmStore.getState().updateDraft({ videoWorkflow: CUSTOM_SHORT_FILM_VIDEO_WORKFLOW_ID })
    } else {
      setShortFilmCustomKeyframeWorkflow(record)
      useShortFilmStore.getState().updateDraft({ keyframeWorkflow: CUSTOM_SHORT_FILM_KEYFRAME_WORKFLOW_ID })
    }
  }, [])

  const importShortFilmCustomWorkflow = useCallback(async (kind) => {
    const isVideo = kind === 'video'
    setCustomWorkflowBridgeTarget(isVideo ? 'short-film-video' : 'short-film-keyframe')
    const readBrowserFile = () => new Promise((resolve) => {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = 'application/json,.json'
      input.onchange = async () => {
        const file = input.files?.[0] || null
        if (!file) {
          resolve(null)
          return
        }
        const text = await file.text()
        resolve({ name: file.name, text })
      }
      input.click()
    })

    try {
      let selected = null
      if (isElectron() && window.electronAPI?.selectFile && window.electronAPI?.readFile) {
        const filePath = await window.electronAPI.selectFile({
          title: `Select custom ComfyUI ${isVideo ? 'video' : 'keyframe'} workflow JSON`,
          filters: [
            { name: 'ComfyUI Workflow JSON', extensions: ['json'] },
            { name: 'All Files', extensions: ['*'] },
          ],
        })
        if (!filePath) return
        const readResult = await window.electronAPI.readFile(filePath, { encoding: 'utf8' })
        if (!readResult?.success) throw new Error(readResult?.error || 'Could not read workflow JSON')
        selected = {
          name: String(filePath).split(/[\\/]/).pop() || 'Custom workflow',
          text: readResult.data,
        }
      } else {
        selected = await readBrowserFile()
        if (!selected) return
      }

      const workflow = JSON.parse(selected.text)
      const validation = isVideo
        ? validateCustomVideoWorkflow(workflow)
        : validateCustomKeyframeWorkflow(workflow)
      setShortFilmCustomSlot(kind, {
        name: selected.name || 'Custom workflow',
        jsonText: JSON.stringify(workflow, null, 2),
        updatedAt: Date.now(),
      })
      setFormError(validation.ok ? null : validation.message)
      addComfyLog(validation.ok ? 'ok' : 'warning', validation.ok
        ? `Loaded custom short-film ${isVideo ? 'video' : 'keyframe'} workflow: ${selected.name || 'Custom workflow'}`
        : `Custom short-film ${isVideo ? 'video' : 'keyframe'} workflow loaded but is not ready: ${validation.message}`)
    } catch (error) {
      const message = error?.message || 'Could not import custom workflow'
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [addComfyLog, setShortFilmCustomSlot])
  const handleImportShortFilmCustomKeyframeWorkflow = useCallback(() => importShortFilmCustomWorkflow('keyframe'), [importShortFilmCustomWorkflow])
  const handleImportShortFilmCustomVideoWorkflow = useCallback(() => importShortFilmCustomWorkflow('video'), [importShortFilmCustomWorkflow])

  const openShortFilmCustomWorkflowInComfyUi = useCallback(async (kind) => {
    const isVideo = kind === 'video'
    try {
      setCustomWorkflowBridgeTarget(isVideo ? 'short-film-video' : 'short-film-keyframe')
      const slot = isVideo ? shortFilmCustomVideoWorkflow : shortFilmCustomKeyframeWorkflow
      const hasLoadedWorkflow = Boolean(String(slot?.jsonText || '').trim())
      let workflow = null
      let label = ''
      let starterLoaded = false

      if (hasLoadedWorkflow) {
        workflow = JSON.parse(slot.jsonText || '')
        label = slot.name || `Custom ${isVideo ? 'video' : 'keyframe'} workflow`
      } else {
        const starter = isVideo
          ? await createYoloMusicCustomVideoStarter()
          : await createYoloMusicCustomKeyframeStarter()
        workflow = starter.workflow
        label = starter.name
        starterLoaded = true
        setShortFilmCustomSlot(kind, {
          name: starter.name,
          jsonText: starter.jsonText,
          updatedAt: Date.now(),
        })
      }

      const validation = isVideo
        ? validateCustomVideoWorkflow(workflow)
        : validateCustomKeyframeWorkflow(workflow)
      if (!validation.ok) {
        setFormError(validation.message)
        addComfyLog('warning', `Custom short-film ${isVideo ? 'video' : 'keyframe'} workflow is not ready: ${validation.message}`)
        return
      }

      const result = await openApiWorkflowInComfyUi(workflow, { label })
      if (result.success) {
        setFormError(null)
        addComfyLog('info', result.hint || `${starterLoaded ? 'Loaded the starter and opened' : 'Opened'} ${label} in the embedded ComfyUI tab.`)
        return
      }

      setFormError(result.error || 'Could not open custom workflow in ComfyUI.')
      addComfyLog('error', result.error || 'Could not open custom workflow in ComfyUI.')
    } catch (error) {
      const message = error?.message || 'Could not open custom workflow in ComfyUI.'
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [
    addComfyLog,
    createYoloMusicCustomKeyframeStarter,
    createYoloMusicCustomVideoStarter,
    setShortFilmCustomSlot,
    shortFilmCustomKeyframeWorkflow,
    shortFilmCustomVideoWorkflow,
  ])
  const handleOpenShortFilmCustomKeyframeWorkflowInComfyUi = useCallback(() => openShortFilmCustomWorkflowInComfyUi('keyframe'), [openShortFilmCustomWorkflowInComfyUi])
  const handleOpenShortFilmCustomVideoWorkflowInComfyUi = useCallback(() => openShortFilmCustomWorkflowInComfyUi('video'), [openShortFilmCustomWorkflowInComfyUi])

  const handleClearShortFilmCustomKeyframeWorkflow = useCallback(() => {
    setShortFilmCustomKeyframeWorkflow({ ...EMPTY_CUSTOM_KEYFRAME_WORKFLOW })
    setFormError(null)
    addComfyLog('status', 'Cleared custom short-film keyframe workflow.')
  }, [addComfyLog])
  const handleClearShortFilmCustomVideoWorkflow = useCallback(() => {
    setShortFilmCustomVideoWorkflow({ ...EMPTY_CUSTOM_KEYFRAME_WORKFLOW })
    setFormError(null)
    addComfyLog('status', 'Cleared custom short-film video workflow.')
  }, [addComfyLog])

  const handleUseShortFilmLibraryWorkflow = useCallback(async (libraryId, kind = 'keyframe') => {
    const isVideo = kind === 'video'
    setCustomWorkflowBridgeTarget(isVideo ? 'short-film-video' : 'short-film-keyframe')
    try {
      const converted = await convertCustomLibraryWorkflowToApi(libraryId)
      if (!converted?.success) throw new Error(converted?.error || 'Could not convert the saved workflow.')

      const validation = isVideo
        ? validateCustomVideoWorkflow(converted.apiWorkflow)
        : validateCustomKeyframeWorkflow(converted.apiWorkflow)
      const record = {
        name: converted.title || 'Saved workflow',
        jsonText: JSON.stringify(converted.apiWorkflow, null, 2),
        updatedAt: Date.now(),
      }
      setShortFilmCustomSlot(kind, record)
      setFormError(validation.ok ? null : validation.message)
      addComfyLog(validation.ok ? 'ok' : 'warning', validation.ok
        ? `Loaded saved workflow into the short-film custom ${isVideo ? 'video' : 'keyframe'} slot: ${record.name}`
        : `Saved workflow "${record.name}" loaded but is not ready: ${validation.message}`)
      return { success: true }
    } catch (error) {
      const message = error?.message || 'Could not load the saved workflow.'
      setFormError(message)
      addComfyLog('error', message)
      return { success: false, error: message }
    }
  }, [addComfyLog, setShortFilmCustomSlot])

  const handleCheckYoloMusicCustomKeyframeBridge = useCallback(async ({ silent = false } = {}) => {
    const bridge = typeof window !== 'undefined' ? window.electronAPI?.comfyBridge : null
    if (!bridge?.getStatus) {
      const unavailable = normalizeComfyStudioBridgeStatus({
        state: 'unavailable',
        installed: false,
        message: 'Velorn Bridge is only available in the desktop app.',
      })
      setYoloMusicCustomKeyframeBridgeStatus(unavailable)
      if (!silent) addComfyLog('warning', unavailable.message)
      return unavailable
    }

    setYoloMusicCustomKeyframeBridgeBusy(true)
    try {
      const result = await bridge.getStatus()
      const next = normalizeComfyStudioBridgeStatus(result)
      setYoloMusicCustomKeyframeBridgeStatus(next)
      if (!silent) {
        addComfyLog(next.installed ? 'ok' : 'status', next.message)
      }
      return next
    } catch (error) {
      const next = normalizeComfyStudioBridgeStatus({
        state: 'unavailable',
        installed: false,
        error: error?.message || 'Could not check the Velorn Bridge.',
      })
      setYoloMusicCustomKeyframeBridgeStatus(next)
      if (!silent) addComfyLog('error', next.message)
      return next
    } finally {
      setYoloMusicCustomKeyframeBridgeBusy(false)
    }
  }, [addComfyLog])

  useEffect(() => {
    const keyframeCustom = String(yoloMusicKeyframeWorkflowId || '').trim() === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
    const brollFallbackCustom = String(yoloMusicBrollFallbackWorkflowId || '').trim() === CUSTOM_MUSIC_BROLL_FALLBACK_WORKFLOW_ID
    const videoCustom = String(yoloMusicVideoWorkflowId || '').trim() === CUSTOM_MUSIC_VIDEO_WORKFLOW_ID
    const shortFilmCustom = (
      String(shortFilmKeyframeWorkflowSelection || '').trim() === CUSTOM_SHORT_FILM_KEYFRAME_WORKFLOW_ID
      || String(shortFilmVideoWorkflowSelection || '').trim() === CUSTOM_SHORT_FILM_VIDEO_WORKFLOW_ID
    )
    const adCustom = Boolean(String(yoloAdCustomKeyframeWorkflow?.jsonText || '').trim())
    const generateCustom = (
      String(workflowId || '').trim() === CUSTOM_GENERATE_IMAGE_WORKFLOW_ID
      || String(workflowId || '').trim() === CUSTOM_GENERATE_VIDEO_WORKFLOW_ID
    )
    if (!keyframeCustom && !brollFallbackCustom && !videoCustom && !shortFilmCustom && !adCustom && !generateCustom) return
    void handleCheckYoloMusicCustomKeyframeBridge({ silent: true })
  }, [handleCheckYoloMusicCustomKeyframeBridge, shortFilmKeyframeWorkflowSelection, shortFilmVideoWorkflowSelection, workflowId, yoloAdCustomKeyframeWorkflow, yoloMusicBrollFallbackWorkflowId, yoloMusicKeyframeWorkflowId, yoloMusicVideoWorkflowId])

  useEffect(() => {
    const handleBridgeMessage = (event) => {
      const data = event?.data
      if (!data || data.source !== COMFYSTUDIO_BRIDGE_SOURCE || data.type !== 'api-workflow') return
      const workflow = data.workflow
      if (!workflow || typeof workflow !== 'object' || Array.isArray(workflow)) {
        addComfyLog('warning', 'ComfyUI sent an empty workflow. Export as API JSON is still available as a fallback.')
        return
      }

      try {
        const name = String(data.name || '').trim() || 'ComfyUI current graph'
        const target = ['music-video', 'ad-keyframe', 'generate-image', 'generate-video', 'short-film-keyframe', 'short-film-video', 'music-broll-fallback'].includes(customWorkflowBridgeTarget)
          ? customWorkflowBridgeTarget
          : 'music-keyframe'
        const isVideoTarget = target === 'music-video' || target === 'generate-video' || target === 'short-film-video'
        const validation = isVideoTarget
          ? validateCustomVideoWorkflow(workflow, { requireInputImage: target === 'music-video' || target === 'short-film-video' })
          : validateCustomKeyframeWorkflow(workflow, { requireInputImage: target === 'short-film-keyframe', forbidInputImage: target === 'music-broll-fallback' })
        if (target === 'short-film-video') {
          setShortFilmCustomVideoWorkflow({
            name,
            jsonText: JSON.stringify(workflow, null, 2),
            updatedAt: Date.now(),
          })
          useShortFilmStore.getState().updateDraft({ videoWorkflow: CUSTOM_SHORT_FILM_VIDEO_WORKFLOW_ID })
        } else if (target === 'short-film-keyframe') {
          setShortFilmCustomKeyframeWorkflow({
            name,
            jsonText: JSON.stringify(workflow, null, 2),
            updatedAt: Date.now(),
          })
          useShortFilmStore.getState().updateDraft({ keyframeWorkflow: CUSTOM_SHORT_FILM_KEYFRAME_WORKFLOW_ID })
        } else if (target === 'music-video') {
          setYoloMusicCustomVideoWorkflow({
            name,
            jsonText: JSON.stringify(workflow, null, 2),
            updatedAt: Date.now(),
          })
          setYoloMusicVideoWorkflowId(CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
        } else if (target === 'generate-video') {
          setCustomGenerateVideoWorkflow({
            name,
            jsonText: JSON.stringify(workflow, null, 2),
            updatedAt: Date.now(),
          })
          selectGenerateCustomWorkflow('video')
        } else if (target === 'generate-image') {
          setCustomGenerateImageWorkflow({
            name,
            jsonText: JSON.stringify(workflow, null, 2),
            updatedAt: Date.now(),
          })
          selectGenerateCustomWorkflow('image')
        } else if (target === 'ad-keyframe') {
          setYoloAdCustomKeyframeWorkflow({
            name,
            jsonText: JSON.stringify(workflow, null, 2),
            updatedAt: Date.now(),
          })
        } else if (target === 'music-broll-fallback') {
          setYoloMusicBrollFallbackWorkflow({
            name,
            jsonText: JSON.stringify(workflow, null, 2),
            updatedAt: Date.now(),
          })
          setYoloMusicBrollFallbackWorkflowId(CUSTOM_MUSIC_BROLL_FALLBACK_WORKFLOW_ID)
        } else {
          setYoloMusicCustomKeyframeWorkflow({
            name,
            jsonText: JSON.stringify(workflow, null, 2),
            updatedAt: Date.now(),
          })
          setYoloMusicKeyframeWorkflowId(CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID)
        }
        setFormError(validation.ok ? null : validation.message)
        const targetLabel = target === 'music-video'
          ? 'video'
          : target === 'music-keyframe'
            ? 'keyframe'
            : target === 'music-broll-fallback'
              ? 'b-roll fallback keyframe'
            : target === 'short-film-video'
              ? 'short film video'
              : target === 'short-film-keyframe'
                ? 'short film keyframe'
                : target === 'ad-keyframe'
                  ? 'ad keyframe'
                  : target === 'generate-video'
                    ? 'Generate video'
                    : 'Generate image'
        addComfyLog(validation.ok ? 'ok' : 'warning', validation.ok
          ? `Received custom ${targetLabel} workflow from ComfyUI: ${name}`
          : `Received workflow from ComfyUI but it needs attention: ${validation.message}`)
        window.dispatchEvent(new CustomEvent('comfystudio-open-generate-tab', {
          detail: { source: COMFYSTUDIO_BRIDGE_SOURCE },
        }))
      } catch (error) {
        const message = error?.message || 'Could not import the workflow sent from ComfyUI.'
        setFormError(message)
        addComfyLog('error', message)
      }
    }

    window.addEventListener('message', handleBridgeMessage)
    return () => window.removeEventListener('message', handleBridgeMessage)
  }, [
    addComfyLog,
    customWorkflowBridgeTarget,
    selectGenerateCustomWorkflow,
    setYoloAdCustomKeyframeWorkflow,
    setYoloMusicKeyframeWorkflowId,
    setYoloMusicVideoWorkflowId,
  ])

  const handleYoloMusicTranscribeSrt = useCallback(async (options = {}) => {
    if (!yoloMusicAudioAsset) {
      const message = 'Select the song audio asset first'
      setFormError(message)
      throw new Error(message)
    }
    if (yoloMusicTranscribingSrt) {
      throw new Error('Music Video transcription is already running.')
    }

    const providedLyricsText = String(yoloMusicProvidedLyrics || '').trim()
    const providedLyricsLines = getPlainMusicLyricLines(providedLyricsText)
    const shouldAlignProvidedLyrics = Boolean(yoloMusicAlignProvidedLyrics && providedLyricsLines.length > 0)
    const outputLyricsText = String(yoloMusicLyrics || '').trim()
    const effectiveLanguage = String(options.language || yoloMusicAsrLanguage || 'English').trim()

    if (outputLyricsText && !shouldAlignProvidedLyrics) {
      if (options.replaceExisting !== true) {
        if (options.interactive === false) {
          throw new Error('Lyrics/SRT already exists. Set replaceExisting to true to explicitly replace it.')
        }
        const shouldReplace = window.confirm(
          'Replace the current Lyrics/SRT text with a fresh transcription from the selected song audio?'
        )
        if (!shouldReplace) return { cancelled: true }
      }
    }

    setFormError(null)
    setYoloMusicTranscribingSrt(true)
    setYoloMusicTranscriptionStatus(shouldAlignProvidedLyrics
      ? 'Preparing ASR timing pass for provided lyrics...'
      : 'Preparing Qwen ASR transcription...')

    try {
      const result = await transcribeAsset(yoloMusicAudioAsset, {
        // Pinned to Qwen3-ASR: proven on sung vocals over instrumentals.
        // Unpin once whisper has been A/B'd on a real song.
        engine: 'comfyui',
        language: effectiveLanguage,
        onProgress: (progress) => {
          setYoloMusicTranscriptionStatus(progress?.message || (shouldAlignProvidedLyrics
            ? 'Detecting vocal timing from song audio...'
            : 'Transcribing song audio...'))
        },
      })
      let timingResult = shouldAlignProvidedLyrics
        ? buildSrtFromProvidedLyricsAndAsrTiming(providedLyricsText, result?.cues || [], result?.words || [])
        : {
            cues: result?.cues || [],
            firstStart: Array.isArray(result?.cues) && result.cues.length > 0 ? Number(result.cues[0]?.start) || 0 : null,
            srt: formatCaptionCuesAsSrt(result?.cues || []),
            cueCount: result?.cues?.length || 0,
          }
      const srt = timingResult.srt
      if (!srt.trim()) {
        throw new Error('The transcription completed, but no SRT cues were produced.')
      }

      setYoloMusicLyrics(srt)
      if (shouldAlignProvidedLyrics) {
        const sourceNote = timingResult.timingSource === 'asr-word-alignment'
          ? ' using raw ASR word timings'
          : ''
        setYoloMusicTranscriptionStatus(`Aligned ${timingResult.lyricLineCount} provided lyric line${timingResult.lyricLineCount === 1 ? '' : 's'} to ${timingResult.cueCount} ASR timing cue${timingResult.cueCount === 1 ? '' : 's'}${sourceNote}.`)
        addComfyLog('status', `Music video lyric timing generated from ${yoloMusicAudioAsset.name || 'song audio'} without replacing provided lyrics`)
      } else {
        setYoloMusicTranscriptionStatus(`Transcribed ${result.cues.length} timed lyric line${result.cues.length === 1 ? '' : 's'} into SRT.`)
        addComfyLog('status', `Music video SRT generated from ${yoloMusicAudioAsset.name || 'song audio'}`)
      }
      return {
        success: true,
        alignedProvidedLyrics: shouldAlignProvidedLyrics,
        cueCount: Number(timingResult.cueCount) || 0,
        lyricLineCount: Number(timingResult.lyricLineCount) || null,
        timingSource: timingResult.timingSource || 'asr',
        srt,
      }
    } catch (error) {
      const message = error?.message || 'Unknown transcription error'
      setFormError(`Could not transcribe song audio: ${message}`)
      setYoloMusicTranscriptionStatus('')
      throw error
    } finally {
      setYoloMusicTranscribingSrt(false)
    }
  }, [
    addComfyLog,
    yoloMusicAlignProvidedLyrics,
    yoloMusicAsrLanguage,
    yoloMusicAudioAsset,
    yoloMusicLyrics,
    yoloMusicProvidedLyrics,
    yoloMusicTranscribingSrt,
  ])
  // Resolved cast: hydrate each entry's assetId to a real image asset so the
  // planner can read label/slug/assetId uniformly. Entries with missing
  // assets are dropped (they show up as "unset" rows in the UI).
  const yoloMusicResolvedCast = useMemo(() => {
    if (!Array.isArray(yoloMusicCast)) return []
    return yoloMusicCast
      .map((entry) => {
        const asset = assets.find((a) => a?.id === entry?.assetId && a?.type === 'image') || null
        if (!asset) return null
        const slug = (entry?.slug && entry.slug.trim()) || normalizeCastSlug(entry?.label || '')
        const label = (entry?.label && entry.label.trim()) || slug || 'Artist'
        return {
          id: String(entry.id || asset.id),
          slug: slug || normalizeCastSlug(label),
          label,
          assetId: asset.id,
          role: entry?.role || 'lead',
          notes: String(entry?.notes || '').trim(),
        }
      })
      .filter(Boolean)
  }, [yoloMusicCast, assets])
  // Active alt-script derivation.
  //
  // `yoloMusicActiveScriptId === null` means the user is editing the master
  // script (yoloMusicScript). Any other id selects the matching alt script
  // from yoloMusicAltScripts. If the id references a slot that was deleted
  // out from under us (shouldn't normally happen, but persisted state +
  // code edits could race), we fall back to master silently rather than
  // error out.
  const yoloMusicActiveAltScript = useMemo(() => {
    if (!yoloMusicActiveScriptId) return null
    return yoloMusicAltScripts.find((entry) => entry.id === yoloMusicActiveScriptId) || null
  }, [yoloMusicActiveScriptId, yoloMusicAltScripts])
  const yoloMusicIsMasterActive = !yoloMusicActiveAltScript
  // Self-heal: if the selected id doesn't match any slot, snap back to
  // master so the textarea doesn't silently bind to a phantom entry.
  useEffect(() => {
    if (yoloMusicActiveScriptId && !yoloMusicActiveAltScript) {
      setYoloMusicActiveScriptId(null)
    }
  }, [yoloMusicActiveScriptId, yoloMusicActiveAltScript])
  /**
   * Live parse preview for every alt script, keyed by slot id.
   *
   * Each entry is one of:
   *   { state: 'empty' }
   *     — slot has no script text yet (user just created the tab and hasn't
   *       pasted the LLM output in).
   *   { state: 'unparsed', warnings }
   *     — script text exists but the parser could not produce a single shot.
   *       The user pasted something, but it doesn't conform to the shot
   *       grammar (probably an LLM that ignored the format spec).
   *   { state: 'ok' | 'warning', shotCount, totalLengthSec, coverageGaps, warnings, scenes }
   *     — parsed cleanly. 'warning' whenever the planner flagged issues
   *       (unresolved artist, SRT drift, overlap, etc.).
   *
   * Cast is intentionally set to [] for alt scripts because b-roll passes
   * omit Artist fields entirely and alt performance passes use the same
   * cast as the master (warnings about unresolved names would be noise
   * on a b-roll pass). This means alt plans won't carry identity refs —
   * that's the right default until we wire alt passes into generation.
   *
   * Pure-derived state — no mutation. Recomputing on every script edit is
   * fine because the parser is synchronous and the alt script count stays
   * small in practice.
   */
  const yoloMusicAltParseResults = useMemo(() => {
    const out = {}
    for (const alt of yoloMusicAltScripts) {
      const script = String(alt?.script || '').trim()
      if (!script) {
        out[alt.id] = { state: 'empty' }
        continue
      }
      const { scenes, warnings } = buildMusicVideoPlanFromScript({
        script,
        lyrics: yoloMusicLyrics,
        concept: yoloMusicConcept,
        styleNotes: yoloMusicStyleNotes,
        targetDuration: yoloMusicTargetDuration,
        songDurationSeconds: yoloMusicSongDurationSeconds,
        cast: [],
      })
      // Cast-resolution warnings are noise on alts (cast is empty by design).
      // Filter them here so the tab status dot + parse preview match what the
      // eventual Build Plan writes.
      const IRRELEVANT_KINDS_FOR_ALT = new Set(['unresolved-artist-override', 'too-many-artists'])
      const filteredWarnings = Array.isArray(warnings)
        ? warnings.filter((w) => !IRRELEVANT_KINDS_FOR_ALT.has(w?.kind))
        : []
      if (!Array.isArray(scenes) || scenes.length === 0) {
        out[alt.id] = { state: 'unparsed', warnings: filteredWarnings }
        continue
      }
      let shotCount = 0
      let totalLengthSec = 0
      const ranges = []
      for (const scene of scenes) {
        for (const shot of scene?.shots || []) {
          shotCount += 1
          const len = Number(shot?.durationSeconds ?? shot?.length ?? 0) || 0
          const start = Number(shot?.audioStart ?? 0) || 0
          totalLengthSec += len
          if (len > 0) ranges.push({ start, end: start + len })
        }
      }
      const coverageGaps = yoloMusicSongDurationSeconds > 0
        ? computeCoverageGaps(ranges, yoloMusicSongDurationSeconds, 0.5)
        : []
      const safeWarnings = filteredWarnings
      out[alt.id] = {
        state: safeWarnings.length > 0 ? 'warning' : 'ok',
        shotCount,
        totalLengthSec,
        coverageGaps,
        warnings: safeWarnings,
        scenes,
      }
    }
    return out
  }, [
    yoloMusicAltScripts,
    yoloMusicLyrics,
    yoloMusicConcept,
    yoloMusicStyleNotes,
    yoloMusicTargetDuration,
    yoloMusicSongDurationSeconds,
  ])
  const yoloMusicActiveAltParse = yoloMusicActiveAltScript
    ? yoloMusicAltParseResults[yoloMusicActiveAltScript.id] || { state: 'empty' }
    : null
  // One-time migration: if the user has a legacy single-artist selection but
  // no cast entries yet, seed the cast with that artist as a "lead" member
  // named "Artist". After that, the legacy field goes dormant and the cast
  // roster is the source of truth.
  const musicCastMigrationRanRef = useRef(false)
  useEffect(() => {
    if (musicCastMigrationRanRef.current) return
    if (assets.length === 0) return
    if (yoloMusicCast.length > 0) {
      musicCastMigrationRanRef.current = true
      return
    }
    if (!yoloMusicArtistAssetId) {
      musicCastMigrationRanRef.current = true
      return
    }
    const legacyAsset = assets.find((a) => a?.id === yoloMusicArtistAssetId && a?.type === 'image')
    if (!legacyAsset) {
      musicCastMigrationRanRef.current = true
      return
    }
    musicCastMigrationRanRef.current = true
    setYoloMusicCast([{
      id: `cast-${Date.now()}-seed`,
      slug: 'artist',
      label: 'Artist',
      assetId: yoloMusicArtistAssetId,
      role: 'lead',
      notes: '',
    }])
  }, [assets, yoloMusicArtistAssetId, yoloMusicCast])
  const yoloAdReferenceStyleNotes = useMemo(() => buildAdReferenceStyleNotes({
    hasProduct: Boolean(yoloAdProductAsset),
    hasModel: Boolean(yoloAdModelAsset),
    productName: yoloAdProductAsset?.name || '',
    modelName: yoloAdModelAsset?.name || '',
    productDisplayName: yoloAdProductName,
    brandName: yoloAdBrandName,
    palette: yoloAdColorPalette,
    constraints: yoloAdLogoConstraints,
    spokespersonRole: yoloAdSpokespersonRole,
    wardrobeNotes: yoloAdWardrobeNotes,
    formatLabel: yoloSelectedAdFormatPreset?.label || '',
    platformLabel: yoloSelectedAdPlatformPreset?.label || '',
    consistency: yoloAdConsistency,
  }), [
    yoloAdConsistency,
    yoloAdProductName,
    yoloAdBrandName,
    yoloAdColorPalette,
    yoloAdLogoConstraints,
    yoloAdSpokespersonRole,
    yoloAdWardrobeNotes,
    yoloSelectedAdFormatPreset?.label,
    yoloSelectedAdPlatformPreset?.label,
    yoloAdModelAsset?.name,
    yoloAdProductAsset?.name,
    yoloAdModelAsset,
    yoloAdProductAsset,
  ])
  useEffect(() => {
    const cleaned = sanitizeDirectorStyleNotesInput(yoloStyleNotes)
    if (cleaned !== yoloStyleNotes) {
      setYoloStyleNotes(cleaned)
    }
  }, [yoloStyleNotes])
  const currentYoloAdPlanSignature = useMemo(() => createYoloPlanSignature({
    mode: 'ad',
    script: yoloScript,
    styleNotes: sanitizeDirectorStyleNotesInput(yoloStyleNotes),
    referenceStyleNotes: yoloAdReferenceStyleNotes,
    targetDuration: yoloTargetDuration,
    shotsPerScene: yoloShotsPerScene,
    anglesPerShot: yoloAnglesPerShot,
    takesPerAngle: yoloTakesPerAngle,
    productAssetId: yoloAdProductAsset?.id || '',
    modelAssetId: yoloAdModelAsset?.id || '',
    voiceoverAssetId: yoloAdVoiceoverAsset?.id || '',
    productName: yoloAdProductName,
    brandName: yoloAdBrandName,
    colorPalette: yoloAdColorPalette,
    logoConstraints: yoloAdLogoConstraints,
    spokespersonRole: yoloAdSpokespersonRole,
    wardrobeNotes: yoloAdWardrobeNotes,
    formatPreset: yoloAdFormatPreset,
    platformPreset: yoloAdPlatformPreset,
    consistency: yoloAdConsistency,
  }), [
    yoloAdConsistency,
    yoloAdProductAsset?.id,
    yoloAdModelAsset?.id,
    yoloAdVoiceoverAsset?.id,
    yoloAdProductName,
    yoloAdBrandName,
    yoloAdColorPalette,
    yoloAdLogoConstraints,
    yoloAdSpokespersonRole,
    yoloAdWardrobeNotes,
    yoloAdFormatPreset,
    yoloAdPlatformPreset,
    yoloAdReferenceStyleNotes,
    yoloAnglesPerShot,
    yoloScript,
    yoloShotsPerScene,
    yoloStyleNotes,
    yoloTakesPerAngle,
    yoloTargetDuration,
  ])
  /**
   * Build a music-mode plan signature for an arbitrary script/style-notes
   * pair. Used by:
   *   - `currentYoloMusicPlanSignature` (master)
   *   - Per-alt-slot signature comparisons (stale-plan detection)
   *   - `buildYoloMusicPlan` writing a fresh signature after build
   *
   * Both arguments fall back to current state, so callers that don't care
   * about overrides (e.g. master) can call `makeMusicPlanSignature()`.
   *
   * The signature includes castSignature and artistAssetId even though
   * alt passes intentionally omit cast from the planner — the inputs still
   * affect the generated plan-shape downstream (keyframe refs, variant
   * fan-out), so we want a rebuild prompt when those change.
   */
  const makeMusicPlanSignature = useCallback(({
    script,
    concept,
    styleNotes,
    audioAssetId,
    audioKind,
    artistAssetId,
    cast,
    lyrics: lyricsOverride,
    targetDuration,
    qualityProfile,
  } = {}) => createYoloPlanSignature({
    mode: 'music',
    audioAssetId: String(audioAssetId ?? yoloMusicAudioAssetId ?? ''),
    audioKind: String(audioKind ?? yoloMusicAudioKind),
    // Legacy field kept in the signature only for migration continuity. Once
    // the cast is populated the planner ignores it, but including it here
    // ensures "I just converted my legacy artist to cast[0]" still invalidates
    // the cached plan and prompts a rebuild.
    artistAssetId: String(artistAssetId ?? yoloMusicArtistAssetId ?? ''),
    castSignature: (Array.isArray(cast) ? cast : yoloMusicResolvedCast)
      .map((c) => `${c.slug}:${c.assetId}:${c.role || ''}`)
      .join('|'),
    lyrics: String(lyricsOverride ?? yoloMusicLyrics),
    script: String(script ?? yoloMusicScript),
    concept: String(concept ?? yoloMusicConcept),
    styleNotes: String(styleNotes ?? yoloMusicStyleNotes),
    targetDuration: Number(targetDuration ?? yoloMusicTargetDuration),
    qualityProfile: String(qualityProfile ?? yoloMusicQualityProfile),
  }), [
    yoloMusicAudioAssetId,
    yoloMusicAudioKind,
    yoloMusicArtistAssetId,
    yoloMusicConcept,
    yoloMusicLyrics,
    yoloMusicQualityProfile,
    yoloMusicResolvedCast,
    yoloMusicScript,
    yoloMusicStyleNotes,
    yoloMusicTargetDuration,
  ])
  const currentYoloMusicPlanSignature = useMemo(
    () => makeMusicPlanSignature({ script: yoloMusicScript }),
    [makeMusicPlanSignature, yoloMusicScript]
  )
  const yoloAdPlanIsStale = yoloPlan.length > 0 && yoloPlanSignature !== currentYoloAdPlanSignature
  const yoloMusicPlanIsStale = yoloMusicPlan.length > 0 && yoloMusicPlanSignature !== currentYoloMusicPlanSignature
  // Per-alt-slot staleness: a slot's plan is stale if it was built (plan.length > 0)
  // AND its persisted signature disagrees with a freshly-computed signature of its
  // current script. Keyed by slot id so the tab strip + stale-plan banner can read it.
  const yoloMusicAltPlanStaleness = useMemo(() => {
    const out = {}
    for (const alt of yoloMusicAltScripts) {
      const plan = Array.isArray(alt.plan) ? alt.plan : []
      if (plan.length === 0) {
        out[alt.id] = false
        continue
      }
      const currentSig = makeMusicPlanSignature({ script: alt.script })
      out[alt.id] = (alt.planSignature || '') !== currentSig
    }
    return out
  }, [yoloMusicAltScripts, makeMusicPlanSignature])
  const yoloMusicActiveTargetPlanIsStale = yoloMusicActiveScriptId
    ? Boolean(yoloMusicAltPlanStaleness[yoloMusicActiveScriptId])
    : yoloMusicPlanIsStale
  const yoloActivePlanIsStale = isYoloMusicMode ? yoloMusicActiveTargetPlanIsStale : yoloAdPlanIsStale
  // Active-target planner warnings: master warnings live in yoloMusicPlanWarnings,
  // alt-target warnings live on the slot itself. The UI consumer reads this
  // derived value so a single panel works for both.
  const yoloMusicActiveTargetPlanWarnings = useMemo(() => {
    if (!yoloMusicActiveScriptId) return yoloMusicPlanWarnings
    const slot = yoloMusicAltScripts.find((entry) => entry.id === yoloMusicActiveScriptId)
    return Array.isArray(slot?.planWarnings) ? slot.planWarnings : []
  }, [yoloMusicActiveScriptId, yoloMusicAltScripts, yoloMusicPlanWarnings])
  /**
   * Render the pass-switcher tab strip — Master + one chip per alt script,
   * each with badge, label, and a parse-status dot.
   *
   * Used in two places:
   *   - Script step (above the textarea) — always visible in the full form
   *   - Keyframes/Videos step banner — compact form so users can pivot
   *     between passes without bouncing back to the Script step
   *
   * `variant: 'full'` = Script-step chrome (larger click targets).
   * `variant: 'compact'` = banner chrome (smaller, fits on the banner row).
   *
   * Exposed as a plain function instead of a component so both render sites
   * can inline it cleanly without prop/children plumbing; closures over
   * state keep this cheap.
   */
  const renderPassTabStrip = (variant = 'full') => {
    const isCompact = variant === 'compact'
    const basePad = isCompact ? 'px-1.5 py-0.5' : 'px-2 py-1'
    const baseText = 'text-[10px]'
    const badgeSize = isCompact ? 'px-[5px] text-[8px]' : 'px-1 text-[8px]'
    const labelMax = isCompact ? 'max-w-[8rem]' : 'max-w-[12rem]'
    return (
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => setYoloMusicActiveScriptId(null)}
          className={`${basePad} ${baseText} rounded transition-colors ${
            yoloMusicIsMasterActive
              ? 'bg-sf-accent text-white'
              : 'bg-sf-dark-700 text-sf-text-secondary hover:text-sf-text-primary hover:bg-sf-dark-600'
          }`}
          title="The backbone performance script. Alt passes inherit its timings."
        >
          Master
        </button>
        {yoloMusicAltScripts.map((alt) => {
          const isActive = yoloMusicActiveScriptId === alt.id
          const badge = getMusicVideoPassBadge(alt.passType)
          const parse = yoloMusicAltParseResults[alt.id] || { state: 'empty' }
          const dotClass = (() => {
            switch (parse.state) {
              case 'ok':       return 'bg-emerald-400'
              case 'warning':  return 'bg-yellow-400'
              case 'unparsed': return 'bg-red-400'
              case 'empty':    return 'bg-sf-dark-500'
              default:         return 'bg-sf-dark-500'
            }
          })()
          const dotTitle = (() => {
            switch (parse.state) {
              case 'ok':       return `Parses cleanly · ${parse.shotCount} shots`
              case 'warning':  return `Parses with ${parse.warnings.length} warning${parse.warnings.length === 1 ? '' : 's'}`
              case 'unparsed': return 'Script pasted but could not be parsed — check the shot grammar.'
              case 'empty':    return 'Empty — paste the LLM output into the textarea to parse.'
              default:         return ''
            }
          })()
          return (
            <button
              key={alt.id}
              type="button"
              onClick={() => setYoloMusicActiveScriptId(alt.id)}
              className={`${basePad} ${baseText} rounded transition-colors flex items-center gap-1.5 ${
                isActive
                  ? 'bg-sf-accent text-white'
                  : 'bg-sf-dark-700 text-sf-text-secondary hover:text-sf-text-primary hover:bg-sf-dark-600'
              }`}
              title={`${getMusicVideoPassDisplayName(alt.passType)}${alt.variantDescriptor ? `: ${alt.variantDescriptor}` : ''}`}
            >
              <span className={`${badgeSize} py-0 rounded font-bold tracking-wider ${isActive ? 'bg-white/20' : 'bg-sf-dark-900/60'}`}>
                {badge}
              </span>
              <span className={`truncate ${labelMax}`}>{alt.label}</span>
              <span
                className={`h-1.5 w-1.5 rounded-full ${dotClass}`}
                title={dotTitle}
                aria-label={dotTitle}
              />
            </button>
          )
        })}
      </div>
    )
  }
  const yoloQueueNameLabel = useMemo(() => {
    if (isYoloMusicMode) {
      // Pull a human-friendly label from the selected audio asset name first,
      // then the concept/style-notes as fallbacks. Avoids blanks in the job
      // list when the user hasn't named anything.
      const audioAsset = assets.find((asset) => asset?.id === yoloMusicAudioAssetId) || null
      return (
        stripFileExtension(audioAsset?.name || '').trim()
        || String(yoloMusicConcept || '').trim()
        || summarizeSceneText(yoloMusicStyleNotes, 'music video')
      )
    }

    const anchorLabel = [yoloAdProductAsset?.name, yoloAdModelAsset?.name]
      .map((name) => stripFileExtension(name))
      .map((name) => String(name || '').trim())
      .filter(Boolean)
      .join(' ')

    return anchorLabel || summarizeSceneText(yoloScript, 'director ad')
  }, [
    assets,
    isYoloMusicMode,
    yoloAdModelAsset?.name,
    yoloAdProductAsset?.name,
    yoloMusicAudioAssetId,
    yoloMusicConcept,
    yoloMusicStyleNotes,
    yoloScript,
  ])

  const normalizeYoloAdSource = (value) => (
    String(value || '').trim().toLowerCase() === 'cloud' ? 'cloud' : 'local'
  )
  const normalizeYoloAdTier = (value) => {
    const normalized = String(value || '').trim().toLowerCase()
    if (normalized === 'low' || normalized === 'quality') return normalized
    if (normalized === 'draft') return 'low'
    if (normalized === 'balanced' || normalized === 'premium') return 'quality'
    return 'low'
  }
  const yoloAdRuntimeOptions = YOLO_AD_PROFILE_RUNTIME_OPTIONS
  const yoloNormalizedAdStoryboardTier = normalizeYoloAdTier(yoloAdStoryboardTier)
  const yoloNormalizedAdVideoTier = normalizeYoloAdTier(yoloAdVideoTier)
  const yoloStoryboardProfileRuntime = !isYoloMusicMode
    ? normalizeYoloAdSource(yoloAdStoryboardSource)
    : null
  const yoloVideoProfileRuntime = !isYoloMusicMode
    ? normalizeYoloAdSource(yoloAdVideoSource)
    : null
  const yoloStoryboardUsesCloudTier = !isYoloMusicMode && yoloStoryboardProfileRuntime === 'cloud'
  const yoloVideoUsesCloudTier = !isYoloMusicMode && yoloVideoProfileRuntime === 'cloud'
  const yoloStoryboardProfileRuntimeMeta = !isYoloMusicMode
    ? (yoloAdRuntimeOptions.find((runtime) => runtime.id === yoloStoryboardProfileRuntime) || null)
    : null
  const yoloVideoProfileRuntimeMeta = !isYoloMusicMode
    ? (yoloAdRuntimeOptions.find((runtime) => runtime.id === yoloVideoProfileRuntime) || null)
    : null
  const yoloStoryboardTierOptions = !isYoloMusicMode
    ? (YOLO_AD_STAGE_TIER_OPTIONS[yoloStoryboardProfileRuntime] || YOLO_AD_STAGE_TIER_OPTIONS.local)
    : []
  const yoloVideoTierOptions = !isYoloMusicMode
    ? (YOLO_AD_STAGE_TIER_OPTIONS[yoloVideoProfileRuntime] || YOLO_AD_STAGE_TIER_OPTIONS.local)
    : []
  const yoloSelectedStoryboardTierMeta = !isYoloMusicMode
    ? (yoloStoryboardTierOptions.find((option) => option.id === yoloNormalizedAdStoryboardTier) || null)
    : null
  const yoloSelectedVideoTierMeta = !isYoloMusicMode
    ? (yoloVideoTierOptions.find((option) => option.id === yoloNormalizedAdVideoTier) || null)
    : null
  const yoloAdStoryboardProfilesForRuntime = (
    !isYoloMusicMode
      ? (YOLO_AD_PROFILES[yoloStoryboardProfileRuntime] || YOLO_AD_PROFILES.local)
      : YOLO_AD_PROFILES.local
  )
  const yoloAdVideoProfilesForRuntime = (
    !isYoloMusicMode
      ? (YOLO_AD_PROFILES[yoloVideoProfileRuntime] || YOLO_AD_PROFILES.local)
      : YOLO_AD_PROFILES.local
  )
  const yoloMusicProfile = YOLO_MUSIC_PROFILES[yoloMusicQualityProfile] || YOLO_MUSIC_PROFILES.balanced
  const yoloAdStoryboardProfile = (
    yoloAdStoryboardProfilesForRuntime[yoloNormalizedAdStoryboardTier]
    || yoloAdStoryboardProfilesForRuntime.quality
    || yoloAdStoryboardProfilesForRuntime.low
    || {}
  )
  const yoloAdVideoProfile = (
    yoloAdVideoProfilesForRuntime[yoloNormalizedAdVideoTier]
    || yoloAdVideoProfilesForRuntime.quality
    || yoloAdVideoProfilesForRuntime.low
    || {}
  )
  const yoloAdSelectedLocalVideoWorkflow = useMemo(
    () => YOLO_AD_LOCAL_VIDEO_WORKFLOW_OPTIONS.find((option) => option.id === yoloAdLocalVideoWorkflowId) || YOLO_AD_LOCAL_VIDEO_WORKFLOW_OPTIONS[0],
    [yoloAdLocalVideoWorkflowId]
  )
  const yoloMusicSelectedVideoWorkflow = useMemo(() => {
    const saved = YOLO_MUSIC_VIDEO_WORKFLOW_OPTIONS.find((option) => option.id === yoloMusicVideoWorkflowId)
    if (saved) return saved
    const profileDefault = YOLO_MUSIC_VIDEO_WORKFLOW_OPTIONS.find((option) => option.id === yoloMusicProfile?.videoWorkflowId)
    return profileDefault || YOLO_MUSIC_VIDEO_WORKFLOW_OPTIONS[0]
  }, [yoloMusicProfile?.videoWorkflowId, yoloMusicVideoWorkflowId])
  const yoloStoryboardWorkflowId = String(
    isYoloMusicMode
      ? yoloMusicKeyframeWorkflowId || yoloMusicProfile?.storyboardWorkflowId
      : yoloAdStoryboardProfile?.storyboardWorkflowId
  ).trim()
  const yoloMusicCustomKeyframeValidation = useMemo(() => {
    const text = String(yoloMusicCustomKeyframeWorkflow?.jsonText || '').trim()
    if (!text) {
      return {
        ok: false,
        missing: [],
        warnings: [],
        endpoints: {},
        message: 'No custom workflow loaded yet.',
      }
    }
    try {
      return validateCustomKeyframeWorkflow(JSON.parse(text), { requireInputImage: false })
    } catch (error) {
      return {
        ok: false,
        missing: ['workflow_json'],
        warnings: [],
        endpoints: {},
        message: error?.message || 'Workflow JSON could not be parsed.',
      }
    }
  }, [yoloMusicCustomKeyframeWorkflow])
  const yoloMusicBrollFallbackValidation = useMemo(() => {
    const text = String(yoloMusicBrollFallbackWorkflow?.jsonText || '').trim()
    if (!text) {
      return {
        ok: false,
        missing: [],
        warnings: [],
        endpoints: {},
        message: 'No custom b-roll fallback workflow loaded yet.',
      }
    }
    try {
      return validateCustomKeyframeWorkflow(JSON.parse(text), { requireInputImage: false, forbidInputImage: true })
    } catch (error) {
      return {
        ok: false,
        missing: ['workflow_json'],
        warnings: [],
        endpoints: {},
        message: error?.message || 'Workflow JSON could not be parsed.',
      }
    }
  }, [yoloMusicBrollFallbackWorkflow])
  const yoloMusicCustomVideoValidation = useMemo(() => {
    const text = String(yoloMusicCustomVideoWorkflow?.jsonText || '').trim()
    if (!text) {
      return {
        ok: false,
        missing: [],
        warnings: [],
        endpoints: {},
        message: 'No custom video workflow loaded yet.',
      }
    }
    try {
      return validateCustomVideoWorkflow(JSON.parse(text))
    } catch (error) {
      return {
        ok: false,
        missing: ['workflow_json'],
        warnings: [],
        endpoints: {},
        message: error?.message || 'Workflow JSON could not be parsed.',
      }
    }
  }, [yoloMusicCustomVideoWorkflow])
  const shortFilmCustomKeyframeValidation = useMemo(() => {
    const text = String(shortFilmCustomKeyframeWorkflow?.jsonText || '').trim()
    if (!text) {
      return {
        ok: false,
        missing: [],
        warnings: [],
        endpoints: {},
        message: 'No custom workflow loaded yet.',
      }
    }
    try {
      return validateCustomKeyframeWorkflow(JSON.parse(text))
    } catch (error) {
      return {
        ok: false,
        missing: ['workflow_json'],
        warnings: [],
        endpoints: {},
        message: error?.message || 'Workflow JSON could not be parsed.',
      }
    }
  }, [shortFilmCustomKeyframeWorkflow])
  const shortFilmCustomVideoValidation = useMemo(() => {
    const text = String(shortFilmCustomVideoWorkflow?.jsonText || '').trim()
    if (!text) {
      return {
        ok: false,
        missing: [],
        warnings: [],
        endpoints: {},
        message: 'No custom video workflow loaded yet.',
      }
    }
    try {
      return validateCustomVideoWorkflow(JSON.parse(text))
    } catch (error) {
      return {
        ok: false,
        missing: ['workflow_json'],
        warnings: [],
        endpoints: {},
        message: error?.message || 'Workflow JSON could not be parsed.',
      }
    }
  }, [shortFilmCustomVideoWorkflow])
  const yoloAdCustomKeyframeValidation = useMemo(() => {
    const text = String(yoloAdCustomKeyframeWorkflow?.jsonText || '').trim()
    if (!text) {
      return {
        ok: false,
        missing: [],
        warnings: [],
        endpoints: {},
        message: 'No custom ad keyframe workflow loaded yet.',
      }
    }
    try {
      return validateCustomKeyframeWorkflow(JSON.parse(text), { requireInputImage: false })
    } catch (error) {
      return {
        ok: false,
        missing: ['workflow_json'],
        warnings: [],
        endpoints: {},
        message: error?.message || 'Workflow JSON could not be parsed.',
      }
    }
  }, [yoloAdCustomKeyframeWorkflow])
  const customGenerateImageValidation = useMemo(() => {
    const text = String(customGenerateImageWorkflow?.jsonText || '').trim()
    if (!text) {
      return {
        ok: false,
        missing: [],
        warnings: [],
        endpoints: {},
        message: 'No custom image workflow loaded yet.',
      }
    }
    try {
      return validateCustomKeyframeWorkflow(JSON.parse(text), {
        requireInputImage: false,
        requirePrompt: false,
        validateOptionalEndpoints: false,
      })
    } catch (error) {
      return {
        ok: false,
        missing: ['workflow_json'],
        warnings: [],
        endpoints: {},
        message: error?.message || 'Workflow JSON could not be parsed.',
      }
    }
  }, [customGenerateImageWorkflow])
  const customGenerateVideoValidation = useMemo(() => {
    const text = String(customGenerateVideoWorkflow?.jsonText || '').trim()
    if (!text) {
      return {
        ok: false,
        missing: [],
        warnings: [],
        endpoints: {},
        message: 'No custom video workflow loaded yet.',
      }
    }
    try {
      return validateCustomVideoWorkflow(JSON.parse(text), { requireInputImage: false })
    } catch (error) {
      return {
        ok: false,
        missing: ['workflow_json'],
        warnings: [],
        endpoints: {},
        message: error?.message || 'Workflow JSON could not be parsed.',
      }
    }
  }, [customGenerateVideoWorkflow])
  const customGenerateNeedsSetup = generationMode === 'single' && (
    (workflowId === CUSTOM_GENERATE_IMAGE_WORKFLOW_ID && !customGenerateImageValidation.ok)
    || (workflowId === CUSTOM_GENERATE_VIDEO_WORKFLOW_ID && !customGenerateVideoValidation.ok)
  )
  const customGenerateDisabledReason = workflowId === CUSTOM_GENERATE_IMAGE_WORKFLOW_ID
    ? customGenerateImageValidation.message
    : workflowId === CUSTOM_GENERATE_VIDEO_WORKFLOW_ID
      ? customGenerateVideoValidation.message
      : ''
  const isGenerateDisabled = baseGenerateDisabled || customGenerateNeedsSetup
  const yoloDefaultVideoWorkflowId = String(
    isYoloMusicMode
      ? yoloMusicSelectedVideoWorkflow?.id
      : yoloVideoProfileRuntime === 'local'
        ? yoloAdSelectedLocalVideoWorkflow?.id
        : yoloAdVideoProfile?.videoWorkflowId
  ).trim()
  const yoloStoryboardSupportsReferenceAnchors = useMemo(() => (
    STORYBOARD_REFERENCE_WORKFLOW_IDS.has(String(yoloStoryboardWorkflowId || '').trim())
  ), [yoloStoryboardWorkflowId])
  const yoloSelectedVideoWorkflowIds = useMemo(
    () => (yoloDefaultVideoWorkflowId ? [yoloDefaultVideoWorkflowId] : []),
    [yoloDefaultVideoWorkflowId]
  )
  const imageResolutionOptions = useMemo(() => {
    switch (String(workflowId || '').trim()) {
      case 'z-image-turbo':
        return IMAGE_RESOLUTION_PRESET_GROUPS.enhanced
      case 'nano-banana-2':
      case 'nano-banana-pro':
      case 'grok-text-to-image':
        return IMAGE_RESOLUTION_PRESET_GROUPS.enhanced
      case 'gpt-image-2-t2i':
      case 'gpt-image-2-edit':
        return IMAGE_RESOLUTION_PRESET_GROUPS.gptImage2
      default:
        return []
    }
  }, [workflowId])
  const imageResolutionControlVisible = category === 'image' && imageResolutionOptions.length > 0
  const seedreamUsesInputResolution = workflowId === 'seedream-5-lite-image-edit'
  const selectedImageResolutionValue = useMemo(() => (
    `${imageResolution.width}x${imageResolution.height}`
  ), [imageResolution])
  const selectedAssetNativeResolution = useMemo(() => {
    const width = Number(selectedAsset?.settings?.width ?? selectedAsset?.width)
    const height = Number(selectedAsset?.settings?.height ?? selectedAsset?.height)
    if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) return null
    return { width, height }
  }, [selectedAsset])
  const effectiveImageResolution = useMemo(() => {
    if (seedreamUsesInputResolution && selectedAssetNativeResolution) {
      return selectedAssetNativeResolution
    }
    return imageResolution
  }, [imageResolution, seedreamUsesInputResolution, selectedAssetNativeResolution])
  const currentOutputResolution = useMemo(
    () => (category === 'image' ? effectiveImageResolution : resolution),
    [category, effectiveImageResolution, resolution]
  )
  const imageResolutionHelperText = useMemo(() => {
    switch (String(workflowId || '').trim()) {
      case 'z-image-turbo':
        return 'Local render sizes. Square 2K (2048x2048) uses significantly more VRAM.'
      case 'nano-banana-2':
      case 'nano-banana-pro':
      case 'grok-text-to-image':
        return 'These map to provider aspect ratio plus a 1K or 2K render tier.'
      case 'gpt-image-2-t2i':
      case 'gpt-image-2-edit':
        return 'GPT Image 2 only supports a strict size list; unsupported sizes are auto-mapped.'
      default:
        return ''
    }
  }, [workflowId])
  const yoloSelectedVideoWorkflowSupportsCustomFps = useMemo(() => {
    // Local workflows that honor a user-supplied FPS in their
    // modify*Workflow() helpers. Cloud partner-node workflows ignore
    // it (the provider returns its own FPS) so they stay excluded.
    const customFpsWorkflowIds = new Set(['wan22-i2v', 'ltx23-i2v', MUSIC_VIDEO_SHOT_WORKFLOW_ID, CUSTOM_MUSIC_VIDEO_WORKFLOW_ID])
    return yoloSelectedVideoWorkflowIds.some((id) => customFpsWorkflowIds.has(String(id || '').trim()))
  }, [yoloSelectedVideoWorkflowIds])
  const yoloSelectedVideoWorkflowLabel = useMemo(
    () => yoloSelectedVideoWorkflowIds.map(getWorkflowDisplayLabel).join(' + '),
    [yoloSelectedVideoWorkflowIds]
  )
  const currentWorkflowTierMeta = useMemo(
    () => getWorkflowTierMeta(workflowId),
    [workflowId]
  )
  const currentWorkflowRuntime = useMemo(
    () => getWorkflowHardwareInfo(workflowId)?.runtime || '',
    [workflowId]
  )
  const currentWorkflowRuntimeLabel = useMemo(
    () => formatWorkflowHardwareRuntime(workflowId),
    [workflowId]
  )
  const currentWorkflowUsesCloud = currentWorkflowRuntime === 'cloud'
  const yoloStoryboardTierSummary = useMemo(
    () => formatWorkflowTierSummary(yoloStoryboardWorkflowId),
    [yoloStoryboardWorkflowId]
  )
  const yoloVideoTargetTierSummary = useMemo(
    () => yoloSelectedVideoWorkflowIds.map((id) => formatWorkflowTierSummary(id)).join(' + '),
    [yoloSelectedVideoWorkflowIds]
  )
  const yoloSelectedAdStageRouting = useMemo(() => {
    if (isYoloMusicMode) return null
    const imageWorkflowId = String(yoloAdStoryboardProfile?.storyboardWorkflowId || '').trim()
    const videoWorkflowId = String(yoloDefaultVideoWorkflowId || yoloAdVideoProfile?.videoWorkflowId || '').trim()
    const imageLabel = imageWorkflowId === 'image-edit-model-product'
      ? 'Qwen Image Edit 2509'
      : imageWorkflowId === 'nano-banana-2'
        ? 'Nano Banana 2'
        : getWorkflowDisplayLabel(imageWorkflowId)
    const videoLabel = videoWorkflowId === 'kling-o3-i2v'
      ? 'Kling 3.0'
      : getWorkflowDisplayLabel(videoWorkflowId)
    return {
      imageWorkflowId,
      videoWorkflowId,
      imageLabel,
      videoLabel,
      storyboardSourceLabel: yoloStoryboardProfileRuntimeMeta?.label || yoloStoryboardProfileRuntime,
      videoSourceLabel: yoloVideoProfileRuntimeMeta?.label || yoloVideoProfileRuntime,
      storyboardTierLabel: yoloSelectedStoryboardTierMeta?.label || yoloNormalizedAdStoryboardTier,
      videoTierLabel: yoloSelectedVideoTierMeta?.label || yoloNormalizedAdVideoTier,
    }
  }, [
    isYoloMusicMode,
    yoloAdStoryboardProfile,
    yoloAdVideoProfile,
    yoloDefaultVideoWorkflowId,
    yoloStoryboardProfileRuntimeMeta,
    yoloStoryboardProfileRuntime,
    yoloVideoProfileRuntimeMeta,
    yoloVideoProfileRuntime,
    yoloSelectedStoryboardTierMeta,
    yoloNormalizedAdStoryboardTier,
    yoloSelectedVideoTierMeta,
    yoloNormalizedAdVideoTier,
  ])
  const yoloDependencyWorkflowIds = useMemo(() => Array.from(new Set([
    yoloStoryboardWorkflowId,
    ...yoloSelectedVideoWorkflowIds,
  ].map((workflow) => String(workflow || '').trim()).filter((workflow) => (
    workflow && workflow !== CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID && workflow !== CUSTOM_MUSIC_VIDEO_WORKFLOW_ID
  )))), [
    yoloStoryboardWorkflowId,
    yoloSelectedVideoWorkflowIds,
  ])

  const runYoloDependencySnapshotCheck = useCallback(async () => {
    const requestVersion = yoloDependencyPanelVersionRef.current + 1
    yoloDependencyPanelVersionRef.current = requestVersion

    if (generationMode !== 'yolo') {
      setYoloDependencyPanel({
        status: 'idle',
        byWorkflow: {},
        checkedAt: Date.now(),
        error: '',
      })
      return null
    }

    if (!isConnected) {
      setYoloDependencyPanel((prev) => ({
        ...prev,
        status: 'offline',
        checkedAt: Date.now(),
        error: '',
      }))
      return null
    }

    if (yoloDependencyWorkflowIds.length === 0) {
      setYoloDependencyPanel({
        status: 'idle',
        byWorkflow: {},
        checkedAt: Date.now(),
        error: '',
      })
      return null
    }

    setYoloDependencyPanel((prev) => ({
      ...prev,
      status: 'checking',
      checkedAt: Date.now(),
      error: '',
    }))

    try {
      const results = await Promise.all(yoloDependencyWorkflowIds.map((workflow) => checkWorkflowDependencies(workflow)))
      if (yoloDependencyPanelVersionRef.current !== requestVersion) return null

      setYoloDependencyPanel({
        status: getDependencyAggregateStatus(results),
        byWorkflow: buildDependencyResultMap(results),
        checkedAt: Date.now(),
        error: '',
      })
      return results
    } catch (error) {
      if (yoloDependencyPanelVersionRef.current !== requestVersion) return null
      setYoloDependencyPanel((prev) => ({
        ...prev,
        status: 'error',
        checkedAt: Date.now(),
        error: error instanceof Error ? error.message : String(error || 'Dependency check failed'),
      }))
      return null
    }
  }, [generationMode, isConnected, yoloDependencyWorkflowIds])

  useEffect(() => {
    void runYoloDependencySnapshotCheck()
  }, [runYoloDependencySnapshotCheck])

  const yoloSceneCount = yoloActivePlan.length
  const yoloVariants = useMemo(() => flattenYoloPlanVariants(yoloActivePlan), [yoloActivePlan])
  const yoloQueueVariants = yoloVariants
  const yoloAdNativeTextEntries = useMemo(() => {
    if (isYoloMusicMode || !Array.isArray(yoloPlan) || yoloPlan.length === 0) return []
    const entries = []
    let cursor = 0
    for (const scene of yoloPlan) {
      for (const shot of scene?.shots || []) {
        const durationSeconds = Math.max(0.5, Number(shot?.durationSeconds) || 3)
        const textOverlay = String(shot?.textOverlay || '').trim()
        const endCard = String(shot?.endCard || '').trim()
        const adBeat = String(shot?.adBeat || '').trim().toLowerCase()
        if (textOverlay) {
          entries.push({
            kind: 'overlay',
            text: textOverlay,
            startTime: cursor + Math.min(0.25, durationSeconds * 0.12),
            duration: Math.max(1.2, durationSeconds - 0.35),
            sceneId: scene.id,
            shotId: shot.id,
          })
        }
        if (endCard || adBeat.includes('end')) {
          const endCardText = [
            yoloAdBrandName || 'Brand',
            yoloAdProductName,
            endCard || 'Call to action',
          ].filter(Boolean).join('\n')
          entries.push({
            kind: 'end-card',
            text: endCardText,
            startTime: cursor,
            duration: Math.max(1.5, durationSeconds),
            sceneId: scene.id,
            shotId: shot.id,
          })
        }
        cursor += durationSeconds
      }
    }
    return entries
  }, [isYoloMusicMode, yoloAdBrandName, yoloAdProductName, yoloPlan])
  const yoloStoryboardAssetMap = useMemo(() => {
    const map = new Map()
    for (const asset of assets) {
      const key = asset?.yolo?.key
      if (!key || asset?.yolo?.stage !== 'storyboard' || asset?.type !== 'image') continue
      const assetMode = asset?.yolo?.mode
      const modeMatches = yoloModeKey === 'music'
        ? assetMode === 'music'
        : assetMode !== 'music'
      if (!modeMatches) continue
      const existing = map.get(key)
      const assetTime = new Date(asset.createdAt || 0).getTime()
      const existingTime = existing ? new Date(existing.createdAt || 0).getTime() : -1
      if (!existing || assetTime >= existingTime) {
        map.set(key, asset)
      }
    }
    return map
  }, [assets, yoloModeKey])
  const yoloStoryboardReadyCount = useMemo(
    () => yoloQueueVariants.filter((variant) => yoloStoryboardAssetMap.has(variant.key)).length,
    [yoloQueueVariants, yoloStoryboardAssetMap]
  )
  // Global voice-audition cache (cross-project), hydrated from localStorage.
  const [voicePreviews, setVoicePreviews] = useState(() => readVoicePreviewCache())

  // LTX one-shot chain: compose a reference-anchored first frame, then animate
  // it with LTX i2v once the frame asset lands. Pending entries are matched to
  // the composed frame by a oneShotToken; firedOneShotTokensRef prevents the
  // watcher effect from queueing the animation twice.
  const [pendingLtxOneShots, setPendingLtxOneShots] = useState([])
  const firedOneShotTokensRef = useRef(new Set())

  // Per-shot generated voice clips (UGC voiceover step), keyed by variant.key.
  // Mirrors yoloStoryboardAssetMap but for audio assets stamped with
  // yolo.stage === 'voice'. One pinned voice per ad, one clip per spoken shot;
  // the video queue swaps LTX I2V -> IA2V when a clip exists for the shot.
  const yoloUgcVoiceAssetMap = useMemo(() => {
    const map = new Map()
    for (const asset of assets) {
      if (asset?.type !== 'audio') continue
      const meta = asset?.yolo || asset?.settings?.yolo || null
      if (!meta || meta.stage !== 'voice') continue
      const key = meta.variantKey || meta.key
      if (!key) continue
      const modeMatches = yoloModeKey === 'music' ? meta.mode === 'music' : meta.mode !== 'music'
      if (!modeMatches) continue
      const existing = map.get(key)
      const assetTime = new Date(asset.createdAt || 0).getTime()
      const existingTime = existing ? new Date(existing.createdAt || 0).getTime() : -1
      if (!existing || assetTime >= existingTime) map.set(key, asset)
    }
    return map
  }, [assets, yoloModeKey])
  const yoloCloudCreditRows = useMemo(() => {
    const rows = []
    const keyframeRunCount = yoloQueueVariants.length
    const keyframeWorkflowId = String(yoloStoryboardWorkflowId || '').trim()
    if (keyframeWorkflowId) {
      const keyframeCheck = yoloDependencyPanel.byWorkflow?.[keyframeWorkflowId] || null
      const keyframeRuntime = getWorkflowHardwareInfo(keyframeWorkflowId)?.runtime || ''
      rows.push({
        id: `keyframes:${keyframeWorkflowId}`,
        stageLabel: 'Keyframes',
        workflowId: keyframeWorkflowId,
        workflowLabel: getWorkflowDisplayLabel(keyframeWorkflowId),
        runCount: keyframeRunCount,
        isCloud: keyframeRuntime === 'cloud',
        estimatedCredits: keyframeCheck?.estimatedCredits || null,
        hasPriceMetadata: Boolean(keyframeCheck?.hasPriceMetadata),
      })
    }

    yoloSelectedVideoWorkflowIds.forEach((videoWorkflowId, index) => {
      const normalized = String(videoWorkflowId || '').trim()
      if (!normalized) return
      const videoCheck = yoloDependencyPanel.byWorkflow?.[normalized] || null
      const videoRuntime = getWorkflowHardwareInfo(normalized)?.runtime || ''
      rows.push({
        id: `video:${normalized}:${index}`,
        stageLabel: yoloSelectedVideoWorkflowIds.length > 1 ? `Video ${index + 1}` : 'Video',
        workflowId: normalized,
        workflowLabel: getWorkflowDisplayLabel(normalized),
        runCount: yoloQueueVariants.length,
        isCloud: videoRuntime === 'cloud',
        estimatedCredits: videoCheck?.estimatedCredits || null,
        hasPriceMetadata: Boolean(videoCheck?.hasPriceMetadata),
      })
    })
    return rows
  }, [
    yoloDependencyPanel.byWorkflow,
    yoloQueueVariants.length,
    yoloSelectedVideoWorkflowIds,
    yoloStoryboardWorkflowId,
  ])
  const yoloCloudCreditProjection = useMemo(() => {
    let minTotal = 0
    let maxTotal = 0
    let hasAnyCloudRows = false
    let hasKnownCloudEstimates = false
    let hasUnknownCloudEstimates = false

    for (const row of yoloCloudCreditRows) {
      if (!row?.isCloud) continue
      hasAnyCloudRows = true
      const estimate = row?.estimatedCredits
      const runCount = Math.max(0, Number(row?.runCount) || 0)
      const min = Number(estimate?.min)
      const max = Number(estimate?.max)
      if (!Number.isFinite(min) || !Number.isFinite(max)) {
        hasUnknownCloudEstimates = true
        continue
      }
      hasKnownCloudEstimates = true
      minTotal += min * runCount
      maxTotal += max * runCount
    }

    return {
      hasAnyCloudRows,
      hasKnownCloudEstimates,
      hasUnknownCloudEstimates,
      minTotal,
      maxTotal,
    }
  }, [yoloCloudCreditRows])
  const yoloSubTabMeta = useMemo(
    () => DIRECTOR_SUBTABS.find((tab) => tab.id === directorSubTab) || DIRECTOR_SUBTABS[0],
    [directorSubTab]
  )
  const yoloSubTabHelperText = yoloSubTabMeta?.helper || ''
  const yoloSubTabTitle = yoloSubTabMeta?.label || ''
  const isYoloStillsStep = directorSubTab === 'scene-shot'
  const isYoloVideoStep = directorSubTab === 'video-pass'
  const yoloSceneStats = useMemo(() => {
    const stats = new Map()
    for (const scene of yoloActivePlan || []) {
      stats.set(scene.id, {
        shotCount: Array.isArray(scene?.shots) ? scene.shots.length : 0,
        variantCount: 0,
        readyCount: 0,
      })
    }
    for (const variant of yoloQueueVariants || []) {
      const id = variant?.sceneId
      if (!id) continue
      const current = stats.get(id) || { shotCount: 0, variantCount: 0, readyCount: 0 }
      current.variantCount += 1
      if (yoloStoryboardAssetMap.has(variant.key)) current.readyCount += 1
      stats.set(id, current)
    }
    return stats
  }, [yoloActivePlan, yoloQueueVariants, yoloStoryboardAssetMap])
  const [selectedYoloSceneId, setSelectedYoloSceneId] = useState(null)
  useEffect(() => {
    if (!Array.isArray(yoloActivePlan) || yoloActivePlan.length === 0) {
      if (selectedYoloSceneId !== null) setSelectedYoloSceneId(null)
      return
    }
    const hasSelection = yoloActivePlan.some((scene) => scene.id === selectedYoloSceneId)
    if (!hasSelection) {
      setSelectedYoloSceneId(yoloActivePlan[0].id)
    }
  }, [selectedYoloSceneId, yoloActivePlan])
  const selectedYoloSceneIndex = useMemo(
    () => yoloActivePlan.findIndex((scene) => scene.id === selectedYoloSceneId),
    [selectedYoloSceneId, yoloActivePlan]
  )
  const selectedYoloScene = useMemo(
    () => (selectedYoloSceneIndex >= 0 ? yoloActivePlan[selectedYoloSceneIndex] : null),
    [selectedYoloSceneIndex, yoloActivePlan]
  )
  useEffect(() => {
    if (generationMode !== 'yolo') return
    if ((directorSubTab === 'scene-shot' || directorSubTab === 'video-pass') && !yoloCanEditScenes) {
      setDirectorSubTab('plan-script')
    }
  }, [directorSubTab, generationMode, yoloCanEditScenes])
  const assetNameById = useMemo(() => {
    const map = new Map()
    for (const asset of assets || []) {
      if (asset?.id) map.set(asset.id, asset.name || String(asset.id))
    }
    return map
  }, [assets])

  const queuedJobs = useMemo(
    () => generationQueue.filter(j => j.status === 'queued'),
    [generationQueue]
  )
  const activeJobs = useMemo(
    () => generationQueue.filter(j => ACTIVE_JOB_STATUSES.includes(j.status)),
    [generationQueue]
  )
  const hasJobs = generationQueue.length > 0
  const queuedCount = queuedJobs.length
  const activeCount = activeJobs.length

  useEffect(() => {
    if (!imageResolutionControlVisible) return
    const hasMatchingPreset = imageResolutionOptions.some((option) => (
      option.width === imageResolution.width && option.height === imageResolution.height
    ))
    if (!hasMatchingPreset && imageResolutionOptions[0]) {
      setImageResolution({
        width: imageResolutionOptions[0].width,
        height: imageResolutionOptions[0].height,
      })
    }
  }, [imageResolution, imageResolutionControlVisible, imageResolutionOptions])

  // Calculate aspect ratio mismatch warning (only for workflows that use an input image)
  const aspectRatioWarning = useMemo(() => {
    if (!currentWorkflow?.needsImage) return null
    if (!selectedAsset || !selectedAsset.settings) return null
    
    const inputWidth = selectedAsset.settings.width || selectedAsset.width
    const inputHeight = selectedAsset.settings.height || selectedAsset.height
    
    if (!inputWidth || !inputHeight) return null
    
    const inputAspect = inputWidth / inputHeight
    const outputAspect = currentOutputResolution.width / currentOutputResolution.height
    const aspectDiff = Math.abs(inputAspect - outputAspect)
    
    // Warn if aspect ratio differs by more than 5%
    if (aspectDiff > 0.05) {
      const inputLabel = inputAspect > 1 ? 'landscape' : inputAspect < 1 ? 'portrait' : 'square'
      const outputLabel = outputAspect > 1 ? 'landscape' : outputAspect < 1 ? 'portrait' : 'square'
      
      return {
        inputAspect: inputAspect.toFixed(2),
        outputAspect: outputAspect.toFixed(2),
        inputLabel,
        outputLabel,
        inputResolution: `${inputWidth}x${inputHeight}`,
        outputResolution: `${currentOutputResolution.width}x${currentOutputResolution.height}`,
      }
    }
    
    return null
  }, [currentOutputResolution, currentWorkflow?.needsImage, selectedAsset])

  // ============================================
  // Generation queue + handler
  // ============================================
  const updateJob = useCallback((jobId, updater) => {
    setGenerationQueue(prev => prev.map(job => {
      if (job.id !== jobId) return job
      const updates = typeof updater === 'function' ? updater(job) : updater
      const next = { ...job, ...updates }
      const statusChanged = updates && Object.prototype.hasOwnProperty.call(updates, 'status') && updates.status !== job.status
      if (statusChanged && ACTIVE_JOB_STATUSES.includes(next.status) && !next.startedAt) {
        next.startedAt = Date.now()
      }
      if (statusChanged && (next.status === 'done' || next.status === 'error') && !next.completedAt) {
        next.completedAt = Date.now()
        const start = Number(next.startedAt || next.createdAt)
        if (Number.isFinite(start) && start > 0) {
          next.elapsedMs = Math.max(0, next.completedAt - start)
        }
      }
      return next
    }))
  }, [])

  const updateJobByPromptId = useCallback((promptId, updater) => {
    if (!promptId) return
    setGenerationQueue(prev => prev.map(job => {
      if (job.promptId !== promptId) return job
      const updates = typeof updater === 'function' ? updater(job) : updater
      const next = { ...job, ...updates }
      const statusChanged = updates && Object.prototype.hasOwnProperty.call(updates, 'status') && updates.status !== job.status
      if (statusChanged && ACTIVE_JOB_STATUSES.includes(next.status) && !next.startedAt) {
        next.startedAt = Date.now()
      }
      if (statusChanged && (next.status === 'done' || next.status === 'error') && !next.completedAt) {
        next.completedAt = Date.now()
        const start = Number(next.startedAt || next.createdAt)
        if (Number.isFinite(start) && start > 0) {
          next.elapsedMs = Math.max(0, next.completedAt - start)
        }
      }
      return next
    }))
  }, [])

  // Listen for ComfyUI progress events and map to jobs
  useEffect(() => {
    const handleProgress = (data) => {
      if (!data?.promptId) return
      const percent = data.max > 0 ? Math.round((data.value / data.max) * 100) : 0
      updateJobByPromptId(data.promptId, (job) => {
        if (job.status === 'done' || job.status === 'error') return job
        return {
          ...job,
          status: job.status === 'queued' ? 'running' : job.status,
          progress: Math.min(99, Math.max(job.progress || 0, percent))
        }
      })
    }

    const handleExecuting = (data) => {
      if (!data?.promptId) return
      updateJobByPromptId(data.promptId, { node: data.node })
    }

    const handleComplete = (data) => {
      if (!data?.promptId) return
      updateJobByPromptId(data.promptId, (job) => ({
        ...job,
        progress: Math.max(job.progress || 0, 100)
      }))
    }

    comfyui.on('progress', handleProgress)
    comfyui.on('executing', handleExecuting)
    comfyui.on('complete', handleComplete)

    return () => {
      comfyui.off('progress', handleProgress)
      comfyui.off('executing', handleExecuting)
      comfyui.off('complete', handleComplete)
    }
  }, [updateJobByPromptId])

  // ComfyUI activity log (executing, complete, status, errors) for troubleshooting
  const progressPercentRef = useRef({})
  useEffect(() => {
    const handleProgress = (data) => {
      if (!data?.promptId) return
      const pct = data.max > 0 ? Math.round((data.value / data.max) * 100) : 0
      const key = data.promptId
      const last = progressPercentRef.current[key]
      if (last === undefined || pct - last >= 10 || pct === 100) {
        progressPercentRef.current[key] = pct
        addComfyLog('progress', `Prompt ${String(data.promptId).slice(0, 8)}… ${pct}%`)
      }
    }
    const handleExecuting = (data) => {
      if (!data?.promptId) return
      addComfyLog('exec', data.node !== undefined ? `Executing node ${data.node}` : `Executing prompt ${String(data.promptId).slice(0, 8)}…`)
    }
    const handleExecuted = (data) => {
      if (data?.node !== undefined) addComfyLog('exec', `Executed node ${data.node}`)
    }
    const handleComplete = (data) => {
      if (data?.promptId) addComfyLog('ok', `Complete prompt ${String(data.promptId).slice(0, 8)}…`)
    }
    const handleStatus = (data) => {
      if (data?.execution_info?.queue_remaining !== undefined) {
        addComfyLog('status', `Queue: ${data.execution_info.queue_remaining} remaining`)
      }
    }
    comfyui.on('progress', handleProgress)
    comfyui.on('executing', handleExecuting)
    comfyui.on('executed', handleExecuted)
    comfyui.on('complete', handleComplete)
    comfyui.on('status', handleStatus)
    return () => {
      comfyui.off('progress', handleProgress)
      comfyui.off('executing', handleExecuting)
      comfyui.off('executed', handleExecuted)
      comfyui.off('complete', handleComplete)
      comfyui.off('status', handleStatus)
    }
  }, [addComfyLog])
  useEffect(() => {
    if (comfyLogExpanded && comfyLogEndRef.current) comfyLogEndRef.current.scrollIntoView({ behavior: 'smooth' })
  }, [comfyLogExpanded, comfyLogLines])

  const openStoryboardPdfPreview = useCallback((pdfUrl) => {
    if (!pdfUrl || typeof window === 'undefined') return
    try {
      window.open(pdfUrl, '_blank', 'noopener,noreferrer')
    } catch (_) {
      // Ignore popup/open failures.
    }
  }, [])

  const exportStoryboardPdfBatch = useCallback(async (batch) => {
    if (!batch || !currentProjectHandle) return null
    const items = Array.isArray(batch.items) ? batch.items : []
    if (items.length === 0) return null

    const sortedItems = [...items].sort((a, b) => {
      const sequenceDiff = (Number(a.sequence) || 0) - (Number(b.sequence) || 0)
      if (sequenceDiff !== 0) return sequenceDiff
      return (Number(a.itemIndex) || 0) - (Number(b.itemIndex) || 0)
    })

    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter', compress: true })
    const pageWidth = doc.internal.pageSize.getWidth()
    const pageHeight = doc.internal.pageSize.getHeight()
    const margin = 32
    const headerHeight = 52
    const colGap = 18
    // Landscape layout tuned for 6 keyframe images per page (3 columns x 2 rows).
    const rowGap = 12
    const columns = 3
    const cardWidth = (pageWidth - (margin * 2) - (colGap * (columns - 1))) / columns
    const imageHeight = Math.round(cardWidth * (9 / 16))
    const labelHeight = 14
    const promptHeight = 36
    const cardHeight = imageHeight + labelHeight + promptHeight + 10
    const maxPromptLines = 3
    // Render each keyframe image at higher raster DPI to avoid pixelation in the PDF.
    const pdfRasterScale = Math.max(2, Math.min(5, 220 / 72))

    const loadImage = (src) => new Promise((resolve, reject) => {
      const img = new window.Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => resolve(img)
      img.onerror = reject
      img.src = src
    })

    const drawPageHeader = (pageNumber) => {
      // Reset header text color each page so later card styling doesn't tint headers.
      doc.setTextColor(0, 0, 0)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(14)
      const projectName = String(currentProject?.name || '').trim()
      doc.text(
        projectName || `Storyboard ${batch.modeLabel || 'Ad'}`,
        margin,
        margin + 14
      )
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      const subtitle = projectName
        ? `${batch.modeLabel || 'Ad'} storyboard`
        : `Generated ${new Date(batch.createdAt || Date.now()).toLocaleString()}`
      doc.text(subtitle, margin, margin + 28)
      doc.text(`Page ${pageNumber}`, margin, margin + 40)
      doc.setDrawColor(0, 0, 0)
      doc.line(margin, margin + 46, pageWidth - margin, margin + 46)
    }

    let pageNumber = 1
    let row = 0
    let col = 0
    let cursorY = margin + headerHeight
    drawPageHeader(pageNumber)

    for (let index = 0; index < sortedItems.length; index += 1) {
      const item = sortedItems[index]

      if (cursorY + cardHeight > pageHeight - margin) {
        doc.addPage()
        pageNumber += 1
        row = 0
        col = 0
        cursorY = margin + headerHeight
        drawPageHeader(pageNumber)
      }

      const cardX = margin + (col * (cardWidth + colGap))
      const cardY = cursorY
      const imageX = cardX + 1
      const imageY = cardY + 1
      const imageW = cardWidth - 2
      const imageH = imageHeight

      doc.setDrawColor(90, 90, 90)
      doc.setFillColor(20, 20, 20)
      doc.rect(cardX, cardY, cardWidth, imageHeight + labelHeight + promptHeight + 6, 'FD')

      let imagePlaced = false
      if (item?.url) {
        try {
          const img = await loadImage(item.url)
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(2, Math.floor(imageW * pdfRasterScale))
          canvas.height = Math.max(2, Math.floor(imageH * pdfRasterScale))
          const ctx = canvas.getContext('2d')
          if (ctx) {
            ctx.fillStyle = '#111111'
            ctx.fillRect(0, 0, canvas.width, canvas.height)
            ctx.imageSmoothingEnabled = true
            ctx.imageSmoothingQuality = 'high'
            const scale = Math.min(canvas.width / Math.max(1, img.width), canvas.height / Math.max(1, img.height))
            const drawW = Math.max(1, Math.round(img.width * scale))
            const drawH = Math.max(1, Math.round(img.height * scale))
            const drawX = Math.floor((canvas.width - drawW) / 2)
            const drawY = Math.floor((canvas.height - drawH) / 2)
            ctx.drawImage(img, drawX, drawY, drawW, drawH)
            const dataUrl = canvas.toDataURL('image/png')
            doc.addImage(dataUrl, 'PNG', imageX, imageY, imageW, imageH)
            imagePlaced = true
          }
        } catch (_) {
          imagePlaced = false
        }
      }

      if (!imagePlaced) {
        doc.setDrawColor(120, 120, 120)
        doc.rect(imageX, imageY, imageW, imageH)
        doc.setFont('helvetica', 'italic')
        doc.setFontSize(8)
        doc.setTextColor(180, 180, 180)
        doc.text('Image unavailable', imageX + 8, imageY + 14)
      }

      const labelText = String(item?.shotId || item?.sceneId || '').trim().toLowerCase() || `shot_${index + 1}`
      doc.setTextColor(220, 220, 220)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8)
      doc.text(labelText, cardX + 4, cardY + imageHeight + 11)

      const promptText = String(item?.prompt || '').replace(/\s+/g, ' ').trim() || '(no prompt saved)'
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7)
      doc.setTextColor(205, 205, 205)
      const wrapped = doc.splitTextToSize(promptText, cardWidth - 8)
      const lines = wrapped.slice(0, maxPromptLines)
      doc.text(lines, cardX + 4, cardY + imageHeight + labelHeight + 10)

      col += 1
      if (col >= columns) {
        col = 0
        row += 1
        cursorY = margin + headerHeight + (row * (cardHeight + rowGap))
      }
    }

    const pdfBlob = doc.output('blob')
    const labelToken = slugifyNameToken(
      stripFileExtension(batch.directorLabel || ''),
      { fallback: 'keyframes', maxLength: 28 }
    )
    const dateStamp = new Date(batch.createdAt || Date.now())
      .toISOString()
      .replace(/[:.]/g, '-')
    const fileName = `director_${batch.modeKey || 'ad'}_${labelToken}_keyframes_${dateStamp}.pdf`
    const file = new File([pdfBlob], fileName, { type: 'application/pdf' })
    const imported = await importAsset(currentProjectHandle, file, 'images')

    let pdfUrl = null
    try {
      if (imported?.path) {
        pdfUrl = await getProjectFileUrl(currentProjectHandle, imported.path)
      }
    } catch (_) {
      pdfUrl = null
    }
    if (!pdfUrl) {
      pdfUrl = URL.createObjectURL(pdfBlob)
    }

    return {
      fileName,
      relativePath: imported?.path || '',
      url: pdfUrl,
      frameCount: sortedItems.length,
    }
  }, [currentProject?.name, currentProjectHandle])

  const finalizeStoryboardPdfBatchForJob = useCallback(async () => {
    // Automatic keyframe PDF export is disabled.
    // Users now explicitly generate PDFs with the "Create Storyboard PDF" button.
  }, [])

  const enqueueJob = useCallback((job) => {
    setGenerationQueue(prev => [...prev, job])
  }, [])

  const queuePeopleWizardJob = useCallback((overrides = {}) => {
    const workflowId = String(overrides.workflowId || 'z-image-turbo').trim()
    const peopleWizard = overrides.peopleWizard || null
    const inputAssetId = overrides.inputAssetId || null
    const referenceAssetId1 = overrides.referenceAssetId1 || null
    const referenceAssetId2 = overrides.referenceAssetId2 || null
    const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const seedValue = Number.isFinite(Number(overrides.seed)) ? Number(overrides.seed) : Number(seed) || Math.floor(Math.random() * 1000000000)
    const resolutionValue = overrides.resolution || imageResolution
    const assetPrefix = String(peopleWizard?.assetPrefix || overrides.assetPrefix || '').trim()
    const imageAssetLookup = (assetId) => (assetId ? snapshotGenerationAsset(assets.find((asset) => asset?.id === assetId) || null) : null)
    const job = {
      id: jobId,
      createdAt: Date.now(),
      category: 'image',
      workflowId,
      workflowLabel: String(overrides.workflowLabel || getWorkflowDisplayLabel(workflowId) || workflowId || 'People Wizard').trim(),
      needsImage: Boolean(overrides.needsImage ?? workflowId !== 'z-image-turbo'),
      inputAssetType: workflowId === 'z-image-turbo' ? null : 'image',
      prompt: String(overrides.prompt || '').trim(),
      negativePrompt: String(overrides.negativePrompt || '').trim(),
      tags: [],
      seed: seedValue,
      duration: 0,
      fps: 0,
      interpolationMultiplier: 4,
      enableFpsMultiplier: false,
      resolution: resolutionValue,
      wanQualityPreset: 'balanced',
      editSteps: editSteps,
      editCfg: editCfg,
      musicTags: '',
      lyrics: '',
      musicDuration: 0,
      bpm: 0,
      keyscale: '',
      inputAssetId,
      inputAssetName: inputAssetId ? (assets.find((asset) => asset?.id === inputAssetId)?.name || '') : '',
      audioAssetId: null,
      audioAssetName: '',
      assetFieldIds: {},
      inputFromTimelineFrame: false,
      referenceAssetId1,
      referenceAssetId2,
      peopleWizard: {
        ...(peopleWizard || {}),
        assetPrefix,
      },
      frameTime: 0,
      status: 'queued',
      progress: 0,
      promptId: null,
      node: null,
      error: null,
      originProject: currentProjectHandle ? {
        handle: currentProjectHandle,
        name: currentProject?.name || '',
        path: typeof currentProjectHandle === 'string' ? currentProjectHandle : null,
        created: currentProject?.created || null,
      } : null,
      sourceAssets: {
        input: imageAssetLookup(inputAssetId),
        reference1: imageAssetLookup(referenceAssetId1),
        reference2: imageAssetLookup(referenceAssetId2),
        audio: null,
        assetFields: {},
      },
    }
    enqueueJob(job)
    return job
  }, [
    assets,
    currentProject,
    currentProjectHandle,
    editCfg,
    editSteps,
    enqueueJob,
    imageResolution,
    seed,
  ])

  const buildPeopleWizardAssetName = useCallback((prefix, suffix, fallbackName) => {
    const base = slugifyNameToken(prefix || '', { fallback: '', maxLength: 48 })
    if (!base) return fallbackName || ''
    const safeSuffix = String(suffix || '').trim()
    return safeSuffix ? `${base}_${safeSuffix}` : base
  }, [])

  const inferPeopleWizardAssetPrefix = useCallback((asset, fallbackValue = '') => {
    const metadataPrefix = slugifyNameToken(asset?.peopleWizard?.assetPrefix || '', { fallback: '', maxLength: 48 })
    if (metadataPrefix) return metadataPrefix
    const rawName = String(asset?.name || '').trim()
    if (!rawName) return slugifyNameToken(fallbackValue || '', { fallback: '', maxLength: 48 })
    const baseName = rawName
      .replace(/\.[a-z0-9]{1,8}$/i, '')
      .replace(/_I\d+$/i, '')
      .replace(/_(image|sheet)$/i, '')
    return slugifyNameToken(baseName || fallbackValue || '', { fallback: '', maxLength: 48 })
  }, [])

  const requestConfirm = useCallback(({
    title = 'Confirm action',
    message = '',
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    tone = 'danger',
  }) => {
    if (confirmResolverRef.current) {
      confirmResolverRef.current(false)
      confirmResolverRef.current = null
    }
    return new Promise((resolve) => {
      confirmResolverRef.current = resolve
      setConfirmDialog({ title, message, confirmLabel, cancelLabel, tone })
    })
  }, [])

  const resolveConfirmDialog = useCallback((accepted) => {
    setConfirmDialog(null)
    const resolve = confirmResolverRef.current
    confirmResolverRef.current = null
    if (resolve) resolve(Boolean(accepted))
  }, [])

  useEffect(() => () => {
    if (confirmResolverRef.current) {
      confirmResolverRef.current(false)
      confirmResolverRef.current = null
    }
  }, [])

  const confirmLargeQueueBatch = useCallback(async (jobCount, label) => {
    if (jobCount <= YOLO_QUEUE_CONFIRM_THRESHOLD) return true
    return requestConfirm({
      title: 'Large queue batch',
      message: `You are about to queue ${jobCount} ${label} jobs.\n\nTip: use smaller shot/angle/take counts for quicker test batches.`,
      confirmLabel: 'Queue jobs',
      cancelLabel: 'Cancel',
      tone: 'primary',
    })
  }, [requestConfirm])

  const handleInstallYoloMusicCustomKeyframeBridge = useCallback(async () => {
    const bridge = typeof window !== 'undefined' ? window.electronAPI?.comfyBridge : null
    if (!bridge?.install) {
      const unavailable = normalizeComfyStudioBridgeStatus({
        state: 'unavailable',
        installed: false,
        message: 'Velorn Bridge is only available in the desktop app.',
      })
      setYoloMusicCustomKeyframeBridgeStatus(unavailable)
      addComfyLog('warning', unavailable.message)
      return unavailable
    }

    setYoloMusicCustomKeyframeBridgeBusy(true)
    try {
      const result = await bridge.install()
      const status = normalizeComfyStudioBridgeStatus(result)
      setYoloMusicCustomKeyframeBridgeStatus(status)

      if (!result?.success) {
        addComfyLog('error', status.message || status.error || 'Could not install the Velorn Bridge.')
        return status
      }

      addComfyLog('ok', status.message)
      if (!result?.restartRequired) return status

      const restartNow = await requestConfirm({
        title: 'Restart ComfyUI now?',
        message: 'The Velorn Bridge is installed. Restart ComfyUI now to load the Send to Velorn button.\n\nIf this ComfyUI session was started outside Velorn, restart it manually and then re-check the bridge.',
        confirmLabel: 'Restart ComfyUI',
        cancelLabel: 'Later',
        tone: 'primary',
      })
      if (!restartNow) return status

      const snapshot = isComfyLauncherAvailable() ? getComfyLauncherSnapshot() : null
      const ownsRunning = Boolean(snapshot
        && snapshot.ownership === 'ours'
        && (snapshot.state === 'running' || snapshot.state === 'starting'))
      const canStart = Boolean(snapshot
        && (snapshot.state === 'idle' || snapshot.state === 'stopped' || snapshot.state === 'crashed')
        && snapshot.launcherScript)

      if (!ownsRunning && !canStart) {
        addComfyLog('warning', 'Bridge installed. Restart ComfyUI manually, then click Re-check in the custom workflow panel.')
        return status
      }

      addComfyLog('status', ownsRunning ? 'Restarting ComfyUI for the bridge...' : 'Starting ComfyUI for the bridge...')
      const actionResult = ownsRunning ? await restartComfyLauncher() : await startComfyLauncher()
      if (actionResult?.success === false) {
        addComfyLog('error', `Could not ${ownsRunning ? 'restart' : 'start'} ComfyUI: ${actionResult?.error || 'unknown error.'}`)
        return status
      }

      const wait = await waitForComfyLauncherState(['running', 'external'], { timeoutMs: 180_000 })
      if (wait.timedOut) {
        addComfyLog('warning', 'Bridge installed, but ComfyUI did not report ready within 3 minutes. Check the launcher log, then Re-check.')
        return status
      }

      addComfyLog('ok', wait.state?.state === 'running'
        ? 'ComfyUI restarted. The bridge button should appear after the embedded tab reloads.'
        : 'ComfyUI is running externally. Reload or restart it manually if the bridge button is not visible.')
      await recheckConnection?.()
      await handleCheckYoloMusicCustomKeyframeBridge({ silent: true })
      return status
    } catch (error) {
      const next = normalizeComfyStudioBridgeStatus({
        state: 'unavailable',
        installed: false,
        error: error?.message || 'Could not install the Velorn Bridge.',
      })
      setYoloMusicCustomKeyframeBridgeStatus(next)
      addComfyLog('error', next.message)
      return next
    } finally {
      setYoloMusicCustomKeyframeBridgeBusy(false)
    }
  }, [addComfyLog, handleCheckYoloMusicCustomKeyframeBridge, recheckConnection, requestConfirm])

  const getExistingYoloStageKeys = useCallback((stage) => {
    const keys = new Set()
    const modeMatches = (mode) => (
      yoloModeKey === 'music'
        ? mode === 'music'
        : mode !== 'music'
    )
    const addYoloKeys = (yolo) => {
      if (!yolo || yolo.stage !== stage || !modeMatches(yolo.mode)) return
      const key = String(yolo.key || '').trim()
      if (key) keys.add(key)
      if (stage === 'video') {
        const variantKey = String(yolo.variantKey || '').trim()
        const workflowId = String(yolo.workflowId || '').trim()
        if (variantKey && workflowId) keys.add(`${variantKey}::${workflowId}`)
        if (variantKey && !workflowId) keys.add(variantKey)
      }
    }

    for (const job of generationQueue || []) {
      if (job?.status === 'error') continue
      addYoloKeys(job?.yolo)
    }

    for (const asset of assets || []) {
      if (stage === 'storyboard' && asset?.type !== 'image') continue
      if (stage === 'video' && asset?.type !== 'video') continue
      addYoloKeys(asset?.yolo)
    }

    return keys
  }, [assets, generationQueue, yoloModeKey])

  const handleClearGenerationQueue = useCallback(async () => {
    if (generationQueue.length === 0) return
    const hasActiveJobs = generationQueue.some((job) => ACTIVE_JOB_STATUSES.includes(job.status))
    const confirmed = await requestConfirm({
      title: 'Clear queue?',
      message: hasActiveJobs
        ? `Clear ${generationQueue.length} jobs and interrupt the active generation?`
        : `Clear ${generationQueue.length} queued/completed jobs from this session?`,
      confirmLabel: 'Clear queue',
      cancelLabel: 'Keep queue',
      tone: 'danger',
    })
    if (!confirmed) return

    if (hasActiveJobs) {
      try {
        await comfyui.interrupt()
      } catch (_) {
        // ignore interrupt failure; queue reset still proceeds
      }
    }

    setGenerationQueue([])
    setActiveJobId(null)
    processingRef.current = false
    startedJobIdsRef.current.clear()
    storyboardPdfBatchesRef.current.clear()
    queuePausedRef.current = false
    consecutiveRapidFailsRef.current = 0
    setFormError(null)
    addComfyLog('status', 'Generation queue cleared')
  }, [addComfyLog, generationQueue, requestConfirm])

  const handleResumeQueue = useCallback(() => {
    const pausedIds = queueRef.current
      .filter((job) => job.status === 'paused')
      .map((job) => job.id)
    for (const jobId of pausedIds) {
      startedJobIdsRef.current.delete(jobId)
    }
    queuePausedRef.current = false
    consecutiveRapidFailsRef.current = 0
    setGenerationQueue(prev => prev.map(j =>
      j.status === 'paused' ? { ...j, status: 'queued' } : j
    ))
    addComfyLog('status', 'Queue resumed')
  }, [addComfyLog])

  const handleRequeueFailedJob = useCallback((failedJob) => {
    if (!failedJob || failedJob.status !== 'error') return
    const retryCount = (Number(failedJob.retryCount) || 0) + 1
    startedJobIdsRef.current.delete(failedJob.id)
    setGenerationQueue(prev => prev.map((job) => {
      if (job.id !== failedJob.id) return job
      return {
        ...job,
        status: 'queued',
        progress: 0,
        error: undefined,
        node: undefined,
        promptId: undefined,
        resultAssetIds: undefined,
        restoredFromLedger: undefined,
        isCombiningAngles: undefined,
        combineError: undefined,
        retryCount,
        retryOfJobId: failedJob.retryOfJobId || failedJob.id,
      }
    }))
    addComfyLog('status', `Retrying failed job: ${failedJob.workflowLabel || failedJob.workflowId || failedJob.id}`)
  }, [addComfyLog])

  const createQueuedJob = useCallback((overrides = {}) => {
    const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const assetFieldIds = {}
    const customGenerateEndpoints = workflowId === CUSTOM_GENERATE_IMAGE_WORKFLOW_ID
      ? customGenerateImageValidation.endpoints
      : workflowId === CUSTOM_GENERATE_VIDEO_WORKFLOW_ID
        ? customGenerateVideoValidation.endpoints
        : null
    const customGenerateAssetEndpointMap = {
      customInputImage: ['inputImage'],
      customAudioAsset: ['inputAudio'],
    }
    for (const field of selectedWorkflowManifest?.fields || []) {
      if (field?.type !== 'assetSelect' || field.id === 'audioAsset') continue
      if (customGenerateEndpoints) {
        const endpointKeys = customGenerateAssetEndpointMap[field.id] || []
        if (endpointKeys.length > 0 && !endpointKeys.some((key) => Boolean(customGenerateEndpoints[key]))) {
          continue
        }
      }
      const assetId = selectedAssetFields[field.id]?.id || selectedAssetFieldIds[field.id] || null
      if (assetId) assetFieldIds[field.id] = assetId
    }
    const baseJob = {
      id: jobId,
      createdAt: Date.now(),
      category,
      workflowId,
      workflowLabel: selectedWorkflowManifest?.title || currentWorkflow?.label || workflowId,
      needsImage: !!(selectedWorkflowManifest?.needsImage ?? currentWorkflow?.needsImage),
      inputAssetType: selectedWorkflowManifest?.inputAssetType || primaryAssetSlot?.assetType || ((selectedWorkflowManifest?.needsImage ?? currentWorkflow?.needsImage) ? 'image' : null),
      prompt: fullPrompt,
      negativePrompt,
      tags: selectedTags,
      seed,
      duration,
      fps,
      interpolationMultiplier,
      enableFpsMultiplier,
      resolution: category === 'image' ? effectiveImageResolution : resolution,
      wanQualityPreset,
      editSteps,
      editCfg,
      musicTags,
      lyrics,
      musicDuration,
      bpm,
      keyscale,
      inputAssetId: selectedAsset?.id || null,
      inputAssetName: selectedAsset?.name || '',
      audioAssetId: selectedWorkflowManifest?.requiresAudio ? (selectedAudioAsset?.id || null) : null,
      audioAssetName: selectedWorkflowManifest?.requiresAudio ? (selectedAudioAsset?.name || '') : '',
      assetFieldIds,
      templateParameters: { ...(templateParameterValues || {}) },
      inputFromTimelineFrame: false,
      referenceAssetId1: workflowId === 'image-edit' ? referenceAssetId1 : null,
      referenceAssetId2: workflowId === 'image-edit' ? referenceAssetId2 : null,
      frameTime: frameTime || 0,
      status: 'queued',
      progress: 0,
      promptId: null,
      node: null,
      error: null,
      ...overrides,
    }

    const findAssetSnapshot = (assetId) => {
      if (!assetId) return null
      return snapshotGenerationAsset(assets.find((asset) => asset.id === assetId))
    }
    const assetFieldSnapshots = Object.fromEntries(
      Object.entries(baseJob.assetFieldIds || {})
        .map(([fieldId, assetId]) => [fieldId, findAssetSnapshot(assetId)])
        .filter(([, asset]) => Boolean(asset))
    )

    return {
      ...baseJob,
      originProject: currentProjectHandle ? {
        handle: currentProjectHandle,
        name: currentProject?.name || '',
        path: typeof currentProjectHandle === 'string' ? currentProjectHandle : null,
        created: currentProject?.created || null,
      } : null,
      sourceAssets: {
        input: findAssetSnapshot(baseJob.inputAssetId),
        reference1: findAssetSnapshot(baseJob.referenceAssetId1),
        reference2: findAssetSnapshot(baseJob.referenceAssetId2),
        audio: findAssetSnapshot(baseJob.musicAudioAssetId || baseJob.audioAssetId),
        assetFields: assetFieldSnapshots,
      },
    }
  }, [
    assets,
    bpm,
    category,
    currentProject?.created,
    currentProject?.name,
    currentProjectHandle,
    currentWorkflow?.label,
    currentWorkflow?.needsImage,
    customGenerateImageValidation,
    customGenerateVideoValidation,
    duration,
    editCfg,
    editSteps,
    enableFpsMultiplier,
    effectiveImageResolution,
    fps,
    frameTime,
    fullPrompt,
    imageResolution,
    interpolationMultiplier,
    keyscale,
    lyrics,
    musicDuration,
    musicTags,
    negativePrompt,
    primaryAssetSlot?.assetType,
    referenceAssetId1,
    referenceAssetId2,
    resolution,
    selectedAssetNativeResolution,
    seed,
    selectedAsset?.id,
    selectedAsset?.name,
    selectedAssetFieldIds,
    selectedAssetFields,
    selectedAudioAsset?.id,
    selectedAudioAsset?.name,
    seedreamUsesInputResolution,
    selectedTags,
    selectedWorkflowManifest?.requiresAudio,
    selectedWorkflowManifest?.inputAssetType,
    selectedWorkflowManifest?.needsImage,
    selectedWorkflowManifest?.fields,
    selectedWorkflowManifest?.title,
    templateParameterValues,
    wanQualityPreset,
    workflowId,
  ])

  const handleQueueShortFilmVoices = useCallback(async (payload = {}) => {
    const {
      dialogueLines = [],
      characters = [],
      title = 'Short Film',
      voiceWorkflow = 'text_to_speech',
      dialogueIds = null,
      voiceOverrides = {},
      narratorVoice = '',
      force = false,
    } = payload || {}

    if (voiceWorkflow !== 'text_to_speech') {
      const message = 'Only Text to Speech is wired right now. Text to Dialogue and Speech to Speech can be added after this first voice pass.'
      setFormError(message)
      return { queued: 0, skipped: 0, message }
    }

    // Optional subset for single-line re-voice.
    const dialogueIdFilter = Array.isArray(dialogueIds) && dialogueIds.length > 0
      ? new Set(dialogueIds.map((id) => String(id)))
      : null

    const lines = (Array.isArray(dialogueLines) ? dialogueLines : [])
      .map((line, index) => ({
        ...line,
        index,
        text: String(line?.text || '').trim(),
        slug: String(line?.slug || '').trim(),
        speaker: String(line?.speaker || '').trim() || 'Character',
        id: String(line?.id || `dialogue-${index + 1}`),
        isNarration: Boolean(line?.isNarration) || String(line?.slug || '') === 'narrator',
      }))
      .filter((line) => line.text)
      .filter((line) => !dialogueIdFilter || dialogueIdFilter.has(line.id))

    if (lines.length === 0) {
      const message = 'No dialogue lines found yet. Add CHARACTER: line dialogue in the script, then queue voices.'
      setFormError(message)
      return { queued: 0, skipped: 0, message }
    }

    if (!isConnected) {
      const message = 'ComfyUI is not connected yet. Start ComfyUI, then queue voices.'
      setFormError(message)
      return { queued: 0, skipped: 0, message }
    }

    const depsOk = await validateDependenciesForQueue(
      [ELEVENLABS_TTS_WORKFLOW_ID],
      'short film voices'
    )
    if (!depsOk) {
      return { queued: 0, skipped: 0, message: 'Voice queue blocked by missing ElevenLabs workflow requirements.' }
    }

    const characterBySlug = new Map()
    for (const character of Array.isArray(characters) ? characters : []) {
      if (character?.slug) characterBySlug.set(String(character.slug), character)
    }

    const activeLineIds = new Set(
      generationQueue
        .filter((job) => (
          job?.workflowId === ELEVENLABS_TTS_WORKFLOW_ID &&
          NON_TERMINAL_JOB_STATUSES.includes(job.status) &&
          (!job?.shortFilm?.title || job.shortFilm.title === title) &&
          job?.shortFilm?.dialogueId
        ))
        .map((job) => String(job.shortFilm.dialogueId))
    )

    let skipped = 0
    const titleToken = slugifyNameToken(title, { fallback: 'short_film', maxLength: 24 })
    const jobs = []
    lines.forEach((line) => {
      // A forced re-voice always re-queues; otherwise skip lines already generating.
      if (!force && activeLineIds.has(line.id)) {
        skipped += 1
        return
      }

      const character = line.isNarration ? null : (characterBySlug.get(line.slug) || null)
      const overridePreset = String(voiceOverrides?.[line.id] || '').trim()
      const defaultPreset = line.isNarration
        ? (String(narratorVoice || '').trim() || 'George (male, british)')
        : (String(character?.voicePreset || '').trim() || 'Roger (male, american)')
      const voicePreset = overridePreset || defaultPreset
      const speakerToken = slugifyNameToken(line.speaker || line.slug, { fallback: 'character', maxLength: 18 })

      jobs.push(createQueuedJob({
        category: 'audio',
        workflowId: ELEVENLABS_TTS_WORKFLOW_ID,
        workflowLabel: 'Short Film Voices (ElevenLabs)',
        needsImage: false,
        inputAssetType: null,
        inputAssetId: null,
        inputAssetName: '',
        prompt: line.text,
        musicTags: `${line.speaker}: ${line.text}`,
        duration: null,
        fps: null,
        resolution: null,
        seed: Number(seed) + line.index + 1,
        directorLabel: `${titleToken}_${speakerToken}_${line.index + 1}`,
        elevenLabsTts: {
          text: line.text,
          voice: voicePreset,
          stability: 0.5,
          model: 'eleven_multilingual_v2',
          speed: 1,
          similarityBoost: 0.75,
          useSpeakerBoost: false,
          style: 0,
          languageCode: '',
          outputFormat: 'mp3_44100_192',
        },
        shortFilm: {
          kind: 'dialogue-voice',
          title,
          dialogueId: line.id,
          lineIndex: line.index,
          speaker: line.speaker,
          slug: line.slug,
          text: line.text,
          voicePreset,
          workflow: voiceWorkflow,
          isNarration: line.isNarration,
        },
      }))
    })

    if (jobs.length === 0) {
      const message = skipped > 0
        ? 'Those voice lines are already queued or generating.'
        : 'No voice jobs were queued.'
      setFormError(message)
      return { queued: 0, skipped, message }
    }

    setGenerationQueue((prev) => [...prev, ...jobs])
    setFormError(null)
    const message = `Queued ${jobs.length} voice line${jobs.length === 1 ? '' : 's'}${skipped > 0 ? ` (${skipped} already active)` : ''}.`
    addComfyLog('status', `Short film voices queued: ${jobs.length} job${jobs.length === 1 ? '' : 's'}`)
    return { queued: jobs.length, skipped, message }
  }, [
    addComfyLog,
    createQueuedJob,
    generationQueue,
    isConnected,
    seed,
    validateDependenciesForQueue,
  ])

  const handleQueueShortFilmKeyframes = useCallback(async (payload = {}) => {
    const {
      shotPlan = [],
      characters = [],
      locations = [],
      title = 'Short Film',
      keyframeWorkflow = 'nano-banana-2',
      creativeDirection = '',
      resolution: keyframeResolution = null,
      shotIds = null,
      promptOverrides = {},
      force = false,
    } = payload || {}

    // Optional subset for single-shot keyframe regeneration.
    const shotIdFilter = Array.isArray(shotIds) && shotIds.length > 0
      ? new Set(shotIds.map((id) => String(id)))
      : null

    const workflow = String(keyframeWorkflow || '').trim()
    const workflowOption = SHORT_FILM_KEYFRAME_WORKFLOW_OPTIONS.find((option) => option.id === workflow)
      || SHORT_FILM_KEYFRAME_WORKFLOW_OPTIONS[0]
    const workflowIdToUse = workflowOption.id
    const usesCustomKeyframe = workflowIdToUse === CUSTOM_SHORT_FILM_KEYFRAME_WORKFLOW_ID
    if (usesCustomKeyframe && !shortFilmCustomKeyframeValidation.ok) {
      const message = shortFilmCustomKeyframeValidation.message || 'Load and validate a custom keyframe workflow before queueing.'
      setFormError(message)
      return { queued: 0, skipped: 0, missing: 0, message }
    }
    const shots = (Array.isArray(shotPlan) ? shotPlan : [])
      .map((shot, index) => ({ ...shot, index }))
      .filter((shot) => String(shot?.keyframe || '').trim())
      .filter((shot) => !shotIdFilter || shotIdFilter.has(String(shot?.id || `shot-${shot.index + 1}`)))

    if (shots.length === 0) {
      const message = 'No planned shots found. Refresh the shot plan before creating keyframes.'
      setFormError(message)
      return { queued: 0, skipped: 0, missing: 0, message }
    }

    if (!isConnected) {
      const message = 'ComfyUI is not connected yet. Start ComfyUI, then queue keyframes.'
      setFormError(message)
      return { queued: 0, skipped: 0, missing: 0, message }
    }

    if (!usesCustomKeyframe) {
      const depsOk = await validateDependenciesForQueue(
        [workflowIdToUse],
        'short film keyframes'
      )
      if (!depsOk) {
        return { queued: 0, skipped: 0, missing: 0, message: 'Keyframe queue blocked by missing workflow requirements.' }
      }
    }

    const characterBySlug = new Map()
    for (const character of Array.isArray(characters) ? characters : []) {
      if (character?.slug) characterBySlug.set(String(character.slug), character)
    }
    const locationBySlug = new Map()
    for (const location of Array.isArray(locations) ? locations : []) {
      if (location?.slug) locationBySlug.set(String(location.slug), location)
    }
    const assetExists = (assetId) => Boolean(assetId && assets.some((asset) => asset?.id === assetId))
    const firstExisting = (ids = []) => ids.find((assetId) => assetExists(assetId)) || ''
    const getLocationReferenceId = (location) => firstExisting([
      location?.heroAssetId,
      location?.wideAssetId,
      location?.reverseAssetId,
      location?.detailAssetId,
    ])
    const filmLook = String(creativeDirection || '').trim()
    const buildPrompt = ({ shot, character, location, usesQwen, textToImage: promptTextToImage = false }) => {
      const parts = [
        'A cinematic film still: the opening frame of one shot from a story-driven short film, composed by a cinematographer with deliberate framing, motivated lighting, and a consistent grade.',
        shot?.title ? `Story moment: ${shot.title}.` : '',
        `Frame description: ${shot.keyframe}`,
        shot?.type ? `Shot size: ${shot.type}.` : '',
        shot?.camera ? `Camera and lens: ${shot.camera}.` : '',
        location?.name ? `Location continuity: ${location.name}. ${location.description || ''}` : '',
        character?.name ? `Character continuity: ${character.name}. ${character.visualNotes || ''}` : '',
        filmLook ? `Film look and tone (must stay consistent across every shot): ${filmLook}` : '',
        usesQwen
          ? 'Use the attached reference image as the visual anchor. Preserve identity, wardrobe, room geography, lighting continuity, and cinematic realism while creating the requested shot.'
          : promptTextToImage
            ? 'Render entirely from this description. Keep character identity, wardrobe, and location continuity exactly as written so every shot matches. Make it a production-ready opening frame for image-to-video.'
            : 'Use any attached references for character identity, wardrobe, and location continuity. Make it a production-ready opening frame for image-to-video.',
        'Directional, motivated light with believable shadows; filmic color grade; real photographic depth of field; composition with clear foreground and background separation.',
        'No text overlays, captions, watermarks, logos, UI, or extra typography.',
      ]
      return parts.map((part) => String(part || '').trim()).filter(Boolean).join('\n')
    }

    const activeOrReadyShotIds = new Set()
    for (const job of generationQueue || []) {
      if (job?.shortFilm?.kind !== 'shot-keyframe') continue
      if (job.shortFilm.title && job.shortFilm.title !== title) continue
      if (job.status === 'error') continue
      if (job?.shortFilm?.shotId) activeOrReadyShotIds.add(String(job.shortFilm.shotId))
    }
    for (const asset of assets || []) {
      if (asset?.shortFilm?.title && asset.shortFilm.title !== title) continue
      if (asset?.shortFilm?.kind === 'shot-keyframe' && asset.shortFilm.shotId) {
        activeOrReadyShotIds.add(String(asset.shortFilm.shotId))
      }
    }

    let skipped = 0
    let missing = 0
    const titleToken = slugifyNameToken(title, { fallback: 'short_film', maxLength: 24 })
    const usesQwen = workflowIdToUse === 'image-edit'
    // Z Image Turbo is pure text-to-image: no input image, no reference slots.
    const textToImage = workflowIdToUse === 'z-image-turbo'
    // Custom workflows anchor on a reference image via VELORN_INPUT_IMAGE, like Qwen.
    const usesReferenceInput = usesQwen || usesCustomKeyframe
    const jobs = []
    shots.forEach((shot) => {
      const shotId = String(shot?.id || `shot-${shot.index + 1}`)
      // A forced regeneration always re-queues; otherwise skip shots already ready/active.
      if (!force && activeOrReadyShotIds.has(shotId)) {
        skipped += 1
        return
      }

      const character = characterBySlug.get(String(shot.characterSlug || '')) || null
      const location = locationBySlug.get(String(shot.locationSlug || '')) || null
      const characterReferenceId = assetExists(character?.referenceAssetId) ? character.referenceAssetId : ''
      const locationReferenceId = getLocationReferenceId(location)
      const primaryReferenceId = characterReferenceId || locationReferenceId

      if (usesReferenceInput && !primaryReferenceId) {
        missing += 1
        return
      }

      const referenceIds = [characterReferenceId, locationReferenceId]
        .filter(Boolean)
        .filter((assetId, index, arr) => arr.indexOf(assetId) === index)

      const overridePrompt = String(promptOverrides?.[shotId] || '').trim()
      const prompt = overridePrompt || buildPrompt({ shot, character, location, usesQwen: usesReferenceInput, textToImage })
      const shotToken = slugifyNameToken(shot.title || shotId, { fallback: 'shot', maxLength: 18 })
      const outputResolution = {
        width: Number(keyframeResolution?.width) || resolution.width,
        height: Number(keyframeResolution?.height) || resolution.height,
      }

      jobs.push(createQueuedJob({
        category: 'image',
        workflowId: workflowIdToUse,
        workflowLabel: usesCustomKeyframe
          ? `Short Film Keyframes (${shortFilmCustomKeyframeWorkflow?.name || 'Custom Workflow'})`
          : `Short Film Keyframes (${workflowOption.label})`,
        needsImage: usesReferenceInput,
        inputAssetType: usesReferenceInput ? 'image' : null,
        inputAssetId: usesReferenceInput ? primaryReferenceId : null,
        inputAssetName: '',
        inputFromTimelineFrame: false,
        prompt,
        seed: Number(seed) + shot.index + 1,
        resolution: outputResolution,
        referenceAssetId1: usesReferenceInput
          ? (referenceIds.find((assetId) => assetId !== primaryReferenceId) || null)
          : (textToImage ? null : (referenceIds[0] || null)),
        referenceAssetId2: usesReferenceInput || textToImage ? null : (referenceIds[1] || null),
        customWorkflow: usesCustomKeyframe
          ? {
            name: shortFilmCustomKeyframeWorkflow?.name || 'Custom Workflow',
            jsonText: shortFilmCustomKeyframeWorkflow?.jsonText || '',
          }
          : null,
        directorLabel: `${titleToken}_${shotToken}_${shot.index + 1}`,
        shortFilm: {
          kind: 'shot-keyframe',
          title,
          shotId,
          shotIndex: shot.index,
          shotTitle: shot.title || `Shot ${shot.index + 1}`,
          shotType: shot.type || '',
          locationSlug: shot.locationSlug || '',
          characterSlug: shot.characterSlug || '',
          dialogueId: shot.dialogueId || '',
          workflow: workflowIdToUse,
          sourceReferenceAssetId: usesReferenceInput ? primaryReferenceId : '',
          characterReferenceAssetId: characterReferenceId,
          locationReferenceAssetId: locationReferenceId,
          keyframePrompt: shot.keyframe,
          motionPrompt: shot.motion || '',
        },
      }))
    })

    if (jobs.length === 0) {
      const message = missing > 0 && usesReferenceInput
        ? `No keyframes queued. ${workflowOption.label} needs a character or location reference image for each shot (${missing} missing).`
        : skipped > 0
          ? 'Those shot keyframes are already queued or ready.'
          : 'No keyframe jobs were queued.'
      setFormError(message)
      return { queued: 0, skipped, missing, message }
    }

    const confirmed = await confirmLargeQueueBatch(jobs.length, 'short-film keyframe')
    if (!confirmed) {
      const message = 'Keyframe queue cancelled.'
      setFormError(message)
      return { queued: 0, skipped, missing, message }
    }

    setGenerationQueue((prev) => [...prev, ...jobs])
    setFormError(missing > 0 ? `Queued ${jobs.length} keyframes (${missing} Qwen shots missing usable references).` : null)
    const message = `Queued ${jobs.length} keyframe${jobs.length === 1 ? '' : 's'} with ${workflowOption.label}${skipped > 0 ? ` (${skipped} already ready/active)` : ''}${missing > 0 ? ` (${missing} missing references)` : ''}.`
    addComfyLog('status', `Short film keyframes queued: ${jobs.length} job${jobs.length === 1 ? '' : 's'}`)
    return { queued: jobs.length, skipped, missing, message }
  }, [
    addComfyLog,
    assets,
    confirmLargeQueueBatch,
    createQueuedJob,
    generationQueue,
    isConnected,
    resolution.height,
    resolution.width,
    seed,
    shortFilmCustomKeyframeValidation,
    shortFilmCustomKeyframeWorkflow,
    validateDependenciesForQueue,
  ])

  const handleQueueShortFilmCharacterImage = useCallback(async (payload = {}) => {
    const {
      character = null,
      title = 'Short Film',
      workflowId = 'z-image-turbo',
      kind = 'standard',
      prompt = '',
    } = payload || {}

    if (!character) {
      const message = 'No character metadata provided for generation.'
      setFormError(message)
      return { success: false, error: message }
    }

    if (!isConnected) {
      const message = 'ComfyUI is not connected yet.'
      setFormError(message)
      return { success: false, error: message }
    }

    const depsOk = await validateDependenciesForQueue([workflowId], 'character portrait')
    if (!depsOk) {
      return { success: false, error: 'Character portrait generation blocked by missing workflow requirements.' }
    }

    const titleToken = slugifyNameToken(title, { fallback: 'short_film', maxLength: 16 })
    const charToken = slugifyNameToken(character.name || 'char', { fallback: 'char', maxLength: 16 })

    let job = null
    const basePayload = {
      category: 'image',
      workflowId,
      workflowLabel: `Short Film Character (${character.name})`,
      needsImage: false,
      prompt,
      seed: Number(seed) + Math.floor(Math.random() * 1000000),
      resolution: { width: 1024, height: 1024 },
      directorLabel: `${titleToken}_char_${charToken}`,
      shortFilm: {
        kind: 'character-reference',
        title,
        characterId: character.id,
        characterSlug: character.slug,
        characterName: character.name,
        workflow: workflowId,
      },
    }

    if (kind === 'template') {
      const { getImportedWorkflowEntry } = await import('../config/importedWorkflowRegistry')
      const entry = getImportedWorkflowEntry(workflowId)
      if (!entry) throw new Error('Could not find the selected template.')
      job = createQueuedJob({
        ...basePayload,
        workflowLabel: `Short Film Character (${entry.manifest?.name || entry.templateName})`,
        importedTemplate: {
          workflowId: entry.workflowId,
          templateName: entry.templateName,
          bindings: entry.bindings,
        },
      })
    } else if (kind === 'custom') {
      const { convertCustomLibraryWorkflowToApi } = await import('../services/customWorkflowLibrary')
      const { detectImportedWorkflowBindings } = await import('../services/importedWorkflowBindings')
      const converted = await convertCustomLibraryWorkflowToApi(workflowId)
      if (!converted?.success) throw new Error(converted?.error || 'Could not load custom workflow.')
      const bindingsResult = detectImportedWorkflowBindings(converted.apiWorkflow, null)
      job = createQueuedJob({
        ...basePayload,
        workflowLabel: `Short Film Character (${converted.title || 'Custom Workflow'})`,
        importedTemplate: {
          workflowId: `custom-lib-${workflowId}`,
          templateName: converted.title,
          bindings: bindingsResult.bindings,
        },
        customLibraryWorkflowJson: JSON.stringify(converted.apiWorkflow),
      })
    } else {
      job = createQueuedJob(basePayload)
    }

    setGenerationQueue((prev) => [...prev, job])
    addComfyLog('status', `Queued character portrait for ${character.name} using ${workflowId}`)
    return { success: true, message: `Queued portrait generation job.` }
  }, [isConnected, validateDependenciesForQueue, seed, createQueuedJob, addComfyLog])

  const handleQueueShortFilmStorySuggest = useCallback(async (payload = {}) => {
    const {
      topic = '',
      title = 'Short Film',
    } = payload || {}

    if (!isConnected) {
      const message = 'ComfyUI is not connected yet.'
      setFormError(message)
      return { success: false, error: message }
    }

    const workflowId = 'google-gemini-flash-lite'
    const depsOk = await validateDependenciesForQueue([workflowId], 'story outline suggest')
    if (!depsOk) {
      return { success: false, error: 'Story suggest blocked by missing workflow requirements.' }
    }

    const { buildShortFilmStorySuggestPrompt } = await import('../config/shortFilmConfig')
    const prompt = buildShortFilmStorySuggestPrompt(topic)

    const job = createQueuedJob({
      category: 'text',
      workflowId,
      workflowLabel: 'Short Film Story Suggestion',
      needsImage: false,
      prompt,
      seed: Number(seed) + Math.floor(Math.random() * 1000000),
      shortFilm: {
        kind: 'story-suggest',
        title,
        workflow: workflowId,
      },
    })

    setGenerationQueue((prev) => [...prev, job])
    addComfyLog('status', `Queued cloud story suggestion for topic: "${topic || 'any'}"`)
    return { success: true, jobId: job.id, message: 'Queued cloud story suggestion job.' }
  }, [isConnected, validateDependenciesForQueue, seed, createQueuedJob, addComfyLog])

  const handleQueueShortFilmScript = useCallback(async (payload = {}) => {
    const {
      title = 'Short Film',
      prompt = '',
    } = payload || {}

    const briefPrompt = String(prompt || '').trim()
    if (!briefPrompt) {
      const message = 'No brief was provided to generate a script from.'
      setFormError(message)
      return { success: false, error: message }
    }

    if (!isConnected) {
      const message = 'ComfyUI is not connected yet.'
      setFormError(message)
      return { success: false, error: message }
    }

    const workflowId = 'google-gemini-flash-lite'
    const depsOk = await validateDependenciesForQueue([workflowId], 'short film script')
    if (!depsOk) {
      return { success: false, error: 'Script generation blocked by missing workflow requirements.' }
    }

    const job = createQueuedJob({
      category: 'text',
      workflowId,
      workflowLabel: 'Short Film Script',
      needsImage: false,
      prompt: briefPrompt,
      seed: Number(seed) + Math.floor(Math.random() * 1000000),
      shortFilm: {
        kind: 'script-suggest',
        title,
        workflow: workflowId,
      },
    })

    setGenerationQueue((prev) => [...prev, job])
    addComfyLog('status', 'Queued cloud short-film script generation.')
    return { success: true, jobId: job.id, message: 'Queued cloud script generation job.' }
  }, [isConnected, validateDependenciesForQueue, seed, createQueuedJob, addComfyLog])

  const handleQueueShortFilmLocationImage = useCallback(async (payload = {}) => {
    const {
      location = null,
      angleField = 'heroAssetId',
      angleLabel = 'Hero',
      title = 'Short Film',
      workflowId = 'z-image-turbo',
      kind = 'standard',
      prompt = '',
    } = payload || {}

    if (!location) {
      const message = 'No location metadata provided for generation.'
      setFormError(message)
      return { success: false, error: message }
    }

    if (!isConnected) {
      const message = 'ComfyUI is not connected yet.'
      setFormError(message)
      return { success: false, error: message }
    }

    const depsOk = await validateDependenciesForQueue([workflowId], 'location reference')
    if (!depsOk) {
      return { success: false, error: 'Location reference generation blocked by missing requirements.' }
    }

    const titleToken = slugifyNameToken(title, { fallback: 'short_film', maxLength: 16 })
    const locToken = slugifyNameToken(location.name || 'loc', { fallback: 'loc', maxLength: 16 })
    const angleToken = String(angleLabel || 'hero').toLowerCase()

    let job = null
    const basePayload = {
      category: 'image',
      workflowId,
      workflowLabel: `Short Film Location (${location.name} - ${angleLabel})`,
      needsImage: false,
      prompt,
      seed: Number(seed) + Math.floor(Math.random() * 1000000),
      resolution: { width: 1024, height: 1024 },
      directorLabel: `${titleToken}_loc_${locToken}_${angleToken}`,
      shortFilm: {
        kind: 'location-reference',
        title,
        locationId: location.id,
        locationSlug: location.slug,
        locationName: location.name,
        angleField,
        angleLabel,
        workflow: workflowId,
      },
    }

    if (kind === 'template') {
      const { getImportedWorkflowEntry } = await import('../config/importedWorkflowRegistry')
      const entry = getImportedWorkflowEntry(workflowId)
      if (!entry) throw new Error('Could not find the selected template.')
      job = createQueuedJob({
        ...basePayload,
        workflowLabel: `Short Film Location (${entry.manifest?.name || entry.templateName})`,
        importedTemplate: {
          workflowId: entry.workflowId,
          templateName: entry.templateName,
          bindings: entry.bindings,
        },
      })
    } else if (kind === 'custom') {
      const { convertCustomLibraryWorkflowToApi } = await import('../services/customWorkflowLibrary')
      const { detectImportedWorkflowBindings } = await import('../services/importedWorkflowBindings')
      const converted = await convertCustomLibraryWorkflowToApi(workflowId)
      if (!converted?.success) throw new Error(converted?.error || 'Could not load custom workflow.')
      const bindingsResult = detectImportedWorkflowBindings(converted.apiWorkflow, null)
      job = createQueuedJob({
        ...basePayload,
        workflowLabel: `Short Film Location (${converted.title || 'Custom Workflow'})`,
        importedTemplate: {
          workflowId: `custom-lib-${workflowId}`,
          templateName: converted.title,
          bindings: bindingsResult.bindings,
        },
        customLibraryWorkflowJson: JSON.stringify(converted.apiWorkflow),
      })
    } else {
      job = createQueuedJob(basePayload)
    }

    setGenerationQueue((prev) => [...prev, job])
    addComfyLog('status', `Queued location reference for ${location.name} (${angleLabel}) using ${workflowId}`)
    return { success: true, message: `Queued location reference generation job.` }
  }, [isConnected, validateDependenciesForQueue, seed, createQueuedJob, addComfyLog])

  const handleQueueShortFilmVideos = useCallback(async (payload = {}) => {
    const {
      shotPlan = [],
      dialogueLines = [],
      characters = [],
      locations = [],
      title = 'Short Film',
      creativeDirection = '',
      videoWorkflow = '',
      resolution: videoResolution = null,
      fps: videoFps = 24,
      shotIds = [],
      promptOverrides = {},
      force = false,
    } = payload || {}

    // Silent shots render on the selected engine; dialogue shots always use the
    // LTX audio workflow for lip-sync.
    const silentWorkflowOption = SHORT_FILM_VIDEO_WORKFLOW_OPTIONS.find((option) => option.id === String(videoWorkflow || '').trim())
      || SHORT_FILM_VIDEO_WORKFLOW_OPTIONS[0]
    const silentWorkflowId = silentWorkflowOption.id
    const usesCustomVideo = silentWorkflowId === CUSTOM_SHORT_FILM_VIDEO_WORKFLOW_ID
    const silentWorkflowLabel = usesCustomVideo
      ? (shortFilmCustomVideoWorkflow?.name || 'Custom Workflow')
      : silentWorkflowOption.label
    if (usesCustomVideo && !shortFilmCustomVideoValidation.ok) {
      const message = shortFilmCustomVideoValidation.message || 'Load and validate a custom video workflow before queueing.'
      setFormError(message)
      return { queued: 0, skipped: 0, missingKeyframes: 0, missingVoices: 0, message }
    }

    const targetShotIds = new Set(
      (Array.isArray(shotIds) ? shotIds : [])
        .map((shotId) => String(shotId || '').trim())
        .filter(Boolean)
    )
    const shots = (Array.isArray(shotPlan) ? shotPlan : [])
      .map((shot, index) => ({ ...shot, index }))
      .filter((shot) => targetShotIds.size === 0 || targetShotIds.has(String(shot?.id || `shot-${shot.index + 1}`)))
      .filter((shot) => String(shot?.motion || shot?.keyframe || '').trim())

    if (shots.length === 0) {
      const message = 'No planned shots found. Refresh the shot plan before creating videos.'
      setFormError(message)
      return { queued: 0, skipped: 0, missingKeyframes: 0, missingVoices: 0, message }
    }

    if (!isConnected) {
      const message = 'ComfyUI is not connected yet. Start ComfyUI, then queue videos.'
      setFormError(message)
      return { queued: 0, skipped: 0, missingKeyframes: 0, missingVoices: 0, message }
    }

    const characterBySlug = new Map()
    for (const character of Array.isArray(characters) ? characters : []) {
      if (character?.slug) characterBySlug.set(String(character.slug), character)
    }
    const locationBySlug = new Map()
    for (const location of Array.isArray(locations) ? locations : []) {
      if (location?.slug) locationBySlug.set(String(location.slug), location)
    }
    const dialogueById = new Map()
    for (const line of Array.isArray(dialogueLines) ? dialogueLines : []) {
      if (line?.id) dialogueById.set(String(line.id), line)
    }

    const keyframeAssetByShotId = new Map()
    const voiceAssetByDialogueId = new Map()
    const activeOrReadyWorkflowIdsByShotId = new Map()
    const markActiveOrReady = (shotId, workflowId) => {
      const normalizedShotId = String(shotId || '')
      if (!normalizedShotId) return
      const normalizedWorkflowId = String(workflowId || '')
      const workflowSet = activeOrReadyWorkflowIdsByShotId.get(normalizedShotId) || new Set()
      workflowSet.add(normalizedWorkflowId)
      activeOrReadyWorkflowIdsByShotId.set(normalizedShotId, workflowSet)
    }
    const hasActiveOrReady = (shotId, workflowId) => {
      const workflowSet = activeOrReadyWorkflowIdsByShotId.get(String(shotId || ''))
      if (!workflowSet) return false
      return workflowSet.has(String(workflowId || '')) || workflowSet.has('')
    }
    for (const asset of assets || []) {
      if (asset?.shortFilm?.title && asset.shortFilm.title !== title) continue
      if (asset?.type === 'image' && asset?.shortFilm?.kind === 'shot-keyframe' && asset.shortFilm.shotId) {
        keyframeAssetByShotId.set(String(asset.shortFilm.shotId), asset)
      }
      if (asset?.type === 'audio' && asset?.shortFilm?.kind === 'dialogue-voice' && asset.shortFilm.dialogueId) {
        voiceAssetByDialogueId.set(String(asset.shortFilm.dialogueId), asset)
      }
      if (asset?.type === 'video' && asset?.shortFilm?.kind === 'shot-video' && asset.shortFilm.shotId) {
        markActiveOrReady(asset.shortFilm.shotId, asset.shortFilm.workflow)
      }
    }
    for (const job of generationQueue || []) {
      if (job?.shortFilm?.kind !== 'shot-video') continue
      if (job.shortFilm.title && job.shortFilm.title !== title) continue
      if (job.status === 'error') continue
      if (job?.shortFilm?.shotId) markActiveOrReady(job.shortFilm.shotId, job.workflowId || job.shortFilm.workflow)
    }

    const outputResolution = {
      width: Number(videoResolution?.width) || resolution.width,
      height: Number(videoResolution?.height) || resolution.height,
    }
    const numericFps = Math.max(1, Math.round(Number(videoFps) || 24))
    const titleToken = slugifyNameToken(title, { fallback: 'short_film', maxLength: 24 })

    let skipped = 0
    let missingKeyframes = 0
    let missingVoices = 0
    const jobs = []
    for (const shot of shots) {
      const shotId = String(shot?.id || `shot-${shot.index + 1}`)
      const keyframeAsset = keyframeAssetByShotId.get(shotId)
      if (!keyframeAsset) {
        missingKeyframes += 1
        continue
      }

      const dialogue = shot.dialogueId ? dialogueById.get(String(shot.dialogueId)) : null
      const voiceAsset = shot.dialogueId ? voiceAssetByDialogueId.get(String(shot.dialogueId)) : null
      if (shot.dialogueId && !voiceAsset) {
        missingVoices += 1
        continue
      }

      const character = characterBySlug.get(String(shot.characterSlug || dialogue?.slug || '')) || null
      const location = locationBySlug.get(String(shot.locationSlug || '')) || null
      const usesAudio = Boolean(voiceAsset)
      const workflowIdToUse = usesAudio ? SHORT_FILM_DIALOGUE_VIDEO_WORKFLOW_ID : silentWorkflowId
      if (!force && hasActiveOrReady(shotId, workflowIdToUse)) {
        skipped += 1
        continue
      }
      const shotToken = slugifyNameToken(shot.title || shotId, { fallback: 'shot', maxLength: 18 })
      const durationSeconds = Math.max(2, Math.min(8, Number(shot.duration) || 4))
      const promptOverride = String(promptOverrides?.[shotId] || '').trim()
      const prompt = promptOverride || buildShortFilmVideoPrompt({
        title,
        shot,
        character,
        location,
        dialogue,
        usesAudio,
        creativeDirection,
      })

      jobs.push(createQueuedJob({
        category: 'video',
        workflowId: workflowIdToUse,
        workflowLabel: usesAudio ? 'Short Film Videos (LTX 2.3 + Audio)' : `Short Film Videos (${silentWorkflowLabel})`,
        customWorkflow: !usesAudio && usesCustomVideo
          ? {
            name: shortFilmCustomVideoWorkflow?.name || 'Custom Workflow',
            jsonText: shortFilmCustomVideoWorkflow?.jsonText || '',
          }
          : null,
        needsImage: true,
        inputAssetType: 'image',
        inputAssetId: keyframeAsset.id,
        inputAssetName: keyframeAsset.name || '',
        audioAssetId: usesAudio ? voiceAsset.id : null,
        audioAssetName: usesAudio ? (voiceAsset.name || '') : '',
        prompt,
        negativePrompt: 'low quality, blurry, distorted face, warped hands, changing identity, captions, subtitles, watermark, logo, text overlay',
        seed: Number(seed) + 1000 + shot.index + 1,
        duration: durationSeconds,
        fps: numericFps,
        resolution: outputResolution,
        directorLabel: `${titleToken}_${shotToken}_${shot.index + 1}`,
        shortFilm: {
          kind: 'shot-video',
          title,
          shotId,
          shotIndex: shot.index,
          shotTitle: shot.title || `Shot ${shot.index + 1}`,
          shotType: shot.type || '',
          locationSlug: shot.locationSlug || '',
          characterSlug: shot.characterSlug || dialogue?.slug || '',
          dialogueId: shot.dialogueId || '',
          dialogueText: dialogue?.text || '',
          workflow: workflowIdToUse,
          promptFormat: usesAudio ? 'ltx23-structured-speech' : 'plain-motion',
          customPrompt: Boolean(promptOverride),
          keyframeAssetId: keyframeAsset.id,
          voiceAssetId: usesAudio ? voiceAsset.id : '',
          keyframePrompt: shot.keyframe || '',
          motionPrompt: shot.motion || '',
        },
      }))
    }

    if (jobs.length === 0) {
      const message = missingKeyframes > 0
        ? `No videos queued. ${missingKeyframes} shot${missingKeyframes === 1 ? ' needs' : 's need'} keyframes first.`
        : missingVoices > 0
          ? `No videos queued. ${missingVoices} dialogue shot${missingVoices === 1 ? ' needs' : 's need'} voice audio first.`
          : skipped > 0
            ? 'Those shot videos are already queued or ready.'
            : 'No video jobs were queued.'
      setFormError(message)
      return { queued: 0, skipped, missingKeyframes, missingVoices, message }
    }

    const workflowIdsToValidate = Array.from(new Set(jobs.map((job) => job.workflowId)))
      .filter((id) => id !== CUSTOM_SHORT_FILM_VIDEO_WORKFLOW_ID)
    if (workflowIdsToValidate.length > 0) {
      const depsOk = await validateDependenciesForQueue(workflowIdsToValidate, 'short film videos')
      if (!depsOk) {
        return { queued: 0, skipped, missingKeyframes, missingVoices, message: 'Video queue blocked by missing workflow requirements.' }
      }
    }

    const confirmed = await confirmLargeQueueBatch(jobs.length, 'short-film video')
    if (!confirmed) {
      const message = 'Video queue cancelled.'
      setFormError(message)
      return { queued: 0, skipped, missingKeyframes, missingVoices, message }
    }

    setGenerationQueue((prev) => [...prev, ...jobs])
    const detail = [
      skipped > 0 ? `${skipped} already ready/active` : '',
      missingKeyframes > 0 ? `${missingKeyframes} missing keyframes` : '',
      missingVoices > 0 ? `${missingVoices} missing voices` : '',
    ].filter(Boolean)
    setFormError(detail.length > 0 ? `Queued ${jobs.length} videos (${detail.join(', ')}).` : null)
    const message = `Queued ${jobs.length} ${silentWorkflowLabel} video${jobs.length === 1 ? '' : 's'}${detail.length > 0 ? ` (${detail.join(', ')})` : ''}.`
    addComfyLog('status', `Short film videos queued: ${jobs.length} job${jobs.length === 1 ? '' : 's'}`)
    return { queued: jobs.length, skipped, missingKeyframes, missingVoices, message }
  }, [
    addComfyLog,
    assets,
    confirmLargeQueueBatch,
    createQueuedJob,
    generationQueue,
    isConnected,
    resolution.height,
    resolution.width,
    seed,
    shortFilmCustomVideoValidation,
    shortFilmCustomVideoWorkflow,
    validateDependenciesForQueue,
  ])

  const normalizeGeneratedYoloPlan = useCallback((rawPlan = [], options = {}) => (
    rawPlan.map((scene, sceneIndex) => {
      const sceneId = `S${sceneIndex + 1}`
      return {
        ...scene,
        id: sceneId,
        index: sceneIndex + 1,
        shots: (scene.shots || []).map((shot, shotIndex) => (
          normalizeShotForScene(sceneId, shot, shotIndex, shot, options)
        )),
      }
    })
  ), [])

  const buildYoloAdPlan = useCallback((options = {}) => {
    const scriptToUse = Object.prototype.hasOwnProperty.call(options, 'scriptOverride')
      ? String(options.scriptOverride || '')
      : yoloScript
    if (!scriptToUse.trim()) {
      setFormError('Paste an ad script first, then click Build Plan')
      return null
    }
    const effectiveAdStyleNotes = Object.prototype.hasOwnProperty.call(options, 'styleNotesOverride')
      ? sanitizeDirectorStyleNotesInput(options.styleNotesOverride)
      : sanitizeDirectorStyleNotesInput(yoloStyleNotes)
    if (effectiveAdStyleNotes !== yoloStyleNotes) {
      setYoloStyleNotes(effectiveAdStyleNotes)
    }
    const combinedAdStyleNotes = [effectiveAdStyleNotes, yoloAdReferenceStyleNotes].filter(Boolean).join(' ')
    const targetDuration = Object.prototype.hasOwnProperty.call(options, 'targetDurationOverride')
      ? Number(options.targetDurationOverride) || yoloTargetDuration
      : yoloTargetDuration
    const shotsPerScene = Object.prototype.hasOwnProperty.call(options, 'shotsPerSceneOverride')
      ? Number(options.shotsPerSceneOverride) || yoloShotsPerScene
      : yoloShotsPerScene
    const anglesPerShot = Object.prototype.hasOwnProperty.call(options, 'anglesPerShotOverride')
      ? Number(options.anglesPerShotOverride) || yoloAnglesPerShot
      : yoloAnglesPerShot
    const takesPerAngle = Object.prototype.hasOwnProperty.call(options, 'takesPerAngleOverride')
      ? Number(options.takesPerAngleOverride) || yoloTakesPerAngle
      : yoloTakesPerAngle
    const nextPlan = buildYoloPlanFromScript(scriptToUse, {
      targetDurationSeconds: targetDuration,
      shotsPerScene,
      anglesPerShot,
      takesPerAngle,
      styleNotes: combinedAdStyleNotes,
    })
    if (nextPlan.length === 0) {
      setFormError('Could not extract scenes from script')
      return null
    }
    const normalizedPlan = normalizeGeneratedYoloPlan(nextPlan)
    const nextPlanSignature = createYoloPlanSignature({
      mode: 'ad',
      script: scriptToUse,
      styleNotes: effectiveAdStyleNotes,
      referenceStyleNotes: yoloAdReferenceStyleNotes,
      targetDuration,
      shotsPerScene,
      anglesPerShot,
      takesPerAngle,
      productAssetId: Object.prototype.hasOwnProperty.call(options, 'productAssetIdOverride') ? (options.productAssetIdOverride || '') : (yoloAdProductAsset?.id || ''),
      modelAssetId: Object.prototype.hasOwnProperty.call(options, 'modelAssetIdOverride') ? (options.modelAssetIdOverride || '') : (yoloAdModelAsset?.id || ''),
      voiceoverAssetId: yoloAdVoiceoverAsset?.id || '',
      productName: Object.prototype.hasOwnProperty.call(options, 'productNameOverride') ? (options.productNameOverride || '') : yoloAdProductName,
      brandName: Object.prototype.hasOwnProperty.call(options, 'brandNameOverride') ? (options.brandNameOverride || '') : yoloAdBrandName,
      colorPalette: Object.prototype.hasOwnProperty.call(options, 'colorPaletteOverride') ? (options.colorPaletteOverride || '') : yoloAdColorPalette,
      logoConstraints: Object.prototype.hasOwnProperty.call(options, 'logoConstraintsOverride') ? (options.logoConstraintsOverride || '') : yoloAdLogoConstraints,
      spokespersonRole: Object.prototype.hasOwnProperty.call(options, 'spokespersonRoleOverride') ? (options.spokespersonRoleOverride || '') : yoloAdSpokespersonRole,
      wardrobeNotes: Object.prototype.hasOwnProperty.call(options, 'wardrobeNotesOverride') ? (options.wardrobeNotesOverride || '') : yoloAdWardrobeNotes,
      formatPreset: Object.prototype.hasOwnProperty.call(options, 'formatPresetOverride') ? (options.formatPresetOverride || '') : yoloAdFormatPreset,
      platformPreset: Object.prototype.hasOwnProperty.call(options, 'platformPresetOverride') ? (options.platformPresetOverride || '') : yoloAdPlatformPreset,
      consistency: yoloAdConsistency,
    })
    setYoloPlan(normalizedPlan)
    setYoloPlanSignature(nextPlanSignature)
    setFormError(null)
    return normalizedPlan
  }, [
    normalizeGeneratedYoloPlan,
    yoloAnglesPerShot,
    yoloScript,
    yoloShotsPerScene,
    yoloAdReferenceStyleNotes,
    yoloStyleNotes,
    yoloTakesPerAngle,
    yoloTargetDuration,
    yoloAdProductAsset?.id,
    yoloAdModelAsset?.id,
    yoloAdVoiceoverAsset?.id,
    yoloAdProductName,
    yoloAdBrandName,
    yoloAdColorPalette,
    yoloAdLogoConstraints,
    yoloAdSpokespersonRole,
    yoloAdWardrobeNotes,
    yoloAdFormatPreset,
    yoloAdPlatformPreset,
    yoloAdConsistency,
  ])

  /**
   * Build a music-mode plan for a specific target.
   *
   * `options.target` selects where the plan gets written:
   *   - undefined / null / 'active'  → active target (yoloMusicActiveScriptId)
   *   - 'master'                      → master regardless of active tab
   *   - <altSlotId>                   → a specific alt slot by id
   *
   * Alt-slot builds intentionally pass cast: [] to the planner because
   * b-roll passes have no performers and alt_performance passes inherit
   * the master's cast via the LLM prompt (the planner itself doesn't need
   * to resolve Artist: fields for alts — the LLM already baked them into
   * the Keyframe/Motion prompts). Keeping cast empty here avoids spurious
   * "unresolved artist" warnings on every b-roll pass.
   */
  const buildYoloMusicPlan = useCallback((options = {}) => {
    const rawTarget = Object.prototype.hasOwnProperty.call(options, 'target') ? options.target : 'active'
    let resolvedTargetId = null // null = master
    if (rawTarget === 'master') {
      resolvedTargetId = null
    } else if (rawTarget === 'active' || rawTarget == null) {
      resolvedTargetId = yoloMusicActiveScriptId || null
    } else {
      resolvedTargetId = String(rawTarget)
    }
    const targetSlot = resolvedTargetId
      ? yoloMusicAltScripts.find((entry) => entry.id === resolvedTargetId) || null
      : null
    if (resolvedTargetId && !targetSlot) {
      setFormError('Alt pass not found. Switch to it again and retry.')
      return null
    }
    const hasScriptOverride = Object.prototype.hasOwnProperty.call(options, 'scriptOverride')
    const scriptContent = hasScriptOverride
      ? String(options.scriptOverride || '')
      : (targetSlot ? targetSlot.script : yoloMusicScript)
    const isAltTarget = Boolean(targetSlot)
    const effectiveAudioAssetId = Object.prototype.hasOwnProperty.call(options, 'audioAssetIdOverride')
      ? String(options.audioAssetIdOverride || '')
      : yoloMusicAudioAssetId
    const effectiveLyrics = Object.prototype.hasOwnProperty.call(options, 'lyricsOverride')
      ? String(options.lyricsOverride || '')
      : yoloMusicLyrics
    const effectiveTargetDuration = Object.prototype.hasOwnProperty.call(options, 'targetDurationOverride')
      ? Number(options.targetDurationOverride)
      : yoloMusicTargetDuration
    const effectiveSongDuration = Object.prototype.hasOwnProperty.call(options, 'songDurationSecondsOverride')
      ? Number(options.songDurationSecondsOverride)
      : yoloMusicSongDurationSeconds
    const effectiveCast = Array.isArray(options.castOverride)
      ? options.castOverride
      : yoloMusicResolvedCast

    if (!effectiveAudioAssetId) {
      setFormError('Select the song audio asset first')
      return null
    }
    if (!String(scriptContent || '').trim()) {
      setFormError(isAltTarget
        ? 'This alt pass has no script yet — paste the LLM output into it first.'
        : 'Write a director script first (tip: click "Start from template")')
      return null
    }

    const effectiveStyleNotes = Object.prototype.hasOwnProperty.call(options, 'styleNotesOverride')
      ? String(options.styleNotesOverride || '').trim()
      : String(yoloMusicStyleNotes || '').trim()
    if (effectiveStyleNotes !== yoloMusicStyleNotes) {
      setYoloMusicStyleNotes(effectiveStyleNotes)
    }
    const effectiveConcept = Object.prototype.hasOwnProperty.call(options, 'conceptOverride')
      ? String(options.conceptOverride || '').trim()
      : String(yoloMusicConcept || '').trim()
    if (effectiveConcept !== yoloMusicConcept) {
      setYoloMusicConcept(effectiveConcept)
    }

    const { scenes: nextPlan, warnings: planWarnings } = buildMusicVideoPlanFromScript({
      script: scriptContent,
      lyrics: effectiveLyrics,
      concept: effectiveConcept,
      styleNotes: effectiveStyleNotes,
      targetDuration: effectiveTargetDuration,
      songDurationSeconds: effectiveSongDuration,
      cast: isAltTarget ? [] : effectiveCast,
    })
    if (!Array.isArray(nextPlan) || nextPlan.length === 0) {
      setFormError('Could not parse the director script. Make sure each shot starts with "Shot N:" and includes at least a Keyframe prompt and a Motion prompt.')
      return null
    }

    // Stamp pass identity onto every scene so it survives into
    // flattenYoloPlanVariants → queue jobs → generated assets. Master gets a
    // synthetic `master` type so downstream code can treat every asset
    // uniformly; alt slots contribute their real passType + label so we can
    // distinguish Alt Performance vs Environmental vs Detail B-roll assets.
    const passMeta = isAltTarget
      ? {
        type: String(targetSlot.passType || 'alt_performance'),
        altSlotId: String(targetSlot.id || ''),
        altLabel: String(targetSlot.label || ''),
      }
      : { type: 'master', altSlotId: null, altLabel: 'Master Performance' }
    const normalizedPlan = normalizeGeneratedYoloPlan(nextPlan, {
      minDurationSeconds: MUSIC_VIDEO_SHOT_DEFAULTS.minShotLengthSeconds,
      maxDurationSeconds: MUSIC_VIDEO_SHOT_DEFAULTS.maxShotLengthSeconds,
    }).map((scene) => ({
      ...scene,
      pass: passMeta,
    }))
    const signature = makeMusicPlanSignature({
      script: scriptContent,
      concept: effectiveConcept,
      styleNotes: effectiveStyleNotes,
      audioAssetId: effectiveAudioAssetId,
      cast: effectiveCast,
      lyrics: effectiveLyrics,
      targetDuration: effectiveTargetDuration,
    })
    const rawWarnings = Array.isArray(planWarnings) ? planWarnings : []
    // Alt builds pass cast:[] to the planner on purpose (alt passes either
    // have no performers, as for b-roll, or inherit cast via the LLM prompt
    // for alt_performance). Cast-resolution warnings are therefore expected
    // on every Artist-bearing shot and would flood the warnings panel with
    // noise. Strip those kinds for alt targets only.
    const IRRELEVANT_KINDS_FOR_ALT = new Set(['unresolved-artist-override', 'too-many-artists'])
    const safeWarnings = isAltTarget
      ? rawWarnings.filter((w) => !IRRELEVANT_KINDS_FOR_ALT.has(w?.kind))
      : rawWarnings
    if (isAltTarget) {
      setYoloMusicAltScripts((prev) => prev.map((entry) => entry.id === resolvedTargetId
        ? { ...entry, plan: normalizedPlan, planSignature: signature, planWarnings: safeWarnings }
        : entry))
    } else {
      setYoloMusicPlan(normalizedPlan)
      setYoloMusicPlanSignature(signature)
      // Surface planner warnings (unresolved Artist: names, unknown lyric tags,
      // too-many-artists overflow) in the music-mode warning state. These are
      // advisory and do NOT block the build — the plan already fell back to a
      // sensible default.
      setYoloMusicPlanWarnings(safeWarnings)
    }
    setFormError(null)
    return normalizedPlan
  }, [
    makeMusicPlanSignature,
    normalizeGeneratedYoloPlan,
    yoloMusicActiveScriptId,
    yoloMusicAltScripts,
    yoloMusicAudioAssetId,
    yoloMusicResolvedCast,
    yoloMusicConcept,
    yoloMusicLyrics,
    yoloMusicScript,
    yoloMusicSongDurationSeconds,
    yoloMusicStyleNotes,
    yoloMusicTargetDuration,
  ])

  const buildActiveYoloPlan = useCallback((options = {}) => (
    isYoloMusicMode ? buildYoloMusicPlan(options) : buildYoloAdPlan(options)
  ), [buildYoloAdPlan, buildYoloMusicPlan, isYoloMusicMode])
  const handleBuildActiveYoloPlan = useCallback((options = {}) => {
    if (isYoloMusicMode) {
      // Reset the active target's plan first so the Build → reflow
      // produces clean state. Master uses the dedicated yoloMusicPlan
      // setters; alt targets write into the alt slot.
      if (yoloMusicActiveScriptId) {
        const targetId = yoloMusicActiveScriptId
        setYoloMusicAltScripts((prev) => prev.map((entry) => entry.id === targetId
          ? { ...entry, plan: [], planSignature: '', planWarnings: [] }
          : entry))
      } else {
        setYoloMusicPlan([])
        setYoloMusicPlanSignature('')
        setYoloMusicPlanWarnings([])
      }
    } else {
      setYoloPlan([])
      setYoloPlanSignature('')
    }
    const nextPlan = buildActiveYoloPlan({ styleNotesOverride: '', ...(options || {}) })
    if (Array.isArray(nextPlan) && nextPlan.length > 0) {
      setDirectorSubTab('scene-shot')
    }
    return nextPlan
  }, [buildActiveYoloPlan, isYoloMusicMode, yoloMusicActiveScriptId])

  const updateYoloShot = useCallback((sceneId, shotId, updater) => {
    setYoloActivePlan((prevPlan) => prevPlan.map((scene) => {
      if (scene.id !== sceneId) return scene
      const nextShots = (scene.shots || []).map((shot, shotIndex) => {
        if (shot.id !== shotId) return normalizeShotForScene(scene.id, shot, shotIndex, shot)
        const updatedShot = typeof updater === 'function'
          ? updater(shot, shotIndex, scene)
          : { ...shot, ...updater }
        return normalizeShotForScene(scene.id, updatedShot, shotIndex, shot)
      })
      return { ...scene, shots: nextShots }
    }))
  }, [setYoloActivePlan])

  const handleYoloShotImageBeatChange = useCallback((sceneId, shotId, value) => {
    updateYoloShot(sceneId, shotId, (shot) => ({ ...shot, imageBeat: value }))
  }, [updateYoloShot])

  const handleYoloShotNanoBananaReferencesChange = useCallback((sceneId, shotId, patch = {}) => {
    updateYoloShot(sceneId, shotId, (shot) => {
      const nextShot = { ...shot }
      if (Object.prototype.hasOwnProperty.call(patch, 'enabled')) {
        nextShot.nanoBananaReferenceOverrideEnabled = Boolean(patch.enabled)
      }
      if (Object.prototype.hasOwnProperty.call(patch, 'referenceAssetId1')) {
        nextShot.nanoBananaReferenceAssetId1 = patch.referenceAssetId1 || ''
      }
      if (Object.prototype.hasOwnProperty.call(patch, 'referenceAssetId2')) {
        nextShot.nanoBananaReferenceAssetId2 = patch.referenceAssetId2 || ''
      }
      if (patch.clear) {
        nextShot.nanoBananaReferenceOverrideEnabled = false
        nextShot.nanoBananaReferenceAssetId1 = ''
        nextShot.nanoBananaReferenceAssetId2 = ''
      }
      return nextShot
    })
  }, [updateYoloShot])

  const handleReplaceYoloMusicKeyframe = useCallback(async ({ sceneId, shotId, assetId = '', file = null } = {}) => {
    if (!isYoloMusicMode) return null
    const variant = (yoloQueueVariants || []).find((entry) => (
      String(entry?.sceneId || '') === String(sceneId || '') &&
      String(entry?.shotId || '') === String(shotId || '')
    ))
    if (!variant?.key) {
      const message = 'Parse the music video script before replacing a keyframe.'
      setFormError(message)
      throw new Error(message)
    }
    if (!currentProjectHandle) {
      const message = 'Open a project folder before replacing a keyframe.'
      setFormError(message)
      throw new Error(message)
    }

    const sourceAsset = assetId ? assets.find((asset) => asset?.id === assetId) || null : null
    if (!file && !sourceAsset) {
      const message = 'Choose an image asset or import an image file first.'
      setFormError(message)
      throw new Error(message)
    }
    if (sourceAsset && sourceAsset.type !== 'image') {
      const message = 'Only image assets can replace keyframes.'
      setFormError(message)
      throw new Error(message)
    }
    if (file && file.type && !String(file.type).startsWith('image/')) {
      const message = 'Only image files can replace keyframes.'
      setFormError(message)
      throw new Error(message)
    }

    try {
      let assetInfo = {}
      let assetUrl = ''
      let sourceName = ''
      let sourceIsStoredFile = false

      if (file) {
        assetInfo = await importAsset(currentProjectHandle, file, 'images')
        assetUrl = URL.createObjectURL(file)
        sourceName = file.name || assetInfo.name || 'Imported image'
        sourceIsStoredFile = true
      } else if (sourceAsset) {
        sourceName = sourceAsset.name || sourceAsset.path || sourceAsset.id || 'Project image'
        sourceIsStoredFile = Boolean(sourceAsset.isImported || sourceAsset.path || sourceAsset.absolutePath)
        assetInfo = {
          path: sourceAsset.path || undefined,
          absolutePath: sourceAsset.absolutePath || undefined,
          size: sourceAsset.size,
          mimeType: sourceAsset.mimeType,
          width: sourceAsset.width ?? sourceAsset.settings?.width,
          height: sourceAsset.height ?? sourceAsset.settings?.height,
        }
        assetUrl = sourceAsset.url || sourceAsset.thumbnailUrl || sourceAsset.proxyUrl || ''
        if (!assetUrl && sourceAsset.path) {
          assetUrl = await getProjectFileUrl(currentProjectHandle, sourceAsset.path)
        }
      }

      if (!assetUrl && !assetInfo.path && !assetInfo.absolutePath) {
        throw new Error('Could not resolve the replacement image file.')
      }

      const directorMeta = {
        mode: 'music',
        stage: 'storyboard',
        workflowId: 'manual-keyframe-replacement',
        key: variant.key,
        sceneId: variant.sceneId,
        shotId: variant.shotId,
        angle: variant.angle,
        take: variant.take,
        durationSeconds: variant.durationSeconds,
        profile: yoloMusicQualityProfile,
        pass: (variant?.pass && typeof variant.pass === 'object') ? variant.pass : null,
        coverage: (variant?.coverage && typeof variant.coverage === 'object') ? variant.coverage : null,
        manualReplacement: {
          source: file ? 'upload' : 'asset',
          sourceAssetId: sourceAsset?.id || null,
          sourceName,
        },
      }
      const folderName = buildDirectorGeneratedFolderName(directorMeta, directorMeta.workflowId, 'image') || 'MVC Keyframes'
      const folderId = ensureAssetFolderPath(['Generated', folderName])
      const baseName = buildDirectorAssetDisplayName(directorMeta, directorMeta.workflowId) || 'MVC_keyframe'
      const replacementName = `${baseName}_manual`
      const prompt = String(variant.storyboardPrompt || variant.prompt || '').trim()
      const addedAsset = addAsset({
        ...assetInfo,
        name: replacementName,
        type: 'image',
        url: assetUrl || assetInfo.url || '',
        prompt,
        isImported: sourceIsStoredFile,
        yolo: directorMeta,
        folderId,
        settings: {
          ...(sourceAsset?.settings || {}),
          ...(assetInfo.settings || {}),
          width: assetInfo.width ?? sourceAsset?.width ?? sourceAsset?.settings?.width,
          height: assetInfo.height ?? sourceAsset?.height ?? sourceAsset?.settings?.height,
          manualKeyframeReplacement: true,
          sourceAssetId: sourceAsset?.id || undefined,
          sourceAssetName: sourceName || undefined,
        },
      })
      await saveProject?.()
      setFormError(null)
      addComfyLog('ok', `Replaced keyframe for ${variant.shotId || variant.key} with ${sourceName || 'image'}.`)
      return addedAsset
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || 'Failed to replace keyframe')
      setFormError(message)
      addComfyLog('error', `Keyframe replacement failed: ${message}`)
      throw error
    }
  }, [
    addAsset,
    addComfyLog,
    assets,
    currentProjectHandle,
    isYoloMusicMode,
    saveProject,
    yoloMusicQualityProfile,
    yoloQueueVariants,
  ])

  const handleReplaceYoloMusicVideo = useCallback(async ({ sceneId, shotId, assetId = '', file = null, workflowId = '' } = {}) => {
    if (!isYoloMusicMode) return null
    const variant = (yoloQueueVariants || []).find((entry) => (
      String(entry?.sceneId || '') === String(sceneId || '') &&
      String(entry?.shotId || '') === String(shotId || '')
    ))
    if (!variant?.key) {
      const message = 'Parse the music video script before replacing a video.'
      setFormError(message)
      throw new Error(message)
    }
    if (!currentProjectHandle) {
      const message = 'Open a project folder before replacing a video.'
      setFormError(message)
      throw new Error(message)
    }

    const sourceAsset = assetId ? assets.find((asset) => asset?.id === assetId) || null : null
    if (!file && !sourceAsset) {
      const message = 'Choose a video asset or import a video file first.'
      setFormError(message)
      throw new Error(message)
    }
    if (sourceAsset && sourceAsset.type !== 'video') {
      const message = 'Only video assets can replace Step 5 videos.'
      setFormError(message)
      throw new Error(message)
    }
    if (file && file.type && !String(file.type).startsWith('video/')) {
      const message = 'Only video files can replace Step 5 videos.'
      setFormError(message)
      throw new Error(message)
    }

    try {
      let assetInfo = {}
      let assetUrl = ''
      let sourceName = ''
      let sourceIsStoredFile = false

      if (file) {
        assetInfo = await importAsset(currentProjectHandle, file, 'video')
        assetUrl = URL.createObjectURL(file)
        sourceName = file.name || assetInfo.name || 'Imported video'
        sourceIsStoredFile = true
      } else if (sourceAsset) {
        sourceName = sourceAsset.name || sourceAsset.path || sourceAsset.id || 'Project video'
        sourceIsStoredFile = Boolean(sourceAsset.isImported || sourceAsset.path || sourceAsset.absolutePath)
        assetInfo = {
          path: sourceAsset.path || undefined,
          absolutePath: sourceAsset.absolutePath || undefined,
          size: sourceAsset.size,
          mimeType: sourceAsset.mimeType,
          duration: sourceAsset.duration ?? sourceAsset.settings?.duration,
          width: sourceAsset.width ?? sourceAsset.settings?.width,
          height: sourceAsset.height ?? sourceAsset.settings?.height,
          fps: sourceAsset.fps ?? sourceAsset.settings?.fps,
          hasAudio: sourceAsset.hasAudio,
          audioEnabled: sourceAsset.audioEnabled,
          videoCodec: sourceAsset.videoCodec,
          audioCodec: sourceAsset.audioCodec,
        }
        assetUrl = sourceAsset.url || sourceAsset.thumbnailUrl || sourceAsset.proxyUrl || ''
        if (!assetUrl && sourceAsset.path) {
          assetUrl = await getProjectFileUrl(currentProjectHandle, sourceAsset.path)
        }
      }

      if (!assetUrl && !assetInfo.path && !assetInfo.absolutePath) {
        throw new Error('Could not resolve the replacement video file.')
      }

      const effectiveWorkflowId = String(workflowId || yoloDefaultVideoWorkflowId || MUSIC_VIDEO_SHOT_WORKFLOW_ID).trim()
      const directorMeta = {
        mode: 'music',
        stage: 'video',
        workflowId: effectiveWorkflowId,
        key: getMusicVideoVariantWorkflowKey(variant.key, effectiveWorkflowId),
        variantKey: variant.key,
        sceneId: variant.sceneId,
        shotId: variant.shotId,
        angle: variant.angle,
        take: variant.take,
        durationSeconds: variant.durationSeconds,
        profile: yoloMusicQualityProfile,
        pass: (variant?.pass && typeof variant.pass === 'object') ? variant.pass : null,
        coverage: (variant?.coverage && typeof variant.coverage === 'object') ? variant.coverage : null,
        manualReplacement: {
          source: file ? 'upload' : 'asset',
          sourceAssetId: sourceAsset?.id || null,
          sourceName,
        },
      }
      const folderName = buildDirectorGeneratedFolderName(directorMeta, directorMeta.workflowId, 'video') || 'MVC Videos'
      const folderId = ensureAssetFolderPath(['Generated', folderName])
      const baseName = buildDirectorAssetDisplayName(directorMeta, directorMeta.workflowId) || 'MVC_video'
      const replacementName = `${baseName}_manual`
      const prompt = String(variant.videoPrompt || variant.prompt || '').trim()
      const addedAsset = addAsset({
        ...assetInfo,
        name: replacementName,
        type: 'video',
        url: assetUrl || assetInfo.url || '',
        prompt,
        isImported: sourceIsStoredFile,
        yolo: directorMeta,
        folderId,
        settings: {
          ...(sourceAsset?.settings || {}),
          ...(assetInfo.settings || {}),
          duration: assetInfo.duration ?? sourceAsset?.duration ?? sourceAsset?.settings?.duration,
          fps: assetInfo.fps ?? sourceAsset?.fps ?? sourceAsset?.settings?.fps ?? yoloVideoFps,
          width: assetInfo.width ?? sourceAsset?.width ?? sourceAsset?.settings?.width,
          height: assetInfo.height ?? sourceAsset?.height ?? sourceAsset?.settings?.height,
          manualVideoReplacement: true,
          sourceAssetId: sourceAsset?.id || undefined,
          sourceAssetName: sourceName || undefined,
        },
        hasAudio: assetInfo.hasAudio ?? sourceAsset?.hasAudio,
        audioEnabled: assetInfo.audioEnabled ?? sourceAsset?.audioEnabled,
        videoCodec: assetInfo.videoCodec ?? sourceAsset?.videoCodec,
        audioCodec: assetInfo.audioCodec ?? sourceAsset?.audioCodec,
      })
      await saveProject?.()
      setFormError(null)
      addComfyLog('ok', `Replaced video for ${variant.shotId || variant.key} with ${sourceName || 'video'}.`)
      return addedAsset
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || 'Failed to replace video')
      setFormError(message)
      addComfyLog('error', `Video replacement failed: ${message}`)
      throw error
    }
  }, [
    addAsset,
    addComfyLog,
    assets,
    currentProjectHandle,
    isYoloMusicMode,
    saveProject,
    yoloDefaultVideoWorkflowId,
    yoloMusicQualityProfile,
    yoloQueueVariants,
    yoloVideoFps,
  ])

  const handleYoloShotVideoBeatChange = useCallback((sceneId, shotId, value) => {
    updateYoloShot(sceneId, shotId, (shot) => ({
      ...shot,
      videoBeat: value,
      beat: value,
      shotPrompt: value,
    }))
  }, [updateYoloShot])

  const handleYoloShotCameraDirectionChange = useCallback((sceneId, shotId, value) => {
    updateYoloShot(sceneId, shotId, (shot) => ({ ...shot, cameraDirection: value }))
  }, [updateYoloShot])

  const handleYoloShotCameraPresetChange = useCallback((sceneId, shotId, presetId) => {
    updateYoloShot(sceneId, shotId, (shot) => {
      const targetCount = Math.max(1, Number(shot?.angles?.length) || Number(yoloActiveAnglesPerShot) || 1)
      if (presetId === 'auto') {
        return {
          ...shot,
          cameraPresetId: 'auto',
          angles: String(shot?.shotType || '').trim()
            ? [String(shot.shotType).trim()]
            : shot.angles,
        }
      }
      return {
        ...shot,
        cameraPresetId: String(presetId || 'auto'),
        angles: resolveCameraPresetAngles(presetId, targetCount),
      }
    })
  }, [updateYoloShot, yoloActiveAnglesPerShot])

  const handleYoloShotDurationChange = useCallback((sceneId, shotId, value) => {
    updateYoloShot(sceneId, shotId, (shot) => ({
      ...shot,
      durationSeconds: clampNumberValue(value, 2, 5, shot.durationSeconds),
    }))
  }, [updateYoloShot])

  const handleYoloShotTakesChange = useCallback((sceneId, shotId, value) => {
    updateYoloShot(sceneId, shotId, (shot) => ({
      ...shot,
      takesPerAngle: Math.round(clampNumberValue(value, 1, 4, shot.takesPerAngle)),
    }))
  }, [updateYoloShot])

  // --- Music-video cast roster handlers -----------------------------------
  // The roster is a flat array; each row is edited by id. When the user picks
  // an image asset we also auto-derive a slug from its name (but leave the
  // slug editable — users sometimes want "rose" even when the asset is named
  // "rose_portrait_v2.png").
  const handleYoloMusicCastAdd = useCallback(() => {
    setYoloMusicCast((prev) => {
      const next = [...(prev || [])]
      next.push({
        id: `cast-${Date.now()}-${next.length}`,
        slug: '',
        label: '',
        assetId: null,
        role: next.length === 0 ? 'lead' : 'co_lead',
        notes: '',
      })
      return next
    })
  }, [])
  const handleYoloMusicCastRemove = useCallback((castId) => {
    setYoloMusicCast((prev) => (prev || []).filter((entry) => entry?.id !== castId))
  }, [])
  const handleYoloMusicCastAssetChange = useCallback((castId, nextAssetId) => {
    setYoloMusicCast((prev) => (prev || []).map((entry) => {
      if (entry?.id !== castId) return entry
      const assetId = nextAssetId || null
      // If the row has no slug/label yet, seed them from the picked asset's
      // name so the user immediately sees a usable "rose" / "jake" handle.
      let { slug, label } = entry
      if (assetId && (!slug || !label)) {
        const asset = assets.find((a) => a?.id === assetId)
        const rawName = asset?.name || ''
        const stripped = rawName.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim()
        if (!slug) slug = normalizeCastSlug(stripped) || normalizeCastSlug(rawName)
        if (!label) label = stripped || rawName
      }
      return { ...entry, assetId, slug, label }
    }))
  }, [assets])
  const handleYoloMusicCastSlugChange = useCallback((castId, rawValue) => {
    const slug = normalizeCastSlug(rawValue)
    setYoloMusicCast((prev) => (prev || []).map((entry) => (
      entry?.id === castId ? { ...entry, slug } : entry
    )))
  }, [])
  const handleYoloMusicCastLabelChange = useCallback((castId, label) => {
    setYoloMusicCast((prev) => (prev || []).map((entry) => (
      entry?.id === castId ? { ...entry, label: String(label || '').slice(0, 60) } : entry
    )))
  }, [])
  const handleYoloMusicCastRoleChange = useCallback((castId, role) => {
    setYoloMusicCast((prev) => (prev || []).map((entry) => (
      entry?.id === castId ? { ...entry, role } : entry
    )))
  }, [])
  const handleYoloMusicCastNotesChange = useCallback((castId, notes) => {
    setYoloMusicCast((prev) => (prev || []).map((entry) => (
      entry?.id === castId ? { ...entry, notes: String(notes || '').slice(0, 160) } : entry
    )))
  }, [])

  /**
   * Build the LLM prompt for a given pass configuration using the current
   * song/cast/concept context plus the current master script. Shared by
   * "create a new alt slot" and "re-copy this existing alt slot's prompt".
   */
  const buildMusicVideoAltPrompt = useCallback(({ passType, variantDescriptor }) => (
    buildMusicVideoLLMPrompt({
      songName: yoloMusicAudioAsset?.name || '',
      songDurationSeconds: yoloMusicSongDurationSeconds,
      targetDuration: yoloMusicTargetDuration,
      concept: yoloMusicConcept,
      styleNotes: yoloMusicBriefStyleNotes,
      lyrics: yoloMusicLyrics,
      cast: yoloMusicResolvedCast,
      pass: passType,
      variantDescriptor,
      masterScript: yoloMusicScript,
    })
  ), [
    yoloMusicAudioAsset?.name,
    yoloMusicSongDurationSeconds,
    yoloMusicTargetDuration,
    yoloMusicConcept,
    yoloMusicBriefStyleNotes,
    yoloMusicLyrics,
    yoloMusicResolvedCast,
    yoloMusicScript,
  ])

  const handleCopyMusicVideoLlmPrompt = useCallback(async (options = {}) => {
    const llmPrompt = buildMusicVideoLLMPrompt({
      songName: yoloMusicAudioAsset?.name || '',
      songDurationSeconds: yoloMusicSongDurationSeconds,
      targetDuration: yoloMusicTargetDuration,
      concept: yoloMusicConcept,
      styleNotes: yoloMusicBriefStyleNotes,
      lyrics: yoloMusicLyrics,
      cast: yoloMusicResolvedCast,
      coveragePlan: options.coveragePlan || null,
    })
    await copyTextToClipboard(llmPrompt)
    setFormError(null)
    addComfyLog('status', 'Music video LLM brief copied.')
  }, [
    addComfyLog,
    yoloMusicAudioAsset?.name,
    yoloMusicSongDurationSeconds,
    yoloMusicTargetDuration,
    yoloMusicConcept,
    yoloMusicBriefStyleNotes,
    yoloMusicLyrics,
    yoloMusicResolvedCast,
  ])

  /**
   * Create a new alt-script slot for the given pass type, set it active,
   * and copy the corresponding LLM prompt to the clipboard so the user
   * can immediately paste it into their model of choice.
   *
   * Gated on the master script existing — alt passes inherit the master's
   * timings/lyrics, so without a master there's nothing to anchor to.
   */
  const handleCreateMusicAltScript = useCallback(({ passType, variantDescriptor = '' }) => {
    if (!yoloMusicScript.trim()) {
      setFormError('Write or paste your master Director Script first — alt passes inherit its timings.')
      return null
    }
    const variant = String(variantDescriptor || '').trim()
    const newSlot = {
      id: makeAltScriptId(),
      passType,
      label: deriveAltScriptLabel(passType, variant, yoloMusicAltScripts),
      variantDescriptor: variant,
      script: '',
      createdAt: Date.now(),
    }
    setYoloMusicAltScripts((prev) => [...prev, newSlot])
    setYoloMusicActiveScriptId(newSlot.id)
    setFormError(null)
    const prompt = buildMusicVideoAltPrompt({ passType, variantDescriptor: variant })
    void copyTextToClipboard(prompt)
    return newSlot
  }, [
    yoloMusicScript,
    yoloMusicAltScripts,
    buildMusicVideoAltPrompt,
  ])

  const handleMusicAltScriptRename = useCallback((slotId, label) => {
    setYoloMusicAltScripts((prev) => prev.map((entry) => (
      entry.id === slotId ? { ...entry, label: String(label || '').slice(0, 80) } : entry
    )))
  }, [])

  const handleMusicAltScriptChangeContent = useCallback((slotId, script) => {
    setYoloMusicAltScripts((prev) => prev.map((entry) => (
      entry.id === slotId ? { ...entry, script: String(script || '') } : entry
    )))
  }, [])

  const handleMusicScriptQuickChip = useCallback((scriptLine) => {
    const snippet = String(scriptLine || '').trim()
    if (!snippet) return

    const appendSnippet = (currentScript) => {
      const current = String(currentScript || '').trimEnd()
      const separator = current ? '\n' : ''
      return `${current}${separator}${snippet}\n`
    }

    if (yoloMusicIsMasterActive) {
      setYoloMusicScript((current) => appendSnippet(current))
      return
    }

    if (yoloMusicActiveAltScript?.id) {
      handleMusicAltScriptChangeContent(
        yoloMusicActiveAltScript.id,
        appendSnippet(yoloMusicActiveAltScript.script)
      )
    }
  }, [handleMusicAltScriptChangeContent, yoloMusicActiveAltScript, yoloMusicIsMasterActive])

  const handleAdScriptQuickChip = useCallback((scriptLine) => {
    const snippet = String(scriptLine || '').trim()
    if (!snippet) return
    setYoloScript((currentScript) => {
      const current = String(currentScript || '').trimEnd()
      const separator = current ? '\n' : ''
      return `${current}${separator}${snippet}\n`
    })
  }, [])

  const handleAdStyleSnippetApply = useCallback((notes) => {
    const snippet = String(notes || '').trim()
    if (!snippet) return
    setYoloStyleNotes((current) => {
      const existing = sanitizeDirectorStyleNotesInput(current)
      if (!existing) return snippet
      if (existing.includes(snippet)) return existing
      return `${existing}\n${snippet}`
    })
  }, [])

  const handleAdFormatPresetChange = useCallback((presetId) => {
    const preset = YOLO_AD_FORMAT_PRESETS.find((option) => option.id === presetId) || YOLO_AD_FORMAT_PRESETS[0]
    setYoloAdFormatPreset(preset?.id || presetId)
    if (preset?.styleNotes) {
      handleAdStyleSnippetApply(preset.styleNotes)
    }
  }, [handleAdStyleSnippetApply])

  const handleAdPlatformPresetChange = useCallback((presetId) => {
    const preset = YOLO_AD_PLATFORM_PRESETS.find((option) => option.id === presetId) || YOLO_AD_PLATFORM_PRESETS[0]
    if (!preset) return
    setYoloAdPlatformPreset(preset.id)
    setResolution({ width: preset.width, height: preset.height })
    setImageResolution({ width: preset.width, height: preset.height })
    const preferredDuration = Array.isArray(preset.durationPresets) ? preset.durationPresets[0] : null
    if (preferredDuration) setYoloTargetDuration(preferredDuration)
  }, [])

  const handleInsertAdNativeTextClips = useCallback(() => {
    if (yoloAdNativeTextEntries.length === 0) {
      setFormError('No Text overlay or End card fields found in the current ad plan. Build the plan after adding those fields.')
      return
    }
    const videoTrack = timelineAddTrack
      ? timelineAddTrack('video', { name: 'Ad Text Cards' })
      : (timelineTracks || []).find((track) => track?.type === 'video')
    if (!videoTrack) {
      setFormError('Add a video track on the timeline first, then insert ad text overlays.')
      return
    }

    yoloAdNativeTextEntries.forEach((entry, index) => {
      const isEndCard = entry.kind === 'end-card'
      timelineAddTextClip(videoTrack.id, {
        text: entry.text,
        duration: entry.duration,
        fontSize: isEndCard ? 72 : 46,
        fontWeight: 'bold',
        textColor: '#FFFFFF',
        backgroundColor: isEndCard ? 'rgba(0,0,0,0.78)' : 'rgba(0,0,0,0.35)',
        backgroundOpacity: isEndCard ? 70 : 35,
        backgroundPadding: isEndCard ? 42 : 22,
        textAlign: 'center',
        verticalAlign: isEndCard ? 'center' : 'bottom',
        strokeColor: '#000000',
        strokeWidth: isEndCard ? 0 : 2,
        shadow: true,
        shadowBlur: 12,
        saveHistory: index === 0,
      }, entry.startTime)
    })
    setFormError(null)
    addComfyLog('status', `Inserted ${yoloAdNativeTextEntries.length} editor-native ad text clip${yoloAdNativeTextEntries.length === 1 ? '' : 's'}`)
  }, [addComfyLog, timelineAddTextClip, timelineAddTrack, timelineTracks, yoloAdNativeTextEntries])

  const handleAssembleAdTimeline = useCallback(async (options = {}) => {
    if (isYoloMusicMode) {
      return { ok: false, message: 'Switch to Ad Creation first.' }
    }
    if (yoloActivePlanIsStale) {
      return { ok: false, message: 'Rebuild the current ad plan before assembling the timeline.' }
    }
    if (!Array.isArray(yoloActivePlan) || yoloActivePlan.length === 0) {
      return { ok: false, message: 'Build the ad plan before assembling the timeline.' }
    }
    if (!timelineAddClip || !timelineAddTrack) {
      return { ok: false, message: 'Timeline tools are not ready yet.' }
    }

    const workflowId = String(options?.workflowId || yoloAdLocalVideoWorkflowId || yoloDefaultVideoWorkflowId || '').trim()
    const workflowLabel = String(options?.workflowLabel || getWorkflowDisplayLabel(workflowId) || 'Video pass').trim()
    const includeLinkedVideoAudio = Boolean(options?.includeLinkedVideoAudio)
    const linkedVideoAudioTrackName = String(options?.linkedVideoAudioTrackName || 'Ad - Clip Audio').trim() || 'Ad - Clip Audio'
    const timelineResolution = {
      width: Number(options?.resolution?.width || resolution.width) || null,
      height: Number(options?.resolution?.height || resolution.height) || null,
    }
    const timelineResolutionLabel = timelineResolution.width && timelineResolution.height
      ? `${timelineResolution.width}x${timelineResolution.height}`
      : ''
    const adTimelineDetail = [
      [yoloAdBrandName, yoloAdProductName].map((value) => String(value || '').trim()).filter(Boolean).join(' '),
      timelineResolutionLabel,
    ].filter(Boolean).join(' - ') || 'Ad Creation'
    const timelineResult = await ensureGeneratedEditTimeline({
      name: buildGeneratedEditTimelineName('Ad Edit', adTimelineDetail),
      width: timelineResolution.width,
      height: timelineResolution.height,
      fps: Number(yoloVideoFps) || null,
      color: '#22c55e',
    })
    if (!timelineResult.ok) {
      setFormError(timelineResult.message)
      return timelineResult
    }

    const trackName = `Ad - ${workflowLabel || 'Video pass'}`
    const variantByShotKey = new Map()
    for (const variant of yoloQueueVariants || []) {
      const key = `${variant?.sceneId || ''}|${variant?.shotId || ''}`
      if (key !== '|' && !variantByShotKey.has(key)) variantByShotKey.set(key, variant)
    }

    const latestVideoAssetByKey = new Map()
    // Cross-model fallback: most recent ready video per shot variant, regardless of
    // which video model produced it. Lets a mixed Seedance / LTX / WAN ad assemble
    // fully instead of only the currently-selected model's clips.
    const latestVideoAssetByVariantKey = new Map()
    for (const asset of assets || []) {
      if (asset?.type !== 'video') continue
      if (asset?.yolo?.mode === 'music' || asset?.yolo?.stage !== 'video') continue
      const assetWorkflowId = String(asset?.yolo?.workflowId || '').trim()
      const variantKey = String(asset?.yolo?.variantKey || '').trim()
      const keys = [
        asset?.yolo?.key,
        variantKey && assetWorkflowId ? getAdVideoVariantWorkflowKey(variantKey, assetWorkflowId) : '',
        variantKey && !assetWorkflowId ? variantKey : '',
      ].filter(Boolean)
      if (keys.length === 0) continue
      const assetTime = new Date(asset.createdAt || 0).getTime()
      for (const key of keys) {
        const existing = latestVideoAssetByKey.get(key)
        const existingTime = existing ? new Date(existing.createdAt || 0).getTime() : -1
        if (!existing || assetTime >= existingTime) latestVideoAssetByKey.set(key, asset)
      }
      if (variantKey) {
        const existingVar = latestVideoAssetByVariantKey.get(variantKey)
        const existingVarTime = existingVar ? new Date(existingVar.createdAt || 0).getTime() : -1
        if (!existingVar || assetTime >= existingVarTime) latestVideoAssetByVariantKey.set(variantKey, asset)
      }
    }

    const fps = Number(useTimelineStore.getState().timelineFps) || Number(timelineFps) || Number(yoloVideoFps) || 24
    const minClipDuration = 1 / Math.max(1, fps)
    const rows = []
    const missingRows = []
    let cursor = 0
    for (const scene of yoloActivePlan || []) {
      for (const shot of scene?.shots || []) {
        const variant = variantByShotKey.get(`${scene?.id || ''}|${shot?.id || ''}`) || null
        const requestedDuration = Math.max(0.5, Number(shot?.durationSeconds ?? variant?.durationSeconds ?? 0) || 3)
        const workflowScopedKey = variant?.key ? getAdVideoVariantWorkflowKey(variant.key, workflowId) : ''
        const videoAsset = workflowScopedKey
          ? latestVideoAssetByKey.get(workflowScopedKey) || null
          : null
        const fallbackAsset = variant?.key ? latestVideoAssetByKey.get(variant.key) || null : null
        // Prefer the selected model's clip; otherwise place the most recent clip from
        // any model so mixed-model ads (e.g. Seedance talking shots + LTX/WAN b-roll)
        // assemble completely instead of leaving gaps.
        const crossModelAsset = variant?.key ? latestVideoAssetByVariantKey.get(variant.key) || null : null
        const selectedAsset = videoAsset || fallbackAsset || crossModelAsset
        if (!variant || !selectedAsset) {
          missingRows.push({ scene, shot, variant })
          cursor += requestedDuration
          continue
        }

        const sourceDuration = Number(selectedAsset?.settings?.duration ?? selectedAsset?.duration ?? requestedDuration)
        const safeDuration = Math.max(
          minClipDuration,
          Number.isFinite(sourceDuration) && sourceDuration > 0
            ? Math.min(requestedDuration || sourceDuration, sourceDuration)
            : requestedDuration
        )
        rows.push({
          scene,
          shot,
          variant,
          asset: selectedAsset,
          startTime: cursor,
          duration: safeDuration,
        })
        cursor += requestedDuration
      }
    }

    if (rows.length === 0) {
      const message = missingRows.length > 0
        ? `No ready ${workflowLabel} ad videos found yet. Generate videos first, then assemble the timeline.`
        : 'No ad shots found to assemble.'
      setFormError(message)
      return { ok: false, message }
    }

    const timelineState = useTimelineStore.getState()
    const previousAssemblyClipIds = (timelineState.clips || [])
      .filter((clip) => {
        const meta = clip?.metadata?.adTimelineAssembly
        if (meta?.mode !== AD_TIMELINE_ASSEMBLY_MODE) return false
        if (meta.kind === 'voiceover-audio') return true
        return String(meta.workflowId || '') === workflowId
      })
      .map((clip) => clip.id)
    const previousAssemblyClipIdSet = new Set(previousAssemblyClipIds)
    timelineState.saveToHistory?.()
    if (previousAssemblyClipIds.length > 0) {
      useTimelineStore.setState((state) => {
        const nextTransitions = (state.transitions || []).filter((transition) => (
          !previousAssemblyClipIdSet.has(transition.clipId)
          && !previousAssemblyClipIdSet.has(transition.clipAId)
          && !previousAssemblyClipIdSet.has(transition.clipBId)
        ))
        const selectedTransitionStillExists = nextTransitions.some((transition) => transition.id === state.selectedTransitionId)
        return {
          clips: state.clips.filter((clip) => !previousAssemblyClipIdSet.has(clip.id)),
          transitions: nextTransitions,
          selectedClipIds: state.selectedClipIds.filter((clipId) => !previousAssemblyClipIdSet.has(clipId)),
          selectedTransitionId: selectedTransitionStillExists ? state.selectedTransitionId : null,
        }
      })
    }

    const assembledAt = new Date().toISOString()
    const createdTrackIds = new Set()
    const getOrCreateTrack = (type, name, trackOptions = {}) => {
      let track = useTimelineStore.getState().tracks.find((candidate) => (
        candidate?.type === type && candidate?.name === name
      ))
      if (!track) {
        track = timelineAddTrack(type, { ...trackOptions, name })
        if (track?.id) createdTrackIds.add(track.id)
      }
      return track
    }

    let insertedVideoClips = 0
    let insertedLinkedVideoAudioClips = 0
    const videoTrack = getOrCreateTrack('video', trackName)
    if (!videoTrack) {
      const message = 'Could not create an ad video track on the timeline.'
      setFormError(message)
      return { ok: false, message }
    }
    const linkedVideoAudioTrack = includeLinkedVideoAudio
      ? getOrCreateTrack('audio', linkedVideoAudioTrackName, { channels: 'stereo' })
      : null
    for (const row of rows) {
      const shouldAddLinkedVideoAudio = Boolean(
        linkedVideoAudioTrack
        && row.asset?.audioEnabled !== false
        && row.asset?.hasAudio !== false
      )
      const linkGroupId = shouldAddLinkedVideoAudio
        ? `link-ugc-assembly-${row.asset?.id || 'asset'}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        : undefined
      const clip = timelineAddClip(videoTrack.id, row.asset, row.startTime, fps, {
        duration: row.duration,
        saveHistory: false,
        selectAfterAdd: false,
        resolveOverlaps: false,
        ...(linkGroupId ? { linkGroupId } : {}),
        metadata: {
          adTimelineAssembly: {
            mode: AD_TIMELINE_ASSEMBLY_MODE,
            kind: 'video',
            assembledAt,
            workflowId,
            workflowLabel,
            sceneId: row.scene?.id || '',
            shotId: row.shot?.id || '',
            variantKey: row.variant?.key || '',
            assetId: row.asset?.id || '',
            startTime: row.startTime,
            length: row.duration,
          },
        },
      })
      if (clip) {
        insertedVideoClips += 1
        if (shouldAddLinkedVideoAudio) {
          const audioAsset = { ...row.asset, type: 'audio' }
          const audioClip = timelineAddClip(linkedVideoAudioTrack.id, audioAsset, clip.startTime, fps, {
            duration: clip.duration,
            trimStart: clip.trimStart || 0,
            trimEnd: clip.trimEnd,
            saveHistory: false,
            selectAfterAdd: false,
            resolveOverlaps: false,
            linkGroupId,
            metadata: {
              adTimelineAssembly: {
                mode: AD_TIMELINE_ASSEMBLY_MODE,
                kind: 'generated-video-audio',
                assembledAt,
                workflowId,
                workflowLabel,
                sceneId: row.scene?.id || '',
                shotId: row.shot?.id || '',
                variantKey: row.variant?.key || '',
                assetId: row.asset?.id || '',
                startTime: clip.startTime,
                length: clip.duration,
              },
            },
          })
          if (audioClip) insertedLinkedVideoAudioClips += 1
        }
      }
    }

    let insertedAudioClips = 0
    if (yoloAdVoiceoverAsset) {
      const audioTrack = getOrCreateTrack('audio', 'Ad - Voiceover', { channels: 'stereo' })
      const audioDuration = Number(yoloAdVoiceoverAsset?.settings?.duration || yoloAdVoiceoverAsset?.duration || cursor || 0) || undefined
      if (audioTrack) {
        const clip = timelineAddClip(audioTrack.id, yoloAdVoiceoverAsset, 0, fps, {
          duration: audioDuration,
          saveHistory: false,
          selectAfterAdd: false,
          resolveOverlaps: false,
          metadata: {
            adTimelineAssembly: {
              mode: AD_TIMELINE_ASSEMBLY_MODE,
              kind: 'voiceover-audio',
              assembledAt,
              assetId: yoloAdVoiceoverAsset.id,
              startTime: 0,
              length: audioDuration || null,
            },
          },
        })
        if (clip) insertedAudioClips += 1
      }
    }

    const message = [
      `Assembled ${insertedVideoClips} ${workflowLabel} ad video clip${insertedVideoClips === 1 ? '' : 's'}`,
      insertedLinkedVideoAudioClips > 0 ? `${insertedLinkedVideoAudioClips} linked clip audio${insertedLinkedVideoAudioClips === 1 ? '' : 's'}` : '',
      insertedAudioClips > 0 ? 'voiceover audio' : '',
      `in "${timelineResult.timelineName}"`,
      `on ${trackName}`,
      missingRows.length > 0 ? `${missingRows.length} missing/failed shot${missingRows.length === 1 ? '' : 's'} skipped` : '',
    ].filter(Boolean).join(' · ')

    setFormError(null)
    addComfyLog('status', `${message}.`)
    if (createdTrackIds.size > 0) {
      addComfyLog('status', `Created ${createdTrackIds.size} ad timeline track${createdTrackIds.size === 1 ? '' : 's'}.`)
    }
    return {
      ok: true,
      message,
      insertedVideoClips,
      insertedAudioClips,
      insertedLinkedVideoAudioClips,
      missingCount: missingRows.length,
      replacedCount: previousAssemblyClipIds.length,
      timelineName: timelineResult.timelineName,
      trackName,
    }
  }, [
    addComfyLog,
    assets,
    buildYoloMusicPlan,
    isYoloMusicMode,
    resolution.height,
    resolution.width,
    setFormError,
    timelineAddClip,
    timelineAddTrack,
    timelineFps,
    yoloActivePlan,
    yoloActivePlanIsStale,
    yoloAdBrandName,
    yoloAdLocalVideoWorkflowId,
    yoloAdProductName,
    yoloAdVoiceoverAsset,
    yoloDefaultVideoWorkflowId,
    yoloQueueVariants,
    yoloVideoFps,
  ])

  const handleAssembleMusicVideoTimeline = useCallback(async (options = {}) => {
    if (!isYoloMusicMode) {
      return { ok: false, message: 'Switch to Music Video Creation first.' }
    }
    if (yoloActivePlanIsStale) {
      return { ok: false, message: 'Parse the current director script again before assembling the timeline.' }
    }
    if (!Array.isArray(yoloActivePlan) || yoloActivePlan.length === 0) {
      return { ok: false, message: 'Parse the director script before assembling the timeline.' }
    }
    if (!timelineAddClip || !timelineAddTrack) {
      return { ok: false, message: 'Timeline tools are not ready yet.' }
    }

    let planForAssembly = yoloActivePlan
    let variantsForAssembly = yoloQueueVariants
    const activeScriptContent = yoloMusicActiveAltScript
      ? yoloMusicActiveAltScript.script
      : yoloMusicScript
    if (hasMusicVideoCoverageSectionHeaders(activeScriptContent)) {
      const rebuiltPlan = buildYoloMusicPlan({ target: yoloMusicActiveScriptId || 'master' })
      if (Array.isArray(rebuiltPlan) && rebuiltPlan.length > 0) {
        planForAssembly = rebuiltPlan
        variantsForAssembly = flattenYoloPlanVariants(rebuiltPlan)
        addComfyLog('status', 'Re-read music-video coverage sections before assembling the timeline.')
      }
    }

    const timelineResolution = {
      width: Number(resolution.width) || null,
      height: Number(resolution.height) || null,
    }
    const timelineResolutionLabel = timelineResolution.width && timelineResolution.height
      ? `${timelineResolution.width}x${timelineResolution.height}`
      : ''
    const songName = String(yoloMusicAudioAsset?.name || 'Music Video').replace(/\.[a-z0-9]{2,5}$/i, '').trim()
    const requestedTimelineName = String(options?.timelineName || '').trim()
    const timelineResult = await ensureGeneratedEditTimeline({
      name: requestedTimelineName || buildGeneratedEditTimelineName('Music Video', [songName || 'Music Video', timelineResolutionLabel].filter(Boolean).join(' - ')),
      width: timelineResolution.width,
      height: timelineResolution.height,
      fps: Number(yoloVideoFps) || null,
      color: '#3b82f6',
    })
    if (!timelineResult.ok) {
      setFormError(timelineResult.message)
      return timelineResult
    }

    const variantByShotKey = new Map()
    for (const variant of variantsForAssembly || []) {
      const key = `${variant?.sceneId || ''}|${variant?.shotId || ''}`
      if (key !== '|' && !variantByShotKey.has(key)) variantByShotKey.set(key, variant)
    }

    const latestVideoAssetByKey = new Map()
    for (const asset of assets || []) {
      if (asset?.type !== 'video') continue
      if (asset?.yolo?.mode !== 'music' || asset?.yolo?.stage !== 'video') continue
      const keys = [asset?.yolo?.key, asset?.yolo?.variantKey].filter(Boolean)
      if (keys.length === 0) continue
      const assetTime = new Date(asset.createdAt || 0).getTime()
      for (const key of keys) {
        const existing = latestVideoAssetByKey.get(key)
        const existingTime = existing ? new Date(existing.createdAt || 0).getTime() : -1
        if (!existing || assetTime >= existingTime) latestVideoAssetByKey.set(key, asset)
      }
    }

    const fps = Number(useTimelineStore.getState().timelineFps) || Number(timelineFps) || Number(yoloVideoFps) || 24
    const minClipDuration = 1 / Math.max(1, fps)
    const groups = new Map()
    const missingRows = []
    let scannedShots = 0

    for (const scene of planForAssembly) {
      for (const shot of scene?.shots || []) {
        scannedShots += 1
        const variant = variantByShotKey.get(`${scene?.id || ''}|${shot?.id || ''}`) || null
        const videoAsset = variant?.key ? latestVideoAssetByKey.get(variant.key) || null : null
        if (!variant || !videoAsset) {
          missingRows.push({ scene, shot, variant })
          continue
        }

        const coverage = variant.coverage && typeof variant.coverage === 'object'
          ? variant.coverage
          : {
            type: String(shot?.coverageType || scene?.coverageType || '').trim(),
            label: String(shot?.coverageLabel || scene?.coverageLabel || '').trim(),
          }
        const coverageLabel = getMusicVideoTimelineCoverageLabel(coverage, scene?.label || shot?.scriptShotLabel || '')
        const coverageKey = normalizeMusicVideoCoverageTrackKey(`${coverage.type || ''}-${coverageLabel}`)
        const trackName = getMusicVideoTimelineTrackName({ ...coverage, label: coverageLabel })
        const startTime = Math.max(0, Number(shot?.audioStart ?? 0) || 0)
        const requestedDuration = Number(shot?.length ?? shot?.durationSeconds ?? variant?.durationSeconds ?? 0) || 0
        const sourceDuration = Number(videoAsset?.settings?.duration ?? videoAsset?.duration ?? requestedDuration)
        const safeDuration = Math.max(
          minClipDuration,
          Number.isFinite(sourceDuration) && sourceDuration > 0
            ? Math.min(requestedDuration || sourceDuration, sourceDuration)
            : (requestedDuration || 5)
        )

        if (!groups.has(coverageKey)) {
          groups.set(coverageKey, {
            key: coverageKey,
            coverage,
            label: coverageLabel,
            trackName,
            rows: [],
          })
        }
        groups.get(coverageKey).rows.push({
          scene,
          shot,
          variant,
          asset: videoAsset,
          startTime,
          duration: safeDuration,
          coverage,
          coverageLabel,
        })
      }
    }

    const readyClipCount = Array.from(groups.values()).reduce((sum, group) => sum + group.rows.length, 0)
    if (readyClipCount === 0) {
      return {
        ok: false,
        message: scannedShots > 0
          ? 'No ready music-video clips found yet. Generate at least one video first.'
          : 'No parsed music-video shots found yet.',
        missingCount: missingRows.length,
      }
    }

    const timelineState = useTimelineStore.getState()
    const projectAssetById = new Map((assets || []).filter((asset) => asset?.id).map((asset) => [asset.id, asset]))
    const getMusicVideoClipAssemblyKey = (clip) => {
      const assembly = clip?.metadata?.musicVideoAssembly || null
      const asset = clip?.assetId ? projectAssetById.get(clip.assetId) : null
      const yolo = asset?.yolo || asset?.settings?.yolo || null
      const variantKey = assembly?.variantKey || yolo?.variantKey || yolo?.key || ''
      if (variantKey) return 'variant:' + variantKey
      const sceneId = assembly?.sceneId || yolo?.sceneId || ''
      const shotId = assembly?.shotId || yolo?.shotId || ''
      if (sceneId || shotId) return 'shot:' + sceneId + '|' + shotId
      const assetId = assembly?.assetId || clip?.assetId || ''
      return assetId ? 'asset:' + assetId : ''
    }
    const existingVideoAssemblyKeys = new Set(
      (timelineState.clips || [])
        .filter((clip) => {
          if (clip?.type !== 'video') return false
          const assembly = clip?.metadata?.musicVideoAssembly || null
          if (assembly?.mode === MUSIC_VIDEO_TIMELINE_ASSEMBLY_MODE && assembly?.kind === 'video') return true
          const asset = clip?.assetId ? projectAssetById.get(clip.assetId) : null
          const yolo = asset?.yolo || asset?.settings?.yolo || null
          return yolo?.mode === 'music' && yolo?.stage === 'video'
        })
        .map(getMusicVideoClipAssemblyKey)
        .filter(Boolean)
    )
    const initialExistingVideoAssemblyCount = existingVideoAssemblyKeys.size
    const existingSongAudio = (timelineState.clips || []).some((clip) => (
      clip?.metadata?.musicVideoAssembly?.mode === MUSIC_VIDEO_TIMELINE_ASSEMBLY_MODE
      && clip?.metadata?.musicVideoAssembly?.kind === 'song-audio'
    ))
    timelineState.saveToHistory?.()

    const assembledAt = new Date().toISOString()
    const createdTrackIds = new Set()
    const getOrCreateTrack = (type, name, options = {}) => {
      let track = useTimelineStore.getState().tracks.find((candidate) => (
        candidate?.type === type && candidate?.name === name
      ))
      if (!track) {
        track = timelineAddTrack(type, { ...options, name })
        if (track?.id) createdTrackIds.add(track.id)
      }
      return track
    }

    let insertedVideoClips = 0
    for (const group of groups.values()) {
      const track = getOrCreateTrack('video', group.trackName)
      if (!track) continue
      for (const row of group.rows) {
        const rowAssemblyKey = row.variant?.key
          ? 'variant:' + row.variant.key
          : (row.scene?.id || row.shot?.id
            ? 'shot:' + (row.scene?.id || '') + '|' + (row.shot?.id || '')
            : (row.asset?.id ? 'asset:' + row.asset.id : ''))
        if (rowAssemblyKey && existingVideoAssemblyKeys.has(rowAssemblyKey)) continue
        const shotType = row.shot?.musicShotType || row.variant?.musicShotType || row.asset?.yolo?.shotType || ''
        const shotTypeOption = getMusicVideoShotTypeOption(shotType)
        const syncLock = shotTypeOption?.needsVocalAlignment ? {
          source: 'music-video',
          reason: 'song-sync',
          startTime: row.startTime,
          audioStart: row.startTime,
          duration: row.duration,
          length: row.duration,
          shotType,
          sceneId: row.scene?.id || '',
          shotId: row.shot?.id || '',
          variantKey: row.variant?.key || row.asset?.yolo?.variantKey || '',
        } : null
        const clip = timelineAddClip(track.id, row.asset, row.startTime, fps, {
          duration: row.duration,
          saveHistory: false,
          selectAfterAdd: false,
          resolveOverlaps: false,
          ...(syncLock ? { syncLock } : {}),
          metadata: {
            musicVideoAssembly: {
              mode: MUSIC_VIDEO_TIMELINE_ASSEMBLY_MODE,
              kind: 'video',
              assembledAt,
              coverageType: String(row.coverage?.type || ''),
              coverageLabel: row.coverageLabel,
              sceneId: row.scene?.id || '',
              shotId: row.shot?.id || '',
              variantKey: row.variant?.key || '',
              assetId: row.asset?.id || '',
              audioStart: row.startTime,
              length: row.duration,
            },
          },
        })
        if (clip) {
          insertedVideoClips += 1
          if (rowAssemblyKey) existingVideoAssemblyKeys.add(rowAssemblyKey)
        }
      }
    }

    let insertedAudioClips = 0
    if (yoloMusicAudioAsset && !existingSongAudio) {
      const audioTrack = getOrCreateTrack('audio', 'MV - Song', { channels: 'stereo' })
      const audioDuration = Number(yoloMusicSongDurationSeconds || yoloMusicAudioAsset?.settings?.duration || yoloMusicAudioAsset?.duration || 0) || undefined
      if (audioTrack) {
        const clip = timelineAddClip(audioTrack.id, yoloMusicAudioAsset, 0, fps, {
          duration: audioDuration,
          saveHistory: false,
          selectAfterAdd: false,
          resolveOverlaps: false,
          metadata: {
            musicVideoAssembly: {
              mode: MUSIC_VIDEO_TIMELINE_ASSEMBLY_MODE,
              kind: 'song-audio',
              assembledAt,
              assetId: yoloMusicAudioAsset.id,
              audioStart: 0,
              length: audioDuration || null,
            },
          },
        })
        if (clip) insertedAudioClips += 1
      }
    }

    const message = [
      `Assembled ${insertedVideoClips} video clip${insertedVideoClips === 1 ? '' : 's'}`,
      insertedAudioClips > 0 ? 'song audio' : '',
      `in "${timelineResult.timelineName}"`,
      `on ${groups.size} coverage track${groups.size === 1 ? '' : 's'}`,
      initialExistingVideoAssemblyCount > 0 ? `${initialExistingVideoAssemblyCount} existing clip${initialExistingVideoAssemblyCount === 1 ? '' : 's'} kept` : '',
      missingRows.length > 0 ? `${missingRows.length} missing/failed shot${missingRows.length === 1 ? '' : 's'} skipped` : '',
    ].filter(Boolean).join(' · ')

    setFormError(null)
    addComfyLog('status', `${message}.`)
    if (createdTrackIds.size > 0) {
      addComfyLog('status', `Created ${createdTrackIds.size} music-video timeline track${createdTrackIds.size === 1 ? '' : 's'}.`)
    }
    return {
      ok: true,
      message,
      insertedVideoClips,
      insertedAudioClips,
      missingCount: missingRows.length,
      replacedCount: 0,
      keptExistingClipCount: initialExistingVideoAssemblyCount,
      timelineName: timelineResult.timelineName,
      trackCount: groups.size,
    }
  }, [
    addComfyLog,
    assets,
    isYoloMusicMode,
    resolution.height,
    resolution.width,
    setFormError,
    timelineAddClip,
    timelineAddTrack,
    timelineFps,
    yoloActivePlan,
    yoloActivePlanIsStale,
    yoloMusicActiveAltScript,
    yoloMusicActiveScriptId,
    yoloMusicAudioAsset,
    yoloMusicScript,
    yoloMusicSongDurationSeconds,
    yoloQueueVariants,
    yoloVideoFps,
  ])

  const handleAssembleShortFilmTimeline = useCallback(async (payload = {}) => {
    if (!timelineAddClip || !timelineAddTrack) {
      return { ok: false, message: 'Timeline tools are not ready yet.' }
    }

    const title = String(payload?.title || 'Short Film').trim() || 'Short Film'
    const shotPlan = Array.isArray(payload?.shotPlan) ? payload.shotPlan : []
    const characters = Array.isArray(payload?.characters) ? payload.characters : []
    const dialogueLines = Array.isArray(payload?.dialogueLines) ? payload.dialogueLines : []
    if (shotPlan.length === 0) {
      return { ok: false, message: 'Generate a shot plan before assembling the timeline.' }
    }

    const timelineResolution = {
      width: Number(payload?.resolution?.width || resolution.width) || null,
      height: Number(payload?.resolution?.height || resolution.height) || null,
    }
    const timelineResolutionLabel = timelineResolution.width && timelineResolution.height
      ? `${timelineResolution.width}x${timelineResolution.height}`
      : ''
    const requestedFps = Number(payload?.fps || yoloVideoFps) || null

    const timelineResult = await ensureGeneratedEditTimeline({
      name: buildGeneratedEditTimelineName('Short Film', [title, timelineResolutionLabel].filter(Boolean).join(' - ')),
      width: timelineResolution.width,
      height: timelineResolution.height,
      fps: requestedFps,
      color: '#a855f7',
    })
    if (!timelineResult.ok) {
      setFormError(timelineResult.message)
      return timelineResult
    }

    // Correlate finished assets to shots/dialogue via the shortFilm.* metadata,
    // keeping the most recent asset per key (same "latest by createdAt" idiom the
    // ad/music assemblers use).
    const titleMatches = (meta) => !meta?.title || meta.title === title
    const latestVideoByShotId = new Map()
    const latestVoiceByDialogueId = new Map()
    for (const asset of assets || []) {
      const meta = asset?.shortFilm
      if (!meta || !titleMatches(meta)) continue
      const assetTime = new Date(asset.createdAt || 0).getTime()
      if (asset.type === 'video' && meta.kind === 'shot-video' && meta.shotId) {
        const key = String(meta.shotId)
        const prev = latestVideoByShotId.get(key)
        if (!prev || assetTime >= new Date(prev.createdAt || 0).getTime()) latestVideoByShotId.set(key, asset)
      } else if (asset.type === 'audio' && meta.kind === 'dialogue-voice' && meta.dialogueId) {
        const key = String(meta.dialogueId)
        const prev = latestVoiceByDialogueId.get(key)
        if (!prev || assetTime >= new Date(prev.createdAt || 0).getTime()) latestVoiceByDialogueId.set(key, asset)
      }
    }

    const characterBySlug = new Map(characters.map((c) => [String(c?.slug || ''), c]))
    const dialogueById = new Map(dialogueLines.map((line) => [String(line?.id || ''), line]))

    const fps = Number(useTimelineStore.getState().timelineFps) || Number(timelineFps) || requestedFps || 24
    const minClipDuration = 1 / Math.max(1, fps)

    // Lay shots end-to-end on the picture track in plan order; leave a gap for any
    // shot whose video is not ready yet so the surrounding timing stays intact.
    const rows = []
    const missingShots = []
    let cursor = 0
    for (const shot of shotPlan) {
      const shotId = String(shot?.id || '')
      const requestedDuration = Math.max(0.5, Number(shot?.duration ?? 0) || 4)
      const videoAsset = shotId ? latestVideoByShotId.get(shotId) || null : null
      if (!videoAsset) {
        missingShots.push(shot)
        cursor += requestedDuration
        continue
      }
      const sourceDuration = Number(videoAsset?.settings?.duration ?? videoAsset?.duration ?? requestedDuration)
      const safeDuration = Math.max(
        minClipDuration,
        Number.isFinite(sourceDuration) && sourceDuration > 0
          ? Math.min(requestedDuration || sourceDuration, sourceDuration)
          : requestedDuration
      )
      rows.push({ shot, shotId, asset: videoAsset, startTime: cursor, duration: safeDuration })
      cursor += safeDuration
    }

    if (rows.length === 0) {
      const message = 'No ready short-film shot videos found yet. Generate videos first, then assemble the timeline.'
      setFormError(message)
      return { ok: false, message, missingCount: missingShots.length }
    }

    // Idempotent re-assembly: drop clips (and their transitions) from a prior
    // short-film assembly before re-inserting (mirrors handleAssembleAdTimeline).
    const timelineState = useTimelineStore.getState()
    const previousAssemblyClipIds = (timelineState.clips || [])
      .filter((clip) => clip?.metadata?.shortFilmTimelineAssembly?.mode === SHORT_FILM_TIMELINE_ASSEMBLY_MODE)
      .map((clip) => clip.id)
    const previousAssemblyClipIdSet = new Set(previousAssemblyClipIds)
    timelineState.saveToHistory?.()
    if (previousAssemblyClipIds.length > 0) {
      useTimelineStore.setState((state) => {
        const nextTransitions = (state.transitions || []).filter((transition) => (
          !previousAssemblyClipIdSet.has(transition.clipId)
          && !previousAssemblyClipIdSet.has(transition.clipAId)
          && !previousAssemblyClipIdSet.has(transition.clipBId)
        ))
        const selectedTransitionStillExists = nextTransitions.some((transition) => transition.id === state.selectedTransitionId)
        return {
          clips: state.clips.filter((clip) => !previousAssemblyClipIdSet.has(clip.id)),
          transitions: nextTransitions,
          selectedClipIds: state.selectedClipIds.filter((clipId) => !previousAssemblyClipIdSet.has(clipId)),
          selectedTransitionId: selectedTransitionStillExists ? state.selectedTransitionId : null,
        }
      })
    }

    const assembledAt = new Date().toISOString()
    const createdTrackIds = new Set()
    const getOrCreateTrack = (type, name, trackOptions = {}) => {
      let track = useTimelineStore.getState().tracks.find((candidate) => (
        candidate?.type === type && candidate?.name === name
      ))
      if (!track) {
        track = timelineAddTrack(type, { ...trackOptions, name })
        if (track?.id) createdTrackIds.add(track.id)
      }
      return track
    }

    const stampMeta = (kind, extra = {}) => ({
      shortFilmTimelineAssembly: {
        mode: SHORT_FILM_TIMELINE_ASSEMBLY_MODE,
        kind,
        assembledAt,
        title,
        ...extra,
      },
    })

    const pictureTrack = getOrCreateTrack('video', SHORT_FILM_PICTURE_TRACK_NAME)
    if (!pictureTrack) {
      const message = 'Could not create the short-film picture track on the timeline.'
      setFormError(message)
      return { ok: false, message }
    }

    let insertedVideoClips = 0
    let insertedVoiceClips = 0
    // Picture clips whose baked audio we mute because a clean standalone voice
    // clip is taking over the dialogue on a VO track (prevents doubled/echoed audio).
    const mutedPictureClipIds = []
    for (const row of rows) {
      const dialogue = row.shot?.dialogueId ? dialogueById.get(String(row.shot.dialogueId)) : null
      const voiceAsset = row.shot?.dialogueId ? latestVoiceByDialogueId.get(String(row.shot.dialogueId)) || null : null
      const linkGroupId = voiceAsset
        ? `link-short-film-${row.asset?.id || 'asset'}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        : undefined

      const clip = timelineAddClip(pictureTrack.id, row.asset, row.startTime, fps, {
        duration: row.duration,
        saveHistory: false,
        selectAfterAdd: false,
        resolveOverlaps: false,
        ...(linkGroupId ? { linkGroupId } : {}),
        metadata: stampMeta('video', {
          shotId: row.shotId,
          assetId: row.asset?.id || '',
          startTime: row.startTime,
          length: row.duration,
        }),
      })
      if (!clip) continue
      insertedVideoClips += 1

      if (voiceAsset) {
        // Place the clean TTS voice clip on a per-character (or narration) audio track,
        // linked to the picture clip so they move together. The picture clip's own
        // (baked/generated) audio is muted below so the VO track is the single source.
        const isNarration = Boolean(dialogue?.isNarration) || String(dialogue?.slug || '') === 'narrator'
        const speakerName = characterBySlug.get(String(dialogue?.slug || ''))?.name || dialogue?.speaker || 'Voice'
        const voTrackName = isNarration ? SHORT_FILM_NARRATION_TRACK_NAME : getShortFilmVoTrackName(speakerName)
        const voTrack = getOrCreateTrack('audio', voTrackName, { channels: 'stereo' })
        if (voTrack) {
          const voDuration = Number(voiceAsset?.settings?.duration ?? voiceAsset?.duration ?? row.duration) || row.duration
          const voClip = timelineAddClip(voTrack.id, voiceAsset, clip.startTime, fps, {
            duration: voDuration,
            saveHistory: false,
            selectAfterAdd: false,
            resolveOverlaps: false,
            linkGroupId,
            metadata: stampMeta(isNarration ? 'narration-audio' : 'dialogue-audio', {
              shotId: row.shotId,
              dialogueId: String(row.shot?.dialogueId || ''),
              assetId: voiceAsset?.id || '',
              startTime: clip.startTime,
              length: voDuration,
            }),
          })
          if (voClip) {
            insertedVoiceClips += 1
            mutedPictureClipIds.push(clip.id)
          }
        }
      }
    }

    // Mute the baked audio on picture clips that were handed a dedicated VO clip.
    if (mutedPictureClipIds.length > 0) {
      const mutedSet = new Set(mutedPictureClipIds)
      useTimelineStore.setState((state) => ({
        clips: state.clips.map((clip) => (
          mutedSet.has(clip.id) ? { ...clip, audioEnabled: false } : clip
        )),
      }))
    }

    // Empty SFX / room-tone scaffold track so the editor has a labeled place for it.
    getOrCreateTrack('audio', SHORT_FILM_SFX_TRACK_NAME, { channels: 'stereo' })

    const message = [
      `Assembled ${insertedVideoClips} short-film shot${insertedVideoClips === 1 ? '' : 's'}`,
      insertedVoiceClips > 0 ? `${insertedVoiceClips} voice-over clip${insertedVoiceClips === 1 ? '' : 's'}` : '',
      `in "${timelineResult.timelineName}"`,
      missingShots.length > 0 ? `${missingShots.length} shot${missingShots.length === 1 ? '' : 's'} without video skipped` : '',
    ].filter(Boolean).join(' · ')

    setFormError(null)
    addComfyLog('status', `${message}.`)
    if (createdTrackIds.size > 0) {
      addComfyLog('status', `Created ${createdTrackIds.size} short-film timeline track${createdTrackIds.size === 1 ? '' : 's'}.`)
    }
    return {
      ok: true,
      message,
      insertedVideoClips,
      insertedVoiceClips,
      missingCount: missingShots.length,
      replacedCount: previousAssemblyClipIds.length,
      timelineName: timelineResult.timelineName,
    }
  }, [
    addComfyLog,
    assets,
    resolution.height,
    resolution.width,
    setFormError,
    timelineAddClip,
    timelineAddTrack,
    timelineFps,
    yoloVideoFps,
  ])

  // Expose the short-film pipeline imperatively through the director bridge so
  // agent surfaces can drive it without the wizard UI. The ref is refreshed every
  // render so the bridge always sees the latest handler closures.
  const shortFilmHandlersRef = useRef({})
  shortFilmHandlersRef.current = {
    queueVoices: handleQueueShortFilmVoices,
    queueKeyframes: handleQueueShortFilmKeyframes,
    queueVideos: handleQueueShortFilmVideos,
    queueCharacterImage: handleQueueShortFilmCharacterImage,
    queueLocationImage: handleQueueShortFilmLocationImage,
    queueStorySuggest: handleQueueShortFilmStorySuggest,
    queueScript: handleQueueShortFilmScript,
    assembleTimeline: handleAssembleShortFilmTimeline,
  }
  useEffect(() => registerShortFilmHandlers(shortFilmHandlersRef), [])

  const handleMusicStyleCardApply = useCallback((notes) => {
    const snippet = String(notes || '').trim()
    if (!snippet) return
    setYoloMusicStyleNotes((current) => {
      const existing = String(current || '').trim()
      if (!existing) return snippet
      if (existing.includes(snippet)) return existing
      return `${existing}\n${snippet}`
    })
  }, [])

  const handleMusicAltScriptDelete = useCallback((slotId) => {
    const target = yoloMusicAltScripts.find((entry) => entry.id === slotId)
    if (!target) return
    const hasContent = Boolean(String(target.script || '').trim())
    // Only prompt for confirmation when the user would lose pasted work.
    // Empty slots delete silently since they were likely created by an
    // accidental click and are costless to recreate.
    if (hasContent && !window.confirm(`Delete "${target.label}"? This cannot be undone.`)) {
      return
    }
    setYoloMusicAltScripts((prev) => prev.filter((entry) => entry.id !== slotId))
    setYoloMusicActiveScriptId((currentId) => (currentId === slotId ? null : currentId))
  }, [yoloMusicAltScripts])

  const queueYoloStoryboardVariants = useCallback(async (variants, options = {}) => {
    const {
      allowExistingDoneKeys = false,
      skipConfirm = false,
      skipMixedWorkflowConfirm = false,
      sourceLabel = `${DIRECTOR_MODE_BETA_LABEL} ${yoloModeLabel.toLowerCase()} keyframe pass`,
      productAssetIdOverride = undefined,
      modelAssetIdOverride = undefined,
      resolutionOverride = null,
      storyboardWorkflowIdOverride = '',
      storyboardReferenceAssetIdsOverride = [],
    } = options

    const effectiveStoryboardWorkflowId = String(storyboardWorkflowIdOverride || yoloStoryboardWorkflowId || '').trim()
    const normalizedStoryboardReferenceAssetIds = Array.from(new Set(
      (Array.isArray(storyboardReferenceAssetIdsOverride) ? storyboardReferenceAssetIdsOverride : [])
        .map((assetId) => String(assetId || '').trim())
        .filter(Boolean)
    ))
    if (!Array.isArray(variants) || variants.length === 0) {
      setFormError('No queueable shots. Build a plan first.')
      return 0
    }

    const existingKeys = getExistingYoloStageKeys('storyboard')
    const activeStoryboardKeys = new Set(
      generationQueue
        .filter((job) => (
          job?.yolo?.stage === 'storyboard' &&
          NON_TERMINAL_JOB_STATUSES.includes(job.status) &&
          job?.yolo?.key
        ))
        .map((job) => job.yolo.key)
    )
    const variantsToQueue = variants.filter((variant) => {
      if (!variant?.key) return false
      if (activeStoryboardKeys.has(variant.key)) return false
      if (!allowExistingDoneKeys && existingKeys.has(variant.key)) return false
      return true
    })

    if (variantsToQueue.length === 0) {
      setFormError(
        allowExistingDoneKeys
          ? 'Selected shot is already queued/running. Wait for it to finish, then try again.'
          : 'All selected keyframe variants are already in this queue/run.'
      )
      return 0
    }

    const extractNumericId = (value, fallback = 1) => {
      const match = String(value || '').match(/\d+/)
      const parsed = match ? Number(match[0]) : fallback
      return Number.isFinite(parsed) ? parsed : fallback
    }
    const usesModelProductStoryboardWorkflow = effectiveStoryboardWorkflowId === 'image-edit-model-product'
    const usesGptImage2UgcStoryboardWorkflow = effectiveStoryboardWorkflowId === GPT_IMAGE_2_UGC_KEYFRAME_WORKFLOW_ID
    const usesCustomAdStoryboardWorkflow = !isYoloMusicMode && effectiveStoryboardWorkflowId === CUSTOM_AD_KEYFRAME_WORKFLOW_ID
    const usesQwenMusicStoryboardWorkflow = isYoloMusicMode && effectiveStoryboardWorkflowId === 'image-edit'
    const usesCustomMusicStoryboardWorkflow = isYoloMusicMode && effectiveStoryboardWorkflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
    const usesCustomStoryboardWorkflow = usesCustomMusicStoryboardWorkflow || usesCustomAdStoryboardWorkflow
    const customMusicRequiresInputImage = usesCustomMusicStoryboardWorkflow
      && Boolean(yoloMusicCustomKeyframeValidation?.endpoints?.inputImage)
    const usesReferenceMusicStoryboardWorkflow = usesQwenMusicStoryboardWorkflow || customMusicRequiresInputImage
    const usesOptionalReferenceMusicStoryboardWorkflow = usesQwenMusicStoryboardWorkflow || usesCustomMusicStoryboardWorkflow
    const musicImageAssetById = new Map(
      (assets || [])
        .filter((asset) => asset?.type === 'image')
        .map((asset) => [asset.id, asset])
    )
    const findExistingMusicImageAssetId = (ids = []) => {
      for (const assetId of ids) {
        if (assetId && musicImageAssetById.has(assetId)) return assetId
      }
      return null
    }
    const defaultMusicReferenceAssetId = findExistingMusicImageAssetId([
      ...yoloMusicResolvedCast.map((entry) => entry?.assetId),
      yoloMusicArtistAsset?.id,
    ])
    const getMusicVariantShotTypeOption = (variant) => {
      const rawShotType = String(variant?.musicShotType || variant?.shotType || '').trim()
      const resolvedShotType = resolveMusicVideoShotTypeFromText(rawShotType)
      if (resolvedShotType) return getMusicVideoShotTypeOption(resolvedShotType)
      const coverageText = [
        variant?.coverage?.type,
        variant?.coverage?.label,
      ].filter(Boolean).join(' ')
      if (/\b(?:b[_\s-]?roll|cutaway|environment|detail|insert)\b/i.test(coverageText)) {
        return getMusicVideoShotTypeOption('b_roll')
      }
      // Legacy persisted plans may not have musicShotType; preserve their old
      // performance-oriented behavior instead of silently dropping references.
      return getMusicVideoShotTypeOption('performance')
    }
    const shouldUseDefaultMusicPerformerReference = (variant) => (
      Boolean(getMusicVariantShotTypeOption(variant)?.needsVocalAlignment)
    )
    const resolveQwenMusicStoryboardReferences = (variant) => {
      const resolvedArtistAssetIds = Array.isArray(variant?.resolvedArtistAssetIds)
        ? variant.resolvedArtistAssetIds.filter(Boolean)
        : []
      const primaryAssetId = findExistingMusicImageAssetId([
        ...resolvedArtistAssetIds,
        ...(shouldUseDefaultMusicPerformerReference(variant) ? [defaultMusicReferenceAssetId] : []),
      ])
      const secondaryAssetId = findExistingMusicImageAssetId(
        resolvedArtistAssetIds.filter((assetId) => assetId !== primaryAssetId)
      )
      return { primaryAssetId, secondaryAssetId }
    }
    let variantsForJobs = variantsToQueue
    const usesCustomBrollFallback = isYoloMusicMode
      && String(yoloMusicBrollFallbackWorkflowId || '').trim() === CUSTOM_MUSIC_BROLL_FALLBACK_WORKFLOW_ID
    const fallbackWorkflowId = usesCustomBrollFallback ? CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID : 'z-image-turbo'
    const fallbackSlotName = String(yoloMusicBrollFallbackWorkflow?.name || '').trim() || 'Custom b-roll fallback workflow'
    const fallbackWorkflowName = usesCustomBrollFallback ? fallbackSlotName : 'local Z-Image Turbo'
    const fallbackVariantKeys = new Set()
    let skippedPerformerReferenceCount = 0
    let skippedFallbackUnavailableCount = 0
    let fallbackUnavailableMessage = ''
    if (usesReferenceMusicStoryboardWorkflow) {
      const missingReferenceVariants = variantsToQueue.filter((variant) => (
        !resolveQwenMusicStoryboardReferences(variant).primaryAssetId
      ))
      if (missingReferenceVariants.length > 0) {
        const missingPerformerReferenceKeys = new Set()
        for (const variant of missingReferenceVariants) {
          if (shouldUseDefaultMusicPerformerReference(variant)) {
            missingPerformerReferenceKeys.add(variant.key)
          } else {
            fallbackVariantKeys.add(variant.key)
          }
        }
        skippedPerformerReferenceCount = missingPerformerReferenceKeys.size
        variantsForJobs = variantsToQueue.filter((variant) => !missingPerformerReferenceKeys.has(variant.key))
      }
    }
    if (fallbackVariantKeys.size > 0) {
      let fallbackOk = true
      if (usesCustomBrollFallback) {
        fallbackOk = Boolean(yoloMusicBrollFallbackValidation?.ok)
        if (!fallbackOk) {
          fallbackUnavailableMessage = yoloMusicBrollFallbackValidation?.message || 'The custom b-roll fallback workflow is not ready.'
        }
      } else {
        fallbackOk = await validateDependenciesForQueue(
          [fallbackWorkflowId],
          `${sourceLabel} prompt-only b-roll fallback`
        )
      }
      if (!fallbackOk) {
        skippedFallbackUnavailableCount = fallbackVariantKeys.size
        variantsForJobs = variantsForJobs.filter((variant) => !fallbackVariantKeys.has(variant.key))
        fallbackVariantKeys.clear()
      }
    }
    if (variantsForJobs.length === 0) {
      const selectedWorkflowName = usesCustomMusicStoryboardWorkflow
        ? (yoloMusicCustomKeyframeWorkflow?.name || 'Custom keyframe workflow')
        : (getWorkflowDisplayLabel(effectiveStoryboardWorkflowId) || effectiveStoryboardWorkflowId)
      setFormError(
        skippedFallbackUnavailableCount > 0
          ? (usesCustomBrollFallback
              ? `${selectedWorkflowName} keyframes need an input image, and the ${fallbackWorkflowName} b-roll fallback is not ready: ${fallbackUnavailableMessage}`
              : `${selectedWorkflowName} keyframes need an input image, and the local Z-Image Turbo prompt-only b-roll fallback is not available. Check its Workflow Setup requirements.`)
          : `${selectedWorkflowName} keyframes need an input image. No queueable shots have a usable cast/reference image.`
      )
      return 0
    }
    let confirmed = true
    if (fallbackVariantKeys.size > 0 && !skipMixedWorkflowConfirm) {
      const selectedWorkflowName = usesCustomMusicStoryboardWorkflow
        ? (yoloMusicCustomKeyframeWorkflow?.name || 'Custom keyframe workflow')
        : (getWorkflowDisplayLabel(effectiveStoryboardWorkflowId) || effectiveStoryboardWorkflowId)
      const selectedWorkflowCount = variantsForJobs.length - fallbackVariantKeys.size
      confirmed = await requestConfirm({
        title: 'Mixed keyframe workflows',
        message: [
          `${selectedWorkflowCount} keyframe${selectedWorkflowCount === 1 ? '' : 's'} will use ${selectedWorkflowName}.`,
          `${fallbackVariantKeys.size} reference-free b-roll keyframe${fallbackVariantKeys.size === 1 ? '' : 's'} will use ${fallbackWorkflowName} because ${selectedWorkflowName} needs an input image.`,
          skippedPerformerReferenceCount > 0
            ? `${skippedPerformerReferenceCount} performer shot${skippedPerformerReferenceCount === 1 ? '' : 's'} without a cast/reference image will be skipped.`
            : '',
        ].filter(Boolean).join('\n\n'),
        confirmLabel: 'Queue keyframes',
        cancelLabel: 'Cancel',
        tone: 'primary',
      })
    } else if (!skipConfirm) {
      confirmed = await confirmLargeQueueBatch(variantsForJobs.length, 'keyframe')
    }
    if (!confirmed) {
      setFormError('Queue cancelled')
      return 0
    }
    if (usesGptImage2UgcStoryboardWorkflow && normalizedStoryboardReferenceAssetIds.length === 0) {
      setFormError('GPT Image 2 UGC keyframes need at least one creator, product, or environment reference image.')
      return 0
    }
    const effectiveAdProductAsset = productAssetIdOverride !== undefined
      ? (assets.find((asset) => asset?.id === productAssetIdOverride) || null)
      : yoloAdProductAsset
    const effectiveAdModelAsset = modelAssetIdOverride !== undefined
      ? (assets.find((asset) => asset?.id === modelAssetIdOverride) || null)
      : yoloAdModelAsset
    const adStoryboardInputAsset = usesModelProductStoryboardWorkflow || usesCustomAdStoryboardWorkflow
      ? (effectiveAdModelAsset || effectiveAdProductAsset || null)
      : null
    const storyboardResolution = {
      width: Number(resolutionOverride?.width) || effectiveImageResolution.width,
      height: Number(resolutionOverride?.height) || effectiveImageResolution.height,
    }
    const jobs = variantsForJobs.map((variant, index) => {
      const sceneNum = extractNumericId(variant.sceneId, index + 1)
      const shotNum = extractNumericId(variant.shotId, 1)
      const angleNum = extractNumericId(variant.angle, 1)
      const takeNum = extractNumericId(variant.take, 1)
      // Keep consistency behavior, but ensure each take gets a distinct seed.
      const strictSeed = Number(seed) + (sceneNum * 1000) + (shotNum * 10) + takeNum
      const mediumSeed = Number(seed) + (sceneNum * 100000) + (shotNum * 1000) + (angleNum * 100) + (takeNum * 10)
      const softSeed = Number(seed) + index + 1
      const storyboardSeed = (
        yoloAdConsistency === 'strict'
          ? strictSeed
          : yoloAdConsistency === 'medium'
            ? mediumSeed
            : softSeed
      )
      const usesPromptOnlyFallback = fallbackVariantKeys.has(variant.key)
      const jobWorkflowId = usesPromptOnlyFallback ? fallbackWorkflowId : effectiveStoryboardWorkflowId
      const variantUsesReferenceMusicWorkflow = usesOptionalReferenceMusicStoryboardWorkflow && !usesPromptOnlyFallback
      const qwenMusicReferences = variantUsesReferenceMusicWorkflow
        ? resolveQwenMusicStoryboardReferences(variant)
        : { primaryAssetId: null, secondaryAssetId: null }
      const shouldUseDefaultMusicReference = shouldUseDefaultMusicPerformerReference(variant)
      const usesNanoBananaMusicOverride = isYoloMusicMode &&
        usesReferenceSlotKeyframeWorkflow(jobWorkflowId) &&
        Boolean(variant?.nanoBananaReferenceOverride?.enabled)
      const nanoBananaOverrideAssetIds = usesNanoBananaMusicOverride
        ? (Array.isArray(variant?.nanoBananaReferenceOverride?.assetIds)
            ? variant.nanoBananaReferenceOverride.assetIds.filter((assetId) => musicImageAssetById.has(assetId)).slice(0, 2)
            : [])
        : []
      const musicReferenceAssetId1 = isYoloMusicMode
        ? (
          variantUsesReferenceMusicWorkflow
            ? qwenMusicReferences.primaryAssetId
            : usesNanoBananaMusicOverride
              ? (nanoBananaOverrideAssetIds[0] || null)
            : (variant.resolvedArtistAssetIds?.[0] || (shouldUseDefaultMusicReference ? yoloMusicArtistAsset?.id : null) || null)
        )
        : null
      const musicReferenceAssetId2 = isYoloMusicMode
        ? (
          variantUsesReferenceMusicWorkflow
            ? qwenMusicReferences.secondaryAssetId
            : usesNanoBananaMusicOverride
              ? (nanoBananaOverrideAssetIds[1] || null)
            : (variant.resolvedArtistAssetIds?.[1] || null)
        )
        : null
      const musicInputAsset = variantUsesReferenceMusicWorkflow && musicReferenceAssetId1
        ? (musicImageAssetById.get(musicReferenceAssetId1) || null)
        : null
      const storyboardInputAsset = usesModelProductStoryboardWorkflow || usesCustomAdStoryboardWorkflow
        ? adStoryboardInputAsset
        : musicInputAsset
      const storyboardReferenceAssetId1 = isYoloMusicMode
        ? (variantUsesReferenceMusicWorkflow ? musicReferenceAssetId2 : musicReferenceAssetId1)
        : (effectiveAdProductAsset?.id || null)
      const storyboardReferenceAssetId2 = isYoloMusicMode
        ? (variantUsesReferenceMusicWorkflow ? null : musicReferenceAssetId2)
        : (effectiveAdModelAsset?.id || null)
      const storyboardAssetFieldIds = usesGptImage2UgcStoryboardWorkflow
        ? normalizedStoryboardReferenceAssetIds.slice(0, 3).reduce((acc, assetId, refIndex) => {
            acc[`referenceImage${refIndex + 1}`] = assetId
            return acc
          }, {})
        : {}
      const storyboardPrompt = usesPromptOnlyFallback
        ? buildPromptOnlyBrollFallbackPrompt(variant)
        : (variant.storyboardPrompt || variant.prompt)
      return createQueuedJob({
        category: 'image',
        workflowId: jobWorkflowId,
        workflowLabel: usesPromptOnlyFallback
          ? `${DIRECTOR_MODE_BETA_LABEL} ${yoloModeLabel} Keyframe (${usesCustomBrollFallback ? `${fallbackSlotName} b-roll fallback` : 'Z-Image Turbo b-roll fallback'})`
          : usesCustomStoryboardWorkflow
          ? `${DIRECTOR_MODE_BETA_LABEL} ${yoloModeLabel} Keyframe (${usesCustomAdStoryboardWorkflow ? (yoloAdCustomKeyframeWorkflow?.name || 'Custom Workflow') : (yoloMusicCustomKeyframeWorkflow?.name || 'Custom Workflow')})`
          : `${DIRECTOR_MODE_BETA_LABEL} ${yoloModeLabel} Keyframe (${effectiveStoryboardWorkflowId})`,
        needsImage: Boolean(storyboardInputAsset),
        inputAssetType: storyboardInputAsset ? 'image' : null,
        prompt: storyboardPrompt,
        seed: storyboardSeed,
        resolution: storyboardResolution,
        inputAssetId: storyboardInputAsset?.id || null,
        inputAssetName: storyboardInputAsset?.name || '',
        inputFromTimelineFrame: false,
        // Music mode routes resolved cast refs from Artist: overrides and
        // lyric [Name] tags. Qwen uses the first cast image as the primary
        // edit input, so only additional cast images go into reference slots.
        // Fallback jobs are prompt-only: variants can carry dangling
        // resolvedArtistAssetIds, so never hand them reference slots.
        referenceAssetId1: usesPromptOnlyFallback ? null : storyboardReferenceAssetId1,
        referenceAssetId2: usesPromptOnlyFallback ? null : storyboardReferenceAssetId2,
        ...(Object.keys(storyboardAssetFieldIds).length > 0 ? { assetFieldIds: storyboardAssetFieldIds } : {}),
        directorLabel: yoloQueueNameLabel,
        customWorkflow: usesPromptOnlyFallback
          ? (usesCustomBrollFallback
              ? {
                  name: fallbackSlotName,
                  jsonText: yoloMusicBrollFallbackWorkflow?.jsonText || '',
                  requiresInputImage: false,
                }
              : null)
          : usesCustomStoryboardWorkflow
          ? {
              name: usesCustomAdStoryboardWorkflow
                ? (yoloAdCustomKeyframeWorkflow?.name || 'Custom Workflow')
                : (yoloMusicCustomKeyframeWorkflow?.name || 'Custom Workflow'),
              jsonText: usesCustomAdStoryboardWorkflow
                ? (yoloAdCustomKeyframeWorkflow?.jsonText || '')
                : (yoloMusicCustomKeyframeWorkflow?.jsonText || ''),
              requiresInputImage: usesCustomMusicStoryboardWorkflow
                ? customMusicRequiresInputImage
                : Boolean(storyboardInputAsset),
            }
          : null,
        yolo: {
          mode: yoloModeKey,
          stage: 'storyboard',
          key: variant.key,
          sceneId: variant.sceneId,
          shotId: variant.shotId,
          angle: variant.angle,
          take: variant.take,
          durationSeconds: variant.durationSeconds,
          adBeat: !isYoloMusicMode ? (variant.adBeat || '') : '',
          productMode: !isYoloMusicMode ? (variant.productMode || '') : '',
          talentMode: !isYoloMusicMode ? (variant.talentMode || '') : '',
          textOverlay: !isYoloMusicMode ? (variant.textOverlay || '') : '',
          endCard: !isYoloMusicMode ? (variant.endCard || '') : '',
          dialogue: !isYoloMusicMode ? (variant.dialogue || '') : '',
          profile: isYoloMusicMode ? yoloMusicQualityProfile : yoloNormalizedAdStoryboardTier,
          profileRuntime: !isYoloMusicMode ? yoloStoryboardProfileRuntime : null,
          referenceConsistency: !isYoloMusicMode ? yoloAdConsistency : null,
          // Origin pass (music mode only). flattenYoloPlanVariants threads this
          // through from the scene; the importer writes it onto the asset so
          // the UI can show a pass badge and future filters can group by pass.
          pass: (isYoloMusicMode && variant?.pass && typeof variant.pass === 'object') ? variant.pass : null,
          coverage: (isYoloMusicMode && variant?.coverage && typeof variant.coverage === 'object') ? variant.coverage : null,
          storyboardWorkflowId: jobWorkflowId,
          requestedStoryboardWorkflowId: usesPromptOnlyFallback ? effectiveStoryboardWorkflowId : null,
          storyboardFallbackReason: usesPromptOnlyFallback ? 'reference-free-broll' : null,
          storyboardFallbackWorkflowName: usesPromptOnlyFallback && usesCustomBrollFallback ? fallbackSlotName : null,
        },
      })
    })

    setGenerationQueue(prev => [...prev, ...jobs])
    setFormError(null)
    addComfyLog('status', `${sourceLabel} queued: ${jobs.length} job${jobs.length === 1 ? '' : 's'}`)
    if (fallbackVariantKeys.size > 0) {
      addComfyLog(
        'warning',
        `${fallbackVariantKeys.size} reference-free b-roll keyframe${fallbackVariantKeys.size === 1 ? '' : 's'} routed to local Z-Image Turbo.`
      )
    }
    if (skippedPerformerReferenceCount > 0) {
      addComfyLog(
        'warning',
        `${skippedPerformerReferenceCount} performer keyframe${skippedPerformerReferenceCount === 1 ? '' : 's'} skipped because no cast/reference image was available.`
      )
    }
    if (skippedFallbackUnavailableCount > 0) {
      addComfyLog(
        'warning',
        usesCustomBrollFallback
          ? `${skippedFallbackUnavailableCount} reference-free b-roll keyframe${skippedFallbackUnavailableCount === 1 ? '' : 's'} skipped because the ${fallbackWorkflowName} fallback is not ready: ${fallbackUnavailableMessage}`
          : `${skippedFallbackUnavailableCount} reference-free b-roll keyframe${skippedFallbackUnavailableCount === 1 ? '' : 's'} skipped because the local Z-Image Turbo fallback is not available.`
      )
    }
    return jobs.length
  }, [
    addComfyLog,
    confirmLargeQueueBatch,
    createQueuedJob,
    generationQueue,
    getExistingYoloStageKeys,
    isYoloMusicMode,
    negativePrompt,
    requestConfirm,
    seed,
    assets,
    validateDependenciesForQueue,
    yoloAdConsistency,
    yoloAdCustomKeyframeWorkflow,
    yoloAdModelAsset,
    yoloAdModelAsset?.id,
    effectiveImageResolution.height,
    effectiveImageResolution.width,
    yoloMusicArtistAsset,
    yoloMusicArtistAsset?.id,
    yoloMusicBrollFallbackValidation,
    yoloMusicBrollFallbackWorkflow,
    yoloMusicBrollFallbackWorkflowId,
    yoloMusicCustomKeyframeWorkflow,
    yoloMusicCustomKeyframeValidation,
    yoloMusicResolvedCast,
    yoloMusicQualityProfile,
    yoloNormalizedAdStoryboardTier,
    yoloAdProductAsset,
    yoloAdProductAsset?.id,
    yoloModeKey,
    yoloModeLabel,
    yoloStoryboardProfileRuntime,
    yoloStoryboardWorkflowId,
    yoloQueueNameLabel,
  ])

  const handleQueueYoloStoryboards = useCallback(async (options = {}) => {
    const {
      planOverride = null,
      skipStaleCheck = false,
      skipConfirm = false,
      sourceLabel = `${DIRECTOR_MODE_BETA_LABEL} ${yoloModeLabel.toLowerCase()} keyframe pass`,
      allowExistingDoneKeys = false,
      productAssetIdOverride = undefined,
      modelAssetIdOverride = undefined,
      resolutionOverride = null,
      storyboardWorkflowIdOverride = '',
      storyboardReferenceAssetIdsOverride = [],
    } = options || {}
    const effectiveStoryboardWorkflowId = String(storyboardWorkflowIdOverride || yoloStoryboardWorkflowId || '').trim()
    const effectiveStoryboardSupportsReferenceAnchors = STORYBOARD_REFERENCE_WORKFLOW_IDS.has(effectiveStoryboardWorkflowId)
    if (!isConnected) {
      setFormError('ComfyUI is not connected yet. Start ComfyUI, then queue keyframes.')
      return 0
    }
    if (yoloActivePlanIsStale && !skipStaleCheck) {
      setFormError('Director plan is out of date. Click Build Plan again to apply the current script, references, and style settings.')
      setDirectorSubTab('plan-script')
      return 0
    }
    const effectiveProductAsset = productAssetIdOverride !== undefined
      ? (assets.find((asset) => asset?.id === productAssetIdOverride) || null)
      : yoloAdProductAsset
    const effectiveModelAsset = modelAssetIdOverride !== undefined
      ? (assets.find((asset) => asset?.id === modelAssetIdOverride) || null)
      : yoloAdModelAsset
    if (
      !isYoloMusicMode &&
      ['image-edit-model-product', 'seedream-5-lite-image-edit'].includes(effectiveStoryboardWorkflowId) &&
      !effectiveModelAsset &&
      !effectiveProductAsset
    ) {
      setFormError('Selected keyframe workflow needs at least a model or product reference image.')
      return 0
    }
    if (
      !isYoloMusicMode &&
      yoloAdHasReferenceAnchors &&
      !effectiveStoryboardSupportsReferenceAnchors
    ) {
      setFormError(`Product/model references are not supported by ${getWorkflowDisplayLabel(effectiveStoryboardWorkflowId)} keyframes.`)
      return 0
    }
    const usesCustomMusicKeyframes = isYoloMusicMode && effectiveStoryboardWorkflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
    const usesCustomAdKeyframes = !isYoloMusicMode && effectiveStoryboardWorkflowId === CUSTOM_AD_KEYFRAME_WORKFLOW_ID
    const usesCustomKeyframes = usesCustomMusicKeyframes || usesCustomAdKeyframes
    const customKeyframeValidation = usesCustomAdKeyframes ? yoloAdCustomKeyframeValidation : yoloMusicCustomKeyframeValidation
    if (usesCustomKeyframes && !customKeyframeValidation.ok) {
      setFormError(customKeyframeValidation.message || 'Load and validate a custom keyframe workflow before queueing.')
      return 0
    }
    if (!usesCustomKeyframes) {
      const depsOk = await validateDependenciesForQueue(
        [effectiveStoryboardWorkflowId],
        sourceLabel
      )
      if (!depsOk) return 0
    }

    const planToUse = Array.isArray(planOverride) && planOverride.length > 0
      ? planOverride
      : (yoloActivePlan.length > 0 ? yoloActivePlan : buildActiveYoloPlan())
    if (!planToUse) return 0

    const variants = flattenYoloPlanVariants(planToUse)
    return await queueYoloStoryboardVariants(variants, {
      allowExistingDoneKeys,
      skipConfirm,
      sourceLabel,
      productAssetIdOverride,
      modelAssetIdOverride,
      resolutionOverride,
      storyboardWorkflowIdOverride: effectiveStoryboardWorkflowId,
      storyboardReferenceAssetIdsOverride,
    })
  }, [
    assets,
    buildActiveYoloPlan,
    isConnected,
    isYoloMusicMode,
    queueYoloStoryboardVariants,
    yoloActivePlanIsStale,
    validateDependenciesForQueue,
    yoloAdCustomKeyframeValidation,
    yoloMusicCustomKeyframeValidation,
    yoloActivePlan,
    yoloAdModelAsset,
    yoloAdHasReferenceAnchors,
    yoloAdProductAsset,
    yoloStoryboardSupportsReferenceAnchors,
    yoloStoryboardWorkflowId,
    yoloModeLabel,
  ])

  const handleQueueYoloShotStoryboard = useCallback(async (sceneId, shotId, options = {}) => {
    const {
      resolutionOverride = null,
      productAssetIdOverride = undefined,
      modelAssetIdOverride = undefined,
      storyboardWorkflowIdOverride = '',
      storyboardReferenceAssetIdsOverride = [],
      skipMixedWorkflowConfirm = false,
    } = options || {}
    const effectiveStoryboardWorkflowId = String(storyboardWorkflowIdOverride || yoloStoryboardWorkflowId || '').trim()
    const effectiveStoryboardSupportsReferenceAnchors = STORYBOARD_REFERENCE_WORKFLOW_IDS.has(effectiveStoryboardWorkflowId)
    const effectiveProductAsset = productAssetIdOverride !== undefined
      ? (assets.find((asset) => asset?.id === productAssetIdOverride) || null)
      : yoloAdProductAsset
    const effectiveModelAsset = modelAssetIdOverride !== undefined
      ? (assets.find((asset) => asset?.id === modelAssetIdOverride) || null)
      : yoloAdModelAsset
    if (!isConnected) return
    if (yoloActivePlanIsStale) {
      setFormError('Director plan is out of date. Click Build Plan again before re-rendering keyframes.')
      setDirectorSubTab('plan-script')
      return
    }
    if (
      !isYoloMusicMode &&
      yoloAdHasReferenceAnchors &&
      !effectiveStoryboardSupportsReferenceAnchors
    ) {
      setFormError(`Product/model references are not supported by ${getWorkflowDisplayLabel(effectiveStoryboardWorkflowId)} keyframes.`)
      return
    }
    if (
      !isYoloMusicMode &&
      ['image-edit-model-product', 'seedream-5-lite-image-edit'].includes(effectiveStoryboardWorkflowId) &&
      !effectiveModelAsset &&
      !effectiveProductAsset
    ) {
      setFormError('Selected keyframe workflow needs at least a model or product reference image.')
      return
    }
    const usesCustomMusicKeyframes = isYoloMusicMode && effectiveStoryboardWorkflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
    const usesCustomAdKeyframes = !isYoloMusicMode && effectiveStoryboardWorkflowId === CUSTOM_AD_KEYFRAME_WORKFLOW_ID
    const usesCustomKeyframes = usesCustomMusicKeyframes || usesCustomAdKeyframes
    const customKeyframeValidation = usesCustomAdKeyframes ? yoloAdCustomKeyframeValidation : yoloMusicCustomKeyframeValidation
    if (usesCustomKeyframes && !customKeyframeValidation.ok) {
      setFormError(customKeyframeValidation.message || 'Load and validate a custom keyframe workflow before queueing.')
      return
    }
    if (!usesCustomKeyframes) {
      const depsOk = await validateDependenciesForQueue(
        [effectiveStoryboardWorkflowId],
        `keyframe re-render for ${sceneId} ${shotId}`
      )
      if (!depsOk) return
    }

    const planToUse = yoloActivePlan.length > 0 ? yoloActivePlan : buildActiveYoloPlan()
    if (!planToUse) return

    const variants = flattenYoloPlanVariants(planToUse)
      .filter((variant) => variant.sceneId === sceneId && variant.shotId === shotId)
    if (variants.length === 0) {
      setFormError(`No keyframe variants found for ${sceneId} ${shotId}.`)
      return
    }

    return await queueYoloStoryboardVariants(variants, {
      allowExistingDoneKeys: true,
      skipConfirm: true,
      skipMixedWorkflowConfirm,
      sourceLabel: `Queued keyframe re-render for ${sceneId} ${shotId}`,
      resolutionOverride,
      productAssetIdOverride,
      modelAssetIdOverride,
      storyboardWorkflowIdOverride: effectiveStoryboardWorkflowId,
      storyboardReferenceAssetIdsOverride,
    })
  }, [
    assets,
    buildActiveYoloPlan,
    isConnected,
    isYoloMusicMode,
    queueYoloStoryboardVariants,
    yoloActivePlanIsStale,
    validateDependenciesForQueue,
    yoloAdCustomKeyframeValidation,
    yoloMusicCustomKeyframeValidation,
    yoloActivePlan,
    yoloAdHasReferenceAnchors,
    yoloAdModelAsset,
    yoloAdProductAsset,
    yoloStoryboardSupportsReferenceAnchors,
    yoloStoryboardWorkflowId,
  ])

  const buildMcpMusicVideoKeyframeReport = useCallback((sceneId, shotId) => {
    const targetSceneId = String(sceneId || '').trim()
    const targetShotId = String(shotId || '').trim()
    if (!targetSceneId || !targetShotId) {
      throw new Error('Both sceneId and shotId are required.')
    }
    if (!isYoloMusicMode) {
      throw new Error('Open the Music Video workflow in Generate before inspecting a Step 4 keyframe.')
    }
    if (!Array.isArray(yoloActivePlan) || yoloActivePlan.length === 0) {
      throw new Error('The Music Video workflow does not have a parsed director script yet.')
    }

    const scene = yoloActivePlan.find((entry) => String(entry?.id || '') === targetSceneId)
    const shot = scene?.shots?.find((entry) => String(entry?.id || '') === targetShotId)
    const variants = flattenYoloPlanVariants(yoloActivePlan)
      .filter((variant) => variant.sceneId === targetSceneId && variant.shotId === targetShotId)
    if (!scene || !shot || variants.length === 0) {
      throw new Error(`No Music Video keyframe variants found for ${targetSceneId} ${targetShotId}.`)
    }

    const selectedWorkflowId = String(yoloStoryboardWorkflowId || '').trim()
    const selectedWorkflowLabel = getWorkflowDisplayLabel(selectedWorkflowId) || selectedWorkflowId
    const imageAssetById = new Map(
      (assets || [])
        .filter((asset) => asset?.type === 'image')
        .map((asset) => [asset.id, asset])
    )
    const findExistingImageAssetId = (ids = []) => {
      for (const assetId of ids) {
        if (assetId && imageAssetById.has(assetId)) return assetId
      }
      return null
    }
    const defaultPerformerReferenceId = findExistingImageAssetId([
      ...yoloMusicResolvedCast.map((entry) => entry?.assetId),
      yoloMusicArtistAsset?.id,
    ])
    const customWorkflowNeedsInput = selectedWorkflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
      && Boolean(yoloMusicCustomKeyframeValidation?.endpoints?.inputImage)
    const selectedWorkflowNeedsInput = selectedWorkflowId === 'image-edit' || customWorkflowNeedsInput
    const usesCustomBrollFallback = String(yoloMusicBrollFallbackWorkflowId || '').trim() === CUSTOM_MUSIC_BROLL_FALLBACK_WORKFLOW_ID
    const brollFallbackJobWorkflowId = usesCustomBrollFallback ? CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID : 'z-image-turbo'
    const brollFallbackWorkflowName = usesCustomBrollFallback
      ? (String(yoloMusicBrollFallbackWorkflow?.name || '').trim() || 'Custom b-roll fallback workflow')
      : (getWorkflowDisplayLabel('z-image-turbo') || 'Z Image Turbo')
    const summarizeAsset = (asset) => asset ? {
      id: asset.id,
      name: asset.name || '',
      absolutePath: asset.absolutePath || '',
      createdAt: asset.createdAt || null,
      width: Number(asset.width ?? asset.settings?.width) || null,
      height: Number(asset.height ?? asset.settings?.height) || null,
      prompt: String(asset.prompt || asset.settings?.prompt || ''),
      workflowId: String(asset?.yolo?.storyboardWorkflowId || asset.workflowId || asset.settings?.workflowId || ''),
      requestedWorkflowId: String(asset?.yolo?.requestedStoryboardWorkflowId || ''),
      fallbackReason: String(asset?.yolo?.storyboardFallbackReason || ''),
    } : null

    const variantReports = variants.map((variant) => {
      const rawShotType = String(variant?.musicShotType || variant?.shotType || '').trim()
      const resolvedShotType = resolveMusicVideoShotTypeFromText(rawShotType)
      let shotTypeOption = resolvedShotType ? getMusicVideoShotTypeOption(resolvedShotType) : null
      if (!shotTypeOption) {
        const coverageText = [variant?.coverage?.type, variant?.coverage?.label].filter(Boolean).join(' ')
        shotTypeOption = getMusicVideoShotTypeOption(
          /\b(?:b[_\s-]?roll|cutaway|environment|detail|insert)\b/i.test(coverageText)
            ? 'b_roll'
            : 'performance'
        )
      }
      const needsPerformerReference = Boolean(shotTypeOption?.needsVocalAlignment)
      const resolvedArtistAssetIds = Array.isArray(variant?.resolvedArtistAssetIds)
        ? variant.resolvedArtistAssetIds.filter(Boolean)
        : []
      const primaryReferenceAssetId = findExistingImageAssetId([
        ...resolvedArtistAssetIds,
        ...(needsPerformerReference ? [defaultPerformerReferenceId] : []),
      ])
      const missingRequiredReference = selectedWorkflowNeedsInput && !primaryReferenceAssetId
      const usesPromptOnlyFallback = missingRequiredReference && !needsPerformerReference
      const expectedWorkflowId = usesPromptOnlyFallback ? brollFallbackJobWorkflowId : selectedWorkflowId
      const blockedReason = missingRequiredReference && needsPerformerReference
        ? `${selectedWorkflowLabel} needs a cast/reference image for this performance shot.`
        : ''
      const activeJobs = (generationQueue || [])
        .filter((job) => (
          job?.yolo?.stage === 'storyboard'
          && job?.yolo?.key === variant.key
          && NON_TERMINAL_JOB_STATUSES.includes(job.status)
        ))
        .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
      const latestAsset = yoloStoryboardAssetMap.get(variant.key) || null
      const assetHistory = (assets || [])
        .filter((asset) => (
          asset?.type === 'image'
          && asset?.yolo?.stage === 'storyboard'
          && asset?.yolo?.key === variant.key
        ))
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
        .slice(0, 10)
        .map(summarizeAsset)

      return {
        key: variant.key,
        angle: variant.angle || '',
        take: variant.take || 1,
        shotType: shotTypeOption?.id || rawShotType || '',
        selectedWorkflowId,
        selectedWorkflowLabel,
        expectedWorkflowId,
        expectedWorkflowLabel: usesPromptOnlyFallback
          ? brollFallbackWorkflowName
          : (getWorkflowDisplayLabel(expectedWorkflowId) || expectedWorkflowId),
        routingReason: usesPromptOnlyFallback ? 'reference-free-broll' : '',
        referenceAssetId: primaryReferenceAssetId,
        prompt: usesPromptOnlyFallback
          ? buildPromptOnlyBrollFallbackPrompt(variant)
          : String(variant.storyboardPrompt || variant.prompt || ''),
        blockedReason,
        activeJob: activeJobs[0] ? {
          id: activeJobs[0].id,
          status: activeJobs[0].status,
          progress: Number(activeJobs[0].progress) || 0,
          workflowId: activeJobs[0].workflowId || '',
          workflowLabel: activeJobs[0].workflowLabel || '',
          error: activeJobs[0].error || '',
        } : null,
        latestAsset: summarizeAsset(latestAsset),
        assetHistory,
      }
    })

    const blockedReasons = []
    if (!isConnected) blockedReasons.push('ComfyUI is not connected.')
    if (yoloActivePlanIsStale) blockedReasons.push('The director script is out of date. Parse it again before regenerating keyframes.')
    if (!selectedWorkflowId) blockedReasons.push('No Step 4 keyframe workflow is selected.')
    if (
      selectedWorkflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
      && !yoloMusicCustomKeyframeValidation?.ok
    ) {
      blockedReasons.push(
        yoloMusicCustomKeyframeValidation?.message
          || 'The selected custom keyframe workflow is not ready.'
      )
    }
    if (
      usesCustomBrollFallback
      && !yoloMusicBrollFallbackValidation?.ok
      && variantReports.some((variant) => variant.routingReason === 'reference-free-broll')
    ) {
      blockedReasons.push(
        yoloMusicBrollFallbackValidation?.message
          || 'The custom b-roll fallback workflow is not ready.'
      )
    }
    for (const variant of variantReports) {
      if (variant.blockedReason) blockedReasons.push(variant.blockedReason)
      if (variant.activeJob) blockedReasons.push(`${variant.key} is already ${variant.activeJob.status}.`)
    }

    return {
      sceneId: targetSceneId,
      shotId: targetShotId,
      sceneLabel: scene.label || '',
      shotLabel: shot.scriptShotLabel || shot.label || '',
      imagePrompt: String(shot.imageBeat || shot.beat || shot.referenceImagePrompt || ''),
      selectedWorkflowId,
      selectedWorkflowLabel,
      brollFallbackWorkflowId: yoloMusicBrollFallbackWorkflowId,
      brollFallbackWorkflowName,
      resolution: {
        width: Number(effectiveImageResolution?.width) || null,
        height: Number(effectiveImageResolution?.height) || null,
      },
      videoFps: Number(yoloVideoFps) || null,
      connected: Boolean(isConnected),
      planIsStale: Boolean(yoloActivePlanIsStale),
      variantCount: variantReports.length,
      canRegenerate: blockedReasons.length === 0,
      blockedReasons: Array.from(new Set(blockedReasons)),
      variants: variantReports,
    }
  }, [
    assets,
    effectiveImageResolution,
    generationQueue,
    isConnected,
    isYoloMusicMode,
    yoloActivePlan,
    yoloActivePlanIsStale,
    yoloMusicArtistAsset,
    yoloMusicBrollFallbackValidation,
    yoloMusicBrollFallbackWorkflow,
    yoloMusicBrollFallbackWorkflowId,
    yoloMusicCustomKeyframeValidation,
    yoloMusicResolvedCast,
    yoloStoryboardAssetMap,
    yoloStoryboardWorkflowId,
    yoloVideoFps,
  ])

  useEffect(() => {
    const eventName = 'comfystudio-mcp-music-video-keyframe'
    const probeEventName = 'comfystudio-mcp-music-video-keyframe-probe'
    const handleProbe = (event) => {
      event?.detail?.respond?.({ ready: true })
    }
    const handler = async (event) => {
      const detail = event?.detail || {}
      const respond = typeof detail.respond === 'function' ? detail.respond : () => {}
      try {
        const report = buildMcpMusicVideoKeyframeReport(detail.sceneId, detail.shotId)
        const operation = String(detail.operation || 'inspect').trim().toLowerCase()
        const previewOnly = operation !== 'regenerate' || detail.previewOnly !== false
        if (previewOnly) {
          respond({
            success: true,
            previewOnly: operation === 'regenerate',
            operation,
            report,
            message: operation === 'regenerate'
              ? `Previewed the Step 4 keyframe regeneration for ${report.sceneId} ${report.shotId}. Nothing was queued.`
              : `Inspected the Step 4 keyframe for ${report.sceneId} ${report.shotId}.`,
          })
          return
        }
        if (!report.canRegenerate) {
          respond({
            success: false,
            error: report.blockedReasons.join(' ') || 'This keyframe cannot be regenerated right now.',
            report,
          })
          return
        }
        const queuedCount = await handleQueueYoloShotStoryboard(report.sceneId, report.shotId, {
          skipMixedWorkflowConfirm: true,
        })
        if (!Number.isFinite(Number(queuedCount)) || Number(queuedCount) <= 0) {
          respond({
            success: false,
            error: 'Velorn did not queue a keyframe job. Inspect the shot again for its current state.',
            report,
          })
          return
        }
        respond({
          success: true,
          previewOnly: false,
          operation,
          queuedCount: Number(queuedCount),
          report,
          message: `Queued ${queuedCount} Step 4 keyframe regeneration job${Number(queuedCount) === 1 ? '' : 's'} for ${report.sceneId} ${report.shotId}.`,
        })
      } catch (error) {
        respond({
          success: false,
          error: error instanceof Error ? error.message : String(error || 'Could not process the Music Video keyframe request.'),
        })
      }
    }
    window.addEventListener(eventName, handler)
    window.addEventListener(probeEventName, handleProbe)
    return () => {
      window.removeEventListener(eventName, handler)
      window.removeEventListener(probeEventName, handleProbe)
    }
  }, [buildMcpMusicVideoKeyframeReport, handleQueueYoloShotStoryboard])

  const handleQueueYoloShotStoryboards = useCallback(async (targets = [], options = {}) => {
    const {
      resolutionOverride = null,
      productAssetIdOverride = undefined,
      modelAssetIdOverride = undefined,
      storyboardWorkflowIdOverride = '',
      storyboardReferenceAssetIdsOverride = [],
    } = options || {}
    const effectiveStoryboardWorkflowId = String(storyboardWorkflowIdOverride || yoloStoryboardWorkflowId || '').trim()
    const effectiveStoryboardSupportsReferenceAnchors = STORYBOARD_REFERENCE_WORKFLOW_IDS.has(effectiveStoryboardWorkflowId)
    const effectiveProductAsset = productAssetIdOverride !== undefined
      ? (assets.find((asset) => asset?.id === productAssetIdOverride) || null)
      : yoloAdProductAsset
    const effectiveModelAsset = modelAssetIdOverride !== undefined
      ? (assets.find((asset) => asset?.id === modelAssetIdOverride) || null)
      : yoloAdModelAsset
    const targetKeys = new Set(
      (Array.isArray(targets) ? targets : [])
        .map((target) => `${target?.sceneId || ''}|${target?.shotId || ''}`)
        .filter((key) => key !== '|')
    )
    if (targetKeys.size === 0) {
      setFormError('Select at least one shot before re-rendering keyframes.')
      return 0
    }
    if (!isConnected) return 0
    if (yoloActivePlanIsStale) {
      setFormError(isYoloMusicMode
        ? 'Director plan is out of date. Click Parse Script again before re-rendering keyframes.'
        : 'Director plan is out of date. Click Build Plan again before re-rendering keyframes.')
      setDirectorSubTab('plan-script')
      return 0
    }
    if (
      !isYoloMusicMode &&
      yoloAdHasReferenceAnchors &&
      !effectiveStoryboardSupportsReferenceAnchors
    ) {
      setFormError(`Product/model references are not supported by ${getWorkflowDisplayLabel(effectiveStoryboardWorkflowId)} keyframes.`)
      return 0
    }
    if (
      !isYoloMusicMode &&
      ['image-edit-model-product', 'seedream-5-lite-image-edit'].includes(effectiveStoryboardWorkflowId) &&
      !effectiveModelAsset &&
      !effectiveProductAsset
    ) {
      setFormError('Selected keyframe workflow needs at least a model or product reference image.')
      return 0
    }
    const usesCustomMusicKeyframes = isYoloMusicMode && effectiveStoryboardWorkflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
    const usesCustomAdKeyframes = !isYoloMusicMode && effectiveStoryboardWorkflowId === CUSTOM_AD_KEYFRAME_WORKFLOW_ID
    const usesCustomKeyframes = usesCustomMusicKeyframes || usesCustomAdKeyframes
    const customKeyframeValidation = usesCustomAdKeyframes ? yoloAdCustomKeyframeValidation : yoloMusicCustomKeyframeValidation
    if (usesCustomKeyframes && !customKeyframeValidation.ok) {
      setFormError(customKeyframeValidation.message || 'Load and validate a custom keyframe workflow before queueing.')
      return 0
    }
    if (!usesCustomKeyframes) {
      const depsOk = await validateDependenciesForQueue(
        [effectiveStoryboardWorkflowId],
        `keyframe re-render for ${targetKeys.size} selected shots`
      )
      if (!depsOk) return 0
    }

    const planToUse = yoloActivePlan.length > 0 ? yoloActivePlan : buildActiveYoloPlan()
    if (!planToUse) return 0

    const variants = flattenYoloPlanVariants(planToUse)
      .filter((variant) => targetKeys.has(`${variant.sceneId || ''}|${variant.shotId || ''}`))
    if (variants.length === 0) {
      setFormError('No keyframe variants found for the selected shots.')
      return 0
    }

    return await queueYoloStoryboardVariants(variants, {
      allowExistingDoneKeys: true,
      skipConfirm: true,
      sourceLabel: `Queued keyframe re-render for ${targetKeys.size} selected shots`,
      resolutionOverride,
      productAssetIdOverride,
      modelAssetIdOverride,
      storyboardWorkflowIdOverride: effectiveStoryboardWorkflowId,
      storyboardReferenceAssetIdsOverride,
    })
  }, [
    assets,
    buildActiveYoloPlan,
    isConnected,
    isYoloMusicMode,
    queueYoloStoryboardVariants,
    yoloActivePlanIsStale,
    validateDependenciesForQueue,
    yoloAdCustomKeyframeValidation,
    yoloMusicCustomKeyframeValidation,
    yoloActivePlan,
    yoloAdHasReferenceAnchors,
    yoloAdModelAsset,
    yoloAdProductAsset,
    yoloStoryboardSupportsReferenceAnchors,
    yoloStoryboardWorkflowId,
  ])

  const queueYoloVideoVariants = useCallback(async (variants, options = {}) => {
    const {
      allowExistingDoneKeys = false,
      skipConfirm = false,
      workflowId = yoloDefaultVideoWorkflowId,
      suppressEmptyError = false,
      sourceLabel = `${DIRECTOR_MODE_BETA_LABEL} ${yoloModeLabel.toLowerCase()} video pass`,
      resolutionOverride = null,
      videoReferenceAssetIds = [],
    } = options
    const normalizedVideoReferenceAssetIds = Array.from(new Set(
      (Array.isArray(videoReferenceAssetIds) ? videoReferenceAssetIds : [])
        .map((assetId) => String(assetId || '').trim())
        .filter(Boolean)
    ))

    if (!Array.isArray(variants) || variants.length === 0) {
      if (!suppressEmptyError) setFormError('No queueable shots. Build a plan first.')
      return 0
    }

    const adVariantNeedsLipSync = (variant) => {
      if (isYoloMusicMode) return false
      if (isUgcAdCreator || isBusinessAdCreator) return false
      if (!yoloAdVoiceoverAssetId) return false
      const talent = String(variant?.talentMode || '').toLowerCase()
      const hasTalkingTalent = talent.includes('spokesperson') || talent.includes('testimonial')
      return hasTalkingTalent && Boolean(String(variant?.dialogue || '').trim()) && !isSilentUgcDialogue(variant?.dialogue)
    }
    // UGC voiceover: when the user generated a consistent voice clip for this
    // shot (yoloUgcVoiceAssetMap, keyed by variant.key) and is rendering with
    // local LTX 2.3, route to the LTX 2.3 ID-LoRA lip-sync graph so the clip
    // drives the mouth (real lip-sync via the talkvid ID LoRA) and the voice
    // stays identical across shots — instead of LTX I2V inventing a fresh voice
    // per shot. (Plain ltx23-ia2v carries the audio but does NOT articulate the
    // mouth, so it is not used here.) Silent shots keep plain I2V.
    const ugcVoiceAssetForVariant = (variant) => {
      if (!isUgcAdCreator || isYoloMusicMode) return null
      if (isSilentUgcDialogue(variant?.dialogue)) return null
      return yoloUgcVoiceAssetMap.get(variant?.key) || null
    }
    const resolveVariantWorkflowId = (variant) => {
      if (adVariantNeedsLipSync(variant)) return MUSIC_VIDEO_SHOT_WORKFLOW_ID
      if (workflowId === 'ltx23-i2v' && ugcVoiceAssetForVariant(variant)) return 'ltx23-id-lora'
      return workflowId
    }
    const buildVideoVariantKey = (variantKey, variantWorkflowId = workflowId) => `${String(variantKey || '')}::${variantWorkflowId}`
    const existingKeys = getExistingYoloStageKeys('video')
    const activeVideoKeys = new Set(
      generationQueue
        .filter((job) => (
          job?.yolo?.stage === 'video' &&
          NON_TERMINAL_JOB_STATUSES.includes(job.status) &&
          job?.yolo?.key
        ))
        .map((job) => job.yolo.key)
    )
    const variantsToQueue = variants.filter((variant) => {
      if (!variant?.key) return false
      const variantScopedKey = buildVideoVariantKey(variant.key, resolveVariantWorkflowId(variant))
      if (activeVideoKeys.has(variantScopedKey) || activeVideoKeys.has(variant.key)) return false
      if (!allowExistingDoneKeys && (existingKeys.has(variantScopedKey) || existingKeys.has(variant.key))) return false
      return true
    })

    // Build a lookup from variant.key back to the source shot so we can pull
    // music-video-specific fields (musicShotType, audioStart, shotPrompt, etc.)
    // without coupling flattenYoloPlanVariants to music-video concepts.
    const musicShotByKey = new Map()
    if (isYoloMusicMode) {
      for (const scene of yoloActivePlan || []) {
        for (const shot of scene?.shots || []) {
          // variant keys have the form `${sceneId}|${shotId}|${angle}|T${take}`.
          // Music-video shots always flatten to one variant: angle='Medium shot', take=1.
          const angle = Array.isArray(shot?.angles) && shot.angles.length > 0 ? shot.angles[0] : 'Medium shot'
          const key = `${scene.id}|${shot.id}|${angle}|T1`
          musicShotByKey.set(key, shot)
        }
      }
    }

    const jobs = []
    let missing = 0
    let seedOffset = 0
    const videoResolution = {
      width: Number(resolutionOverride?.width) || resolution.width,
      height: Number(resolutionOverride?.height) || resolution.height,
    }
    for (const variant of variantsToQueue) {
      const storyboardAsset = yoloStoryboardAssetMap.get(variant.key)
      if (!storyboardAsset) {
        missing += 1
        continue
      }
      seedOffset += 1
      const effectiveWorkflowId = resolveVariantWorkflowId(variant)
      const videoDurationOptions = getVideoDurationPresets(effectiveWorkflowId)
      const videoDuration = videoDurationOptions.reduce((closest, candidate) => (
        Math.abs(candidate - variant.durationSeconds) < Math.abs(closest - variant.durationSeconds) ? candidate : closest
      ), videoDurationOptions[0])
      const usesCustomMusicVideoWorkflow = isYoloMusicMode && effectiveWorkflowId === CUSTOM_MUSIC_VIDEO_WORKFLOW_ID
      const customVideoWorkflowName = yoloMusicCustomVideoWorkflow?.name || 'Custom Workflow'
      const isAdLipSyncShot = !isYoloMusicMode && effectiveWorkflowId === MUSIC_VIDEO_SHOT_WORKFLOW_ID
      const variantScopedKey = buildVideoVariantKey(variant.key, effectiveWorkflowId)
      const isSeedanceUgcVideo = !isYoloMusicMode && effectiveWorkflowId === SEEDANCE_UGC_VIDEO_WORKFLOW_ID
      // Experimental: feed the consistent UGC voice clip into Seedance as a
      // reference audio (with its own audio generation OFF) to test whether
      // Seedance lip-syncs to a provided track. If it does, we get consistent
      // voice + lip-sync in one model; if it only borrows the voice character,
      // we fall back to a dedicated lip-sync pass. LTX 2.3 conditions on audio
      // but does not articulate the mouth, so it is not a lip-sync path.
      const seedanceVoiceAsset = isSeedanceUgcVideo ? ugcVoiceAssetForVariant(variant) : null
      const videoAssetFieldIds = isSeedanceUgcVideo
        ? (() => {
          const acc = normalizedVideoReferenceAssetIds
            .filter((assetId) => assetId !== storyboardAsset.id)
            .slice(0, 3)
            .reduce((map, assetId, index) => {
              map[`referenceImage${index + 2}`] = assetId
              return map
            }, {})
          if (seedanceVoiceAsset) acc.referenceAudio1 = seedanceVoiceAsset.id
          return acc
        })()
        : {}
      // Same set as yoloSelectedVideoWorkflowSupportsCustomFps — only
      // workflows whose modify*Workflow helper accepts an fps input
      // get the user's YOLO FPS setting; cloud providers ignore it.
      const customFpsWorkflowIds = new Set(['wan22-i2v', 'ltx23-i2v', 'ltx23-ia2v', 'ltx23-id-lora', MUSIC_VIDEO_SHOT_WORKFLOW_ID, CUSTOM_MUSIC_VIDEO_WORKFLOW_ID])
      const requestedFps = customFpsWorkflowIds.has(String(effectiveWorkflowId || '').trim())
        ? (Number(yoloVideoFps) || 24)
        : null

      // Music-video-specific payload threaded into the job, consumed by the
      // music-video case in runJob's switch.
      const musicShot = isYoloMusicMode ? musicShotByKey.get(variant.key) : null
      const musicShotPayload = musicShot ? normalizeMusicVideoShot({
        shotType: musicShot.musicShotType,
        audioStart: musicShot.audioStart,
        length: musicShot.length || musicShot.durationSeconds,
        shotPrompt: musicShot.shotPrompt || musicShot.videoBeat || musicShot.beat,
        referenceImagePrompt: musicShot.referenceImagePrompt,
      }) : isAdLipSyncShot ? normalizeMusicVideoShot({
        shotType: 'performance',
        audioStart: 0,
        length: variant.durationSeconds || videoDuration,
        shotPrompt: [
          buildAdVideoPromptWithNoTextGuard(variant.videoPrompt || variant.prompt, {
            omitTerms: [yoloAdBrandName, yoloAdProductName],
          }),
          variant.dialogue ? `The spokesperson lip-syncs this dialogue naturally: "${variant.dialogue}".` : '',
          'Believable commercial facial performance, natural mouth sync, direct-to-camera delivery when appropriate.',
        ].filter(Boolean).join(' '),
        referenceImagePrompt: variant.storyboardPrompt || variant.prompt,
      }) : null

      const adVideoPromptSource = !isYoloMusicMode
        ? removeUgcDialogueFragments(variant.videoPrompt || variant.prompt)
        : ''
      // UGC + LTX 2.3 ONLY. LTX 2.3 is audio-native and speaks sentence-like text
      // from its prompt, so the marketing copy in the shared scene context (audience
      // descriptor, Hook, Core reason to care, Proof moment, CTA, Destination) gets
      // read aloud after the real line. Strip those fields for this path only so the
      // creator speaks just the shot's dialogue. The gate excludes Seedance
      // (SEEDANCE_UGC_VIDEO_WORKFLOW_ID), WAN 2.2 (wan22-i2v), the music-video
      // creator (isYoloMusicMode / MUSIC_VIDEO_SHOT_WORKFLOW_ID), short film
      // (separate handleQueueShortFilmVideos path), and the Business creator
      // (isUgcAdCreator). See removeUgcSceneBriefFragments for the rationale.
      const isUgcLtxAdVideo = isUgcAdCreator && !isYoloMusicMode && (effectiveWorkflowId === 'ltx23-i2v' || effectiveWorkflowId === 'ltx23-ia2v' || effectiveWorkflowId === 'ltx23-id-lora')
      // When this UGC shot resolved to an LTX audio-driven graph, attach the
      // matching voice clip so runJob uploads it and feeds it in as the audio.
      const ugcVoiceAsset = (effectiveWorkflowId === 'ltx23-ia2v' || effectiveWorkflowId === 'ltx23-id-lora') ? ugcVoiceAssetForVariant(variant) : null
      const adVideoPromptCleanSource = isUgcLtxAdVideo
        ? removeUgcSceneBriefFragments(adVideoPromptSource)
        : adVideoPromptSource
      const adVideoPrompt = !isYoloMusicMode
        ? buildAdVideoPromptWithNoTextGuard(adVideoPromptCleanSource, {
          omitTerms: [yoloAdBrandName, yoloAdProductName],
        })
        : null
      const seedanceUgcDialogue = isSeedanceUgcVideo ? extractUgcDialogueFromVariant(variant) : ''
      const seedanceUgcVisualPrompt = isSeedanceUgcVideo
        ? buildAdVideoPromptWithNoTextGuard([
          removeUgcDialogueFragments(variant.videoPrompt || variant.prompt),
          variant.productAction ? `Product action: ${variant.productAction}.` : '',
        ].filter(Boolean).join(' '), {
          omitTerms: [yoloAdBrandName, yoloAdProductName],
        })
        : null
      const seedanceUgcPrompt = isSeedanceUgcVideo
        ? [
          `Create only this UGC video shot: ${variant.sceneId || 'Scene'} ${variant.shotId || 'Shot'}.`,
          'Use the provided keyframe and references for identity, product, and environment continuity.',
          'Do not include dialogue, actions, or cuts from any other shot.',
          seedanceUgcVisualPrompt,
          seedanceUgcDialogue
            ? `Spoken dialogue exactly: "${seedanceUgcDialogue}". Do not say any other words.`
            : 'No spoken dialogue. Keep the creator natural without talking.',
          'Keep it authentic, handheld phone-shot UGC. Do not add captions, subtitles, UI text, or on-screen words.',
        ].filter(Boolean).join(' ')
        : null
      jobs.push(createQueuedJob({
        category: 'video',
        workflowId: effectiveWorkflowId,
        workflowLabel: usesCustomMusicVideoWorkflow
          ? `${DIRECTOR_MODE_BETA_LABEL} ${yoloModeLabel} Video (${customVideoWorkflowName})`
          : `${DIRECTOR_MODE_BETA_LABEL} ${yoloModeLabel} Video (${getWorkflowDisplayLabel(effectiveWorkflowId)})`,
        needsImage: true,
        inputAssetId: storyboardAsset.id,
        inputAssetName: storyboardAsset.name || variant.key,
        inputFromTimelineFrame: false,
        prompt: musicShotPayload?.shotPrompt || seedanceUgcPrompt || adVideoPrompt || variant.videoPrompt || variant.prompt,
        negativePrompt: !isYoloMusicMode
          ? buildAdVideoNegativePrompt(negativePrompt)
          : buildMusicVideoNegativePrompt(negativePrompt, musicShotPayload?.shotType),
        duration: musicShotPayload?.length || videoDuration,
        fps: requestedFps,
        seed: Number(seed) + seedOffset,
        resolution: videoResolution,
        referenceAssetId1: null,
        referenceAssetId2: null,
        ...(Object.keys(videoAssetFieldIds).length > 0 ? { assetFieldIds: videoAssetFieldIds } : {}),
        ...(isSeedanceUgcVideo ? { generateAudio: !seedanceVoiceAsset } : {}),
        ...(ugcVoiceAsset ? { audioAssetId: ugcVoiceAsset.id } : {}),
        directorLabel: yoloQueueNameLabel,
        // Carry the song audio asset id + mode-specific audio metadata so runJob
        // can upload it once per job and pass the uploaded filename into the
        // music-video workflow modifier.
        musicAudioAssetId: isYoloMusicMode ? yoloMusicAudioAssetId : (isAdLipSyncShot ? yoloAdVoiceoverAssetId : null),
        musicAudioKind: isYoloMusicMode ? yoloMusicAudioKind : (isAdLipSyncShot ? 'vocal_stem' : null),
        musicShot: musicShotPayload,
        customWorkflow: usesCustomMusicVideoWorkflow
          ? {
            name: customVideoWorkflowName,
            jsonText: yoloMusicCustomVideoWorkflow?.jsonText || '',
          }
          : null,
        yolo: {
          mode: yoloModeKey,
          stage: 'video',
          key: variantScopedKey,
          variantKey: variant.key,
          workflowId: effectiveWorkflowId,
          sceneId: variant.sceneId,
          shotId: variant.shotId,
          angle: variant.angle,
          take: variant.take,
          durationSeconds: variant.durationSeconds,
          adBeat: !isYoloMusicMode ? (variant.adBeat || '') : '',
          productAction: !isYoloMusicMode ? (variant.productAction || '') : '',
          productMode: !isYoloMusicMode ? (variant.productMode || '') : '',
          talentMode: !isYoloMusicMode ? (variant.talentMode || '') : '',
          textOverlay: !isYoloMusicMode ? (variant.textOverlay || '') : '',
          endCard: !isYoloMusicMode ? (variant.endCard || '') : '',
          dialogue: !isYoloMusicMode ? (variant.dialogue || '') : '',
          profile: isYoloMusicMode ? yoloMusicQualityProfile : yoloNormalizedAdVideoTier,
          profileRuntime: !isYoloMusicMode ? (isAdLipSyncShot ? 'local' : yoloVideoProfileRuntime) : null,
          // Origin pass, mirrored from the keyframe stage so videos
          // inherit the same badge/filename token as their keyframe.
          pass: (isYoloMusicMode && variant?.pass && typeof variant.pass === 'object') ? variant.pass : null,
          coverage: (isYoloMusicMode && variant?.coverage && typeof variant.coverage === 'object') ? variant.coverage : null,
        },
      }))
    }

    if (jobs.length === 0) {
      if (!suppressEmptyError) {
        setFormError(
          variantsToQueue.length === 0
            ? (
              allowExistingDoneKeys
                ? 'Selected shot video is already queued/running. Wait for it to finish, then try again.'
                : 'All selected video variants are already in this queue/run.'
            )
            : 'No keyframe images found yet. Queue or re-render keyframes first, then queue video.'
        )
      }
      return 0
    }

    if (!skipConfirm) {
      const confirmed = await confirmLargeQueueBatch(jobs.length, 'video')
      if (!confirmed) {
        setFormError('Queue cancelled')
        return 0
      }
    }

    setGenerationQueue(prev => [...prev, ...jobs])
    setFormError(missing > 0 ? `Queued ${jobs.length} video jobs (${missing} variants still missing keyframe images)` : null)
    addComfyLog('status', `${sourceLabel} queued: ${jobs.length} job${jobs.length === 1 ? '' : 's'}${missing > 0 ? ` (${missing} missing)` : ''}`)
    return jobs.length
  }, [
    addComfyLog,
    confirmLargeQueueBatch,
    createQueuedJob,
    generationQueue,
    getExistingYoloStageKeys,
    isBusinessAdCreator,
    isUgcAdCreator,
    isYoloMusicMode,
    negativePrompt,
    seed,
    resolution.height,
    resolution.width,
    yoloActivePlan,
    yoloAdBrandName,
    yoloAdProductName,
    yoloAdVoiceoverAssetId,
    yoloDefaultVideoWorkflowId,
    yoloMusicAudioAssetId,
    yoloMusicAudioKind,
    yoloMusicCustomVideoWorkflow,
    yoloMusicQualityProfile,
    yoloNormalizedAdVideoTier,
    yoloVideoProfileRuntime,
    yoloVideoFps,
    yoloModeKey,
    yoloModeLabel,
    yoloQueueNameLabel,
    yoloStoryboardAssetMap,
    yoloUgcVoiceAssetMap,
  ])

  const handleQueueUgcVoices = useCallback(async (options = {}) => {
    const {
      voice = 'Jessica (female, american)',
      stability = 0.5,
      similarityBoost = 0.75,
      style = 0,
      speed = 1,
      model = 'eleven_v3',
      planOverride = null,
      force = false,
      // Per-variant final spoken text (already includes any [emotion] tag the
      // UI injected). Falls back to the variant's dialogue when absent.
      lineOverrides = {},
      // When set, only (re)generate these variant keys — used for per-line retakes.
      onlyVariantKeys = null,
    } = options || {}

    if (!isConnected) {
      setFormError('ComfyUI is not connected yet. Start ComfyUI, then generate voices.')
      return { queued: 0, skipped: 0 }
    }

    const planToUse = Array.isArray(planOverride) && planOverride.length > 0
      ? planOverride
      : (yoloActivePlan.length > 0 ? yoloActivePlan : buildActiveYoloPlan())
    if (!planToUse) return { queued: 0, skipped: 0 }

    const onlyKeys = Array.isArray(onlyVariantKeys) && onlyVariantKeys.length > 0
      ? new Set(onlyVariantKeys.map((key) => String(key)))
      : null
    const lineTextFor = (variant) => {
      const override = String(lineOverrides?.[variant.key] || '').trim()
      return override || extractUgcDialogueFromVariant(variant)
    }
    const voicedVariants = flattenYoloPlanVariants(planToUse).filter((variant) => {
      if (!variant?.key) return false
      if (onlyKeys && !onlyKeys.has(String(variant.key))) return false
      if (isSilentUgcDialogue(variant?.dialogue)) return false
      return Boolean(lineTextFor(variant))
    })
    if (voicedVariants.length === 0) {
      setFormError('No spoken lines found. Add Creator lines in Script Review, then generate voices.')
      return { queued: 0, skipped: 0 }
    }

    const depsOk = await validateDependenciesForQueue([ELEVENLABS_TTS_WORKFLOW_ID], 'UGC voiceover')
    if (!depsOk) return { queued: 0, skipped: 0 }

    const activeVoiceKeys = new Set(
      generationQueue
        .filter((job) => (
          job?.workflowId === ELEVENLABS_TTS_WORKFLOW_ID &&
          NON_TERMINAL_JOB_STATUSES.includes(job.status) &&
          job?.yolo?.stage === 'voice' &&
          job?.yolo?.variantKey
        ))
        .map((job) => String(job.yolo.variantKey))
    )

    let skipped = 0
    const jobs = []
    voicedVariants.forEach((variant, index) => {
      if (!force && activeVoiceKeys.has(String(variant.key))) {
        skipped += 1
        return
      }
      const line = lineTextFor(variant)
      // A retake (force) wants a genuinely different read, so vary the seed;
      // a fresh batch stays deterministic per line.
      const lineSeed = force
        ? Number(seed) + index + 1 + Math.floor(Math.random() * 1000000)
        : Number(seed) + index + 1
      jobs.push(createQueuedJob({
        category: 'audio',
        workflowId: ELEVENLABS_TTS_WORKFLOW_ID,
        workflowLabel: 'UGC Voiceover (ElevenLabs)',
        needsImage: false,
        inputAssetType: null,
        inputAssetId: null,
        inputAssetName: '',
        prompt: line,
        musicTags: line,
        duration: null,
        fps: null,
        resolution: null,
        seed: lineSeed,
        directorLabel: yoloQueueNameLabel,
        elevenLabsTts: {
          text: line,
          voice,
          stability,
          model,
          speed,
          similarityBoost,
          useSpeakerBoost: false,
          style,
          languageCode: '',
          outputFormat: 'mp3_44100_192',
        },
        yolo: {
          mode: yoloModeKey,
          stage: 'voice',
          key: variant.key,
          variantKey: variant.key,
          workflowId: ELEVENLABS_TTS_WORKFLOW_ID,
          sceneId: variant.sceneId,
          shotId: variant.shotId,
          angle: variant.angle,
          take: variant.take,
          dialogue: line,
        },
      }))
    })

    if (jobs.length === 0) {
      setFormError(skipped > 0 ? 'Those voice lines are already generating.' : 'No voice jobs were queued.')
      return { queued: 0, skipped }
    }

    setGenerationQueue((prev) => [...prev, ...jobs])
    setFormError(null)
    addComfyLog('status', `UGC voiceover queued: ${jobs.length} line${jobs.length === 1 ? '' : 's'}${skipped > 0 ? ` (${skipped} already active)` : ''}`)
    return { queued: jobs.length, skipped }
  }, [
    addComfyLog,
    buildActiveYoloPlan,
    createQueuedJob,
    generationQueue,
    isConnected,
    seed,
    validateDependenciesForQueue,
    yoloActivePlan,
    yoloModeKey,
    yoloQueueNameLabel,
  ])

  // One-time generation of voice audition clips. Each clip is a short fixed
  // identity line on the stable v2 model; results are cached globally by
  // saveGenerationResult (stage 'voice-preview') so this only ever runs once
  // per voice across all projects.
  const handleQueueUgcVoicePreviews = useCallback(async (voices = []) => {
    if (!isConnected) {
      setFormError('ComfyUI is not connected yet. Start ComfyUI, then generate voice previews.')
      return { queued: 0 }
    }
    const list = Array.from(new Set((Array.isArray(voices) ? voices : []).map((v) => String(v || '').trim()).filter(Boolean)))
    if (list.length === 0) return { queued: 0 }

    const depsOk = await validateDependenciesForQueue([ELEVENLABS_TTS_WORKFLOW_ID], 'voice previews')
    if (!depsOk) return { queued: 0 }

    const jobs = list.map((voice, index) => {
      const firstName = String(voice).split('(')[0].trim().split(/\s+/)[0] || 'this voice'
      const text = `Hi, this is ${firstName}. This is what I sound like.`
      return createQueuedJob({
        category: 'audio',
        workflowId: ELEVENLABS_TTS_WORKFLOW_ID,
        workflowLabel: 'Voice Preview (ElevenLabs)',
        needsImage: false,
        inputAssetType: null,
        inputAssetId: null,
        inputAssetName: '',
        prompt: text,
        musicTags: text,
        duration: null,
        fps: null,
        resolution: null,
        seed: Number(seed) + index + 1,
        elevenLabsTts: {
          text,
          voice,
          stability: 0.5,
          model: 'eleven_multilingual_v2',
          speed: 1,
          similarityBoost: 0.75,
          useSpeakerBoost: false,
          style: 0,
          languageCode: '',
          outputFormat: 'mp3_44100_192',
        },
        yolo: {
          mode: 'ad',
          stage: 'voice-preview',
          voicePreviewVoice: voice,
          workflowId: ELEVENLABS_TTS_WORKFLOW_ID,
        },
      })
    })

    setGenerationQueue((prev) => [...prev, ...jobs])
    setFormError(null)
    addComfyLog('status', `Voice previews queued: ${jobs.length}`)
    return { queued: jobs.length }
  }, [addComfyLog, createQueuedJob, isConnected, seed, validateDependenciesForQueue])

  // UGC one-shot: produce the whole ad from one prompt + references. Two engines:
  //  • Seedance 2.0 (cloud r2v) — multi-reference, native audio, true cuts.
  //  • LTX 2.3 (local) — no multi-reference input, so with references we first
  //    compose ONE reference-anchored first frame (gpt-image-2-ugc-keyframe) and
  //    then animate it with LTX i2v (a single evolving ~15s shot). With no
  //    references it falls back to prompt-only LTX t2v. Seedance/LTX cap ~15s.
  const handleQueueUgcOneShot = useCallback(async (options = {}) => {
    const {
      model = 'seedance',
      prompt = '',
      framePrompt = '',
      duration = 10,
      width = 720,
      height = 1280,
      referenceAssetIds = [],
    } = options || {}

    if (!isConnected) {
      setFormError('ComfyUI is not connected yet. Start ComfyUI, then generate.')
      return { queued: 0 }
    }
    const cleanPrompt = String(prompt || '').trim()
    if (!cleanPrompt) {
      setFormError('Write or generate the ad prompt before generating.')
      return { queued: 0 }
    }
    // Scrub brief metadata (CTA / destination URL / hook labels / "text overlay")
    // and append the no-text guard so the model doesn't burn captions or the URL
    // onto the video. Same cleanup the per-shot ad path uses.
    const guardedPrompt = buildAdVideoPromptWithNoTextGuard(removeUgcSceneBriefFragments(cleanPrompt))
    const videoNegativePrompt = buildAdVideoNegativePrompt(negativePrompt)

    const refs = Array.from(new Set(
      (Array.isArray(referenceAssetIds) ? referenceAssetIds : [])
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    )).slice(0, 4)
    const dur = Math.max(1, Math.min(15, Math.round(Number(duration) || 10)))
    const resolution = { width: Number(width) || 720, height: Number(height) || 1280 }
    const isLtx = model === 'ltx'

    // LTX + references → compose a first frame LOCALLY (Qwen Image Edit 2509,
    // which combines a primary image + up to 2 reference images), then the
    // watcher effect animates it with LTX i2v. Keeps the whole LTX path local —
    // no paid cloud model. refs order is [creator, product, environment]:
    // creator is the primary image, product + environment become references.
    if (isLtx && refs.length > 0) {
      const depsOk = await validateDependenciesForQueue(['image-edit', 'ltx23-i2v'], 'UGC one-shot (LTX)')
      if (!depsOk) return { queued: 0 }
      const token = `oneshot_${Date.now()}`
      const composePrompt = [
        'Combine the provided images into one clean vertical 9:16 UGC selfie keyframe. The primary image is the creator; the reference images are the product and the environment.',
        'Keep the creator identity and wardrobe, keep the product shape and label believable, and use the environment for the room, lighting, surfaces, and colors. The creator holds the product near their face, talking to camera. Photoreal shot-on-iPhone look, no text overlays, no extra people, no duplicate products, no warped hands.',
        String(framePrompt || cleanPrompt),
      ].filter(Boolean).join('\n\n').slice(0, 1500)
      const frameJob = createQueuedJob({
        category: 'image',
        workflowId: 'image-edit',
        workflowLabel: 'UGC One-Shot First Frame (Qwen Image Edit, local)',
        needsImage: true,
        inputAssetType: 'image',
        inputAssetId: refs[0],
        inputAssetName: '',
        referenceAssetId1: refs[1] || null,
        referenceAssetId2: refs[2] || null,
        prompt: composePrompt,
        negativePrompt: buildAdVideoNegativePrompt(''),
        seed: Math.floor(Math.random() * 1000000000),
        resolution,
        directorLabel: 'UGC One-Shot Frame',
        yolo: { mode: 'ad', stage: 'oneshot-frame', oneShotToken: token, workflowId: 'image-edit' },
      })
      setGenerationQueue((prev) => [...prev, frameJob])
      // Send the prompt VERBATIM (no scrub) to match what works in ComfyUI; the
      // workflow's baked negative already suppresses text and is tuned for motion.
      setPendingLtxOneShots((prev) => [...prev, { token, prompt: cleanPrompt, duration: dur, width: resolution.width, height: resolution.height }])
      setFormError(null)
      addComfyLog('status', 'UGC one-shot: composing a first frame locally (Qwen), then LTX 2.3 animates it')
      return { queued: 1, chained: true }
    }

    const workflowId = isLtx ? 'ltx23-t2v' : SEEDANCE_UGC_VIDEO_WORKFLOW_ID
    const modelLabel = isLtx ? 'LTX 2.3' : 'Seedance 2.0'
    const depsOk = await validateDependenciesForQueue([workflowId], 'UGC one-shot')
    if (!depsOk) return { queued: 0 }

    // Seedance r2v takes the references directly; LTX t2v (no refs) is prompt-only.
    const assetFieldIds = {}
    if (!isLtx) refs.forEach((id, index) => { assetFieldIds[`referenceImage${index + 1}`] = id })

    const job = createQueuedJob({
      category: 'video',
      workflowId,
      workflowLabel: `UGC One-Shot (${modelLabel})`,
      needsImage: false,
      inputAssetType: null,
      inputAssetId: null,
      inputAssetName: '',
      // LTX: send the prompt verbatim + leave the baked (motion-tuned) negative.
      // Seedance: keep the scrubbed prompt + no-text negative.
      prompt: isLtx ? cleanPrompt : guardedPrompt,
      negativePrompt: isLtx ? '' : videoNegativePrompt,
      duration: dur,
      fps: isLtx ? 25 : null, // LTX 2.3 native rate (25fps) — keeps motion/audio aligned for lip-sync.
      resolution,
      seed: Math.floor(Math.random() * 1000000000),
      ...(isLtx ? {} : { generateAudio: true }),
      ...(Object.keys(assetFieldIds).length > 0 ? { assetFieldIds } : {}),
      directorLabel: 'UGC One-Shot',
      yolo: { mode: 'ad', stage: 'oneshot', workflowId },
    })

    setGenerationQueue((prev) => [...prev, job])
    setFormError(null)
    addComfyLog('status', `UGC one-shot queued (${modelLabel})`)
    return { queued: 1 }
  }, [addComfyLog, createQueuedJob, isConnected, seed, validateDependenciesForQueue, yoloVideoFps])

  // Watcher: when an LTX one-shot's composed first frame finishes, animate it.
  useEffect(() => {
    if (pendingLtxOneShots.length === 0) return
    const animations = []
    for (const pending of pendingLtxOneShots) {
      if (firedOneShotTokensRef.current.has(pending.token)) continue
      const frame = assets.find((a) => a?.type === 'image'
        && ((a?.yolo?.oneShotToken || a?.settings?.yolo?.oneShotToken) === pending.token))
      if (!frame) continue
      firedOneShotTokensRef.current.add(pending.token)
      animations.push(createQueuedJob({
        category: 'video',
        workflowId: 'ltx23-i2v',
        workflowLabel: 'UGC One-Shot (LTX 2.3)',
        needsImage: true,
        inputAssetType: 'image',
        inputAssetId: frame.id,
        inputAssetName: frame.name || '',
        prompt: pending.prompt,
        // Empty → modifier leaves the workflow's baked negative (tuned for motion
        // + teeth/face), which the lip-sync depends on. Don't clobber it.
        negativePrompt: '',
        duration: pending.duration,
        fps: 25, // LTX 2.3 is natively trained at 25fps — required for lip-sync to land.
        resolution: { width: pending.width, height: pending.height },
        seed: Math.floor(Math.random() * 1000000000),
        directorLabel: 'UGC One-Shot',
        yolo: { mode: 'ad', stage: 'oneshot', workflowId: 'ltx23-i2v' },
      }))
      addComfyLog('status', 'First frame ready — animating with LTX 2.3')
    }
    if (animations.length > 0) {
      setGenerationQueue((prev) => [...prev, ...animations])
      setPendingLtxOneShots((prev) => prev.filter((p) => !firedOneShotTokensRef.current.has(p.token)))
    }
  }, [assets, pendingLtxOneShots, createQueuedJob, negativePrompt, seed, yoloVideoFps, addComfyLog])

  const handleQueueYoloVideos = useCallback(async (options = {}) => {
    const {
      planOverride = null,
      skipStaleCheck = false,
      skipConfirm = false,
      sourceLabel = `${DIRECTOR_MODE_BETA_LABEL} ${yoloModeLabel.toLowerCase()} video pass`,
      allowExistingDoneKeys = false,
      targetWorkflowIds = null,
      resolutionOverride = null,
      videoReferenceAssetIds = [],
    } = options || {}
    if (!isConnected) {
      setFormError('ComfyUI is not connected yet. Start ComfyUI, then queue videos.')
      return 0
    }
    if (yoloActivePlanIsStale && !skipStaleCheck) {
      setFormError('Director plan is out of date. Click Build Plan again before queueing videos.')
      setDirectorSubTab('plan-script')
      return 0
    }
    const planToUse = Array.isArray(planOverride) && planOverride.length > 0
      ? planOverride
      : (yoloActivePlan.length > 0 ? yoloActivePlan : buildActiveYoloPlan())
    if (!planToUse) return 0

    const variants = flattenYoloPlanVariants(planToUse)
    if (variants.length === 0) {
      setFormError('No queueable shots. Build a plan first.')
      return 0
    }

    const targets = Array.from(new Set(
      (Array.isArray(targetWorkflowIds) && targetWorkflowIds.length > 0
        ? targetWorkflowIds
        : yoloSelectedVideoWorkflowIds)
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    ))
    if (targets.length === 0) {
      setFormError('Choose a video workflow before queueing videos.')
      return 0
    }
    const usesCustomMusicVideoWorkflow = isYoloMusicMode && targets.includes(CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
    if (usesCustomMusicVideoWorkflow && !yoloMusicCustomVideoValidation.ok) {
      setFormError(yoloMusicCustomVideoValidation.message || 'Load and validate a custom video workflow before queueing.')
      return 0
    }
    const dependencyTargets = targets.filter((id) => id !== CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
    if (dependencyTargets.length > 0) {
      const depsOk = await validateDependenciesForQueue(
        dependencyTargets,
        sourceLabel
      )
      if (!depsOk) return 0
    }

    if (targets.length > 1 && !skipConfirm) {
      const estimatedJobs = variants.length * targets.length
      const confirmed = await confirmLargeQueueBatch(estimatedJobs, 'video')
      if (!confirmed) {
        setFormError('Queue cancelled')
        return 0
      }
    }

    let totalQueued = 0
    for (const targetWorkflowId of targets) {
      totalQueued += await queueYoloVideoVariants(variants, {
        workflowId: targetWorkflowId,
        allowExistingDoneKeys,
        skipConfirm: skipConfirm || targets.length > 1,
        suppressEmptyError: targets.length > 1,
        resolutionOverride,
        videoReferenceAssetIds,
        sourceLabel: targets.length > 1
          ? `${sourceLabel} (${getWorkflowDisplayLabel(targetWorkflowId)})`
          : sourceLabel,
      })
    }
    if (totalQueued === 0) {
      setFormError('No video jobs were queued. If they already completed, use Queue Shot Video for targeted reruns.')
    }
    return totalQueued
  }, [
    buildActiveYoloPlan,
    confirmLargeQueueBatch,
    isConnected,
    isYoloMusicMode,
    queueYoloVideoVariants,
    yoloActivePlanIsStale,
    validateDependenciesForQueue,
    yoloMusicCustomVideoValidation,
    yoloActivePlan,
    yoloSelectedVideoWorkflowIds,
    yoloModeLabel,
  ])

  const handleCreateStoryboardPdf = useCallback(async () => {
    if (creatingStoryboardPdf) return
    if (!currentProjectHandle) {
      setFormError('Open a project folder first so keyframe PDFs can be saved.')
      addComfyLog('error', 'Keyframe PDF export requires an open project folder.')
      return
    }

    const items = []
    const seenAssetIds = new Set()

    for (let index = 0; index < yoloQueueVariants.length; index += 1) {
      const variant = yoloQueueVariants[index]
      const asset = yoloStoryboardAssetMap.get(variant?.key)
      if (!asset?.url) continue
      if (asset?.id && seenAssetIds.has(asset.id)) continue
      if (asset?.id) seenAssetIds.add(asset.id)
      items.push({
        assetId: asset.id || variant?.key || `storyboard-${index + 1}`,
        url: asset.url,
        prompt: String(asset.prompt || variant?.storyboardPrompt || variant?.prompt || '').trim(),
        sequence: index + 1,
        itemIndex: index,
        sceneId: String(variant?.sceneId || asset?.yolo?.sceneId || ''),
        shotId: String(variant?.shotId || asset?.yolo?.shotId || ''),
        angle: String(variant?.angle || asset?.yolo?.angle || ''),
        take: Number(variant?.take ?? asset?.yolo?.take) || null,
      })
    }

    // If the active plan is empty, still allow exporting from any latest keyframe images.
    if (items.length === 0) {
      const extractNumericOrder = (value) => {
        const match = String(value || '').match(/\d+/)
        const parsed = match ? Number(match[0]) : Number.POSITIVE_INFINITY
        return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY
      }
      const fallbackAssets = Array.from(yoloStoryboardAssetMap.values()).sort((a, b) => {
        const sceneDiff = extractNumericOrder(a?.yolo?.sceneId) - extractNumericOrder(b?.yolo?.sceneId)
        if (sceneDiff !== 0) return sceneDiff
        const shotDiff = extractNumericOrder(a?.yolo?.shotId) - extractNumericOrder(b?.yolo?.shotId)
        if (shotDiff !== 0) return shotDiff
        const angleDiff = extractNumericOrder(a?.yolo?.angle) - extractNumericOrder(b?.yolo?.angle)
        if (angleDiff !== 0) return angleDiff
        const takeDiff = (Number(a?.yolo?.take) || 0) - (Number(b?.yolo?.take) || 0)
        if (takeDiff !== 0) return takeDiff
        return new Date(a?.createdAt || 0).getTime() - new Date(b?.createdAt || 0).getTime()
      })
      for (let index = 0; index < fallbackAssets.length; index += 1) {
        const asset = fallbackAssets[index]
        if (!asset?.url) continue
        if (asset?.id && seenAssetIds.has(asset.id)) continue
        if (asset?.id) seenAssetIds.add(asset.id)
        items.push({
          assetId: asset.id || `storyboard-fallback-${index + 1}`,
          url: asset.url,
          prompt: String(asset.prompt || '').trim(),
          sequence: index + 1,
          itemIndex: index,
          sceneId: String(asset?.yolo?.sceneId || ''),
          shotId: String(asset?.yolo?.shotId || ''),
          angle: String(asset?.yolo?.angle || ''),
          take: Number(asset?.yolo?.take) || null,
        })
      }
    }

    if (items.length === 0) {
      setFormError('No keyframe images found yet. Queue or re-render keyframes first, then create the PDF.')
      addComfyLog('error', 'Keyframe PDF export skipped: no keyframe images available.')
      return
    }

    setCreatingStoryboardPdf(true)
    setFormError(null)
    addComfyLog('status', `Creating keyframe PDF from ${items.length} frame${items.length === 1 ? '' : 's'}...`)
    try {
      const exported = await exportStoryboardPdfBatch({
        id: `manual_keyframe_${Date.now()}`,
        createdAt: Date.now(),
        modeKey: yoloModeKey,
        modeLabel: yoloModeLabel,
        directorLabel: yoloQueueNameLabel,
        items,
      })

      if (!exported) {
        throw new Error('Keyframe PDF export did not return a file.')
      }
      addComfyLog('ok', `Keyframe PDF saved: ${exported.fileName}`)
      openStoryboardPdfPreview(exported.url)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || 'Keyframe PDF export failed')
      setFormError(`Keyframe PDF export failed: ${message}`)
      addComfyLog('error', `Keyframe PDF export failed: ${message}`)
    } finally {
      setCreatingStoryboardPdf(false)
    }
  }, [
    addComfyLog,
    creatingStoryboardPdf,
    currentProjectHandle,
    exportStoryboardPdfBatch,
    openStoryboardPdfPreview,
    yoloModeKey,
    yoloModeLabel,
    yoloQueueNameLabel,
    yoloQueueVariants,
    yoloStoryboardAssetMap,
  ])

  const handleQueueYoloShotVideo = useCallback(async (sceneId, shotId, options = {}) => {
    const {
      planOverride = null,
      skipStaleCheck = false,
      targetWorkflowIds = null,
      resolutionOverride = null,
      videoReferenceAssetIds = [],
    } = options || {}
    if (!isConnected) return
    if (yoloActivePlanIsStale && !skipStaleCheck) {
      setFormError('Director plan is out of date. Click Build Plan again before creating shot video.')
      setDirectorSubTab('plan-script')
      return
    }
    const targets = Array.from(new Set(
      (Array.isArray(targetWorkflowIds) && targetWorkflowIds.length > 0
        ? targetWorkflowIds
        : yoloSelectedVideoWorkflowIds)
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    ))
    if (targets.length === 0) {
      setFormError('Choose a video workflow before creating shot video.')
      return
    }
    const usesCustomMusicVideoWorkflow = isYoloMusicMode && targets.includes(CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
    if (usesCustomMusicVideoWorkflow && !yoloMusicCustomVideoValidation.ok) {
      setFormError(yoloMusicCustomVideoValidation.message || 'Load and validate a custom video workflow before queueing.')
      return
    }
    const dependencyTargets = targets.filter((id) => id !== CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
    if (dependencyTargets.length > 0) {
      const depsOk = await validateDependenciesForQueue(
        dependencyTargets,
        `video re-render for ${sceneId} ${shotId}`
      )
      if (!depsOk) return
    }

    const planToUse = Array.isArray(planOverride) && planOverride.length > 0
      ? planOverride
      : (yoloActivePlan.length > 0 ? yoloActivePlan : buildActiveYoloPlan())
    if (!planToUse) return

    const variants = flattenYoloPlanVariants(planToUse)
      .filter((variant) => variant.sceneId === sceneId && variant.shotId === shotId)
    if (variants.length === 0) {
      setFormError(`No video variants found for ${sceneId} ${shotId}.`)
      return
    }

    let totalQueued = 0
    for (const targetWorkflowId of targets) {
      totalQueued += await queueYoloVideoVariants(variants, {
        workflowId: targetWorkflowId,
        allowExistingDoneKeys: true,
        skipConfirm: true,
        suppressEmptyError: targets.length > 1,
        resolutionOverride,
        videoReferenceAssetIds,
        sourceLabel: `Queued video re-render for ${sceneId} ${shotId} (${getWorkflowDisplayLabel(targetWorkflowId)})`,
      })
    }
    if (totalQueued === 0) {
      setFormError(`No video jobs queued for ${sceneId} ${shotId}. Check if target workflows are already running.`)
    }
    return totalQueued
  }, [
    buildActiveYoloPlan,
    isConnected,
    isYoloMusicMode,
    queueYoloVideoVariants,
    yoloActivePlanIsStale,
    validateDependenciesForQueue,
    yoloActivePlan,
    yoloMusicCustomVideoValidation,
    yoloSelectedVideoWorkflowIds,
  ])

  const buildMcpMusicVideoPlanReport = useCallback(() => {
    if (!isYoloMusicMode) {
      throw new Error('Open the Music Video workflow in Generate before inspecting its plan.')
    }
    if (!Array.isArray(yoloActivePlan) || yoloActivePlan.length === 0) {
      throw new Error('The Music Video workflow does not have a parsed director script yet.')
    }

    const variants = flattenYoloPlanVariants(yoloActivePlan)
    const variantByShot = new Map()
    for (const variant of variants) {
      const key = `${variant?.sceneId || ''}|${variant?.shotId || ''}`
      if (key !== '|' && !variantByShot.has(key)) variantByShot.set(key, variant)
    }
    const selectedVideoWorkflowId = String(yoloSelectedVideoWorkflowIds?.[0] || '').trim()
    const getLatestVideoAsset = (variantKey) => {
      const matches = (assets || [])
        .filter((asset) => (
          asset?.type === 'video'
          && asset?.yolo?.mode === 'music'
          && asset?.yolo?.stage === 'video'
          && (
            asset?.yolo?.variantKey === variantKey
            || asset?.yolo?.key === variantKey
            || asset?.yolo?.key === `${variantKey}::${selectedVideoWorkflowId}`
          )
          && (
            !selectedVideoWorkflowId
            || !asset?.yolo?.workflowId
            || asset?.yolo?.workflowId === selectedVideoWorkflowId
          )
        ))
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
      return matches[0] || null
    }
    let shotCount = 0
    let readyKeyframeCount = 0
    let readyVideoCount = 0
    let activeKeyframeCount = 0
    let activeVideoCount = 0

    const scenes = yoloActivePlan.map((scene, sceneIndex) => ({
      sceneId: String(scene?.id || `S${sceneIndex + 1}`),
      label: scene?.label || '',
      pass: scene?.pass || null,
      coverage: scene?.coverage || null,
      shots: (scene?.shots || []).map((shot, shotIndex) => {
        shotCount += 1
        const sceneId = String(scene?.id || `S${sceneIndex + 1}`)
        const shotId = String(shot?.id || `${sceneId}_SH${shotIndex + 1}`)
        const variant = variantByShot.get(`${sceneId}|${shotId}`) || null
        const keyframeAsset = variant?.key ? yoloStoryboardAssetMap.get(variant.key) || null : null
        const videoAsset = variant?.key ? getLatestVideoAsset(variant.key) : null
        const keyframeJob = variant?.key
          ? (generationQueue || []).find((job) => (
              job?.yolo?.stage === 'storyboard'
              && job?.yolo?.key === variant.key
              && NON_TERMINAL_JOB_STATUSES.includes(job.status)
            )) || null
          : null
        const videoJob = variant?.key
          ? (generationQueue || []).find((job) => (
              job?.yolo?.stage === 'video'
              && (job?.yolo?.variantKey === variant.key || job?.yolo?.key === variant.key || String(job?.yolo?.key || '').startsWith(`${variant.key}::`))
              && NON_TERMINAL_JOB_STATUSES.includes(job.status)
            )) || null
          : null
        if (keyframeAsset) readyKeyframeCount += 1
        if (videoAsset) readyVideoCount += 1
        if (keyframeJob) activeKeyframeCount += 1
        if (videoJob) activeVideoCount += 1
        return {
          sceneId,
          shotId,
          index: shotIndex,
          label: shot?.scriptShotLabel || shot?.label || '',
          shotType: shot?.musicShotType || variant?.musicShotType || '',
          audioStart: Number(shot?.audioStart) || 0,
          durationSeconds: Number(shot?.length || shot?.durationSeconds || variant?.durationSeconds) || 0,
          keyframePrompt: String(shot?.imageBeat || shot?.referenceImagePrompt || shot?.beat || variant?.keyframePrompt || ''),
          motionPrompt: String(shot?.shotPrompt || shot?.videoBeat || shot?.beat || variant?.videoPrompt || ''),
          camera: String(shot?.camera || shot?.cameraDirection || ''),
          artist: String(shot?.artist || ''),
          variantKey: variant?.key || '',
          keyframe: keyframeAsset ? {
            assetId: keyframeAsset.id,
            name: keyframeAsset.name || '',
            workflowId: String(keyframeAsset?.yolo?.storyboardWorkflowId || keyframeAsset.workflowId || ''),
            createdAt: keyframeAsset.createdAt || null,
          } : null,
          video: videoAsset ? {
            assetId: videoAsset.id,
            name: videoAsset.name || '',
            workflowId: String(videoAsset?.yolo?.workflowId || videoAsset.workflowId || ''),
            createdAt: videoAsset.createdAt || null,
          } : null,
          activeKeyframeJob: keyframeJob ? {
            id: keyframeJob.id,
            status: keyframeJob.status,
            progress: Number(keyframeJob.progress) || 0,
          } : null,
          activeVideoJob: videoJob ? {
            id: videoJob.id,
            status: videoJob.status,
            progress: Number(videoJob.progress) || 0,
            workflowId: videoJob.workflowId || '',
          } : null,
        }
      }),
    }))

    return {
      planIsStale: Boolean(yoloActivePlanIsStale),
      connected: Boolean(isConnected),
      selectedKeyframeWorkflow: {
        id: String(yoloStoryboardWorkflowId || ''),
        label: getWorkflowDisplayLabel(yoloStoryboardWorkflowId) || String(yoloStoryboardWorkflowId || ''),
      },
      selectedVideoWorkflows: (yoloSelectedVideoWorkflowIds || []).map((id) => ({
        id,
        label: getWorkflowDisplayLabel(id) || id,
      })),
      output: {
        imageResolution: {
          width: Number(effectiveImageResolution?.width) || null,
          height: Number(effectiveImageResolution?.height) || null,
        },
        videoResolution: {
          width: Number(resolution?.width) || null,
          height: Number(resolution?.height) || null,
        },
        videoFps: Number(yoloVideoFps) || null,
      },
      audio: yoloMusicAudioAsset ? {
        assetId: yoloMusicAudioAsset.id,
        name: yoloMusicAudioAsset.name || '',
        kind: yoloMusicAudioKind || '',
        durationSeconds: Number(yoloMusicSongDurationSeconds || yoloMusicAudioAsset?.duration) || null,
      } : null,
      summary: {
        sceneCount: scenes.length,
        shotCount,
        readyKeyframeCount,
        missingKeyframeCount: Math.max(0, shotCount - readyKeyframeCount),
        readyVideoCount,
        missingVideoCount: Math.max(0, shotCount - readyVideoCount),
        activeKeyframeCount,
        activeVideoCount,
      },
      scenes,
    }
  }, [
    assets,
    effectiveImageResolution,
    generationQueue,
    isConnected,
    isYoloMusicMode,
    resolution,
    yoloActivePlan,
    yoloActivePlanIsStale,
    yoloMusicAudioAsset,
    yoloMusicAudioKind,
    yoloMusicSongDurationSeconds,
    yoloSelectedVideoWorkflowIds,
    yoloStoryboardAssetMap,
    yoloStoryboardWorkflowId,
    yoloVideoFps,
  ])

  const buildMcpMusicVideoVideoReport = useCallback((sceneId, shotId) => {
    const targetSceneId = String(sceneId || '').trim()
    const targetShotId = String(shotId || '').trim()
    if (!targetSceneId || !targetShotId) {
      throw new Error('Both sceneId and shotId are required.')
    }
    if (!isYoloMusicMode) {
      throw new Error('Open the Music Video workflow in Generate before inspecting a Step 5 video.')
    }
    if (!Array.isArray(yoloActivePlan) || yoloActivePlan.length === 0) {
      throw new Error('The Music Video workflow does not have a parsed director script yet.')
    }

    const scene = yoloActivePlan.find((entry) => String(entry?.id || '') === targetSceneId)
    const shot = scene?.shots?.find((entry) => String(entry?.id || '') === targetShotId)
    const variants = flattenYoloPlanVariants(yoloActivePlan)
      .filter((variant) => variant.sceneId === targetSceneId && variant.shotId === targetShotId)
    if (!scene || !shot || variants.length === 0) {
      throw new Error(`No Music Video video variants found for ${targetSceneId} ${targetShotId}.`)
    }

    const selectedWorkflowIds = Array.from(new Set(
      (yoloSelectedVideoWorkflowIds || []).map((id) => String(id || '').trim()).filter(Boolean)
    ))
    const summarizeImageAsset = (asset) => asset ? {
      id: asset.id,
      name: asset.name || '',
      absolutePath: asset.absolutePath || '',
      createdAt: asset.createdAt || null,
      width: Number(asset.width ?? asset.settings?.width) || null,
      height: Number(asset.height ?? asset.settings?.height) || null,
      workflowId: String(asset?.yolo?.storyboardWorkflowId || asset.workflowId || ''),
    } : null
    const summarizeVideoAsset = (asset) => asset ? {
      id: asset.id,
      name: asset.name || '',
      absolutePath: asset.absolutePath || '',
      createdAt: asset.createdAt || null,
      width: Number(asset.width ?? asset.settings?.width) || null,
      height: Number(asset.height ?? asset.settings?.height) || null,
      durationSeconds: Number(asset.duration ?? asset.settings?.duration) || null,
      fps: Number(asset.fps ?? asset.settings?.fps) || null,
      workflowId: String(asset?.yolo?.workflowId || asset.workflowId || ''),
      posterPath: String(asset?.poster?.posterPath || ''),
    } : null

    const variantReports = []
    for (const variant of variants) {
      const keyframeAsset = yoloStoryboardAssetMap.get(variant.key) || null
      for (const workflowId of selectedWorkflowIds) {
        const scopedKey = `${variant.key}::${workflowId}`
        const activeJobs = (generationQueue || [])
          .filter((job) => (
            job?.yolo?.stage === 'video'
            && (
              job?.yolo?.key === scopedKey
              || (
                job?.yolo?.variantKey === variant.key
                && (!job?.yolo?.workflowId || job?.yolo?.workflowId === workflowId)
              )
            )
            && NON_TERMINAL_JOB_STATUSES.includes(job.status)
          ))
          .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
        const assetHistory = (assets || [])
          .filter((asset) => (
            asset?.type === 'video'
            && asset?.yolo?.mode === 'music'
            && asset?.yolo?.stage === 'video'
            && (
              asset?.yolo?.key === scopedKey
              || (
                (asset?.yolo?.variantKey === variant.key || asset?.yolo?.key === variant.key)
                && (!asset?.yolo?.workflowId || asset?.yolo?.workflowId === workflowId)
              )
            )
          ))
          .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
          .slice(0, 10)
          .map(summarizeVideoAsset)
        const durationOptions = getVideoDurationPresets(workflowId)
        const requestedDuration = Number(shot?.length || shot?.durationSeconds || variant?.durationSeconds) || 3
        const mappedDuration = durationOptions.reduce((closest, candidate) => (
          Math.abs(candidate - requestedDuration) < Math.abs(closest - requestedDuration) ? candidate : closest
        ), durationOptions[0])
        const customFpsWorkflowIds = new Set(['wan22-i2v', 'ltx23-i2v', 'ltx23-ia2v', 'ltx23-id-lora', MUSIC_VIDEO_SHOT_WORKFLOW_ID, CUSTOM_MUSIC_VIDEO_WORKFLOW_ID])
        variantReports.push({
          key: variant.key,
          scopedKey,
          angle: variant.angle || '',
          take: variant.take || 1,
          workflowId,
          workflowLabel: getWorkflowDisplayLabel(workflowId) || workflowId,
          prompt: String(shot?.shotPrompt || shot?.videoBeat || shot?.beat || variant?.videoPrompt || variant?.prompt || ''),
          audioStart: Number(shot?.audioStart) || 0,
          requestedDurationSeconds: requestedDuration,
          mappedDurationSeconds: mappedDuration,
          requestedFps: customFpsWorkflowIds.has(workflowId) ? (Number(yoloVideoFps) || 24) : null,
          inputKeyframe: summarizeImageAsset(keyframeAsset),
          activeJob: activeJobs[0] ? {
            id: activeJobs[0].id,
            status: activeJobs[0].status,
            progress: Number(activeJobs[0].progress) || 0,
            workflowId: activeJobs[0].workflowId || '',
            workflowLabel: activeJobs[0].workflowLabel || '',
            error: activeJobs[0].error || '',
          } : null,
          latestAsset: assetHistory[0] || null,
          assetHistory,
        })
      }
    }

    const blockedReasons = []
    if (!isConnected) blockedReasons.push('ComfyUI is not connected.')
    if (yoloActivePlanIsStale) blockedReasons.push('The director script is out of date. Parse it again before regenerating videos.')
    if (selectedWorkflowIds.length === 0) blockedReasons.push('No Step 5 video workflow is selected.')
    if (
      selectedWorkflowIds.includes(CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
      && !yoloMusicCustomVideoValidation?.ok
    ) {
      blockedReasons.push(
        yoloMusicCustomVideoValidation?.message
          || 'The selected custom video workflow is not ready.'
      )
    }
    for (const variant of variantReports) {
      if (!variant.inputKeyframe) blockedReasons.push(`${variant.key} needs a generated Step 4 keyframe first.`)
      if (variant.activeJob) blockedReasons.push(`${variant.scopedKey} is already ${variant.activeJob.status}.`)
      if (variant.workflowId === MUSIC_VIDEO_SHOT_WORKFLOW_ID && !yoloMusicAudioAsset) {
        blockedReasons.push(`${variant.workflowLabel} needs the song audio asset from Step 1.`)
      }
    }

    return {
      sceneId: targetSceneId,
      shotId: targetShotId,
      sceneLabel: scene.label || '',
      shotLabel: shot.scriptShotLabel || shot.label || '',
      shotType: shot.musicShotType || variants[0]?.musicShotType || '',
      motionPrompt: String(shot?.shotPrompt || shot?.videoBeat || shot?.beat || variants[0]?.videoPrompt || ''),
      selectedWorkflowIds,
      resolution: {
        width: Number(resolution?.width) || null,
        height: Number(resolution?.height) || null,
      },
      connected: Boolean(isConnected),
      planIsStale: Boolean(yoloActivePlanIsStale),
      variantCount: variantReports.length,
      canRegenerate: blockedReasons.length === 0,
      blockedReasons: Array.from(new Set(blockedReasons)),
      variants: variantReports,
    }
  }, [
    assets,
    generationQueue,
    isConnected,
    isYoloMusicMode,
    resolution,
    yoloActivePlan,
    yoloActivePlanIsStale,
    yoloMusicAudioAsset,
    yoloMusicCustomVideoValidation,
    yoloSelectedVideoWorkflowIds,
    yoloStoryboardAssetMap,
    yoloVideoFps,
  ])

  const buildMcpMusicVideoSessionReport = useCallback(() => {
    const summarizeProjectAsset = (asset) => asset ? {
      id: asset.id,
      name: asset.name || '',
      type: asset.type || '',
      durationSeconds: Number(asset.duration ?? asset.settings?.duration) || null,
      width: Number(asset.width ?? asset.settings?.width) || null,
      height: Number(asset.height ?? asset.settings?.height) || null,
      createdAt: asset.createdAt || asset.imported || null,
    } : null
    const summarizePass = (entry, active = false) => ({
      id: entry.id,
      label: entry.label || '',
      passType: entry.passType || 'alt_performance',
      variantDescriptor: entry.variantDescriptor || '',
      active,
      hasScript: Boolean(String(entry.script || '').trim()),
      scriptLength: String(entry.script || '').length,
      sceneCount: Array.isArray(entry.plan) ? entry.plan.length : 0,
      shotCount: Array.isArray(entry.plan)
        ? entry.plan.reduce((count, scene) => count + (Array.isArray(scene?.shots) ? scene.shots.length : 0), 0)
        : 0,
      planIsStale: Boolean(yoloMusicAltPlanStaleness[entry.id]),
    })
    const lyricsText = String(yoloMusicLyrics || '')
    const providedLyricsText = String(yoloMusicProvidedLyrics || '')
    return {
      active: Boolean(isYoloMusicMode),
      agentSession: normalizeMusicVideoAgentSession(yoloMusicAgentSession),
      song: {
        asset: summarizeProjectAsset(yoloMusicAudioAsset),
        audioKind: yoloMusicAudioKind,
        asrLanguage: yoloMusicAsrLanguage,
        targetDurationSeconds: Number(yoloMusicTargetDuration) || null,
        detectedDurationSeconds: Number(yoloMusicSongDurationSeconds) || null,
        alignProvidedLyrics: Boolean(yoloMusicAlignProvidedLyrics),
        providedLyrics: providedLyricsText,
        lyricsOrSrt: lyricsText,
        lyricsFormat: detectTimedLyricsFormat(lyricsText) || (providedLyricsText ? 'plain' : 'empty'),
        transcriptionRunning: Boolean(yoloMusicTranscribingSrt),
        transcriptionStatus: yoloMusicTranscriptionStatus || '',
      },
      creativeDirection: {
        concept: yoloMusicConcept || '',
        styleNotes: yoloMusicStyleNotes || '',
      },
      cast: (yoloMusicCast || []).map((entry) => ({
        ...entry,
        asset: summarizeProjectAsset(assets.find((asset) => asset?.id === entry?.assetId) || null),
      })),
      workflows: {
        keyframe: {
          id: yoloMusicKeyframeWorkflowId,
          label: getWorkflowDisplayLabel(yoloMusicKeyframeWorkflowId) || yoloMusicKeyframeWorkflowId,
        },
        video: {
          id: yoloMusicVideoWorkflowId,
          label: getWorkflowDisplayLabel(yoloMusicVideoWorkflowId) || yoloMusicVideoWorkflowId,
        },
      },
      output: {
        width: Number(resolution?.width) || null,
        height: Number(resolution?.height) || null,
        imageWidth: Number(effectiveImageResolution?.width) || null,
        imageHeight: Number(effectiveImageResolution?.height) || null,
        fps: Number(yoloVideoFps) || null,
      },
      director: {
        activePassId: yoloMusicActiveScriptId || 'master',
        master: {
          id: 'master',
          label: 'Master Performance',
          active: !yoloMusicActiveScriptId,
          hasScript: Boolean(String(yoloMusicScript || '').trim()),
          scriptLength: String(yoloMusicScript || '').length,
          sceneCount: yoloMusicPlan.length,
          shotCount: yoloMusicPlan.reduce((count, scene) => count + (Array.isArray(scene?.shots) ? scene.shots.length : 0), 0),
          planIsStale: Boolean(yoloMusicPlanIsStale),
        },
        passes: yoloMusicAltScripts.map((entry) => summarizePass(entry, entry.id === yoloMusicActiveScriptId)),
        activePlanSceneCount: yoloActivePlan.length,
        activePlanShotCount: yoloActivePlan.reduce((count, scene) => count + (Array.isArray(scene?.shots) ? scene.shots.length : 0), 0),
        activePlanIsStale: Boolean(yoloActivePlanIsStale),
        warnings: yoloMusicActiveTargetPlanWarnings,
      },
      queue: {
        activeJobCount: generationQueue.filter((job) => NON_TERMINAL_JOB_STATUSES.includes(job?.status)).length,
        musicVideoJobCount: generationQueue.filter((job) => job?.yolo?.mode === 'music').length,
      },
      project: {
        name: currentProject?.name || '',
        path: typeof currentProjectHandle === 'string' ? currentProjectHandle : null,
      },
    }
  }, [
    assets,
    currentProject?.name,
    currentProjectHandle,
    effectiveImageResolution,
    generationQueue,
    isYoloMusicMode,
    resolution,
    yoloActivePlan,
    yoloActivePlanIsStale,
    yoloMusicActiveScriptId,
    yoloMusicAgentSession,
    yoloMusicAlignProvidedLyrics,
    yoloMusicAltPlanStaleness,
    yoloMusicAltScripts,
    yoloMusicAsrLanguage,
    yoloMusicAudioAsset,
    yoloMusicAudioKind,
    yoloMusicCast,
    yoloMusicConcept,
    yoloMusicKeyframeWorkflowId,
    yoloMusicLyrics,
    yoloMusicPlan,
    yoloMusicPlanIsStale,
    yoloMusicProvidedLyrics,
    yoloMusicSongDurationSeconds,
    yoloMusicStyleNotes,
    yoloMusicTargetDuration,
    yoloMusicTranscribingSrt,
    yoloMusicTranscriptionStatus,
    yoloMusicVideoWorkflowId,
    yoloMusicActiveTargetPlanWarnings,
    yoloMusicScript,
    yoloVideoFps,
  ])

  const resolveMcpMusicVideoShotTargets = useCallback((detail = {}, stage = 'keyframe') => {
    const allShots = []
    for (const scene of yoloActivePlan || []) {
      for (const shot of scene?.shots || []) {
        allShots.push({
          sceneId: String(scene?.id || ''),
          shotId: String(shot?.id || ''),
          label: shot?.scriptShotLabel || shot?.label || '',
        })
      }
    }
    const scope = String(detail.scope || 'missing').trim().toLowerCase()
    if (!['missing', 'all', 'selected'].includes(scope)) {
      throw new Error('scope must be missing, all, or selected.')
    }
    if (scope === 'selected') {
      const requested = Array.isArray(detail.shots) ? detail.shots : []
      const requestedKeys = new Set(requested.map((shot) => `${shot?.sceneId || ''}|${shot?.shotId || ''}`))
      const targets = allShots.filter((shot) => requestedKeys.has(`${shot.sceneId}|${shot.shotId}`))
      if (targets.length !== requestedKeys.size) {
        throw new Error('One or more selected sceneId/shotId pairs were not found in the active Music Video plan.')
      }
      return { scope, targets }
    }
    if (scope === 'all') return { scope, targets: allShots }

    const report = buildMcpMusicVideoPlanReport()
    const targets = report.scenes.flatMap((scene) => scene.shots
      .filter((shot) => stage === 'video' ? !shot.video : !shot.keyframe)
      .map((shot) => ({ sceneId: shot.sceneId, shotId: shot.shotId, label: shot.label || '' })))
    return { scope, targets }
  }, [buildMcpMusicVideoPlanReport, yoloActivePlan])

  useEffect(() => {
    const eventName = 'comfystudio-mcp-music-video-workflow'
    const handler = async (event) => {
      const detail = event?.detail || {}
      const respond = typeof detail.respond === 'function' ? detail.respond : () => {}
      const operation = String(detail.operation || '').trim().toLowerCase()
      try {
        if (operation === 'get-session') {
          respond({
            success: true,
            operation,
            session: buildMcpMusicVideoSessionReport(),
            message: 'Read the current Music Video creation session.',
          })
          return
        }
        if (operation === 'configure') {
          const previewOnly = detail.previewOnly !== false
          const changes = {}
          let nextAudioAsset = yoloMusicAudioAsset
          if (Object.prototype.hasOwnProperty.call(detail, 'audioAssetId')) {
            nextAudioAsset = detail.audioAssetId
              ? assets.find((asset) => asset?.id === detail.audioAssetId) || null
              : null
            if (detail.audioAssetId && !nextAudioAsset) throw new Error(`Audio asset ${detail.audioAssetId} was not found.`)
            if (nextAudioAsset && nextAudioAsset.type !== 'audio') throw new Error('audioAssetId must reference an audio asset.')
            changes.audioAssetId = nextAudioAsset?.id || null
          }
          const nextAudioKind = Object.prototype.hasOwnProperty.call(detail, 'audioKind')
            ? String(detail.audioKind || '').trim()
            : yoloMusicAudioKind
          if (!['mixed_track', 'vocal_stem', 'instrumental'].includes(nextAudioKind)) {
            throw new Error('audioKind must be mixed_track, vocal_stem, or instrumental.')
          }
          if (Object.prototype.hasOwnProperty.call(detail, 'audioKind')) changes.audioKind = nextAudioKind

          const nextKeyframeWorkflowId = Object.prototype.hasOwnProperty.call(detail, 'keyframeWorkflowId')
            ? String(detail.keyframeWorkflowId || '').trim()
            : yoloMusicKeyframeWorkflowId
          if (!YOLO_MUSIC_KEYFRAME_WORKFLOW_OPTIONS.some((option) => option.id === nextKeyframeWorkflowId)) {
            throw new Error(`Unsupported Music Video keyframe workflow: ${nextKeyframeWorkflowId || 'empty'}.`)
          }
          if (Object.prototype.hasOwnProperty.call(detail, 'keyframeWorkflowId')) changes.keyframeWorkflowId = nextKeyframeWorkflowId

          const nextVideoWorkflowId = Object.prototype.hasOwnProperty.call(detail, 'videoWorkflowId')
            ? String(detail.videoWorkflowId || '').trim()
            : yoloMusicVideoWorkflowId
          if (!YOLO_MUSIC_VIDEO_WORKFLOW_OPTIONS.some((option) => option.id === nextVideoWorkflowId)) {
            throw new Error(`Unsupported Music Video video workflow: ${nextVideoWorkflowId || 'empty'}.`)
          }
          if (Object.prototype.hasOwnProperty.call(detail, 'videoWorkflowId')) changes.videoWorkflowId = nextVideoWorkflowId

          const aspect = String(detail.aspectRatio || '').trim()
          const preset = String(detail.resolutionPreset || '').trim()
          let nextResolution = null
          if (Number(detail.width) > 0 && Number(detail.height) > 0) {
            nextResolution = {
              width: Math.max(16, Math.round(Number(detail.width))),
              height: Math.max(16, Math.round(Number(detail.height))),
            }
          } else if (aspect || preset) {
            const effectiveAspect = aspect || (
              Number(resolution?.height) > Number(resolution?.width)
                ? 'vertical_9x16'
                : Number(resolution?.height) === Number(resolution?.width)
                  ? 'square_1x1'
                  : 'landscape_16x9'
            )
            const effectivePreset = preset || (Math.max(Number(resolution?.width), Number(resolution?.height)) > 1280 ? '1080p' : '720p')
            if (!['landscape_16x9', 'vertical_9x16', 'square_1x1'].includes(effectiveAspect)) {
              throw new Error('aspectRatio must be landscape_16x9, vertical_9x16, or square_1x1.')
            }
            if (!['720p', '1080p'].includes(effectivePreset)) {
              throw new Error('resolutionPreset must be 720p or 1080p.')
            }
            const longEdge = effectivePreset === '1080p' ? 1920 : 1280
            const shortEdge = effectivePreset === '1080p' ? 1080 : 720
            nextResolution = effectiveAspect === 'vertical_9x16'
              ? { width: shortEdge, height: longEdge }
              : effectiveAspect === 'square_1x1'
                ? { width: shortEdge, height: shortEdge }
                : { width: longEdge, height: shortEdge }
          }
          if (nextResolution) changes.resolution = nextResolution

          const nextFps = Object.prototype.hasOwnProperty.call(detail, 'fps') ? Number(detail.fps) : Number(yoloVideoFps)
          if (![24, 25, 30].includes(nextFps)) throw new Error('fps must be 24, 25, or 30.')
          if (Object.prototype.hasOwnProperty.call(detail, 'fps')) changes.fps = nextFps

          const textUpdates = [
            ['asrLanguage', yoloMusicAsrLanguage],
            ['lyricsOrSrt', yoloMusicLyrics],
            ['providedLyrics', yoloMusicProvidedLyrics],
            ['concept', yoloMusicConcept],
            ['styleNotes', yoloMusicStyleNotes],
          ]
          for (const [key, currentValue] of textUpdates) {
            if (Object.prototype.hasOwnProperty.call(detail, key)) changes[key] = String(detail[key] ?? currentValue)
          }
          if (Object.prototype.hasOwnProperty.call(detail, 'alignProvidedLyrics')) {
            changes.alignProvidedLyrics = Boolean(detail.alignProvidedLyrics)
          }
          if (Object.prototype.hasOwnProperty.call(detail, 'targetDurationSeconds')) {
            const value = Number(detail.targetDurationSeconds)
            if (!Number.isFinite(value) || value <= 0) throw new Error('targetDurationSeconds must be greater than zero.')
            changes.targetDurationSeconds = value
          }
          changes.activate = detail.activate !== false

          if (previewOnly) {
            respond({
              success: true,
              previewOnly: true,
              operation,
              changes,
              current: buildMcpMusicVideoSessionReport(),
              message: 'Previewed the Music Video configuration. No settings were changed.',
            })
            return
          }

          if (changes.activate) {
            setGenerationMode('yolo')
            setYoloCreationType('music')
          }
          if (Object.prototype.hasOwnProperty.call(changes, 'audioAssetId')) setYoloMusicAudioAssetId(changes.audioAssetId)
          if (Object.prototype.hasOwnProperty.call(changes, 'audioKind')) setYoloMusicAudioKind(changes.audioKind)
          if (Object.prototype.hasOwnProperty.call(changes, 'asrLanguage')) setYoloMusicAsrLanguage(changes.asrLanguage)
          if (Object.prototype.hasOwnProperty.call(changes, 'lyricsOrSrt')) setYoloMusicLyrics(changes.lyricsOrSrt)
          if (Object.prototype.hasOwnProperty.call(changes, 'providedLyrics')) setYoloMusicProvidedLyrics(changes.providedLyrics)
          if (Object.prototype.hasOwnProperty.call(changes, 'alignProvidedLyrics')) setYoloMusicAlignProvidedLyrics(changes.alignProvidedLyrics)
          if (Object.prototype.hasOwnProperty.call(changes, 'concept')) setYoloMusicConcept(changes.concept)
          if (Object.prototype.hasOwnProperty.call(changes, 'styleNotes')) setYoloMusicStyleNotes(changes.styleNotes)
          if (Object.prototype.hasOwnProperty.call(changes, 'targetDurationSeconds')) setYoloMusicTargetDuration(changes.targetDurationSeconds)
          if (Object.prototype.hasOwnProperty.call(changes, 'keyframeWorkflowId')) setYoloMusicKeyframeWorkflowId(changes.keyframeWorkflowId)
          if (Object.prototype.hasOwnProperty.call(changes, 'videoWorkflowId')) setYoloMusicVideoWorkflowId(changes.videoWorkflowId)
          if (changes.resolution) {
            setResolution(changes.resolution)
            setImageResolution(changes.resolution)
          }
          if (Object.prototype.hasOwnProperty.call(changes, 'fps')) {
            setFps(changes.fps)
            setYoloVideoFps(changes.fps)
          }
          setFormError(null)
          respond({
            success: true,
            previewOnly: false,
            operation,
            changes,
            message: 'Updated the Music Video setup in the Director workspace.',
          })
          return
        }
        if (operation === 'update-session') {
          const previewOnly = detail.previewOnly !== false
          const current = normalizeMusicVideoAgentSession(yoloMusicAgentSession)
          const mode = String(detail.mode || 'merge').trim().toLowerCase()
          if (!['merge', 'replace'].includes(mode)) throw new Error('mode must be merge or replace.')
          const patch = detail.session && typeof detail.session === 'object' ? detail.session : detail
          const next = normalizeMusicVideoAgentSession({
            ...(mode === 'replace' ? {} : current),
            ...patch,
            updatedAt: Date.now(),
          })
          if (!previewOnly) setYoloMusicAgentSession(next)
          respond({
            success: true,
            previewOnly,
            operation,
            before: current,
            session: next,
            message: previewOnly
              ? 'Previewed the Music Video agent-session update.'
              : 'Saved the Music Video agent-session checkpoint.',
          })
          return
        }
        if (operation === 'manage-cast') {
          const previewOnly = detail.previewOnly !== false
          const action = String(detail.action || '').trim().toLowerCase()
          if (!['add', 'update', 'remove', 'replace', 'clear'].includes(action)) {
            throw new Error('action must be add, update, remove, replace, or clear.')
          }
          const normalizeEntry = (entry = {}, index = 0, fallback = {}) => {
            const assetId = Object.prototype.hasOwnProperty.call(entry, 'assetId')
              ? (entry.assetId || null)
              : (fallback.assetId || null)
            const asset = assetId ? assets.find((item) => item?.id === assetId) || null : null
            if (assetId && !asset) throw new Error(`Cast image asset ${assetId} was not found.`)
            if (asset && asset.type !== 'image') throw new Error(`Cast asset ${assetId} must be an image.`)
            const label = String(entry.label ?? entry.name ?? fallback.label ?? '').trim()
            const slug = normalizeCastSlug(String(entry.slug ?? fallback.slug ?? label))
            return {
              id: String(entry.id || fallback.id || `cast-${Date.now()}-${index}`),
              slug,
              label,
              assetId,
              role: String(entry.role ?? fallback.role ?? (index === 0 ? 'lead' : 'co_lead')).trim() || 'lead',
              notes: String(entry.notes ?? fallback.notes ?? '').trim().slice(0, 500),
            }
          }
          let nextCast = [...(yoloMusicCast || [])]
          if (action === 'clear') nextCast = []
          if (action === 'replace') {
            if (!Array.isArray(detail.entries)) throw new Error('entries is required when action is replace.')
            nextCast = detail.entries.map((entry, index) => normalizeEntry(entry, index))
          }
          if (action === 'add') {
            nextCast.push(normalizeEntry(detail.entry || detail, nextCast.length))
          }
          if (action === 'update') {
            const castId = String(detail.castId || detail.entry?.id || '').trim()
            const index = nextCast.findIndex((entry) => entry.id === castId)
            if (index < 0) throw new Error(`Cast member ${castId || 'unknown'} was not found.`)
            nextCast[index] = normalizeEntry(detail.entry || detail, index, nextCast[index])
          }
          if (action === 'remove') {
            const castId = String(detail.castId || '').trim()
            if (!nextCast.some((entry) => entry.id === castId)) throw new Error(`Cast member ${castId || 'unknown'} was not found.`)
            nextCast = nextCast.filter((entry) => entry.id !== castId)
          }
          if (!previewOnly) {
            setYoloMusicCast(nextCast)
            setYoloMusicArtistAssetId(nextCast[0]?.assetId || null)
          }
          respond({
            success: true,
            previewOnly,
            operation,
            action,
            cast: nextCast,
            message: previewOnly ? 'Previewed the Music Video cast update.' : 'Updated the Music Video cast.',
          })
          return
        }
        if (operation === 'queue-character-asset') {
          const previewOnly = detail.previewOnly !== false
          const stage = String(detail.stage || 'portrait').trim().toLowerCase()
          if (!['portrait', 'character_sheet'].includes(stage)) {
            throw new Error('stage must be portrait or character_sheet.')
          }
          const inputAssetId = String(detail.inputAssetId || '').trim()
          const inputAsset = inputAssetId ? assets.find((asset) => asset?.id === inputAssetId) || null : null
          if (stage === 'character_sheet' && !inputAsset) throw new Error('inputAssetId is required for a character sheet.')
          if (inputAsset && inputAsset.type !== 'image') throw new Error('inputAssetId must reference an image asset.')
          const name = String(detail.name || 'Character').trim()
          const assetPrefix = normalizeCastSlug(detail.assetPrefix || name) || 'person'
          const workflowId = stage === 'portrait' ? 'z-image-turbo' : 'multi-angles'
          const promptText = String(detail.prompt || '').trim() || (
            stage === 'portrait'
              ? `${name} cinematic portrait, clean single character reference image`
              : `${name} character sheet with front, side, 3/4, expressions, and wardrobe consistency.`
          )
          const plan = {
            stage,
            workflowId,
            workflowLabel: stage === 'portrait' ? 'Z Image Turbo' : 'Multiple Angles (Characters)',
            prompt: promptText,
            inputAssetId: inputAsset?.id || null,
            assetPrefix,
            resolution: {
              width: Math.max(16, Math.round(Number(detail.width) || Number(imageResolution?.width) || 1024)),
              height: Math.max(16, Math.round(Number(detail.height) || Number(imageResolution?.height) || 1024)),
            },
          }
          if (previewOnly) {
            respond({
              success: true,
              previewOnly: true,
              operation,
              plan,
              message: `Previewed the ${stage === 'portrait' ? 'portrait' : 'character sheet'} generation. Nothing was queued.`,
            })
            return
          }
          if (!isConnected) throw new Error('ComfyUI is not connected.')
          const job = queuePeopleWizardJob({
            workflowId,
            workflowLabel: plan.workflowLabel,
            prompt: promptText,
            negativePrompt: String(detail.negativePrompt || '').trim(),
            seed: detail.seed,
            resolution: plan.resolution,
            needsImage: stage === 'character_sheet',
            inputAssetId: inputAsset?.id || null,
            peopleWizard: {
              stage: stage === 'portrait' ? 'image' : 'sheet',
              baseAssetId: inputAsset?.id || null,
              autoCreateAngleSheet: stage === 'character_sheet',
              assetPrefix,
              source: 'mcp',
            },
          })
          respond({
            success: true,
            previewOnly: false,
            operation,
            plan,
            job: { id: job.id, status: job.status, workflowId: job.workflowId },
            message: `Queued ${plan.workflowLabel} for ${name}.`,
          })
          return
        }
        if (operation === 'manage-pass') {
          const previewOnly = detail.previewOnly !== false
          const action = String(detail.action || '').trim().toLowerCase()
          if (!['create', 'update', 'remove', 'activate'].includes(action)) {
            throw new Error('action must be create, update, remove, or activate.')
          }
          let nextPasses = [...yoloMusicAltScripts]
          let nextActiveId = yoloMusicActiveScriptId
          let affectedPass = null
          const targetId = String(detail.passId || '').trim()
          if (action === 'create') {
            const passType = String(detail.passType || 'alt_performance').trim()
            if (!['alt_performance', 'environmental_broll', 'detail_broll'].includes(passType)) {
              throw new Error('passType must be alt_performance, environmental_broll, or detail_broll.')
            }
            affectedPass = {
              id: targetId || `alt-script-${Date.now()}-${nextPasses.length}`,
              passType,
              label: String(detail.label || (
                passType === 'environmental_broll' ? 'Environmental B-roll'
                  : passType === 'detail_broll' ? 'Detail B-roll'
                    : `Alt Performance ${nextPasses.filter((entry) => entry.passType === 'alt_performance').length + 1}`
              )).trim().slice(0, 80),
              variantDescriptor: String(detail.variantDescriptor || '').trim(),
              script: String(detail.script || ''),
              createdAt: Date.now(),
              plan: [],
              planSignature: '',
              planWarnings: [],
            }
            nextPasses.push(affectedPass)
            if (detail.activate !== false) nextActiveId = affectedPass.id
          } else if (action === 'activate' && (targetId === 'master' || !targetId)) {
            nextActiveId = null
          } else {
            const index = nextPasses.findIndex((entry) => entry.id === targetId)
            if (index < 0) throw new Error(`Music Video pass ${targetId || 'unknown'} was not found.`)
            if (action === 'remove') {
              affectedPass = nextPasses[index]
              nextPasses.splice(index, 1)
              if (nextActiveId === targetId) nextActiveId = null
            } else if (action === 'activate') {
              affectedPass = nextPasses[index]
              nextActiveId = targetId
            } else {
              const patch = detail.pass && typeof detail.pass === 'object' ? detail.pass : detail
              const passType = String(patch.passType ?? nextPasses[index].passType)
              if (!['alt_performance', 'environmental_broll', 'detail_broll'].includes(passType)) {
                throw new Error('passType must be alt_performance, environmental_broll, or detail_broll.')
              }
              affectedPass = {
                ...nextPasses[index],
                passType,
                label: String(patch.label ?? nextPasses[index].label).trim().slice(0, 80),
                variantDescriptor: String(patch.variantDescriptor ?? nextPasses[index].variantDescriptor).trim(),
                script: String(patch.script ?? nextPasses[index].script),
                plan: Object.prototype.hasOwnProperty.call(patch, 'script') ? [] : nextPasses[index].plan,
                planSignature: Object.prototype.hasOwnProperty.call(patch, 'script') ? '' : nextPasses[index].planSignature,
                planWarnings: Object.prototype.hasOwnProperty.call(patch, 'script') ? [] : nextPasses[index].planWarnings,
              }
              nextPasses[index] = affectedPass
            }
          }
          if (!previewOnly) {
            setYoloMusicAltScripts(nextPasses)
            setYoloMusicActiveScriptId(nextActiveId)
          }
          respond({
            success: true,
            previewOnly,
            operation,
            action,
            activePassId: nextActiveId || 'master',
            affectedPass,
            passes: nextPasses,
            message: previewOnly ? 'Previewed the Music Video pass update.' : 'Updated the Music Video pass library.',
          })
          return
        }
        if (operation === 'set-script') {
          const previewOnly = detail.previewOnly !== false
          const script = String(detail.script || '')
          if (!script.trim()) throw new Error('script is required.')
          const requestedTarget = String(detail.target || 'active').trim()
          const targetId = requestedTarget === 'master'
            ? null
            : requestedTarget === 'active'
              ? yoloMusicActiveScriptId
              : requestedTarget
          const targetPass = targetId ? yoloMusicAltScripts.find((entry) => entry.id === targetId) || null : null
          if (targetId && !targetPass) throw new Error(`Music Video pass ${targetId} was not found.`)
          const shouldParse = detail.parse !== false
          const parseResult = shouldParse ? buildMusicVideoPlanFromScript({
            script,
            lyrics: yoloMusicLyrics,
            concept: yoloMusicConcept,
            styleNotes: yoloMusicStyleNotes,
            targetDuration: yoloMusicTargetDuration,
            songDurationSeconds: yoloMusicSongDurationSeconds,
            cast: targetPass ? [] : yoloMusicResolvedCast,
          }) : { scenes: [], warnings: [] }
          if (shouldParse && (!Array.isArray(parseResult.scenes) || parseResult.scenes.length === 0)) {
            throw new Error('Could not parse the director script. Each shot needs a Shot line plus Keyframe prompt and Motion prompt fields.')
          }
          const preview = {
            target: targetId || 'master',
            scriptLength: script.length,
            parse: shouldParse,
            sceneCount: parseResult.scenes?.length || 0,
            shotCount: (parseResult.scenes || []).reduce((count, scene) => count + (scene?.shots?.length || 0), 0),
            warnings: parseResult.warnings || [],
          }
          if (previewOnly) {
            respond({
              success: true,
              previewOnly: true,
              operation,
              preview,
              message: 'Previewed and validated the Music Video director script. No script was changed.',
            })
            return
          }
          if (targetId) {
            setYoloMusicAltScripts((previous) => previous.map((entry) => entry.id === targetId
              ? { ...entry, script, plan: [], planSignature: '', planWarnings: [] }
              : entry))
            setYoloMusicActiveScriptId(targetId)
          } else {
            setYoloMusicScript(script)
            setYoloMusicPlan([])
            setYoloMusicPlanSignature('')
            setYoloMusicPlanWarnings([])
            setYoloMusicActiveScriptId(null)
          }
          let parsedPlan = null
          if (shouldParse) {
            parsedPlan = buildYoloMusicPlan({
              target: targetId || 'master',
              scriptOverride: script,
            })
            if (!parsedPlan) throw new Error('The director script was saved but could not be parsed into a plan.')
            setDirectorSubTab('scene-shot')
          }
          respond({
            success: true,
            previewOnly: false,
            operation,
            preview,
            parsedSceneCount: parsedPlan?.length || 0,
            message: shouldParse
              ? `Saved and parsed the ${targetId ? 'coverage pass' : 'master'} director script.`
              : `Saved the ${targetId ? 'coverage pass' : 'master'} director script.`,
          })
          return
        }
        if (operation === 'update-shot') {
          const previewOnly = detail.previewOnly !== false
          const sceneId = String(detail.sceneId || '').trim()
          const shotId = String(detail.shotId || '').trim()
          const scene = yoloActivePlan.find((entry) => String(entry?.id || '') === sceneId)
          const shot = scene?.shots?.find((entry) => String(entry?.id || '') === shotId)
          if (!scene || !shot) throw new Error(`Music Video shot ${sceneId} ${shotId} was not found in the active plan.`)
          const patch = detail.patch && typeof detail.patch === 'object' ? detail.patch : detail
          const nextShot = { ...shot }
          if (Object.prototype.hasOwnProperty.call(patch, 'keyframePrompt')) nextShot.imageBeat = String(patch.keyframePrompt || '')
          if (Object.prototype.hasOwnProperty.call(patch, 'motionPrompt')) {
            nextShot.videoBeat = String(patch.motionPrompt || '')
            nextShot.shotPrompt = String(patch.motionPrompt || '')
            nextShot.beat = String(patch.motionPrompt || '')
          }
          if (Object.prototype.hasOwnProperty.call(patch, 'camera')) {
            nextShot.camera = String(patch.camera || '')
            nextShot.cameraDirection = String(patch.camera || '')
          }
          if (Object.prototype.hasOwnProperty.call(patch, 'shotType')) nextShot.musicShotType = String(patch.shotType || '')
          if (Object.prototype.hasOwnProperty.call(patch, 'audioStart')) {
            const value = Number(patch.audioStart)
            if (!Number.isFinite(value) || value < 0) throw new Error('audioStart must be zero or greater.')
            nextShot.audioStart = value
          }
          if (Object.prototype.hasOwnProperty.call(patch, 'durationSeconds')) {
            const value = Number(patch.durationSeconds)
            if (!Number.isFinite(value) || value <= 0) throw new Error('durationSeconds must be greater than zero.')
            nextShot.durationSeconds = value
            nextShot.length = value
          }
          if (Object.prototype.hasOwnProperty.call(patch, 'artist')) nextShot.artist = String(patch.artist || '')
          if (Object.prototype.hasOwnProperty.call(patch, 'referenceOverrideEnabled')) {
            nextShot.nanoBananaReferenceOverrideEnabled = Boolean(patch.referenceOverrideEnabled)
          }
          if (Object.prototype.hasOwnProperty.call(patch, 'referenceAssetId1')) {
            nextShot.nanoBananaReferenceAssetId1 = String(patch.referenceAssetId1 || '')
          }
          if (Object.prototype.hasOwnProperty.call(patch, 'referenceAssetId2')) {
            nextShot.nanoBananaReferenceAssetId2 = String(patch.referenceAssetId2 || '')
          }
          if (!previewOnly) updateYoloShot(sceneId, shotId, nextShot)
          respond({
            success: true,
            previewOnly,
            operation,
            before: shot,
            shot: nextShot,
            message: previewOnly ? 'Previewed the Music Video shot update.' : `Updated ${sceneId} ${shotId} in the active Director plan.`,
          })
          return
        }
        if (operation === 'queue-keyframes' || operation === 'queue-videos') {
          if (!isYoloMusicMode) throw new Error('Open or activate Music Video Creation first.')
          if (!Array.isArray(yoloActivePlan) || yoloActivePlan.length === 0) throw new Error('Parse a Music Video director script first.')
          const stage = operation === 'queue-videos' ? 'video' : 'keyframe'
          const previewOnly = detail.previewOnly !== false
          const { scope, targets } = resolveMcpMusicVideoShotTargets(detail, stage)
          const plan = {
            stage,
            scope,
            targetCount: targets.length,
            targets,
            workflowIds: stage === 'video'
              ? (Array.isArray(detail.workflowIds) && detail.workflowIds.length > 0
                ? detail.workflowIds
                : yoloSelectedVideoWorkflowIds)
              : [String(detail.workflowId || yoloStoryboardWorkflowId)],
          }
          if (previewOnly) {
            respond({
              success: true,
              previewOnly: true,
              operation,
              plan,
              message: `Previewed ${targets.length} Music Video ${stage} target${targets.length === 1 ? '' : 's'}. Nothing was queued.`,
            })
            return
          }
          if (targets.length === 0) {
            respond({
              success: true,
              previewOnly: false,
              operation,
              plan,
              queuedCount: 0,
              message: `No missing Music Video ${stage}s need to be queued.`,
            })
            return
          }
          let queuedCount = 0
          if (stage === 'keyframe') {
            queuedCount = await handleQueueYoloShotStoryboards(targets, {
              storyboardWorkflowIdOverride: plan.workflowIds[0],
            })
          } else if (scope === 'missing') {
            queuedCount = Number(await handleQueueYoloVideos({
              skipConfirm: true,
              targetWorkflowIds: plan.workflowIds,
            })) || 0
          } else {
            for (const target of targets) {
              queuedCount += Number(await handleQueueYoloShotVideo(target.sceneId, target.shotId, {
                targetWorkflowIds: plan.workflowIds,
              })) || 0
            }
          }
          if (queuedCount <= 0) throw new Error(`Velorn did not queue any Music Video ${stage} jobs.`)
          respond({
            success: true,
            previewOnly: false,
            operation,
            plan,
            queuedCount,
            message: `Queued ${queuedCount} Music Video ${stage} job${queuedCount === 1 ? '' : 's'}.`,
          })
          return
        }
        if (operation === 'replace-keyframe' || operation === 'replace-video') {
          const isVideoReplacement = operation === 'replace-video'
          const previewOnly = detail.previewOnly !== false
          const sceneId = String(detail.sceneId || '').trim()
          const shotId = String(detail.shotId || '').trim()
          const assetId = String(detail.assetId || '').trim()
          const asset = assets.find((entry) => entry?.id === assetId) || null
          if (!asset) throw new Error(`Replacement asset ${assetId || 'unknown'} was not found.`)
          if (asset.type !== (isVideoReplacement ? 'video' : 'image')) {
            throw new Error(`Replacement asset must be a${isVideoReplacement ? ' video' : 'n image'}.`)
          }
          const report = isVideoReplacement
            ? buildMcpMusicVideoVideoReport(sceneId, shotId)
            : buildMcpMusicVideoKeyframeReport(sceneId, shotId)
          if (previewOnly) {
            respond({
              success: true,
              previewOnly: true,
              operation,
              report,
              replacementAsset: { id: asset.id, name: asset.name || '', type: asset.type },
              message: `Previewed replacing ${sceneId} ${shotId} with ${asset.name || asset.id}.`,
            })
            return
          }
          const addedAsset = isVideoReplacement
            ? await handleReplaceYoloMusicVideo({ sceneId, shotId, assetId, workflowId: detail.workflowId })
            : await handleReplaceYoloMusicKeyframe({ sceneId, shotId, assetId })
          respond({
            success: true,
            previewOnly: false,
            operation,
            asset: addedAsset ? { id: addedAsset.id, name: addedAsset.name || '', type: addedAsset.type } : null,
            message: `Replaced the Music Video ${isVideoReplacement ? 'video' : 'keyframe'} for ${sceneId} ${shotId}.`,
          })
          return
        }
        if (operation === 'transcribe-audio') {
          const previewOnly = detail.previewOnly !== false
          if (!yoloMusicAudioAsset) throw new Error('Select the song audio asset first.')
          const providedLyricsLines = getPlainMusicLyricLines(String(yoloMusicProvidedLyrics || '').trim())
          const plan = {
            audioAssetId: yoloMusicAudioAsset.id,
            audioAssetName: yoloMusicAudioAsset.name || '',
            language: String(detail.language || yoloMusicAsrLanguage),
            alignProvidedLyrics: Boolean(yoloMusicAlignProvidedLyrics && providedLyricsLines.length > 0),
            replaceExisting: detail.replaceExisting === true,
            existingOutput: Boolean(String(yoloMusicLyrics || '').trim()),
          }
          if (previewOnly) {
            respond({
              success: true,
              previewOnly: true,
              operation,
              plan,
              message: 'Previewed Music Video transcription. No GPU job was started.',
            })
            return
          }
          if (detail.language) setYoloMusicAsrLanguage(String(detail.language))
          const result = await handleYoloMusicTranscribeSrt({
            language: detail.language,
            replaceExisting: detail.replaceExisting === true,
            interactive: false,
          })
          respond({
            success: true,
            previewOnly: false,
            operation,
            plan,
            result,
            message: `Created ${result.cueCount} timed Music Video lyric cue${result.cueCount === 1 ? '' : 's'}.`,
          })
          return
        }
        if (operation === 'assemble-timeline') {
          const previewOnly = detail.previewOnly !== false
          const planReport = buildMcpMusicVideoPlanReport()
          const timelineState = useTimelineStore.getState()
          const assembledClips = (timelineState.clips || []).filter((clip) => (
            clip?.metadata?.musicVideoAssembly?.mode === MUSIC_VIDEO_TIMELINE_ASSEMBLY_MODE
          ))
          const plan = {
            readyVideoCount: planReport.summary.readyVideoCount,
            missingVideoCount: planReport.summary.missingVideoCount,
            existingAssembledVideoCount: assembledClips.filter((clip) => clip?.metadata?.musicVideoAssembly?.kind === 'video').length,
            songAlreadyAssembled: assembledClips.some((clip) => clip?.metadata?.musicVideoAssembly?.kind === 'song-audio'),
            saveAfterAssembly: detail.saveAfterAssembly !== false,
          }
          if (previewOnly) {
            respond({
              success: true,
              previewOnly: true,
              operation,
              plan,
              message: 'Previewed Music Video timeline assembly. No timeline was changed.',
            })
            return
          }
          const result = await handleAssembleMusicVideoTimeline({
            timelineName: String(detail.timelineName || '').trim(),
          })
          if (!result?.ok) throw new Error(result?.message || 'Could not assemble the Music Video timeline.')
          if (detail.saveAfterAssembly !== false) await saveProject?.()
          respond({
            success: true,
            previewOnly: false,
            operation,
            plan,
            result,
            message: result.message,
          })
          return
        }
        if (operation === 'resolve-timeline-shot') {
          const sceneId = String(detail.sceneId || '').trim()
          const shotId = String(detail.shotId || '').trim()
          if (!sceneId || !shotId) throw new Error('sceneId and shotId are required.')
          const timelineState = useTimelineStore.getState()
          const matches = (timelineState.clips || []).filter((clip) => {
            const assembly = clip?.metadata?.musicVideoAssembly || {}
            return assembly.kind === 'video'
              && String(assembly.sceneId || '') === sceneId
              && String(assembly.shotId || '') === shotId
          })
          if (matches.length === 0) throw new Error(`No assembled timeline clip was found for ${sceneId} ${shotId}.`)
          if (matches.length > 1 && !detail.clipId) {
            throw new Error(`Multiple assembled clips match ${sceneId} ${shotId}. Provide clipId explicitly.`)
          }
          const clip = detail.clipId
            ? matches.find((entry) => entry.id === detail.clipId) || null
            : matches[0]
          if (!clip) throw new Error(`Timeline clip ${detail.clipId} does not match ${sceneId} ${shotId}.`)
          const variantKey = clip?.metadata?.musicVideoAssembly?.variantKey || ''
          let replacementAsset = detail.assetId ? assets.find((asset) => asset?.id === detail.assetId) || null : null
          if (detail.assetId && !replacementAsset) throw new Error(`Replacement asset ${detail.assetId} was not found.`)
          if (!replacementAsset) {
            replacementAsset = (assets || [])
              .filter((asset) => (
                asset?.type === 'video'
                && asset?.yolo?.mode === 'music'
                && asset?.yolo?.stage === 'video'
                && (
                  asset?.yolo?.variantKey === variantKey
                  || asset?.yolo?.key === variantKey
                  || (
                    String(asset?.yolo?.sceneId || '') === sceneId
                    && String(asset?.yolo?.shotId || '') === shotId
                  )
                )
              ))
              .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())[0] || null
          }
          if (!replacementAsset) throw new Error(`No generated replacement video was found for ${sceneId} ${shotId}.`)
          if (replacementAsset.type !== 'video') throw new Error('The replacement asset must be a video.')
          respond({
            success: true,
            operation,
            sceneId,
            shotId,
            clipId: clip.id,
            currentAssetId: clip.assetId || null,
            assetId: replacementAsset.id,
            assetName: replacementAsset.name || '',
            variantKey,
            message: `Resolved the assembled timeline clip and replacement video for ${sceneId} ${shotId}.`,
          })
          return
        }
        if (operation === 'get-plan') {
          const plan = buildMcpMusicVideoPlanReport()
          respond({
            success: true,
            operation,
            plan,
            message: `Read ${plan.summary.shotCount} planned Music Video shot${plan.summary.shotCount === 1 ? '' : 's'}.`,
          })
          return
        }
        const report = buildMcpMusicVideoVideoReport(detail.sceneId, detail.shotId)
        const previewOnly = operation !== 'regenerate-video' || detail.previewOnly !== false
        if (previewOnly) {
          respond({
            success: true,
            previewOnly: operation === 'regenerate-video',
            operation,
            report,
            message: operation === 'regenerate-video'
              ? `Previewed the Step 5 video regeneration for ${report.sceneId} ${report.shotId}. Nothing was queued.`
              : `Inspected the Step 5 video for ${report.sceneId} ${report.shotId}.`,
          })
          return
        }
        if (!report.canRegenerate) {
          respond({
            success: false,
            error: report.blockedReasons.join(' ') || 'This Step 5 video cannot be regenerated right now.',
            report,
          })
          return
        }
        const queuedCount = await handleQueueYoloShotVideo(report.sceneId, report.shotId, {
          targetWorkflowIds: report.selectedWorkflowIds,
        })
        if (!Number.isFinite(Number(queuedCount)) || Number(queuedCount) <= 0) {
          respond({
            success: false,
            error: 'Velorn did not queue a Step 5 video job. Inspect the shot again for its current state.',
            report,
          })
          return
        }
        respond({
          success: true,
          previewOnly: false,
          operation,
          queuedCount: Number(queuedCount),
          report,
          message: `Queued ${queuedCount} Step 5 video regeneration job${Number(queuedCount) === 1 ? '' : 's'} for ${report.sceneId} ${report.shotId}.`,
        })
      } catch (error) {
        respond({
          success: false,
          error: error instanceof Error ? error.message : String(error || 'Could not process the Music Video workflow request.'),
        })
      }
    }
    window.addEventListener(eventName, handler)
    return () => window.removeEventListener(eventName, handler)
  }, [
    assets,
    buildMcpMusicVideoKeyframeReport,
    buildMcpMusicVideoPlanReport,
    buildMcpMusicVideoSessionReport,
    buildMcpMusicVideoVideoReport,
    buildYoloMusicPlan,
    handleAssembleMusicVideoTimeline,
    handleQueueYoloShotStoryboards,
    handleQueueYoloShotVideo,
    handleQueueYoloVideos,
    handleReplaceYoloMusicKeyframe,
    handleReplaceYoloMusicVideo,
    handleYoloMusicTranscribeSrt,
    imageResolution,
    isConnected,
    isYoloMusicMode,
    queuePeopleWizardJob,
    resolution,
    resolveMcpMusicVideoShotTargets,
    saveProject,
    updateYoloShot,
    yoloActivePlan,
    yoloMusicActiveScriptId,
    yoloMusicAgentSession,
    yoloMusicAlignProvidedLyrics,
    yoloMusicAltScripts,
    yoloMusicAsrLanguage,
    yoloMusicAudioAsset,
    yoloMusicAudioKind,
    yoloMusicCast,
    yoloMusicConcept,
    yoloMusicKeyframeWorkflowId,
    yoloMusicLyrics,
    yoloMusicPlan,
    yoloMusicProvidedLyrics,
    yoloMusicResolvedCast,
    yoloMusicScript,
    yoloMusicSongDurationSeconds,
    yoloMusicStyleNotes,
    yoloMusicTargetDuration,
    yoloMusicVideoWorkflowId,
    yoloSelectedVideoWorkflowIds,
    yoloStoryboardWorkflowId,
    yoloVideoFps,
  ])

  const handleQueueYoloShotVideos = useCallback(async (targets = [], options = {}) => {
    const {
      planOverride = null,
      skipStaleCheck = false,
      targetWorkflowIds = null,
      resolutionOverride = null,
    } = options || {}
    const targetKeys = new Set(
      (Array.isArray(targets) ? targets : [])
        .map((target) => `${target?.sceneId || ''}|${target?.shotId || ''}`)
        .filter((key) => key !== '|')
    )
    if (targetKeys.size === 0) {
      setFormError('Select at least one shot before creating videos.')
      return 0
    }
    if (!isConnected) return 0
    if (yoloActivePlanIsStale && !skipStaleCheck) {
      setFormError(isYoloMusicMode
        ? 'Director plan is out of date. Click Parse Script again before creating shot videos.'
        : 'Director plan is out of date. Click Build Plan again before creating shot videos.')
      setDirectorSubTab('plan-script')
      return 0
    }
    const targetsWorkflowIds = Array.from(new Set(
      (Array.isArray(targetWorkflowIds) && targetWorkflowIds.length > 0
        ? targetWorkflowIds
        : yoloSelectedVideoWorkflowIds)
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    ))
    if (targetsWorkflowIds.length === 0) {
      setFormError('Choose a video workflow before creating shot videos.')
      return 0
    }
    const usesCustomMusicVideoWorkflow = isYoloMusicMode && targetsWorkflowIds.includes(CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
    if (usesCustomMusicVideoWorkflow && !yoloMusicCustomVideoValidation.ok) {
      setFormError(yoloMusicCustomVideoValidation.message || 'Load and validate a custom video workflow before queueing.')
      return 0
    }
    const dependencyTargets = targetsWorkflowIds.filter((id) => id !== CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
    if (dependencyTargets.length > 0) {
      const depsOk = await validateDependenciesForQueue(
        dependencyTargets,
        `video re-render for ${targetKeys.size} selected shots`
      )
      if (!depsOk) return 0
    }

    const planToUse = Array.isArray(planOverride) && planOverride.length > 0
      ? planOverride
      : (yoloActivePlan.length > 0 ? yoloActivePlan : buildActiveYoloPlan())
    if (!planToUse) return 0

    const variants = flattenYoloPlanVariants(planToUse)
      .filter((variant) => targetKeys.has(`${variant.sceneId || ''}|${variant.shotId || ''}`))
    if (variants.length === 0) {
      setFormError('No video variants found for the selected shots.')
      return 0
    }

    let totalQueued = 0
    for (const targetWorkflowId of targetsWorkflowIds) {
      totalQueued += await queueYoloVideoVariants(variants, {
        workflowId: targetWorkflowId,
        allowExistingDoneKeys: true,
        skipConfirm: true,
        suppressEmptyError: targetsWorkflowIds.length > 1,
        resolutionOverride,
        sourceLabel: `Queued video re-render for ${targetKeys.size} selected shots (${getWorkflowDisplayLabel(targetWorkflowId)})`,
      })
    }
    if (totalQueued === 0) {
      setFormError('No video jobs queued for the selected shots. Check if target workflows are already running.')
    }
    return totalQueued
  }, [
    buildActiveYoloPlan,
    isConnected,
    isYoloMusicMode,
    queueYoloVideoVariants,
    yoloActivePlanIsStale,
    validateDependenciesForQueue,
    yoloActivePlan,
    yoloMusicCustomVideoValidation,
    yoloSelectedVideoWorkflowIds,
  ])

  const handleGenerate = () => {
    if (!isConnected && !allowQueueWhileWaiting) {
      return {
        success: false,
        message: 'ComfyUI is not connected yet. Start ComfyUI, then queue generation.',
      }
    }
    if (!isConnected && launcherCanAutoStart) {
      void startComfyLauncher()
    }
    if (generationMode === 'yolo') {
      void handleQueueYoloStoryboards()
      return {
        success: true,
        queued: null,
        message: 'Queued the current Create workflow action.',
      }
    }
    if (selectedWorkflowManifest && !selectedWorkflowManifest.runnable) {
      const message = 'This workflow is in the catalog as a preview. Add its workflow graph and bindings before queueing it.'
      setFormError(message)
      return { success: false, message }
    }
    if (dependencyCheckInProgress) {
      const message = 'Checking workflow dependencies. Please wait a moment and try again.'
      setFormError(message)
      return { success: false, message }
    }
    if (hasBlockingDependencies) {
      const message = 'Missing required workflow dependencies. Install the missing items listed below and re-check.'
      setFormError(message)
      return { success: false, message }
    }
    // Video i2v workflows and image workflows that take an input image (e.g.
    // image-edit) can both consume the staged timeline frame.
    const canUseTimelineFrame = isSingleVideoWorkflowId(workflowId)
      || (category === 'image' && Boolean(selectedWorkflowManifest?.needsImage ?? currentWorkflow?.needsImage))
    const usingTimelineFrame = !!frameForAI?.file && canUseTimelineFrame
    const requiresPrimaryAsset = Boolean(primaryAssetSlot) || (currentWorkflow?.needsImage && assetInputSlots.length === 0)
    if (requiresPrimaryAsset && !selectedAsset && !usingTimelineFrame) {
      const primaryLabel = primaryAssetSlot?.label || 'input asset'
      const message = `Please select ${String(primaryLabel).toLowerCase()}${canUseTimelineFrame ? ' or use a timeline frame' : ''} first`
      setFormError(message)
      return { success: false, message }
    }
    if (selectedWorkflowManifest?.requiresAudio && !selectedAudioAsset) {
      const message = 'Please select conditioning audio for this workflow first'
      setFormError(message)
      return { success: false, message }
    }
    const missingRequiredAssetField = (selectedWorkflowManifest?.fields || []).find((field) => (
      field?.type === 'assetSelect' &&
      field.required &&
      field.id !== 'audioAsset' &&
      !selectedAssetFields[field.id]
    ))
    if (missingRequiredAssetField) {
      const message = `Please select ${String(missingRequiredAssetField.label || missingRequiredAssetField.id).toLowerCase()} for this workflow first`
      setFormError(message)
      return { success: false, message }
    }
    if (workflowId === CUSTOM_GENERATE_IMAGE_WORKFLOW_ID && !customGenerateImageValidation.ok) {
      const message = customGenerateImageValidation.message || 'Load and validate a custom image workflow before queueing.'
      setFormError(message)
      return { success: false, message }
    }
    if (workflowId === CUSTOM_GENERATE_VIDEO_WORKFLOW_ID && !customGenerateVideoValidation.ok) {
      const message = customGenerateVideoValidation.message || 'Load and validate a custom video workflow before queueing.'
      setFormError(message)
      return { success: false, message }
    }

    setFormError(null)

    const customGenerateWorkflow = workflowId === CUSTOM_GENERATE_IMAGE_WORKFLOW_ID
      ? customGenerateImageWorkflow
      : workflowId === CUSTOM_GENERATE_VIDEO_WORKFLOW_ID
        ? customGenerateVideoWorkflow
        : null
    const job = createQueuedJob({
      inputAssetId: usingTimelineFrame ? null : (selectedAsset?.id || null),
      inputAssetName: usingTimelineFrame ? 'Timeline frame' : (selectedAsset?.name || ''),
      audioAssetId: selectedWorkflowManifest?.requiresAudio ? (selectedAudioAsset?.id || null) : null,
      audioAssetName: selectedWorkflowManifest?.requiresAudio ? (selectedAudioAsset?.name || '') : '',
      inputFromTimelineFrame: usingTimelineFrame,
      referenceAssetId1: workflowId === 'image-edit' ? referenceAssetId1 : null,
      referenceAssetId2: workflowId === 'image-edit' ? referenceAssetId2 : null,
      customWorkflow: customGenerateWorkflow
        ? {
          name: customGenerateWorkflow.name || 'Custom workflow',
          jsonText: customGenerateWorkflow.jsonText || '',
        }
        : undefined,
    })

    enqueueJob(job)
    return {
      success: true,
      queued: 1,
      message: `Queued ${job.workflowLabel || job.workflowId || 'generation'}.`,
      job: {
        id: job.id,
        workflowId: job.workflowId,
        workflowLabel: job.workflowLabel,
        category: job.category,
        prompt: job.prompt,
        inputFromTimelineFrame: Boolean(job.inputFromTimelineFrame),
        inputAssetId: job.inputAssetId || null,
        inputAssetName: job.inputAssetName || '',
        duration: job.duration,
        fps: job.fps,
        resolution: job.resolution,
        status: job.status,
      },
    }
  }

  useEffect(() => {
    const handler = (event) => {
      const detail = event?.detail || {}
      const respond = typeof detail.respond === 'function' ? detail.respond : null
      if (!respond) return

      const canUseTimelineFrame = isSingleVideoWorkflowId(workflowId)
        || (category === 'image' && Boolean(selectedWorkflowManifest?.needsImage ?? currentWorkflow?.needsImage))
      const usingTimelineFrame = Boolean(frameForAI?.file && canUseTimelineFrame)
      const status = {
        generationMode,
        category,
        workflowId,
        workflowLabel: selectedWorkflowManifest?.title || currentWorkflow?.label || workflowId,
        canUseTimelineFrame,
        hasTimelineFrame: Boolean(frameForAI?.file),
        usingTimelineFrame,
        isConnected,
        allowQueueWhileWaiting,
        queuedCount: queueRef.current.filter((job) => job.status === 'queued').length,
        activeCount: queueRef.current.filter((job) => ACTIVE_JOB_STATUSES.includes(job.status)).length,
        prompt: fullPrompt,
        negativePrompt,
        duration,
        fps,
        resolution: category === 'image' ? effectiveImageResolution : resolution,
      }

      if (detail.previewOnly !== false) {
        respond({
          success: true,
          previewOnly: true,
          action: 'queue_prepared_generation',
          message: usingTimelineFrame
            ? 'Prepared generation can be queued. No generation was queued in preview mode.'
            : 'Generate state inspected. No generation was queued in preview mode.',
          status,
        })
        return
      }

      if (generationMode !== 'single') {
        respond({
          success: false,
          error: 'MCP queue_prepared_generation only supports the single Generate tab mode right now.',
          status,
        })
        return
      }
      if (detail.requireTimelineFrame !== false && !usingTimelineFrame) {
        respond({
          success: false,
          error: 'No prepared timeline frame is staged in Generate. Run prepare_generation_from_timeline_context first, or call with requireTimelineFrame=false.',
          status,
        })
        return
      }

      const result = handleGenerate()
      if (!result?.success) {
        respond({
          success: false,
          error: result?.message || 'Could not queue the prepared generation.',
          status,
        })
        return
      }

      addComfyLog('status', `MCP queued prepared generation: ${result.job?.workflowLabel || result.job?.workflowId || workflowId}`)
      respond({
        success: true,
        action: 'queue_prepared_generation',
        message: result.message || 'Prepared generation queued.',
        status: {
          ...status,
          queuedCount: status.queuedCount + (Number(result.queued) || 0),
        },
        result,
      })
    }

    window.addEventListener('comfystudio-mcp-queue-prepared-generation', handler)
    return () => window.removeEventListener('comfystudio-mcp-queue-prepared-generation', handler)
  }, [
    addComfyLog,
    allowQueueWhileWaiting,
    category,
    currentWorkflow?.label,
    currentWorkflow?.needsImage,
    duration,
    effectiveImageResolution,
    fps,
    frameForAI?.file,
    fullPrompt,
    generationMode,
    handleGenerate,
    isConnected,
    negativePrompt,
    resolution,
    selectedWorkflowManifest?.title,
    selectedWorkflowManifest?.needsImage,
    workflowId,
  ])

  useEffect(() => {
    const handler = (event) => {
      const detail = event?.detail || {}
      const respond = typeof detail.respond === 'function' ? detail.respond : null
      if (!respond) return

      const run = async () => {
        const requestedJobs = Array.isArray(detail.jobs) ? detail.jobs : []
        const workflowIds = Array.from(new Set(
          requestedJobs
            .map((job) => String(job?.workflowId || '').trim())
            .filter(Boolean)
        ))
        const frameState = useFrameForAIStore.getState().frame
        const status = {
          action: 'queue_timeline_generation_batch',
          requestedJobCount: requestedJobs.length,
          workflowIds,
          hasTimelineFrame: Boolean(frameState?.file),
          isConnected,
          allowQueueWhileWaiting,
          queuedCount: queueRef.current.filter((job) => job.status === 'queued').length,
          activeCount: queueRef.current.filter((job) => ACTIVE_JOB_STATUSES.includes(job.status)).length,
        }

        if (detail.previewOnly !== false) {
          respond({
            success: true,
            previewOnly: true,
            action: 'queue_timeline_generation_batch',
            message: `Timeline generation batch inspected. No generation was queued. Planned ${requestedJobs.length} job${requestedJobs.length === 1 ? '' : 's'}.`,
            status,
            jobs: requestedJobs,
          })
          return
        }

        if (requestedJobs.length === 0) {
          respond({ success: false, error: 'No timeline generation batch jobs were provided.', status })
          return
        }
        if (workflowIds.length === 0 || requestedJobs.some((job) => !String(job?.workflowId || '').trim())) {
          respond({ success: false, error: 'Every timeline generation batch job needs a workflowId.', status })
          return
        }
        if (requestedJobs.length > 24) {
          respond({ success: false, error: 'Timeline generation batch is too large. Queue 24 jobs or fewer at a time.', status })
          return
        }
        if (!frameState?.file) {
          respond({ success: false, error: 'No captured timeline frame is available for the batch.', status })
          return
        }
        const unsupportedWorkflow = workflowIds.find((id) => !isSingleVideoWorkflowId(id))
        if (unsupportedWorkflow) {
          respond({ success: false, error: `Workflow ${unsupportedWorkflow} cannot use a timeline frame batch.`, status })
          return
        }
        const previewWorkflow = workflowIds.find((id) => {
          const manifest = getWorkflowManifestByWorkflowId(id)
          return manifest && manifest.runnable === false
        })
        if (previewWorkflow) {
          respond({ success: false, error: `Workflow ${getWorkflowDisplayLabel(previewWorkflow) || previewWorkflow} is a catalog preview and cannot be queued yet.`, status })
          return
        }
        if (!isConnected && !allowQueueWhileWaiting) {
          respond({ success: false, error: 'ComfyUI is not connected yet. Start ComfyUI, then queue generation.', status })
          return
        }
        if (!isConnected && launcherCanAutoStart) {
          void startComfyLauncher()
        }

        const depsOk = await validateDependenciesForQueue(workflowIds, 'MCP timeline generation batch')
        if (!depsOk) {
          respond({ success: false, error: 'Missing required workflow dependencies for this timeline generation batch.', status })
          return
        }

        const batchId = detail.batchId || `mcp_batch_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
        const settings = detail.generationSettings || {}
        const finiteOrNull = (value) => {
          if (value === null || typeof value === 'undefined' || value === '') return null
          const parsed = Number(value)
          return Number.isFinite(parsed) ? parsed : null
        }
        const positiveOrNull = (value) => {
          const parsed = finiteOrNull(value)
          return parsed !== null && parsed > 0 ? parsed : null
        }
        const coerceResolution = (value) => {
          if (value && typeof value === 'object') {
            const width = Number(value.width)
            const height = Number(value.height)
            if (Number.isFinite(width) && Number.isFinite(height)) {
              return {
                width: Math.max(16, Math.round(width)),
                height: Math.max(16, Math.round(height)),
              }
            }
          }
          return resolution
        }
        const mergeResolutionFields = (...sources) => {
          for (const source of sources) {
            if (!source || typeof source !== 'object') continue
            const direct = coerceResolution(source.resolution || source.outputResolution || source.size)
            if (direct !== resolution) return direct
            const width = Number(source.width ?? source.outputWidth)
            const height = Number(source.height ?? source.outputHeight)
            if (Number.isFinite(width) && Number.isFinite(height)) {
              return coerceResolution({ width, height })
            }
          }
          return resolution
        }
        const createdJobs = requestedJobs.map((request, index) => {
          const wfId = String(request?.workflowId || '').trim()
          const jobDuration = positiveOrNull(request.durationSeconds ?? request.duration ?? settings.durationSeconds ?? detail.durationSeconds ?? detail.duration) ?? positiveOrNull(duration) ?? 5
          const jobFps = positiveOrNull(request.fps ?? settings.fps ?? detail.fps) ?? positiveOrNull(fps) ?? 24
          const jobSeed = finiteOrNull(request.seed) ?? Math.floor(Math.random() * 2147483647)
          const jobResolution = mergeResolutionFields(request, settings, detail)
          const jobPrompt = String(request.prompt ?? detail.prompt ?? fullPrompt ?? '').trim()
          const jobNegativePrompt = String(request.negativePrompt ?? detail.negativePrompt ?? negativePrompt ?? '').trim()
          const workflowLabel = String(request.workflowLabel || getWorkflowDisplayLabel(wfId) || wfId || 'Video').trim()
          const sourceFrameLabel = detail.source?.frame?.timecode || detail.frame?.timecode || ''

          return createQueuedJob({
            category: 'video',
            workflowId: wfId,
            workflowLabel,
            needsImage: true,
            inputAssetType: 'image',
            inputAssetId: null,
            inputAssetName: sourceFrameLabel ? `Timeline frame ${sourceFrameLabel}` : 'Timeline frame',
            inputFromTimelineFrame: true,
            audioAssetId: null,
            audioAssetName: '',
            assetFieldIds: {},
            referenceAssetId1: null,
            referenceAssetId2: null,
            prompt: jobPrompt,
            negativePrompt: jobNegativePrompt,
            seed: jobSeed,
            duration: jobDuration,
            fps: jobFps,
            resolution: jobResolution,
            status: 'queued',
            progress: 0,
            mcpBatch: {
              id: batchId,
              action: 'queue_timeline_generation_batch',
              index: index + 1,
              total: requestedJobs.length,
              workflowVariation: Number(request.variation) || null,
              workflowVariationCount: Number(request.variationCount) || null,
              sourceFrame: detail.frame || detail.source?.frame || null,
            },
          })
        })

        setFormError(null)
        setGenerationQueue((prev) => [...prev, ...createdJobs])
        addComfyLog('status', `MCP queued ${createdJobs.length} timeline generation variation${createdJobs.length === 1 ? '' : 's'} from one frame.`)

        respond({
          success: true,
          previewOnly: false,
          action: 'queue_timeline_generation_batch',
          message: `Queued ${createdJobs.length} timeline generation variation${createdJobs.length === 1 ? '' : 's'}.`,
          status: {
            ...status,
            queuedCount: status.queuedCount + createdJobs.length,
          },
          jobs: createdJobs.map((job) => ({
            id: job.id,
            workflowId: job.workflowId,
            workflowLabel: job.workflowLabel,
            prompt: job.prompt,
            seed: job.seed,
            duration: job.duration,
            fps: job.fps,
            resolution: job.resolution,
            inputFromTimelineFrame: Boolean(job.inputFromTimelineFrame),
            status: job.status,
          })),
        })
      }

      void run().catch((error) => {
        respond({
          success: false,
          error: error instanceof Error ? error.message : String(error || 'Could not queue timeline generation batch.'),
        })
      })
    }

    window.addEventListener('comfystudio-mcp-queue-timeline-generation-batch', handler)
    return () => window.removeEventListener('comfystudio-mcp-queue-timeline-generation-batch', handler)
  }, [
    addComfyLog,
    allowQueueWhileWaiting,
    createQueuedJob,
    duration,
    fps,
    fullPrompt,
    isConnected,
    launcherCanAutoStart,
    negativePrompt,
    resolution,
    startComfyLauncher,
    validateDependenciesForQueue,
  ])

  useEffect(() => {
    const handler = (event) => {
      const detail = event?.detail || {}
      const respond = typeof detail.respond === 'function' ? detail.respond : null
      if (!respond) return

      const run = async () => {
        const finiteOrNull = (value) => {
          if (value === null || typeof value === 'undefined' || value === '') return null
          const parsed = Number(value)
          return Number.isFinite(parsed) ? parsed : null
        }
        const positiveOrNull = (value) => {
          const parsed = finiteOrNull(value)
          return parsed !== null && parsed > 0 ? parsed : null
        }
        const coerceResolution = (value, fallback = resolution) => {
          if (value && typeof value === 'object') {
            const width = Number(value.width)
            const height = Number(value.height)
            if (Number.isFinite(width) && Number.isFinite(height)) {
              return {
                width: Math.max(16, Math.round(width)),
                height: Math.max(16, Math.round(height)),
              }
            }
          }
          return fallback
        }
        const gcdInteger = (a, b) => {
          let x = Math.abs(Math.round(Number(a) || 0))
          let y = Math.abs(Math.round(Number(b) || 0))
          while (y) {
            const next = x % y
            x = y
            y = next
          }
          return x || 1
        }
        const aspectParametersFromResolution = (value) => {
          const width = Number(value?.width)
          const height = Number(value?.height)
          if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null
          const divisor = gcdInteger(width, height)
          return {
            width: Math.max(1, Math.round(width / divisor)),
            height: Math.max(1, Math.round(height / divisor)),
          }
        }
        const mergeTemplateParameters = (settings, detail, requestedResolution) => {
          const explicit = {
            ...(settings?.templateParameters && typeof settings.templateParameters === 'object' ? settings.templateParameters : {}),
            ...(settings?.parameters && typeof settings.parameters === 'object' ? settings.parameters : {}),
            ...(detail?.templateParameters && typeof detail.templateParameters === 'object' ? detail.templateParameters : {}),
            ...(detail?.parameters && typeof detail.parameters === 'object' ? detail.parameters : {}),
          }
          const next = { ...explicit }
          const aspect = aspectParametersFromResolution(requestedResolution)
          if (aspect) {
            if (typeof next.target_aspect_w === 'undefined') next.target_aspect_w = aspect.width
            if (typeof next.target_aspect_h === 'undefined') next.target_aspect_h = aspect.height
            if (typeof next.width === 'undefined') next.width = Math.round(Number(requestedResolution.width))
            if (typeof next.height === 'undefined') next.height = Math.round(Number(requestedResolution.height))
          }
          return next
        }

        const templateInput = detail.template && typeof detail.template === 'object' ? detail.template : null
        const templateQuery = String(
          detail.templateName
            || detail.templateId
            || detail.templateTitle
            || detail.templateQuery
            || detail.query
            || templateInput?.name
            || templateInput?.title
            || detail.template
            || ''
        ).trim()
        const sourceAssetId = String(
          detail.inputAssetId
            || detail.assetId
            || detail.sourceAssetId
            || detail.sourceClip?.asset?.id
            || detail.source?.sourceClip?.asset?.id
            || ''
        ).trim()
        const sourceAsset = assets.find((asset) => asset?.id === sourceAssetId) || null
        const status = {
          action: 'queue_timeline_template_generation',
          templateQuery,
          sourceAssetId: sourceAssetId || null,
          sourceAssetType: sourceAsset?.type || null,
          isConnected,
          allowQueueWhileWaiting,
          queuedCount: queueRef.current.filter((job) => job.status === 'queued').length,
          activeCount: queueRef.current.filter((job) => ACTIVE_JOB_STATUSES.includes(job.status)).length,
        }

        // Imported workflows (import_comfyui_workflow) skip the catalog: the
        // registry entry is the source of truth.
        const importedWorkflowIdArg = String(detail.importedWorkflowId || '').trim()
        const requestedImportedEntry = importedWorkflowIdArg ? getImportedWorkflowEntry(importedWorkflowIdArg) : null
        if (importedWorkflowIdArg && !requestedImportedEntry) {
          respond({
            success: false,
            error: `Imported workflow "${importedWorkflowIdArg}" was not found — import it first with import_comfyui_workflow.`,
            status,
          })
          return
        }

        if (!importedWorkflowIdArg && !templateQuery && !templateInput?.workflowUrl) {
          respond({ success: false, error: 'A ComfyUI template name or query is required.', status })
          return
        }
        if (!sourceAsset) {
          respond({ success: false, error: 'The source timeline asset could not be found.', status })
          return
        }
        if (!['video', 'image'].includes(sourceAsset.type)) {
          respond({ success: false, error: 'Template timeline generation needs a video or image source asset.', status })
          return
        }

        let template = null
        if (requestedImportedEntry) {
          template = requestedImportedEntry.template || {
            name: requestedImportedEntry.templateName,
            title: requestedImportedEntry.manifest?.title || requestedImportedEntry.templateName,
          }
        } else {
          let catalog = null
          let catalogError = ''
          try {
            catalog = await fetchComfyTemplateCatalog({ forceRefresh: detail.forceRefreshTemplates === true })
          } catch (error) {
            catalogError = error instanceof Error ? error.message : String(error || 'Could not fetch template catalog.')
          }
          const catalogTemplate = catalog ? resolveComfyTemplateFromCatalog(catalog.templates || [], templateQuery) : null
          template = catalogTemplate || (templateInput?.workflowUrl ? templateInput : null)
          if (!template) {
            respond({
              success: false,
              error: catalogError
                ? `No ComfyUI template matched "${templateQuery}" and the catalog could not be refreshed: ${catalogError}`
                : `No ComfyUI template matched "${templateQuery}".`,
              status: {
                ...status,
                catalogTemplateCount: (catalog?.templates || []).length,
              },
            })
            return
          }
        }

        const importedWorkflowId = requestedImportedEntry?.workflowId || `${IMPORTED_WORKFLOW_ID_PREFIX}${template.name}`
        let importedEntry = getImportedWorkflowEntry(importedWorkflowId)
        let manifest = importedEntry?.manifest || null
        const settings = detail.generationSettings || {}
        const prompt = String(detail.prompt ?? settings.prompt ?? fullPrompt ?? '').trim()
        const negativePromptText = String(detail.negativePrompt ?? settings.negativePrompt ?? negativePrompt ?? '').trim()
        const sourceDuration = positiveOrNull(detail.sourceClip?.duration ?? detail.source?.sourceClip?.duration ?? sourceAsset.duration)
        const requestedDuration = positiveOrNull(settings.durationSeconds ?? detail.durationSeconds ?? detail.duration) ?? sourceDuration ?? positiveOrNull(duration) ?? 5
        const requestedFps = positiveOrNull(settings.fps ?? detail.fps) ?? positiveOrNull(fps) ?? 24
        const requestedResolution = coerceResolution(
          settings.resolution || detail.resolution || detail.outputResolution || detail.size,
          resolution
        )
        const seedValue = finiteOrNull(detail.seed ?? settings.seed) ?? Math.floor(Math.random() * 2147483647)
        const requestedTemplateParameters = mergeTemplateParameters(settings, detail, requestedResolution)
        const hasRequestedTemplateParameters = Object.keys(requestedTemplateParameters).length > 0
        const requiredAssetFieldIds = detail.assetFieldIds && typeof detail.assetFieldIds === 'object'
          ? detail.assetFieldIds
          : {}
        const importedParameterBindings = Array.isArray(importedEntry?.bindings?.parameters)
          ? importedEntry.bindings.parameters
          : []
        const needsParameterBindings = hasRequestedTemplateParameters
          && importedEntry
          && importedParameterBindings.length === 0

        const previewPlan = {
          template: {
            name: template.name,
            title: template.title,
            categoryLabel: template.categoryLabel,
            models: template.models || [],
            tags: template.tags || [],
            workflowUrl: template.workflowUrl,
            sourceUrl: template.sourceUrl,
          },
          imported: Boolean(importedEntry && !importedEntry.conversionIncomplete),
          importedWorkflowId,
          sourceAsset: {
            id: sourceAsset.id,
            name: sourceAsset.name,
            type: sourceAsset.type,
            width: sourceAsset.width || null,
            height: sourceAsset.height || null,
            duration: sourceAsset.duration || null,
          },
          prompt,
          negativePrompt: negativePromptText,
          seed: seedValue,
          durationSeconds: requestedDuration,
          fps: requestedFps,
          resolution: requestedResolution,
          templateParameters: requestedTemplateParameters,
          willRefreshParameterBindings: Boolean(needsParameterBindings),
          manifest: importedEntry ? {
            runnable: importedEntry.manifest?.runnable !== false && !importedEntry.conversionIncomplete,
            outputType: importedEntry.manifest?.outputType || null,
            inputAssetType: importedEntry.manifest?.inputAssetType || null,
            needsImage: Boolean(importedEntry.manifest?.needsImage),
            requiredAssetFields: (importedEntry.manifest?.fields || [])
              .filter((field) => field?.type === 'assetSelect' && field.required)
              .map((field) => ({ id: field.id, label: field.label, assetType: field.assetType || null })),
            parameters: (importedEntry.bindings?.parameters || []).map((param) => param.fieldId || param.label || param.inputKey),
          } : null,
        }

        if (detail.previewOnly !== false) {
          respond({
            success: true,
            previewOnly: true,
            action: 'queue_timeline_template_generation',
            message: importedEntry?.conversionIncomplete
              ? 'Template generation inspected. The template is imported but not runnable yet; applying will retry the import.'
              : 'Template generation inspected. No template import and no generation was queued.',
            status,
            plan: previewPlan,
          })
          return
        }

        if (!importedEntry || importedEntry.conversionIncomplete || importedEntry.manifest?.runnable === false || needsParameterBindings) {
          if (!isConnected) {
            if (launcherCanAutoStart) void startComfyLauncher()
            respond({
              success: false,
              error: 'This template needs to be imported before it can be queued, and ComfyUI is not connected. Start ComfyUI, then try again.',
              status,
              plan: previewPlan,
            })
            return
          }
          // Existing entries re-import from their persisted ui-workflow.json
          // (works for MCP/tab imports with no refetchable workflowUrl); only
          // a never-imported catalog template goes through the URL path.
          const importProgress = (_step, message) => {
            if (message) addComfyLog('status', `MCP template import: ${message}`)
          }
          const importResult = importedEntry
            ? await reimportImportedWorkflow(importedEntry.workflowId, { onProgress: importProgress })
            : await importComfyTemplate(template, { onProgress: importProgress })
          importedEntry = importResult?.entry || null
          manifest = importedEntry?.manifest || null
        }

        if (!importedEntry || !manifest) {
          respond({ success: false, error: 'The ComfyUI template could not be imported.', status, plan: previewPlan })
          return
        }
        if (manifest.runnable === false || importedEntry.conversionIncomplete) {
          respond({ success: false, error: 'The imported template is not runnable yet. Install its missing nodes/models, then re-import it.', status, plan: previewPlan })
          return
        }

        const primaryAssetType = manifest.inputAssetType || (sourceAsset.type === 'video' ? 'video' : 'image')
        if (primaryAssetType === 'video' && sourceAsset.type !== 'video') {
          respond({ success: false, error: `Template ${manifest.title || template.title} needs an input video, but the source asset is ${sourceAsset.type}.`, status, plan: previewPlan })
          return
        }
        if (primaryAssetType === 'image' && !['image', 'video'].includes(sourceAsset.type)) {
          respond({ success: false, error: `Template ${manifest.title || template.title} needs an input image or video frame.`, status, plan: previewPlan })
          return
        }

        const requiredAssetFields = (manifest.fields || [])
          .filter((field) => field?.type === 'assetSelect' && field.required)
        const normalizedAssetFieldIds = {}
        for (const field of requiredAssetFields) {
          const assetId = String(requiredAssetFieldIds[field.id] || '').trim()
          if (!assetId) {
            respond({ success: false, error: `Template ${manifest.title || template.title} needs required asset field "${field.label || field.id}".`, status, plan: previewPlan })
            return
          }
          const fieldAsset = assets.find((asset) => asset?.id === assetId)
          if (!fieldAsset) {
            respond({ success: false, error: `Asset for required field "${field.label || field.id}" was not found.`, status, plan: previewPlan })
            return
          }
          if (field.assetType && fieldAsset.type !== field.assetType) {
            respond({ success: false, error: `Field "${field.label || field.id}" needs a ${field.assetType} asset, but got ${fieldAsset.type}.`, status, plan: previewPlan })
            return
          }
          normalizedAssetFieldIds[field.id] = assetId
        }

        if (!isConnected && !allowQueueWhileWaiting) {
          respond({ success: false, error: 'ComfyUI is not connected yet. Start ComfyUI, then queue generation.', status, plan: previewPlan })
          return
        }
        if (!isConnected && launcherCanAutoStart) {
          void startComfyLauncher()
        }

        const depsOk = await validateDependenciesForQueue([importedEntry.workflowId], 'MCP template generation')
        if (!depsOk) {
          respond({ success: false, error: 'Missing required workflow dependencies for this template generation.', status, plan: previewPlan })
          return
        }

        const outputType = String(manifest.outputType || 'video').toLowerCase()
        const jobCategory = outputType === 'image' ? 'image' : outputType === 'audio' ? 'audio' : 'video'
        const job = createQueuedJob({
          category: jobCategory,
          workflowId: importedEntry.workflowId,
          workflowLabel: manifest.title || template.title || importedEntry.workflowId,
          needsImage: Boolean(manifest.needsImage || manifest.inputAssetType),
          inputAssetType: primaryAssetType,
          inputAssetId: sourceAsset.id,
          inputAssetName: sourceAsset.name || '',
          inputFromTimelineFrame: false,
          audioAssetId: null,
          audioAssetName: '',
          assetFieldIds: normalizedAssetFieldIds,
          referenceAssetId1: null,
          referenceAssetId2: null,
          prompt,
          negativePrompt: negativePromptText,
          seed: seedValue,
          duration: requestedDuration,
          fps: requestedFps,
          resolution: requestedResolution,
          templateParameters: requestedTemplateParameters,
          folderId: detail.folderId || detail.outputFolderId || null,
          status: 'queued',
          progress: 0,
          mcpBatch: {
            id: detail.batchId || `mcp_template_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            action: 'queue_timeline_template_generation',
            templateName: template.name,
            sourceClipId: detail.sourceClip?.id || detail.source?.sourceClip?.id || null,
          },
        })

        setFormError(null)
        setGenerationQueue((prev) => [...prev, job])
        addComfyLog('status', `MCP queued template generation: ${job.workflowLabel}`)

        respond({
          success: true,
          previewOnly: false,
          action: 'queue_timeline_template_generation',
          message: `Queued template generation: ${job.workflowLabel}.`,
          status: {
            ...status,
            queuedCount: status.queuedCount + 1,
          },
          plan: {
            ...previewPlan,
            imported: true,
            importedWorkflowId: importedEntry.workflowId,
          },
          job: {
            id: job.id,
            workflowId: job.workflowId,
            workflowLabel: job.workflowLabel,
            category: job.category,
            inputAssetId: job.inputAssetId,
            inputAssetType: job.inputAssetType,
            prompt: job.prompt,
            seed: job.seed,
            duration: job.duration,
            fps: job.fps,
            resolution: job.resolution,
            templateParameters: job.templateParameters,
            folderId: job.folderId || null,
            status: job.status,
          },
        })
      }

      void run().catch((error) => {
        respond({
          success: false,
          error: error instanceof Error ? error.message : String(error || 'Could not queue template generation.'),
        })
      })
    }

    window.addEventListener('comfystudio-mcp-queue-template-generation', handler)
    return () => window.removeEventListener('comfystudio-mcp-queue-template-generation', handler)
  }, [
    addComfyLog,
    allowQueueWhileWaiting,
    assets,
    createQueuedJob,
    duration,
    fps,
    fullPrompt,
    isConnected,
    launcherCanAutoStart,
    negativePrompt,
    resolution,
    startComfyLauncher,
    validateDependenciesForQueue,
  ])

  useEffect(() => {
    const handler = (event) => {
      const detail = event?.detail || {}
      const respond = typeof detail.respond === 'function' ? detail.respond : null
      if (!respond) return

      const run = async () => {
        const requestedJobs = Array.isArray(detail.jobs) ? detail.jobs : []
        const workflowIds = Array.from(new Set(
          requestedJobs
            .map((job) => String(job?.workflowId || '').trim())
            .filter(Boolean)
        ))
        const status = {
          action: 'queue_prompt_generation_batch',
          requestedJobCount: requestedJobs.length,
          workflowIds,
          isConnected,
          allowQueueWhileWaiting,
          queuedCount: queueRef.current.filter((job) => job.status === 'queued').length,
          activeCount: queueRef.current.filter((job) => ACTIVE_JOB_STATUSES.includes(job.status)).length,
        }

        if (detail.previewOnly !== false) {
          respond({
            success: true,
            previewOnly: true,
            action: 'queue_prompt_generation_batch',
            message: `Prompt generation batch inspected. No generation was queued. Planned ${requestedJobs.length} job${requestedJobs.length === 1 ? '' : 's'}.`,
            status,
            jobs: requestedJobs,
          })
          return
        }

        if (requestedJobs.length === 0) {
          respond({ success: false, error: 'No prompt generation batch jobs were provided.', status })
          return
        }
        if (requestedJobs.length > 24) {
          respond({ success: false, error: 'Prompt generation batch is too large. Queue 24 jobs or fewer at a time.', status })
          return
        }
        if (workflowIds.length === 0 || requestedJobs.some((job) => !String(job?.workflowId || '').trim())) {
          respond({ success: false, error: 'Every prompt generation batch job needs a workflowId.', status })
          return
        }
        const missingPrompt = requestedJobs.find((job) => !String(job?.prompt || '').trim())
        if (missingPrompt) {
          respond({ success: false, error: 'Every prompt generation batch job needs prompt text.', status })
          return
        }
        const normalizeMcpPromptAssetFieldIds = (job = {}) => {
          const result = {}
          const direct = job?.assetFieldIds && typeof job.assetFieldIds === 'object'
            ? job.assetFieldIds
            : {}
          Object.entries(direct).forEach(([fieldId, assetId]) => {
            const key = String(fieldId || '').trim()
            const id = String(assetId || '').trim()
            if (key && id) result[key] = id
          })
          const referenceIds = Array.isArray(job?.referenceImages)
            ? job.referenceImages
            : Array.isArray(job?.referenceAssetIds)
              ? job.referenceAssetIds
              : []
          referenceIds.slice(0, 4).forEach((assetId, index) => {
            const id = String(assetId || '').trim()
            if (id) result[`referenceImage${index + 1}`] = id
          })
          for (let index = 1; index <= 4; index += 1) {
            const id = String(job?.[`referenceImage${index}`] || job?.[`referenceAssetId${index}`] || '').trim()
            if (id) result[`referenceImage${index}`] = id
          }
          return result
        }
        const requestedFolderIds = Array.from(new Set(
          requestedJobs
            .map((job) => String(job?.folderId || job?.outputFolderId || detail.folderId || detail.outputFolderId || '').trim())
            .filter(Boolean)
        ))
        if (requestedFolderIds.length > 0) {
          const existingFolderIds = new Set((useAssetsStore.getState().folders || []).map((folder) => folder?.id).filter(Boolean))
          const missingFolderIds = requestedFolderIds.filter((folderId) => !existingFolderIds.has(folderId))
          if (missingFolderIds.length > 0) {
            respond({ success: false, error: `Unknown asset folder ID${missingFolderIds.length === 1 ? '' : 's'}: ${missingFolderIds.join(', ')}`, status })
            return
          }
        }
        const assetById = new Map((assets || []).map((asset) => [asset?.id, asset]).filter(([id]) => Boolean(id)))
        const missingAssetIds = []
        const wrongTypeAssetFields = []
        for (const job of requestedJobs) {
          const manifest = getWorkflowManifestByWorkflowId(String(job?.workflowId || '').trim())
          const fieldsById = new Map((manifest?.fields || []).map((field) => [field?.id, field]).filter(([id]) => Boolean(id)))
          for (const [fieldId, assetId] of Object.entries(normalizeMcpPromptAssetFieldIds(job))) {
            const asset = assetById.get(assetId)
            if (!asset) {
              missingAssetIds.push(assetId)
              continue
            }
            const expectedType = fieldsById.get(fieldId)?.assetType
            if (expectedType && String(asset.type || '').toLowerCase() !== String(expectedType).toLowerCase()) {
              wrongTypeAssetFields.push(`${fieldId} expected ${expectedType}, got ${asset.type || 'unknown'} (${assetId})`)
            }
          }
        }
        if (missingAssetIds.length > 0) {
          respond({ success: false, error: `Unknown reference/input asset ID${missingAssetIds.length === 1 ? '' : 's'}: ${Array.from(new Set(missingAssetIds)).join(', ')}`, status })
          return
        }
        if (wrongTypeAssetFields.length > 0) {
          respond({ success: false, error: `Invalid reference/input asset type: ${wrongTypeAssetFields.join('; ')}`, status })
          return
        }

        for (const id of workflowIds) {
          const manifest = getWorkflowManifestByWorkflowId(id)
          const label = getWorkflowDisplayLabel(id) || id
          if (!manifest) {
            respond({ success: false, error: `Unknown Velorn workflow: ${id}`, status })
            return
          }
          if (manifest.runnable === false) {
            respond({ success: false, error: `Workflow ${label} is a catalog preview and cannot be queued yet.`, status })
            return
          }
          if (manifest.requiresAudio) {
            respond({ success: false, error: `Workflow ${label} needs conditioning audio and can't be queued from prompt batches yet.`, status })
            return
          }
          if (manifest.needsImage) {
            // Image-input workflows (e.g. image-edit) queue from batches when
            // each job supplies its input via assetFieldIds.image/inputImage.
            for (const job of requestedJobs) {
              if (String(job?.workflowId || '').trim() !== id) continue
              const jobAssetFields = normalizeMcpPromptAssetFieldIds(job)
              const inputAssetId = String(jobAssetFields.image || jobAssetFields.inputImage || '').trim()
              if (!inputAssetId) {
                respond({ success: false, error: `Workflow ${label} needs an input image. Provide jobs[].assetFieldIds.image with a Velorn image asset id.`, status })
                return
              }
              const inputAsset = assetById.get(inputAssetId)
              if (inputAsset && String(inputAsset.type || '').toLowerCase() !== 'image') {
                respond({ success: false, error: `Workflow ${label} input must be an image asset; ${inputAssetId} is ${inputAsset.type || 'unknown'}.`, status })
                return
              }
            }
          }
          const requiredAssetFields = (manifest.fields || []).filter((field) => field?.type === 'assetSelect' && field.required)
          const missingRequiredAssetField = requestedJobs
            .filter((job) => String(job?.workflowId || '').trim() === id)
            .flatMap((job) => {
              const assetFieldIds = normalizeMcpPromptAssetFieldIds(job)
              return requiredAssetFields
                .filter((field) => !assetFieldIds[field.id])
                .map((field) => field.id)
            })[0]
          if (missingRequiredAssetField) {
            respond({ success: false, error: `Workflow ${label} needs asset field "${missingRequiredAssetField}". Provide it in jobs[].assetFieldIds or jobs[].referenceImages.`, status })
            return
          }
          if (!['image', 'video'].includes(manifest.outputType)) {
            respond({ success: false, error: `Workflow ${label} outputs ${manifest.outputType || 'an unsupported type'}; prompt batches currently support image and video only.`, status })
            return
          }
        }

        if (!isConnected && !allowQueueWhileWaiting) {
          respond({ success: false, error: 'ComfyUI is not connected yet. Start ComfyUI, then queue generation.', status })
          return
        }
        if (!isConnected && launcherCanAutoStart) {
          void startComfyLauncher()
        }

        const depsOk = await validateDependenciesForQueue(workflowIds, 'MCP prompt generation batch')
        if (!depsOk) {
          respond({ success: false, error: 'Missing required workflow dependencies for this prompt generation batch.', status })
          return
        }

        const batchId = detail.batchId || `mcp_prompt_batch_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
        const settings = detail.generationSettings || {}
        const finiteOrNull = (value) => {
          if (value === null || typeof value === 'undefined' || value === '') return null
          const parsed = Number(value)
          return Number.isFinite(parsed) ? parsed : null
        }
        const positiveOrNull = (value) => {
          const parsed = finiteOrNull(value)
          return parsed !== null && parsed > 0 ? parsed : null
        }
        const coerceResolution = (value, fallback) => {
          if (value && typeof value === 'object') {
            const width = Number(value.width)
            const height = Number(value.height)
            if (Number.isFinite(width) && Number.isFinite(height)) {
              return {
                width: Math.max(16, Math.round(width)),
                height: Math.max(16, Math.round(height)),
              }
            }
          }
          return fallback
        }

        const createdJobs = requestedJobs.map((request, index) => {
          const wfId = String(request?.workflowId || '').trim()
          const manifest = getWorkflowManifestByWorkflowId(wfId)
          const outputType = String(request.outputType || manifest?.outputType || 'image').toLowerCase()
          const jobCategory = outputType === 'video' ? 'video' : 'image'
          const fallbackResolution = jobCategory === 'image' ? effectiveImageResolution : resolution
          const jobResolution = coerceResolution(request.resolution || settings.resolution || detail.resolution, fallbackResolution)
          const jobDuration = jobCategory === 'video'
            ? (positiveOrNull(request.durationSeconds ?? request.duration ?? settings.durationSeconds ?? detail.durationSeconds ?? detail.duration) ?? positiveOrNull(duration) ?? 5)
            : 0
          const jobFps = jobCategory === 'video'
            ? (positiveOrNull(request.fps ?? settings.fps ?? detail.fps) ?? positiveOrNull(fps) ?? 24)
            : 0
          const jobSeed = finiteOrNull(request.seed) ?? Math.floor(Math.random() * 2147483647)
          const workflowLabel = String(request.workflowLabel || manifest?.title || getWorkflowDisplayLabel(wfId) || wfId || 'Generation').trim()
          const promptLabel = String(request.promptLabel || '').trim()
          const outputFolderId = String(request.folderId || request.outputFolderId || detail.folderId || detail.outputFolderId || '').trim() || null
          const assetFieldIds = normalizeMcpPromptAssetFieldIds(request)
          const primaryInputAssetId = manifest?.needsImage
            ? String(assetFieldIds.image || assetFieldIds.inputImage || '').trim() || null
            : null
          const primaryInputAsset = primaryInputAssetId ? assetById.get(primaryInputAssetId) : null

          const jobOverrides = {
            category: jobCategory,
            workflowId: wfId,
            workflowLabel,
            needsImage: Boolean(manifest?.needsImage),
            inputAssetType: manifest?.needsImage ? 'image' : null,
            inputAssetId: primaryInputAssetId,
            inputAssetName: primaryInputAsset?.name || '',
            inputFromTimelineFrame: false,
            audioAssetId: null,
            audioAssetName: '',
            assetFieldIds,
            referenceAssetId1: null,
            referenceAssetId2: null,
            prompt: String(request.prompt || '').trim(),
            negativePrompt: String(request.negativePrompt ?? detail.negativePrompt ?? negativePrompt ?? '').trim(),
            seed: jobSeed,
            duration: jobDuration,
            fps: jobFps,
            resolution: jobResolution,
            folderId: outputFolderId,
            status: 'queued',
            progress: 0,
            mcpBatch: {
              id: batchId,
              action: 'queue_prompt_generation_batch',
              index: index + 1,
              total: requestedJobs.length,
              promptLabel: promptLabel || null,
              promptIndex: Number(request.promptIndex) || null,
              promptCount: Number(request.promptCount) || null,
              workflowVariation: Number(request.variation) || null,
              workflowVariationCount: Number(request.variationCount) || null,
            },
          }
          if (Object.prototype.hasOwnProperty.call(request, 'generateAudio')) {
            jobOverrides.generateAudio = Boolean(request.generateAudio)
          }
          return createQueuedJob(jobOverrides)
        })

        setFormError(null)
        setGenerationQueue((prev) => [...prev, ...createdJobs])
        addComfyLog('status', `MCP queued ${createdJobs.length} prompt generation job${createdJobs.length === 1 ? '' : 's'}.`)

        respond({
          success: true,
          previewOnly: false,
          action: 'queue_prompt_generation_batch',
          message: `Queued ${createdJobs.length} prompt generation job${createdJobs.length === 1 ? '' : 's'}.`,
          status: {
            ...status,
            queuedCount: status.queuedCount + createdJobs.length,
          },
          jobs: createdJobs.map((job) => ({
            id: job.id,
            workflowId: job.workflowId,
            workflowLabel: job.workflowLabel,
            category: job.category,
            prompt: job.prompt,
            seed: job.seed,
            duration: job.duration,
            fps: job.fps,
            resolution: job.resolution,
            assetFieldIds: job.assetFieldIds || {},
            generateAudio: job.generateAudio ?? null,
            folderId: job.folderId || null,
            status: job.status,
          })),
        })
      }

      void run().catch((error) => {
        respond({
          success: false,
          error: error instanceof Error ? error.message : String(error || 'Could not queue prompt generation batch.'),
        })
      })
    }

    window.addEventListener('comfystudio-mcp-queue-prompt-generation-batch', handler)
    return () => window.removeEventListener('comfystudio-mcp-queue-prompt-generation-batch', handler)
  }, [
    addComfyLog,
    allowQueueWhileWaiting,
    createQueuedJob,
    duration,
    effectiveImageResolution,
    fps,
    isConnected,
    launcherCanAutoStart,
    negativePrompt,
    resolution,
    validateDependenciesForQueue,
  ])

  useEffect(() => {
    const handler = (event) => {
      const detail = event?.detail || {}
      const respond = typeof detail.respond === 'function' ? detail.respond : null
      if (!respond) return

      const workflowId = String(detail.workflowId || '').trim()
      const batchId = String(detail.batchId || '').trim()
      const requestedJobIds = new Set(
        (Array.isArray(detail.jobIds) ? detail.jobIds : [])
          .map((value) => String(value || '').trim())
          .filter(Boolean)
      )
      const includeDone = detail.includeDone !== false
      const limit = Math.max(1, Math.min(500, Math.floor(Number(detail.limit) || 100)))
      let jobs = [...queueRef.current]
      if (workflowId) jobs = jobs.filter((job) => String(job?.workflowId || '') === workflowId)
      if (batchId) jobs = jobs.filter((job) => String(job?.mcpBatch?.id || '') === batchId)
      if (requestedJobIds.size > 0) jobs = jobs.filter((job) => requestedJobIds.has(String(job?.id || '')))
      if (!includeDone) jobs = jobs.filter((job) => !['done', 'error', 'cancelled'].includes(String(job?.status || '').toLowerCase()))
      jobs = jobs.slice(-limit).reverse()

      respond({
        success: true,
        action: 'get_generation_queue_status',
        count: jobs.length,
        activeCount: jobs.filter((job) => ACTIVE_JOB_STATUSES.includes(job?.status)).length,
        jobs: jobs.map((job) => ({
          id: job.id,
          workflowId: job.workflowId,
          workflowLabel: job.workflowLabel,
          status: job.status,
          progress: Number(job.progress) || 0,
          promptId: job.promptId || null,
          promptLabel: job.mcpBatch?.promptLabel || null,
          batchId: job.mcpBatch?.id || null,
          duration: job.duration || null,
          resolution: job.resolution || null,
          resultAssetIds: Array.isArray(job.resultAssetIds) ? job.resultAssetIds : [],
          error: job.error || null,
        })),
      })
    }

    window.addEventListener('comfystudio-mcp-get-generation-queue-status', handler)
    return () => window.removeEventListener('comfystudio-mcp-get-generation-queue-status', handler)
  }, [])

  const rememberLatestWorkflowPreview = useCallback((job, importedAssets = []) => {
    const previewAssets = importedAssets.filter((asset) => (
      asset?.url && ['video', 'image', 'audio'].includes(asset.type)
    ))
    const previewAsset = previewAssets[0] || importedAssets[0] || null
    if (!previewAsset || !job?.workflowId) return
    setLatestWorkflowPreview({
      workflowId: job.workflowId,
      asset: previewAsset,
      assets: previewAssets.length > 0 ? previewAssets : [previewAsset],
      index: 0,
      updatedAt: Date.now(),
    })
  }, [])

  const handleCreateAngleSheetForJob = useCallback(async (job) => {
    if (!job || !Array.isArray(job.resultAssetIds) || job.resultAssetIds.length === 0) return
    const targetProjectHandle = job?.originProject?.handle || currentProjectHandle
    if (!targetProjectHandle) {
      addComfyLog('error', 'Open or create a project before creating an angle sheet.')
      return
    }
    const directResultAssets = Array.isArray(job?.resultAssets)
      ? job.resultAssets.filter((asset) => asset?.type === 'image')
      : []
    const imageAssets = directResultAssets.length > 0
      ? directResultAssets
      : job.resultAssetIds
        .map((id) => assets.find((asset) => asset?.id === id) || null)
        .filter((asset) => asset?.type === 'image')
    if (imageAssets.length === 0) {
      addComfyLog('error', 'No generated image angles found for this job.')
      return
    }
    updateJob(job.id, { isCombiningAngles: true, combineError: null })
    try {
      const resolveAssetUrl = async (asset) => {
        if (asset?.path) {
          try { return await getProjectFileUrl(targetProjectHandle, asset.path) } catch (_) {}
        }
        return asset?.url || null
      }
      const loadImage = (src) => new Promise((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.onerror = () => reject(new Error(`Failed to load image: ${src}`))
        img.src = src
      })
      const urls = (await Promise.all(imageAssets.map(resolveAssetUrl))).filter(Boolean)
      if (urls.length === 0) throw new Error('Could not resolve generated image files')
      const images = await Promise.all(urls.map(loadImage))
      const cols = Math.min(4, Math.max(1, images.length))
      const rows = Math.ceil(images.length / cols)
      const cellWidth = 1024
      const cellHeight = 576
      const canvas = document.createElement('canvas')
      canvas.width = cols * cellWidth
      canvas.height = rows * cellHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas initialization failed')
      ctx.fillStyle = '#0b0e14'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      images.forEach((img, index) => {
        const col = index % cols
        const row = Math.floor(index / cols)
        const scale = Math.min(cellWidth / Math.max(1, img.width), cellHeight / Math.max(1, img.height))
        const drawW = Math.max(1, Math.floor(img.width * scale))
        const drawH = Math.max(1, Math.floor(img.height * scale))
        const x = col * cellWidth + Math.floor((cellWidth - drawW) / 2)
        const y = row * cellHeight + Math.floor((cellHeight - drawH) / 2)
        ctx.drawImage(img, x, y, drawW, drawH)
      })
      const sheetBlob = await new Promise((resolve, reject) => {
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Failed to export angle sheet'))), 'image/png')
      })
      const stamp = new Date().toISOString().replace(/[:.]/g, '-')
      const sourceAsset = imageAssets[0] || null
      const peopleWizardAssetPrefix = slugifyNameToken(
        job?.peopleWizard?.assetPrefix
          || inferPeopleWizardAssetPrefix(sourceAsset, '')
          || '',
        { fallback: '', maxLength: 48 }
      )
      const sheetBaseName = peopleWizardAssetPrefix
        ? buildPeopleWizardAssetName(peopleWizardAssetPrefix, 'sheet', 'angle_sheet')
        : `angle_sheet_${stamp}`
      const file = new File([sheetBlob], `${sheetBaseName}.png`, { type: 'image/png' })
      const assetInfo = await importAsset(targetProjectHandle, file, 'images')
      const newAsset = addAsset({
        name: `${sheetBaseName}.png`,
        type: 'image',
        path: assetInfo.path,
        url: areProjectHandlesSame(targetProjectHandle, currentProjectHandle) ? URL.createObjectURL(file) : null,
        peopleWizard: job?.peopleWizard ? {
          ...job.peopleWizard,
          assetPrefix: peopleWizardAssetPrefix || job.peopleWizard.assetPrefix || '',
        } : undefined,
      })
      if (!newAsset) throw new Error('Failed to register angle sheet in assets')
      await saveProject?.()
      updateJob(job.id, { angleSheetAssetId: newAsset.id, isCombiningAngles: false, combineError: null })
      addComfyLog('ok', `Angle sheet created: ${assetInfo.fileName}`)
      return newAsset
    } catch (error) {
      const message = error?.message || 'Failed to create angle sheet'
      updateJob(job.id, { isCombiningAngles: false, combineError: message })
      addComfyLog('error', message)
      return null
    }
  }, [addAsset, addComfyLog, assets, buildPeopleWizardAssetName, currentProjectHandle, inferPeopleWizardAssetPrefix, saveProject, updateJob])

  // Job execution lives in services/generationJobRunner. The ctx ref hands the
  // runner fresh component state on every call without re-creating it.
  const generationRunnerCtxRef = useRef(null)
  generationRunnerCtxRef.current = {
    assets,
    currentProjectHandle,
    importedMediaSignaturesRef,
    generateName,
    addAsset,
    saveProject,
    addComfyLog,
    setVoicePreviews,
    updateJob,
    buildPeopleWizardAssetName,
    handleCreateAngleSheetForJob,
    rememberLatestWorkflowPreview,
    finalizeStoryboardPdfBatchForJob,
  }
  const { runJob } = useMemo(
    () => createGenerationJobRunner(() => generationRunnerCtxRef.current),
    []
  )

  const processQueue = useCallback(async () => {
    if (processingRef.current) return
    if (queuePausedRef.current) return
    if (!isConnected) return
    const nextJob = queueRef.current.find((job) => (
      job.status === 'queued' && !startedJobIdsRef.current.has(job.id)
    ))
    if (!nextJob) return

    startedJobIdsRef.current.add(nextJob.id)
    processingRef.current = true
    setActiveJobId(nextJob.id)

    const jobStartTime = Date.now()
    await runJob(nextJob)
    const jobElapsed = Date.now() - jobStartTime

    processingRef.current = false
    setActiveJobId(null)

    const finishedJob = queueRef.current.find(j => j.id === nextJob.id)
    if (!finishedJob || finishedJob.status === 'queued') {
      const desyncMsg = 'Queue state desynced; blocked repeated execution for this job.'
      addComfyLog('error', `${desyncMsg} (${String(nextJob.id).slice(0, 12)}…)`)
      updateJob(nextJob.id, {
        status: 'error',
        error: desyncMsg,
        progress: 0,
      })
    }
    const didFail = finishedJob?.status === 'error' || finishedJob?.status === 'queued'

    if (didFail && jobElapsed < RAPID_FAIL_THRESHOLD_MS) {
      consecutiveRapidFailsRef.current += 1
    } else {
      consecutiveRapidFailsRef.current = 0
    }

    if (consecutiveRapidFailsRef.current >= MAX_CONSECUTIVE_RAPID_FAILS) {
      queuePausedRef.current = true
      consecutiveRapidFailsRef.current = 0
      const remaining = queueRef.current.filter(j => j.status === 'queued').length
      addComfyLog('error', `Queue auto-paused: ${MAX_CONSECUTIVE_RAPID_FAILS} jobs failed rapidly in a row (${remaining} jobs still queued). Check ComfyUI, then use Clear Queue or resume.`)
      setGenerationQueue(prev => prev.map(j =>
        j.status === 'queued' ? { ...j, status: 'paused' } : j
      ))
      return
    }

    const remaining = queueRef.current.find(j => j.status === 'queued')
    if (!remaining) return

    const timeSinceFinish = Date.now() - jobStartTime
    const delay = Math.max(MIN_JOB_INTERVAL_MS - timeSinceFinish, 0)
    setTimeout(() => {
      processQueue()
    }, delay)
  }, [runJob, addComfyLog, updateJob, isConnected])

  useEffect(() => {
    processQueue()
  }, [generationQueue, processQueue, isConnected])

  const randomizeSeed = () => setSeed(Math.floor(Math.random() * 1000000000))

  // Determine if input column should show
  const showInputColumn = generationMode === 'single' && (
    assetInputSlots.length > 0 ||
    (selectedWorkflowManifest?.needsImage ?? currentWorkflow?.needsImage)
  )
  const inputAssetFilterType = activeAssetSlot?.assetType || selectedWorkflowManifest?.inputAssetType || (showInputColumn ? 'image' : null)
  const selectedPreviewWorkflowId = selectedWorkflowManifest?.workflowId || workflowId
  const workflowPreviewAssets = latestWorkflowPreview?.workflowId === selectedPreviewWorkflowId
    ? (latestWorkflowPreview.assets || (latestWorkflowPreview.asset ? [latestWorkflowPreview.asset] : []))
    : []
  const workflowPreviewAssetIndex = latestWorkflowPreview?.workflowId === selectedPreviewWorkflowId
    ? Math.max(0, Math.min(Number(latestWorkflowPreview.index) || 0, Math.max(0, workflowPreviewAssets.length - 1)))
    : 0
  const workflowPreviewAsset = workflowPreviewAssets.length > 0
    ? workflowPreviewAssets[workflowPreviewAssetIndex]
    : null

  const workflowDetailValues = {
    previewAsset: workflowPreviewAsset,
    previewAssets: workflowPreviewAssets,
    previewAssetIndex: workflowPreviewAssetIndex,
    selectedAsset,
    audioAsset: selectedAudioAsset,
    ...selectedAssetFields,
    ...templateParameterValues,
    prompt,
    musicTags,
    lyrics,
    duration,
    musicDuration,
    resolution,
    imageResolution,
    fps,
    interpolationMultiplier,
    enableFpsMultiplier,
    seed,
    customWorkflows: {
      image: {
        ...customGenerateImageWorkflow,
        validation: customGenerateImageValidation,
        bridge: {
          ...yoloMusicCustomKeyframeBridgeStatus,
          busy: yoloMusicCustomKeyframeBridgeBusy,
        },
      },
      video: {
        ...customGenerateVideoWorkflow,
        validation: customGenerateVideoValidation,
        bridge: {
          ...yoloMusicCustomKeyframeBridgeStatus,
          busy: yoloMusicCustomKeyframeBridgeBusy,
        },
      },
    },
  }

  const workflowDetailActions = {
    onGenerate: handleGenerate,
    onOpenApiKeyDialog: () => setApiKeyDialogOpen(true),
    onPreviewAssetIndexChange: (nextIndex) => {
      setLatestWorkflowPreview((prev) => {
        if (!prev || prev.workflowId !== selectedPreviewWorkflowId) return prev
        const assetsForPreview = prev.assets || (prev.asset ? [prev.asset] : [])
        if (assetsForPreview.length === 0) return prev
        const clampedIndex = Math.max(0, Math.min(Number(nextIndex) || 0, assetsForPreview.length - 1))
        return {
          ...prev,
          asset: assetsForPreview[clampedIndex],
          index: clampedIndex,
        }
      })
    },
    onSelectAsset: (asset) => {
      setSelectedAsset(asset)
      setSelectedAssetId(asset?.id || null)
    },
    onSelectAssetField: (fieldId, asset) => {
      if (fieldId === 'audioAsset') {
        setSelectedAudioAsset(asset)
        setSelectedAudioAssetId(asset?.id || null)
        return
      }
      setSelectedAssetFields((prev) => ({ ...prev, [fieldId]: asset || null }))
      setSelectedAssetFieldIds((prev) => {
        const next = { ...(prev || {}) }
        if (asset?.id) {
          next[fieldId] = asset.id
        } else {
          delete next[fieldId]
        }
        return next
      })
    },
    onOpenCustomWorkflow: handleOpenCustomGenerateWorkflowInComfyUi,
    onImportCustomWorkflow: handleImportCustomGenerateWorkflow,
    onClearCustomWorkflow: handleClearCustomGenerateWorkflow,
    onInstallCustomBridge: handleInstallYoloMusicCustomKeyframeBridge,
    onCheckCustomBridge: handleCheckYoloMusicCustomKeyframeBridge,
    randomizeSeed,
    setValue: (key, value) => {
      switch (key) {
        case 'prompt':
          setPrompt(value)
          break
        case 'musicTags':
          setMusicTags(value)
          break
        case 'lyrics':
          setLyrics(value)
          break
        case 'duration':
          setDuration(value)
          break
        case 'musicDuration':
          setMusicDuration(value)
          break
        case 'resolution':
          setResolution(value)
          break
        case 'imageResolution':
          setImageResolution(value)
          break
        case 'fps':
          setFps(value)
          break
        case 'interpolationMultiplier':
          setInterpolationMultiplier(value)
          break
        case 'enableFpsMultiplier':
          setEnableFpsMultiplier(Boolean(value))
          break
        case 'seed':
          setSeed(value)
          break
        default:
          if ((selectedWorkflowManifest?.fields || []).some((field) => field?.id === key && field?.templateParameter)) {
            setTemplateParameterValues((prev) => ({ ...(prev || {}), [key]: value }))
          }
          break
      }
    },
  }

  // ============================================
  // Render
  // ============================================
  const queuedJobCount = generationQueue.filter((job) => job.status === 'queued').length
  const showLauncherBanner = showComfyGatingBanner

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-sf-dark-950">
      {showLauncherBanner && (
        <div className="px-4 py-2.5 border-b border-sky-500/30 bg-sky-500/10 flex items-center gap-3">
          <Loader2 className={`w-4 h-4 text-sky-300 ${launcherIsBooting || launcherWaitingForExternal ? 'animate-spin' : ''}`} />
          <div className="flex-1 min-w-0 text-[12px] text-sky-100">
            {launcherIsBooting && (
              <>
                <span className="font-semibold">ComfyUI is starting…</span>{' '}
                <span className="text-sky-200/85">Your generations will dispatch automatically the moment it's ready.</span>
                {queuedJobCount > 0 && (
                  <span className="ml-2 text-sky-200/85">{queuedJobCount} job{queuedJobCount === 1 ? '' : 's'} queued.</span>
                )}
              </>
            )}
            {launcherWaitingForExternal && (
              <>
                <span className="font-semibold">Waiting on ComfyUI…</span>{' '}
                <span className="text-sky-200/85">Detected at {launcherState?.httpBase || 'localhost'}, but it isn't responding yet.</span>
              </>
            )}
            {!launcherIsBooting && !launcherWaitingForExternal && launcherCanAutoStart && (
              <>
                <span className="font-semibold">ComfyUI is offline.</span>{' '}
                <span className="text-sky-200/85">Hit Start (or just queue a job) and Velorn will boot it for you.</span>
              </>
            )}
          </div>
          {launcherCanAutoStart && !launcherIsBooting && (
            <button
              type="button"
              onClick={() => { void startComfyLauncher() }}
              className="text-[11px] font-semibold px-2.5 py-1 rounded bg-sky-500 hover:bg-sky-400 text-white transition-colors"
            >
              Start ComfyUI
            </button>
          )}
        </div>
      )}
      {/* Header */}
      <div className="h-12 flex items-center justify-between px-4 border-b border-sf-dark-700">
        <div className="flex items-center gap-3">
          {/* No wordmark: the app tab already says "Generate", and the mode
              chips act as the page title. */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-sf-dark-800 border border-sf-dark-700">
            <button
              onClick={() => {
                setGenerationMode('single')
                setWorkflowDetailOpen(false)
              }}
              className={`px-3 py-1 rounded text-xs transition-colors ${generationMode === 'single' ? 'bg-sf-accent text-white' : 'text-sf-text-muted hover:text-sf-text-primary'}`}
            >
              Generate
            </button>
            <button
              onClick={() => {
                setGenerationMode('yolo')
                setWorkflowDetailOpen(false)
              }}
              className={`px-3 py-1 rounded text-xs transition-colors ${generationMode === 'yolo' ? 'bg-sf-accent text-white' : 'text-sf-text-muted hover:text-sf-text-primary'}`}
            >
              Director
            </button>
          </div>
        </div>

        {/* Connection status */}
        <div className="flex items-center gap-2">
          {activeCount > 0 && <span className="text-[10px] text-sf-text-muted">Running: {activeCount}</span>}
          {queuedCount > 0 && <span className="text-[10px] text-sf-text-muted">Queued: {queuedCount}</span>}
          {queueCount > 0 && <span className="text-[10px] text-sf-text-muted">ComfyUI Queue: {queueCount}</span>}
          <div className={`w-2 h-2 rounded-full ${isConnected ? (wsConnected ? 'bg-green-500' : 'bg-yellow-500') : 'bg-red-500'}`} title={isConnected ? (wsConnected ? 'Connected (WebSocket)' : 'Connected (HTTP)') : 'Disconnected'} />
          <span className="text-[10px] text-sf-text-muted">{isConnected ? 'ComfyUI' : 'Offline'}</span>
        </div>
      </div>

      {/* Main 3-column layout */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left: Input browser (conditional) */}
        {showInputColumn && (
          <div className="w-72 flex-shrink-0 border-r border-sf-dark-700 bg-sf-dark-900">
            <AssetInputBrowser
              selectedAsset={selectedAsset}
              onSelectAsset={(asset) => {
                setSelectedAsset(asset)
                setSelectedAssetId(asset?.id || null)
              }}
              filterType={inputAssetFilterType}
              frameTime={frameTime}
              onFrameTimeChange={setFrameTime}
              assetSlots={assetInputSlots}
              activeSlotId={activeAssetSlot?.id || 'asset'}
              onActiveSlotChange={setActiveAssetSlotId}
              selectedAssetFields={selectedAssetFields}
              onSelectAssetField={(fieldId, asset) => {
                setSelectedAssetFields((prev) => ({ ...prev, [fieldId]: asset || null }))
                setSelectedAssetFieldIds((prev) => {
                  const next = { ...(prev || {}) }
                  if (asset?.id) {
                    next[fieldId] = asset.id
                  } else {
                    delete next[fieldId]
                  }
                  return next
                })
              }}
            />
          </div>
        )}

        {/* Center: Settings - extra left padding in yolo mode when sidebar visible to center content with header tabs */}
        <div className={`flex-1 min-w-0 overflow-auto px-5 py-4 ${generationMode === 'yolo' && !rightSidebarCollapsed ? 'pl-40' : ''}`}>
          <div className={`mx-auto w-full space-y-4 ${generationMode === 'yolo' ? 'max-w-6xl' : 'max-w-5xl'}`}>
            {/* Timeline frame from editor (Extend with AI / Starting keyframe for AI) */}
            {frameForAI && generationMode === 'single' && (
              <div className="p-3 rounded-lg border border-sf-accent/40 bg-sf-accent/5">
                <div className="flex items-start gap-3">
                  <div className="w-24 h-14 flex-shrink-0 rounded overflow-hidden bg-sf-dark-800 border border-sf-dark-600">
                    <img src={frameForAI.blobUrl} alt="Timeline frame" className="w-full h-full object-contain" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-sf-text-primary">
                      {frameForAI.mode === 'extend' ? 'Extend with AI' : 'Starting keyframe for AI'}
                    </div>
                    <div className="text-[10px] text-sf-text-muted mt-0.5">
                      Frame from timeline at playhead. Choose any video workflow below, then enter a prompt and generate.
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      <button
                        type="button"
                        onClick={clearFrameForAI}
                        className="px-2 py-1 rounded text-[10px] bg-sf-dark-700 hover:bg-sf-dark-600 text-sf-text-muted hover:text-sf-text-primary transition-colors"
                      >
                        Clear timeline frame
                      </button>
                    </div>
                  </div>

                </div>
              </div>
            )}

            {generationMode === 'single' && (
              <>
                {!workflowDetailOpen ? (
                  workflowRoute === 'templates' && selectedComfyTemplate ? (
                    <TemplateDetail
                      template={selectedComfyTemplate}
                      onBack={() => setSelectedComfyTemplate(null)}
                      isConnected={isConnected}
                    />
                  ) : (
                    <WorkflowBrowser
                      workflows={visibleWorkflowManifests}
                      selectedWorkflowId={selectedWorkflowManifest?.id || workflowId}
                      route={workflowRoute}
                      onRouteChange={handleWorkflowRouteChange}
                      onSelectWorkflow={handleWorkflowManifestSelect}
                      onSelectTemplate={setSelectedComfyTemplate}
                      selectedTemplateName={selectedComfyTemplate?.name || ''}
                    />
                  )
                ) : (
                  <WorkflowDetail
                    workflow={selectedWorkflowManifest}
                    values={workflowDetailValues}
                    actions={workflowDetailActions}
                    setup={workflowSetupFlow}
                    disabled={isGenerateDisabled}
                    disabledReason={formError || (customGenerateNeedsSetup ? customGenerateDisabledReason : '')}
                    onBack={() => setWorkflowDetailOpen(false)}
                  />
                )}
              </>
            )}

            {generationMode === 'yolo' && (
              <>
                {!workflowDetailOpen ? (
                  <WorkflowBrowser
                    workflows={visibleWorkflowManifests}
                    selectedWorkflowId={selectedWorkflowManifest?.id || ''}
                    route={workflowRoute}
                    variant="create-launcher"
                    onRouteChange={handleWorkflowRouteChange}
                    onSelectWorkflow={handleWorkflowManifestSelect}
                  />
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setWorkflowDetailOpen(false)}
                      className="sticky top-0 z-20 inline-flex items-center gap-2 self-start rounded-lg border border-sf-dark-700 bg-sf-dark-950/90 px-3 py-1.5 text-xs text-sf-text-secondary shadow-sm backdrop-blur transition-colors hover:border-sf-dark-500 hover:text-sf-text-primary"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Back to create workflows
                    </button>

                {(isAdEasyMode || isBusinessAdCreator || isUgcAdCreator) ? (
                  <ActiveAdEasyComponent
                    assets={assets}
                    generationQueue={generationQueue}
                    yoloActivePlan={yoloActivePlan}
                    yoloQueueVariants={yoloQueueVariants}
                    yoloStoryboardAssetMap={yoloStoryboardAssetMap}
                    yoloUgcVoiceAssetMap={yoloUgcVoiceAssetMap}
                    yoloStoryboardReadyCount={yoloStoryboardReadyCount}
                    yoloActivePlanIsStale={yoloActivePlanIsStale}
                    yoloDependencyCheckInProgress={yoloDependencyCheckInProgress}
                    yoloAdCustomKeyframeWorkflow={yoloAdCustomKeyframeWorkflow}
                    yoloAdCustomKeyframeValidation={yoloAdCustomKeyframeValidation}
                    yoloCustomKeyframeBridgeStatus={yoloMusicCustomKeyframeBridgeStatus}
                    yoloCustomKeyframeBridgeBusy={yoloMusicCustomKeyframeBridgeBusy}
                    yoloScript={yoloScript}
                    setYoloScript={setYoloScript}
                    setYoloStyleNotes={setYoloStyleNotes}
                    setYoloAdBrandName={setYoloAdBrandName}
                    setYoloAdProductName={setYoloAdProductName}
                    setYoloAdColorPalette={setYoloAdColorPalette}
                    setYoloAdLogoConstraints={setYoloAdLogoConstraints}
                    setYoloAdSpokespersonRole={setYoloAdSpokespersonRole}
                    setYoloAdWardrobeNotes={setYoloAdWardrobeNotes}
                    setYoloAdProductAssetId={setYoloAdProductAssetId}
                    setYoloAdModelAssetId={setYoloAdModelAssetId}
                    setYoloAdFormatPreset={setYoloAdFormatPreset}
                    setYoloAdPlatformPreset={setYoloAdPlatformPreset}
                    setYoloAdStoryboardSource={setYoloAdStoryboardSource}
                    setYoloAdStoryboardTier={setYoloAdStoryboardTier}
                    setYoloAdVideoSource={setYoloAdVideoSource}
                    setYoloAdVideoTier={setYoloAdVideoTier}
                    setYoloAdLocalVideoWorkflowId={setYoloAdLocalVideoWorkflowId}
                    setYoloTargetDuration={setYoloTargetDuration}
                    setYoloShotsPerScene={setYoloShotsPerScene}
                    setYoloAnglesPerShot={setYoloAnglesPerShot}
                    setYoloTakesPerAngle={setYoloTakesPerAngle}
                    setYoloVideoFps={setYoloVideoFps}
                    setResolution={setResolution}
                    setImageResolution={setImageResolution}
                    handleBuildActiveYoloPlan={handleBuildActiveYoloPlan}
                    handleQueueYoloStoryboards={handleQueueYoloStoryboards}
                    handleQueueYoloShotStoryboard={handleQueueYoloShotStoryboard}
                    handleQueueYoloShotStoryboards={handleQueueYoloShotStoryboards}
                    handleQueueYoloVideos={handleQueueYoloVideos}
                    handleQueueYoloShotVideo={handleQueueYoloShotVideo}
                    handleQueueYoloShotVideos={handleQueueYoloShotVideos}
                    handleQueueUgcVoices={handleQueueUgcVoices}
                    handleQueueUgcVoicePreviews={handleQueueUgcVoicePreviews}
                    handleQueueUgcOneShot={handleQueueUgcOneShot}
                    voicePreviews={voicePreviews}
                    handleOpenYoloAdCustomKeyframeWorkflowInComfyUi={handleOpenYoloAdCustomKeyframeWorkflowInComfyUi}
                    handleImportYoloAdCustomKeyframeWorkflow={handleImportYoloAdCustomKeyframeWorkflow}
                    handleClearYoloAdCustomKeyframeWorkflow={handleClearYoloAdCustomKeyframeWorkflow}
                    handleInstallYoloMusicCustomKeyframeBridge={handleInstallYoloMusicCustomKeyframeBridge}
                    handleCheckYoloMusicCustomKeyframeBridge={handleCheckYoloMusicCustomKeyframeBridge}
                    handleYoloShotImageBeatChange={handleYoloShotImageBeatChange}
                    handleYoloShotVideoBeatChange={handleYoloShotVideoBeatChange}
                    handleYoloShotTakesChange={handleYoloShotTakesChange}
                    handleAssembleAdTimeline={handleAssembleAdTimeline}
                  />
                ) : isYoloMusicMode ? (
                  <MusicVideoEasyMode
                    draftStorageScope={generateWorkspaceProjectScope}
                    assets={assets}
                    yoloMusicAudioAssets={yoloMusicAudioAssets}
                    yoloMusicAudioAssetId={yoloMusicAudioAssetId}
                    setYoloMusicAudioAssetId={setYoloMusicAudioAssetId}
                    yoloMusicAudioKind={yoloMusicAudioKind}
                    setYoloMusicAudioKind={setYoloMusicAudioKind}
                    yoloMusicAsrLanguage={yoloMusicAsrLanguage}
                    setYoloMusicAsrLanguage={setYoloMusicAsrLanguage}
                    yoloMusicAudioAsset={yoloMusicAudioAsset}
                    yoloMusicStyleNotes={yoloMusicStyleNotes}
                    setYoloMusicStyleNotes={setYoloMusicStyleNotes}
                    yoloMusicTranscribingSrt={yoloMusicTranscribingSrt}
                    yoloMusicTranscriptionStatus={yoloMusicTranscriptionStatus}
                    handleYoloMusicTranscribeSrt={handleYoloMusicTranscribeSrt}
                    yoloMusicProvidedLyrics={yoloMusicProvidedLyrics}
                    setYoloMusicProvidedLyrics={setYoloMusicProvidedLyrics}
                    yoloMusicAlignProvidedLyrics={yoloMusicAlignProvidedLyrics}
                    setYoloMusicAlignProvidedLyrics={setYoloMusicAlignProvidedLyrics}
                    yoloMusicLyrics={yoloMusicLyrics}
                    setYoloMusicLyrics={setYoloMusicLyrics}
                    yoloMusicParsedLyrics={yoloMusicParsedLyrics}
                    yoloMusicScript={yoloMusicScript}
                    setYoloMusicScript={setYoloMusicScript}
                    yoloMusicCast={yoloMusicCast}
                    yoloMusicResolvedCast={yoloMusicResolvedCast}
                    setYoloMusicCast={setYoloMusicCast}
                    yoloMusicKeyframeWorkflowId={yoloStoryboardWorkflowId}
                    setYoloMusicKeyframeWorkflowId={setYoloMusicKeyframeWorkflowId}
                    yoloMusicKeyframeWorkflowOptions={YOLO_MUSIC_KEYFRAME_WORKFLOW_OPTIONS}
                    yoloMusicCustomKeyframeWorkflow={yoloMusicCustomKeyframeWorkflow}
                    yoloMusicCustomKeyframeValidation={yoloMusicCustomKeyframeValidation}
                    handleImportYoloMusicCustomKeyframeWorkflow={handleImportYoloMusicCustomKeyframeWorkflow}
                    handleOpenYoloMusicCustomKeyframeWorkflowInComfyUi={handleOpenYoloMusicCustomKeyframeWorkflowInComfyUi}
                    handleClearYoloMusicCustomKeyframeWorkflow={handleClearYoloMusicCustomKeyframeWorkflow}
                    yoloMusicBrollFallbackWorkflowId={yoloMusicBrollFallbackWorkflowId}
                    setYoloMusicBrollFallbackWorkflowId={setYoloMusicBrollFallbackWorkflowId}
                    yoloMusicBrollFallbackWorkflow={yoloMusicBrollFallbackWorkflow}
                    yoloMusicBrollFallbackValidation={yoloMusicBrollFallbackValidation}
                    handleImportYoloMusicBrollFallbackWorkflow={handleImportYoloMusicBrollFallbackWorkflow}
                    handleOpenYoloMusicBrollFallbackWorkflowInComfyUi={handleOpenYoloMusicBrollFallbackWorkflowInComfyUi}
                    handleClearYoloMusicBrollFallbackWorkflow={handleClearYoloMusicBrollFallbackWorkflow}
                    customKeyframeBridgeStatus={yoloMusicCustomKeyframeBridgeStatus}
                    customKeyframeBridgeBusy={yoloMusicCustomKeyframeBridgeBusy}
                    handleInstallYoloMusicCustomKeyframeBridge={handleInstallYoloMusicCustomKeyframeBridge}
                    handleCheckYoloMusicCustomKeyframeBridge={handleCheckYoloMusicCustomKeyframeBridge}
                    yoloMusicVideoWorkflowId={yoloDefaultVideoWorkflowId}
                    setYoloMusicVideoWorkflowId={setYoloMusicVideoWorkflowId}
                    yoloMusicVideoWorkflowOptions={YOLO_MUSIC_VIDEO_WORKFLOW_OPTIONS}
                    yoloMusicCustomVideoWorkflow={yoloMusicCustomVideoWorkflow}
                    yoloMusicCustomVideoValidation={yoloMusicCustomVideoValidation}
                    handleImportYoloMusicCustomVideoWorkflow={handleImportYoloMusicCustomVideoWorkflow}
                    handleOpenYoloMusicCustomVideoWorkflowInComfyUi={handleOpenYoloMusicCustomVideoWorkflowInComfyUi}
                    handleClearYoloMusicCustomVideoWorkflow={handleClearYoloMusicCustomVideoWorkflow}
                    handleUseYoloMusicLibraryWorkflow={handleUseYoloMusicLibraryWorkflow}
                    handleYoloMusicCastAdd={handleYoloMusicCastAdd}
                    handleYoloMusicCastRemove={handleYoloMusicCastRemove}
                    handleYoloMusicCastAssetChange={handleYoloMusicCastAssetChange}
                    handleYoloMusicCastSlugChange={handleYoloMusicCastSlugChange}
                    handleYoloMusicCastLabelChange={handleYoloMusicCastLabelChange}
                    handleYoloMusicCastRoleChange={handleYoloMusicCastRoleChange}
                    handleYoloMusicCastNotesChange={handleYoloMusicCastNotesChange}
                    handleImportYoloMusicCastImage={handleImportYoloMusicCastImage}
                    yoloMusicCastImageImporting={yoloMusicCastImageImporting}
                    queuePeopleWizardJob={queuePeopleWizardJob}
                    canUsePeopleWizardGeneration={Boolean(BUILTIN_WORKFLOW_PATHS['z-image-turbo'] && BUILTIN_WORKFLOW_PATHS['multi-angles'])}
                    generationQueue={generationQueue}
                    yoloActivePlan={yoloActivePlan}
                    yoloQueueVariants={yoloQueueVariants}
                    yoloStoryboardAssetMap={yoloStoryboardAssetMap}
                    yoloStoryboardReadyCount={yoloStoryboardReadyCount}
                    yoloActivePlanIsStale={yoloActivePlanIsStale}
                    yoloDependencyCheckInProgress={yoloDependencyCheckInProgress}
                    handleBuildActiveYoloPlan={handleBuildActiveYoloPlan}
                    handleQueueYoloStoryboards={handleQueueYoloStoryboards}
                    handleQueueYoloShotStoryboard={handleQueueYoloShotStoryboard}
                    handleQueueYoloShotStoryboards={handleQueueYoloShotStoryboards}
                    handleReplaceYoloMusicKeyframe={handleReplaceYoloMusicKeyframe}
                    handleReplaceYoloMusicVideo={handleReplaceYoloMusicVideo}
                    handleQueueYoloVideos={handleQueueYoloVideos}
                    handleQueueYoloShotVideo={handleQueueYoloShotVideo}
                    handleQueueYoloShotVideos={handleQueueYoloShotVideos}
                    handleYoloShotImageBeatChange={handleYoloShotImageBeatChange}
                    handleYoloShotNanoBananaReferencesChange={handleYoloShotNanoBananaReferencesChange}
                    handleYoloShotVideoBeatChange={handleYoloShotVideoBeatChange}
                    handleCopyMusicVideoLlmPrompt={handleCopyMusicVideoLlmPrompt}
                    handleAssembleMusicVideoTimeline={handleAssembleMusicVideoTimeline}
                    setYoloVideoFps={setYoloVideoFps}
                    setResolution={setResolution}
                    setImageResolution={setImageResolution}
                  />
                ) : isYoloShortFilmMode ? (
                  <ShortFilmEasyMode
                    assets={assets}
                    generationQueue={generationQueue}
                    draftStorageScope={generateWorkspaceProjectScope}
                    onQueueVoices={handleQueueShortFilmVoices}
                    onQueueKeyframes={handleQueueShortFilmKeyframes}
                    onQueueVideos={handleQueueShortFilmVideos}
                    onQueueCharacterImage={handleQueueShortFilmCharacterImage}
                    onQueueLocationImage={handleQueueShortFilmLocationImage}
                    onQueueStorySuggest={handleQueueShortFilmStorySuggest}
                    onQueueScript={handleQueueShortFilmScript}
                    onAssemble={handleAssembleShortFilmTimeline}
                    setYoloVideoFps={setYoloVideoFps}
                    setResolution={setResolution}
                    setImageResolution={setImageResolution}
                    customKeyframeWorkflow={shortFilmCustomKeyframeWorkflow}
                    customKeyframeValidation={shortFilmCustomKeyframeValidation}
                    customVideoWorkflow={shortFilmCustomVideoWorkflow}
                    customVideoValidation={shortFilmCustomVideoValidation}
                    onImportCustomKeyframeWorkflow={handleImportShortFilmCustomKeyframeWorkflow}
                    onOpenCustomKeyframeWorkflowInComfyUi={handleOpenShortFilmCustomKeyframeWorkflowInComfyUi}
                    onClearCustomKeyframeWorkflow={handleClearShortFilmCustomKeyframeWorkflow}
                    onImportCustomVideoWorkflow={handleImportShortFilmCustomVideoWorkflow}
                    onOpenCustomVideoWorkflowInComfyUi={handleOpenShortFilmCustomVideoWorkflowInComfyUi}
                    onClearCustomVideoWorkflow={handleClearShortFilmCustomVideoWorkflow}
                    onUseCustomLibraryWorkflow={handleUseShortFilmLibraryWorkflow}
                    customWorkflowBridgeStatus={yoloMusicCustomKeyframeBridgeStatus}
                    customWorkflowBridgeBusy={yoloMusicCustomKeyframeBridgeBusy}
                    onInstallCustomWorkflowBridge={handleInstallYoloMusicCustomKeyframeBridge}
                    onCheckCustomWorkflowBridge={handleCheckYoloMusicCustomKeyframeBridge}
                  />
                ) : (
                  <DirectorManualWorkspace
                    {...{
                      altPassBreakdownExpanded,
                      assets,
                      buildMusicVideoAltPrompt,
                      creatingStoryboardPdf,
                      currentProjectHandle,
                      directorFormatExpanded,
                      directorSubTab,
                      handleAdFormatPresetChange,
                      handleAdPlatformPresetChange,
                      handleAdScriptQuickChip,
                      handleBuildActiveYoloPlan,
                      handleCreateMusicAltScript,
                      handleCreateStoryboardPdf,
                      handleImportYoloMusicAudio,
                      handleInsertAdNativeTextClips,
                      handleMusicAltScriptChangeContent,
                      handleMusicAltScriptDelete,
                      handleMusicAltScriptRename,
                      handleMusicScriptQuickChip,
                      handleMusicStyleCardApply,
                      handleQueueYoloShotStoryboard,
                      handleQueueYoloShotVideo,
                      handleQueueYoloStoryboards,
                      handleQueueYoloVideos,
                      handleYoloMusicCastAdd,
                      handleYoloMusicCastAssetChange,
                      handleYoloMusicCastLabelChange,
                      handleYoloMusicCastNotesChange,
                      handleYoloMusicCastRemove,
                      handleYoloMusicCastRoleChange,
                      handleYoloMusicCastSlugChange,
                      handleYoloMusicTranscribeSrt,
                      handleYoloShotCameraDirectionChange,
                      handleYoloShotCameraPresetChange,
                      handleYoloShotDurationChange,
                      handleYoloShotImageBeatChange,
                      handleYoloShotTakesChange,
                      handleYoloShotVideoBeatChange,
                      isConnected,
                      isYoloMusicMode,
                      isYoloStillsStep,
                      isYoloVideoStep,
                      renderPassTabStrip,
                      runYoloDependencySnapshotCheck,
                      selectedYoloScene,
                      selectedYoloSceneId,
                      selectedYoloSceneIndex,
                      setAltPassBreakdownExpanded,
                      setApiKeyDialogOpen,
                      setDirectorFormatExpanded,
                      setDirectorSubTab,
                      setFormError,
                      setSelectedYoloSceneId,
                      setYoloAdBrandName,
                      setYoloAdColorPalette,
                      setYoloAdConsistency,
                      setYoloAdLocalVideoWorkflowId,
                      setYoloAdLogoConstraints,
                      setYoloAdModelAssetId,
                      setYoloAdProductAssetId,
                      setYoloAdProductName,
                      setYoloAdSpokespersonRole,
                      setYoloAdStoryboardSource,
                      setYoloAdStoryboardTier,
                      setYoloAdVideoSource,
                      setYoloAdVideoTier,
                      setYoloAdVoiceoverAssetId,
                      setYoloAdWardrobeNotes,
                      setYoloAnglesPerShot,
                      setYoloMusicAlignProvidedLyrics,
                      setYoloMusicAudioAssetId,
                      setYoloMusicAudioKind,
                      setYoloMusicConcept,
                      setYoloMusicLyrics,
                      setYoloMusicProvidedLyrics,
                      setYoloMusicQualityProfile,
                      setYoloMusicScript,
                      setYoloMusicStyleNotes,
                      setYoloMusicTargetDuration,
                      setYoloScript,
                      setYoloShotsPerScene,
                      setYoloStyleNotes,
                      setYoloTakesPerAngle,
                      setYoloTargetDuration,
                      setYoloVideoFps,
                      yoloActivePlan,
                      yoloActivePlanIsStale,
                      yoloAdBrandName,
                      yoloAdColorPalette,
                      yoloAdConsistency,
                      yoloAdFormatPreset,
                      yoloAdHasReferenceAnchors,
                      yoloAdLocalVideoWorkflowId,
                      yoloAdLogoConstraints,
                      yoloAdModelAssetId,
                      yoloAdNativeTextEntries,
                      yoloAdPlatformPreset,
                      yoloAdProductAssetId,
                      yoloAdProductName,
                      yoloAdRuntimeOptions,
                      yoloAdSelectedLocalVideoWorkflow,
                      yoloAdSpokespersonRole,
                      yoloAdVoiceoverAsset,
                      yoloAdVoiceoverAssetId,
                      yoloAdWardrobeNotes,
                      yoloAnglesPerShot,
                      yoloCanEditScenes,
                      yoloCloudCreditProjection,
                      yoloCloudCreditRows,
                      yoloDefaultVideoWorkflowId,
                      yoloDependencyCheckInProgress,
                      yoloDependencyPanel,
                      yoloDependencyWorkflowIds,
                      yoloModeLabel,
                      yoloMusicActiveAltParse,
                      yoloMusicActiveAltScript,
                      yoloMusicActiveTargetPlanWarnings,
                      yoloMusicAlignProvidedLyrics,
                      yoloMusicAudioAsset,
                      yoloMusicAudioAssetId,
                      yoloMusicAudioAssets,
                      yoloMusicAudioImporting,
                      yoloMusicAudioKind,
                      yoloMusicBriefStyleNotes,
                      yoloMusicCast,
                      yoloMusicConcept,
                      yoloMusicIsMasterActive,
                      yoloMusicLyrics,
                      yoloMusicParsedLyrics,
                      yoloMusicProvidedLyrics,
                      yoloMusicProvidedLyricsLines,
                      yoloMusicQualityProfile,
                      yoloMusicResolvedCast,
                      yoloMusicScript,
                      yoloMusicSongDurationSeconds,
                      yoloMusicStyleNotes,
                      yoloMusicTargetDuration,
                      yoloMusicTranscribingSrt,
                      yoloMusicTranscriptionStatus,
                      yoloNormalizedAdStoryboardTier,
                      yoloNormalizedAdVideoTier,
                      yoloQueueVariants,
                      yoloSceneCount,
                      yoloSceneStats,
                      yoloScript,
                      yoloSelectedAdFormatPreset,
                      yoloSelectedAdPlatformPreset,
                      yoloSelectedAdStageRouting,
                      yoloSelectedVideoWorkflowIds,
                      yoloSelectedVideoWorkflowSupportsCustomFps,
                      yoloShotsPerScene,
                      yoloStoryboardAssetMap,
                      yoloStoryboardProfileRuntime,
                      yoloStoryboardReadyCount,
                      yoloStoryboardSupportsReferenceAnchors,
                      yoloStoryboardTierOptions,
                      yoloStoryboardUsesCloudTier,
                      yoloStoryboardWorkflowId,
                      yoloStyleNotes,
                      yoloSubTabHelperText,
                      yoloSubTabTitle,
                      yoloTakesPerAngle,
                      yoloTargetDuration,
                      yoloVariants,
                      yoloVideoFps,
                      yoloVideoProfileRuntime,
                      yoloVideoTierOptions,
                      yoloVideoUsesCloudTier,
                    }}
                  />                )}
                  </>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right: Progress + Generate (collapsible) */}
        <GenerationSidePanel
          {...{
            assetNameById,
            bpm,
            category,
            currentOutputResolution,
            currentWorkflow,
            currentWorkflowRuntimeLabel,
            currentWorkflowTierMeta,
            currentWorkflowUsesCloud,
            dependencyCheck,
            dependencyCheckInProgress,
            duration,
            formError,
            formErrorCopyStatus,
            formErrorTroubleshootingHints,
            fps,
            frameForAI,
            generationMode,
            generationQueue,
            getFrameCount,
            handleClearGenerationQueue,
            handleCopyDependencyReport,
            handleCopyFormError,
            handleCreateAngleSheetForJob,
            handleGenerate,
            handleOpenCurrentWorkflowInComfyUi,
            handleRequeueFailedJob,
            handleResumeQueue,
            hasJobs,
            imageResolutionControlVisible,
            isConnected,
            isGenerateDisabled,
            isYoloMusicMode,
            keyscale,
            musicDuration,
            onOpenWorkflowSetup,
            resolution,
            rightSidebarCollapsed,
            runWorkflowDependencyCheck,
            seed,
            seedreamUsesInputResolution,
            selectedAsset,
            selectedWorkflowManifest,
            setApiKeyDialogOpen,
            setRightSidebarCollapsed,
            setWorkflowInfoExpanded,
            workflowId,
            workflowInfoExpanded,
            yoloDefaultVideoWorkflowId,
            yoloModeLabel,
            yoloMusicQualityProfile,
            yoloNormalizedAdStoryboardTier,
            yoloNormalizedAdVideoTier,
            yoloQueueVariants,
            yoloSceneCount,
            yoloSelectedAdStageRouting,
            yoloSelectedStoryboardTierMeta,
            yoloSelectedVideoTierMeta,
            yoloSelectedVideoWorkflowLabel,
            yoloSelectedVideoWorkflowSupportsCustomFps,
            yoloStoryboardProfileRuntime,
            yoloStoryboardProfileRuntimeMeta,
            yoloStoryboardReadyCount,
            yoloStoryboardUsesCloudTier,
            yoloStoryboardWorkflowId,
            yoloVariants,
            yoloVideoFps,
            yoloVideoProfileRuntime,
            yoloVideoProfileRuntimeMeta,
            yoloVideoTargetTierSummary,
            yoloVideoUsesCloudTier,
          }}
        />      </div>

      {/* ComfyUI activity log – always present, expand/collapse for troubleshooting */}
      <div className="flex-shrink-0 border-t border-sf-dark-700 bg-sf-dark-900">
        <button
          type="button"
          onClick={() => setComfyLogExpanded(prev => !prev)}
          className="w-full h-9 flex items-center justify-between gap-2 px-3 text-left text-[11px] text-sf-text-muted hover:bg-sf-dark-800 hover:text-sf-text-primary transition-colors"
          title={comfyLogExpanded ? 'Collapse ComfyUI log' : 'Show ComfyUI activity log'}
        >
          <span className="flex items-center gap-2">
            <Terminal className="w-3.5 h-3.5" />
            ComfyUI log
            {comfyLogLines.length > 0 && (
              <span className="text-[9px] opacity-70">{comfyLogLines.length} lines</span>
            )}
          </span>
          {comfyLogExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
        {comfyLogExpanded && (
          <div className="h-44 overflow-y-auto border-t border-sf-dark-700 bg-black/40 font-mono text-[10px] text-sf-text-secondary">
            {comfyLogLines.length === 0 ? (
              <div className="p-3 text-sf-text-muted">No activity yet. Queue a generation to see ComfyUI events here.</div>
            ) : (
              <div className="p-2 space-y-0.5">
                {comfyLogLines.map((line, i) => (
                  <div key={i} className={`flex gap-2 ${line.type === 'error' ? 'text-sf-error' : ''}`}>
                    <span className="text-sf-text-muted flex-shrink-0">[{line.ts}]</span>
                    <span className="break-all">{line.msg}</span>
                  </div>
                ))}
                <div ref={comfyLogEndRef} />
              </div>
            )}
          </div>
        )}
      </div>

      <ImageAnnotationModal
        isOpen={annotationModalOpen}
        onClose={closeAnnotationModal}
        initialImageUrl={annotationInitialUrl}
        otherImageAssets={assets.filter(a => a.type === 'image')}
        onUseAsRef={handleAnnotationUseAsRef}
      />
      <ConfirmDialog
        isOpen={Boolean(confirmDialog)}
        title={confirmDialog?.title || 'Confirm action'}
        message={confirmDialog?.message || ''}
        confirmLabel={confirmDialog?.confirmLabel || 'Confirm'}
        cancelLabel={confirmDialog?.cancelLabel || 'Cancel'}
        tone={confirmDialog?.tone || 'danger'}
        onConfirm={() => resolveConfirmDialog(true)}
        onCancel={() => resolveConfirmDialog(false)}
      />
      <ApiKeyDialog
        open={apiKeyDialogOpen}
        onClose={() => setApiKeyDialogOpen(false)}
      />
    </div>
  )
}

export default GenerateWorkspace
