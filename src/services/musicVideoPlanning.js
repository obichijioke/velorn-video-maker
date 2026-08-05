// Music-video planning, prompt building, and lyric-timing helpers,
// extracted from GenerateWorkspace.jsx (pure functions and constants only).
import { clampMusicVideoShotLength, computeCoverageGaps, detectTimedLyricsFormat, estimateLyricLineStartSeconds, findLyricLineIndex, findTimedLyricLineByText, formatSecondsAsMMSS, getMusicVideoShotTypeOption, MUSIC_VIDEO_CAST_ROLE_OPTIONS, MUSIC_VIDEO_SHOT_DEFAULTS, parseLyricLines, parseLyricsWithTags, parseTimedLyrics, parseTimeSpecToSeconds, resolveCastMembersFromNameList, resolveMusicVideoShotTypeFromText, splitCastNameList } from '../config/musicVideoShotConfig'
import useProjectStore from '../stores/projectStore'
import { extractVisualStyleNotes } from '../utils/musicVisualStyle'
import { parseStructuredDirectorScript } from '../utils/yoloPlanning'
import { formatCaptionCuesAsSrt } from './captionComfyTranscription'

/**
 * Compose the motion/video prompt that gets written into the LTX 2.3
 * audio-conditioned workflow (node 1624). Built from the script's Motion
 * prompt + shot-type suffix + concept/style continuity lines + an optional
 * lyric cue for vocal-aligned shots (so the encoder has the line the singer
 * is mouthing without making b-roll look like lip-sync coverage).
 */
