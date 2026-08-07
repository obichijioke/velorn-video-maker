export const ELEVENLABS_TTS_WORKFLOW_ID = 'elevenlabs-tts'
export const SHORT_FILM_VIDEO_WORKFLOW_ID = 'ltx23-i2v'
export const SHORT_FILM_DIALOGUE_VIDEO_WORKFLOW_ID = 'short-film-dialogue-ltx23-ia2v'
export const CUSTOM_SHORT_FILM_KEYFRAME_WORKFLOW_ID = 'custom-short-film-keyframe'
export const CUSTOM_SHORT_FILM_VIDEO_WORKFLOW_ID = 'custom-short-film-video'

// Metadata tag stamped on every clip the short-film assembler adds to a timeline.
// Used to remove a previous assembly's clips before re-assembling so the button
// is idempotent (mirrors AD_TIMELINE_ASSEMBLY_MODE / MUSIC_VIDEO_TIMELINE_ASSEMBLY_MODE).
export const SHORT_FILM_TIMELINE_ASSEMBLY_MODE = 'short-film-easy-mode'

export const SHORT_FILM_PICTURE_TRACK_NAME = 'SF - Picture'
export const SHORT_FILM_NARRATION_TRACK_NAME = 'SF - Narration'
export const SHORT_FILM_SFX_TRACK_NAME = 'SF - Room Tone / SFX'

// Per-character voice-over track name, e.g. "SF - VO James".
export function getShortFilmVoTrackName(speakerName = 'Voice') {
  const name = String(speakerName || 'Voice').replace(/\s+/g, ' ').trim() || 'Voice'
  return `SF - VO ${name}`
}

export const SHORT_FILM_KEYFRAME_WORKFLOW_OPTIONS = Object.freeze([
  {
    id: 'image-edit',
    label: 'Qwen Image Edit',
    runtimeLabel: 'Local',
    description: 'Fully local keyframes. Uses the best character or location reference image as the edit source.',
  },
  {
    id: 'nano-banana-2',
    label: 'Nano Banana 2',
    runtimeLabel: 'Cloud',
    description: 'Cloud keyframes. Can generate from the shot prompt and optional character/location references.',
  },
  {
    id: 'seedream-5-lite-image-edit',
    label: 'Seedream 5.0 Lite',
    runtimeLabel: 'Cloud',
    description: 'Lower-cost cloud keyframes. Uses character/location references when a shot has them and renders from the prompt alone when it does not.',
  },
  {
    id: 'grok-text-to-image',
    label: 'Grok Imagine',
    runtimeLabel: 'Cloud',
    description: 'Cheapest cloud keyframes. Switches to Grok Image Edit on shots with character/location references and stays text-to-image on shots without.',
  },
  {
    id: 'grok-image-quality',
    label: 'Grok Imagine Quality',
    runtimeLabel: 'Cloud',
    description: 'Same Grok routing on the higher-fidelity quality model. Costs more credits per keyframe.',
  },
  {
    id: 'z-image-turbo',
    label: 'Z Image Turbo',
    runtimeLabel: 'Local',
    description: 'Local text-to-image using Z Image Turbo. Does not require reference images.',
  },
  {
    id: CUSTOM_SHORT_FILM_KEYFRAME_WORKFLOW_ID,
    label: 'Custom Workflow',
    runtimeLabel: 'Advanced',
    description: 'Use your own ComfyUI keyframe workflow as long as it keeps the Velorn input/output endpoints. Uses the best character or location reference as the input image.',
  },
])

// Silent (non-dialogue) shots can render on either engine. Dialogue shots
// always use SHORT_FILM_DIALOGUE_VIDEO_WORKFLOW_ID (LTX 2.3 + Audio) because
// WAN has no audio conditioning for lip-sync.
export const SHORT_FILM_VIDEO_WORKFLOW_OPTIONS = Object.freeze([
  {
    id: SHORT_FILM_VIDEO_WORKFLOW_ID,
    label: 'LTX 2.3',
    runtimeLabel: 'Local',
    description: 'Default. Fast image-to-video from each keyframe; dialogue shots switch to LTX 2.3 + Audio for lip-sync.',
  },
  {
    id: 'wan22-i2v',
    label: 'WAN 2.2',
    runtimeLabel: 'Local',
    description: 'Alternate animation pass with strong physical motion. Renders at 720p; dialogue shots still use LTX 2.3 + Audio.',
  },
  {
    id: CUSTOM_SHORT_FILM_VIDEO_WORKFLOW_ID,
    label: 'Custom Workflow',
    runtimeLabel: 'Advanced',
    description: 'Use your own ComfyUI video workflow as long as it keeps the Velorn input/output endpoints. Dialogue shots still use LTX 2.3 + Audio.',
  },
])

