import useShortFilmStore, {
  SHORT_FILM_ASPECT_RATIO_OPTIONS,
  SHORT_FILM_ELEVENLABS_VOICE_OPTIONS,
  SHORT_FILM_FPS_OPTIONS,
  SHORT_FILM_STEPS,
  SHORT_FILM_VOICE_WORKFLOW_OPTIONS,
} from '../stores/shortFilmStore'
import {
  SHORT_FILM_KEYFRAME_WORKFLOW_OPTIONS,
  SHORT_FILM_VIDEO_RESOLUTION_OPTIONS,
  SHORT_FILM_VIDEO_WORKFLOW_OPTIONS,
  getShortFilmVideoResolutionPreset,
  buildShortFilmCharacterPrompt,
  buildShortFilmLocationPrompt,
} from '../config/shortFilmConfig'
import {
  buildLlmBrief,
  createShotPlan,
  parseDialogueLines,
  resolveOutputResolution,
} from './shortFilmPlanner'
import { callShortFilmHandler, isShortFilmPipelineAvailable } from './shortFilmDirectorBridge'
import useAssetsStore from '../stores/assetsStore'
import useGenerationMonitorStore from '../stores/generationMonitorStore'

/**
 * Agent-facing tools for the short-film pipeline ("director mode"). Read tools
 * report the project and production state; write tools edit the shared
 * shortFilmStore and drive generation through the director bridge — the same
 * state and handlers the ShortFilmEasyMode wizard uses, so the wizard UI and
 * agents always stay in sync.
 */

const ACTIVE_JOB_STATUSES = new Set(['pending', 'configuring', 'queuing', 'running', 'saving'])

const SHOT_PATCH_KEYS = ['scene', 'title', 'type', 'locationSlug', 'characterSlug', 'dialogueId', 'keyframe', 'motion', 'camera', 'duration']

export const SHORT_FILM_DIRECTOR_AGENT_TOOLS = [
  {
    name: 'short_film_get_project',
    mode: 'read',
    description: 'Get the short film project: draft settings, characters, locations, shot plan, dialogue lines, allowed voice presets, and option lists. Call this first in director mode.',
    arguments: '{}',
  },
  {
    name: 'short_film_get_screenplay',
    mode: 'read',
    description: 'Get the full screenplay text plus the dialogue lines parsed from it.',
    arguments: '{}',
  },
  {
    name: 'short_film_get_llm_brief',
    mode: 'read',
    description: 'Get the production brief for writing the screenplay. Follow its Required format exactly, then save with short_film_set_screenplay.',
    arguments: '{}',
  },
  {
    name: 'short_film_get_production_status',
    mode: 'read',
    description: 'Per-shot and per-dialogue production status: which keyframes, videos, voices, and reference images exist, plus running generation jobs. Poll this instead of re-queueing.',
    arguments: '{}',
  },
  {
    name: 'short_film_get_image',
    mode: 'read',
    description: 'Fetch a generated image for visual review — a shot keyframe or video frame, a character reference portrait, or a location angle. The image is attached to the conversation so vision-capable models can inspect it.',
    arguments: '{ "shot": "shot-003", "kind": "keyframe" } or { "character": "kai" } or { "location": "room_12", "angle": "hero" }',
  },
  {
    name: 'short_film_update_draft',
    mode: 'write',
    description: 'Update short film draft fields: title, premise, creativeDirection, runtimeSeconds, aspectRatio, resolutionPreset, videoFps, voiceWorkflow, keyframeWorkflow, videoWorkflow, narratorVoice, step. Use short_film_set_screenplay for the screenplay.',
    arguments: '{ "title": "Room 12", "runtimeSeconds": 60, "aspectRatio": "landscape_16x9" }',
  },
  {
    name: 'short_film_set_screenplay',
    mode: 'write',
    description: 'Replace the screenplay text. Set rebuildShotPlan true to regenerate the shot plan from it in the same call.',
    arguments: '{ "screenplay": "Scene 1: ...", "rebuildShotPlan": true }',
  },
  {
    name: 'short_film_upsert_character',
    mode: 'write',
    description: 'Create or update a character by slug or id. voicePreset must be one of the allowed ElevenLabs voices from short_film_get_project.',
    arguments: '{ "slug": "james", "name": "James", "role": "Lead", "visualNotes": "...", "voicePreset": "Roger (male, american)", "voiceNotes": "..." }',
  },
  {
    name: 'short_film_remove_character',
    mode: 'write',
    description: 'Remove a character by slug or id. At least one character must remain.',
    arguments: '{ "slug": "james" }',
  },
  {
    name: 'short_film_upsert_location',
    mode: 'write',
    description: 'Create or update a location by slug or id.',
    arguments: '{ "slug": "room_12", "name": "Room 12", "description": "..." }',
  },
  {
    name: 'short_film_remove_location',
    mode: 'write',
    description: 'Remove a location by slug or id. At least one location must remain.',
    arguments: '{ "slug": "room_12" }',
  },
  {
    name: 'short_film_build_shot_plan',
    mode: 'write',
    description: 'Build the shot plan. Omit shots to parse it from the screenplay; pass an explicit shots array to set it directly.',
    arguments: '{ "shots": [{ "scene": "Scene 1", "title": "Establish the room", "type": "wide", "locationSlug": "room_12", "keyframe": "...", "motion": "...", "duration": 4 }] }',
  },
  {
    name: 'short_film_update_shot',
    mode: 'write',
    description: 'Patch one shot in the shot plan by shotId (scene, title, type, locationSlug, characterSlug, dialogueId, keyframe, motion, camera, duration).',
    arguments: '{ "shotId": "shot-003", "keyframe": "New keyframe prompt", "duration": 5 }',
  },
  {
    name: 'short_film_queue_character_image',
    mode: 'write',
    description: 'Queue a character reference portrait generation. Costs a real generation job — confirm with the user first.',
    arguments: '{ "character": "james", "workflowId": "z-image-turbo", "prompt": "" }',
  },
  {
    name: 'short_film_queue_location_image',
    mode: 'write',
    description: 'Queue a location reference image for one angle (hero, wide, reverse, detail). Costs a real generation job.',
    arguments: '{ "location": "room_12", "angle": "hero", "workflowId": "z-image-turbo", "prompt": "" }',
  },
  {
    name: 'short_film_queue_voices',
    mode: 'write',
    description: 'Queue ElevenLabs voice clips for dialogue lines. Optional dialogueIds subset, per-line voiceOverrides, and force to re-voice existing lines. Costs real generation jobs.',
    arguments: '{ "dialogueIds": ["dialogue-1"], "voiceOverrides": { "dialogue-1": "Laura (female, american)" }, "force": false }',
  },
  {
    name: 'short_film_queue_keyframes',
    mode: 'write',
    description: 'Queue keyframe image generation for planned shots. Optional shotIds subset, per-shot promptOverrides, and force to regenerate. Costs real generation jobs.',
    arguments: '{ "shotIds": ["shot-003"], "promptOverrides": { "shot-003": "..." }, "force": false }',
  },
  {
    name: 'short_film_queue_videos',
    mode: 'write',
    description: 'Queue video generation for planned shots (uses each shot keyframe and synced dialogue audio when present). Optional shotIds subset, promptOverrides, and force. Costs real generation jobs.',
    arguments: '{ "shotIds": [], "promptOverrides": {}, "force": false }',
  },
  {
    name: 'short_film_assemble_timeline',
    mode: 'write',
    description: 'Assemble the latest generated shots, voices, and narration into the Short Film timeline. Re-running replaces the previous assembly.',
    arguments: '{}',
  },
]

