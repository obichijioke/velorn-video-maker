import { create } from 'zustand'
import {
  SHORT_FILM_KEYFRAME_WORKFLOW_OPTIONS,
  SHORT_FILM_VIDEO_RESOLUTION_OPTIONS,
  SHORT_FILM_VIDEO_WORKFLOW_ID,
  SHORT_FILM_VIDEO_WORKFLOW_OPTIONS,
} from '../config/shortFilmConfig'

/**
 * Store for the short-film easy-mode project: the draft (story settings, screenplay,
 * output settings), cast, locations, and shot plan. This is the single source of
 * truth shared by the ShortFilmEasyMode wizard and agent surfaces — read it outside
 * React with `useShortFilmStore.getState()`.
 *
 * State is persisted to localStorage per project scope. Call `setScope()` whenever
 * the active project changes; it re-hydrates the store from that project's draft.
 */

const DRAFT_STORAGE_KEY = 'comfystudio-short-film-easy-mode-draft-v1'

// Scope the draft per project so short films don't leak across projects. Falls back
// to the legacy global key when no scope is provided (keeps older drafts loadable).
export function getShortFilmDraftStorageKey(scope = '') {
  const normalized = String(scope || '').trim()
  return normalized ? `${DRAFT_STORAGE_KEY}::${normalized}` : DRAFT_STORAGE_KEY
}

export const SHORT_FILM_STEPS = [
  { id: 'story', label: 'Story', number: '1' },
  { id: 'characters', label: 'Characters', number: '2' },
  { id: 'locations', label: 'Locations', number: '3' },
  { id: 'script', label: 'Script', number: '4' },
  { id: 'voices', label: 'Voices', number: '5' },
  { id: 'shotPlan', label: 'Shot Plan', number: '6' },
  { id: 'keyframes', label: 'Keyframes', number: '7' },
  { id: 'videos', label: 'Videos', number: '8' },
  { id: 'assemble', label: 'Assemble', number: '9' },
]

export const SHORT_FILM_ASPECT_RATIO_OPTIONS = [
  { id: 'landscape_16x9', label: '16:9', helper: 'Traditional short film frame.' },
  { id: 'vertical_9x16', label: '9:16', helper: 'Vertical social short.' },
  { id: 'square_1x1', label: '1:1', helper: 'Square social frame.' },
]

export const SHORT_FILM_FPS_OPTIONS = [24, 25, 30]

export const SHORT_FILM_VOICE_WORKFLOW_OPTIONS = [
  {
    id: 'text_to_speech',
    label: 'Text to Speech',
    helper: 'One character line at a time with a locked voice profile.',
  },
  {
    id: 'text_to_dialogue',
    label: 'Text to Dialogue',
    helper: 'Multi-character scene dialogue from one screenplay section.',
  },
  {
    id: 'speech_to_speech',
    label: 'Speech to Speech',
    helper: 'Use a guide performance and convert it into the cast voice.',
  },
]

export const SHORT_FILM_ELEVENLABS_VOICE_OPTIONS = [
  'Jessica (female, american)',
  'Laura (female, american)',
  'Sarah (female, american)',
  'River (non-binary, american)',
  'Roger (male, american)',
  'Callum (male, american)',
  'Eric (male, american)',
  'Liam (male, american)',
  'George (male, british)',
  'Charlie (male, australian)',
]

const DEFAULT_SCREENPLAY = `INT. ROADSIDE MOTEL ROOM - NIGHT

James stands beside a buzzing neon window, holding a room key that is not his.

JAMES:
This is not the room I paid for.

MARA:
Nobody pays for the room they actually get.

The bathroom light flickers. Something knocks once from inside the wall.

JAMES:
Did you hear that?

MARA:
I was hoping you would pretend you did not.`