export function composeMusicShotVideoPrompt({
  motionPromptRaw = '',
  shotTypeOption = null,
  lyricMoment = '',
  concept = '',
  styleNotes = '',
  cameraDirection = '',
}) {
  const shouldUseLyricCue = Boolean(shotTypeOption?.needsVocalAlignment)
  const lyricCue = shouldUseLyricCue ? String(lyricMoment || '')
    .replace(/["'\u2018\u2019\u201C\u201D]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240) : ''
  const motion = String(motionPromptRaw || '').trim()
  const conceptLine = String(concept || '').trim()
  // Music-audio vocabulary never reaches generation prompts (issue #91):
  // "rap, 90 BPM, male vocal" in a motion prompt invents rapper/DJ visuals
  // in b-roll. The director-LLM brief still receives the raw field.
  const styleLine = extractVisualStyleNotes(styleNotes)
  const cameraLine = String(cameraDirection || '').trim()
  const shotSuffix = String(shotTypeOption?.promptSuffix || '').trim()

  const parts = [
    motion,
    cameraLine ? `Camera: ${cameraLine}.` : '',
    shotSuffix,
    lyricCue ? `The artist visibly sings this exact lyric phrase: "${lyricCue}".` : '',
    conceptLine ? `Concept: ${conceptLine}.` : '',
    styleLine ? `Style: ${styleLine}.` : '',
  ].filter(Boolean)
  return parts.join(' ')
}

export function buildMusicVideoNegativePrompt(baseNegativePrompt = '', shotType = '') {
  return String(baseNegativePrompt || '').trim()
}

/**
 * Compose the reference-image prompt used by the storyboard pass to generate
 * the per-shot keyframe still. Built from the script's Keyframe prompt plus
 * shot-type-specific framing cues (close / wide / b-roll).
 *
 * This is the prompt the stills workflow (nano-banana-2 / Qwen image edit)
 * renders against; the artist reference image (if set) anchors identity.
 */
export function composeMusicShotReferencePrompt({
  keyframePromptRaw = '',
  shotTypeOption = null,
  concept = '',
  styleNotes = '',
  cameraDirection = '',
}) {
  const keyframe = String(keyframePromptRaw || '').trim()
  const conceptLine = String(concept || '').trim()
  // Same guard as the motion composer: only VISUAL style survives into the
  // still-image prompt (issue #91).
  const styleLine = extractVisualStyleNotes(styleNotes)
  const cameraLine = String(cameraDirection || '').trim()
  const shotFocus = shotTypeOption?.id === 'b_roll'
    ? 'Environment-focused cinematic cutaway.'
    : shotTypeOption?.id === 'performance_wide'
      ? 'Artist visible in a wider framing, natural body posture, readable expression.'
      : 'Artist visible with a readable face, natural performance posture.'
  const continuityFocus = shotTypeOption?.id === 'b_roll'
    ? 'Use cohesive environment, lighting, art direction, and key props.'
    : 'Maintain consistent subject identity and wardrobe across the video.'
  const renderRule = shotTypeOption?.id === 'b_roll'
    ? 'Create one full-frame cinematic still with one uninterrupted camera view.'
    : 'Render one cinematic keyframe still, no collage, no split screen, no multiple panels.'

  const parts = [
    keyframe,
    cameraLine ? `${shotTypeOption?.id === 'b_roll' ? 'Viewpoint' : 'Camera setup'}: ${cameraLine}.` : '',
    shotFocus,
    conceptLine ? `Concept: ${conceptLine}.` : '',
    styleLine ? `Style: ${styleLine}.` : '',
    renderRule,
    continuityFocus,
  ].filter(Boolean)
  return parts.join(' ')
}

/**
 * Build a music-video plan from a director-format script (ad-style grammar
 * extended with `Lyric moment:`, `Length:`, `Artist:`, and `Start at:`).
 *
 * audioStart resolution (Phase 8 — SRT-first):
 *   1. Performance lip-sync shots with a timed `Lyric moment:` use SRT/LRC
 *      timing, even if the LLM also wrote a conflicting `Start at:`.
 *   2. `Start at:` on the shot — parsed via parseTimeSpecToSeconds.
 *   3. `Lyric moment:` fuzzy-matched against the parsed SRT/LRC (if the
 *      single `lyrics` field happens to be in a timed format).
 *   4. `Lyric moment:` fuzzy-matched against plain lyrics + linear estimate
 *      (path when the `lyrics` field is plain text).
 *   5. Cumulative sum of prior shot lengths (the old behavior).
 *
 * The chosen path is recorded on the shot as `audioStartSource` so the
 * inspector / validation layer can surface it and coverage checks can tell
 * pinned vs. inferred placements apart.
 *
 * Input shape:
 *   { script, lyrics, concept, styleNotes, targetDuration,
 *     songDurationSeconds, cast }
 *
 * The `lyrics` field is a single blob that the planner auto-detects as
 * plain text, SRT, or LRC via detectTimedLyricsFormat. When timed, tiers 2
 * (SRT fuzzy) + validation cross-check run; when plain, tier 3 (legacy
 * linear estimate) + [Name] tag resolution run. There is no separate SRT
 * input — the Option A merge in Phase 8 collapsed the two.
 *
 * Output:
 *   { scenes, warnings } — scenes matches flattenYoloPlanVariants' expected
 *   shape; warnings is a flat list of { kind, message, ... } entries.
 */
export function buildMusicVideoPlanFromScript(options = {}) {
  const {
    script = '',
    lyrics = '',
    concept = '',
    styleNotes = '',
    targetDuration = 30,
    songDurationSeconds = 0,
    cast = [],
  } = options

  // Warnings accumulator lives at the top of the function so every tier —
  // lyric parsing, artist resolution, and the tail-end coverage/overlap/
  // drift checks — can push into it without order dependency.
  const warnings = []

  const parsed = parseStructuredDirectorScript(script, {
    // Music plan flattens each parsed shot to 1 angle × 1 take. The shared
    // pipeline requires takesPerAngle, so we hardcode 1 here to match the
    // yoloActive*PerScene overrides in music mode.
    takesPerAngle: 1,
    targetDurationSeconds: targetDuration,
    variationSeed: 0,
    styleNotes: '',
    minShotDurationSeconds: MUSIC_VIDEO_SHOT_DEFAULTS.minShotLengthSeconds,
    maxShotDurationSeconds: MUSIC_VIDEO_SHOT_DEFAULTS.maxShotLengthSeconds,
  })
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return { scenes: [], warnings }
  }

  // Detect format on the single lyrics blob. 'srt' / 'lrc' route into the
  // timed path; 'unknown' / 'empty' route into the plain-lyrics path.
  const lyricsFormat = detectTimedLyricsFormat(lyrics)
  const lyricsIsTimed = lyricsFormat === 'srt' || lyricsFormat === 'lrc'

  // Timed-lyric parse (only when the format actually looks timed — otherwise
  // parseTimedLyrics returns no lines and we skip the tier-2 fuzzy path).
  const parsedTimed = lyricsIsTimed ? parseTimedLyrics(lyrics) : { lines: [], error: null }
  const timedLyricLines = Array.isArray(parsedTimed.lines) ? parsedTimed.lines : []
  const hasTimedLyrics = timedLyricLines.length > 0
  if (parsedTimed.error) {
    warnings.push({
      shotIndex: 0,
      shotLabel: '',
      kind: 'srt-parse-error',
      raw: lyricsFormat,
      message: `Lyrics Timing: ${parsedTimed.error}`,
    })
  }

  // Plain-lyrics parse: only meaningful when the paste isn't a timed file.
  // When the blob is SRT/LRC, skipping this saves us a weird secondary tag
  // parse against something shaped wrong.
  const taggedLyricLines = lyricsIsTimed ? [] : parseLyricsWithTags(lyrics)
  const lyricLineTexts = taggedLyricLines.map((entry) => entry.text)
  const lyricLinesLegacy = lyricsIsTimed ? [] : parseLyricLines(lyrics)
  // Prefer the tagged parse's line list when we got a tag structure out, but
  // fall back to the legacy cleaner if the user wrote plain lyrics with no
  // brackets at all (behaves identically in that case).
  const effectiveLyricLines = lyricLineTexts.length > 0 ? lyricLineTexts : lyricLinesLegacy

  const safeCast = Array.isArray(cast) ? cast.filter((c) => c?.assetId) : []
  const defaultCastMember = safeCast[0] || null
  const safeTargetDuration = Math.max(10, Number(targetDuration) || 30)
  const safeSongDuration = Math.max(0, Number(songDurationSeconds) || 0)
  const result = []
  const coverageRanges = [] // [{ start, end, shotIndex, label, source }]
  let runningAudioStart = 0
  let flatShotIndex = 0

  for (const scene of parsed) {
    for (const scriptShot of scene?.shots || []) {
      flatShotIndex += 1

      const shotTypeId = resolveMusicVideoShotTypeFromText(scriptShot.shotType) || 'performance'
      const shotTypeOption = getMusicVideoShotTypeOption(shotTypeId)
      const { length: clampedLength } = clampMusicVideoShotLength(scriptShot.durationSeconds)
      const coverageType = String(scriptShot.coverageType || scene?.coverageType || '').trim()
      const coverageLabel = String(scriptShot.coverageLabel || scene?.coverageLabel || '').trim()
      const coverageKey = coverageLabel || coverageType || 'primary'

      const lyricMomentHint = String(scriptShot.lyricMoment || '').trim()
      const startAtRaw = String(scriptShot.startAtRaw || '').trim()
      const isVocalAlignedShot = Boolean(shotTypeOption?.needsVocalAlignment)
      const isEnvironmentOrDetailCoverage = coverageType === 'environmental_broll' || coverageType === 'detail_broll'
      const effectiveLyricMomentHint = isVocalAlignedShot ? lyricMomentHint : ''
      if (lyricMomentHint && !isVocalAlignedShot) {
        warnings.push({
          shotIndex: flatShotIndex,
          shotLabel: scriptShot.label || `Shot ${flatShotIndex}`,
          kind: 'broll-lyric-moment-ignored',
          raw: lyricMomentHint,
          message: `Shot ${flatShotIndex}${scriptShot.label ? ` (${scriptShot.label})` : ''}: Lyric moment was ignored because b-roll/cutaway shots must not lip-sync.`,
          severity: 'info',
        })
      }

      // Tier 1 — explicit `Start at:` from the script (Phase 8).
      const explicitStart = startAtRaw ? parseTimeSpecToSeconds(startAtRaw) : null
      if (startAtRaw && explicitStart === null) {
        warnings.push({
          shotIndex: flatShotIndex,
          shotLabel: scriptShot.label || `Shot ${flatShotIndex}`,
          kind: 'unparseable-start-at',
          raw: startAtRaw,
          message: `Shot ${flatShotIndex}${scriptShot.label ? ` (${scriptShot.label})` : ''}: "Start at: ${startAtRaw}" is not a recognizable time (expected e.g. 0:15, 15s, or 00:00:15,500).`,
        })
      }

      // Tier 2 — fuzzy-match the Lyric moment against parsed SRT/LRC.
      const timedMatch = effectiveLyricMomentHint && hasTimedLyrics
        ? findTimedLyricLineByText(effectiveLyricMomentHint, timedLyricLines)
        : null

      // Tier 3 — legacy linear estimate based on plain lyric line index.
      const lineIdx = effectiveLyricMomentHint && effectiveLyricLines.length > 0
        ? findLyricLineIndex(effectiveLyricMomentHint, effectiveLyricLines)
        : -1

      let audioStart
      let audioStartSource
      const hasTimedMatch = timedMatch && typeof timedMatch.startSec === 'number'
      if (isVocalAlignedShot && hasTimedMatch) {
        audioStart = timedMatch.startSec
        audioStartSource = 'srt-fuzzy'
        if (explicitStart !== null) {
          const drift = Math.abs(explicitStart - timedMatch.startSec)
          if (drift >= 0.5) {
            audioStartSource = 'srt-fuzzy-overrode-start-at'
            warnings.push({
              shotIndex: flatShotIndex,
              shotLabel: scriptShot.label || `Shot ${flatShotIndex}`,
              kind: 'performance-start-at-overridden',
              raw: startAtRaw,
              message: `Shot ${flatShotIndex}${scriptShot.label ? ` (${scriptShot.label})` : ''}: performance lip-sync uses SRT timing (${formatSecondsAsMMSS(timedMatch.startSec)}) instead of Start at (${formatSecondsAsMMSS(explicitStart)}) for "${lyricMomentHint}".`,
              severity: 'info',
            })
          }
        }
      } else if (explicitStart !== null) {
        audioStart = explicitStart
        audioStartSource = 'start-at'
      } else if (hasTimedMatch) {
        audioStart = timedMatch.startSec
        audioStartSource = 'srt-fuzzy'
      } else if (lineIdx >= 0) {
        audioStart = estimateLyricLineStartSeconds(lineIdx, effectiveLyricLines.length, safeTargetDuration)
        audioStartSource = 'lyric-linear'
      } else {
        audioStart = runningAudioStart
        audioStartSource = 'continue'
      }

      // Artist resolution priority:
      //   1. Per-shot `Artist:` override from the script
      //   2. The `[Name]` tag on the matched lyric line (if any)
      //   3. The first cast member ("default lead"), if a cast exists
      //   4. No reference (model improvises)
      //
      // We short-circuit as soon as a non-empty resolution is produced, so
      // an explicit `Artist: jane` wins even if the lyric tag says [Rose].
      let resolvedMembers = []
      let resolvedSource = ''
      const artistOverrideRaw = String(scriptShot.artistRaw || '').trim()
      if (artistOverrideRaw && isEnvironmentOrDetailCoverage) {
        warnings.push({
          shotIndex: flatShotIndex,
          shotLabel: scriptShot.label || `Shot ${flatShotIndex}`,
          kind: 'artist-ignored-for-non-character-broll',
          raw: artistOverrideRaw,
          message: `Shot ${flatShotIndex}${scriptShot.label ? ` (${scriptShot.label})` : ''}: Artist was ignored because environmental/detail b-roll should not attach a performer reference.`,
          severity: 'info',
        })
      } else if (artistOverrideRaw) {
        const names = splitCastNameList(artistOverrideRaw)
        const { members, unresolved } = resolveCastMembersFromNameList(names, safeCast)
        if (members.length > 0) {
          resolvedMembers = members
          resolvedSource = 'script-override'
        }
        for (const name of unresolved) {
          warnings.push({
            shotIndex: flatShotIndex,
            shotLabel: scriptShot.label || `Shot ${flatShotIndex}`,
            kind: 'unresolved-artist-override',
            raw: name,
            message: `Shot ${flatShotIndex}${scriptShot.label ? ` (${scriptShot.label})` : ''}: "Artist: ${name}" did not match any cast member.`,
          })
        }
      }
      if (resolvedMembers.length === 0 && !isEnvironmentOrDetailCoverage && lineIdx >= 0) {
        const tags = taggedLyricLines[lineIdx]?.tags || []
        if (tags.length > 0) {
          const { members, unresolved } = resolveCastMembersFromNameList(tags, safeCast)
          if (members.length > 0) {
            resolvedMembers = members
            resolvedSource = 'lyric-tag'
          }
          for (const name of unresolved) {
            warnings.push({
              shotIndex: flatShotIndex,
              shotLabel: scriptShot.label || `Shot ${flatShotIndex}`,
              kind: 'unresolved-lyric-tag',
              raw: name,
              message: `Shot ${flatShotIndex}: lyric tag "[${name}]" did not match any cast member.`,
            })
          }
        }
      }
      if (resolvedMembers.length === 0 && isVocalAlignedShot && defaultCastMember) {
        resolvedMembers = [defaultCastMember]
        resolvedSource = 'default-cast'
      }
      // The queue code currently supports up to two reference-image slots
      // (referenceAssetId1 / referenceAssetId2). If the user specified three+
      // (e.g. Artist: all with a 4-piece band), we keep slots 1–2 and warn.
      if (resolvedMembers.length > 2) {
        const dropped = resolvedMembers.slice(2).map((m) => m?.label || m?.slug).filter(Boolean)
        warnings.push({
          shotIndex: flatShotIndex,
          shotLabel: scriptShot.label || `Shot ${flatShotIndex}`,
          kind: 'too-many-artists',
          raw: dropped.join(', '),
          message: `Shot ${flatShotIndex}: ${resolvedMembers.length} cast members resolved, but only two reference slots are available (${dropped.join(', ')} were dropped).`,
        })
      }
      const slot1 = resolvedMembers[0]?.assetId || null
      const slot2 = resolvedMembers[1]?.assetId || null

      const videoPrompt = composeMusicShotVideoPrompt({
        motionPromptRaw: scriptShot.motionPromptRaw || scriptShot.videoBeat,
        shotTypeOption,
        lyricMoment: effectiveLyricMomentHint,
        concept,
        styleNotes,
        cameraDirection: scriptShot.cameraDirection,
      })
      const referencePrompt = composeMusicShotReferencePrompt({
        keyframePromptRaw: scriptShot.keyframePromptRaw || scriptShot.imageBeat,
        shotTypeOption,
        concept,
        styleNotes,
        cameraDirection: scriptShot.cameraDirection,
      })

      // Each script shot becomes its own scene with exactly one shot, because
      // the shared storyboard/video pipeline flattens scene → shot → angle
      // and music videos don't use the scene grouping beyond display labels.
      const sceneIdStr = `M${flatShotIndex}`
      const shotIdStr = `${sceneIdStr}_SH1`

      result.push({
        id: sceneIdStr,
        index: flatShotIndex,
        label: scriptShot.label || scene?.label || '',
        coverageType,
        coverageLabel,
        coverageSectionIndex: Number(scene?.coverageSectionIndex || scriptShot?.coverageSectionIndex) || null,
        coverageSectionLabel: String(scene?.coverageSectionLabel || scriptShot?.coverageSectionLabel || '').trim(),
        shots: [{
          id: shotIdStr,
          index: 1,
          // Legacy pipeline fields so flattenYoloPlanVariants + the shared
          // queue code consume this without branching on music vs ad.
          beat: videoPrompt,
          imageBeat: referencePrompt,
          videoBeat: videoPrompt,
          shotType: '',
          cameraDirection: String(scriptShot.cameraDirection || ''),
          durationSeconds: Number(clampedLength.toFixed(2)),
          takesPerAngle: 1,
          angles: ['Medium shot'],
          cameraPresetId: 'auto',
          // Music-video-specific payload consumed by modifyMusicVideoShotWorkflow.
          musicShotType: shotTypeId,
          coverageType,
          coverageLabel,
          coverageSectionIndex: Number(scriptShot?.coverageSectionIndex || scene?.coverageSectionIndex) || null,
          coverageSectionLabel: String(scriptShot?.coverageSectionLabel || scene?.coverageSectionLabel || '').trim(),
          audioStart: Number(Number(audioStart).toFixed(2)),
          length: Number(clampedLength.toFixed(2)),
          shotPrompt: videoPrompt,
          referenceImagePrompt: referencePrompt,
          // Resolved per-shot artist references. queueYoloStoryboardVariants
          // reads these (in music mode) to fill referenceAssetId1/2 before
          // falling back to the default single-artist field.
          resolvedArtistAssetIds: [slot1, slot2].filter(Boolean),
          resolvedArtistSource: resolvedSource,
          resolvedArtistLabels: resolvedMembers.slice(0, 2).map((m) => m?.label || m?.slug || ''),
          // Phase 8 timing diagnostics — surfaced in the shot inspector and
          // consumed by the validation/coverage passes below.
          audioStartSource,
          scriptStartAtRaw: startAtRaw,
          srtMatchedLineIndex: timedMatch ? timedMatch.index : -1,
          // Diagnostic / editable metadata so future UI can show the raw
          // script fields back to the user without reparsing.
          scriptShotLabel: scriptShot.label || '',
          scriptLyricMoment: lyricMomentHint,
          scriptLyricLineIndex: lineIdx,
          scriptArtistRaw: artistOverrideRaw,
        }],
      })

      coverageRanges.push({
        shotIndex: flatShotIndex,
        label: scriptShot.label || `Shot ${flatShotIndex}`,
        start: Number(audioStart),
        end: Number(audioStart) + clampedLength,
        source: audioStartSource,
        lyricMoment: lyricMomentHint,
        srtMatch: timedMatch || null,
        coverageKey,
        coverageType,
        coverageLabel,
      })

      // Advance the cumulative cursor from wherever this shot actually lands
      // so unhinted shots that follow will continue from here (not from some
      // stale previous value). This matters most for mixed scripts that
      // interleave pinned and continue-from-previous shots.
      runningAudioStart = Number(audioStart) + clampedLength
    }
  }

  // ============ Phase 8c — validation pass =============================
  //
  // All three checks push into the same `warnings` array with distinct
  // `kind` values so the UI can group or filter later. They're intentionally
  // non-fatal: a bad coverage ratio still lets the user click Build / Run,
  // because sometimes "leave gaps on purpose" (e.g. instrumental breaks) is
  // what the user wants.

  // 1) Coverage / gap summary — only meaningful once we know the song length.
  const coverageGroups = new Map()
  for (const range of coverageRanges) {
    const key = String(range.coverageKey || 'primary')
    if (!coverageGroups.has(key)) {
      coverageGroups.set(key, {
        key,
        label: String(range.coverageLabel || range.coverageType || '').trim(),
        ranges: [],
      })
    }
    coverageGroups.get(key).ranges.push(range)
  }

  if (safeSongDuration > 0 && coverageGroups.size > 1) {
    for (const group of coverageGroups.values()) {
      const gaps = computeCoverageGaps(
        group.ranges.map((r) => ({ start: r.start, end: r.end })),
        safeSongDuration,
        0.75
      )
      const coveredSeconds = group.ranges.reduce(
        (acc, r) => acc + Math.max(0, Math.min(r.end, safeSongDuration) - Math.max(0, r.start)),
        0
      )
      const coveragePct = Math.round((coveredSeconds / safeSongDuration) * 100)
      const labelPrefix = group.label ? `${group.label}: ` : ''
      warnings.push({
        shotIndex: 0,
        shotLabel: group.label,
        kind: 'coverage-summary',
        raw: '',
        message: `${labelPrefix}Plan covers ${formatSecondsAsMMSS(coveredSeconds)} of your ${formatSecondsAsMMSS(safeSongDuration)} song (${coveragePct}%).${
          gaps.length > 0
            ? ` Gaps: ${gaps.map((g) => `${formatSecondsAsMMSS(g.start)}-${formatSecondsAsMMSS(g.end)}`).join(', ')}.`
            : ' No gaps.'
        }`,
        severity: gaps.length === 0 ? 'info' : coveragePct >= 90 ? 'info' : 'warning',
        gaps,
        coveredSeconds,
        songDuration: safeSongDuration,
        coveragePct,
        coverageKey: group.key,
        coverageLabel: group.label,
      })
    }
  }

  if (safeSongDuration > 0 && coverageRanges.length > 0 && coverageGroups.size <= 1) {
    const gaps = computeCoverageGaps(
      coverageRanges.map((r) => ({ start: r.start, end: r.end })),
      safeSongDuration,
      0.75 // ignore gaps shorter than 0.75s — noise
    )
    const coveredSeconds = coverageRanges.reduce(
      (acc, r) => acc + Math.max(0, Math.min(r.end, safeSongDuration) - Math.max(0, r.start)),
      0
    )
    const coveragePct = Math.round((coveredSeconds / safeSongDuration) * 100)
    warnings.push({
      shotIndex: 0,
      shotLabel: '',
      kind: 'coverage-summary',
      raw: '',
      message: `Plan covers ${formatSecondsAsMMSS(coveredSeconds)} of your ${formatSecondsAsMMSS(safeSongDuration)} song (${coveragePct}%).${
        gaps.length > 0
          ? ` Gaps: ${gaps.map((g) => `${formatSecondsAsMMSS(g.start)}–${formatSecondsAsMMSS(g.end)}`).join(', ')}.`
          : ' No gaps.'
      }`,
      severity: gaps.length === 0 ? 'info' : coveragePct >= 90 ? 'info' : 'warning',
      gaps,
      coveredSeconds,
      songDuration: safeSongDuration,
      coveragePct,
    })
  }

  // 2) Lyric-moment cross-check — for each shot that has BOTH a Start at:
  //    and a Lyric moment that matched a timed line, we can compare them.
  //    Drift above 1s is suspicious; drift above 2.5s almost always means
  //    the LLM got the timing wrong.
  for (const range of coverageRanges) {
    if (range.source !== 'start-at') continue
    if (!range.lyricMoment || !range.srtMatch) continue
    const drift = Math.abs(range.start - range.srtMatch.startSec)
    if (drift >= 1.0) {
      warnings.push({
        shotIndex: range.shotIndex,
        shotLabel: range.label,
        kind: 'lyric-timing-drift',
        raw: '',
        message: `Shot ${range.shotIndex}: Start at (${formatSecondsAsMMSS(range.start)}) disagrees with SRT timing for "${range.lyricMoment}" (${formatSecondsAsMMSS(range.srtMatch.startSec)}) by ${drift.toFixed(1)}s.`,
        severity: drift >= 2.5 ? 'warning' : 'info',
      })
    }
  }

  // 3) Overlap detector — any two shots whose [start, end] intervals
  //    intersect. Adjacent ranges that only touch (a.end === b.start) are
  //    fine. We compare every pair so the warning list stays informative
  //    even when three+ shots stack up.
  for (const group of coverageGroups.values()) {
    const sortedRanges = [...group.ranges].sort((a, b) => a.start - b.start)
    for (let i = 0; i < sortedRanges.length - 1; i += 1) {
      const a = sortedRanges[i]
      const b = sortedRanges[i + 1]
      if (b.start < a.end - 0.01) {
        const overlap = Math.min(a.end, b.end) - b.start
        const labelPrefix = group.label ? `${group.label}: ` : ''
        warnings.push({
          shotIndex: b.shotIndex,
          shotLabel: b.label,
          kind: 'shot-overlap',
          raw: '',
          message: `${labelPrefix}Shot ${b.shotIndex} (${formatSecondsAsMMSS(b.start)}) overlaps Shot ${a.shotIndex} (ends ${formatSecondsAsMMSS(a.end)}) by ${overlap.toFixed(1)}s.`,
          severity: 'warning',
          coverageKey: group.key,
          coverageLabel: group.label,
        })
      }
    }
  }

  return { scenes: result, warnings }
}

/**
 * Short display badge for a pass type. Used on alt-script tabs so the user
 * can tell "alt performance" from "environmental b-roll" at a glance.
 */
export function getMusicVideoPassBadge(passType) {
  switch (passType) {
    case 'alt_performance':     return 'ALT'
    case 'environmental_broll': return 'ENV'
    case 'detail_broll':        return 'DET'
    default:                    return '??'
  }
}

/**
 * Human-readable name for a pass type, used in tooltips and header labels.
 */
export function getMusicVideoPassDisplayName(passType) {
  switch (passType) {
    case 'alt_performance':     return 'Alt Performance'
    case 'environmental_broll': return 'Environmental B-roll'
    case 'detail_broll':        return 'Detail B-roll'
    default:                    return 'Alt Pass'
  }
}

export const MUSIC_VIDEO_TIMELINE_ASSEMBLY_MODE = 'music-video-easy-mode'
export const AD_TIMELINE_ASSEMBLY_MODE = 'ad-easy-mode'

export function getAdVideoVariantWorkflowKey(variantKey, workflowId) {
  const key = String(variantKey || '').trim()
  const workflow = String(workflowId || '').trim()
  return key && workflow ? `${key}::${workflow}` : ''
}

export function getMusicVideoVariantWorkflowKey(variantKey, workflowId) {
  const key = String(variantKey || '').trim()
  const workflow = String(workflowId || '').trim()
  return key && workflow ? `${key}::${workflow}` : ''
}

export function buildGeneratedEditTimelineName(prefix, detail = '') {
  const safePrefix = String(prefix || 'Generated Edit').replace(/\s+/g, ' ').trim()
  const safeDetail = String(detail || '')
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const name = safeDetail ? `${safePrefix} - ${safeDetail}` : safePrefix
  return name.slice(0, 80)
}

export async function ensureGeneratedEditTimeline({ name, width, height, fps, color = null } = {}) {
  const projectState = useProjectStore.getState()
  if (!projectState.currentProject) {
    return { ok: false, message: 'Open or create a project before assembling an edit timeline.' }
  }

  const timelineName = buildGeneratedEditTimelineName(name || 'Generated Edit')
  const timelines = projectState.currentProject.timelines || []
  let timeline = timelines.find((candidate) => candidate?.name === timelineName) || null
  if (!timeline) {
    timeline = projectState.createTimeline({
      name: timelineName,
      width: Number(width) || null,
      height: Number(height) || null,
      fps: Number(fps) || null,
      color,
    })
  }
  if (!timeline?.id) {
    return { ok: false, message: `Could not create timeline "${timelineName}".` }
  }

  const freshProjectState = useProjectStore.getState()
  if (freshProjectState.currentTimelineId !== timeline.id) {
    const switched = await freshProjectState.switchTimeline(timeline.id)
    if (!switched) {
      return { ok: false, message: `Could not switch to timeline "${timelineName}".` }
    }
  }

  return { ok: true, timeline, timelineName }
}

export function normalizeMusicVideoCoverageTrackKey(value = '') {
  const text = String(value || '').trim().toLowerCase()
  return text
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    || 'main-sequence'
}

export function getMusicVideoTimelineCoverageLabel(coverage = {}, fallback = '') {
  const explicitLabel = String(coverage?.label || '').trim()
  if (explicitLabel) return explicitLabel
  const type = String(coverage?.type || fallback || '').trim()
  switch (type) {
    case 'main_sequence': return 'Main sequence'
    case 'performance_pass': return 'Performance pass'
    case 'story_broll': return 'Story b-roll'
    case 'environmental_broll': return 'Environmental b-roll'
    case 'detail_broll': return 'Detail inserts'
    default:
      return String(fallback || type || 'Main sequence')
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (char) => char.toUpperCase())
  }
}