export const SHORT_FILM_DIRECTOR_TOOL_NAMES = new Set(
  SHORT_FILM_DIRECTOR_AGENT_TOOLS.map((tool) => tool.name)
)

export function getShortFilmDirectorInstructions() {
  return `Short film director mode:
Velorn has a short film pipeline (story -> characters -> locations -> screenplay -> shot plan -> voices -> keyframes -> videos -> assemble). When the user wants to make a short film, act as their production crew and drive the short_film_* tools in that order.
- Always call short_film_get_project first; the project may already have work in it.
- Interview the user briefly (premise, tone, runtime) before writing. You write the screenplay yourself: call short_film_get_llm_brief, follow its Required format exactly, then save it with short_film_set_screenplay using rebuildShotPlan true.
- voicePreset and narratorVoice must be exactly one of the allowed ElevenLabs voices from short_film_get_project. Never invent a voice name.
- Queue tools submit real GPU/credit generation jobs. Confirm with the user before the first queue call of each stage. Generate in dependency order: character and location reference images first, then keyframes, voices, and videos. Poll short_film_get_production_status while jobs run instead of re-queueing.
- To redo one shot or line, pass shotIds/dialogueIds plus promptOverrides/voiceOverrides and force true — never regenerate everything for a single fix.
- Visual review: after references or keyframes generate, offer to review them. Call short_film_get_image for each finished image and judge it against the shot's keyframe prompt and the creative direction — character likeness and wardrobe, location continuity, framing, artifacts. Flag mismatches to the user and fix approved ones via short_film_update_shot or promptOverrides plus force true. Review requires a vision-capable model; if you cannot see the attached image, tell the user instead of guessing.
- Assemble with short_film_assemble_timeline once shots are generated; it safely replaces the previous assembly.
- If a queue tool reports the pipeline is unavailable, ask the user to open the Generate tab once, then retry.`
}

function getProjectState() {
  const { draft, characters, locations, shotPlan } = useShortFilmStore.getState()
  return { draft, characters, locations, shotPlan }
}

function normalizeText(value) {
  return String(value || '').trim()
}

function normalizeSlug(value) {
  return normalizeText(value).toLowerCase().replace(/[^a-z0-9_]+/g, '_')
}

function assertOptionId(value, options, field) {
  const normalized = normalizeText(value)
  if (!options.some((option) => option.id === normalized)) {
    throw new Error(`Invalid ${field}: "${value}". Allowed: ${options.map((option) => option.id).join(', ')}`)
  }
  return normalized
}

function assertVoicePreset(value, field) {
  const normalized = normalizeText(value)
  if (!SHORT_FILM_ELEVENLABS_VOICE_OPTIONS.includes(normalized)) {
    throw new Error(`Invalid ${field}: "${value}". Allowed ElevenLabs voices: ${SHORT_FILM_ELEVENLABS_VOICE_OPTIONS.join('; ')}`)
  }
  return normalized
}

function requirePipeline() {
  if (!isShortFilmPipelineAvailable()) {
    throw new Error('Short film generation is unavailable — the Generate workspace has not mounted yet. Ask the user to open the Generate tab once, then retry.')
  }
}

function findCharacter(characters, idOrSlug) {
  const key = normalizeText(idOrSlug).toLowerCase()
  if (!key) return null
  return characters.find((character) => String(character.id).toLowerCase() === key)
    || characters.find((character) => String(character.slug).toLowerCase() === key)
    || null
}

function findLocation(locations, idOrSlug) {
  const key = normalizeText(idOrSlug).toLowerCase()
  if (!key) return null
  return locations.find((location) => String(location.id).toLowerCase() === key)
    || locations.find((location) => String(location.slug).toLowerCase() === key)
    || null
}

function getDialogueLines() {
  const { draft, characters } = getProjectState()
  return parseDialogueLines(draft.screenplay, characters)
}

