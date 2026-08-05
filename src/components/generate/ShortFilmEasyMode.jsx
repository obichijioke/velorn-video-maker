import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import {
  Bot,
  CheckCircle2,
  Clipboard,
  Film,
  Image as ImageIcon,
  Layers,
  MapPin,
  Mic,
  Play,
  Plus,
  Trash2,
  Volume2,
  Wand2,
  Loader2,
} from 'lucide-react'
import {
  buildShortFilmVideoPrompt,
  ELEVENLABS_TTS_WORKFLOW_ID,
  CUSTOM_SHORT_FILM_KEYFRAME_WORKFLOW_ID,
  CUSTOM_SHORT_FILM_VIDEO_WORKFLOW_ID,
  SHORT_FILM_KEYFRAME_WORKFLOW_OPTIONS,
  SHORT_FILM_VIDEO_RESOLUTION_OPTIONS,
  SHORT_FILM_VIDEO_WORKFLOW_OPTIONS,
  getShortFilmVideoResolutionPreset,
  buildShortFilmCharacterPrompt,
  buildShortFilmLocationPrompt,
  SHORT_FILM_PICTURE_TRACK_NAME,
  SHORT_FILM_NARRATION_TRACK_NAME,
  SHORT_FILM_SFX_TRACK_NAME,
  getShortFilmVoTrackName,
} from '../../config/shortFilmConfig'
import {
  SHORT_FILM_STEPS as STEPS,
  SHORT_FILM_ASPECT_RATIO_OPTIONS as ASPECT_RATIO_OPTIONS,
  SHORT_FILM_FPS_OPTIONS as FPS_OPTIONS,
  SHORT_FILM_VOICE_WORKFLOW_OPTIONS as VOICE_WORKFLOW_OPTIONS,
  SHORT_FILM_ELEVENLABS_VOICE_OPTIONS as ELEVENLABS_VOICE_OPTIONS,
  useShortFilmStore,
} from '../../stores/shortFilmStore'
import {
  buildLlmBrief,
  cleanGeneratedScript,
  createShotPlan,
  formatResolutionLabel,
  parseDialogueLines,
  parseSuggestedStoryJson,
  resolveOutputResolution,
} from '../../services/shortFilmPlanner'
import lmstudio from '../../services/lmstudio'
import { useCustomWorkflowLibrary } from '../../hooks/useCustomWorkflowLibrary'
import { getImportedManifests } from '../../config/importedWorkflowRegistry'
import ShortFilmSceneBoard from './ShortFilmSceneBoard'
import ShortFilmDirectorChat from './ShortFilmDirectorChat'
import CustomWorkflowSlotCard from './CustomWorkflowSlotCard'

import { ORI_CHAT_OPEN_EVENT } from '../../services/agentChatShared'

const RESOLUTION_OPTIONS = SHORT_FILM_VIDEO_RESOLUTION_OPTIONS

function getAssetUrl(asset) {
  return asset?.url || asset?.thumbnailUrl || asset?.proxyUrl || asset?.path || ''
}

function getAssetName(asset) {
  return asset?.name || asset?.filename || asset?.label || 'Untitled asset'
}

function buttonClass(selected) {
  return selected
    ? 'border-sf-accent bg-sf-accent/20 text-sf-text-primary ring-1 ring-sf-accent/40'
    : 'border-sf-dark-600 bg-sf-dark-900 text-sf-text-secondary hover:border-sf-dark-500 hover:text-sf-text-primary'
}

function FieldLabel({ children }) {
  return <label className="text-[10px] uppercase tracking-wide text-sf-text-muted">{children}</label>
}

function Stat({ label, value }) {
  return (
    <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-950/60 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wide text-sf-text-muted">{label}</div>
      <div className="mt-1 text-sm font-semibold text-sf-text-primary">{value}</div>
    </div>
  )
}

function StepStatusDot({ status }) {
  if (status === 'complete') {
    return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-label="complete" />
  }
  const tone = status === 'partial' ? 'bg-amber-400' : 'bg-sf-dark-600'
  return <span className={`h-2 w-2 rounded-full ${tone}`} aria-label={status} />
}

function AssetSelect({ value, onChange, assets, placeholder = 'Choose reference image' }) {
  return (
    <select
      value={value || ''}
      onChange={(event) => onChange(event.target.value)}
      className="mt-1 w-full rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
    >
      <option value="">{placeholder}</option>
      {assets.map((asset) => (
        <option key={asset.id} value={asset.id}>{getAssetName(asset)}</option>
      ))}
    </select>
  )
}

function ReferencePreview({ asset }) {
  const url = getAssetUrl(asset)
  if (!url) {
    return (
      <div className="flex aspect-video items-center justify-center rounded-lg border border-dashed border-sf-dark-600 bg-sf-dark-950 text-sf-text-muted">
        <ImageIcon className="h-5 w-5" />
      </div>
    )
  }
  return (
    <div className="aspect-video overflow-hidden rounded-lg border border-sf-dark-700 bg-sf-dark-950">
      <img src={url} alt={getAssetName(asset)} className="h-full w-full object-cover" />
    </div>
  )
}

