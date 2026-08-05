import {
  SHORT_FILM_DIALOGUE_MOUTH_GUIDANCE,
  buildShortFilmDialogueMotionPrompt,
} from '../config/shortFilmConfig'
import {
  SHORT_FILM_DEFAULT_LOCATIONS,
  normalizeShortFilmLocations,
} from '../stores/shortFilmStore'

/**
 * Pure planning helpers for the short-film pipeline: screenplay -> dialogue lines,
 * screenplay -> shot plan, LLM production brief, and LLM output parsing. No React
 * and no store writes — callable from the wizard UI and from agent surfaces alike.
 */

export function resolveOutputResolution(aspectRatio, resolutionPreset) {
  const is1080 = resolutionPreset === '1080p'
  if (aspectRatio === 'vertical_9x16') {
    return is1080 ? { width: 1080, height: 1920 } : { width: 720, height: 1280 }
  }
  if (aspectRatio === 'square_1x1') {
    return is1080 ? { width: 1080, height: 1080 } : { width: 720, height: 720 }
  }
  return is1080 ? { width: 1920, height: 1080 } : { width: 1280, height: 720 }
}

export function formatResolutionLabel(resolution) {
  if (!resolution) return ''
  return `${resolution.width}x${resolution.height}`
}

export function hasNoDialogueInstruction(screenplay = '') {
  const text = String(screenplay || '').toLowerCase()
  return /\b(?:absolutely\s+)?no\s+(?:spoken\s+)?dialogue\b/.test(text)
    || /\bwithout\s+(?:any\s+)?(?:spoken\s+)?dialogue\b/.test(text)
    || /\bno\s+spoken\s+lines?\b/.test(text)
    || /\bsilent\s+film\b/.test(text)
}

function compactShotText(value = '', maxLength = 900) {
  const text = String(value || '').replace(/\s+/g, ' ').trim()
  if (text.length <= maxLength) return text
  return `${text.slice(0, Math.max(0, maxLength - 1)).trim()}...`
}

function parseShotDuration(value = '', fallback = 5) {
  const match = String(value || '').match(/\b(?:duration|length)\s*:\s*(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|s)?\b/i)
  const parsed = match ? Number(match[1]) : Number(fallback)
  if (!Number.isFinite(parsed)) return fallback
  return Math.max(1, Math.min(30, Math.round(parsed)))
}

function inferShotType(title = '', body = '') {
  const text = `${title} ${body}`.toLowerCase()
  if (/\b(drone|aerial|establishing|wide|epic)\b/.test(text)) return 'wide'
  if (/\b(close-up|close up|portrait|detail)\b/.test(text)) return 'close-up'
  if (/\b(insert|details?)\b/.test(text)) return 'insert'
  if (/\b(cutaway|environment|waterfall|temple|bridge)\b/.test(text)) return 'cutaway'
  if (/\b(dance|celebration|children|running|action)\b/.test(text)) return 'action'
  return 'shot'
}

function parseExplicitShotList(screenplay, { locations = [] } = {}) {
  const lines = String(screenplay || '').split(/\r?\n/)
  const blocks = []
  let current = null

  for (const rawLine of lines) {
    const line = String(rawLine || '').trim()
    const headingMatch = line.match(/^SHOT\s+([0-9]+|[A-Z]+)\s*(?:[-:.)]|–|—)+\s*(.*?)\s*$/i)
    if (headingMatch) {
      if (current) blocks.push(current)
      current = {
        title: headingMatch[2] || `Shot ${blocks.length + 1}`,
        lines: [],
      }
      continue
    }
    if (current) current.lines.push(line)
  }
  if (current) blocks.push(current)

  if (blocks.length === 0) return null

  const primaryLocation = locations[0] || normalizeShortFilmLocations(SHORT_FILM_DEFAULT_LOCATIONS)[0]

  return blocks.map((block, index) => {
    const bodyLines = block.lines.map((line) => line.trim()).filter(Boolean)
    const bodyText = bodyLines.join(' ')
    const cameraLine = bodyLines.find((line) => /^(?:camera|camera movement)\s*:/i.test(line)) || ''
    const visualLines = bodyLines.filter((line) => !/^(?:camera|camera movement|duration|length)\s*:/i.test(line))
    const visualText = visualLines.join(' ')
    const title = compactShotText(block.title || `Shot ${index + 1}`, 120)
    const keyframe = compactShotText([title, visualText].filter(Boolean).join('. '))
    const motion = compactShotText([
      cameraLine.replace(/^(?:camera|camera movement)\s*:\s*/i, ''),
      visualText,
    ].filter(Boolean).join(' '))

    return {
      id: `shot-${String(index + 1).padStart(3, '0')}`,
      scene: 'Provided shot list',
      title,
      type: inferShotType(title, bodyText),
      locationSlug: primaryLocation.slug,
      characterSlug: '',
      dialogueId: '',
      keyframe: keyframe || `${title}, cinematic production still.`,
      motion: motion || `${title}, cinematic motion matching the provided shot list.`,
      duration: parseShotDuration(bodyText, 5),
    }
  })
}