function getOutputResolution(draft) {
  return resolveOutputResolution(draft.aspectRatio, draft.resolutionPreset)
}

function summarizeShot(shot) {
  return {
    id: shot.id,
    scene: shot.scene || '',
    title: shot.title || '',
    type: shot.type || '',
    locationSlug: shot.locationSlug || '',
    characterSlug: shot.characterSlug || '',
    dialogueId: shot.dialogueId || '',
    duration: shot.duration,
    keyframe: shot.keyframe || '',
    motion: shot.motion || '',
    camera: shot.camera || '',
  }
}

function handleGetProject() {
  const { draft, characters, locations, shotPlan } = getProjectState()
  const dialogueLines = getDialogueLines()
  const screenplay = String(draft.screenplay || '')
  return {
    draft: {
      ...draft,
      screenplay: undefined,
      screenplayLength: screenplay.length,
      screenplayPreview: screenplay.slice(0, 400),
    },
    outputResolution: getOutputResolution(draft),
    characters,
    locations,
    shotPlan: shotPlan.map(summarizeShot),
    dialogueLines,
    options: {
      steps: SHORT_FILM_STEPS.map((step) => step.id),
      aspectRatios: SHORT_FILM_ASPECT_RATIO_OPTIONS.map((option) => option.id),
      resolutionPresets: SHORT_FILM_VIDEO_RESOLUTION_OPTIONS.map((option) => option.id),
      fps: SHORT_FILM_FPS_OPTIONS,
      voiceWorkflows: SHORT_FILM_VOICE_WORKFLOW_OPTIONS.map((option) => option.id),
      keyframeWorkflows: SHORT_FILM_KEYFRAME_WORKFLOW_OPTIONS.map((option) => ({ id: option.id, label: option.label })),
      videoWorkflows: SHORT_FILM_VIDEO_WORKFLOW_OPTIONS.map((option) => ({ id: option.id, label: option.label })),
      allowedVoicePresets: SHORT_FILM_ELEVENLABS_VOICE_OPTIONS,
    },
    pipelineAvailable: isShortFilmPipelineAvailable(),
  }
}

function handleGetScreenplay() {
  const { draft } = getProjectState()
  return {
    title: draft.title,
    screenplay: String(draft.screenplay || ''),
    dialogueLines: getDialogueLines(),
  }
}

function handleGetLlmBrief() {
  const { draft, characters, locations } = getProjectState()
  return {
    brief: buildLlmBrief({ draft, characters, locations }),
    note: 'Write the screenplay following the Required format in this brief, then save it with short_film_set_screenplay (rebuildShotPlan true).',
  }
}

function matchesFilmTitle(meta, title) {
  return !meta.title || meta.title === title
}

function latestByKey(entries, getKey, getTime) {
  const map = new Map()
  for (const entry of entries) {
    const key = getKey(entry)
    if (!key) continue
    const previous = map.get(key)
    if (!previous || getTime(entry) >= getTime(previous)) map.set(key, entry)
  }
  return map
}

function handleGetProductionStatus() {
  const { draft, characters, locations, shotPlan } = getProjectState()
  const dialogueLines = getDialogueLines()
  const title = draft.title

  const assets = (useAssetsStore.getState().assets || [])
    .filter((asset) => asset?.shortFilm && matchesFilmTitle(asset.shortFilm, title))
  const monitor = useGenerationMonitorStore.getState()
  const jobs = (monitor.jobs || [])
    .filter((job) => job?.shortFilm && matchesFilmTitle(job.shortFilm, title))

  const assetTime = (asset) => Number(asset.createdAt || asset.importedAt || 0)
  const jobTime = (job) => Number(job.createdAt || 0)
  const keyframeAssets = latestByKey(
    assets.filter((asset) => asset.type === 'image' && asset.shortFilm.kind === 'shot-keyframe'),
    (asset) => String(asset.shortFilm.shotId || ''), assetTime
  )
  const videoAssets = latestByKey(
    assets.filter((asset) => asset.type === 'video' && asset.shortFilm.kind === 'shot-video'),
    (asset) => String(asset.shortFilm.shotId || ''), assetTime
  )
  const voiceAssets = latestByKey(
    assets.filter((asset) => asset.type === 'audio' && asset.shortFilm.kind === 'dialogue-voice'),
    (asset) => String(asset.shortFilm.dialogueId || ''), assetTime
  )
  const keyframeJobs = latestByKey(
    jobs.filter((job) => job.shortFilm.kind === 'shot-keyframe'),
    (job) => String(job.shortFilm.shotId || ''), jobTime
  )
  const videoJobs = latestByKey(
    jobs.filter((job) => job.shortFilm.kind === 'shot-video'),
    (job) => String(job.shortFilm.shotId || ''), jobTime
  )
  const voiceJobs = latestByKey(
    jobs.filter((job) => job.shortFilm.kind === 'dialogue-voice'),
    (job) => String(job.shortFilm.dialogueId || ''), jobTime
  )

  const describeJob = (job) => (job ? { status: job.status, progress: job.progress, error: job.error || '' } : null)

  const shots = shotPlan.map((shot) => {
    const shotId = String(shot.id || '')
    return {
      shotId,
      scene: shot.scene || '',
      title: shot.title || '',
      dialogueId: shot.dialogueId || '',
      hasKeyframe: keyframeAssets.has(shotId),
      hasVideo: videoAssets.has(shotId),
      keyframeJob: describeJob(keyframeJobs.get(shotId)),
      videoJob: describeJob(videoJobs.get(shotId)),
    }
  })

  const dialogue = dialogueLines.map((line) => ({
    dialogueId: line.id,
    speaker: line.speaker,
    hasVoice: voiceAssets.has(line.id),
    voiceJob: describeJob(voiceJobs.get(line.id)),
  }))

  const characterReferences = characters.map((character) => ({
    slug: character.slug,
    name: character.name,
    hasReference: Boolean(character.referenceAssetId),
  }))

  const locationReferences = locations.map((location) => ({
    slug: location.slug,
    name: location.name,
    angles: {
      hero: Boolean(location.heroAssetId),
      wide: Boolean(location.wideAssetId),
      reverse: Boolean(location.reverseAssetId),
      detail: Boolean(location.detailAssetId),
    },
  }))

  const activeJobCount = jobs.filter((job) => ACTIVE_JOB_STATUSES.has(job.status)).length
  const failedJobs = jobs
    .filter((job) => job.status === 'error')
    .slice(0, 10)
    .map((job) => ({ kind: job.shortFilm.kind, shotId: job.shortFilm.shotId, dialogueId: job.shortFilm.dialogueId, error: job.error || '' }))

  return {
    title,
    summary: {
      shotsPlanned: shotPlan.length,
      keyframesReady: shots.filter((shot) => shot.hasKeyframe).length,
      videosReady: shots.filter((shot) => shot.hasVideo).length,
      dialogueLines: dialogueLines.length,
      voicesReady: dialogue.filter((line) => line.hasVoice).length,
      charactersWithReference: characterReferences.filter((entry) => entry.hasReference).length,
      activeJobCount,
    },
    shots,
    dialogue,
    characterReferences,
    locationReferences,
    failedJobs,
    comfyConnected: monitor.isConnected,
    pipelineAvailable: isShortFilmPipelineAvailable(),
  }
}