export const SHORT_FILM_DEFAULT_DRAFT = Object.freeze({
  step: 'story',
  title: 'Room 12',
  premise: 'Two strangers realize they have been checked into the same motel room, but the room remembers one of them.',
  creativeDirection: 'Grounded supernatural thriller, one motel location, tense but slightly funny, practical lighting, no glossy sci-fi.',
  runtimeSeconds: 60,
  aspectRatio: 'landscape_16x9',
  resolutionPreset: '720p',
  videoFps: 24,
  screenplay: DEFAULT_SCREENPLAY,
  voiceWorkflow: 'text_to_speech',
  keyframeWorkflow: 'nano-banana-2',
  videoWorkflow: SHORT_FILM_VIDEO_WORKFLOW_ID,
  narratorVoice: 'George (male, british)',
})

export const SHORT_FILM_DEFAULT_CHARACTERS = Object.freeze([
  {
    id: 'character-james',
    slug: 'james',
    name: 'James',
    role: 'Lead',
    visualNotes: 'Early 30s, tired denim jacket, anxious but trying to stay composed.',
    referenceAssetId: '',
    voicePreset: 'Roger (male, american)',
    voiceNotes: 'American male, grounded, dry, tense but not theatrical.',
  },
  {
    id: 'character-mara',
    slug: 'mara',
    name: 'Mara',
    role: 'Co-lead',
    visualNotes: 'Late 20s, black raincoat, calm expression, knows more than she says.',
    referenceAssetId: '',
    voicePreset: 'Laura (female, american)',
    voiceNotes: 'American female, quiet confidence, subtle menace, natural pace.',
  },
])

export const SHORT_FILM_DEFAULT_LOCATIONS = Object.freeze([
  {
    id: 'location-room-12',
    slug: 'room_12',
    name: 'Room 12',
    description: 'Small roadside motel room with amber table lamp, rain on the window, old floral bedspread, buzzing bathroom light.',
    heroAssetId: '',
    wideAssetId: '',
    reverseAssetId: '',
    detailAssetId: '',
  },
  {
    id: 'location-hallway',
    slug: 'second_floor_hallway',
    name: 'Second floor hallway',
    description: 'Narrow exterior motel walkway, blue neon spill, wet concrete, numbered doors receding into darkness.',
    heroAssetId: '',
    wideAssetId: '',
    reverseAssetId: '',
    detailAssetId: '',
  },
])

function normalizeOption(value, options, fallback) {
  const normalized = String(value || '').trim()
  return options.some((option) => option?.id === normalized) ? normalized : fallback
}

function normalizeNumber(value, allowedValues, fallback) {
  const parsed = Number(value)
  return allowedValues.includes(parsed) ? parsed : fallback
}

function normalizeStep(stepId) {
  return SHORT_FILM_STEPS.some((step) => step.id === stepId) ? stepId : SHORT_FILM_DEFAULT_DRAFT.step
}

function normalizeText(value, fallback = '') {
  const text = String(value || '').trim()
  return text || fallback
}

export function normalizeShortFilmCharacters(value) {
  const source = Array.isArray(value) && value.length > 0 ? value : SHORT_FILM_DEFAULT_CHARACTERS
  return source.map((entry, index) => ({
    id: String(entry?.id || `character-${Date.now()}-${index}`),
    slug: normalizeText(entry?.slug, `character_${index + 1}`).toLowerCase().replace(/[^a-z0-9_]+/g, '_'),
    name: normalizeText(entry?.name, `Character ${index + 1}`),
    role: normalizeText(entry?.role, 'Character'),
    visualNotes: String(entry?.visualNotes || ''),
    referenceAssetId: String(entry?.referenceAssetId || ''),
    voicePreset: normalizeText(entry?.voicePreset, 'Roger (male, american)'),
    voiceNotes: String(entry?.voiceNotes || ''),
  }))
}