// Narrator / voice-over speaker cues that are not tied to an on-screen character.
// e.g. "NARRATOR:", "VO:", "V.O.", "VOICE OVER:".
function isNarratorSpeaker(text = '') {
  const key = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return key === 'narrator' || key === 'vo' || key === 'voiceover' || key === 'voice over' || key === 'narration'
}

function makeNarrationLine(index, text) {
  return {
    id: `dialogue-${index + 1}`,
    speaker: 'Narrator',
    slug: 'narrator',
    text: String(text || '').trim(),
    isNarration: true,
  }
}

export function parseDialogueLines(screenplay, characters) {
  if (hasNoDialogueInstruction(screenplay)) return []

  const lines = String(screenplay || '').split(/\r?\n/)
  const characterByName = new Map()
  for (const character of characters) {
    characterByName.set(character.name.toLowerCase(), character)
    characterByName.set(character.slug.toLowerCase(), character)
  }

  const result = []
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index] || ''
    const colonMatch = raw.match(/^\s*([A-Za-z][A-Za-z0-9. _-]{1,32})\s*:\s*(.+?)\s*$/)
    if (colonMatch) {
      const speakerText = colonMatch[1].trim()
      if (isNarratorSpeaker(speakerText)) {
        result.push(makeNarrationLine(result.length, colonMatch[2].trim()))
        continue
      }
      const character = characterByName.get(speakerText.toLowerCase())
      if (!character) continue
      result.push({
        id: `dialogue-${result.length + 1}`,
        speaker: character.name,
        slug: character.slug,
        text: colonMatch[2].trim(),
        isNarration: false,
      })
      continue
    }

    const speakerLine = raw.trim()
    const speakerCandidate = speakerLine.replace(/:$/, '').trim()
    if (!speakerCandidate || speakerCandidate.length > 32 || speakerCandidate !== speakerCandidate.toUpperCase()) continue
    const narrator = isNarratorSpeaker(speakerCandidate)
    const possibleCharacter = narrator ? null : characterByName.get(speakerCandidate.toLowerCase())
    if (!narrator && !possibleCharacter) continue
    const dialogueParts = []
    for (let next = index + 1; next < lines.length; next += 1) {
      const text = lines[next].trim()
      if (!text) break
      if (text === text.toUpperCase() && text.length <= 32) break
      dialogueParts.push(text)
      index = next
    }
    if (dialogueParts.length > 0) {
      if (narrator) {
        result.push(makeNarrationLine(result.length, dialogueParts.join(' ')))
      } else {
        result.push({
          id: `dialogue-${result.length + 1}`,
          speaker: possibleCharacter.name,
          slug: possibleCharacter.slug,
          text: dialogueParts.join(' '),
          isNarration: false,
        })
      }
    }
  }
  return result
}

function matchLocationSlug(value, locations = []) {
  const raw = String(value || '').trim().toLowerCase()
  if (!raw || raw === 'none') return ''
  const bySlug = locations.find((loc) => String(loc.slug || '').toLowerCase() === raw)
  if (bySlug) return bySlug.slug
  const byName = locations.find((loc) => String(loc.name || '').toLowerCase() === raw)
  if (byName) return byName.slug
  const partial = locations.find((loc) => (
    (loc.slug && raw.includes(String(loc.slug).toLowerCase())) ||
    (loc.name && raw.includes(String(loc.name).toLowerCase()))
  ))
  return partial ? partial.slug : ''
}