export function getMusicVideoTimelineTrackName(coverage = {}, fallback = '') {
  return `MV - ${getMusicVideoTimelineCoverageLabel(coverage, fallback)}`
}

export function hasMusicVideoCoverageSectionHeaders(script = '') {
  return /(?:^|\n)\s*(?:coverage|pass)\s+\d+\s*[:\-]/i.test(String(script || ''))
}

/**
 * Derive a sensible default label for a newly-created alt script slot.
 *
 * For alt_performance we fold in the user's variant descriptor so the tab
 * reads as "Alt: Volvo night" instead of generic "Alt Performance". For the
 * b-roll passes we number duplicates so "Env", "Env #2", "Env #3" can coexist
 * — useful when you want to experiment with different environmental angles.
 */
export function deriveAltScriptLabel(passType, variantDescriptor, existingScripts) {
  const trimmedVariant = String(variantDescriptor || '').trim()

  if (passType === 'alt_performance') {
    if (trimmedVariant) {
      // Clip to a tab-friendly length, trimming on a word boundary when we can.
      const maxLen = 32
      let clipped = trimmedVariant.slice(0, maxLen)
      if (trimmedVariant.length > maxLen) {
        const lastSpace = clipped.lastIndexOf(' ')
        if (lastSpace > 12) clipped = clipped.slice(0, lastSpace)
        clipped = `${clipped.trim()}…`
      }
      return `Alt: ${clipped}`
    }
    return dedupeLabel('Alt Performance', existingScripts)
  }

  const base = passType === 'environmental_broll' ? 'Environmental' : 'Detail'
  return dedupeLabel(base, existingScripts)
}