export function normalizeShortFilmLocations(value) {
  const source = Array.isArray(value) && value.length > 0 ? value : SHORT_FILM_DEFAULT_LOCATIONS
  return source.map((entry, index) => ({
    id: String(entry?.id || `location-${Date.now()}-${index}`),
    slug: normalizeText(entry?.slug, `location_${index + 1}`).toLowerCase().replace(/[^a-z0-9_]+/g, '_'),
    name: normalizeText(entry?.name, `Location ${index + 1}`),
    description: String(entry?.description || ''),
    heroAssetId: String(entry?.heroAssetId || ''),
    wideAssetId: String(entry?.wideAssetId || ''),
    reverseAssetId: String(entry?.reverseAssetId || ''),
    detailAssetId: String(entry?.detailAssetId || ''),
  }))
}

export function normalizeShortFilmDraft(rawDraft = {}) {
  const raw = rawDraft && typeof rawDraft === 'object' ? rawDraft : {}
  return {
    step: normalizeStep(raw.step),
    title: normalizeText(raw.title, SHORT_FILM_DEFAULT_DRAFT.title),
    premise: normalizeText(raw.premise, SHORT_FILM_DEFAULT_DRAFT.premise),
    creativeDirection: normalizeText(raw.creativeDirection, SHORT_FILM_DEFAULT_DRAFT.creativeDirection),
    runtimeSeconds: Math.max(15, Math.min(600, Number(raw.runtimeSeconds) || SHORT_FILM_DEFAULT_DRAFT.runtimeSeconds)),
    aspectRatio: normalizeOption(raw.aspectRatio, SHORT_FILM_ASPECT_RATIO_OPTIONS, SHORT_FILM_DEFAULT_DRAFT.aspectRatio),
    resolutionPreset: normalizeOption(raw.resolutionPreset, SHORT_FILM_VIDEO_RESOLUTION_OPTIONS, SHORT_FILM_DEFAULT_DRAFT.resolutionPreset),
    videoFps: normalizeNumber(raw.videoFps, SHORT_FILM_FPS_OPTIONS, SHORT_FILM_DEFAULT_DRAFT.videoFps),
    screenplay: String(raw.screenplay || SHORT_FILM_DEFAULT_DRAFT.screenplay),
    voiceWorkflow: normalizeOption(raw.voiceWorkflow, SHORT_FILM_VOICE_WORKFLOW_OPTIONS, SHORT_FILM_DEFAULT_DRAFT.voiceWorkflow),
    keyframeWorkflow: normalizeOption(raw.keyframeWorkflow, SHORT_FILM_KEYFRAME_WORKFLOW_OPTIONS, SHORT_FILM_DEFAULT_DRAFT.keyframeWorkflow),
    videoWorkflow: normalizeOption(raw.videoWorkflow, SHORT_FILM_VIDEO_WORKFLOW_OPTIONS, SHORT_FILM_DEFAULT_DRAFT.videoWorkflow),
    narratorVoice: normalizeText(raw.narratorVoice, SHORT_FILM_DEFAULT_DRAFT.narratorVoice),
  }
}

export function loadShortFilmDraft(storageKey = DRAFT_STORAGE_KEY) {
  if (typeof localStorage === 'undefined') {
    return {
      draft: SHORT_FILM_DEFAULT_DRAFT,
      characters: normalizeShortFilmCharacters(SHORT_FILM_DEFAULT_CHARACTERS),
      locations: normalizeShortFilmLocations(SHORT_FILM_DEFAULT_LOCATIONS),
      shotPlan: [],
    }
  }
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey || DRAFT_STORAGE_KEY) || '{}')
    return {
      draft: normalizeShortFilmDraft(parsed.draft || parsed),
      characters: normalizeShortFilmCharacters(parsed.characters),
      locations: normalizeShortFilmLocations(parsed.locations),
      shotPlan: Array.isArray(parsed.shotPlan) ? parsed.shotPlan : [],
    }
  } catch (_) {
    return {
      draft: SHORT_FILM_DEFAULT_DRAFT,
      characters: normalizeShortFilmCharacters(SHORT_FILM_DEFAULT_CHARACTERS),
      locations: normalizeShortFilmLocations(SHORT_FILM_DEFAULT_LOCATIONS),
      shotPlan: [],
    }
  }
}