function handleUpdateDraft(payload = {}) {
  if (payload.screenplay !== undefined) {
    throw new Error('Use short_film_set_screenplay to change the screenplay.')
  }
  const patch = {}
  if (payload.title !== undefined) patch.title = normalizeText(payload.title) || 'Short Film'
  if (payload.premise !== undefined) patch.premise = String(payload.premise || '')
  if (payload.creativeDirection !== undefined) patch.creativeDirection = String(payload.creativeDirection || '')
  if (payload.runtimeSeconds !== undefined) {
    patch.runtimeSeconds = Math.max(15, Math.min(600, Number(payload.runtimeSeconds) || 60))
  }
  if (payload.aspectRatio !== undefined) patch.aspectRatio = assertOptionId(payload.aspectRatio, SHORT_FILM_ASPECT_RATIO_OPTIONS, 'aspectRatio')
  if (payload.resolutionPreset !== undefined) patch.resolutionPreset = assertOptionId(payload.resolutionPreset, SHORT_FILM_VIDEO_RESOLUTION_OPTIONS, 'resolutionPreset')
  if (payload.videoFps !== undefined) {
    const fps = Number(payload.videoFps)
    if (!SHORT_FILM_FPS_OPTIONS.includes(fps)) {
      throw new Error(`Invalid videoFps: "${payload.videoFps}". Allowed: ${SHORT_FILM_FPS_OPTIONS.join(', ')}`)
    }
    patch.videoFps = fps
  }
  if (payload.voiceWorkflow !== undefined) patch.voiceWorkflow = assertOptionId(payload.voiceWorkflow, SHORT_FILM_VOICE_WORKFLOW_OPTIONS, 'voiceWorkflow')
  if (payload.keyframeWorkflow !== undefined) patch.keyframeWorkflow = assertOptionId(payload.keyframeWorkflow, SHORT_FILM_KEYFRAME_WORKFLOW_OPTIONS, 'keyframeWorkflow')
  if (payload.videoWorkflow !== undefined) patch.videoWorkflow = assertOptionId(payload.videoWorkflow, SHORT_FILM_VIDEO_WORKFLOW_OPTIONS, 'videoWorkflow')
  if (payload.narratorVoice !== undefined) patch.narratorVoice = assertVoicePreset(payload.narratorVoice, 'narratorVoice')
  if (payload.step !== undefined) {
    const step = normalizeText(payload.step)
    if (!SHORT_FILM_STEPS.some((entry) => entry.id === step)) {
      throw new Error(`Invalid step: "${payload.step}". Allowed: ${SHORT_FILM_STEPS.map((entry) => entry.id).join(', ')}`)
    }
    patch.step = step
  }
  if (Object.keys(patch).length === 0) {
    throw new Error('No valid draft fields provided. Updatable fields: title, premise, creativeDirection, runtimeSeconds, aspectRatio, resolutionPreset, videoFps, voiceWorkflow, keyframeWorkflow, videoWorkflow, narratorVoice, step.')
  }
  useShortFilmStore.getState().updateDraft(patch)
  const { draft } = getProjectState()
  return {
    success: true,
    action: 'short_film_update_draft',
    updatedFields: Object.keys(patch),
    draft: { ...draft, screenplay: undefined, screenplayLength: String(draft.screenplay || '').length },
  }
}

function handleSetScreenplay(payload = {}) {
  const screenplay = String(payload.screenplay || '')
  if (!screenplay.trim()) throw new Error('screenplay must be a non-empty string.')
  const store = useShortFilmStore.getState()
  store.updateDraft({ screenplay })

  const { draft, characters, locations } = getProjectState()
  const dialogueLines = parseDialogueLines(screenplay, characters)
  let shotCount = null
  if (payload.rebuildShotPlan === true) {
    const shots = createShotPlan({ screenplay, characters, locations, runtimeSeconds: draft.runtimeSeconds })
    useShortFilmStore.getState().setShotPlan(shots)
    shotCount = shots.length
  }
  return {
    success: true,
    action: 'short_film_set_screenplay',
    screenplayLength: screenplay.length,
    dialogueLineCount: dialogueLines.length,
    shotPlanRebuilt: payload.rebuildShotPlan === true,
    shotCount,
  }
}