function matchCharacterSlug(value, characters = []) {
  const raw = String(value || '').trim().toLowerCase()
  if (!raw || raw === 'none') return ''
  const tokens = raw.split(/[,;]+/).map((token) => token.trim()).filter(Boolean)
  for (const token of tokens) {
    const bySlug = characters.find((c) => String(c.slug || '').toLowerCase() === token)
    if (bySlug) return bySlug.slug
    const byName = characters.find((c) => String(c.name || '').toLowerCase() === token)
    if (byName) return byName.slug
  }
  const partial = characters.find((c) => (
    (c.slug && raw.includes(String(c.slug).toLowerCase())) ||
    (c.name && raw.includes(String(c.name).toLowerCase()))
  ))
  return partial ? partial.slug : ''
}

function matchDialogueId(value, dialogueLines = []) {
  const raw = String(value || '').trim()
  if (!raw || /^none$/i.test(raw)) return ''
  // Compare without quotes: the screenplay format quotes dialogue lines
  // (kai: "line") while Dialogue audio fields reference them unquoted.
  const normalizeForMatch = (text) => String(text || '')
    .replace(/["'“”‘’]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
  const lower = normalizeForMatch(raw)
  for (const line of dialogueLines) {
    const text = normalizeForMatch(line.text)
    if (text && (lower.includes(text) || text.includes(lower.replace(/^[a-z0-9_ -]{1,32}\s*[:\-]\s*/i, '')))) {
      return line.id
    }
  }
  const speakerMatch = raw.match(/^([A-Za-z0-9_ -]{1,32})\s*[:\-]/)
  if (speakerMatch) {
    const slug = speakerMatch[1].trim().toLowerCase()
    const bySpeaker = dialogueLines.find((line) => (
      String(line.slug || '').toLowerCase() === slug || String(line.speaker || '').toLowerCase() === slug
    ))
    if (bySpeaker) return bySpeaker.id
  }
  return ''
}

const STRUCTURED_FIELD_KEYS = {
  'length': 'length',
  'duration': 'length',
  'location': 'location',
  'characters visible': 'characters',
  'character visible': 'characters',
  'characters': 'characters',
  'dialogue audio': 'dialogue',
  'dialogue': 'dialogue',
  'shot type': 'shotType',
  'type': 'shotType',
  'keyframe prompt': 'keyframe',
  'keyframe': 'keyframe',
  'motion prompt': 'motion',
  'motion': 'motion',
  'camera': 'camera',
  'start estimate': 'start',
}

// Parse the rich "Scene N:" / "Shot N:" + Keyframe/Motion/Camera/Length/Location/
// Characters/Dialogue field format that buildLlmBrief asks the LLM to produce, so
// the AI's structured shot plan flows through instead of being discarded.
function parseStructuredShotList(screenplay, { locations = [], characters = [], dialogueLines = [] } = {}) {
  const lines = String(screenplay || '').split(/\r?\n/)
  const shots = []
  let currentScene = ''
  let current = null
  let activeField = ''

  const sceneHeading = /^\s*Scene\s+([0-9A-Za-z]+)\s*:\s*(.*)$/i
  const shotHeading = /^\s*Shot\s+([0-9A-Za-z]+)\s*:\s*(.*)$/i
  const fieldLine = /^\s*([A-Za-z][A-Za-z ]{1,24})\s*:\s*(.*)$/

  const pushCurrent = () => {
    if (current) shots.push(current)
    current = null
    activeField = ''
  }
  const sceneLabel = (match) => (match[2].trim() ? `Scene ${match[1]}: ${match[2].trim()}` : `Scene ${match[1]}`)

  for (const raw of lines) {
    const line = String(raw || '')
    const fieldMatch = line.match(fieldLine)
    const mapped = fieldMatch ? STRUCTURED_FIELD_KEYS[fieldMatch[1].trim().toLowerCase()] : null
    // Known field names win over headings: "Shot type: wide" would otherwise
    // match the "Shot N:" heading pattern and split off a phantom shot that
    // steals the real shot's keyframe/motion/camera fields.
    if (!mapped) {
      const shotMatch = line.match(shotHeading)
      if (shotMatch) {
        pushCurrent()
        current = { title: shotMatch[2].trim() || `Shot ${shots.length + 1}`, scene: currentScene, fields: {} }
        continue
      }
      const sceneMatch = line.match(sceneHeading)
      if (sceneMatch) {
        pushCurrent()
        currentScene = sceneLabel(sceneMatch)
        continue
      }
    }
    if (!current) continue
    if (mapped) {
      current.fields[mapped] = fieldMatch[2].trim()
      activeField = mapped
      continue
    }
    const trimmed = line.trim()
    if (activeField && trimmed) {
      current.fields[activeField] = `${current.fields[activeField] || ''} ${trimmed}`.trim()
    }
  }
  pushCurrent()

  if (shots.length === 0) return null

  const primaryLocation = locations[0] || normalizeShortFilmLocations(SHORT_FILM_DEFAULT_LOCATIONS)[0]
  return shots.map((shot, index) => {
    const f = shot.fields || {}
    const durationMatch = String(f.length || '').match(/(\d+(?:\.\d+)?)/)
    const duration = durationMatch ? Math.max(1, Math.min(30, Math.round(Number(durationMatch[1])))) : 5
    return {
      id: `shot-${String(index + 1).padStart(3, '0')}`,
      scene: shot.scene || 'Scene 1',
      title: compactShotText(shot.title || `Shot ${index + 1}`, 120),
      type: String(f.shotType || '').trim() || inferShotType(shot.title, `${f.keyframe || ''} ${f.motion || ''}`),
      locationSlug: matchLocationSlug(f.location, locations) || primaryLocation.slug,
      characterSlug: matchCharacterSlug(f.characters, characters),
      dialogueId: matchDialogueId(f.dialogue, dialogueLines),
      keyframe: compactShotText(f.keyframe || `${shot.title}, cinematic production still.`, 1200),
      motion: compactShotText(f.motion || `${shot.title}, cinematic motion.`),
      camera: compactShotText(f.camera || '', 300),
      duration,
    }
  })
}

export function createShotPlan({ screenplay, characters, locations, runtimeSeconds }) {
  const dialogueLines = parseDialogueLines(screenplay, characters)

  const structuredShotList = parseStructuredShotList(screenplay, { locations, characters, dialogueLines })
  if (Array.isArray(structuredShotList) && structuredShotList.length > 0) {
    return structuredShotList
  }

  const explicitShotList = parseExplicitShotList(screenplay, { locations })
  if (Array.isArray(explicitShotList) && explicitShotList.length > 0) {
    return explicitShotList
  }

  const primaryLocation = locations[0] || normalizeShortFilmLocations(SHORT_FILM_DEFAULT_LOCATIONS)[0]
  const hallwayLocation = locations[1] || primaryLocation
  const shots = [
    {
      id: 'shot-001',
      scene: 'Scene 1',
      title: 'Establish the room',
      type: 'wide',
      locationSlug: primaryLocation.slug,
      characterSlug: '',
      dialogueId: '',
      keyframe: `${primaryLocation.name}, wide establishing frame, practical light, clear geography, film still composition.`,
      motion: 'Slow push in from the doorway while the room tone and neon flicker establish the mood.',
      duration: 4,
    },
  ]

  dialogueLines.forEach((line, index) => {
    const startNumber = shots.length + 1
    const closeDuration = Math.max(3, Math.min(6, Math.round(Number(runtimeSeconds || 60) / Math.max(12, dialogueLines.length * 2))))
    shots.push({
      id: `shot-${String(startNumber).padStart(3, '0')}`,
      scene: 'Scene 1',
      title: `${line.speaker} dialogue`,
      type: index % 3 === 0 ? 'medium close-up' : 'close-up',
      locationSlug: primaryLocation.slug,
      characterSlug: line.slug,
      dialogueId: line.id,
      keyframe: `${line.speaker} in ${primaryLocation.name}, matching wardrobe and lighting, dialogue coverage, cinematic close framing.`,
      motion: buildShortFilmDialogueMotionPrompt(line.speaker),
      duration: closeDuration,
    })
    if (index % 2 === 0) {
      const reactionCharacter = characters.find((character) => character.slug !== line.slug) || characters[0]
      shots.push({
        id: `shot-${String(startNumber + 1).padStart(3, '0')}`,
        scene: 'Scene 1',
        title: `${reactionCharacter?.name || 'Character'} reaction`,
        type: 'reaction',
        locationSlug: primaryLocation.slug,
        characterSlug: reactionCharacter?.slug || '',
        dialogueId: '',
        keyframe: `${reactionCharacter?.name || 'Character'} listening inside ${primaryLocation.name}, same lighting, restrained reaction shot.`,
        motion: 'Hold on a quiet reaction while the other character finishes speaking off screen.',
        duration: 3,
      })
    }
  })

  shots.push({
    id: `shot-${String(shots.length + 1).padStart(3, '0')}`,
    scene: 'Scene 1',
    title: 'Exterior pressure release',
    type: 'cutaway',
    locationSlug: hallwayLocation.slug,
    characterSlug: '',
    dialogueId: '',
    keyframe: `${hallwayLocation.name}, empty space, wet surfaces, practical neon color, suspenseful negative space.`,
    motion: 'A slow drift across the empty location, letting the atmosphere carry the transition into the next beat.',
    duration: 4,
  })

  return shots
}

export function buildLlmBrief({ draft, characters, locations }) {
  const castLines = characters.map((character) => (
    `  - ${character.slug}: ${character.name} (${character.role}). Visual: ${character.visualNotes || 'No notes yet.'} Voice: ${character.voiceNotes || character.voicePreset || 'Use a natural voice.'}`
  ))
  const locationLines = locations.map((location) => (
    `  - ${location.slug}: ${location.name}. ${location.description || 'No description yet.'}`
  ))

  const runtimeSeconds = Number(draft.runtimeSeconds) || 60
  const approxShots = Math.max(6, Math.min(30, Math.round(runtimeSeconds / 5)))

  return `You are the writer-director and cinematographer of a short film for Velorn. Think like a filmmaker planning a real shoot: story first, then deliberate coverage — not a list of pretty images.

Return a production-ready short film script and shot plan that can be parsed into dialogue audio, keyframes, videos, and an editor timeline.

Project title: ${draft.title}
Target runtime: about ${draft.runtimeSeconds}s
Output: ${draft.aspectRatio.replace('landscape_', '').replace('vertical_', '').replace('square_', '')}, ${draft.resolutionPreset}, ${draft.videoFps}fps

Premise:
${draft.premise}

Creative direction (the film's visual bible — every keyframe must obey it):
${draft.creativeDirection}

Cast slugs:
${castLines.join('\n')}

Allowed location slugs:
${locationLines.join('\n')}

STORY (write it like a director):
1. Structure the runtime like a real short film: a striking opening image that poses a question, rising tension, one clear turn or reveal near the end, and a closing image that answers or echoes the opening one.
2. Every shot must earn its place — it advances the story, raises tension, or lands a reveal. Cut anything that is only decoration.
3. Dialogue is short, speakable, and driven by subtext: characters want something from each other and rarely say it directly. No exposition dumps.
4. The script is the source of truth. Put story, tone, wardrobe, location, lighting, continuity, dialogue, and camera intent directly into the script and shot plan.

COVERAGE (plan shots like an editor will cut them):
5. Establish geography with a wide early, then move progressively closer as tension rises. Save the tightest close-up for the turn or reveal.
6. Vary shot size and angle between consecutive shots — never repeat the same setup twice in a row.
7. For conversations, plan shot/reverse-shot with consistent eyelines: one character looks screen-left, the other screen-right, and they keep those directions for the whole scene.
8. Include reaction shots, inserts of story-critical objects, and atmospheric cutaways so the edit has coverage and breathing room.
9. Motivate every camera move with emotion: a slow push-in for dread or realization, a static locked frame for unease, handheld only if the moment is chaotic. Never move the camera just to move it.
10. Do not include transitions unless the story explicitly needs one.

AI GENERATION RULES (each shot is generated independently — this is critical):
11. Every Keyframe prompt must be fully self-contained. The image model sees ONLY that one prompt — no memory of other shots. Never write "same as before", "the same room", or a bare pronoun. Name the character and location and restate their look every time.
12. Continuity comes from repetition: reuse the exact same wardrobe, hair, lighting, and palette wording in every keyframe prompt that shares a character or location (copy-paste the descriptors verbatim).
13. Write each Keyframe prompt like a cinematographer describing one frozen frame: subject caught mid-beat with a specific expression and body position, framing (shot size, lens focal length, camera height), composition (foreground/midground/background, where the subject sits in frame, negative space), light sources with direction and quality, color palette, and mood.
14. Each Motion prompt is ONE clear camera move plus ONE clear subject action that fits inside the shot length. No teleporting, no new characters entering, no location changes mid-shot.
15. Keep generated video shots between 2 and 8 seconds, and make the Length values add up to roughly ${runtimeSeconds}s total (about ${approxShots} shots).
16. Every shot must include: Scene, Shot title, Start estimate, Length, Location slug, Characters visible, Dialogue audio if any, Shot type, Keyframe prompt, Motion prompt, and Camera.
17. Use only the character slugs and location slugs listed above unless a new one is absolutely required. Dialogue must clearly identify the speaking character.
18. For any shot with Dialogue audio, the Motion prompt must explicitly request readable speech motion: ${SHORT_FILM_DIALOGUE_MOUTH_GUIDANCE} Do not use vague phrases like "subtle facial motion" for speaking shots.

Required format:

Scene 1: [scene title]
Location: [location_slug]

Action:
[short screenplay action]

Dialogue:
[character_slug]: "[line]"

Shot 1: [shot title]
Start estimate: 0:00
Length: 4
Location: [location_slug]
Characters visible: [character_slug, character_slug, or none]
Dialogue audio: [character_slug line text, or none]
Shot type: [wide | close-up | two-shot | reaction | insert | cutaway]
Keyframe prompt: [self-contained cinematographer's description of the single opening frame: named character mid-beat with expression and body position, named location, exact wardrobe wording, framing and lens, composition with fore/mid/background, light sources and direction, palette, mood]
Motion prompt: [for dialogue shots, clear visible mouth opening and lip/jaw/cheek movement synced to the words; for non-dialogue shots, one camera move plus one subject action, blocking, atmosphere]
Camera: [lens focal length, camera height, support (locked-off / dolly / handheld), and the single motivated movement, e.g. "35mm at chest height, slow dolly push-in"]

(Continue until the short film is covered.)`
}

export function cleanGeneratedScript(text) {
  if (!text) return ''
  return String(text)
    .replace(/^\s*```(?:[a-z]+)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim()
}

export function parseSuggestedStoryJson(text) {
  if (!text) return null
  const cleaned = String(text)
    .replace(/^\s*```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/, '')
    .trim()
  try {
    const parsed = JSON.parse(cleaned)
    if (parsed && typeof parsed === 'object') {
      return {
        title: String(parsed.title || '').trim(),
        premise: String(parsed.premise || '').trim(),
        creativeDirection: String(parsed.creativeDirection || '').trim(),
        characters: Array.isArray(parsed.characters) ? parsed.characters : [],
        locations: Array.isArray(parsed.locations) ? parsed.locations : [],
      }
    }
  } catch (error) {
    console.error('Failed to parse story suggestion JSON:', error, 'Raw text:', text)
    const match = cleaned.match(/\{[\s\S]*\}/)
    if (match) {
      try {
        const parsed = JSON.parse(match[0])
        return {
          title: String(parsed.title || '').trim(),
          premise: String(parsed.premise || '').trim(),
          creativeDirection: String(parsed.creativeDirection || '').trim(),
          characters: Array.isArray(parsed.characters) ? parsed.characters : [],
          locations: Array.isArray(parsed.locations) ? parsed.locations : [],
        }
      } catch (_) {}
    }
  }
  return null
}
