// Generation job execution engine, extracted from GenerateWorkspace.jsx.
// createGenerationJobRunner(getCtx) returns { pollForResult, saveGenerationResult,
// runJob }; getCtx() supplies fresh component state/callbacks on every call.
import { appendAssetToProjectFile, extractFrameAsFile, areProjectHandlesSame, blobToDataUrl, buildDirectorAssetDisplayName, buildDirectorGeneratedFolderName, ensureAssetFolderPath, isSingleVideoWorkflowId, slugifyNameToken, VOICE_PREVIEW_STORAGE_KEY } from '../components/generate/generateWorkspaceHelpers'
import { CUSTOM_AD_KEYFRAME_WORKFLOW_ID, CUSTOM_GENERATE_IMAGE_WORKFLOW_ID, CUSTOM_GENERATE_VIDEO_WORKFLOW_ID, CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID, CUSTOM_MUSIC_VIDEO_WORKFLOW_ID, GENERATED_ASSET_FOLDERS, getWorkflowDisplayLabel, GPT_IMAGE_2_UGC_KEYFRAME_WORKFLOW_ID, SEEDANCE_UGC_VIDEO_WORKFLOW_ID } from '../config/generateWorkspaceConfig'
import { getImportedWorkflowEntry, isImportedWorkflowId } from '../config/importedWorkflowRegistry'
import { getMusicVideoShotTypeOption, MUSIC_VIDEO_SHOT_WORKFLOW_ID } from '../config/musicVideoShotConfig'
import { CUSTOM_SHORT_FILM_KEYFRAME_WORKFLOW_ID, CUSTOM_SHORT_FILM_VIDEO_WORKFLOW_ID, ELEVENLABS_TTS_WORKFLOW_ID, SHORT_FILM_DIALOGUE_VIDEO_WORKFLOW_ID } from '../config/shortFilmConfig'
import { TOPAZ_VIDEO_UPSCALE_WORKFLOW_ID } from '../config/topazVideoUpscaleConfig'
import { BUILTIN_WORKFLOW_PATHS } from '../config/workflowRegistry'
import useAssetsStore from '../stores/assetsStore'
import { useFrameForAIStore } from '../stores/frameForAIStore'
import { markPromptHandledByApp } from './comfyPromptGuard'
import { comfyui } from './comfyui'
import { getProjectFileUrl, importAsset, isElectron } from './fileSystem'
import { applyImportedWorkflowBindings } from './importedWorkflowBindings'
import { enqueuePlaybackTranscode } from './playbackCache'
import { enqueueProxyTranscode, isProxyPlaybackEnabled } from './proxyCache'

/**
 * Real pixel dimensions of an image File, measured from the bytes.
 * Generated assets don't persist width/height, so cloud workflows that
 * constrain reference aspect ratio cannot rely on asset metadata.
 * Returns null if the file cannot be decoded.
 */
async function measureImageFileDimensions(file) {
  if (!file) return null
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      const size = { width: bitmap.width, height: bitmap.height }
      if (typeof bitmap.close === 'function') bitmap.close()
      if (size.width > 0 && size.height > 0) return size
    } catch (_) {
      // fall through to the <img> path
    }
  }
  if (typeof Image !== 'function' || typeof URL?.createObjectURL !== 'function') return null
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      const width = image.naturalWidth || image.width || 0
      const height = image.naturalHeight || image.height || 0
      resolve(width > 0 && height > 0 ? { width, height } : null)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(null)
    }
    image.src = url
  })
}