function handleUpsertCharacter(payload = {}) {
  const { characters, draft } = getProjectState()
  const existing = findCharacter(characters, payload.id || payload.slug)
  const patch = {}
  if (payload.name !== undefined) patch.name = normalizeText(payload.name)
  if (payload.role !== undefined) patch.role = normalizeText(payload.role)
  if (payload.visualNotes !== undefined) patch.visualNotes = String(payload.visualNotes || '')
  if (payload.voiceNotes !== undefined) patch.voiceNotes = String(payload.voiceNotes || '')
  if (payload.voicePreset !== undefined) patch.voicePreset = assertVoicePreset(payload.voicePreset, 'voicePreset')
  const warnings = []
  if (payload.referenceAssetId !== undefined) {
    const referenceAssetId = normalizeText(payload.referenceAssetId)
    if (referenceAssetId) {
      const asset = (useAssetsStore.getState().assets || []).find((entry) => entry.id === referenceAssetId)
      if (!asset) warnings.push(`Asset "${referenceAssetId}" was not found in the project; the reference may not resolve.`)
    }
    patch.referenceAssetId = referenceAssetId
  }

  const store = useShortFilmStore.getState()
  if (existing) {
    store.updateCharacter(existing.id, patch)
    const updated = findCharacter(getProjectState().characters, existing.id)
    return { success: true, action: 'short_film_upsert_character', created: false, character: updated, warnings }
  }

  const slug = normalizeSlug(payload.slug || payload.name)
  if (!slug) throw new Error('Provide a slug or name to create a character.')
  if (characters.some((character) => character.slug === slug)) {
    throw new Error(`Character slug "${slug}" already exists — pass it as slug to update instead.`)
  }
  const character = {
    id: `character-${Date.now()}`,
    slug,
    name: patch.name || normalizeText(payload.name) || slug,
    role: patch.role || 'Supporting',
    visualNotes: patch.visualNotes || '',
    referenceAssetId: patch.referenceAssetId || '',
    voicePreset: patch.voicePreset || 'Roger (male, american)',
    voiceNotes: patch.voiceNotes || '',
  }
  store.setCharacters([...characters, character])
  if (!patch.voicePreset) {
    warnings.push(`No voicePreset given — defaulted to "${character.voicePreset}". Set one of the allowed ElevenLabs voices if this does not fit ${character.name}.`)
  }
  if (draft.screenplay && !draft.screenplay.toLowerCase().includes(character.name.toLowerCase())) {
    warnings.push('The current screenplay does not mention this character yet.')
  }
  return { success: true, action: 'short_film_upsert_character', created: true, character, warnings }
}

function handleRemoveCharacter(payload = {}) {
  const { characters } = getProjectState()
  const existing = findCharacter(characters, payload.id || payload.slug)
  if (!existing) throw new Error(`Character not found: "${payload.id || payload.slug || ''}"`)
  if (characters.length <= 1) throw new Error('At least one character must remain in the project.')
  useShortFilmStore.getState().removeCharacter(existing.id)
  return { success: true, action: 'short_film_remove_character', removed: { id: existing.id, slug: existing.slug, name: existing.name } }
}

function handleUpsertLocation(payload = {}) {
  const { locations } = getProjectState()
  const existing = findLocation(locations, payload.id || payload.slug)
  const patch = {}
  if (payload.name !== undefined) patch.name = normalizeText(payload.name)
  if (payload.description !== undefined) patch.description = String(payload.description || '')
  for (const field of ['heroAssetId', 'wideAssetId', 'reverseAssetId', 'detailAssetId']) {
    if (payload[field] !== undefined) patch[field] = normalizeText(payload[field])
  }

  const store = useShortFilmStore.getState()
  if (existing) {
    store.updateLocation(existing.id, patch)
    const updated = findLocation(getProjectState().locations, existing.id)
    return { success: true, action: 'short_film_upsert_location', created: false, location: updated }
  }

  const slug = normalizeSlug(payload.slug || payload.name)
  if (!slug) throw new Error('Provide a slug or name to create a location.')
  if (locations.some((location) => location.slug === slug)) {
    throw new Error(`Location slug "${slug}" already exists — pass it as slug to update instead.`)
  }
  const location = {
    id: `location-${Date.now()}`,
    slug,
    name: patch.name || normalizeText(payload.name) || slug,
    description: patch.description || '',
    heroAssetId: patch.heroAssetId || '',
    wideAssetId: patch.wideAssetId || '',
    reverseAssetId: patch.reverseAssetId || '',
    detailAssetId: patch.detailAssetId || '',
  }
  store.setLocations([...locations, location])
  return { success: true, action: 'short_film_upsert_location', created: true, location }
}

function handleRemoveLocation(payload = {}) {
  const { locations } = getProjectState()
  const existing = findLocation(locations, payload.id || payload.slug)
  if (!existing) throw new Error(`Location not found: "${payload.id || payload.slug || ''}"`)
  if (locations.length <= 1) throw new Error('At least one location must remain in the project.')
  useShortFilmStore.getState().removeLocation(existing.id)
  return { success: true, action: 'short_film_remove_location', removed: { id: existing.id, slug: existing.slug, name: existing.name } }
}