export function getShortFilmVideoResolutionPreset(videoWorkflow, resolutionPreset) {
  // WAN 2.2 tops out at 720p (mirrors the music video mode's fallback).
  if (String(videoWorkflow || '').trim() === 'wan22-i2v') return '720p'
  return resolutionPreset
}

export const SHORT_FILM_VIDEO_RESOLUTION_OPTIONS = Object.freeze([
  { id: '720p', label: '720p' },
  { id: '1080p', label: '1080p' },
])

export const SHORT_FILM_DIALOGUE_MOUTH_GUIDANCE = [
  'The speaking character keeps their mouth clearly visible and starts talking immediately.',
  'Their mouth opens enough to read the words, with lips, jaw, cheeks, and chin visibly shaping each syllable in sync with the dialogue.',
  'Avoid closed-mouth mumbling, tiny lip motion, or overly subtle facial movement while keeping the acting natural and believable.',
].join(' ')

export function buildShortFilmDialogueMotionPrompt(speaker = 'The character') {
  const name = String(speaker || 'The character').trim() || 'The character'
  return `${name} speaks the line with clear mouth-opening performance: lips, jaw, cheeks, and chin visibly shape the words in sync with the dialogue, not tiny or closed-mouth mumbling. Hold continuity with the previous shot.`
}

export function strengthenShortFilmDialogueMotionPrompt(motion = '') {
  const text = String(motion || '').trim()
  if (!text) return SHORT_FILM_DIALOGUE_MOUTH_GUIDANCE
  return text
    .replace(/performs the line naturally/gi, 'speaks the line with clearly visible mouth movement')
    .replace(/subtle facial motion/gi, 'clear mouth-opening speech movement')
    .replace(/subtle facial performance/gi, 'clear speech-shaped facial performance')
}

export function buildShortFilmVideoPrompt({
  title = 'Short Film',
  shot = null,
  character = null,
  location = null,
  dialogue = null,
  usesAudio = false,
  creativeDirection = '',
} = {}) {
  const cameraText = String(shot?.camera || '').trim()
  const lookText = String(creativeDirection || '').trim()
  if (usesAudio) {
    const visual = [
      shot?.type ? `${shot.type} of ${character?.name || 'the speaking character'}` : `Shot of ${character?.name || 'the speaking character'}`,
      location?.name ? `inside ${location.name}` : '',
      location?.description || '',
      character?.visualNotes || '',
      shot?.keyframe || '',
      cameraText ? `Camera: ${cameraText}` : '',
      lookText ? `Film look: ${lookText}` : '',
      SHORT_FILM_DIALOGUE_MOUTH_GUIDANCE,
      strengthenShortFilmDialogueMotionPrompt(shot?.motion || ''),
    ].map((part) => String(part || '').trim()).filter(Boolean).join(', ')
    const sounds = [
      character?.voiceNotes || '',
      'Speaker is close to camera with a natural conversational tone.',
      location?.name ? `Quiet ${location.name} ambience.` : 'Quiet room ambience.',
    ].map((part) => String(part || '').trim()).filter(Boolean).join(' ')
    return [
      `[VISUAL]: ${visual}`,
      '',
      `[SPEECH]: ${character?.name ? `${character.name} says exactly: ` : ''}"${dialogue?.text || ''}"`,
      '',
      `[SOUNDS]: ${sounds}`,
    ].join('\n')
  }

  const parts = [
    `A cinematic live-action shot from the short film "${title}", directed with intent.`,
    `Action and performance: ${shot?.motion || 'Subtle, natural character motion that holds the emotion of the opening frame.'}`,
    cameraText ? `Camera: ${cameraText}` : 'Camera: one motivated, restrained camera move — no whip pans, no drifting aimlessly.',
    shot?.type ? `Shot size: ${shot.type}.` : '',
    location?.name ? `Location continuity: ${location.name}. ${location.description || ''}` : '',
    character?.name ? `Character continuity: ${character.name} keeps the exact same face, wardrobe, and styling throughout. ${character.visualNotes || ''}` : '',
    dialogue?.text ? `The character is mid-conversation performing this line (audio is added separately): "${dialogue.text}". Their face and body act the line believably.` : '',
    lookText ? `Film look and tone: ${lookText}` : '',
    'Stay grounded in the first frame: same lighting, same palette, same geography. Motion is naturalistic and filmic, like a shot from a well-directed drama — one clear beat, no rushed action.',
    'Avoid subtitles, captions, text overlays, watermarks, logo marks, heavy morphing, jump cuts, or changing the character identity.',
  ]
  return parts.map((part) => String(part || '').trim()).filter(Boolean).join('\n')
}