function resolveNextValue(valueOrUpdater, previous) {
  return typeof valueOrUpdater === 'function' ? valueOrUpdater(previous) : valueOrUpdater
}

export const useShortFilmStore = create((set, get) => {
  const persist = () => {
    const { scope, draft, characters, locations, shotPlan } = get()
    // scope === null means no project has hydrated the store yet; never persist
    // over a saved draft before hydration.
    if (scope === null || typeof localStorage === 'undefined') return
    try {
      localStorage.setItem(getShortFilmDraftStorageKey(scope), JSON.stringify({
        draft,
        characters,
        locations,
        shotPlan,
      }))
    } catch (_) {}
  }
  const commit = (patch) => {
    set(patch)
    persist()
  }

  return {
    scope: null,
    draft: SHORT_FILM_DEFAULT_DRAFT,
    characters: normalizeShortFilmCharacters(SHORT_FILM_DEFAULT_CHARACTERS),
    locations: normalizeShortFilmLocations(SHORT_FILM_DEFAULT_LOCATIONS),
    shotPlan: [],

    setScope: (scope) => {
      const normalized = String(scope || '').trim()
      if (get().scope === normalized) return
      set({ scope: normalized, ...loadShortFilmDraft(getShortFilmDraftStorageKey(normalized)) })
    },

    updateDraft: (patch) => commit({ draft: { ...get().draft, ...patch } }),

    setCharacters: (next) => commit({ characters: resolveNextValue(next, get().characters) }),
    updateCharacter: (id, patch) => commit({
      characters: get().characters.map((character) => (
        character.id === id ? { ...character, ...patch } : character
      )),
    }),
    addCharacter: () => {
      const prev = get().characters
      commit({
        characters: [
          ...prev,
          {
            id: `character-${Date.now()}`,
            slug: `character_${prev.length + 1}`,
            name: `Character ${prev.length + 1}`,
            role: 'Supporting',
            visualNotes: '',
            referenceAssetId: '',
            voicePreset: 'Roger (male, american)',
            voiceNotes: '',
          },
        ],
      })
    },
    removeCharacter: (id) => {
      const prev = get().characters
      if (prev.length <= 1) return
      commit({ characters: prev.filter((character) => character.id !== id) })
    },

    setLocations: (next) => commit({ locations: resolveNextValue(next, get().locations) }),
    updateLocation: (id, patch) => commit({
      locations: get().locations.map((location) => (
        location.id === id ? { ...location, ...patch } : location
      )),
    }),
    addLocation: () => {
      const prev = get().locations
      commit({
        locations: [
          ...prev,
          {
            id: `location-${Date.now()}`,
            slug: `location_${prev.length + 1}`,
            name: `Location ${prev.length + 1}`,
            description: '',
            heroAssetId: '',
            wideAssetId: '',
            reverseAssetId: '',
            detailAssetId: '',
          },
        ],
      })
    },
    removeLocation: (id) => {
      const prev = get().locations
      if (prev.length <= 1) return
      commit({ locations: prev.filter((location) => location.id !== id) })
    },

    setShotPlan: (next) => commit({ shotPlan: resolveNextValue(next, get().shotPlan) }),
    updateShotPlanShot: (shotId, patch) => {
      const normalizedShotId = String(shotId || '')
      if (!normalizedShotId) return
      commit({
        shotPlan: get().shotPlan.map((shot) => (
          shot.id === normalizedShotId ? { ...shot, ...patch } : shot
        )),
      })
    },
    clearShotPlan: () => commit({ shotPlan: [] }),
  }
})

export default useShortFilmStore