function normalizeShotInput(shot, index, { locations, characters, dialogueLines }) {
  const title = normalizeText(shot?.title) || `Shot ${index + 1}`
  const locationSlug = normalizeText(shot?.locationSlug)
  if (locationSlug && !locations.some((location) => location.slug === locationSlug)) {
    throw new Error(`Shot ${index + 1}: unknown locationSlug "${locationSlug}". Allowed: ${locations.map((location) => location.slug).join(', ')}`)
  }
  const characterSlug = normalizeText(shot?.characterSlug)
  if (characterSlug && !characters.some((character) => character.slug === characterSlug)) {
    throw new Error(`Shot ${index + 1}: unknown characterSlug "${characterSlug}". Allowed: ${characters.map((character) => character.slug).join(', ')}`)
  }
  const dialogueId = normalizeText(shot?.dialogueId)
  if (dialogueId && !dialogueLines.some((line) => line.id === dialogueId)) {
    throw new Error(`Shot ${index + 1}: unknown dialogueId "${dialogueId}". Use ids from short_film_get_project dialogueLines.`)
  }
  return {
    id: normalizeText(shot?.id) || `shot-${String(index + 1).padStart(3, '0')}`,
    scene: normalizeText(shot?.scene) || 'Scene 1',
    title,
    type: normalizeText(shot?.type) || 'shot',
    locationSlug: locationSlug || (locations[0]?.slug ?? ''),
    characterSlug,
    dialogueId,
    keyframe: normalizeText(shot?.keyframe) || `${title}, cinematic production still.`,
    motion: normalizeText(shot?.motion) || `${title}, cinematic motion.`,
    camera: normalizeText(shot?.camera),
    duration: Math.max(1, Math.min(30, Math.round(Number(shot?.duration) || 5))),
  }
}

function handleBuildShotPlan(payload = {}) {
  const { draft, characters, locations } = getProjectState()
  const dialogueLines = getDialogueLines()
  let shots
  let source
  if (Array.isArray(payload.shots) && payload.shots.length > 0) {
    shots = payload.shots.map((shot, index) => normalizeShotInput(shot, index, { locations, characters, dialogueLines }))
    const ids = new Set(shots.map((shot) => shot.id))
    if (ids.size !== shots.length) throw new Error('Shot ids must be unique.')
    source = 'explicit'
  } else {
    if (!String(draft.screenplay || '').trim()) {
      throw new Error('The screenplay is empty. Save one with short_film_set_screenplay first, or pass an explicit shots array.')
    }
    shots = createShotPlan({ screenplay: draft.screenplay, characters, locations, runtimeSeconds: draft.runtimeSeconds })
    source = 'screenplay'
  }
  useShortFilmStore.getState().setShotPlan(shots)
  return {
    success: true,
    action: 'short_film_build_shot_plan',
    source,
    shotCount: shots.length,
    totalDurationSeconds: shots.reduce((sum, shot) => sum + (Number(shot.duration) || 0), 0),
    shots: shots.map(summarizeShot),
  }
}

function handleUpdateShot(payload = {}) {
  const { shotPlan, locations, characters } = getProjectState()
  const shotId = normalizeText(payload.shotId)
  const existing = shotPlan.find((shot) => String(shot.id) === shotId)
  if (!existing) {
    throw new Error(`Shot not found: "${shotId}". Known shot ids: ${shotPlan.map((shot) => shot.id).join(', ') || '(none — build a shot plan first)'}`)
  }
  const dialogueLines = getDialogueLines()
  const patch = {}
  for (const key of SHOT_PATCH_KEYS) {
    if (payload[key] === undefined) continue
    if (key === 'duration') {
      patch.duration = Math.max(1, Math.min(30, Math.round(Number(payload.duration) || existing.duration || 5)))
    } else if (key === 'locationSlug') {
      const slug = normalizeText(payload.locationSlug)
      if (slug && !locations.some((location) => location.slug === slug)) {
        throw new Error(`Unknown locationSlug "${slug}". Allowed: ${locations.map((location) => location.slug).join(', ')}`)
      }
      patch.locationSlug = slug
    } else if (key === 'characterSlug') {
      const slug = normalizeText(payload.characterSlug)
      if (slug && !characters.some((character) => character.slug === slug)) {
        throw new Error(`Unknown characterSlug "${slug}". Allowed: ${characters.map((character) => character.slug).join(', ')}`)
      }
      patch.characterSlug = slug
    } else if (key === 'dialogueId') {
      const id = normalizeText(payload.dialogueId)
      if (id && !dialogueLines.some((line) => line.id === id)) {
        throw new Error(`Unknown dialogueId "${id}". Use ids from short_film_get_project dialogueLines.`)
      }
      patch.dialogueId = id
    } else {
      patch[key] = String(payload[key] || '')
    }
  }
  if (Object.keys(patch).length === 0) {
    throw new Error(`No valid shot fields provided. Updatable fields: ${SHOT_PATCH_KEYS.join(', ')}`)
  }
  useShortFilmStore.getState().updateShotPlanShot(existing.id, patch)
  const updated = getProjectState().shotPlan.find((shot) => String(shot.id) === shotId)
  return { success: true, action: 'short_film_update_shot', shot: summarizeShot(updated) }
}

function getAssetImageUrl(asset) {
  return asset?.url || asset?.thumbnailUrl || asset?.posterUrl || asset?.proxyUrl || asset?.path || ''
}

// Downscaled JPEG keeps vision-review token cost reasonable while staying
// legible for continuity checks.
const REVIEW_IMAGE_MAX_DIM = 768

function loadImageAsDataUrl(url, maxDim = REVIEW_IMAGE_MAX_DIM) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    throw new Error('Image review is only available inside the Velorn app.')
  }
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(image.naturalWidth || 1, image.naturalHeight || 1))
        const width = Math.max(1, Math.round((image.naturalWidth || 1) * scale))
        const height = Math.max(1, Math.round((image.naturalHeight || 1) * scale))
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        canvas.getContext('2d').drawImage(image, 0, 0, width, height)
        resolve({ dataUrl: canvas.toDataURL('image/jpeg', 0.85), width, height })
      } catch (error) {
        reject(new Error(`Could not read the image pixels: ${error?.message || error}`))
      }
    }
    image.onerror = () => reject(new Error('Could not load the image file.'))
    image.src = url
  })
}