export function dedupeLabel(base, existingScripts) {
  const existing = Array.isArray(existingScripts) ? existingScripts : []
  const taken = new Set(existing.map((s) => String(s?.label || '').toLowerCase()))
  if (!taken.has(base.toLowerCase())) return base
  for (let n = 2; n < 500; n += 1) {
    const candidate = `${base} #${n}`
    if (!taken.has(candidate.toLowerCase())) return candidate
  }
  return `${base} #${Date.now()}`
}

export function makeAltScriptId() {
  return `alt-script-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

/**
 * Supported music-video prompt "passes". A pass is a full script pointed at
 * the same song timeline but serving a different editorial purpose — think
 * of it like a second unit shoot. The master pass is the backbone; the alt
 * passes give you cutaway coverage that layers on top in the NLE.
 *
 *   - master:              performance-driven backbone script (the default)
 *   - alt_performance:     second performance of the song in a different
 *                          setting (car, rooftop, etc.) to intercut with
 *                          the master. Requires a variantDescriptor.
 *   - environmental_broll: no-performer b-roll of world/atmosphere, tiles
 *                          the master's timings for frame-accurate layering.
 *   - detail_broll:        macro/insert b-roll, subdivides longer master
 *                          beats into shorter textural shots.
 */
export const MUSIC_VIDEO_PROMPT_PASSES = Object.freeze([
  'master',
  'alt_performance',
  'environmental_broll',
  'detail_broll',
])

export function normalizeMusicVideoCoveragePlan(coveragePlan) {
  if (!coveragePlan || typeof coveragePlan !== 'object') return null
  const rawSections = Array.isArray(coveragePlan.sections) ? coveragePlan.sections : []
  const sections = rawSections
    .map((section, index) => {
      const type = String(section?.type || '').trim() || 'main_sequence'
      const label = String(section?.label || '').trim() || `Coverage ${index + 1}`
      const intent = String(section?.intent || '').trim()
      return { type, label, intent }
    })
    .filter((section) => section.label)
  if (sections.length <= 1) return null
  return {
    sections,
    performancePassCount: Math.max(0, Number(coveragePlan.performancePassCount) || 0),
    includeStoryBroll: Boolean(coveragePlan.includeStoryBroll),
    includeEnvironmentalBroll: Boolean(coveragePlan.includeEnvironmentalBroll),
    includeDetailBroll: Boolean(coveragePlan.includeDetailBroll),
  }
}

export function buildMusicVideoCoveragePlanPrompt(coveragePlan) {
  const plan = normalizeMusicVideoCoveragePlan(coveragePlan)
  if (!plan) return ''
  const lines = [
    'Coverage plan:',
    'Return ONE combined script containing these coverage sections in this exact order. Do not return separate files.',
    'Each coverage section contains normal Shot blocks. Every shot still needs Start at, Shot type, Keyframe prompt, Motion prompt, Camera, and Length.',
    'Every non-performance-only coverage section must cover the full audio duration, not only the span containing lyrics. If the final lyric ends before the music ends, continue with outro/instrumental b-roll until the song ends.',
    'B-roll, environmental, and detail coverage must tile as adjacent video clips: each shot has a Start at, and its Length should end exactly at the next shot Start at. The final shot must end at the full audio duration.',
    'B-roll shot starts must NOT be constrained to lyric/SRT offsets. Use lyric timings only as emotional/story landmarks, then create continuous b-roll coverage between and beyond those lyric moments.',
    'Do not write one long take for any pass. Break every pass into 2-8 second clips aligned to the song timing.',
    'Use the exact Coverage type and Coverage label fields shown below so Velorn can group the shots later.',
  ]
  plan.sections.forEach((section, index) => {
    lines.push(`  Coverage ${index + 1}: ${section.label}`)
    lines.push(`    Coverage type: ${section.type}`)
    lines.push(`    Coverage label: ${section.label}`)
    if (section.intent) lines.push(`    Purpose: ${section.intent}`)
    if (section.type === 'performance_pass') {
      lines.push('    Shot rule: use only performance or performance_wide shots for lyric/vocal moments. Keep Artist and Lyric moment fields on every shot. Use exact SRT lyric starts. It is OK and expected for this pass to have gaps during instrumental or non-vocal sections.')
    } else if (section.type === 'story_broll') {
      lines.push('    Shot rule: use b_roll shots for a coherent start-middle-end story across the full song timeline; include Artist only for visible non-singing cast narrative moments, and omit Artist for places, objects, or atmosphere.')
    } else if (section.type === 'environmental_broll') {
      lines.push('    Shot rule: use b_roll shots only across the full song timeline. Show places, atmosphere, empty rooms, exterior locations, weather, signage, vehicles, landscapes, and environmental texture. Do not include Artist, visible performers, or lip-sync.')
    } else if (section.type === 'detail_broll') {
      lines.push('    Shot rule: use b_roll shots only across the full song timeline; focus on short macro/detail inserts, textures, props, instruments, hands, and atmosphere. Do not include Artist unless the shot is explicitly a story_broll cast moment.')
    } else {
      lines.push('    Shot rule: this is the primary sequence and may mix performance, performance_wide, and b_roll based on the song.')
    }
  })
  return lines.join('\n')
}

/**
 * Build a single clipboard-ready prompt the user can paste into an LLM
 * (Claude, GPT, Gemini, etc.) to produce a timing-correct director script
 * for the music-video mode.
 *
 * The prompt bundles together:
 *   - Role + goal statement (pass-specific)
 *   - Song + target duration context
 *   - Cast roster (with slugs the LLM should use in Artist: fields)
 *   - Concept / style notes
 *   - Full lyrics and, if available, an SRT/LRC with real timings
 *   - Pass-specific rules (on top of the universal format rules)
 *   - (Alt passes only) the current master script as a timing/lyric anchor
 *   - A strict format spec the LLM must return verbatim
 *
 * We keep every section labeled so the LLM can see which parts of its
 * output need to quote verbatim (the SRT, the master timings) versus
 * synthesize fresh (the shots).
 */
export function buildMusicVideoLLMPrompt(options = {}) {
  const {
    songName = '',
    songDurationSeconds = 0,
    targetDuration = 30,
    concept = '',
    styleNotes = '',
    lyrics = '',
    cast = [],
    pass = 'master',
    variantDescriptor = '',
    masterScript = '',
    coveragePlan = null,
  } = options

  const effectivePass = MUSIC_VIDEO_PROMPT_PASSES.includes(pass) ? pass : 'master'
  const effectiveCoveragePlan = effectivePass === 'master'
    ? normalizeMusicVideoCoveragePlan(coveragePlan)
    : null

  // Detect whether the single lyrics blob is plain text or timed (SRT/LRC).
  // This flips the section label so the LLM knows whether the timings are
  // authoritative (quote verbatim into `Start at:`) or need to be estimated
  // evenly across the song.
  const lyricsFormat = detectTimedLyricsFormat(lyrics)
  const lyricsIsTimed = lyricsFormat === 'srt' || lyricsFormat === 'lrc'

  const sections = []

  // Pass-specific intro — tells the LLM which editorial job this script is
  // serving so it doesn't just rehash the master performance.
  const roleIntro = buildMusicVideoPassIntro(effectivePass, variantDescriptor)
  sections.push(roleIntro)
  sections.push('Return ONLY the script in the exact format shown at the bottom. Do not include commentary, headers, or explanations outside the script.')

  const songMeta = []
  if (songName) songMeta.push(`Song: ${songName}`)
  if (songDurationSeconds > 0) songMeta.push(`Song length: ${formatSecondsAsMMSS(songDurationSeconds)} (${songDurationSeconds.toFixed(1)}s)`)
  if (songDurationSeconds > 0) {
    songMeta.push(`Director script length: cover the full song through approximately ${formatSecondsAsMMSS(songDurationSeconds)} (${songDurationSeconds.toFixed(1)}s).`)
  } else {
    songMeta.push(`Target music-video length: ~${targetDuration}s (used because no song duration is available yet).`)
  }
  sections.push(songMeta.join('\n'))

  // B-roll-only passes don't need the cast roster — there are no performers
  // to reference. Keeping it out of the prompt avoids tempting the LLM to
  // slip in an Artist: line on a b_roll shot.
  const isBrollOnlyPass = effectivePass === 'environmental_broll' || effectivePass === 'detail_broll'
  if (!isBrollOnlyPass) {
    if (Array.isArray(cast) && cast.length > 0) {
      const castBlock = ['Cast — use these exact slugs in the Artist: field:']
      for (const c of cast) {
        const slug = c?.slug || ''
        const label = c?.label || slug || 'Artist'
        const roleLabel = getMusicVideoCastRoleLabel(c?.role)
        const role = roleLabel ? ` (${roleLabel})` : ''
        const notes = String(c?.notes || c?.voiceNotes || '').trim()
        castBlock.push(`  - ${slug}: ${label}${role}${notes ? ` — ${notes}` : ''}`)
      }
      castBlock.push('For duets, use "Artist: slug1, slug2". For the full cast, use "Artist: all".')
      sections.push(castBlock.join('\n'))
    } else {
      sections.push('Cast: (no cast defined — you may omit the Artist: field entirely, or use "Artist: artist" as a generic slot).')
    }
  }

  if (concept.trim()) {
    sections.push(`Concept / story:\n${concept.trim()}`)
  }
  if (styleNotes.trim()) {
    sections.push(`Song style / visual look notes:\n${styleNotes.trim()}`)
  }

  if (lyricsIsTimed) {
    const formatLabel = lyricsFormat.toUpperCase()
    sections.push(`Lyrics (${formatLabel} — authoritative timings, quote these exact times for "Start at:"):\n${lyrics.trim()}`)
  } else if (lyrics.trim()) {
    sections.push(`Lyrics (plain text — no timings provided, estimate evenly across the song):\n${lyrics.trim()}`)
  } else {
    sections.push('Lyrics: (none provided — feel free to write an instrumental-style script; use "Shot type: b_roll" for every shot).')
  }

  // Universal format rules — these apply regardless of pass.
  const coveragePlanPrompt = effectiveCoveragePlan
    ? buildMusicVideoCoveragePlanPrompt(effectiveCoveragePlan)
    : ''
  if (coveragePlanPrompt) sections.push(coveragePlanPrompt)

  const fullTimelineDuration = Math.max(Number(songDurationSeconds) || 0, Number(targetDuration) || 0)
  const timelineRules = fullTimelineDuration > 0 ? [
    `  - The script timeline MUST cover the full audio duration through approximately ${formatSecondsAsMMSS(fullTimelineDuration)} (${fullTimelineDuration.toFixed(1)}s).`,
    '  - Lyrics/SRT lines are timing anchors for vocal moments only; the last lyric is NOT the end of the music video unless it also reaches the full audio duration.',
    '  - If the song continues after the final lyric, fill the outro/instrumental tail with b_roll or non-singing performance_wide shots. Omit Lyric moment during those sections.',
    '  - For b-roll/environment/detail coverage, treat each Start at as a clip boundary: Length must equal the time until the next shot starts, so clips butt together cleanly in the timeline with no manual moving.',
    '  - The final shot should end at, or slightly after, the full song duration. Do not stop the plan at the final lyric line.',
  ].join('\n') : ''
  if (timelineRules) sections.push(timelineRules)

  const rules = [
    'Rules:',
    '  0. The returned script must be self-contained. Put the story, setting, wardrobe, lighting, color, continuity, and camera language directly inside each shot block.',
    '  1. Every shot MUST include a "Start at:" field with a time like "0:15" or "15.5s". If you pasted SRT/LRC, use the exact start of the matching line.',
    '  2. Every shot MUST include "Length:" in seconds (between 2 and 8 — LTX 2.3 works best here).',
    '  3. Main sequence and b-roll/detail/environment sections MUST tile the full song/audio duration with no gaps, including intro, instrumental breaks, and any outro after the final lyric. Performance-only passes may leave gaps during instrumental or non-vocal sections.',
    '  3a. For b-roll/detail/environment sections, every shot Length MUST be calculated from the next shot boundary: current Length = next Start at - current Start at. For the final shot, Length = full song duration - final Start at. Avoid overlaps and avoid uncovered dark gaps.',
    '  4. "Shot type:" must be one of: performance, performance_wide, b_roll. Use performance/performance_wide when the singer\'s face is visible and lip-syncing; use b_roll for everything else.',
    '  4a. A b_roll shot may include Artist only as a visual/non-singing reference in story_broll or main_sequence coverage. If a band/performance cast member is singing or mouthing lyrics, the shot type MUST be performance or performance_wide, not b_roll.',
    '  4b. Environmental_broll and detail_broll shots MUST omit Artist. They should be places, props, textures, hands, silhouettes, or atmosphere, not assigned performer portraits.',
    '  5. For vocal lines, add "Lyric moment:" quoting the specific lyric line. For instrumentals or b_roll, omit Lyric moment.',
    '  6. Use "Artist:" to pick which cast member appears only when that person is visibly present. Omit when the shot is b_roll with no performer visible.',
    '  7. "Keyframe prompt:" describes the opening still and must include location, subject, wardrobe/props, lighting, color palette, composition, and the subject\'s readable emotional state when a person appears.',
    '  8. "Motion prompt:" describes what moves in the clip: lip-sync/performance action, character movement, camera movement, atmosphere, and any story action. Include camera motion and character blocking/emotion, not just a static description.',
    '  9. Keep wardrobe, location, and lighting consistent across adjacent shots unless the script deliberately calls for a hard cut.',
    '  10. Do NOT invent lyrics. If the song is instrumental at a given moment, omit Lyric moment for that shot.',
  ]
  sections.push(rules.join('\n'))

  // Pass-specific rules layer on top of the universal ones. For the master
  // pass this is a no-op; for alt passes it's where we constrain shot types,
  // inherit timings, and forbid copying the master's imagery.
  const passRules = buildMusicVideoPassRules(effectivePass, variantDescriptor)
  if (passRules) sections.push(passRules)

  // For alt passes, feed the current master script in so the LLM can anchor
  // timings + lyric moments without us having to re-emit the SRT separately.
  if (effectivePass !== 'master' && masterScript.trim()) {
    sections.push(`Master performance script (for timing and lyric reference ONLY — do NOT copy shots or imagery):\n${masterScript.trim()}`)
  }

  sections.push(buildMusicVideoPassFormatSpec(effectivePass, effectiveCoveragePlan))

  return sections.join('\n\n')
}

export function getPlainMusicLyricLines(rawLyrics = '') {
  const format = detectTimedLyricsFormat(rawLyrics)
  if (format === 'srt' || format === 'lrc' || format === 'empty') return []
  const taggedLines = parseLyricsWithTags(rawLyrics)
    .map((entry) => String(entry?.text || '').trim())
    .filter(Boolean)
  const lines = taggedLines.length > 0 ? taggedLines : parseLyricLines(rawLyrics)
  return lines
    .map((line) => String(line || '').trim())
    .filter((line) => line && !line.startsWith('#'))
}

export function interpolateCueBoundary(cues = [], position = 0) {
  if (!Array.isArray(cues) || cues.length === 0) return 0
  const sorted = cues
    .map((cue) => ({
      start: Number(cue?.start) || 0,
      end: Number(cue?.end) || 0,
    }))
    .filter((cue) => cue.end > cue.start)
    .sort((a, b) => a.start - b.start)
  if (sorted.length === 0) return 0

  const clamped = Math.max(0, Math.min(sorted.length, Number(position) || 0))
  const lower = Math.floor(clamped)
  const fraction = clamped - lower
  if (lower <= 0) {
    return sorted[0].start + (sorted[0].end - sorted[0].start) * fraction
  }
  if (lower >= sorted.length) return sorted[sorted.length - 1].end
  const prevEnd = sorted[lower - 1].end
  const nextStart = sorted[lower].start
  return prevEnd + (nextStart - prevEnd) * fraction
}

export function tokenizeLyricsForTiming(value = '') {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1)
}

export function levenshteinDistance(a = '', b = '') {
  const left = String(a || '')
  const right = String(b || '')
  if (left === right) return 0
  if (!left) return right.length
  if (!right) return left.length

  const prev = Array.from({ length: right.length + 1 }, (_, index) => index)
  const curr = Array(right.length + 1).fill(0)
  for (let i = 1; i <= left.length; i += 1) {
    curr[0] = i
    for (let j = 1; j <= right.length; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      )
    }
    for (let j = 0; j <= right.length; j += 1) prev[j] = curr[j]
  }
  return prev[right.length]
}

export function tokenSimilarity(a = '', b = '') {
  const left = String(a || '')
  const right = String(b || '')
  if (!left || !right) return 0
  if (left === right) return 1
  const maxLen = Math.max(left.length, right.length)
  if (maxLen <= 2) return left === right ? 1 : 0
  return 1 - (levenshteinDistance(left, right) / maxLen)
}

export function tokensMatchForTiming(lyricToken = '', asrToken = '') {
  const left = String(lyricToken || '')
  const right = String(asrToken || '')
  if (!left || !right) return false
  if (left === right) return true
  if (left.length <= 2 || right.length <= 2) return false
  return tokenSimilarity(left, right) >= 0.78
}
export function scoreCueTextMatch(lyricText = '', cueTexts = []) {
  const lyricTokens = tokenizeLyricsForTiming(lyricText)
  if (lyricTokens.length === 0) return 0
  const cueTokenSet = new Set(tokenizeLyricsForTiming(cueTexts.join(' ')))
  if (cueTokenSet.size === 0) return 0
  let hits = 0
  for (const token of lyricTokens) {
    if (cueTokenSet.has(token)) hits += 1
  }
  return hits / lyricTokens.length
}

export function findBestCueSpanForLyric(line = '', cues = [], cursor = 0, expectedPosition = 0, expectedSpan = 1) {
  const cueCount = Array.isArray(cues) ? cues.length : 0
  if (cueCount === 0) return null
  const spanHint = Math.max(1, Math.round(expectedSpan) || 1)
  const minStart = Math.max(cursor, Math.floor(expectedPosition) - 2)
  const maxStart = Math.min(cueCount - 1, Math.ceil(expectedPosition) + 4)
  let best = null
  for (let start = minStart; start <= maxStart; start += 1) {
    const minSpan = Math.max(1, spanHint - 1)
    const maxSpan = Math.max(minSpan, spanHint + 2)
    for (let span = minSpan; span <= maxSpan; span += 1) {
      const end = Math.min(cueCount - 1, start + span - 1)
      const cueTexts = cues.slice(start, end + 1).map((cue) => cue?.text || '')
      const score = scoreCueTextMatch(line, cueTexts)
      if (!best || score > best.score) {
        best = { startIndex: start, endIndex: end, score }
      }
    }
  }
  return best && best.score >= 0.25 ? best : null
}

export function normalizeAsrWordsForLyricTiming(asrWords = []) {
  return (Array.isArray(asrWords) ? asrWords : [])
    .map((word, index) => {
      const text = String(word?.text || '').trim()
      const tokens = tokenizeLyricsForTiming(text)
      const start = Number(word?.start)
      const end = Number(word?.end)
      if (!text || tokens.length === 0 || !Number.isFinite(start) || !Number.isFinite(end)) return null
      return {
        index,
        text,
        tokens,
        start,
        end: end > start ? end : start + 0.08,
      }
    })
    .filter(Boolean)
    .sort((a, b) => a.start - b.start)
}

export function median(values = []) {
  const nums = values
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => a - b)
  if (nums.length === 0) return null
  const mid = Math.floor(nums.length / 2)
  return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2
}

export function estimatePrefixStartFromLookbehind(words = [], firstWordIndex = 0, lyricTokens = [], firstTokenIndex = 0, typicalWordDuration = 0.45, cursor = 0) {
  const firstWord = words[firstWordIndex]
  if (!firstWord || firstTokenIndex <= 0) return firstWord?.start ?? 0

  const skippedLyricTokens = lyricTokens.slice(0, firstTokenIndex)
  const prefixDuration = Math.max(0.7, skippedLyricTokens.length * Math.max(0.65, typicalWordDuration))
  const baselineStart = Math.max(0, firstWord.start - prefixDuration)
  const joinedSkippedLyrics = skippedLyricTokens.join('')
  const lookbehindStart = Math.max(cursor, firstWordIndex - Math.max(5, skippedLyricTokens.length + 3))
  let best = null

  for (let i = lookbehindStart; i < firstWordIndex; i += 1) {
    const word = words[i]
    if (!word) continue
    const gap = firstWord.start - word.end
    if (gap < -0.05 || gap > 1.6) continue

    const duration = Math.max(0, word.end - word.start)
    const tokenSimilarityScore = Math.max(
      0,
      ...word.tokens.flatMap((asrToken) => (
        skippedLyricTokens.map((lyricToken) => tokenSimilarity(lyricToken, asrToken))
      )),
      ...word.tokens.map((asrToken) => tokenSimilarity(joinedSkippedLyrics, asrToken))
    )
    const durationScore = duration >= 0.18
      ? Math.min(1, duration / Math.max(0.5, prefixDuration))
      : 0
    const proximityScore = Math.max(0, 1 - (gap / 1.6))
    const indexDistancePenalty = (firstWordIndex - i - 1) * 0.05
    const score = tokenSimilarityScore * 0.55 + durationScore * 0.3 + proximityScore * 0.15 - indexDistancePenalty

    if (!best || score > best.score) {
      best = { word, duration, gap, tokenSimilarityScore, score }
    }
  }

  if (!best || best.score < 0.4) return baselineStart

  // Sung or hummed lead-ins are often collapsed into one long, wrong ASR token.
  // Use the tail of that token for the missing lyric prefix instead of pulling
  // the cue all the way back to the start of the vocalisation.
  const fromPreviousTail = Math.max(best.word.start, best.word.end - prefixDuration)
  if (best.tokenSimilarityScore >= 0.45 || best.duration >= 1.25) {
    return Math.min(baselineStart, fromPreviousTail)
  }

  return baselineStart
}

export function findBestWordSpanForLyric(line = '', asrWords = [], cursor = 0) {
  const lyricTokens = tokenizeLyricsForTiming(line)
  const words = normalizeAsrWordsForLyricTiming(asrWords)
  if (lyricTokens.length === 0 || words.length === 0) return null

  const startLimit = Math.min(words.length, Math.max(0, cursor) + 80)
  let best = null

  for (let skip = 0; skip <= Math.min(3, lyricTokens.length - 1); skip += 1) {
    for (let startWordIndex = Math.max(0, cursor); startWordIndex < startLimit; startWordIndex += 1) {
      let wordIndex = startWordIndex
      const matches = []

      for (let tokenIndex = skip; tokenIndex < lyricTokens.length; tokenIndex += 1) {
        let foundIndex = -1
        const searchLimit = Math.min(words.length, wordIndex + 28)
        for (let i = wordIndex; i < searchLimit; i += 1) {
          if (words[i].tokens.some((asrToken) => tokensMatchForTiming(lyricTokens[tokenIndex], asrToken))) {
            foundIndex = i
            break
          }
        }
        if (foundIndex < 0) continue
        matches.push({ tokenIndex, wordIndex: foundIndex })
        wordIndex = foundIndex + 1
      }

      if (matches.length === 0) continue
      const first = matches[0]
      const last = matches[matches.length - 1]
      const matchedRatio = matches.length / lyricTokens.length
      const spanWordCount = Math.max(1, last.wordIndex - first.wordIndex + 1)
      const density = matches.length / spanWordCount
      const skippedPrefixPenalty = first.tokenIndex * 0.08
      const distancePenalty = Math.max(0, first.wordIndex - cursor) * 0.003
      const score = matchedRatio * 0.75 + density * 0.25 - skippedPrefixPenalty - distancePenalty

      if (!best || score > best.score) {
        best = { score, first, last, matches, words, lyricTokens }
      }
    }
  }

  if (!best || best.score < 0.38 || (best.matches.length < 2 && best.lyricTokens.length > 2)) return null

  const firstWord = best.words[best.first.wordIndex]
  const lastWord = best.words[best.last.wordIndex]
  const matchedDurations = best.matches
    .map(({ wordIndex }) => best.words[wordIndex].end - best.words[wordIndex].start)
    .map((duration) => Math.min(0.75, Math.max(0.18, duration)))
  const typicalWordDuration = median(matchedDurations) || 0.45
  const missingPrefixTokens = best.first.tokenIndex
  const missingSuffixTokens = Math.max(0, best.lyricTokens.length - best.last.tokenIndex - 1)

  let start = firstWord.start
  if (missingPrefixTokens > 0) {
    start = estimatePrefixStartFromLookbehind(
      best.words,
      best.first.wordIndex,
      best.lyricTokens,
      best.first.tokenIndex,
      typicalWordDuration,
      cursor
    )
  }

  let end = lastWord.end
  if (missingSuffixTokens > 0) {
    end += missingSuffixTokens * typicalWordDuration
  }
  if (end <= start) end = start + 0.4

  return {
    startIndex: best.first.wordIndex,
    endIndex: best.last.wordIndex,
    start,
    end,
    score: best.score,
  }
}

export function buildSrtFromProvidedLyricsAndAsrTiming(rawLyrics = '', asrCues = [], asrWords = []) {
  const lyricLines = getPlainMusicLyricLines(rawLyrics)
  const normalizedWords = normalizeAsrWordsForLyricTiming(asrWords)
  if (lyricLines.length > 0 && normalizedWords.length > 0) {
    let wordCursor = 0
    const timedCues = lyricLines.map((line, index) => {
      const matchedSpan = findBestWordSpanForLyric(line, normalizedWords, wordCursor)
      if (matchedSpan) {
        wordCursor = Math.min(normalizedWords.length, matchedSpan.endIndex + 1)
        return {
          id: `lyrics-timing-${index + 1}`,
          start: matchedSpan.start,
          end: matchedSpan.end,
          text: line,
          words: [],
        }
      }
      const fallbackStart = wordCursor < normalizedWords.length ? normalizedWords[wordCursor].start : 0
      return {
        id: `lyrics-timing-${index + 1}`,
        start: fallbackStart,
        end: fallbackStart + 1.5,
        text: line,
        words: [],
      }
    })

    return {
      srt: formatCaptionCuesAsSrt(timedCues),
      cues: timedCues,
      firstStart: timedCues.length > 0 ? timedCues[0].start : null,
      lyricLineCount: lyricLines.length,
      cueCount: normalizedWords.length,
      timingSource: 'asr-word-alignment',
    }
  }

  const sortedCues = (Array.isArray(asrCues) ? asrCues : [])
    .map((cue) => ({
      ...cue,
      start: Number(cue?.start) || 0,
      end: Number(cue?.end) || 0,
      text: String(cue?.text || '').trim(),
    }))
    .filter((cue) => cue.end > cue.start)
    .sort((a, b) => a.start - b.start)
  const cueCount = sortedCues.length
  if (lyricLines.length === 0 || cueCount === 0) {
    return { srt: '', lyricLineCount: lyricLines.length, cueCount }
  }

  const wordWeights = lyricLines.map((line) => Math.max(1, line.split(/\s+/).filter(Boolean).length))
  const totalWeight = wordWeights.reduce((sum, weight) => sum + weight, 0) || lyricLines.length
  let cumulativeWeight = 0
  let cueCursor = 0
  const timedCues = lyricLines.map((line, index) => {
    const startPosition = (cumulativeWeight / totalWeight) * cueCount
    cumulativeWeight += wordWeights[index]
    const endPosition = (cumulativeWeight / totalWeight) * cueCount
    const matchedSpan = findBestCueSpanForLyric(line, sortedCues, cueCursor, startPosition, endPosition - startPosition)
    const start = matchedSpan
      ? sortedCues[matchedSpan.startIndex].start
      : interpolateCueBoundary(sortedCues, startPosition)
    const endRaw = matchedSpan
      ? sortedCues[matchedSpan.endIndex].end
      : interpolateCueBoundary(sortedCues, endPosition)
    const end = endRaw > start ? endRaw : start + 0.4
    if (matchedSpan) cueCursor = Math.min(cueCount, matchedSpan.endIndex + 1)
    return {
      id: `lyrics-timing-${index + 1}`,
      start,
      end,
      text: line,
      words: [],
    }
  })

  return {
    srt: formatCaptionCuesAsSrt(timedCues),
    cues: timedCues,
    firstStart: timedCues.length > 0 ? timedCues[0].start : null,
    lyricLineCount: lyricLines.length,
    cueCount,
    timingSource: 'asr-cue-alignment',
  }
}

export function buildMusicVideoPassIntro(pass, variantDescriptor) {
  switch (pass) {
    case 'alt_performance': {
      const variant = String(variantDescriptor || '').trim()
      const variantLine = variant
        ? `Alt performance variant: ${variant}`
        : 'Alt performance variant: (unspecified — pick a distinct setting/wardrobe/lighting from the master that will cut against it cleanly)'
      return [
        'You are a music video director. I need you to write an ALT PERFORMANCE PASS for the song below.',
        'This is a SECOND lip-sync performance coverage pass for the vocal sections of the song, designed to intercut with the master performance pass (included at the bottom). Think of it as a separate second-unit shoot — different setting, different camera grammar — but same cast lip-syncing the same lyrics.',
        variantLine,
      ].join('\n')
    }
    case 'environmental_broll':
      return [
        'You are a music video director. I need you to write an ENVIRONMENTAL B-ROLL PASS for the song below.',
        'This pass is coverage of PLACES and ATMOSPHERE with NO performers in frame. It will layer alongside the master performance pass (included at the bottom) so the editor can cut to the world whenever the song needs breathing room.',
      ].join('\n')
    case 'detail_broll':
      return [
        'You are a music video director. I need you to write a DETAIL / INSERT B-ROLL PASS for the song below.',
        'This pass is TIGHT, MACRO, TEXTURAL inserts — gear, objects, hands, small story details. It will layer alongside the master performance pass (included at the bottom) so the editor can punch in rhythm and hide cuts.',
      ].join('\n')
    case 'master':
    default:
      return 'You are a music video director. I need you to write a shot-by-shot director script for the song below.'
  }
}

export function getMusicVideoCastRoleLabel(roleId = '') {
  const role = MUSIC_VIDEO_CAST_ROLE_OPTIONS.find((option) => option.id === String(roleId || '').trim())
  return role?.label || String(roleId || '').trim()
}

export function buildMusicVideoPassRules(pass, variantDescriptor) {
  switch (pass) {
    case 'alt_performance': {
      const variant = String(variantDescriptor || '').trim()
      const variantLine = variant
        ? `  - Every shot MUST be filmed in this variant setting: "${variant}". Do NOT reuse the master script's location, wardrobe, or lighting.`
        : '  - Pick ONE distinct setting/wardrobe/lighting different from the master and use it for every shot in this pass.'
      return [
        'Alt Performance Pass rules (on top of the universal rules above):',
        variantLine,
        '  - Shot type MUST be performance or performance_wide. Do NOT generate any b_roll shots in this pass.',
        '  - Keep Artist: and Lyric moment: fields on every shot — this is still a lip-sync pass.',
        '  - Start at: should follow the vocal/lyric timings. Generate your own shot rhythm appropriate to the variant setting. It is OK for this pass to have gaps during instrumental or non-vocal sections.',
        '  - Do NOT repeat the master script\'s Keyframe prompt or Motion prompt text. Invent fresh imagery that belongs to the variant setting.',
      ].join('\n')
    }
    case 'environmental_broll':
      return [
        'Environmental B-roll Pass rules (on top of the universal rules above):',
        '  - Every shot MUST use Shot type: b_roll.',
        '  - Do NOT include Artist: or Lyric moment: fields on any shot — omit them entirely.',
        '  - Do NOT show any performer\'s face or body in frame. The cast is absent from this pass.',
        '  - Build a clear environmental story with start, middle, and end. Reuse the same locations, symbols, and public pressure as the main/story b-roll idea instead of inventing unrelated places.',
        '  - Every environmental shot should reveal a story consequence: buildup, escalation, threat, aftermath, escape route, public reaction, or final quiet.',
        '  - Do NOT reuse only the master performance shot timings. Create a continuous b-roll shot grid from 0:00 to the full song end, filling every instrumental, intro, outro, and non-vocal gap.',
        '  - Each environmental shot must run until the next environmental shot starts. Calculate Length from the next Start at; the last shot runs until the full song end. This pass should drop into the timeline without moving clips.',
        '  - Use the master script and SRT only as landmarks for where the emotional/story energy changes. B-roll Start at values may fall between lyric offsets and should not require Lyric moment.',
        '  - Favor medium-to-wide framings. Shot lengths should skew 4–7s. Let shots breathe.',
        '  - INVENT NEW IMAGERY. Do NOT copy the master script\'s Keyframe prompt or Motion prompt text.',
      ].join('\n')
    case 'detail_broll':
      return [
        'Detail B-roll Pass rules (on top of the universal rules above):',
        '  - Every shot MUST use Shot type: b_roll.',
        '  - Do NOT include Artist: or Lyric moment: fields on any shot — omit them entirely.',
        '  - You MAY show hands, fingers, feet, backs of heads, silhouettes, or isolated body parts — but NEVER a recognizable face and NEVER a visible lip-sync.',
        '  - Build a clear detail story with start, middle, and end using recurring symbols/props/materials from the same b-roll narrative. Details should feel like evidence from the larger story, not random inserts.',
        '  - Every detail shot should reveal a story clue, emotional pressure point, transformation, damage, warning, decision, or aftermath.',
        '  - You do NOT need to match the master script\'s shot boundaries or lyric offsets. It is ENCOURAGED to subdivide the full song timeline into multiple shorter detail shots.',
        '  - Each detail shot must run until the next detail shot starts. Calculate Length from the next Start at; the last shot runs until the full song end. This pass should drop into the timeline without moving clips.',
        '  - Shot lengths should skew SHORTER: 2–4s is ideal, occasionally up to 5s.',
        '  - Still cover the full song with no gaps at all.',
        '  - INVENT NEW IMAGERY. Do NOT copy the master script\'s Keyframe prompt or Motion prompt text.',
      ].join('\n')
    case 'master':
    default:
      return ''
  }
}