export default function ShortFilmEasyMode({
  assets = [],
  generationQueue = [],
  draftStorageScope = '',
  onQueueVoices,
  onQueueKeyframes,
  onQueueVideos,
  onQueueCharacterImage,
  onQueueLocationImage,
  onQueueStorySuggest,
  onQueueScript,
  onAssemble,
  setResolution,
  setImageResolution,
  setYoloVideoFps,
  customKeyframeWorkflow,
  customKeyframeValidation,
  customVideoWorkflow,
  customVideoValidation,
  onImportCustomKeyframeWorkflow,
  onOpenCustomKeyframeWorkflowInComfyUi,
  onClearCustomKeyframeWorkflow,
  onImportCustomVideoWorkflow,
  onOpenCustomVideoWorkflowInComfyUi,
  onClearCustomVideoWorkflow,
  onUseCustomLibraryWorkflow,
  customWorkflowBridgeStatus,
  customWorkflowBridgeBusy = false,
  onInstallCustomWorkflowBridge,
  onCheckCustomWorkflowBridge,
}) {
  const draft = useShortFilmStore((state) => state.draft)
  const characters = useShortFilmStore((state) => state.characters)
  const locations = useShortFilmStore((state) => state.locations)
  const shotPlan = useShortFilmStore((state) => state.shotPlan)
  const setScope = useShortFilmStore((state) => state.setScope)
  const updateDraft = useShortFilmStore((state) => state.updateDraft)
  const setCharacters = useShortFilmStore((state) => state.setCharacters)
  const updateCharacter = useShortFilmStore((state) => state.updateCharacter)
  const addCharacter = useShortFilmStore((state) => state.addCharacter)
  const removeCharacter = useShortFilmStore((state) => state.removeCharacter)
  const setLocations = useShortFilmStore((state) => state.setLocations)
  const updateLocation = useShortFilmStore((state) => state.updateLocation)
  const addLocation = useShortFilmStore((state) => state.addLocation)
  const removeLocation = useShortFilmStore((state) => state.removeLocation)
  const setShotPlan = useShortFilmStore((state) => state.setShotPlan)
  const updateShotPlanShot = useShortFilmStore((state) => state.updateShotPlanShot)
  const clearShotPlanShots = useShortFilmStore((state) => state.clearShotPlan)

  // Hydrate this project's draft before first paint so nothing reads or persists
  // over another project's saved state.
  useLayoutEffect(() => {
    setScope(draftStorageScope)
  }, [draftStorageScope, setScope])
  // The chat itself is a floating widget (see ShortFilmDirectorChat); this
  // just pops it open from the sidebar card.
  const openDirectorChat = () => {
    window.dispatchEvent(new CustomEvent(ORI_CHAT_OPEN_EVENT))
  }
  const [briefStatus, setBriefStatus] = useState('')
  const [voiceStatus, setVoiceStatus] = useState('')
  const [keyframeStatus, setKeyframeStatus] = useState('')
  const [videoStatus, setVideoStatus] = useState('')
  const [selectedVideoShotId, setSelectedVideoShotId] = useState('')
  const [videoPromptOverrides, setVideoPromptOverrides] = useState({})

  const [storySuggestTopic, setStorySuggestTopic] = useState('')
  const [storySuggestProvider, setStorySuggestProvider] = useState('cloud')
  const [storySuggestLoading, setStorySuggestLoading] = useState(false)
  const [storySuggestError, setStorySuggestError] = useState('')
  const [storySuggestResult, setStorySuggestResult] = useState(null)
  const [cloudJobId, setCloudJobId] = useState('')

  const [assembleStatus, setAssembleStatus] = useState('')
  const [assembleResult, setAssembleResult] = useState(null)
  const [isAssembling, setIsAssembling] = useState(false)

  const [voiceLineOverrides, setVoiceLineOverrides] = useState({})
  const [revoicingLineId, setRevoicingLineId] = useState('')

  const [keyframePromptOverrides, setKeyframePromptOverrides] = useState({})
  const [requeuingKeyframeShotId, setRequeuingKeyframeShotId] = useState('')

  const [scriptGenProvider, setScriptGenProvider] = useState('cloud')
  const [scriptGenLoading, setScriptGenLoading] = useState(false)
  const [scriptGenError, setScriptGenError] = useState('')
  const [scriptCloudJobId, setScriptCloudJobId] = useState('')

  const [characterGenWorkflow, setCharacterGenWorkflow] = useState({})
  const [characterGenPrompt, setCharacterGenPrompt] = useState({})

  const [locationGenWorkflow, setLocationGenWorkflow] = useState({})
  const [locationGenPrompt, setLocationGenPrompt] = useState({})
  const [locationGenAngle, setLocationGenAngle] = useState({})

  const imageAssets = useMemo(
    () => assets.filter((asset) => asset?.type === 'image'),
    [assets]
  )
  const outputResolution = useMemo(
    () => resolveOutputResolution(draft.aspectRatio, draft.resolutionPreset),
    [draft.aspectRatio, draft.resolutionPreset]
  )
  const outputResolutionLabel = formatResolutionLabel(outputResolution)
  // Video jobs may render smaller than the project preset when the selected
  // engine caps out (WAN 2.2 tops out at 720p, mirroring music video mode).
  const videoOutputResolution = useMemo(
    () => resolveOutputResolution(
      draft.aspectRatio,
      getShortFilmVideoResolutionPreset(draft.videoWorkflow, draft.resolutionPreset)
    ),
    [draft.aspectRatio, draft.resolutionPreset, draft.videoWorkflow]
  )
  const videoOutputResolutionLabel = formatResolutionLabel(videoOutputResolution)
  const selectedVideoWorkflowOption = SHORT_FILM_VIDEO_WORKFLOW_OPTIONS.find((option) => option.id === draft.videoWorkflow)
    || SHORT_FILM_VIDEO_WORKFLOW_OPTIONS[0]
  const customKeyframeSelected = draft.keyframeWorkflow === CUSTOM_SHORT_FILM_KEYFRAME_WORKFLOW_ID
  const customVideoSelected = draft.videoWorkflow === CUSTOM_SHORT_FILM_VIDEO_WORKFLOW_ID
  const customKeyframeLoaded = Boolean(String(customKeyframeWorkflow?.jsonText || '').trim())
  const customVideoLoaded = Boolean(String(customVideoWorkflow?.jsonText || '').trim())
  const customKeyframeValidationState = customKeyframeValidation
    || { ok: false, message: 'No custom workflow loaded yet.', missing: [], warnings: [], endpoints: {} }
  const customVideoValidationState = customVideoValidation
    || { ok: false, message: 'No custom video workflow loaded yet.', missing: [], warnings: [], endpoints: {} }
  const dialogueLines = useMemo(
    () => parseDialogueLines(draft.screenplay, characters),
    [characters, draft.screenplay]
  )
  const llmBrief = useMemo(
    () => buildLlmBrief({ draft, characters, locations }),
    [characters, draft, locations]
  )
  const voiceJobByDialogueId = useMemo(() => {
    const map = new Map()
    for (const job of generationQueue || []) {
      if (job?.workflowId !== ELEVENLABS_TTS_WORKFLOW_ID) continue
      if (job?.shortFilm?.kind !== 'dialogue-voice') continue
      if (job.shortFilm.title && job.shortFilm.title !== draft.title) continue
      const dialogueId = String(job.shortFilm.dialogueId || '')
      if (!dialogueId) continue
      const previous = map.get(dialogueId)
      if (!previous || Number(job.createdAt || 0) >= Number(previous.createdAt || 0)) {
        map.set(dialogueId, job)
      }
    }
    return map
  }, [draft.title, generationQueue])
  const keyframeJobByShotId = useMemo(() => {
    const map = new Map()
    for (const job of generationQueue || []) {
      if (job?.shortFilm?.kind !== 'shot-keyframe') continue
      if (job.shortFilm.title && job.shortFilm.title !== draft.title) continue
      const shotId = String(job.shortFilm.shotId || '')
      if (!shotId) continue
      const previous = map.get(shotId)
      if (!previous || Number(job.createdAt || 0) >= Number(previous.createdAt || 0)) {
        map.set(shotId, job)
      }
    }
    return map
  }, [draft.title, generationQueue])
  const keyframeAssetByShotId = useMemo(() => {
    const map = new Map()
    for (const asset of assets || []) {
      if (asset?.type !== 'image') continue
      if (asset?.shortFilm?.kind !== 'shot-keyframe') continue
      if (asset.shortFilm.title && asset.shortFilm.title !== draft.title) continue
      const shotId = String(asset.shortFilm.shotId || '')
      if (!shotId) continue
      map.set(shotId, asset)
    }
    return map
  }, [assets, draft.title])
  const voiceAssetByDialogueId = useMemo(() => {
    const map = new Map()
    for (const asset of assets || []) {
      if (asset?.type !== 'audio') continue
      if (asset?.shortFilm?.kind !== 'dialogue-voice') continue
      if (asset.shortFilm.title && asset.shortFilm.title !== draft.title) continue
      const dialogueId = String(asset.shortFilm.dialogueId || '')
      if (!dialogueId) continue
      map.set(dialogueId, asset)
    }
    return map
  }, [assets, draft.title])
  const videoJobByShotId = useMemo(() => {
    const map = new Map()
    for (const job of generationQueue || []) {
      if (job?.shortFilm?.kind !== 'shot-video') continue
      if (job.shortFilm.title && job.shortFilm.title !== draft.title) continue
      const shotId = String(job.shortFilm.shotId || '')
      if (!shotId) continue
      const previous = map.get(shotId)
      if (!previous || Number(job.createdAt || 0) >= Number(previous.createdAt || 0)) {
        map.set(shotId, job)
      }
    }
    return map
  }, [draft.title, generationQueue])
  const videoAssetByShotId = useMemo(() => {
    const map = new Map()
    for (const asset of assets || []) {
      if (asset?.type !== 'video') continue
      if (asset?.shortFilm?.kind !== 'shot-video') continue
      if (asset.shortFilm.title && asset.shortFilm.title !== draft.title) continue
      const shotId = String(asset.shortFilm.shotId || '')
      if (!shotId) continue
      map.set(shotId, asset)
    }
    return map
  }, [assets, draft.title])

  useEffect(() => {
    setResolution?.(outputResolution)
    setImageResolution?.(outputResolution)
    setYoloVideoFps?.(Number(draft.videoFps) || 24)
  }, [draft.videoFps, outputResolution, setImageResolution, setResolution, setYoloVideoFps])

  // Sync character prompt previews when character details change
  useEffect(() => {
    setCharacterGenPrompt((prev) => {
      const next = { ...prev }
      let updated = false
      for (const char of characters) {
        if (!next[char.id]) {
          next[char.id] = buildShortFilmCharacterPrompt(char, draft.creativeDirection)
          updated = true
        }
      }
      return updated ? next : prev
    })
  }, [characters, draft.creativeDirection])

  // Auto-bind character image references when they finish generating
  useEffect(() => {
    let changed = false
    const nextCharacters = characters.map((char) => {
      const matchingAsset = assets.find((asset) => {
        if (asset?.type !== 'image') return false
        return (
          asset?.shortFilm?.kind === 'character-reference' &&
          String(asset.shortFilm.characterId) === String(char.id)
        )
      })
      if (matchingAsset && char.referenceAssetId !== matchingAsset.id) {
        changed = true
        return { ...char, referenceAssetId: matchingAsset.id }
      }
      return char
    })
    if (changed) {
      setCharacters(nextCharacters)
    }
  }, [assets, characters])

  // Sync location prompt previews when location details or selected angle changes
  useEffect(() => {
    setLocationGenPrompt((prev) => {
      const next = { ...prev }
      let updated = false
      for (const loc of locations) {
        const selectedAngleId = locationGenAngle[loc.id] || 'heroAssetId'
        const angleLabel = selectedAngleId === 'heroAssetId' ? 'Hero'
          : selectedAngleId === 'wideAssetId' ? 'Wide'
          : selectedAngleId === 'reverseAssetId' ? 'Reverse'
          : 'Detail'
        if (!next[loc.id]) {
          next[loc.id] = buildShortFilmLocationPrompt(loc, angleLabel, draft.creativeDirection)
          updated = true
        }
      }
      return updated ? next : prev
    })
  }, [locations, locationGenAngle, draft.creativeDirection])

  // Auto-bind location image references when they finish generating
  useEffect(() => {
    let changed = false
    const nextLocations = locations.map((loc) => {
      const matchingAsset = assets.find((asset) => {
        if (asset?.type !== 'image') return false
        return (
          asset?.shortFilm?.kind === 'location-reference' &&
          String(asset.shortFilm.locationId) === String(loc.id)
        )
      })
      if (matchingAsset) {
        const field = matchingAsset.shortFilm.angleField || 'heroAssetId'
        if (loc[field] !== matchingAsset.id) {
          changed = true
          return { ...loc, [field]: matchingAsset.id }
        }
      }
      return loc
    })
    if (changed) {
      setLocations(nextLocations)
    }
  }, [assets, locations])

  // Check cloud story suggestion completion
  const activeCloudSuggestJob = useMemo(() => {
    if (!cloudJobId) return null
    return (generationQueue || []).find((job) => job.id === cloudJobId)
  }, [cloudJobId, generationQueue])

  useEffect(() => {
    if (activeCloudSuggestJob && activeCloudSuggestJob.status === 'done' && activeCloudSuggestJob.textOutput) {
      setCloudJobId('')
      setStorySuggestLoading(false)
      const parsed = parseSuggestedStoryJson(activeCloudSuggestJob.textOutput)
      if (parsed) {
        setStorySuggestResult(parsed)
      } else {
        setStorySuggestError('Failed to parse the suggested story outline from Gemini. It may not have returned valid JSON.')
      }
    } else if (activeCloudSuggestJob && activeCloudSuggestJob.status === 'error') {
      setCloudJobId('')
      setStorySuggestLoading(false)
      setStorySuggestError(activeCloudSuggestJob.error || 'Gemini story suggestion failed.')
    }
  }, [activeCloudSuggestJob])

  const activeScriptJob = useMemo(() => {
    if (!scriptCloudJobId) return null
    return (generationQueue || []).find((job) => job.id === scriptCloudJobId)
  }, [scriptCloudJobId, generationQueue])

  useEffect(() => {
    if (activeScriptJob && activeScriptJob.status === 'done' && activeScriptJob.textOutput) {
      setScriptCloudJobId('')
      setScriptGenLoading(false)
      const cleaned = cleanGeneratedScript(activeScriptJob.textOutput)
      if (cleaned) {
        updateDraft({ screenplay: cleaned })
        setScriptGenError('')
      } else {
        setScriptGenError('The cloud model returned an empty script.')
      }
    } else if (activeScriptJob && activeScriptJob.status === 'error') {
      setScriptCloudJobId('')
      setScriptGenLoading(false)
      setScriptGenError(activeScriptJob.error || 'Cloud script generation failed.')
    }
  }, [activeScriptJob])

  const handleGenerateScript = async () => {
    setScriptGenError('')
    setScriptGenLoading(true)

    if (scriptGenProvider === 'local') {
      try {
        const connected = await lmstudio.checkConnection()
        if (!connected) {
          throw new Error('Could not connect to LM Studio. Please check that LM Studio is running on localhost:1234.')
        }
        const models = await lmstudio.listModels()
        const loadedModel = models.find((m) => m.state === 'loaded' || m.loaded === true)
        if (!loadedModel && models.length === 0) {
          throw new Error('No models found in LM Studio.')
        }
        const modelId = loadedModel ? loadedModel.id : models[0].id
        if (!loadedModel) {
          await lmstudio.loadModel(modelId)
        }
        const systemPrompt = 'You are an acclaimed writer-director and cinematographer known for tightly structured short films with striking, deliberate shots. You plan coverage like an editor and describe frames like a cinematographer. Follow the required format exactly and return only the screenplay and shot plan, with no extra commentary or code fences.'
        const response = await lmstudio.chatCompletion(modelId, [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: llmBrief },
        ], { temperature: 0.8 })
        const textOutput = response?.choices?.[0]?.message?.content
        const cleaned = cleanGeneratedScript(textOutput)
        if (!cleaned) {
          throw new Error('LM Studio returned an empty script.')
        }
        updateDraft({ screenplay: cleaned })
      } catch (error) {
        setScriptGenError(error?.message || 'Local script generation failed.')
      } finally {
        setScriptGenLoading(false)
      }
    } else {
      try {
        if (typeof onQueueScript !== 'function') {
          throw new Error('Cloud script generation is not available in this build.')
        }
        const res = await onQueueScript({ title: draft.title || 'Short Film', prompt: llmBrief })
        if (!res?.success) {
          throw new Error(res?.error || 'Failed to queue cloud script job.')
        }
        setScriptCloudJobId(res.jobId)
      } catch (error) {
        setScriptGenError(error?.message || 'Cloud script generation failed.')
        setScriptGenLoading(false)
      }
    }
  }

  const activePortraitJob = (characterId) => {
    return (generationQueue || []).find(
      (job) =>
        job?.shortFilm?.kind === 'character-reference' &&
        String(job?.shortFilm?.characterId) === String(characterId) &&
        ['pending', 'configuring', 'queuing', 'running', 'saving'].includes(job.status)
    )
  }

  const { workflows: customWorkflows } = useCustomWorkflowLibrary(true)

  const importedTemplates = useMemo(() => {
    try {
      return getImportedManifests() || []
    } catch (_) {
      return []
    }
  }, [])

  const handleGenerateStoryConcept = async () => {
    setStorySuggestError('')
    setStorySuggestResult(null)
    setStorySuggestLoading(true)

    if (storySuggestProvider === 'local') {
      try {
        const connected = await lmstudio.checkConnection()
        if (!connected) {
          throw new Error('Could not connect to LM Studio. Please check that LM Studio is running on localhost:1234.')
        }
        const models = await lmstudio.listModels()
        const loadedModel = models.find((m) => m.state === 'loaded' || m.loaded === true)
        if (!loadedModel && models.length === 0) {
          throw new Error('No models found in LM Studio.')
        }
        const modelId = loadedModel ? loadedModel.id : models[0].id
        if (!loadedModel) {
          await lmstudio.loadModel(modelId)
        }

        const { buildShortFilmStorySuggestPrompt } = await import('../../config/shortFilmConfig')
        const systemPrompt = 'You are a JSON screenplay bot. Return ONLY a valid JSON object matching the requested structure.'
        const prompt = buildShortFilmStorySuggestPrompt(storySuggestTopic)

        const response = await lmstudio.chatCompletion(modelId, [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt }
        ], { temperature: 0.7 })

        const textOutput = response?.choices?.[0]?.message?.content
        if (!textOutput) {
          throw new Error('LM Studio returned an empty response.')
        }

        const parsed = parseSuggestedStoryJson(textOutput)
        if (!parsed) {
          throw new Error('Failed to parse JSON concept outline from local LLM.')
        }
        setStorySuggestResult(parsed)
      } catch (error) {
        setStorySuggestError(error?.message || 'Local suggestion generation failed.')
      } finally {
        setStorySuggestLoading(false)
      }
    } else {
      try {
        const res = await onQueueStorySuggest({
          topic: storySuggestTopic,
          title: draft.title || 'Short Film Concept',
        })
        if (!res?.success) {
          throw new Error(res?.error || 'Failed to queue cloud suggestion job.')
        }
        setCloudJobId(res.jobId)
      } catch (error) {
        setStorySuggestError(error?.message || 'Cloud suggestion queue failed.')
        setStorySuggestLoading(false)
      }
    }
  }

  const handleApplyStoryConcept = () => {
    if (!storySuggestResult) return
    updateDraft({
      title: storySuggestResult.title || draft.title,
      premise: storySuggestResult.premise || draft.premise,
      creativeDirection: storySuggestResult.creativeDirection || draft.creativeDirection,
    })

    if (storySuggestResult.characters.length > 0) {
      // The LLM returns voiceNotes as a free-text description, which is NOT a valid
      // ElevenLabs voice. Keep the description in voiceNotes and assign a valid,
      // gender-aware voicePreset from the bundled options so TTS won't fail validation.
      const femaleVoices = ELEVENLABS_VOICE_OPTIONS.filter((v) => v.includes('female'))
      const maleVoices = ELEVENLABS_VOICE_OPTIONS.filter((v) => v.includes('(male'))
      const normalizedChars = storySuggestResult.characters.map((c, i) => {
        const provided = String(c.voicePreset || c.voice || '').trim()
        const notes = String(c.voiceNotes || '')
        const lower = notes.toLowerCase()
        let voicePreset
        if (ELEVENLABS_VOICE_OPTIONS.includes(provided)) {
          voicePreset = provided
        } else if (/\b(female|woman|girl|she|her|feminine)\b/.test(lower)) {
          voicePreset = femaleVoices[i % femaleVoices.length] || 'Laura (female, american)'
        } else if (/\b(male|man|boy|he|him|his|masculine)\b/.test(lower)) {
          voicePreset = maleVoices[i % maleVoices.length] || 'Roger (male, american)'
        } else {
          voicePreset = ELEVENLABS_VOICE_OPTIONS[i % ELEVENLABS_VOICE_OPTIONS.length]
        }
        return {
          id: `char-${Date.now()}-${i}`,
          name: c.name || `Character ${i + 1}`,
          slug: c.slug || `character_${i + 1}`,
          role: c.role || 'Lead',
          visualNotes: c.visualNotes || '',
          voicePreset,
          voiceNotes: notes,
          referenceAssetId: '',
        }
      })
      setCharacters(normalizedChars)
    }

    if (storySuggestResult.locations.length > 0) {
      const normalizedLocs = storySuggestResult.locations.map((l, i) => ({
        id: `loc-${Date.now()}-${i}`,
        name: l.name || `Location ${i + 1}`,
        slug: l.slug || `location_${i + 1}`,
        description: l.description || '',
        heroAssetId: '',
        wideAssetId: '',
        reverseAssetId: '',
        detailAssetId: '',
      }))
      setLocations(normalizedLocs)
    }

    setStorySuggestResult(null)
    setStorySuggestTopic('')
  }

  const handleGeneratePortrait = async (character) => {
    if (!onQueueCharacterImage) return
    const selection = characterGenWorkflow[character.id] || 'z-image-turbo'
    let workflowId = selection
    let kind = 'standard'

    if (selection.startsWith('custom-')) {
      workflowId = selection.replace('custom-', '')
      kind = 'custom'
    } else if (selection.startsWith('tpl-')) {
      workflowId = selection
      kind = 'template'
    }

    await onQueueCharacterImage({
      character,
      title: draft.title,
      workflowId,
      kind,
      prompt: characterGenPrompt[character.id] || buildShortFilmCharacterPrompt(character, draft.creativeDirection),
    })
  }

  const activeLocationJob = (locationId, angleField) => {
    return (generationQueue || []).find(
      (job) =>
        job?.shortFilm?.kind === 'location-reference' &&
        String(job?.shortFilm?.locationId) === String(locationId) &&
        job?.shortFilm?.angleField === angleField &&
        ['pending', 'configuring', 'queuing', 'running', 'saving'].includes(job.status)
    )
  }

  const handleGenerateLocationPortrait = async (location) => {
    if (!onQueueLocationImage) return
    const selection = locationGenWorkflow[location.id] || 'z-image-turbo'
    const angleField = locationGenAngle[location.id] || 'heroAssetId'
    const angleLabel = angleField === 'heroAssetId' ? 'Hero'
      : angleField === 'wideAssetId' ? 'Wide'
      : angleField === 'reverseAssetId' ? 'Reverse'
      : 'Detail'

    let workflowId = selection
    let kind = 'standard'

    if (selection.startsWith('custom-')) {
      workflowId = selection.replace('custom-', '')
      kind = 'custom'
    } else if (selection.startsWith('tpl-')) {
      workflowId = selection
      kind = 'template'
    }

    const defaultPrompt = buildShortFilmLocationPrompt(location, angleLabel, draft.creativeDirection)
    const prompt = locationGenPrompt[location.id] || defaultPrompt

    await onQueueLocationImage({
      location,
      angleField,
      angleLabel,
      title: draft.title,
      workflowId,
      kind,
      prompt,
    })
  }

  const currentStepIndex = Math.max(0, STEPS.findIndex((entry) => entry.id === draft.step))
  const currentVoiceWorkflow = VOICE_WORKFLOW_OPTIONS.find((option) => option.id === draft.voiceWorkflow) || VOICE_WORKFLOW_OPTIONS[0]

  const goNext = () => {
    const nextStep = STEPS[Math.min(STEPS.length - 1, currentStepIndex + 1)]
    if (nextStep) updateDraft({ step: nextStep.id })
  }
  const goBack = () => {
    const nextStep = STEPS[Math.max(0, currentStepIndex - 1)]
    if (nextStep) updateDraft({ step: nextStep.id })
  }

  const copyBrief = async () => {
    try {
      await navigator.clipboard?.writeText(llmBrief)
      setBriefStatus('Copied LLM brief.')
    } catch (_) {
      setBriefStatus('Could not copy automatically. Select the brief text and copy it manually.')
    }
  }

  const generateShotPlan = () => {
    const nextPlan = createShotPlan({
      screenplay: draft.screenplay,
      characters,
      locations,
      runtimeSeconds: draft.runtimeSeconds,
    })
    setShotPlan(nextPlan)
    updateDraft({ step: dialogueLines.length > 0 ? 'voices' : 'shotPlan' })
  }

  const clearShotPlan = () => {
    clearShotPlanShots()
    setSelectedVideoShotId('')
  }

  const queueVoices = async () => {
    if (draft.voiceWorkflow !== 'text_to_speech') {
      setVoiceStatus('Only Text to Speech is wired right now. Text to Dialogue and Speech to Speech are good future options, but this pass creates one editable clip per line.')
      return
    }

    if (typeof onQueueVoices !== 'function') {
      setVoiceStatus('Voice queue is not available in this build yet.')
      return
    }

    setVoiceStatus('Queueing dialogue voice clips...')
    try {
      const result = await onQueueVoices({
        title: draft.title,
        voiceWorkflow: draft.voiceWorkflow,
        dialogueLines,
        characters,
        narratorVoice: draft.narratorVoice,
        voiceOverrides: voiceLineOverrides,
      })
      setVoiceStatus(result?.message || 'Voice queue updated.')
    } catch (error) {
      setVoiceStatus(error?.message || 'Could not queue voices.')
    }
  }

  const revoiceLine = async (line, voiceOverride = '') => {
    if (typeof onQueueVoices !== 'function') {
      setVoiceStatus('Voice queue is not available in this build yet.')
      return
    }
    if (draft.voiceWorkflow !== 'text_to_speech') {
      setVoiceStatus('Switch to Text to Speech to re-voice a single line.')
      return
    }
    const preset = String(voiceOverride || voiceLineOverrides[line.id] || '').trim()
    setRevoicingLineId(line.id)
    setVoiceStatus(`Re-voicing ${line.speaker}...`)
    try {
      const result = await onQueueVoices({
        title: draft.title,
        voiceWorkflow: draft.voiceWorkflow,
        dialogueLines,
        characters,
        narratorVoice: draft.narratorVoice,
        dialogueIds: [line.id],
        voiceOverrides: preset ? { [line.id]: preset } : voiceLineOverrides,
        force: true,
      })
      setVoiceStatus(result?.message || 'Re-voice queued.')
    } catch (error) {
      setVoiceStatus(error?.message || 'Could not re-voice line.')
    } finally {
      setRevoicingLineId('')
    }
  }

  const queueKeyframes = async () => {
    const plan = shotPlan.length > 0
      ? shotPlan
      : createShotPlan({ screenplay: draft.screenplay, characters, locations, runtimeSeconds: draft.runtimeSeconds })

    if (plan.length === 0) {
      setKeyframeStatus('Generate or refresh the shot plan before creating keyframes.')
      return
    }

    if (typeof onQueueKeyframes !== 'function') {
      setKeyframeStatus('Keyframe queue is not available in this build yet.')
      return
    }

    setKeyframeStatus('Queueing short-film keyframes...')
    try {
      const result = await onQueueKeyframes({
        title: draft.title,
        keyframeWorkflow: draft.keyframeWorkflow,
        shotPlan: plan,
        characters,
        locations,
        creativeDirection: draft.creativeDirection,
        resolution: outputResolution,
        fps: draft.videoFps,
      })
      setKeyframeStatus(result?.message || 'Keyframe queue updated.')
    } catch (error) {
      setKeyframeStatus(error?.message || 'Could not queue keyframes.')
    }
  }

  const requeueKeyframe = async (shot) => {
    if (typeof onQueueKeyframes !== 'function') {
      setKeyframeStatus('Keyframe queue is not available in this build yet.')
      return
    }
    const plan = shotPlan.length > 0
      ? shotPlan
      : createShotPlan({ screenplay: draft.screenplay, characters, locations, runtimeSeconds: draft.runtimeSeconds })
    const shotId = String(shot?.id || '')
    if (!shotId) return
    const override = String(keyframePromptOverrides[shotId] || '').trim()
    setRequeuingKeyframeShotId(shotId)
    setKeyframeStatus(`Regenerating keyframe for ${shot.title || shotId}...`)
    try {
      const result = await onQueueKeyframes({
        title: draft.title,
        keyframeWorkflow: draft.keyframeWorkflow,
        shotPlan: plan,
        characters,
        locations,
        creativeDirection: draft.creativeDirection,
        resolution: outputResolution,
        fps: draft.videoFps,
        shotIds: [shotId],
        promptOverrides: override ? { [shotId]: override } : {},
        force: true,
      })
      setKeyframeStatus(result?.message || 'Keyframe regeneration queued.')
    } catch (error) {
      setKeyframeStatus(error?.message || 'Could not regenerate keyframe.')
    } finally {
      setRequeuingKeyframeShotId('')
    }
  }

  const queueVideos = async () => {
    const plan = shotPlan.length > 0
      ? shotPlan
      : createShotPlan({ screenplay: draft.screenplay, characters, locations, runtimeSeconds: draft.runtimeSeconds })

    if (plan.length === 0) {
      setVideoStatus('Generate or refresh the shot plan before creating videos.')
      return
    }

    if (typeof onQueueVideos !== 'function') {
      setVideoStatus('Video queue is not available in this build yet.')
      return
    }

    setVideoStatus('Queueing short-film video shots...')
    try {
      const result = await onQueueVideos({
        title: draft.title,
        shotPlan: plan,
        dialogueLines,
        characters,
        locations,
        creativeDirection: draft.creativeDirection,
        videoWorkflow: draft.videoWorkflow,
        resolution: videoOutputResolution,
        fps: draft.videoFps,
      })
      setVideoStatus(result?.message || 'Video queue updated.')
    } catch (error) {
      setVideoStatus(error?.message || 'Could not queue videos.')
    }
  }

  const getShortFilmShotContext = (shot) => {
    const dialogue = shot?.dialogueId ? dialogueLines.find((entry) => entry.id === shot.dialogueId) : null
    const character = characters.find((entry) => entry.slug === (shot?.characterSlug || dialogue?.slug)) || null
    const location = locations.find((entry) => entry.slug === shot?.locationSlug) || null
    const voiceAsset = shot?.dialogueId ? voiceAssetByDialogueId.get(String(shot.dialogueId)) : null
    return {
      dialogue,
      character,
      location,
      voiceAsset,
      usesAudio: Boolean(voiceAsset),
    }
  }

  const getDefaultVideoPrompt = (shot) => {
    const context = getShortFilmShotContext(shot)
    return buildShortFilmVideoPrompt({
      title: draft.title,
      shot,
      character: context.character,
      location: context.location,
      dialogue: context.dialogue,
      usesAudio: context.usesAudio,
      creativeDirection: draft.creativeDirection,
    })
  }

  const getEditableVideoPrompt = (shot) => {
    const shotId = String(shot?.id || '')
    if (shotId && Object.prototype.hasOwnProperty.call(videoPromptOverrides, shotId)) {
      return videoPromptOverrides[shotId]
    }
    return getDefaultVideoPrompt(shot)
  }

  const updateVideoPromptOverride = (shotId, value) => {
    const normalizedShotId = String(shotId || '')
    if (!normalizedShotId) return
    setVideoPromptOverrides((prev) => ({
      ...prev,
      [normalizedShotId]: value,
    }))
  }

  const resetVideoPromptOverride = (shot) => {
    const shotId = String(shot?.id || '')
    if (!shotId) return
    setVideoPromptOverrides((prev) => {
      const next = { ...prev }
      delete next[shotId]
      return next
    })
  }

  const queueSelectedVideo = async (shot) => {
    if (!shot) return
    const plan = shotPlan.length > 0
      ? shotPlan
      : createShotPlan({ screenplay: draft.screenplay, characters, locations, runtimeSeconds: draft.runtimeSeconds })
    const shotId = String(shot.id || '')
    if (!shotId) return
    setVideoStatus(`Queueing rerun for ${shot.title || shotId}...`)
    try {
      const result = await onQueueVideos?.({
        title: draft.title,
        shotPlan: plan,
        dialogueLines,
        characters,
        locations,
        creativeDirection: draft.creativeDirection,
        videoWorkflow: draft.videoWorkflow,
        resolution: videoOutputResolution,
        fps: draft.videoFps,
        shotIds: [shotId],
        promptOverrides: { [shotId]: getEditableVideoPrompt(shot) },
        force: true,
      })
      setVideoStatus(result?.message || 'Selected shot queued.')
    } catch (error) {
      setVideoStatus(error?.message || 'Could not queue selected shot.')
    }
  }

  const assemblePlan = shotPlan.length > 0
    ? shotPlan
    : createShotPlan({ screenplay: draft.screenplay, characters, locations, runtimeSeconds: draft.runtimeSeconds })
  const readyVideoCount = assemblePlan.filter((shot) => (
    videoAssetByShotId.get(shot.id) || videoJobByShotId.get(shot.id)?.status === 'done'
  )).length

  const handleAssemble = async () => {
    if (typeof onAssemble !== 'function') {
      setAssembleStatus('Timeline assembly is not available in this build yet.')
      return
    }
    if (assemblePlan.length === 0) {
      setAssembleStatus('Generate a shot plan and at least one video before assembling.')
      return
    }
    if (readyVideoCount === 0) {
      setAssembleStatus('Generate at least one shot video before assembling the timeline.')
      return
    }
    setIsAssembling(true)
    setAssembleResult(null)
    setAssembleStatus('Assembling the short-film timeline...')
    try {
      const result = await onAssemble({
        title: draft.title,
        shotPlan: assemblePlan,
        characters,
        locations,
        dialogueLines,
        resolution: outputResolution,
        fps: draft.videoFps,
      })
      setAssembleResult(result || null)
      setAssembleStatus(result?.message || (result?.ok === false ? 'Could not assemble the timeline.' : 'Timeline assembled.'))
    } catch (error) {
      setAssembleResult(null)
      setAssembleStatus(error?.message || 'Could not assemble the timeline.')
    } finally {
      setIsAssembling(false)
    }
  }

  const openEditorTab = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('comfystudio-open-editor-tab'))
    }
  }

  // Per-step completion derived from real data: 'complete' | 'partial' | 'empty'.
  // Drives the step-tab badges, the progress bar, and the soft advance hint.
  const getStepStatus = (stepId) => {
    switch (stepId) {
      case 'story':
        return (draft.title.trim() && draft.premise.trim())
          ? 'complete'
          : (draft.title.trim() || draft.premise.trim()) ? 'partial' : 'empty'
      case 'characters': {
        const withRef = characters.filter((c) => c.referenceAssetId).length
        return characters.length > 0 && withRef === characters.length
          ? 'complete'
          : withRef > 0 ? 'partial' : 'empty'
      }
      case 'locations': {
        const withRef = locations.filter((l) => l.heroAssetId || l.wideAssetId || l.reverseAssetId || l.detailAssetId).length
        return locations.length > 0 && withRef === locations.length
          ? 'complete'
          : withRef > 0 ? 'partial' : 'empty'
      }
      case 'script':
        return (dialogueLines.length > 0 || shotPlan.length > 0)
          ? 'complete'
          : draft.screenplay.trim() ? 'partial' : 'empty'
      case 'voices': {
        if (dialogueLines.length === 0) return 'complete'
        const ready = dialogueLines.filter((l) => voiceAssetByDialogueId.get(l.id)).length
        return ready === dialogueLines.length ? 'complete' : ready > 0 ? 'partial' : 'empty'
      }
      case 'shotPlan':
        return shotPlan.length > 0 ? 'complete' : 'empty'
      case 'keyframes': {
        if (assemblePlan.length === 0) return 'empty'
        const ready = assemblePlan.filter((s) => keyframeAssetByShotId.get(s.id)).length
        return ready === assemblePlan.length ? 'complete' : ready > 0 ? 'partial' : 'empty'
      }
      case 'videos': {
        if (assemblePlan.length === 0) return 'empty'
        return readyVideoCount === assemblePlan.length ? 'complete' : readyVideoCount > 0 ? 'partial' : 'empty'
      }
      case 'assemble':
        return assembleResult?.ok ? 'complete' : readyVideoCount > 0 ? 'partial' : 'empty'
      default:
        return 'empty'
    }
  }

  const completedStepCount = STEPS.filter((entry) => getStepStatus(entry.id) === 'complete').length

  const renderStoryStep = () => (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-sf-text-primary">Define the short film.</h2>
        <p className="mt-1 text-sm text-sf-text-secondary">
          This builds the LLM brief. After the script exists, the script becomes the source of truth.
        </p>
      </div>

      {/* AI Story Suggester Panel */}
      <div className="rounded-xl border border-sf-accent/30 bg-sf-accent/5 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wand2 className="h-5 w-5 text-sf-accent animate-pulse" />
            <h3 className="text-sm font-semibold text-sf-text-primary">AI Story Suggester</h3>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setStorySuggestProvider('cloud')}
              className={`px-2.5 py-1 text-xs rounded border transition-colors ${storySuggestProvider === 'cloud' ? 'bg-sf-accent/20 border-sf-accent text-sf-accent' : 'bg-sf-dark-800 border-sf-dark-700 text-sf-text-muted hover:border-sf-dark-600'}`}
            >
              Cloud (Gemini)
            </button>
            <button
              type="button"
              onClick={() => setStorySuggestProvider('local')}
              className={`px-2.5 py-1 text-xs rounded border transition-colors ${storySuggestProvider === 'local' ? 'bg-sf-accent/20 border-sf-accent text-sf-accent' : 'bg-sf-dark-800 border-sf-dark-700 text-sf-text-muted hover:border-sf-dark-600'}`}
            >
              Local (LM Studio)
            </button>
          </div>
        </div>

        <p className="text-xs text-sf-text-muted">
          Need inspiration? Enter a theme or genre below, and Velorn will suggest a Title, Premise, Creative Direction, Characters, and Locations.
        </p>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={storySuggestTopic}
            onChange={(e) => setStorySuggestTopic(e.target.value)}
            placeholder="e.g. A noir detective in a neon cyberpunk alley, or two travelers in a haunted cabin..."
            disabled={storySuggestLoading}
            className="flex-1 rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-1.5 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
          />
          <button
            type="button"
            onClick={handleGenerateStoryConcept}
            disabled={storySuggestLoading}
            className="flex items-center gap-1.5 rounded-lg bg-sf-accent px-4 py-1.5 text-xs font-semibold text-white hover:bg-sf-accent-hover disabled:bg-sf-dark-700 disabled:text-sf-text-muted"
          >
            {storySuggestLoading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Suggesting...</span>
              </>
            ) : (
              <span>Suggest Concept</span>
            )}
          </button>
        </div>

        {storySuggestError && (
          <p className="text-xs text-red-400 font-medium">{storySuggestError}</p>
        )}

        {storySuggestResult && (
          <div className="mt-3 rounded-lg border border-sf-dark-700 bg-sf-dark-900/60 p-3 space-y-2 animate-fadeIn">
            <div className="flex justify-between items-start">
              <div>
                <h4 className="text-xs font-semibold text-sf-accent uppercase">Suggested Idea</h4>
                <div className="text-sm font-semibold text-sf-text-primary mt-1">{storySuggestResult.title}</div>
              </div>
              <button
                type="button"
                onClick={handleApplyStoryConcept}
                className="flex items-center gap-1 px-3 py-1 bg-sf-accent hover:bg-sf-accent-hover text-white rounded text-xs font-semibold animate-bounce"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Apply Concept</span>
              </button>
            </div>
            <div className="text-xs text-sf-text-secondary"><span className="font-semibold text-sf-text-muted">Premise:</span> {storySuggestResult.premise}</div>
            <div className="text-xs text-sf-text-secondary"><span className="font-semibold text-sf-text-muted">Style:</span> {storySuggestResult.creativeDirection}</div>

            <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-sf-dark-800">
              <div>
                <div className="text-[10px] text-sf-text-muted uppercase font-semibold">Suggested Cast ({storySuggestResult.characters.length})</div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {storySuggestResult.characters.map((c, i) => (
                    <span key={i} className="px-1.5 py-0.5 rounded bg-sf-dark-800 text-[10px] text-sf-text-secondary" title={c.role}>{c.name}</span>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-sf-text-muted uppercase font-semibold">Suggested Locations ({storySuggestResult.locations.length})</div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {storySuggestResult.locations.map((l, i) => (
                    <span key={i} className="px-1.5 py-0.5 rounded bg-sf-dark-800 text-[10px] text-sf-text-secondary">{l.name}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="grid gap-3 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
          <FieldLabel>Title</FieldLabel>
          <input
            value={draft.title}
            onChange={(event) => updateDraft({ title: event.target.value })}
            className="mt-1 w-full rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-sm text-sf-text-primary outline-none focus:border-sf-accent"
          />
          <div className="mt-3">
            <FieldLabel>Premise</FieldLabel>
            <textarea
              value={draft.premise}
              onChange={(event) => updateDraft({ premise: event.target.value })}
              rows={5}
              className="mt-1 w-full resize-none rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-sm text-sf-text-primary outline-none focus:border-sf-accent"
            />
          </div>
        </div>

        <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
          <FieldLabel>Creative direction</FieldLabel>
          <textarea
            value={draft.creativeDirection}
            onChange={(event) => updateDraft({ creativeDirection: event.target.value })}
            rows={6}
            className="mt-1 w-full resize-none rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-sm text-sf-text-primary outline-none focus:border-sf-accent"
          />
          <p className="mt-2 text-xs text-sf-text-muted">
            Tone, genre, pacing, and style live here so the LLM has direction before it writes the actual script.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <FieldLabel>Runtime</FieldLabel>
            <input
              type="number"
              value={draft.runtimeSeconds}
              min={15}
              max={600}
              onChange={(event) => updateDraft({ runtimeSeconds: Number(event.target.value) || 60 })}
              className="mt-1 w-full rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-sm text-sf-text-primary outline-none focus:border-sf-accent"
            />
          </div>
          <div>
            <FieldLabel>Aspect ratio</FieldLabel>
            <div className="mt-1 grid grid-cols-3 gap-1">
              {ASPECT_RATIO_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => updateDraft({ aspectRatio: option.id })}
                  className={`rounded-lg border px-2 py-2 text-xs font-medium transition-colors ${buttonClass(draft.aspectRatio === option.id)}`}
                  title={option.helper}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <FieldLabel>Resolution</FieldLabel>
            <div className="mt-1 grid grid-cols-2 gap-1">
              {RESOLUTION_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => updateDraft({ resolutionPreset: option.id })}
                  className={`rounded-lg border px-2 py-2 text-xs font-medium transition-colors ${buttonClass(draft.resolutionPreset === option.id)}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <FieldLabel>FPS</FieldLabel>
            <div className="mt-1 grid grid-cols-3 gap-1">
              {FPS_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => updateDraft({ videoFps: option })}
                  className={`rounded-lg border px-2 py-2 text-xs font-medium transition-colors ${buttonClass(draft.videoFps === option)}`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-3 rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-secondary">
          Output will be prepared as <span className="font-semibold text-sf-text-primary">{outputResolutionLabel}</span> at <span className="font-semibold text-sf-text-primary">{draft.videoFps}fps</span>.
        </div>
      </div>
    </div>
  )

  const renderCharactersStep = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-sf-text-primary">Cast characters.</h2>
          <p className="mt-1 text-sm text-sf-text-secondary">
            Character slugs keep faces, wardrobe, dialogue, and voice profiles connected.
          </p>
        </div>
        <button
          type="button"
          onClick={addCharacter}
          className="inline-flex items-center gap-2 rounded-lg bg-sf-accent px-3 py-2 text-xs font-semibold text-white hover:bg-sf-accent/90"
        >
          <UserPlusIcon />
          Add Character
        </button>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {characters.map((character) => {
          const refAsset = imageAssets.find((asset) => asset.id === character.referenceAssetId)
          return (
            <div key={character.id} className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <FieldLabel>Character</FieldLabel>
                  <input
                    value={character.name}
                    onChange={(event) => updateCharacter(character.id, { name: event.target.value })}
                    className="mt-1 w-full rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-sm font-semibold text-sf-text-primary outline-none focus:border-sf-accent"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => removeCharacter(character.id)}
                  className="rounded-lg border border-sf-dark-700 p-2 text-sf-text-muted hover:border-red-500/60 hover:text-red-300"
                  disabled={characters.length <= 1}
                  title="Remove character"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel>Slug</FieldLabel>
                  <input
                    value={character.slug}
                    onChange={(event) => updateCharacter(character.id, { slug: event.target.value })}
                    className="mt-1 w-full rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
                  />
                </div>
                <div>
                  <FieldLabel>Role</FieldLabel>
                  <input
                    value={character.role}
                    onChange={(event) => updateCharacter(character.id, { role: event.target.value })}
                    className="mt-1 w-full rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
                  />
                </div>
              </div>
              <div className="mt-3">
                <FieldLabel>Visual notes</FieldLabel>
                <textarea
                  value={character.visualNotes}
                  onChange={(event) => updateCharacter(character.id, { visualNotes: event.target.value })}
                  rows={3}
                  className="mt-1 w-full resize-none rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
                />
              </div>

              {/* AI Portrait Generator */}
              <div className="mt-3 rounded-lg border border-sf-dark-700 bg-sf-dark-950/40 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <ImageIcon className="h-3.5 w-3.5 text-sf-accent animate-pulse" />
                    <span className="text-xs font-semibold text-sf-text-primary">AI Portrait Generator</span>
                  </div>
                  <select
                    value={characterGenWorkflow[character.id] || 'z-image-turbo'}
                    onChange={(e) => setCharacterGenWorkflow((prev) => ({ ...prev, [character.id]: e.target.value }))}
                    className="rounded border border-sf-dark-700 bg-sf-dark-950 px-2 py-0.5 text-[10px] text-sf-text-secondary outline-none focus:border-sf-accent"
                  >
                    <optgroup label="Standard Image Workflows">
                      <option value="z-image-turbo">Local (Z-Image Turbo)</option>
                      <option value="flux2-text-to-image">Local (Flux 2)</option>
                      <option value="gpt-image-2-t2i">Cloud (GPT Image 2)</option>
                      <option value="grok-text-to-image">Cloud (Grok Imagine)</option>
                    </optgroup>
                    {customWorkflows.length > 0 && (
                      <optgroup label="My Custom Library Workflows">
                        {customWorkflows.map((cw) => (
                          <option key={cw.id} value={`custom-${cw.id}`}>{cw.title}</option>
                        ))}
                      </optgroup>
                    )}
                    {importedTemplates.length > 0 && (
                      <optgroup label="Imported Templates">
                        {importedTemplates.map((it) => (
                          <option key={it.id} value={it.id}>{it.name}</option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={characterGenPrompt[character.id] ?? ''}
                    onChange={(e) => setCharacterGenPrompt((prev) => ({ ...prev, [character.id]: e.target.value }))}
                    placeholder="cinematic portrait prompt..."
                    className="flex-1 rounded border border-sf-dark-700 bg-sf-dark-950 px-2.5 py-1 text-xs text-sf-text-secondary outline-none focus:border-sf-accent"
                  />
                  <button
                    type="button"
                    onClick={() => handleGeneratePortrait(character)}
                    disabled={activePortraitJob(character.id) || !character.name}
                    className="flex items-center gap-1 rounded bg-sf-accent px-3 py-1 text-xs font-semibold text-white hover:bg-sf-accent-hover disabled:bg-sf-dark-750 disabled:text-sf-text-muted"
                  >
                    {activePortraitJob(character.id) ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>{activePortraitJob(character.id).progress ?? 0}%</span>
                      </>
                    ) : (
                      <span>Generate</span>
                    )}
                  </button>
                </div>

                {activePortraitJob(character.id) && (
                  <div className="text-[10px] text-sf-accent font-medium">
                    Status: {activePortraitJob(character.id).status}...
                  </div>
                )}
              </div>

              <div className="mt-3 space-y-3">
                <ReferencePreview asset={refAsset} />
                <div>
                  <FieldLabel>Face / wardrobe reference</FieldLabel>
                  <AssetSelect
                    value={character.referenceAssetId}
                    onChange={(value) => updateCharacter(character.id, { referenceAssetId: value })}
                    assets={imageAssets}
                    placeholder="Choose character image"
                  />
                  <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                    <div>
                      <FieldLabel>Voice preset</FieldLabel>
                      <select
                        value={character.voicePreset}
                        onChange={(event) => updateCharacter(character.id, { voicePreset: event.target.value })}
                        className="mt-1 w-full rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
                      >
                        {character.voicePreset && !ELEVENLABS_VOICE_OPTIONS.includes(character.voicePreset) && (
                          <option value={character.voicePreset}>{character.voicePreset}</option>
                        )}
                        {ELEVENLABS_VOICE_OPTIONS.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                      <p className="mt-1 text-[10px] text-sf-text-muted">Matches the bundled ElevenLabs voice selector.</p>
                    </div>
                    <div>
                      <FieldLabel>Voice notes</FieldLabel>
                      <input
                        value={character.voiceNotes}
                        onChange={(event) => updateCharacter(character.id, { voiceNotes: event.target.value })}
                        className="mt-1 w-full rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )

  const renderLocationsStep = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-sf-text-primary">Build location sheets.</h2>
          <p className="mt-1 text-sm text-sf-text-secondary">
            Each location can carry reference angles so keyframes stay in the same world.
          </p>
        </div>
        <button
          type="button"
          onClick={addLocation}
          className="inline-flex items-center gap-2 rounded-lg bg-sf-accent px-3 py-2 text-xs font-semibold text-white hover:bg-sf-accent/90"
        >
          <Plus className="h-4 w-4" />
          Add Location
        </button>
      </div>

      <div className="space-y-3">
        {locations.map((location) => {
          const refs = [
            ['heroAssetId', 'Hero'],
            ['wideAssetId', 'Wide'],
            ['reverseAssetId', 'Reverse'],
            ['detailAssetId', 'Detail'],
          ]
          return (
            <div key={location.id} className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[0.9fr_0.7fr]">
                  <div>
                    <FieldLabel>Location name</FieldLabel>
                    <input
                      value={location.name}
                      onChange={(event) => updateLocation(location.id, { name: event.target.value })}
                      className="mt-1 w-full rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-sm font-semibold text-sf-text-primary outline-none focus:border-sf-accent"
                    />
                  </div>
                  <div>
                    <FieldLabel>Slug</FieldLabel>
                    <input
                      value={location.slug}
                      onChange={(event) => updateLocation(location.id, { slug: event.target.value })}
                      className="mt-1 w-full rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeLocation(location.id)}
                  className="rounded-lg border border-sf-dark-700 p-2 text-sf-text-muted hover:border-red-500/60 hover:text-red-300"
                  disabled={locations.length <= 1}
                  title="Remove location"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3">
                <FieldLabel>Continuity description</FieldLabel>
                <textarea
                  value={location.description}
                  onChange={(event) => updateLocation(location.id, { description: event.target.value })}
                  rows={3}
                  className="mt-1 w-full resize-none rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
                />
              </div>

              {/* AI Location Reference Generator */}
              <div className="mt-3 rounded-lg border border-sf-dark-700 bg-sf-dark-950/40 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <ImageIcon className="h-3.5 w-3.5 text-sf-accent animate-pulse" />
                    <span className="text-xs font-semibold text-sf-text-primary">AI Location Generator</span>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    {/* Angle Selector */}
                    <select
                      value={locationGenAngle[location.id] || 'heroAssetId'}
                      onChange={(e) => setLocationGenAngle((prev) => ({ ...prev, [location.id]: e.target.value }))}
                      className="rounded border border-sf-dark-700 bg-sf-dark-950 px-2 py-0.5 text-[10px] text-sf-text-secondary outline-none focus:border-sf-accent"
                    >
                      <option value="heroAssetId">Hero Angle</option>
                      <option value="wideAssetId">Wide Angle</option>
                      <option value="reverseAssetId">Reverse Angle</option>
                      <option value="detailAssetId">Detail Angle</option>
                    </select>

                    {/* Workflow Selector */}
                    <select
                      value={locationGenWorkflow[location.id] || 'z-image-turbo'}
                      onChange={(e) => setLocationGenWorkflow((prev) => ({ ...prev, [location.id]: e.target.value }))}
                      className="rounded border border-sf-dark-700 bg-sf-dark-950 px-2 py-0.5 text-[10px] text-sf-text-secondary outline-none focus:border-sf-accent"
                    >
                      <optgroup label="Standard Image Workflows">
                        <option value="z-image-turbo">Local (Z-Image Turbo)</option>
                        <option value="flux2-text-to-image">Local (Flux 2)</option>
                        <option value="gpt-image-2-t2i">Cloud (GPT Image 2)</option>
                        <option value="grok-text-to-image">Cloud (Grok Imagine)</option>
                      </optgroup>
                      {customWorkflows.length > 0 && (
                        <optgroup label="My Custom Library Workflows">
                          {customWorkflows.map((cw) => (
                            <option key={cw.id} value={`custom-${cw.id}`}>{cw.title}</option>
                          ))}
                        </optgroup>
                      )}
                      {importedTemplates.length > 0 && (
                        <optgroup label="Imported Templates">
                          {importedTemplates.map((it) => (
                            <option key={it.id} value={it.id}>{it.name}</option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={locationGenPrompt[location.id] ?? ''}
                    onChange={(e) => setLocationGenPrompt((prev) => ({ ...prev, [location.id]: e.target.value }))}
                    placeholder="cinematic location prompt..."
                    className="flex-1 rounded border border-sf-dark-700 bg-sf-dark-950 px-2.5 py-1 text-xs text-sf-text-secondary outline-none focus:border-sf-accent"
                  />
                  <button
                    type="button"
                    onClick={() => handleGenerateLocationPortrait(location)}
                    disabled={activeLocationJob(location.id, locationGenAngle[location.id] || 'heroAssetId') || !location.name}
                    className="flex items-center gap-1 rounded bg-sf-accent px-3 py-1 text-xs font-semibold text-white hover:bg-sf-accent-hover disabled:bg-sf-dark-750 disabled:text-sf-text-muted"
                  >
                    {activeLocationJob(location.id, locationGenAngle[location.id] || 'heroAssetId') ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>{activeLocationJob(location.id, locationGenAngle[location.id] || 'heroAssetId').progress ?? 0}%</span>
                      </>
                    ) : (
                      <span>Generate</span>
                    )}
                  </button>
                </div>

                {activeLocationJob(location.id, locationGenAngle[location.id] || 'heroAssetId') && (
                  <div className="text-[10px] text-sf-accent font-medium">
                    Status: {activeLocationJob(location.id, locationGenAngle[location.id] || 'heroAssetId').status}...
                  </div>
                )}
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {refs.map(([fieldId, label]) => {
                  const asset = imageAssets.find((entry) => entry.id === location[fieldId])
                  return (
                    <div key={fieldId}>
                      <ReferencePreview asset={asset} />
                      <div className="mt-2">
                        <FieldLabel>{label} reference</FieldLabel>
                        <AssetSelect
                          value={location[fieldId]}
                          onChange={(value) => updateLocation(location.id, { [fieldId]: value })}
                          assets={imageAssets}
                          placeholder={`Choose ${label.toLowerCase()} image`}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )

  const renderScriptStep = () => (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-sf-text-primary">Write or paste the script.</h2>
        <p className="mt-1 text-sm text-sf-text-secondary">
          Let Velorn write the screenplay from the brief, or copy the brief into your own LLM and paste the result. Either way, the script becomes the source of truth.
        </p>
      </div>

      {/* AI Screenwriter — generates the screenplay in-app from the brief. */}
      <div className="rounded-xl border border-sf-accent/30 bg-sf-accent/5 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wand2 className="h-5 w-5 text-sf-accent animate-pulse" />
            <h3 className="text-sm font-semibold text-sf-text-primary">AI Screenwriter</h3>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setScriptGenProvider('cloud')}
              className={`px-2.5 py-1 text-xs rounded border transition-colors ${scriptGenProvider === 'cloud' ? 'bg-sf-accent/20 border-sf-accent text-sf-accent' : 'bg-sf-dark-800 border-sf-dark-700 text-sf-text-muted hover:border-sf-dark-600'}`}
            >
              Cloud (Gemini)
            </button>
            <button
              type="button"
              onClick={() => setScriptGenProvider('local')}
              className={`px-2.5 py-1 text-xs rounded border transition-colors ${scriptGenProvider === 'local' ? 'bg-sf-accent/20 border-sf-accent text-sf-accent' : 'bg-sf-dark-800 border-sf-dark-700 text-sf-text-muted hover:border-sf-dark-600'}`}
            >
              Local (LM Studio)
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-sf-text-muted">
            Generates a full screenplay and structured shot plan from your premise, cast, and locations, then drops it into the editor below. You can still edit it by hand.
          </p>
          <button
            type="button"
            onClick={handleGenerateScript}
            disabled={scriptGenLoading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sf-accent px-4 py-1.5 text-xs font-semibold text-white hover:bg-sf-accent-hover disabled:bg-sf-dark-700 disabled:text-sf-text-muted"
          >
            {scriptGenLoading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Writing...</span>
              </>
            ) : (
              <>
                <Wand2 className="h-3.5 w-3.5" />
                <span>Write Script with AI</span>
              </>
            )}
          </button>
        </div>
        {scriptGenError && <p className="text-xs font-medium text-red-400">{scriptGenError}</p>}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-sf-text-primary">LLM brief</h3>
              <p className="mt-1 text-xs text-sf-text-muted">Includes premise, creative direction, cast, locations, and required format.</p>
            </div>
            <button
              type="button"
              onClick={copyBrief}
              className="inline-flex items-center gap-2 rounded-lg bg-sf-accent px-3 py-2 text-xs font-semibold text-white hover:bg-sf-accent/90"
            >
              <Clipboard className="h-4 w-4" />
              Copy Brief
            </button>
          </div>
          {briefStatus && <div className="mt-3 rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-secondary">{briefStatus}</div>}
          <textarea
            readOnly
            value={llmBrief}
            rows={18}
            className="mt-3 w-full resize-none rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 font-mono text-[11px] leading-relaxed text-sf-text-primary outline-none"
          />
        </div>
        <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-sf-text-primary">Screenplay / director script</h3>
              <p className="mt-1 text-xs text-sf-text-muted">This becomes the source of truth for voices, shots, keyframes, and assembly.</p>
            </div>
            <button
              type="button"
              onClick={generateShotPlan}
              className="inline-flex items-center gap-2 rounded-lg bg-sf-accent px-3 py-2 text-xs font-semibold text-white hover:bg-sf-accent/90"
            >
              <Wand2 className="h-4 w-4" />
              Generate Shot Plan
            </button>
          </div>
          <textarea
            value={draft.screenplay}
            onChange={(event) => updateDraft({ screenplay: event.target.value })}
            rows={22}
            className="mt-3 w-full resize-none rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 font-mono text-xs leading-relaxed text-sf-text-primary outline-none focus:border-sf-accent"
          />
        </div>
      </div>
    </div>
  )

  const renderVoicesStep = () => {
    const hasNarration = dialogueLines.some((line) => line.isNarration || line.slug === 'narrator')
    return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-sf-text-primary">Generate character voices.</h2>
        <p className="mt-1 text-sm text-sf-text-secondary">
          Dialogue lines are routed through each character voice profile. Text to Speech creates one editable audio clip per line. Preview each clip below and re-voice any line that needs a different read.
        </p>
      </div>
      <div className="grid gap-3 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
          <FieldLabel>Audio workflow</FieldLabel>
          <div className="mt-2 space-y-2">
            {VOICE_WORKFLOW_OPTIONS.map((option) => {
              const isWired = option.id === 'text_to_speech'
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={!isWired}
                  onClick={() => isWired && updateDraft({ voiceWorkflow: option.id })}
                  className={`w-full rounded-lg border p-3 text-left transition-colors ${buttonClass(draft.voiceWorkflow === option.id)} ${!isWired ? 'cursor-not-allowed opacity-50' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2 text-sm font-semibold">
                    <span className="flex items-center gap-2">
                      <Volume2 className="h-4 w-4 text-sf-accent" />
                      {option.label}
                    </span>
                    {!isWired && <span className="rounded-full border border-sf-dark-600 px-2 py-0.5 text-[9px] uppercase tracking-wide text-sf-text-muted">Soon</span>}
                  </div>
                  <div className="mt-1 text-xs text-sf-text-muted">{option.helper}</div>
                </button>
              )
            })}
          </div>

          {hasNarration && (
            <div className="mt-3">
              <FieldLabel>Narrator voice</FieldLabel>
              <select
                value={draft.narratorVoice}
                onChange={(event) => updateDraft({ narratorVoice: event.target.value })}
                className="mt-1 w-full rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
              >
                {draft.narratorVoice && !ELEVENLABS_VOICE_OPTIONS.includes(draft.narratorVoice) && (
                  <option value={draft.narratorVoice}>{draft.narratorVoice}</option>
                )}
                {ELEVENLABS_VOICE_OPTIONS.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
              <p className="mt-1 text-[10px] text-sf-text-muted">Used for NARRATOR: / VO: lines that are not tied to an on-screen character.</p>
            </div>
          )}

          <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-100">
            Text to Speech is wired to the ElevenLabs ComfyUI workflow. Multi-speaker Text to Dialogue and Speech to Speech are coming later.
          </div>
        </div>

        <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-sf-text-primary">Dialogue lines</h3>
              <p className="mt-1 text-xs text-sf-text-muted">{dialogueLines.length} detected line{dialogueLines.length === 1 ? '' : 's'} from the script.</p>
            </div>
            <button
              type="button"
              onClick={queueVoices}
              className="inline-flex items-center gap-2 rounded-lg border border-sf-dark-600 bg-sf-dark-800 px-3 py-2 text-xs font-semibold text-sf-text-secondary hover:border-sf-dark-500 hover:text-sf-text-primary"
            >
              <Mic className="h-4 w-4" />
              Queue Voices
            </button>
          </div>
          {voiceStatus && <div className="mt-3 rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-secondary">{voiceStatus}</div>}
          <div className="mt-3 max-h-[420px] space-y-2 overflow-auto pr-1">
            {dialogueLines.length === 0 ? (
              <div className="rounded-lg border border-dashed border-sf-dark-600 bg-sf-dark-950 px-3 py-6 text-center text-xs text-sf-text-muted">
                No dialogue detected yet. Use CHARACTER: "line", NARRATOR: "line", or screenplay speaker blocks.
              </div>
            ) : dialogueLines.map((line, index) => {
              const isNarration = line.isNarration || line.slug === 'narrator'
              const character = isNarration ? null : characters.find((entry) => entry.slug === line.slug)
              const voiceJob = voiceJobByDialogueId.get(line.id)
              const voiceAsset = voiceAssetByDialogueId.get(line.id)
              const voiceAssetUrl = getAssetUrl(voiceAsset)
              const voiceJobLabel = (voiceAsset || voiceJob?.status === 'done')
                ? 'voice ready'
                : voiceJob?.status === 'error'
                  ? 'failed'
                  : voiceJob?.status
                    ? voiceJob.status
                    : ''
              const voiceJobClass = voiceJobLabel === 'voice ready'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                : voiceJobLabel === 'failed'
                  ? 'border-red-500/40 bg-red-500/10 text-red-200'
                  : 'border-sf-accent/40 bg-sf-accent/10 text-sf-accent'
              const defaultPreset = isNarration
                ? draft.narratorVoice
                : (character?.voicePreset || 'Roger (male, american)')
              const linePreset = voiceLineOverrides[line.id] ?? defaultPreset
              const isRevoicing = revoicingLineId === line.id
              return (
                <div key={line.id} className="rounded-lg border border-sf-dark-700 bg-sf-dark-950 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-sf-text-primary">
                      {index + 1}. {line.speaker}
                      {isNarration && <span className="rounded-full border border-pink-400/40 bg-pink-500/10 px-2 py-0.5 text-[9px] uppercase tracking-wide text-pink-200">Narration</span>}
                    </div>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {voiceJobLabel && (
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] ${voiceJobClass}`}>
                          {voiceJobLabel}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-sf-text-secondary">"{line.text}"</p>

                  {voiceAssetUrl && (
                    <audio controls preload="none" src={voiceAssetUrl} className="mt-2 h-8 w-full">
                      <track kind="captions" />
                    </audio>
                  )}

                  <div className="mt-2 flex items-center gap-2">
                    <select
                      value={linePreset}
                      onChange={(event) => setVoiceLineOverrides((prev) => ({ ...prev, [line.id]: event.target.value }))}
                      className="flex-1 rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-2 py-1 text-[11px] text-sf-text-primary outline-none focus:border-sf-accent"
                    >
                      {linePreset && !ELEVENLABS_VOICE_OPTIONS.includes(linePreset) && (
                        <option value={linePreset}>{linePreset}</option>
                      )}
                      {ELEVENLABS_VOICE_OPTIONS.map((option) => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => revoiceLine(line)}
                      disabled={isRevoicing || draft.voiceWorkflow !== 'text_to_speech'}
                      className="inline-flex items-center gap-1 rounded-lg border border-sf-dark-600 bg-sf-dark-800 px-2.5 py-1 text-[11px] font-semibold text-sf-text-secondary hover:border-sf-dark-500 hover:text-sf-text-primary disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isRevoicing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Mic className="h-3 w-3" />}
                      {voiceAsset ? 'Re-voice' : 'Voice'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
    )
  }

  const renderShotPlanStep = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-sf-text-primary">Review visual coverage.</h2>
          <p className="mt-1 text-sm text-sf-text-secondary">
            This is the script as a production checklist: wides, close-ups, reactions, inserts, and cutaways.
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={clearShotPlan}
            disabled={shotPlan.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-sf-dark-600 bg-sf-dark-800 px-3 py-2 text-xs font-semibold text-sf-text-secondary hover:border-sf-dark-500 hover:text-sf-text-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 className="h-4 w-4" />
            Clear Plan
          </button>
          <button
            type="button"
            onClick={generateShotPlan}
            className="inline-flex items-center gap-2 rounded-lg bg-sf-accent px-3 py-2 text-xs font-semibold text-white hover:bg-sf-accent/90"
          >
            <Wand2 className="h-4 w-4" />
            Rebuild From Script
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <Stat label="Planned shots" value={shotPlan.length || 0} />
        <Stat label="Dialogue lines" value={dialogueLines.length || 0} />
        <Stat label="Locations" value={locations.length || 0} />
      </div>

      <ShortFilmSceneBoard
        shotPlan={shotPlan}
        onShotPlanChange={setShotPlan}
        onUpdateShot={updateShotPlanShot}
        locations={locations}
        characters={characters}
        dialogueLines={dialogueLines}
        keyframeAssetByShotId={keyframeAssetByShotId}
      />
    </div>
  )

  const renderKeyframesStep = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-sf-text-primary">Create keyframes.</h2>
          <p className="mt-1 text-sm text-sf-text-secondary">
            Each approved shot gets one starting image using character refs plus location sheet refs.
          </p>
        </div>
        <button
          type="button"
          onClick={queueKeyframes}
          className="inline-flex items-center gap-2 rounded-lg bg-sf-accent px-3 py-2 text-xs font-semibold text-white hover:bg-sf-accent/90"
        >
          <Wand2 className="h-4 w-4" />
          Create Keyframes
        </button>
      </div>

      <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
        <FieldLabel>Keyframe renderer</FieldLabel>
        <div className="mt-2 grid gap-2 md:grid-cols-2">
          {SHORT_FILM_KEYFRAME_WORKFLOW_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => updateDraft({ keyframeWorkflow: option.id })}
              className={`rounded-lg border p-3 text-left transition-colors ${buttonClass(draft.keyframeWorkflow === option.id)}`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm font-semibold text-sf-text-primary">{option.label}</div>
                <span className="rounded-full border border-sf-dark-600 px-2 py-0.5 text-[10px] text-sf-text-muted">{option.runtimeLabel}</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-sf-text-muted">{option.description}</p>
            </button>
          ))}
        </div>
        {customKeyframeSelected && (
          <div className="mt-3">
            <CustomWorkflowSlotCard
              kind="keyframe"
              workflowName={String(customKeyframeWorkflow?.name || '').trim()}
              workflowLoaded={customKeyframeLoaded}
              validation={customKeyframeValidationState}
              canOpenInComfyUi={!customKeyframeLoaded || Boolean(customKeyframeValidationState.ok)}
              onOpenInComfyUi={onOpenCustomKeyframeWorkflowInComfyUi}
              onImportJson={onImportCustomKeyframeWorkflow}
              onClear={onClearCustomKeyframeWorkflow}
              onPickLibrary={(id) => onUseCustomLibraryWorkflow?.(id, 'keyframe')}
              bridgeStatus={customWorkflowBridgeStatus}
              bridgeBusy={customWorkflowBridgeBusy}
              bridgeIntro="Adds a Send to Velorn button inside ComfyUI. Import JSON stays available as the fallback."
              onInstallBridge={onInstallCustomWorkflowBridge}
              onCheckBridge={onCheckCustomWorkflowBridge}
            />
          </div>
        )}
        {customKeyframeSelected && !customKeyframeValidationState.ok && (
          <div className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-100">
            {customKeyframeValidationState.message || 'Load and validate a custom keyframe workflow before creating keyframes.'}
          </div>
        )}
      </div>

      {keyframeStatus && (
        <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-950 px-4 py-3 text-sm text-sf-text-secondary">
          {keyframeStatus}
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {(shotPlan.length > 0 ? shotPlan : createShotPlan({ screenplay: draft.screenplay, characters, locations, runtimeSeconds: draft.runtimeSeconds }).slice(0, 6)).map((shot, index) => {
          const keyframeJob = keyframeJobByShotId.get(shot.id)
          const keyframeAsset = keyframeAssetByShotId.get(shot.id)
          const label = keyframeAsset || keyframeJob?.status === 'done'
            ? 'ready'
            : keyframeJob?.status === 'error'
              ? 'failed'
              : keyframeJob?.status || 'pending'
          const labelClass = label === 'ready'
            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
            : label === 'failed'
              ? 'border-red-500/40 bg-red-500/10 text-red-200'
              : label === 'pending'
                ? 'border-sf-dark-600 text-sf-text-muted'
                : 'border-sf-accent/40 bg-sf-accent/10 text-sf-accent'
          const keyframeAssetUrl = getAssetUrl(keyframeAsset)
          return (
            <div key={shot.id || index} className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs font-semibold text-sf-text-primary">Shot {index + 1}</div>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] ${labelClass}`}>{label}</span>
              </div>
              {keyframeAssetUrl && (
                <div className="mt-3 aspect-video overflow-hidden rounded-lg border border-sf-dark-700 bg-sf-dark-950">
                  <img src={keyframeAssetUrl} alt={getAssetName(keyframeAsset)} className="h-full w-full object-cover" />
                </div>
              )}
              <textarea
                value={keyframePromptOverrides[shot.id] ?? shot.keyframe ?? ''}
                onChange={(event) => setKeyframePromptOverrides((prev) => ({ ...prev, [shot.id]: event.target.value }))}
                rows={3}
                className="mt-2 w-full resize-y rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-2 py-1.5 text-[11px] leading-relaxed text-sf-text-secondary outline-none focus:border-sf-accent"
              />
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => requeueKeyframe(shot)}
                  disabled={requeuingKeyframeShotId === String(shot.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-sf-dark-600 bg-sf-dark-800 px-2.5 py-1 text-[11px] font-semibold text-sf-text-secondary hover:border-sf-dark-500 hover:text-sf-text-primary disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {requeuingKeyframeShotId === String(shot.id) ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                  {keyframeAsset ? 'Regenerate' : 'Generate'}
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )

  const renderVideosStep = () => {
    const plan = shotPlan.length > 0
      ? shotPlan
      : createShotPlan({ screenplay: draft.screenplay, characters, locations, runtimeSeconds: draft.runtimeSeconds })
    const readyCount = plan.filter((shot) => (
      videoAssetByShotId.get(shot.id) || videoJobByShotId.get(shot.id)?.status === 'done'
    )).length
    const selectedShot = plan.find((shot) => shot.id === selectedVideoShotId) || plan[0] || null
    const selectedShotIndex = selectedShot ? Math.max(0, plan.findIndex((shot) => shot.id === selectedShot.id)) : -1
    const selectedShotContext = selectedShot ? getShortFilmShotContext(selectedShot) : null
    const selectedKeyframeAsset = selectedShot ? keyframeAssetByShotId.get(selectedShot.id) : null
    const selectedNeedsVoice = Boolean(selectedShot?.dialogueId && !selectedShotContext?.voiceAsset)
    const selectedPrompt = selectedShot ? getEditableVideoPrompt(selectedShot) : ''
    const selectedHasCustomPrompt = Boolean(selectedShot?.id && Object.prototype.hasOwnProperty.call(videoPromptOverrides, selectedShot.id))

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-sf-text-primary">Generate shot videos.</h2>
            <p className="mt-1 text-sm text-sf-text-secondary">
              {selectedVideoWorkflowOption.label} uses each approved keyframe as the first frame. Dialogue shots use the matching generated voice clip when it exists.
            </p>
          </div>
          <button
            type="button"
            onClick={queueVideos}
            className="inline-flex items-center gap-2 rounded-lg bg-sf-accent px-3 py-2 text-xs font-semibold text-white hover:bg-sf-accent/90"
          >
            <Play className="h-4 w-4" />
            Queue Videos
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <Stat
            label="Video model"
            value={customVideoSelected && String(customVideoWorkflow?.name || '').trim()
              ? customVideoWorkflow.name
              : selectedVideoWorkflowOption.label}
          />
          <Stat label="Ready videos" value={`${readyCount}/${plan.length || 0}`} />
          <Stat label="FPS" value={draft.videoFps} />
        </div>

        <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
          <FieldLabel>Video engine</FieldLabel>
          <div className="mt-2 grid gap-2 md:grid-cols-2">
            {SHORT_FILM_VIDEO_WORKFLOW_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => updateDraft({ videoWorkflow: option.id })}
                className={`rounded-lg border p-3 text-left transition-colors ${buttonClass(draft.videoWorkflow === option.id)}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm font-semibold text-sf-text-primary">{option.label}</div>
                  <span className="rounded-full border border-sf-dark-600 px-2 py-0.5 text-[10px] text-sf-text-muted">{option.runtimeLabel}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-sf-text-muted">{option.description}</p>
              </button>
            ))}
          </div>
          {customVideoSelected && (
            <div className="mt-3">
              <CustomWorkflowSlotCard
                kind="video"
                workflowName={String(customVideoWorkflow?.name || '').trim()}
                workflowLoaded={customVideoLoaded}
                validation={customVideoValidationState}
                canOpenInComfyUi={!customVideoLoaded || Boolean(customVideoValidationState.ok)}
                onOpenInComfyUi={onOpenCustomVideoWorkflowInComfyUi}
                onImportJson={onImportCustomVideoWorkflow}
                onClear={onClearCustomVideoWorkflow}
                onPickLibrary={(id) => onUseCustomLibraryWorkflow?.(id, 'video')}
                bridgeStatus={customWorkflowBridgeStatus}
                bridgeBusy={customWorkflowBridgeBusy}
                bridgeIntro="Open the starter from this video panel before using Send to Velorn so the graph returns to this step."
                onInstallBridge={onInstallCustomWorkflowBridge}
                onCheckBridge={onCheckCustomWorkflowBridge}
              />
            </div>
          )}
          {customVideoSelected && !customVideoValidationState.ok && (
            <div className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-100">
              {customVideoValidationState.message || 'Load and validate a custom video workflow before queueing videos.'}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <FieldLabel>Video render size</FieldLabel>
              <div className="mt-1 text-sm font-semibold text-sf-text-primary">{videoOutputResolutionLabel}</div>
              <p className="mt-1 text-xs text-sf-text-muted">
                New {selectedVideoWorkflowOption.label} video jobs use this size. Use 720p for speed, 1080p for cleaner final shots.
                {draft.videoWorkflow === 'wan22-i2v' && draft.resolutionPreset === '1080p' && ' WAN 2.2 tops out at 720p, so videos render at 720p.'}
              </p>
            </div>
            <div className="grid min-w-[220px] grid-cols-2 gap-2">
              {RESOLUTION_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => updateDraft({ resolutionPreset: option.id })}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${buttonClass(draft.resolutionPreset === option.id)}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {videoStatus && (
          <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-950 px-4 py-3 text-sm text-sf-text-secondary">
            {videoStatus}
          </div>
        )}

        <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
          <div className="flex items-center gap-2 font-semibold text-sf-text-primary">
            <CheckCircle2 className="h-4 w-4 text-sf-accent" />
            Routing principle
          </div>
          <p className="mt-2 text-sm leading-relaxed text-sf-text-secondary">
            Silent shots queue as {selectedVideoWorkflowOption.label} image-to-video. Dialogue shots always queue as LTX 2.3 image-and-audio-to-video once their voice clips are ready, so lip-sync stays intact.
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {plan.map((shot, index) => {
            const keyframeAsset = keyframeAssetByShotId.get(shot.id)
            const voiceAsset = shot.dialogueId ? voiceAssetByDialogueId.get(String(shot.dialogueId)) : null
            const videoJob = videoJobByShotId.get(shot.id)
            const videoAsset = videoAssetByShotId.get(shot.id)
            const isSelected = selectedShot?.id === shot.id
            const label = (videoAsset || videoJob?.status === 'done')
              ? 'ready'
              : videoJob?.status === 'error'
                ? 'failed'
                : videoJob?.status || (keyframeAsset ? 'pending' : 'needs keyframe')
            const labelClass = label === 'ready'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : label === 'failed'
                ? 'border-red-500/40 bg-red-500/10 text-red-200'
                : label === 'needs keyframe'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  : label === 'pending'
                    ? 'border-sf-dark-600 text-sf-text-muted'
                    : 'border-sf-accent/40 bg-sf-accent/10 text-sf-accent'
            const keyframeUrl = getAssetUrl(keyframeAsset)
            const videoUrl = getAssetUrl(videoAsset)
            return (
              <div
                key={shot.id || index}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedVideoShotId(shot.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    setSelectedVideoShotId(shot.id)
                  }
                }}
                className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                  isSelected
                    ? 'border-sf-accent bg-sf-accent/10'
                    : 'border-sf-dark-700 bg-sf-dark-900/80 hover:border-sf-dark-500'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs font-semibold text-sf-text-primary">Shot {index + 1}: {shot.title}</div>
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] ${labelClass}`}>{label}</span>
                </div>
                {(videoUrl || keyframeUrl) && (
                  <div className="mt-3 aspect-video overflow-hidden rounded-lg border border-sf-dark-700 bg-sf-dark-950">
                    {videoUrl ? (
                      <video src={videoUrl} className="h-full w-full object-cover" muted playsInline controls />
                    ) : (
                      <img src={keyframeUrl} alt={getAssetName(keyframeAsset)} className="h-full w-full object-cover" />
                    )}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-1.5 text-[10px]">
                  <span className="rounded-full border border-sf-dark-600 px-2 py-0.5 text-sf-text-muted">{shot.duration || 4}s</span>
                  <span className="rounded-full border border-sf-dark-600 px-2 py-0.5 text-sf-text-muted">{shot.type || 'shot'}</span>
                  {shot.dialogueId && (
                    <span className={`rounded-full border px-2 py-0.5 ${voiceAsset ? 'border-emerald-500/40 text-emerald-200' : 'border-amber-500/40 text-amber-200'}`}>
                      {voiceAsset ? 'voice ready' : 'needs voice'}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-sf-text-secondary">{shot.motion}</p>
              </div>
            )
          })}
        </div>

        {selectedShot && (
          <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-100">
              Not happy with a short-film shot? Select it above, edit the full video prompt here, then rerun just that shot as an alternate take.
            </div>
            <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-sf-text-primary">
                  Shot {selectedShotIndex + 1}: {selectedShot.title || selectedShot.id}
                </h3>
                <div className="mt-1 text-[10px] text-sf-text-muted">
                  {[
                    selectedShotContext?.usesAudio ? 'Dialogue LTX 2.3' : 'LTX 2.3',
                    outputResolutionLabel,
                    `${draft.videoFps} fps`,
                    `${selectedShot.duration || 4}s`,
                    selectedShot.type,
                  ].filter(Boolean).join(' / ')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => queueSelectedVideo(selectedShot)}
                disabled={!selectedKeyframeAsset || selectedNeedsVoice || typeof onQueueVideos !== 'function'}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-sf-accent px-3 py-2 text-xs font-semibold text-white hover:bg-sf-accent/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                Run Selected Shot
              </button>
            </div>
            {(!selectedKeyframeAsset || selectedNeedsVoice) && (
              <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
                {!selectedKeyframeAsset
                  ? 'This shot needs a keyframe before video can run.'
                  : 'This dialogue shot needs its generated voice clip before video can run.'}
              </div>
            )}
            <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_280px]">
              <label className="block text-xs text-sf-text-secondary">
                <span className="text-[10px] uppercase tracking-wider text-sf-text-muted">Edit full video prompt</span>
                <textarea
                  value={selectedPrompt}
                  onChange={(event) => updateVideoPromptOverride(selectedShot.id, event.target.value)}
                  rows={9}
                  className="mt-2 w-full resize-y rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 font-mono text-xs leading-relaxed text-sf-text-primary outline-none focus:border-sf-accent"
                  placeholder="Describe the exact visual motion, speech, and sound for this one rerun..."
                />
              </label>
              <div className="space-y-3 rounded-lg border border-sf-dark-700 bg-sf-dark-950 p-3 text-xs text-sf-text-secondary">
                <div>
                  <FieldLabel>Shot info</FieldLabel>
                  <div className="mt-2 space-y-1">
                    <div>Keyframe: {selectedKeyframeAsset ? 'ready' : 'missing'}</div>
                    {selectedShot.dialogueId && <div>Voice: {selectedShotContext?.voiceAsset ? 'ready' : 'missing'}</div>}
                    {selectedShotContext?.dialogue?.text && (
                      <div className="italic text-sf-text-muted">"{selectedShotContext.dialogue.text}"</div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => resetVideoPromptOverride(selectedShot)}
                  disabled={!selectedHasCustomPrompt}
                  className="w-full rounded-lg border border-sf-dark-600 px-3 py-2 text-xs font-semibold text-sf-text-secondary hover:border-sf-dark-500 hover:text-sf-text-primary disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Reset To Default Prompt
                </button>
                <p className="text-[11px] leading-relaxed text-sf-text-muted">
                  This does not rewrite the screenplay or shot plan. It only changes the next render queued from this selected-shot panel.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  const renderAssembleStep = () => {
    const totalShots = assemblePlan.length
    const dialogueSpeakers = Array.from(new Set(
      dialogueLines
        .filter((line) => !(line.isNarration || line.slug === 'narrator'))
        .map((line) => line.speaker)
    ))
    const hasNarration = dialogueLines.some((line) => line.isNarration || line.slug === 'narrator')
    const plannedTracks = [
      { name: SHORT_FILM_PICTURE_TRACK_NAME, detail: `${readyVideoCount}/${totalShots} shot videos ready`, tone: 'bg-sf-accent/30 border-sf-accent/40' },
      ...dialogueSpeakers.map((speaker) => ({
        name: getShortFilmVoTrackName(speaker),
        detail: `${dialogueLines.filter((line) => line.speaker === speaker).length} line(s)`,
        tone: 'bg-emerald-500/20 border-emerald-400/40',
      })),
      ...(hasNarration ? [{
        name: SHORT_FILM_NARRATION_TRACK_NAME,
        detail: `${dialogueLines.filter((line) => line.isNarration || line.slug === 'narrator').length} narration line(s)`,
        tone: 'bg-pink-500/20 border-pink-400/40',
      }] : []),
      { name: SHORT_FILM_SFX_TRACK_NAME, detail: 'Empty scaffold for room tone / SFX', tone: 'bg-amber-500/20 border-amber-400/40' },
    ]
    const assembleDisabled = isAssembling || readyVideoCount === 0 || typeof onAssemble !== 'function'
    const assembleSucceeded = Boolean(assembleResult?.ok)

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-sf-text-primary">Assemble the edit.</h2>
            <p className="mt-1 text-sm text-sf-text-secondary">
              Builds a named timeline with a picture track, a voice-over track per speaking character, a narration track, and a room-tone / SFX scaffold. Re-running replaces the previous short-film assembly instead of duplicating it.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAssemble}
            disabled={assembleDisabled}
            className="inline-flex items-center gap-2 rounded-lg bg-sf-accent px-3 py-2 text-xs font-semibold text-white hover:bg-sf-accent/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isAssembling ? <Loader2 className="h-4 w-4 animate-spin" /> : <Layers className="h-4 w-4" />}
            {isAssembling ? 'Assembling...' : 'Assemble Edit'}
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <Stat label="Ready videos" value={`${readyVideoCount}/${totalShots || 0}`} />
          <Stat label="Voice-over tracks" value={dialogueSpeakers.length + (hasNarration ? 1 : 0)} />
          <Stat label="Output" value={`${outputResolutionLabel} · ${draft.videoFps}fps`} />
        </div>

        {readyVideoCount === 0 && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
            Generate at least one shot video (Videos step) before assembling the timeline.
          </div>
        )}

        {assembleStatus && (
          <div className={`rounded-xl border px-4 py-3 text-sm ${
            assembleSucceeded
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
              : 'border-sf-dark-700 bg-sf-dark-950 text-sf-text-secondary'
          }`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{assembleStatus}</span>
              {assembleSucceeded && (
                <button
                  type="button"
                  onClick={openEditorTab}
                  className="inline-flex items-center gap-2 rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-50 hover:bg-emerald-500/30"
                >
                  <Play className="h-3.5 w-3.5" />
                  Open in Editor
                </button>
              )}
            </div>
          </div>
        )}

        <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
          <FieldLabel>Tracks this build will create</FieldLabel>
          <div className="mt-3 space-y-2">
            {plannedTracks.map((track) => (
              <div key={track.name} className="grid grid-cols-[160px_1fr] items-center gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-sf-text-secondary">
                  <span className={`h-3 w-3 rounded border ${track.tone}`} />
                  {track.name}
                </div>
                <div className="text-xs text-sf-text-muted">{track.detail}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  const renderCurrentStep = () => {
    if (draft.step === 'story') return renderStoryStep()
    if (draft.step === 'characters') return renderCharactersStep()
    if (draft.step === 'locations') return renderLocationsStep()
    if (draft.step === 'script') return renderScriptStep()
    if (draft.step === 'voices') return renderVoicesStep()
    if (draft.step === 'shotPlan') return renderShotPlanStep()
    if (draft.step === 'keyframes') return renderKeyframesStep()
    if (draft.step === 'videos') return renderVideosStep()
    return renderAssembleStep()
  }

  return (
    <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-950">
      <div className="border-b border-sf-dark-700 p-3">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9">
          {STEPS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => updateDraft({ step: entry.id })}
              className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                draft.step === entry.id
                  ? 'border-sf-accent bg-sf-accent/20 text-sf-text-primary'
                  : 'border-sf-dark-700 bg-sf-dark-900 text-sf-text-secondary hover:border-sf-dark-500 hover:text-sf-text-primary'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[10px] uppercase tracking-wide text-sf-text-muted">Step {entry.number}</div>
                <StepStatusDot status={getStepStatus(entry.id)} />
              </div>
              <div className="mt-1 text-xs font-semibold">{entry.label}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-0 lg:grid-cols-[1fr_320px]">
        <div className="p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={goBack}
              disabled={currentStepIndex <= 0}
              className="rounded-lg border border-sf-dark-700 px-3 py-2 text-xs font-semibold text-sf-text-secondary hover:border-sf-dark-500 hover:text-sf-text-primary disabled:opacity-40"
            >
              Back
            </button>
            {getStepStatus(draft.step) !== 'complete' && currentStepIndex < STEPS.length - 1 && (
              <span className="hidden text-center text-[11px] text-sf-text-muted sm:block">
                This step isn't finished yet — you can still continue.
              </span>
            )}
            <button
              type="button"
              onClick={goNext}
              disabled={currentStepIndex >= STEPS.length - 1}
              title={getStepStatus(draft.step) !== 'complete' ? "This step isn't finished yet, but you can continue." : undefined}
              className="rounded-lg bg-sf-accent px-4 py-2 text-xs font-semibold text-white hover:bg-sf-accent/90 disabled:opacity-40"
            >
              Next
            </button>
          </div>
          {renderCurrentStep()}
        </div>

        <aside className="border-t border-sf-dark-700 p-5 lg:border-l lg:border-t-0">
          <div className="space-y-3">
            <button
              type="button"
              onClick={openDirectorChat}
              className="flex w-full items-center justify-between rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 px-4 py-3 text-left transition-colors hover:border-sf-accent/50"
            >
              <span className="flex items-center gap-2 text-sm font-semibold text-sf-text-primary">
                <Bot className="h-4 w-4 text-sf-accent" />
                Ori — Director chat
              </span>
              <span className="text-[10px] text-sf-text-muted">Open chat</span>
            </button>
            <ShortFilmDirectorChat draftStorageScope={draftStorageScope} />

            <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-sf-text-primary">Progress</h3>
                <span className="text-xs text-sf-text-muted">{completedStepCount}/{STEPS.length} steps</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-sf-dark-800">
                <div
                  className="h-full rounded-full bg-sf-accent transition-all"
                  style={{ width: `${(completedStepCount / STEPS.length) * 100}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
              <h3 className="text-sm font-semibold text-sf-text-primary">Current concept</h3>
              <div className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between gap-3"><span className="text-sf-text-muted">TITLE</span><span className="text-right text-sf-text-secondary">{draft.title}</span></div>
                <div className="flex justify-between gap-3"><span className="text-sf-text-muted">CAST</span><span className="text-right text-sf-text-secondary">{characters.length} character{characters.length === 1 ? '' : 's'}</span></div>
                <div className="flex justify-between gap-3"><span className="text-sf-text-muted">LOCATIONS</span><span className="text-right text-sf-text-secondary">{locations.length} location{locations.length === 1 ? '' : 's'}</span></div>
                <div className="flex justify-between gap-3"><span className="text-sf-text-muted">VOICES</span><span className="text-right text-sf-text-secondary">{currentVoiceWorkflow.label}</span></div>
                <div className="flex justify-between gap-3"><span className="text-sf-text-muted">OUTPUT</span><span className="text-right text-sf-text-secondary">{outputResolutionLabel} · {draft.videoFps}fps</span></div>
              </div>
            </div>

            <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
              <h3 className="text-sm font-semibold text-sf-text-primary">Working principle</h3>
              <p className="mt-2 text-xs leading-relaxed text-sf-text-muted">
                The script drives story, dialogue, timing, and shot choice. Characters provide faces and voices. Location sheets provide the visual world memory.
              </p>
            </div>

            <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
              <h3 className="text-sm font-semibold text-sf-text-primary">Model routing</h3>
              <div className="mt-3 space-y-2">
                <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-950 p-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-sf-text-primary">
                    <Film className="h-3.5 w-3.5 text-sf-accent" />
                    LTX 2.3
                  </div>
                  <p className="mt-1 text-[11px] text-sf-text-muted">Default for short generated video shots.</p>
                </div>
                <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-950 p-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-sf-text-primary">
                    <Mic className="h-3.5 w-3.5 text-emerald-400" />
                    Comfy ElevenLabs
                  </div>
                  <p className="mt-1 text-[11px] text-sf-text-muted">Text-to-speech dialogue clips through the bundled ElevenLabs ComfyUI workflow.</p>
                </div>
                <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-950 p-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-sf-text-primary">
                    <MapPin className="h-3.5 w-3.5 text-amber-300" />
                    Location sheets
                  </div>
                  <p className="mt-1 text-[11px] text-sf-text-muted">Reference images for consistent spaces and angles.</p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80 p-4">
              <h3 className="text-sm font-semibold text-sf-text-primary">Open implementation notes</h3>
              <p className="mt-2 text-xs leading-relaxed text-sf-text-muted">
                Voices, keyframes, and video renders are wired. Timeline assembly is the next pass.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}

function UserPlusIcon() {
  return <Plus className="h-4 w-4" />
}