function resolveReviewAsset(payload) {
  const { characters, locations, shotPlan, draft } = getProjectState()
  const assets = useAssetsStore.getState().assets || []
  const assetById = (id) => assets.find((entry) => entry.id === id) || null

  if (payload.shot !== undefined) {
    const shotId = normalizeText(payload.shot)
    const shot = shotPlan.find((entry) => String(entry.id) === shotId)
    if (!shot) {
      throw new Error(`Shot not found: "${shotId}". Known shot ids: ${shotPlan.map((entry) => entry.id).join(', ') || '(none)'}`)
    }
    const kind = normalizeText(payload.kind).toLowerCase() || 'keyframe'
    if (kind !== 'keyframe' && kind !== 'video') {
      throw new Error(`Invalid kind: "${payload.kind}". Allowed: keyframe, video`)
    }
    const assetKind = kind === 'keyframe' ? 'shot-keyframe' : 'shot-video'
    const assetType = kind === 'keyframe' ? 'image' : 'video'
    const matching = latestByKey(
      assets.filter((asset) => asset?.type === assetType
        && asset?.shortFilm?.kind === assetKind
        && matchesFilmTitle(asset.shortFilm, draft.title)),
      (asset) => String(asset.shortFilm.shotId || ''),
      (asset) => Number(asset.createdAt || asset.importedAt || 0)
    ).get(shotId)
    if (!matching) {
      throw new Error(`No generated ${kind} found for ${shotId} yet. Check short_film_get_production_status first.`)
    }
    const url = kind === 'video'
      ? (matching.thumbnailUrl || matching.posterUrl || '')
      : getAssetImageUrl(matching)
    if (!url) {
      throw new Error(kind === 'video'
        ? `The video for ${shotId} has no poster frame to review — review its keyframe instead.`
        : `The keyframe asset for ${shotId} has no readable image URL.`)
    }
    return { asset: matching, url, target: `${kind} for ${shotId} ("${shot.title}")`, prompt: shot.keyframe || '' }
  }

  if (payload.character !== undefined) {
    const character = findCharacter(characters, payload.character)
    if (!character) throw new Error(`Character not found: "${payload.character}"`)
    if (!character.referenceAssetId) {
      throw new Error(`${character.name} has no reference portrait yet — queue one with short_film_queue_character_image.`)
    }
    const asset = assetById(character.referenceAssetId)
    const url = asset ? getAssetImageUrl(asset) : ''
    if (!url) throw new Error(`${character.name}'s reference asset could not be loaded.`)
    return { asset, url, target: `reference portrait for ${character.name}`, prompt: character.visualNotes || '' }
  }

  if (payload.location !== undefined) {
    const location = findLocation(locations, payload.location)
    if (!location) throw new Error(`Location not found: "${payload.location}"`)
    const angle = normalizeText(payload.angle).toLowerCase() || 'hero'
    const angleField = LOCATION_ANGLES[angle]
    if (!angleField) throw new Error(`Invalid angle: "${payload.angle}". Allowed: ${Object.keys(LOCATION_ANGLES).join(', ')}`)
    const assetId = location[angleField]
    if (!assetId) {
      throw new Error(`${location.name} has no ${angle} reference yet — queue one with short_film_queue_location_image.`)
    }
    const asset = assetById(assetId)
    const url = asset ? getAssetImageUrl(asset) : ''
    if (!url) throw new Error(`${location.name}'s ${angle} reference asset could not be loaded.`)
    return { asset, url, target: `${angle} reference for ${location.name}`, prompt: location.description || '' }
  }

  throw new Error('Specify what to review: { "shot": "shot-001", "kind": "keyframe" }, { "character": "slug" }, or { "location": "slug", "angle": "hero" }.')
}

async function handleGetImage(payload = {}) {
  const resolved = resolveReviewAsset(payload)
  const image = await loadImageAsDataUrl(resolved.url)
  return {
    success: true,
    action: 'short_film_get_image',
    target: resolved.target,
    assetId: resolved.asset?.id || '',
    width: image.width,
    height: image.height,
    generationPrompt: resolved.prompt,
    message: `Attached ${resolved.target} (${image.width}x${image.height}). Compare it against its generation prompt and the creative direction.`,
    // The chat layer lifts this out of the JSON and attaches it as an image
    // content part for vision-capable models.
    imageDataUrl: image.dataUrl,
  }
}

async function handleQueueCharacterImage(payload = {}) {
  requirePipeline()
  const { draft, characters } = getProjectState()
  const character = findCharacter(characters, payload.character || payload.slug || payload.id)
  if (!character) throw new Error(`Character not found: "${payload.character || payload.slug || payload.id || ''}"`)
  const workflowId = normalizeText(payload.workflowId) || 'z-image-turbo'
  const prompt = normalizeText(payload.prompt) || buildShortFilmCharacterPrompt(character, draft.creativeDirection)
  return callShortFilmHandler('queueCharacterImage', {
    character,
    title: draft.title,
    workflowId,
    kind: 'standard',
    prompt,
  })
}

const LOCATION_ANGLES = { hero: 'heroAssetId', wide: 'wideAssetId', reverse: 'reverseAssetId', detail: 'detailAssetId' }