export function createGenerationJobRunner(getCtx) {
  // Poll for result
  const pollForResult = async (promptId, wfId, onProgress, expectedOutputPrefix = '') => {
    const { assets, currentProjectHandle, importedMediaSignaturesRef, generateName, addAsset, saveProject, addComfyLog, setVoicePreviews, updateJob, buildPeopleWizardAssetName, handleCreateAngleSheetForJob, rememberLatestWorkflowPreview, finalizeStoryboardPdfBatchForJob } = getCtx()
    // Hard absolute cap (belt-and-suspenders). Long video workflows like
    // WAN 2.2 14B i2v routinely take 15–45 minutes on a single 24 GB GPU,
    // so a static 10-minute ceiling was falsely flagging healthy runs as
    // "finished but no output detected". Fall back to idle-activity
    // detection instead of a fixed wall clock.
    const MAX_TOTAL_MS = 4 * 60 * 60 * 1000 // 4 hours absolute ceiling
    const IDLE_TIMEOUT_MS = 10 * 60 * 1000 // bail if no WS activity for 10 min
    const POLL_INTERVAL_MS = 1000
    let consecutivePollErrors = 0
    const maxConsecutivePollErrors = 15

    // Track websocket activity for this specific promptId so we can tell
    // a long-running generation apart from a dead/stalled one.
    const startedAt = Date.now()
    let lastActivityAt = startedAt
    let wsReportedSuccess = false
    let wsReportedComplete = false // executing=null fires on both success and error
    const matchesPrompt = (pid) => !pid || !promptId || String(pid) === String(promptId)
    const bumpActivity = (evt) => {
      if (!evt) return
      if (matchesPrompt(evt.promptId)) lastActivityAt = Date.now()
    }
    const onExecutionSuccess = (evt) => {
      if (matchesPrompt(evt?.promptId)) {
        wsReportedSuccess = true
        lastActivityAt = Date.now()
      }
    }
    const onExecutingComplete = (evt) => {
      if (matchesPrompt(evt?.promptId)) {
        wsReportedComplete = true
        lastActivityAt = Date.now()
      }
    }
    const wsSubs = [
      ['progress', bumpActivity],
      ['executing', bumpActivity],
      ['executed', bumpActivity],
      ['execution_start', bumpActivity],
      ['execution_cached', bumpActivity],
      ['execution_success', onExecutionSuccess],
      ['execution_error', bumpActivity],
      ['execution_interrupted', bumpActivity],
      ['complete', onExecutingComplete],
    ]
    for (const [evt, fn] of wsSubs) {
      try { comfyui.on(evt, fn) } catch (_) { /* ignore */ }
    }
    const detachWsListeners = () => {
      for (const [evt, fn] of wsSubs) {
        try { comfyui.off(evt, fn) } catch (_) { /* ignore */ }
      }
    }

    // Helper: extract filename from various ComfyUI API formats (old dict-based and new SavedResult)
    const getFilename = (item) => item?.filename || item?.file || item?.name
    const getSubfolder = (item) => item?.subfolder || item?.sub_folder || ''
    const getOutputType = (item) => item?.type || item?.folder_type || 'output'

    // Helper: check if a filename looks like a video file
    const isVideoFilename = (fn) => typeof fn === 'string' && /\.(mp4|webm|gif|mov|avi|mkv)$/i.test(fn)
    // Helper: check if a filename looks like an image file
    const isImageFilename = (fn) => typeof fn === 'string' && /\.(png|jpg|jpeg|webp|bmp|tiff)$/i.test(fn)
    // Helper: check if a filename looks like an audio file
    const isAudioFilename = (fn) => typeof fn === 'string' && /\.(mp3|wav|ogg|flac|aac|m4a)$/i.test(fn)

    const normalizedExpectedPrefix = String(expectedOutputPrefix || '')
      .trim()
      .split('/')
      .pop()
      .toLowerCase()
    const matchesExpectedPrefix = (filename) => {
      if (!normalizedExpectedPrefix) return true
      return String(filename || '').toLowerCase().startsWith(normalizedExpectedPrefix)
    }

    // Helper: try to extract a media result from a single output item
    const extractFromItem = (item) => {
      const fn = getFilename(item)
      if (!fn) return null
      return { filename: fn, subfolder: getSubfolder(item), outputType: getOutputType(item) }
    }
    const isInputOutputType = (info) => String(info?.outputType || '').toLowerCase() === 'input'
    const scoreOutput = (info) => {
      const outputType = String(info?.outputType || '').toLowerCase()
      const subfolder = String(info?.subfolder || '').toLowerCase()
      let score = 0
      if (outputType === 'output') score += 100
      if (outputType === 'temp') score -= 50
      if (subfolder.includes('video')) score += 10
      return score
    }
    const pickBestFromItems = (items, predicate) => {
      if (!Array.isArray(items) || items.length === 0) return null
      const candidates = items
        .map(extractFromItem)
        .filter((info) => info && (!predicate || predicate(info)))
      if (candidates.length === 0) return null
      candidates.sort((a, b) => scoreOutput(b) - scoreOutput(a))
      return candidates[0]
    }

    // Prefix-agnostic scan. Used as a last-resort fallback when the strict
    // prefix-bound scan comes up empty but ComfyUI reported the prompt as
    // completed. The history response is already scoped to this promptId
    // (`/history/<id>`), so any output file we see here is guaranteed to
    // belong to *this* generation — the prefix match only existed as a
    // belt-and-suspenders extra check. When ComfyUI sanitizes or truncates
    // the filename (long job IDs, odd characters, custom nodes that mangle
    // the prefix) the strict scan silently drops a valid result; this
    // fallback recovers it.
    const scanOutputsAnyPrefix = (outputsMap, { preferVideo = false } = {}) => {
      if (!outputsMap || typeof outputsMap !== 'object') return null
      const collected = [] // { kind, filename, subfolder, outputType, nodeId, key }
      for (const nodeId of Object.keys(outputsMap)) {
        const nodeOut = outputsMap[nodeId]
        if (!nodeOut || typeof nodeOut !== 'object') continue
        for (const key of Object.keys(nodeOut)) {
          const val = nodeOut[key]
          if (!Array.isArray(val) || val.length === 0) continue
          for (const item of val) {
            const info = extractFromItem(item)
            if (!info || isInputOutputType(info)) continue
            let kind = null
            if (isVideoFilename(info.filename)) kind = 'video'
            else if (isAudioFilename(info.filename)) kind = 'audio'
            else if (isImageFilename(info.filename)) kind = 'image'
            if (!kind) continue
            collected.push({ kind, nodeId, key, ...info })
          }
        }
      }
      if (collected.length === 0) return null
      collected.sort((a, b) => {
        if (preferVideo) {
          const av = a.kind === 'video' ? 1 : 0
          const bv = b.kind === 'video' ? 1 : 0
          if (av !== bv) return bv - av
        }
        return scoreOutput(b) - scoreOutput(a)
      })
      const picked = collected[0]
      if (picked.kind === 'video') {
        return { type: 'video', filename: picked.filename, subfolder: picked.subfolder, outputType: picked.outputType }
      }
      if (picked.kind === 'audio') {
        return { type: 'audio', filename: picked.filename, subfolder: picked.subfolder, outputType: picked.outputType }
      }
      const imageItems = collected
        .filter((c) => c.kind === 'image')
        .map((c) => ({ type: 'image', filename: c.filename, subfolder: c.subfolder, outputType: c.outputType }))
      if (imageItems.length > 0) return { type: 'images', items: imageItems }
      return null
    }

    try {
    let stalledBail = false
    // Hysteresis: once ComfyUI reports success over WS we fetch a few more
    // times if outputs haven't appeared yet (SaveVideo/ffmpeg can finish
    // writing a split second after the success event fires).
    let postSuccessTries = 0
    const MAX_POST_SUCCESS_TRIES = 8
    while (true) {
      const now = Date.now()
      const elapsed = now - startedAt
      const idleFor = now - lastActivityAt
      if (elapsed > MAX_TOTAL_MS) break
      if (!wsReportedSuccess && idleFor > IDLE_TIMEOUT_MS) {
        stalledBail = true
        break
      }
      if (wsReportedSuccess && postSuccessTries >= MAX_POST_SUCCESS_TRIES) break

      await new Promise(r => setTimeout(r, POLL_INTERVAL_MS))
      if (wsReportedSuccess) postSuccessTries += 1

      // Progress heuristic: map elapsed time onto a slow 0→90 curve until
      // we get a real completion signal. (Real fine-grained % comes from
      // the WS `progress` event stream that useComfyUI listens to.)
      const progressPct = Math.min(90, (elapsed / (15 * 60 * 1000)) * 90)
      onProgress(progressPct)

      try {
        const history = await comfyui.getHistory(promptId)
        consecutivePollErrors = 0
        // ComfyUI may return { [promptId]: { outputs } } or (for /history/id) { outputs } at top level
        const outputs = history?.[promptId]?.outputs ?? history?.outputs
        const topStatus = history?.[promptId]?.status ?? history?.status

        // Short-circuit on ComfyUI execution errors. If the prompt failed
        // (e.g. OOM, bad input, crashed custom node) ComfyUI marks the
        // history entry with status_str='error' and completed=false. The
        // old success-only check meant we kept polling for the full 10
        // minute window before giving up with a misleading "output could
        // not be detected" message. Instead, surface the real cause.
        if (topStatus && topStatus.status_str === 'error') {
          let errNodeId = null
          let errNodeType = null
          let errMessage = null
          const msgs = Array.isArray(topStatus.messages) ? topStatus.messages : []
          for (let mi = msgs.length - 1; mi >= 0; mi -= 1) {
            const entry = msgs[mi]
            if (!Array.isArray(entry) || entry.length < 2) continue
            const [evtName, evtData] = entry
            if (evtName === 'execution_error' && evtData && typeof evtData === 'object') {
              errNodeId = evtData.node_id != null ? String(evtData.node_id) : null
              errNodeType = evtData.node_type ? String(evtData.node_type) : null
              errMessage = typeof evtData.exception_message === 'string'
                ? evtData.exception_message
                : null
              break
            }
            if (evtName === 'execution_interrupted' && evtData && typeof evtData === 'object') {
              errNodeId = evtData.node_id != null ? String(evtData.node_id) : null
              errNodeType = evtData.node_type ? String(evtData.node_type) : null
              errMessage = 'Execution interrupted'
              break
            }
          }
          const nodeLabel = errNodeId
            ? `node ${errNodeId}${errNodeType ? ` (${errNodeType})` : ''}`
            : 'unknown node'
          const friendly = errMessage
            ? `ComfyUI failed at ${nodeLabel}: ${errMessage}`
            : `ComfyUI reported an execution error at ${nodeLabel}`
          try {
            window.electronAPI?.comfyLauncher?.appendLog?.({
              stream: 'event',
              text: `✗ Prompt ${String(promptId || '').slice(0, 8)}: ${friendly}`,
            })
          } catch (_) { /* ignore */ }
          console.error('[pollForResult]', friendly, { promptId, messages: msgs })
          const err = new Error(friendly)
          err.comfyNodeId = errNodeId
          err.comfyNodeType = errNodeType
          err.isComfyExecutionError = true
          throw err
        }

        if (!outputs || typeof outputs !== 'object') continue

      // ── TEXT detection: if it's a text-only workflow ──
      if (wfId === 'google-gemini-flash-lite') {
        const preferredKeys = [
          'preview_text', 'TEXT', 'text', 'STRING', 'string',
          'preview_markdown', 'markdown', 'result'
        ]
        for (const nodeOutput of Object.values(outputs)) {
          if (!nodeOutput || typeof nodeOutput !== 'object') continue
          for (const key of preferredKeys) {
            const value = nodeOutput[key]
            if (typeof value === 'string' && value.trim()) {
              return { type: 'text', text: value.trim() }
            }
            if (Array.isArray(value)) {
              const joined = value
                .map((entry) => (typeof entry === 'string' ? entry : ''))
                .join('\n')
                .trim()
              if (joined) return { type: 'text', text: joined }
            }
          }
          for (const value of Object.values(nodeOutput)) {
            if (typeof value === 'string' && value.trim()) {
              return { type: 'text', text: value.trim() }
            }
            if (Array.isArray(value)) {
              const joined = value
                .map((entry) => (typeof entry === 'string' ? entry : ''))
                .join('\n')
                .trim()
              if (joined) return { type: 'text', text: joined }
            }
          }
        }
      }

        // ── VIDEO detection: scan ALL nodes, ALL keys ──
        // Collect every matching video: multi-output templates (e.g. imported
        // graphs that save both a result and a side-by-side comparison) write
        // more than one, and returning only the first drops the real output.
        const videos = []
        const videoSignatures = new Set()
        const pushUniqueVideo = (info) => {
          if (!info?.filename) return
          const signature = `${info.filename}|${info.subfolder || ''}|${info.outputType || 'output'}`
          if (videoSignatures.has(signature)) return
          videoSignatures.add(signature)
          videos.push(info)
        }
        for (const nodeId of Object.keys(outputs)) {
          const nodeOut = outputs[nodeId]
          if (!nodeOut || typeof nodeOut !== 'object') continue

          // Check known video array keys
          for (const key of ['videos', 'gifs', 'video']) {
            const items = nodeOut[key]
            if (Array.isArray(items) && items.length > 0) {
              const info = pickBestFromItems(items, (entry) => (
                isVideoFilename(entry.filename) && matchesExpectedPrefix(entry.filename) && !isInputOutputType(entry)
              ))
              if (info) {
                console.log(`[pollForResult] Found video in node ${nodeId}.${key}:`, info)
                pushUniqueVideo(info)
              }
            }
          }

          // Check ANY array-valued key for items with video-like filenames
          for (const key of Object.keys(nodeOut)) {
            if (['videos', 'gifs', 'video'].includes(key)) continue // already checked
            const val = nodeOut[key]
            if (Array.isArray(val) && val.length > 0) {
              const info = pickBestFromItems(val, (entry) => (
                isVideoFilename(entry.filename) && matchesExpectedPrefix(entry.filename) && !isInputOutputType(entry)
              ))
              if (info && isVideoFilename(info.filename)) {
                console.log(`[pollForResult] Found video in node ${nodeId}.${key} (by extension):`, info)
                pushUniqueVideo(info)
              }
            }
          }
        }
        if (videos.length === 1) return { type: 'video', ...videos[0] }
        if (videos.length > 1) return { type: 'videos', items: videos.map((info) => ({ type: 'video', ...info })) }

        // ── IMAGE detection: scan ALL nodes, ALL keys ──
        const images = []
        const imageSignatures = new Set()
        const pushUniqueImage = (info) => {
          if (!info || !info.filename) return
          const signature = `${info.filename}|${info.subfolder || ''}|${info.outputType || 'output'}`
          if (imageSignatures.has(signature)) return
          imageSignatures.add(signature)
          images.push({ type: 'image', ...info })
        }
        for (const nodeId of Object.keys(outputs)) {
          const nodeOut = outputs[nodeId]
          if (!nodeOut || typeof nodeOut !== 'object') continue

          // Check known image key
          if (Array.isArray(nodeOut.images)) {
            for (const img of nodeOut.images) {
              const info = extractFromItem(img)
              if (
                info &&
                isImageFilename(info.filename) &&
                matchesExpectedPrefix(info.filename) &&
                !isInputOutputType(info)
              ) {
                pushUniqueImage(info)
              }
            }
          }

          // Check any other array key with image-like filenames
          for (const key of Object.keys(nodeOut)) {
            if (key === 'images') continue
            const val = nodeOut[key]
            if (Array.isArray(val) && val.length > 0) {
              for (const item of val) {
                const info = extractFromItem(item)
                if (info && isImageFilename(info.filename) && matchesExpectedPrefix(info.filename) && !isInputOutputType(info)) {
                  pushUniqueImage(info)
                }
              }
            }
          }
        }
        if (images.length > 0) {
          console.log(`[pollForResult] Found ${images.length} image(s):`, images)
          return { type: 'images', items: images }
        }

        // ── AUDIO detection: scan ALL nodes, ALL keys ──
        for (const nodeId of Object.keys(outputs)) {
          const nodeOut = outputs[nodeId]
          if (!nodeOut || typeof nodeOut !== 'object') continue

          // Check known audio key
          if (nodeOut.audio) {
            const aud = Array.isArray(nodeOut.audio) ? nodeOut.audio[0] : nodeOut.audio
            const info = extractFromItem(aud)
            if (info && matchesExpectedPrefix(info.filename) && !isInputOutputType(info)) {
              console.log(`[pollForResult] Found audio in node ${nodeId}:`, info)
              return { type: 'audio', ...info }
            }
          }

          // Check any array key with audio-like filenames
          for (const key of Object.keys(nodeOut)) {
            if (key === 'audio') continue
            const val = nodeOut[key]
            if (Array.isArray(val) && val.length > 0) {
              const info = extractFromItem(val[0])
              if (info && isAudioFilename(info.filename) && matchesExpectedPrefix(info.filename) && !isInputOutputType(info)) {
                console.log(`[pollForResult] Found audio in node ${nodeId}.${key} (by extension):`, info)
                return { type: 'audio', ...info }
              }
            }
          }
        }

        // Check status for completion - if completed but nothing found, log and keep trying briefly
        const status = history?.[promptId]?.status ?? history?.status
        if (status?.completed || status?.status_str === 'success') {
          // Log the full outputs for debugging
          console.warn('[pollForResult] Generation completed but no output detected. Full outputs:', JSON.stringify(outputs, null, 2))
          console.warn('[pollForResult] Output node keys:', Object.keys(outputs))
          for (const nodeId of Object.keys(outputs)) {
            console.warn(`[pollForResult] Node ${nodeId} keys:`, Object.keys(outputs[nodeId] || {}))
          }
          // Give it a few more tries in case outputs are still being written
          const preferVideoFallback = isSingleVideoWorkflowId(wfId)
          let retryOutputs = null
          if (Date.now() - startedAt < MAX_TOTAL_MS - 5000) {
            onProgress(92)
            await new Promise(r => setTimeout(r, 2000))
            // Re-fetch and try once more
            const retryHistory = await comfyui.getHistory(promptId)
            retryOutputs = retryHistory?.[promptId]?.outputs ?? retryHistory?.outputs
            if (retryOutputs && typeof retryOutputs === 'object') {
              // Re-run the strict scan first — outputs may have finished
              // flushing during the 2s wait.
              for (const nodeId of Object.keys(retryOutputs)) {
                const nodeOut = retryOutputs[nodeId]
                if (!nodeOut || typeof nodeOut !== 'object') continue
                for (const key of Object.keys(nodeOut)) {
                  const val = nodeOut[key]
                  if (Array.isArray(val) && val.length > 0) {
                    const info = pickBestFromItems(val, (entry) => matchesExpectedPrefix(entry.filename) && !isInputOutputType(entry))
                    if (info) {
                      console.log(`[pollForResult] Retry found result in node ${nodeId}.${key}:`, info)
                      if (isVideoFilename(info.filename)) return { type: 'video', ...info }
                      if (isAudioFilename(info.filename)) return { type: 'audio', ...info }
                      if (isImageFilename(info.filename)) return { type: 'images', items: [{ type: 'image', ...info }] }
                      if (preferVideoFallback) return { type: 'video', ...info }
                      return { type: 'images', items: [{ type: 'image', ...info }] }
                    }
                  }
                }
              }
            }
          }

          // Last resort: drop the prefix constraint. The history is already
          // scoped to this promptId, so any non-input output file in the
          // response is necessarily from *this* generation. This recovers
          // the WAN 2.2 / LTX2 "finished but could not find the video
          // output" failure mode where ComfyUI sanitizes the filename (or
          // a custom node mangles the prefix) just enough to break the
          // strict scan.
          const fallbackOutputs = retryOutputs && typeof retryOutputs === 'object' ? retryOutputs : outputs
          const fallback = scanOutputsAnyPrefix(fallbackOutputs, { preferVideo: preferVideoFallback })
          if (fallback) {
            const diag = fallback.type === 'images'
              ? `prefix-agnostic fallback matched ${fallback.items.length} image(s); first=${fallback.items[0]?.filename}`
              : `prefix-agnostic fallback matched ${fallback.type}=${fallback.filename}`
            console.warn(`[pollForResult] ${diag}. Expected prefix was "${normalizedExpectedPrefix}".`)
            try {
              window.electronAPI?.comfyLauncher?.appendLog?.({
                stream: 'event',
                text: `! Prompt ${String(promptId || '').slice(0, 8)}: output filename did not match expected prefix "${normalizedExpectedPrefix}". Recovered via fallback (${diag}).`,
              })
            } catch (_) { /* ignore */ }
            return fallback
          }

          // Absolutely nothing found. Surface enough diagnostic info for
          // the user to see in the launcher log what ComfyUI actually
          // returned — otherwise the failure is silent from the user's
          // perspective ("generation finished but output missing").
          try {
            const diagOutputs = fallbackOutputs || {}
            const nodeSummaries = Object.keys(diagOutputs).map((nodeId) => {
              const keys = Object.keys(diagOutputs[nodeId] || {})
              return `${nodeId}=[${keys.join(',') || 'empty'}]`
            })
            window.electronAPI?.comfyLauncher?.appendLog?.({
              stream: 'event',
              text: `✗ Prompt ${String(promptId || '').slice(0, 8)}: completed but no usable output found. Expected prefix "${normalizedExpectedPrefix}". Node outputs: ${nodeSummaries.join(' ') || '(none)'}`,
            })
            console.error('[pollForResult] Retry also found nothing. Outputs:', JSON.stringify(diagOutputs, null, 2))
          } catch (_) { /* ignore */ }
          break
        }

      } catch (err) {
        if (err && err.isComfyExecutionError) {
          throw err
        }
        consecutivePollErrors += 1
        console.warn(`Poll error (${consecutivePollErrors}/${maxConsecutivePollErrors}):`, err)
        if (consecutivePollErrors >= maxConsecutivePollErrors) {
          throw new Error('Lost connection to ComfyUI while waiting for generation result')
        }
      }
    }

    // Loop exited without finding output.
    if (stalledBail) {
      const minutes = Math.round(IDLE_TIMEOUT_MS / 60000)
      const msg = `ComfyUI stopped reporting progress for more than ${minutes} minutes. The generation may be stuck or ComfyUI may have crashed.`
      try {
        window.electronAPI?.comfyLauncher?.appendLog?.({
          stream: 'event',
          text: `✗ Prompt ${String(promptId || '').slice(0, 8)}: ${msg}`,
        })
      } catch (_) { /* ignore */ }
      throw new Error(msg)
    }
    return null
    } finally {
      detachWsListeners()
    }
  }

  // Save generation result to project assets
  const saveGenerationResult = async (result, wfId, job) => {
    const { assets, currentProjectHandle, importedMediaSignaturesRef, generateName, addAsset, saveProject, addComfyLog, setVoicePreviews, updateJob, buildPeopleWizardAssetName, handleCreateAngleSheetForJob, rememberLatestWorkflowPreview, finalizeStoryboardPdfBatchForJob } = getCtx()
    const targetProjectHandle = job?.originProject?.handle || currentProjectHandle
    if (!targetProjectHandle) return { didImportAny: false, importedAssets: [] }
    const importsIntoActiveProject = areProjectHandlesSame(targetProjectHandle, currentProjectHandle)
    let didImportAny = false
    const importedAssets = []

    const markImportedSignature = (type, filename, subfolder = '', outputType = 'output') => {
      if (!filename) return false
      const signature = `${type}:${filename}|${subfolder}|${outputType}`
      if (importedMediaSignaturesRef.current.has(signature)) return true
      importedMediaSignaturesRef.current.add(signature)
      return false
    }

    const jobPrompt = job?.prompt || ''
    const jobTags = job?.musicTags || ''
    const autoName = generateName(jobPrompt || jobTags || wfId)
    const directorMeta = job?.yolo && typeof job.yolo === 'object' ? { ...job.yolo } : null
    const shortFilmMeta = job?.shortFilm && typeof job.shortFilm === 'object' ? { ...job.shortFilm } : null
    const resolvedName = directorMeta
      ? buildDirectorAssetDisplayName(directorMeta, job?.workflowId || wfId)
      : autoName
    const jobDuration = job?.duration
    const jobFps = job?.fps
    const jobResolution = job?.resolution
    const jobSeed = job?.seed
    const sanitizeFolderSegment = (value, fallback = 'Workflow') => {
      const cleaned = String(value || fallback)
        .replace(/[<>:"/\\|?*\u0000-\u001F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
      return cleaned || fallback
    }
    const getWorkflowFolderName = (kind) => sanitizeFolderSegment(
      buildDirectorGeneratedFolderName(directorMeta, job?.workflowId || wfId, kind)
        || job?.workflowLabel
        || getWorkflowDisplayLabel(job?.workflowId || wfId)
        || wfId,
      'Workflow'
    )
    const generatedFolderPath = (kind) => [
      ...(GENERATED_ASSET_FOLDERS[kind] || ['Generated']),
      getWorkflowFolderName(kind),
    ]
    const requestedOutputFolderId = String(job?.folderId || job?.outputFolderId || '').trim() || null
    const activeFolderExists = (folderId) => {
      if (!folderId || !importsIntoActiveProject) return false
      return (useAssetsStore.getState().folders || []).some((folder) => folder?.id === folderId)
    }
    const getGeneratedFolderId = (kind, pathSegments) => {
      if (!importsIntoActiveProject) return null
      if (requestedOutputFolderId && activeFolderExists(requestedOutputFolderId)) return requestedOutputFolderId
      return ensureAssetFolderPath(pathSegments || generatedFolderPath(kind))
    }
    const saveImportedAssetRecord = async (assetRecord, folderPathSegments) => {
      if (importsIntoActiveProject) {
        const addedAsset = addAsset(assetRecord)
        try {
          await saveProject()
        } catch (error) {
          console.warn('Failed to immediately save generated asset to active project:', error)
        }
        return addedAsset
      }
      const persistedAsset = await appendAssetToProjectFile(targetProjectHandle, assetRecord, folderPathSegments)
      const projectLabel = job?.originProject?.name || job?.originProject?.path || 'origin project'
      addComfyLog('ok', `Imported ${assetRecord.name || assetRecord.type || 'asset'} into ${projectLabel}`)
      return persistedAsset
    }

    if (result.type === 'video' || result.type === 'videos') {
      const videoItems = (result.type === 'videos' ? result.items : [result]).filter(Boolean)
      const freshVideoItems = videoItems.filter((item) => {
        if (markImportedSignature('video', item.filename, item.subfolder, item.outputType)) {
          addComfyLog('status', `Skipped duplicate video import: ${item.filename}`)
          return false
        }
        return true
      })
      if (freshVideoItems.length === 0) {
        return { didImportAny: false, importedAssets }
      }
      const shortFilmVideoName = shortFilmMeta?.kind === 'shot-video'
        ? `VID ${String((Number(shortFilmMeta.shotIndex) || 0) + 1).padStart(2, '0')} - ${shortFilmMeta.shotTitle || 'Shot'}`
        : ''
      const generatedVideoFolderPath = generatedFolderPath('video')
      const generatedVideoFolderId = getGeneratedFolderId('video', generatedVideoFolderPath)
      for (let videoIndex = 0; videoIndex < freshVideoItems.length; videoIndex += 1) {
        const item = freshVideoItems[videoIndex]
        const videoAssetName = `${shortFilmVideoName || resolvedName}${freshVideoItems.length > 1 ? ` (${videoIndex + 1})` : ''}`
        try {
          const videoFile = await comfyui.downloadVideo(item.filename, item.subfolder, item.outputType)
          const assetInfo = await importAsset(targetProjectHandle, videoFile, 'video')
          const blobUrl = importsIntoActiveProject ? URL.createObjectURL(videoFile) : null
          const newAsset = await saveImportedAssetRecord({
            ...assetInfo,
            name: videoAssetName,
            type: 'video',
            url: blobUrl,
            prompt: jobPrompt,
            isImported: true,
            yolo: directorMeta || undefined,
            shortFilm: shortFilmMeta || undefined,
            folderId: generatedVideoFolderId,
            settings: {
              duration: jobDuration,
              fps: jobFps,
              resolution: jobResolution ? `${jobResolution.width}x${jobResolution.height}` : undefined,
              seed: jobSeed,
              inputAssetId: job?.inputAssetId || undefined,
              keyframeAssetId: job?.inputAssetId || shortFilmMeta?.keyframeAssetId || undefined,
            }
          }, generatedVideoFolderPath)
          if (newAsset) importedAssets.push(newAsset)
          didImportAny = true
          if (isElectron() && importsIntoActiveProject && currentProjectHandle && newAsset?.absolutePath) {
            enqueuePlaybackTranscode(currentProjectHandle, newAsset.id, newAsset.absolutePath).catch(() => {})
            if (isProxyPlaybackEnabled()) {
              enqueueProxyTranscode(currentProjectHandle, newAsset.id, newAsset.absolutePath).catch(() => {})
            }
          }
        } catch (err) {
          console.error('Failed to save video:', err)
          if (!importsIntoActiveProject) throw err
          // Fallback: use ComfyUI URL
          const url = comfyui.getMediaUrl(item.filename, item.subfolder, item.outputType)
          const fallbackAsset = addAsset({
            name: videoAssetName,
            type: 'video',
            url,
            prompt: jobPrompt,
            yolo: directorMeta || undefined,
            shortFilm: shortFilmMeta || undefined,
            folderId: generatedVideoFolderId,
            settings: {
              duration: jobDuration,
              fps: jobFps,
              seed: jobSeed,
              inputAssetId: job?.inputAssetId || undefined,
              keyframeAssetId: job?.inputAssetId || shortFilmMeta?.keyframeAssetId || undefined,
            }
          })
          if (fallbackAsset) importedAssets.push(fallbackAsset)
          didImportAny = true
        }
      }
    } else if (result.type === 'images') {
      let generatedImageFolderId = null
      const generatedImageFolderPath = generatedFolderPath('image')
      const rawImageItems = Array.isArray(result.items) ? result.items : []
      const uniqueImageMap = new Map()
      for (const item of rawImageItems) {
        if (!item?.filename) continue
        const filenameOnly = String(item.filename).split(/[\\/]/).pop() || String(item.filename)
        const dedupeKey = filenameOnly.toLowerCase()
        const existing = uniqueImageMap.get(dedupeKey)
        if (!existing) {
          uniqueImageMap.set(dedupeKey, item)
          continue
        }
        const existingIsOutput = String(existing.outputType || '').toLowerCase() === 'output'
        const nextIsOutput = String(item.outputType || '').toLowerCase() === 'output'
        if (!existingIsOutput && nextIsOutput) uniqueImageMap.set(dedupeKey, item)
      }
      let imageItems = Array.from(uniqueImageMap.values())
      if (job?.workflowId === 'multi-angles' || job?.workflowId === 'multi-angles-scene') {
        imageItems = imageItems.slice(0, 8)
      }
      const shortFilmKeyframeName = shortFilmMeta?.kind === 'shot-keyframe'
        ? `KF ${String((Number(shortFilmMeta.shotIndex) || 0) + 1).padStart(2, '0')} - ${shortFilmMeta.shotTitle || 'Shot'}`
        : ''
      const peopleWizardAssetPrefix = String(job?.peopleWizard?.assetPrefix || '').trim()
      for (let imageIndex = 0; imageIndex < imageItems.length; imageIndex += 1) {
        const img = imageItems[imageIndex]
        if (markImportedSignature('image', img.filename, img.subfolder, img.outputType)) continue
        if (!generatedImageFolderId) {
          generatedImageFolderId = getGeneratedFolderId('image', generatedImageFolderPath)
        }
        try {
          const imageFile = await comfyui.downloadImage(img.filename, img.subfolder, img.outputType)
          const assetInfo = await importAsset(targetProjectHandle, imageFile, 'images')
          const blobUrl = importsIntoActiveProject ? URL.createObjectURL(imageFile) : null
          const wizardImageName = peopleWizardAssetPrefix ? buildPeopleWizardAssetName(peopleWizardAssetPrefix, 'image', resolvedName) : ''
          const baseImageName = wizardImageName || shortFilmKeyframeName || resolvedName
          const imageName = imageItems.length > 1 ? `${baseImageName}_I${imageIndex + 1}` : baseImageName
          const newAsset = await saveImportedAssetRecord({
            ...assetInfo,
            name: imageName,
            type: 'image',
            url: blobUrl,
            prompt: jobPrompt,
            isImported: true,
            yolo: directorMeta || undefined,
            shortFilm: shortFilmMeta || undefined,
            peopleWizard: job?.peopleWizard || undefined,
            folderId: generatedImageFolderId,
          }, generatedImageFolderPath)
          if (newAsset) importedAssets.push(newAsset)
          didImportAny = true
        } catch (err) {
          console.warn('Failed to save image:', err)
          if (!importsIntoActiveProject) throw err
          const url = comfyui.getMediaUrl(img.filename, img.subfolder, img.outputType)
          const wizardImageName = peopleWizardAssetPrefix ? buildPeopleWizardAssetName(peopleWizardAssetPrefix, 'image', resolvedName) : ''
          const baseImageName = wizardImageName || shortFilmKeyframeName || resolvedName
          const imageName = imageItems.length > 1 ? `${baseImageName}_I${imageIndex + 1}` : baseImageName
          const fallbackAsset = addAsset({
            name: imageName,
            type: 'image',
            url,
            prompt: jobPrompt,
            yolo: directorMeta || undefined,
            shortFilm: shortFilmMeta || undefined,
            peopleWizard: job?.peopleWizard || undefined,
            folderId: generatedImageFolderId,
          })
          if (fallbackAsset) importedAssets.push(fallbackAsset)
          didImportAny = true
        }
      }
    } else if (result.type === 'audio') {
      // Voice audition clip: cache the bytes globally (localStorage) keyed by
      // voice name and skip the normal project-asset save, so previews persist
      // across projects without cluttering any one project.
      if (directorMeta?.stage === 'voice-preview') {
        const voiceName = directorMeta?.voicePreviewVoice || job?.elevenLabsTts?.voice || ''
        try {
          const url = comfyui.getMediaUrl(result.filename, result.subfolder, result.outputType)
          const resp = await fetch(url)
          const blob = await resp.blob()
          const dataUrl = await blobToDataUrl(blob)
          if (voiceName && dataUrl) {
            setVoicePreviews((prev) => {
              const next = { ...prev, [voiceName]: dataUrl }
              try { localStorage.setItem(VOICE_PREVIEW_STORAGE_KEY, JSON.stringify(next)) } catch (_) { /* ignore quota */ }
              return next
            })
          }
          return { didImportAny: true, importedAssets: [] }
        } catch (err) {
          throw new Error(`Failed to cache voice preview: ${err?.message || err}`)
        }
      }
      if (markImportedSignature('audio', result.filename, result.subfolder, result.outputType)) {
        addComfyLog('status', `Skipped duplicate audio import: ${result.filename}`)
        return { didImportAny: false, importedAssets }
      }
      const generatedAudioFolderPath = generatedFolderPath('audio')
      const generatedAudioFolderId = getGeneratedFolderId('audio', generatedAudioFolderPath)
      const shortFilmVoiceName = shortFilmMeta?.kind === 'dialogue-voice'
        ? `VO ${String((Number(shortFilmMeta.lineIndex) || 0) + 1).padStart(2, '0')} - ${shortFilmMeta.speaker || 'Character'}`
        : ''
      try {
        const url = comfyui.getMediaUrl(result.filename, result.subfolder, result.outputType)
        const resp = await fetch(url)
        const blob = await resp.blob()
        const file = new File([blob], result.filename, { type: 'audio/mpeg' })
        const assetInfo = await importAsset(targetProjectHandle, file, 'audio')
        const blobUrl = importsIntoActiveProject ? URL.createObjectURL(file) : null
        const newAsset = await saveImportedAssetRecord({
          ...assetInfo,
          name: shortFilmVoiceName || (directorMeta ? resolvedName : autoName),
          type: 'audio',
          url: blobUrl,
          prompt: jobPrompt || jobTags,
          isImported: true,
          yolo: directorMeta || undefined,
          shortFilm: shortFilmMeta || undefined,
          folderId: generatedAudioFolderId,
          settings: { duration: job?.musicDuration, bpm: job?.bpm, keyscale: job?.keyscale, musicTags: jobTags || undefined, voice: shortFilmMeta?.voicePreset || job?.elevenLabsTts?.voice }
        }, generatedAudioFolderPath)
        if (newAsset) importedAssets.push(newAsset)
        didImportAny = true
      } catch (err) {
        console.warn('Failed to save audio:', err)
        if (!importsIntoActiveProject) throw err
        const url = comfyui.getMediaUrl(result.filename, result.subfolder, result.outputType)
        const fallbackAsset = addAsset({
          name: shortFilmVoiceName || (directorMeta ? resolvedName : autoName),
          type: 'audio',
          url,
          prompt: jobPrompt || jobTags,
          yolo: directorMeta || undefined,
          shortFilm: shortFilmMeta || undefined,
          folderId: generatedAudioFolderId,
          settings: { duration: job?.musicDuration, bpm: job?.bpm, musicTags: jobTags || undefined },
        })
        if (fallbackAsset) importedAssets.push(fallbackAsset)
        didImportAny = true
      }
    }
    return { didImportAny, importedAssets }
  }

  const runJob = async (job) => {
    const { assets, currentProjectHandle, importedMediaSignaturesRef, generateName, addAsset, saveProject, addComfyLog, setVoicePreviews, updateJob, buildPeopleWizardAssetName, handleCreateAngleSheetForJob, rememberLatestWorkflowPreview, finalizeStoryboardPdfBatchForJob } = getCtx()
    updateJob(job.id, { status: 'uploading', progress: 5, error: null })
    let importedAssets = []

    try {
      let uploadedFilename = null
      let uploadedVideoFilename = null
      let referenceFilenames = []
      // Real pixel dimensions of everything uploaded as an image, keyed by the
      // uploaded filename. Generated assets don't record width/height, so these
      // are measured from the file itself rather than read off the asset.
      const referenceImageSizes = {}
      const recordUploadedImageSize = async (uploadedName, file, asset = null) => {
        if (!uploadedName || !file) return
        const measured = await measureImageFileDimensions(file)
        const width = Number(measured?.width ?? asset?.settings?.width ?? asset?.width)
        const height = Number(measured?.height ?? asset?.settings?.height ?? asset?.height)
        if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) {
          referenceImageSizes[uploadedName] = { width, height }
        }
      }
      let assetFieldFilenames = {}
      const outputToken = String(job.id || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '_')
      const originProjectHandle = job?.originProject?.handle || currentProjectHandle
      const findJobAsset = (assetId, snapshotKey) => {
        if (!assetId) return null
        const liveAsset = assets.find((asset) => asset.id === assetId)
        if (liveAsset) return liveAsset
        if (snapshotKey && job?.sourceAssets?.[snapshotKey]?.id === assetId) {
          return job.sourceAssets[snapshotKey]
        }
        if (snapshotKey && job?.sourceAssets?.assetFields?.[snapshotKey]?.id === assetId) {
          return job.sourceAssets.assetFields[snapshotKey]
        }
        return null
      }
      const getJobAssetUrl = async (asset) => {
        if (!asset) return null
        if (asset.path && originProjectHandle) {
          try {
            return await getProjectFileUrl(originProjectHandle, asset.path)
          } catch (_) {
            // Fall back to the session URL below if the project file URL cannot be resolved.
          }
        }
        return asset.url || null
      }
      const getJobAssetPath = async (asset) => {
        if (!asset) return null
        if (asset.absolutePath) return asset.absolutePath
        if (asset.path && typeof originProjectHandle === 'string' && window.electronAPI?.pathJoin) {
          try {
            return await window.electronAPI.pathJoin(originProjectHandle, asset.path)
          } catch (_) {
            return null
          }
        }
        return null
      }
      const getUploadExtension = (asset, blob, fallbackName) => {
        const candidates = [fallbackName, asset?.path, asset?.name].filter(Boolean)
        for (const candidate of candidates) {
          const match = String(candidate).match(/\.([a-zA-Z0-9]{1,8})(?:[?#].*)?$/)
          if (match) return `.${match[1].toLowerCase()}`
        }
        const mimeType = blob?.type || asset?.mimeType || ''
        if (mimeType.includes('jpeg')) return '.jpg'
        if (mimeType.includes('png')) return '.png'
        if (mimeType.includes('webp')) return '.webp'
        if (mimeType.includes('gif')) return '.gif'
        if (mimeType.includes('mp4')) return '.mp4'
        if (mimeType.includes('mpeg')) return '.mp3'
        if (mimeType.includes('wav')) return '.wav'
        return ''
      }
      const getSafeUploadName = (asset, blob, fallbackName) => {
        const fallback = fallbackName || `asset_${Date.now()}`
        const extension = getUploadExtension(asset, blob, fallback)
        const rawBase = String(asset?.name || fallback)
          .replace(/\.[a-zA-Z0-9]{1,8}$/, '')
          .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
          .replace(/\s+/g, '_')
          .replace(/_+/g, '_')
          .replace(/^_+|_+$/g, '')
        const base = rawBase || String(fallback).replace(/\.[a-zA-Z0-9]{1,8}$/, '') || 'asset'
        return `${base.slice(0, 80)}${extension}`
      }
      const createFileFromJobAsset = async (asset, fallbackName) => {
        const assetUrl = await getJobAssetUrl(asset)
        if (!assetUrl) return null
        const resp = await fetch(assetUrl)
        if (!resp.ok) throw new Error(`Could not read asset ${asset.name || fallbackName}`)
        const blob = await resp.blob()
        return new File([blob], getSafeUploadName(asset, blob, fallbackName), {
          type: blob.type || asset.mimeType || 'application/octet-stream',
        })
      }
      const createFileFromPath = async (filePath, fallbackName, mimeType = 'application/octet-stream') => {
        if (!filePath || !window.electronAPI?.readFileAsBuffer) return null
        const result = await window.electronAPI.readFileAsBuffer(filePath)
        if (!result?.success || !result.data) {
          throw new Error(result?.error || `Could not read file ${fallbackName || filePath}`)
        }
        let filename = fallbackName || 'asset'
        if (!fallbackName && window.electronAPI?.pathBasename) {
          try {
            filename = await window.electronAPI.pathBasename(filePath)
          } catch (_) {
            filename = 'asset'
          }
        }
        return new File([result.data], filename, { type: mimeType })
      }
      const importedJobEntry = job.importedTemplate
        ? job.importedTemplate
        : isImportedWorkflowId(job.workflowId)
          ? getImportedWorkflowEntry(job.workflowId)
          : null
      const outputPrefix = importedJobEntry ? (
        `${importedJobEntry.manifest?.outputType === 'image'
          ? 'image'
          : importedJobEntry.manifest?.outputType === 'audio'
            ? 'audio'
          : 'video'}/velorn_${outputToken}`
      ) : (
        isSingleVideoWorkflowId(job.workflowId) ||
        job.workflowId === 'ltx23-t2v' ||
        job.workflowId === 'wan22-t2v' ||
        job.workflowId === 'seedance2-t2v' ||
        job.workflowId === 'seedance2-mini-r2v' ||
        job.workflowId === 'seedance2-flf2v' ||
        job.workflowId === 'seedance2-r2v' ||
        job.workflowId === 'minimax-h3-r2v' ||
        job.workflowId === TOPAZ_VIDEO_UPSCALE_WORKFLOW_ID
          ? `video/director_${outputToken}`
          : (
            job.workflowId === 'image-edit' ||
            job.workflowId === 'longcat-image-edit' ||
            job.workflowId === 'image-edit-model-product' ||
            job.workflowId === 'seedream-5-lite-image-edit' ||
            job.workflowId === 'z-image-turbo' ||
            job.workflowId === 'longcat-text-to-image' ||
            job.workflowId === 'ernie-image-turbo' ||
            job.workflowId === 'flux2-text-to-image' ||
            job.workflowId === 'nano-banana-2' ||
            job.workflowId === 'gpt-image-2-t2i' ||
            job.workflowId === 'gpt-image-2-edit' ||
            job.workflowId === GPT_IMAGE_2_UGC_KEYFRAME_WORKFLOW_ID ||
            job.workflowId === 'grok-text-to-image' ||
            job.workflowId === 'nano-banana-pro' ||
            job.workflowId === CUSTOM_GENERATE_IMAGE_WORKFLOW_ID ||
            job.workflowId === CUSTOM_AD_KEYFRAME_WORKFLOW_ID ||
            job.workflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID ||
            job.workflowId === CUSTOM_SHORT_FILM_KEYFRAME_WORKFLOW_ID
          )
            ? `image/velorn_${outputToken}`
            : (
              job.workflowId === 'sonilo-v2m' || job.workflowId === ELEVENLABS_TTS_WORKFLOW_ID
              ? `audio/velorn_${outputToken}`
                : ''
            )
      )
      const peopleWizardPrefix = slugifyNameToken(job?.peopleWizard?.assetPrefix || '', { fallback: '', maxLength: 48 })
    const peopleWizardImagePrefix = peopleWizardPrefix ? `image/${peopleWizardPrefix}_${outputToken}` : ''
      const maybeFinalizePeopleWizardJob = async (jobRecord, currentImportedAssets) => {
        if (!jobRecord?.peopleWizard?.autoCreateAngleSheet) return currentImportedAssets
        if (!['multi-angles', 'multi-angles-scene'].includes(String(jobRecord.workflowId || '').trim())) return currentImportedAssets
        const resultAssetIds = (currentImportedAssets || []).map((asset) => asset?.id).filter(Boolean)
        if (resultAssetIds.length === 0) return currentImportedAssets
        const sheetAsset = await handleCreateAngleSheetForJob({
          ...jobRecord,
          resultAssetIds,
          resultAssets: currentImportedAssets,
        })
        if (!sheetAsset) return currentImportedAssets
        updateJob(jobRecord.id, { resultAssetIds: [sheetAsset.id] })
        return [sheetAsset]
      }

      if (job.promptId) {
        markPromptHandledByApp(job.promptId)
        updateJob(job.id, {
          status: 'running',
          progress: Math.max(Number(job.progress) || 0, 45),
          error: null,
        })
        addComfyLog('status', `Reconnected to prompt ${String(job.promptId).slice(0, 8)}…`)
        const result = await pollForResult(job.promptId, job.workflowId, (p) => {
          updateJob(job.id, (prev) => ({
            ...prev,
            progress: Math.max(prev.progress || 0, p)
          }))
        }, outputPrefix)

        if (result) {
          if (result.type === 'text') {
            updateJob(job.id, {
              status: 'done',
              progress: 100,
              textOutput: result.text,
            })
          } else {
            updateJob(job.id, { status: 'saving', progress: 95 })
            const saveResult = await saveGenerationResult(result, job.workflowId, job)
            importedAssets = saveResult?.importedAssets || []
            if (!saveResult?.didImportAny) {
              throw new Error('Generation returned a stale/duplicate output; job was not imported. Queue paused for safety.')
            }
            importedAssets = await maybeFinalizePeopleWizardJob(job, importedAssets)
            rememberLatestWorkflowPreview(job, importedAssets)
            updateJob(job.id, {
              status: 'done',
              progress: 100,
              restoredFromLedger: false,
              resultAssetIds: importedAssets.map((asset) => asset?.id).filter(Boolean),
            })
          }
        } else {
          const msg = 'Generation finished but the output could not be detected'
          addComfyLog('error', msg)
          updateJob(job.id, {
            status: 'error',
            error: msg,
            progress: 0,
            restoredFromLedger: false,
          })
        }
        return
      }

      // Upload input media if needed
      if (job.needsImage) {
        let fileToUpload = null
        if (job.inputFromTimelineFrame) {
          const frame = useFrameForAIStore.getState().frame
          fileToUpload = frame?.file
          if (!fileToUpload) throw new Error('Timeline frame not available')
        } else {
          const inputAsset = findJobAsset(job.inputAssetId, 'input')
          if (!inputAsset) {
            throw new Error('Input asset not found')
          }
          if (job.inputAssetType === 'video') {
            if (inputAsset.type !== 'video') throw new Error('Selected input must be a video')
            fileToUpload = await createFileFromJobAsset(inputAsset, `input_video_${Date.now()}.mp4`)
          } else if (inputAsset.type === 'video') {
            const inputUrl = await getJobAssetUrl(inputAsset)
            if (!inputUrl) throw new Error('Input video is not accessible')
            fileToUpload = await extractFrameAsFile(inputUrl, job.frameTime || 0, `frame_${Date.now()}.png`)
          } else if (inputAsset.type === 'image') {
            fileToUpload = await createFileFromJobAsset(inputAsset, `input_${Date.now()}.png`)
          }
          if (!fileToUpload) throw new Error('Unsupported input asset')
        }

        const uploadResult = await comfyui.uploadFile(fileToUpload)
        if (job.inputAssetType === 'video') {
          uploadedVideoFilename = uploadResult?.name || fileToUpload.name
        } else {
          uploadedFilename = uploadResult?.name || fileToUpload.name
          // The input image doubles as the reference for edit-style cloud
          // workflows, so it needs its dimensions recorded too.
          await recordUploadedImageSize(uploadedFilename, fileToUpload, null)
        }
      }

      // Music-video-shot workflow needs the song audio uploaded once per job.
      // It lives on the job as musicAudioAssetId; we grab the asset, fetch it,
      // upload it to Comfy's input folder, and keep the returned filename so
      // the modifier can reference it on the LoadAudio node.
      let uploadedAudioFilename = null
      const audioUploadAssetId = job.workflowId === MUSIC_VIDEO_SHOT_WORKFLOW_ID || job.workflowId === CUSTOM_MUSIC_VIDEO_WORKFLOW_ID
        ? job.musicAudioAssetId
        : (job.workflowId === 'ltx23-ia2v' || job.workflowId === 'ltx23-id-lora' || job.workflowId === SHORT_FILM_DIALOGUE_VIDEO_WORKFLOW_ID ? job.audioAssetId : null)
      if (audioUploadAssetId) {
        const audioAsset = findJobAsset(audioUploadAssetId, 'audio')
        if (!audioAsset) {
          throw new Error(job.workflowId === MUSIC_VIDEO_SHOT_WORKFLOW_ID || job.workflowId === CUSTOM_MUSIC_VIDEO_WORKFLOW_ID
            ? 'Audio asset not found — re-select the song/voiceover in Director setup and rebuild the plan.'
            : 'Audio asset not found — re-select conditioning audio and queue again.')
        }
        const shouldTrimMusicAudio = job.workflowId === CUSTOM_MUSIC_VIDEO_WORKFLOW_ID
        let cleanupPath = null
        try {
          let file = null
          if (shouldTrimMusicAudio) {
            if (!isElectron() || !window.electronAPI?.trimAudioSegment) {
              throw new Error('Shot audio trimming requires the Electron app.')
            }
            const sourcePath = await getJobAssetPath(audioAsset)
            if (!sourcePath) {
              throw new Error('Could not find the local song audio file to trim.')
            }
            const shotStart = Math.max(0, Number(job?.musicShot?.audioStart) || 0)
            const shotDuration = Math.max(0.25, Number(job.duration || job?.musicShot?.length || 0) || 0)
            const trimResult = await window.electronAPI.trimAudioSegment({
              inputPath: sourcePath,
              startSeconds: shotStart,
              durationSeconds: shotDuration,
              outputName: `custom_music_${outputToken}_audio.wav`,
              timeoutMs: 90000,
            })
            if (!trimResult?.success || !trimResult.outputPath) {
              throw new Error(trimResult?.error || 'Could not trim shot audio.')
            }
            cleanupPath = trimResult.outputPath
            file = await createFileFromPath(trimResult.outputPath, `custom_music_${outputToken}_audio.wav`, 'audio/wav')
          } else {
            file = await createFileFromJobAsset(audioAsset, `audio_${Date.now()}.mp3`)
          }
          if (!file) throw new Error('Audio asset is not accessible')
          const uploadResult = await comfyui.uploadFile(file)
          uploadedAudioFilename = uploadResult?.name || file.name
        } catch (audioError) {
          throw new Error(`Failed to upload audio: ${audioError?.message || audioError}`)
        } finally {
          if (cleanupPath && window.electronAPI?.deleteFile) {
            window.electronAPI.deleteFile(cleanupPath).catch(() => {})
          }
        }
      }

      if (job.assetFieldIds && typeof job.assetFieldIds === 'object') {
        for (const [fieldId, assetId] of Object.entries(job.assetFieldIds)) {
          const asset = findJobAsset(assetId, fieldId)
          if (!asset) throw new Error(`Asset not found for ${fieldId}`)
          try {
            const fallbackName = `${fieldId}_${Date.now()}${asset.type === 'video' ? '.mp4' : asset.type === 'audio' ? '.mp3' : '.png'}`
            const file = await createFileFromJobAsset(asset, fallbackName)
            if (!file) throw new Error('Asset is not accessible')
            const uploadResult = await comfyui.uploadFile(file)
            assetFieldFilenames[fieldId] = uploadResult?.name || file.name
          } catch (assetError) {
            throw new Error(`Failed to upload ${fieldId}: ${assetError?.message || assetError}`)
          }
        }
      }

      // Upload optional reference images for workflows that support them
      const supportsReferenceImages = (
        job.workflowId === 'image-edit' ||
        job.workflowId === 'image-edit-model-product' ||
        job.workflowId === 'seedream-5-lite-image-edit' ||
        job.workflowId === 'grok-text-to-image' ||
        job.workflowId === 'grok-image-quality' ||
        job.workflowId === 'nano-banana-2' ||
        job.workflowId === 'nano-banana-pro' ||
        job.workflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID ||
        job.workflowId === CUSTOM_SHORT_FILM_KEYFRAME_WORKFLOW_ID
      )
      if (supportsReferenceImages && (job.referenceAssetId1 || job.referenceAssetId2)) {
        for (const [index, refId] of [job.referenceAssetId1, job.referenceAssetId2].entries()) {
          if (!refId) {
            referenceFilenames.push(null)
            continue
          }
          const refAsset = findJobAsset(refId, index === 0 ? 'reference1' : 'reference2')
          if (!refAsset || refAsset.type !== 'image') {
            referenceFilenames.push(null)
            continue
          }
          try {
            const file = await createFileFromJobAsset(refAsset, `ref_${Date.now()}.png`)
            if (!file) {
              referenceFilenames.push(null)
              continue
            }
            const uploadResult = await comfyui.uploadFile(file)
            const uploadedName = uploadResult?.name || file.name
            referenceFilenames.push(uploadedName)
            // Some cloud models constrain reference aspect ratio.
            await recordUploadedImageSize(uploadedName, file, refAsset)
          } catch (_) {
            referenceFilenames.push(null)
          }
        }
      }

      // Load workflow JSON
      updateJob(job.id, { status: 'configuring', progress: 20 })
      let workflowJson = null
      if (
        job.workflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
        || job.workflowId === CUSTOM_AD_KEYFRAME_WORKFLOW_ID
        || job.workflowId === CUSTOM_MUSIC_VIDEO_WORKFLOW_ID
        || job.workflowId === CUSTOM_SHORT_FILM_KEYFRAME_WORKFLOW_ID
        || job.workflowId === CUSTOM_SHORT_FILM_VIDEO_WORKFLOW_ID
        || job.workflowId === CUSTOM_GENERATE_IMAGE_WORKFLOW_ID
        || job.workflowId === CUSTOM_GENERATE_VIDEO_WORKFLOW_ID
      ) {
        try {
          workflowJson = JSON.parse(String(job?.customWorkflow?.jsonText || ''))
        } catch (error) {
          throw new Error(`Custom workflow JSON is invalid: ${error?.message || error}`)
        }
      } else if (job.customLibraryWorkflowJson) {
        try {
          workflowJson = JSON.parse(job.customLibraryWorkflowJson)
        } catch (error) {
          throw new Error(`Custom library workflow JSON is invalid: ${error?.message || error}`)
        }
      } else if (isImportedWorkflowId(job.workflowId)) {
        const importedEntry = getImportedWorkflowEntry(job.workflowId)
        const read = importedEntry?.workflowPath && window.electronAPI?.readFile
          ? await window.electronAPI.readFile(importedEntry.workflowPath, { encoding: 'utf8' })
          : null
        if (!read?.success || !read.data) {
          throw new Error(read?.error || 'Could not read the imported workflow file. Try re-importing the template.')
        }
        try {
          workflowJson = JSON.parse(read.data)
        } catch (error) {
          throw new Error(`Imported workflow file is corrupt: ${error?.message || error}. Re-import the template.`)
        }
      } else {
        const workflowPath = BUILTIN_WORKFLOW_PATHS[job.workflowId]
        if (!workflowPath) throw new Error('Unknown workflow: ' + job.workflowId)

        const resp = await fetch(workflowPath)
        if (!resp.ok) throw new Error(`Failed to load workflow file: ${workflowPath} (${resp.status})`)
        const workflowText = await resp.text()
        try {
          workflowJson = JSON.parse(workflowText)
        } catch {
          const snippet = workflowText.trim().slice(0, 120)
          throw new Error(
            `Workflow file is not valid JSON: ${workflowPath}. Response starts with: ${snippet || '(empty response)'}`
          )
        }
      }

      // Modify workflow based on type
      updateJob(job.id, { status: 'configuring', progress: 30 })
      const {
        modifyWAN22Workflow,
        modifyLTX23I2VWorkflow,
        modifyLTX23IA2VWorkflow,
        modifyLTX23IdLoraWorkflow,
        modifyMultipleAnglesWorkflow,
        modifyQwenImageEdit2509Workflow,
        modifyCustomKeyframeWorkflow,
        modifyCustomVideoWorkflow,
        modifyZImageTurboWorkflow,
        modifyNanoBanana2Workflow,
        modifyOpenAIGPTImage2Workflow,
        modifySeedance2Workflow,
        modifyMinimaxH3ReferenceWorkflow,
        modifySoniloVideoToMusicWorkflow,
        modifyGrokTextToImageWorkflow,
        modifySeedream5LiteImageEditWorkflow,
        modifyGrokVideoI2VWorkflow,
        modifyViduQ2I2VWorkflow,
        modifyKlingO3I2VWorkflow,
        modifyMusicWorkflow,
        modifyMusicVideoShotWorkflow,
        modifyElevenLabsTextToSpeechWorkflow,
        modifyLocalApiWorkflow,
        modifyFrameInterpolationWorkflow,
        modifyTopazVideoUpscaleWorkflow,
        modifyGeminiPromptWorkflow,
        GROK_IMAGE_MODELS,
        isSeedreamReferenceAspectValid,
      } = await import('../services/comfyui')

      let modifiedWorkflow = null
      switch (job.workflowId) {
        case 'wan22-i2v':
          modifiedWorkflow = modifyWAN22Workflow(workflowJson, {
            prompt: job.prompt,
            negativePrompt: job.negativePrompt,
            inputImage: uploadedFilename,
            width: job.resolution?.width,
            height: job.resolution?.height,
            frames: Math.round(job.duration * job.fps) + 1,
            fps: job.fps,
            seed: job.seed,
            filenamePrefix: outputPrefix || 'video/Velorn_wan',
            qualityPreset: job.wanQualityPreset || 'balanced',
          })
          break
        case 'ltx23-i2v':
          // Log the exact positive prompt we hand to LTX (node 320:319) so it can
          // be inspected in the ComfyUI log panel. If prompt_enhance is ON, the
          // gemma-rewritten version is computed inside ComfyUI — see its PreviewAny node.
          addComfyLog('status', `LTX 2.3 prompt sent →\n${String(job.prompt || '').slice(0, 4000)}`)
          modifiedWorkflow = modifyLTX23I2VWorkflow(workflowJson, {
            prompt: job.prompt,
            negativePrompt: job.negativePrompt,
            inputImage: uploadedFilename,
            width: job.resolution?.width,
            height: job.resolution?.height,
            frames: Math.round(job.duration * job.fps) + 1,
            fps: job.fps,
            seed: job.seed,
            filenamePrefix: outputPrefix || 'video/ltx23_i2v',
          })
          break
        case 'ltx23-ia2v':
        case SHORT_FILM_DIALOGUE_VIDEO_WORKFLOW_ID:
          modifiedWorkflow = modifyLTX23IA2VWorkflow(workflowJson, {
            prompt: job.prompt,
            negativePrompt: job.negativePrompt,
            inputImage: uploadedFilename,
            inputAudio: uploadedAudioFilename,
            width: job.resolution?.width,
            height: job.resolution?.height,
            duration: job.duration,
            fps: job.fps,
            seed: job.seed,
            filenamePrefix: outputPrefix || (job.workflowId === SHORT_FILM_DIALOGUE_VIDEO_WORKFLOW_ID ? 'video/short_film_dialogue_ltx23' : 'video/ltx23_ia2v'),
          })
          break
        case 'ltx23-id-lora':
          modifiedWorkflow = modifyLTX23IdLoraWorkflow(workflowJson, {
            prompt: job.prompt,
            negativePrompt: job.negativePrompt,
            inputImage: uploadedFilename,
            inputAudio: uploadedAudioFilename,
            width: job.resolution?.width,
            height: job.resolution?.height,
            duration: job.duration,
            fps: job.fps,
            seed: job.seed,
            filenamePrefix: outputPrefix || 'video/ltx23_id_lora',
          })
          break
        case 'frame-interpolation':
          modifiedWorkflow = modifyFrameInterpolationWorkflow(workflowJson, {
            inputVideo: uploadedVideoFilename,
            interpolationMultiplier: job.interpolationMultiplier || 4,
            enableFpsMultiplier: job.enableFpsMultiplier,
            filenamePrefix: outputPrefix || 'video/frame_interpolation',
          })
          break
        case TOPAZ_VIDEO_UPSCALE_WORKFLOW_ID:
          modifiedWorkflow = modifyTopazVideoUpscaleWorkflow(workflowJson, {
            inputVideo: uploadedVideoFilename,
            filenamePrefix: outputPrefix || 'video/topaz_video_upscale',
          })
          break
        case MUSIC_VIDEO_SHOT_WORKFLOW_ID: {
          // Music-video shot: a single audio-conditioned LTX 2.3 render.
          // The audio has already been uploaded above (uploadedAudioFilename)
          // and the reference still was uploaded via the normal image path
          // (uploadedFilename).
          // The USE_VOCALS_ONLY switch flips on when the user selected a
          // mixed_track and the shot needs vocal alignment — we don't run
          // the vocal-extract preprocessing step yet (next session), so for
          // mixed_track we lean on the workflow's built-in vocal-only mode.
          const audioKind = String(job.musicAudioKind || 'vocal_stem')
          const shotNeedsVocalAlignment = Boolean(job.musicShot?.shotType
            && getMusicVideoShotTypeOption(job.musicShot.shotType)?.needsVocalAlignment)
          const useVocalsOnly = audioKind === 'mixed_track' && shotNeedsVocalAlignment
          modifiedWorkflow = modifyMusicVideoShotWorkflow(workflowJson, {
            shot: {
              ...job.musicShot,
              seed: job.seed,
            },
            inputImage: uploadedFilename,
            inputAudio: uploadedAudioFilename,
            useVocalsOnly,
            width: job.resolution?.width,
            height: job.resolution?.height,
            fps: job.fps,
            negativePrompt: job.negativePrompt,
            filenamePrefix: outputPrefix || 'video/music_shot',
          })
          break
        }
        case CUSTOM_MUSIC_VIDEO_WORKFLOW_ID:
          modifiedWorkflow = modifyCustomVideoWorkflow(workflowJson, {
            prompt: job.prompt,
            inputImage: uploadedFilename,
            inputAudio: uploadedAudioFilename,
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            fps: job.fps,
            duration: job.duration,
            filenamePrefix: outputPrefix || 'video/custom_music',
          })
          break
        case CUSTOM_SHORT_FILM_VIDEO_WORKFLOW_ID:
          modifiedWorkflow = modifyCustomVideoWorkflow(workflowJson, {
            prompt: job.prompt,
            inputImage: uploadedFilename,
            inputAudio: uploadedAudioFilename,
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            fps: job.fps,
            duration: job.duration,
            filenamePrefix: outputPrefix || 'video/custom_short_film',
          })
          break
        case CUSTOM_GENERATE_VIDEO_WORKFLOW_ID:
          modifiedWorkflow = modifyCustomVideoWorkflow(workflowJson, {
            requireInputImage: false,
            prompt: job.prompt,
            inputImage: assetFieldFilenames.customInputImage || uploadedFilename || '',
            inputAudio: assetFieldFilenames.customAudioAsset || uploadedAudioFilename || '',
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            fps: job.fps,
            duration: job.duration,
            filenamePrefix: outputPrefix || 'video/custom_generate',
          })
          break
        case 'kling-o3-i2v':
          modifiedWorkflow = modifyKlingO3I2VWorkflow(workflowJson, {
            prompt: job.prompt,
            inputImage: uploadedFilename,
            width: job.resolution?.width,
            height: job.resolution?.height,
            duration: job.duration,
            frames: Math.round(job.duration * job.fps) + 1,
            fps: job.fps,
            seed: job.seed,
            generateAudio: false,
            filenamePrefix: outputPrefix || 'video/kling_o3_i2v',
          })
          break
        case 'grok-video-i2v':
          modifiedWorkflow = modifyGrokVideoI2VWorkflow(workflowJson, {
            prompt: job.prompt,
            inputImage: uploadedFilename,
            width: job.resolution?.width,
            height: job.resolution?.height,
            duration: job.duration,
            seed: job.seed,
            filenamePrefix: outputPrefix || 'video/grok_video_i2v',
          })
          break
        case 'vidu-q2-i2v':
          modifiedWorkflow = modifyViduQ2I2VWorkflow(workflowJson, {
            prompt: job.prompt,
            inputImage: uploadedFilename,
            width: job.resolution?.width,
            height: job.resolution?.height,
            duration: job.duration,
            seed: job.seed,
            filenamePrefix: outputPrefix || 'video/vidu_q2_i2v',
          })
          break
        case 'seedance2-t2v':
        case 'seedance2-mini-t2v':
        case 'seedance2-mini-r2v':
        case 'seedance2-flf2v':
        case 'seedance2-r2v': {
          const seedanceAssetFilenames = { ...assetFieldFilenames }
          if (job.workflowId === SEEDANCE_UGC_VIDEO_WORKFLOW_ID && uploadedFilename) {
            seedanceAssetFilenames.referenceImage1 = uploadedFilename
          }
          modifiedWorkflow = modifySeedance2Workflow(workflowJson, {
            prompt: job.prompt,
            width: job.resolution?.width,
            height: job.resolution?.height,
            duration: job.duration,
            seed: job.seed,
            assetFilenames: seedanceAssetFilenames,
            generateAudio: job.generateAudio !== undefined ? Boolean(job.generateAudio) : true,
            filenamePrefix: outputPrefix || `video/${job.workflowId}`,
          })
          break
        }
        case 'minimax-h3-r2v': {
          modifiedWorkflow = modifyMinimaxH3ReferenceWorkflow(workflowJson, {
            prompt: job.prompt,
            width: job.resolution?.width,
            height: job.resolution?.height,
            duration: job.duration,
            seed: job.seed,
            assetFilenames: assetFieldFilenames,
            filenamePrefix: outputPrefix || `video/${job.workflowId}`,
          })
          break
        }
        case 'multi-angles':
        case 'multi-angles-scene':
          modifiedWorkflow = modifyMultipleAnglesWorkflow(workflowJson, {
            inputImage: uploadedFilename,
            seed: job.seed,
          })
          break
        case 'image-edit':
        case 'image-edit-model-product':
          modifiedWorkflow = modifyQwenImageEdit2509Workflow(workflowJson, {
            prompt: job.prompt,
            inputImage: uploadedFilename,
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            referenceImages: referenceFilenames,
            filenamePrefix: outputPrefix || 'image/Velorn_edit',
          })
          break
        case CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID:
        case CUSTOM_AD_KEYFRAME_WORKFLOW_ID:
        case CUSTOM_SHORT_FILM_KEYFRAME_WORKFLOW_ID:
          modifiedWorkflow = modifyCustomKeyframeWorkflow(workflowJson, {
            requireInputImage: job.workflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
              ? job?.customWorkflow?.requiresInputImage !== false
              : job.workflowId === CUSTOM_SHORT_FILM_KEYFRAME_WORKFLOW_ID,
            prompt: job.prompt,
            inputImage: uploadedFilename,
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            referenceImages: referenceFilenames,
            filenamePrefix: outputPrefix || 'image/custom_keyframe',
          })
          break
        case CUSTOM_GENERATE_IMAGE_WORKFLOW_ID:
          modifiedWorkflow = modifyCustomKeyframeWorkflow(workflowJson, {
            requireInputImage: false,
            requirePrompt: false,
            validateOptionalEndpoints: false,
            prompt: '',
            inputImage: assetFieldFilenames.customInputImage || uploadedFilename || '',
            seed: null,
            width: null,
            height: null,
            filenamePrefix: outputPrefix || 'image/custom_generate',
          })
          break
        case 'z-image-turbo':
          modifiedWorkflow = modifyZImageTurboWorkflow(workflowJson, {
            prompt: job.prompt,
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            filenamePrefix: peopleWizardImagePrefix || outputPrefix || 'image/z_image_turbo',
          })
          break
        case 'longcat-text-to-image':
        case 'ernie-image-turbo':
        case 'flux2-text-to-image':
        case 'ltx23-t2v':
        case 'wan22-t2v':
          modifiedWorkflow = modifyLocalApiWorkflow(workflowJson, {
            prompt: job.prompt,
            negativePrompt: job.negativePrompt,
            width: job.resolution?.width,
            height: job.resolution?.height,
            duration: job.duration,
            fps: job.fps,
            seed: job.seed,
            filenamePrefix: outputPrefix || `${job.category === 'video' ? 'video' : 'image'}/${job.workflowId}`,
          })
          break
        case 'longcat-image-edit':
          modifiedWorkflow = modifyLocalApiWorkflow(workflowJson, {
            prompt: job.prompt,
            negativePrompt: job.negativePrompt,
            inputImage: uploadedFilename,
            width: job.resolution?.width,
            height: job.resolution?.height,
            seed: job.seed,
            filenamePrefix: 'image/longcat_image_edit',
          })
          break
        case 'nano-banana-2':
        case 'nano-banana-pro': { // legacy id support
          const nanoReferenceImages = [
            uploadedFilename,
            assetFieldFilenames.referenceImage1,
            assetFieldFilenames.referenceImage2,
          ].map((name) => String(name || '').trim()).filter(Boolean)
          modifiedWorkflow = modifyNanoBanana2Workflow(workflowJson, {
            prompt: job.prompt,
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            referenceImages: nanoReferenceImages.length > 0 ? nanoReferenceImages : referenceFilenames,
            filenamePrefix: peopleWizardImagePrefix || outputPrefix || 'image/nano_banana_2',
          })
          break
        }
        case 'gpt-image-2-t2i':
          modifiedWorkflow = modifyOpenAIGPTImage2Workflow(workflowJson, {
            prompt: job.prompt,
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            filenamePrefix: peopleWizardImagePrefix || outputPrefix || 'image/gpt_image_2',
          })
          break
        case 'gpt-image-2-edit':
          modifiedWorkflow = modifyOpenAIGPTImage2Workflow(workflowJson, {
            prompt: job.prompt,
            inputImage: uploadedFilename,
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            filenamePrefix: peopleWizardImagePrefix || outputPrefix || 'image/gpt_image_2_edit',
          })
          break
        case GPT_IMAGE_2_UGC_KEYFRAME_WORKFLOW_ID:
          modifiedWorkflow = modifyOpenAIGPTImage2Workflow(workflowJson, {
            prompt: [
              'Use the provided reference images as separate UGC anchors. When present, the order is: creator/talent, product, environment.',
              'Preserve the creator identity and wardrobe, keep the product shape and general label placement believable, and borrow the environment lighting, room, surfaces, and color mood.',
              'Create one clean vertical social-media keyframe. No text overlays, no subtitles, no extra people, no duplicate products, no warped hands, and no unreadable fake ad text.',
              job.prompt,
            ].filter(Boolean).join('\n\n'),
            referenceImages: [
              assetFieldFilenames.referenceImage1,
              assetFieldFilenames.referenceImage2,
              assetFieldFilenames.referenceImage3,
            ],
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            quality: 'medium',
            useCustomSize: true,
            minimumCustomSize: true,
            filenamePrefix: outputPrefix || 'image/gpt_image_2_ugc_keyframe',
          })
          break
        case 'grok-text-to-image':
        case 'grok-image-quality': {
          // Grok routes prompt-only shots through GrokImageNode and
          // reference-anchored shots through GrokImageEditNode; the modifier
          // picks the node based on whether any reference resolved.
          const grokReferenceImages = [
            uploadedFilename,
            ...referenceFilenames,
          ].map((name) => String(name || '').trim()).filter(Boolean)
          modifiedWorkflow = modifyGrokTextToImageWorkflow(workflowJson, {
            prompt: job.prompt,
            seed: job.seed,
            model: job.workflowId === 'grok-image-quality'
              ? GROK_IMAGE_MODELS.quality
              : GROK_IMAGE_MODELS.base,
            width: job.resolution?.width,
            height: job.resolution?.height,
            referenceImages: grokReferenceImages,
            filenamePrefix: peopleWizardImagePrefix || outputPrefix || 'image/grok_text_to_image',
          })
          break
        }
        case 'seedream-5-lite-image-edit':
          for (const [name, size] of Object.entries(referenceImageSizes)) {
            if (isSeedreamReferenceAspectValid(size.width, size.height)) continue
            addComfyLog(
              'warning',
              `Reference ${name} is ${size.width}x${size.height}, outside Seedream's 1:3-3:1 limit. It will be padded to fit rather than rejected.`
            )
          }
          modifiedWorkflow = modifySeedream5LiteImageEditWorkflow(workflowJson, {
            prompt: job.prompt,
            seed: job.seed,
            inputImage: uploadedFilename,
            width: job.resolution?.width,
            height: job.resolution?.height,
            referenceImages: referenceFilenames,
            // Every queue path fills the reference slots in priority order
            // already (ad creators sort talent/product themselves), so the
            // modifier's legacy [product, model] swap must not reorder them.
            preserveReferenceOrder: true,
            referenceImageSizes,
            filenamePrefix: peopleWizardImagePrefix || outputPrefix || 'image/seedream_5_lite',
          })
          break
        case 'sonilo-v2m':
          modifiedWorkflow = modifySoniloVideoToMusicWorkflow(workflowJson, {
            prompt: job.prompt,
            inputVideo: uploadedVideoFilename,
            seed: job.seed,
            filenamePrefix: outputPrefix || 'audio/sonilo',
          })
          break
        case 'music-gen':
          modifiedWorkflow = modifyMusicWorkflow(workflowJson, {
            tags: job.musicTags,
            lyrics: job.lyrics,
            duration: job.musicDuration,
            bpm: job.bpm,
            seed: job.seed,
            keyscale: job.keyscale,
          })
          break
        case ELEVENLABS_TTS_WORKFLOW_ID:
          modifiedWorkflow = modifyElevenLabsTextToSpeechWorkflow(workflowJson, {
            ...(job.elevenLabsTts || {}),
            text: job.elevenLabsTts?.text || job.prompt,
            voice: job.elevenLabsTts?.voice || job.shortFilm?.voicePreset,
            seed: job.seed,
            filenamePrefix: outputPrefix || 'audio/short_film_voice',
          })
          break
        case 'google-gemini-flash-lite':
          modifiedWorkflow = modifyGeminiPromptWorkflow(workflowJson, {
            prompt: job.prompt,
            seed: job.seed,
            systemPrompt: job.systemPrompt,
          })
          break
        default:
          if (importedJobEntry?.bindings) {
            modifiedWorkflow = applyImportedWorkflowBindings(workflowJson, importedJobEntry.bindings, {
              prompt: job.prompt,
              negativePrompt: job.negativePrompt,
              seed: job.seed,
              inputImage: uploadedFilename,
              inputVideo: uploadedVideoFilename,
              assetFieldFilenames,
              templateParameters: job.templateParameters,
              filenamePrefix: outputPrefix,
            })
            break
          }
          if (importedJobEntry) {
            throw new Error('This imported template predates field bindings. Re-import it from the ComfyUI tab.')
          }
          throw new Error('Unhandled workflow: ' + job.workflowId)
      }

      updateJob(job.id, { status: 'queuing', progress: 40 })
      const promptId = await comfyui.queuePrompt(modifiedWorkflow)
      if (!promptId) throw new Error('Failed to queue prompt')

      // Claim this prompt ID so the ComfyUI-tab auto-import bridge
      // doesn't also try to import the same outputs into
      // `Imported from ComfyUI/` (we're already importing them into
      // `Generated/` via saveGenerationResult below).
      markPromptHandledByApp(promptId)

      updateJob(job.id, { status: 'running', progress: 45, promptId })

      // Poll for completion
      const result = await pollForResult(promptId, job.workflowId, (p) => {
        updateJob(job.id, (prev) => ({
          ...prev,
          progress: Math.max(prev.progress || 0, p)
        }))
      }, outputPrefix)

      // Save result to assets
      if (result) {
        if (result.type === 'text') {
          updateJob(job.id, {
            status: 'done',
            progress: 100,
            textOutput: result.text,
          })
        } else {
          updateJob(job.id, { status: 'saving', progress: 95 })
          const saveResult = await saveGenerationResult(result, job.workflowId, job)
          importedAssets = saveResult?.importedAssets || []
          if (!saveResult?.didImportAny) {
            throw new Error('Generation returned a stale/duplicate output; job was not imported. Queue paused for safety.')
          }
          importedAssets = await maybeFinalizePeopleWizardJob(job, importedAssets)
          rememberLatestWorkflowPreview(job, importedAssets)
          updateJob(job.id, {
            status: 'done',
            progress: 100,
            resultAssetIds: importedAssets.map((asset) => asset?.id).filter(Boolean),
          })
        }
      } else {
        const msg = 'Generation finished but the output could not be detected'
        addComfyLog('error', msg)
        updateJob(job.id, {
          status: 'error',
          error: msg,
          progress: 0
        })
      }
    } catch (err) {
      const msg = err?.message || 'Generation failed'
      addComfyLog('error', msg)
      updateJob(job.id, {
        status: 'error',
        error: msg,
        progress: 0
      })
    } finally {
      await finalizeStoryboardPdfBatchForJob(job, importedAssets)
    }
  }

  return { pollForResult, saveGenerationResult, runJob }
}