export function buildShortFilmCharacterPrompt({ name, role, visualNotes } = {}, creativeDirection = '') {
  const lookText = String(creativeDirection || '').trim()
  const parts = [
    `A cinematic character reference portrait of ${name || 'the character'}, a film production still used to lock this character's identity for every shot of a short film.`,
    role ? `Role in the story: ${role}.` : '',
    visualNotes ? `Appearance and wardrobe: ${visualNotes}` : '',
    lookText ? `Film look and tone: ${lookText}` : '',
    'Framed like an 85mm portrait: chest-up, shallow depth of field, motivated key light with soft fill, true-to-life skin texture and fabric detail, filmic color grade.',
    'Background belongs to the film\'s world but stays soft and uncluttered. Restrained, in-character expression, eyes toward camera.',
    'No text, captions, watermarks, logo overlays, or grid splits.'
  ]
  return parts.map((part) => String(part || '').trim()).filter(Boolean).join('\n')
}

export function buildShortFilmStorySuggestPrompt(topic = '') {
  const seedText = String(topic || '').trim()
  return `You are an acclaimed writer-director developing a short film concept based on the theme or topic: "${seedText || 'a surprising suspenseful drama or sci-fi vignette'}".

Think like a filmmaker, not a copywriter:
- The premise must contain a real dramatic engine: a protagonist who wants something, an obstacle, and one sharp turn or reveal that a 1-3 minute film can land. Avoid vague mood pieces.
- The concept must be shootable with 2 characters and 2 locations at most, with most of the story in one location. Intimacy beats spectacle.
- creativeDirection is the film's visual bible: name the genre and tone, a specific cohesive color palette (2-3 named colors), the dominant light sources (practical lamps, neon, window light, etc.), the camera philosophy (e.g. locked-off and patient, or handheld and nervous), and one recurring visual motif.
- Characters must contrast visually and vocally. visualNotes must be concrete and repeatable in every shot: age, build, hair, one signature wardrobe item with its exact color and texture. No abstractions like "mysterious aura".
- Locations must be described the way a production designer would dress them: the light sources, 2-3 signature props, surface textures, atmosphere, and how the palette shows up there.

You MUST respond with a single JSON object. Do not include any chat prefix or suffix. Return only a code block with JSON matching this structure:
{
  "title": "[Title of the film]",
  "premise": "[A short one-sentence premise]",
  "creativeDirection": "[Genre and tone, cohesive 2-3 color palette, dominant light sources, camera philosophy, and one recurring visual motif]",
  "characters": [
    {
      "name": "[First Character Name]",
      "slug": "[lowercase_slug_1]",
      "role": "Lead",
      "visualNotes": "[Wardrobe, age, expression, styling details]",
      "voiceNotes": "[Voice characteristics]"
    },
    {
      "name": "[Second Character Name]",
      "slug": "[lowercase_slug_2]",
      "role": "Co-lead",
      "visualNotes": "[Wardrobe, age, expression, styling details]",
      "voiceNotes": "[Voice characteristics]"
    }
  ],
  "locations": [
    {
      "name": "[First Location Name]",
      "slug": "[location_slug_1]",
      "description": "[Atmosphere, lighting details, props]"
    },
    {
      "name": "[Second Location Name]",
      "slug": "[location_slug_2]",
      "description": "[Atmosphere, lighting details, props]"
    }
  ]
}
Ensure characters have roles and descriptive visualNotes. Ensure locations have descriptive details. Output ONLY valid JSON.`
}

export function buildShortFilmLocationPrompt(location, angleLabel = 'Hero', creativeDirection = '') {
  const lookText = String(creativeDirection || '').trim()
  const parts = [
    `A cinematic establishing still of the location: ${location.name}. This frame defines the location's look for every shot of a short film.`,
    location.description ? `Setting details: ${location.description}` : '',
    `Camera angle / framing: ${angleLabel} angle view, composed with clear foreground, midground, and background depth.`,
    lookText ? `Film look and tone: ${lookText}` : '',
    'Motivated practical lighting with believable shadows and falloff, atmospheric depth where fitting (haze, rain, dust, window light), rich surface texture, filmic color grade.',
    'No people, no characters, empty environment, clean scene.',
    'No text, captions, watermarks, logo overlays, or grid splits.'
  ]
  return parts.map((part) => String(part || '').trim()).filter(Boolean).join('\n')
}