async function handleQueueLocationImage(payload = {}) {
  requirePipeline()
  const { draft, locations } = getProjectState()
  const location = findLocation(locations, payload.location || payload.slug || payload.id)
  if (!location) throw new Error(`Location not found: "${payload.location || payload.slug || payload.id || ''}"`)
  const angle = normalizeText(payload.angle).toLowerCase() || 'hero'
  const angleField = LOCATION_ANGLES[angle]
  if (!angleField) throw new Error(`Invalid angle: "${payload.angle}". Allowed: ${Object.keys(LOCATION_ANGLES).join(', ')}`)
  const angleLabel = angle.charAt(0).toUpperCase() + angle.slice(1)
  const workflowId = normalizeText(payload.workflowId) || 'z-image-turbo'
  const prompt = normalizeText(payload.prompt) || buildShortFilmLocationPrompt(location, angleLabel, draft.creativeDirection)
  return callShortFilmHandler('queueLocationImage', {
    location,
    angleField,
    angleLabel,
    title: draft.title,
    workflowId,
    kind: 'standard',
    prompt,
  })
}

async function handleQueueVoices(payload = {}) {
  requirePipeline()
  const { draft, characters } = getProjectState()
  const dialogueLines = getDialogueLines()
  if (dialogueLines.length === 0) {
    throw new Error('No dialogue lines were parsed from the screenplay. Save a screenplay with character dialogue first.')
  }
  const voiceOverrides = payload.voiceOverrides && typeof payload.voiceOverrides === 'object' ? payload.voiceOverrides : {}
  for (const [dialogueId, voice] of Object.entries(voiceOverrides)) {
    assertVoicePreset(voice, `voiceOverrides["${dialogueId}"]`)
  }
  const dialogueIds = Array.isArray(payload.dialogueIds) && payload.dialogueIds.length > 0 ? payload.dialogueIds : null
  return callShortFilmHandler('queueVoices', {
    title: draft.title,
    voiceWorkflow: draft.voiceWorkflow,
    dialogueLines,
    characters,
    narratorVoice: draft.narratorVoice,
    dialogueIds,
    voiceOverrides,
    force: payload.force === true,
  })
}

function requireShotPlan(shotPlan) {
  if (!Array.isArray(shotPlan) || shotPlan.length === 0) {
    throw new Error('The shot plan is empty. Run short_film_build_shot_plan first.')
  }
}

async function handleQueueKeyframes(payload = {}) {
  requirePipeline()
  const { draft, characters, locations, shotPlan } = getProjectState()
  requireShotPlan(shotPlan)
  return callShortFilmHandler('queueKeyframes', {
    title: draft.title,
    keyframeWorkflow: draft.keyframeWorkflow,
    shotPlan,
    characters,
    locations,
    creativeDirection: draft.creativeDirection,
    resolution: getOutputResolution(draft),
    shotIds: Array.isArray(payload.shotIds) && payload.shotIds.length > 0 ? payload.shotIds : null,
    promptOverrides: payload.promptOverrides && typeof payload.promptOverrides === 'object' ? payload.promptOverrides : {},
    force: payload.force === true,
  })
}

async function handleQueueVideos(payload = {}) {
  requirePipeline()
  const { draft, characters, locations, shotPlan } = getProjectState()
  requireShotPlan(shotPlan)
  return callShortFilmHandler('queueVideos', {
    title: draft.title,
    shotPlan,
    dialogueLines: getDialogueLines(),
    characters,
    locations,
    creativeDirection: draft.creativeDirection,
    videoWorkflow: draft.videoWorkflow,
    resolution: resolveOutputResolution(
      draft.aspectRatio,
      getShortFilmVideoResolutionPreset(draft.videoWorkflow, draft.resolutionPreset)
    ),
    fps: draft.videoFps,
    shotIds: Array.isArray(payload.shotIds) ? payload.shotIds : [],
    promptOverrides: payload.promptOverrides && typeof payload.promptOverrides === 'object' ? payload.promptOverrides : {},
    force: payload.force === true,
  })
}

async function handleAssembleTimeline() {
  requirePipeline()
  const { draft, characters, shotPlan } = getProjectState()
  requireShotPlan(shotPlan)
  return callShortFilmHandler('assembleTimeline', {
    title: draft.title,
    shotPlan,
    characters,
    dialogueLines: getDialogueLines(),
    resolution: getOutputResolution(draft),
    fps: draft.videoFps,
  })
}

export async function runShortFilmDirectorTool(name, payload = {}) {
  switch (name) {
    case 'short_film_get_project':
      return handleGetProject()
    case 'short_film_get_screenplay':
      return handleGetScreenplay()
    case 'short_film_get_llm_brief':
      return handleGetLlmBrief()
    case 'short_film_get_production_status':
      return handleGetProductionStatus()
    case 'short_film_get_image':
      return handleGetImage(payload)
    case 'short_film_update_draft':
      return handleUpdateDraft(payload)
    case 'short_film_set_screenplay':
      return handleSetScreenplay(payload)
    case 'short_film_upsert_character':
      return handleUpsertCharacter(payload)
    case 'short_film_remove_character':
      return handleRemoveCharacter(payload)
    case 'short_film_upsert_location':
      return handleUpsertLocation(payload)
    case 'short_film_remove_location':
      return handleRemoveLocation(payload)
    case 'short_film_build_shot_plan':
      return handleBuildShotPlan(payload)
    case 'short_film_update_shot':
      return handleUpdateShot(payload)
    case 'short_film_queue_character_image':
      return handleQueueCharacterImage(payload)
    case 'short_film_queue_location_image':
      return handleQueueLocationImage(payload)
    case 'short_film_queue_voices':
      return handleQueueVoices(payload)
    case 'short_film_queue_keyframes':
      return handleQueueKeyframes(payload)
    case 'short_film_queue_videos':
      return handleQueueVideos(payload)
    case 'short_film_assemble_timeline':
      return handleAssembleTimeline()
    default:
      throw new Error(`Unknown short film director tool: ${name}`)
  }
}