export function buildMusicVideoPassFormatSpec(pass, coveragePlan = null) {
  const isBrollOnly = pass === 'environmental_broll' || pass === 'detail_broll'
  const plan = normalizeMusicVideoCoveragePlan(coveragePlan)
  const coverageHeader = plan ? [
    'Coverage 1: Main scripted sequence',
    'Coverage type: main_sequence',
    'Coverage label: Main scripted sequence',
    '',
  ] : []
  if (isBrollOnly) {
    const label = pass === 'environmental_broll' ? 'Environmental establishing' : 'Detail insert'
    const keyframeA = pass === 'environmental_broll'
      ? 'Rain-slick alley at night, sodium streetlamp haloing the wet pavement, no people in frame, deep atmospheric haze.'
      : 'Macro insert on fingers pressing a fret, amber stage glow catching the string, shallow depth, heavy grain.'
    const motionA = pass === 'environmental_broll'
      ? 'Slow drift along the alley, puddles rippling, neon reflection shimmering on the ground.'
      : 'Fingers shift to the next fret, string vibrates, micro camera drift.'
    const keyframeB = pass === 'environmental_broll'
      ? 'Empty highway under overcast sky, pine forest on both shoulders, a single reflector post catching the light.'
      : 'Macro on a cassette tape spinning inside a car deck, dash backlight glowing green across the label.'
    const motionB = pass === 'environmental_broll'
      ? 'Locked-off static, wind pushes a ripple through a puddle in the foreground.'
      : 'Reels turn, dust drifts through the backlight, tape tension flickers.'
    return [
      'Required output format (verbatim — one block per shot):',
      '',
      ...coverageHeader,
      'Scene 1: Opening',
      '',
      `Shot 1: ${label}`,
      'Start at: 0:00',
      'Shot type: b_roll',
      `Keyframe prompt: ${keyframeA}`,
      `Motion prompt: ${motionA}`,
      'Camera: Slow drift, 35mm lens.',
      'Length: 4.5',
      '',
      'Shot 2: Cutaway',
      'Start at: 0:04.5',
      'Shot type: b_roll',
      `Keyframe prompt: ${keyframeB}`,
      `Motion prompt: ${motionB}`,
      'Camera: Locked-off, 85mm macro.',
      'Length: 3.2',
      '',
      '(...continue until the song is covered.)',
    ].join('\n')
  }

  return [
    'Required output format (verbatim — one block per shot):',
    '',
    ...coverageHeader,
    'Scene 1: Opening',
    '',
    'Shot 1: Wide establishing',
    'Start at: 0:00',
    'Lyric moment: "You paint your eyelids with correction fluid moons"',
    'Shot type: performance_wide',
    'Artist: rose',
    'Keyframe prompt: Singer leans against a neon-lit phone booth, rain-slick street behind her, warm sodium-lamp glow.',
    'Motion prompt: Slow push-in on the singer as she mouths the opening line, rain falling around her, headlights flaring in the distance.',
    'Camera: Slow dolly forward, eye level, 35mm lens.',
    'Length: 4.5',
    '',
    'Shot 2: Close-up',
    'Start at: 0:04.5',
    'Lyric moment: "Chewed up saints on the floor"',
    'Shot type: performance',
    'Artist: rose',
    'Keyframe prompt: Tight close-up on the singer\'s eyes, mascara starting to run.',
    'Motion prompt: Hold on her face as she sings, slight tilt down to catch a tear.',
    'Camera: Handheld, 85mm, shallow depth of field.',
    'Length: 3.2',
    '',
    '(...continue until the song is covered.)',
  ].join('\n')
}

