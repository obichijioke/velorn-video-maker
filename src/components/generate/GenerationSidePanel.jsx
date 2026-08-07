// Right sidebar of the Generate workspace: progress, generate button,
// dependency check, queue list, and workflow info panel. Extracted from
// GenerateWorkspace.jsx; receives all state and handlers as props.
import { useMemo } from 'react'
import { DIRECTOR_MODE_BETA_LABEL, formatWorkflowHardwareRuntime, getWorkflowDisplayLabel } from '../../config/generateWorkspaceConfig'
import { getMusicVideoPassBadge, getMusicVideoPassDisplayName } from '../../services/musicVideoPlanning'
import { formatCreditsRange, formatReferenceConsistencyLabel, formatUsdRangeFromCredits } from './generateWorkspaceHelpers'
import { ChevronDown, ChevronLeft, ChevronRight, Copy, KeyRound, RefreshCw, Sparkles } from 'lucide-react'

export default function GenerationSidePanel(props) {
  const {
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
  } = props
  // Director-mode queue cards carry the same "Shot N" number the easy-mode shot
  // cards show, so a long queue can be matched back to a specific keyframe at a
  // glance. Numbering follows plan order and is per shot, so every angle/take
  // variant of one shot shares its number (the take is appended when it differs).
  const directorShotNumberByKey = useMemo(() => {
    const map = new Map()
    for (const variant of yoloQueueVariants || []) {
      const shotKey = `${variant?.sceneId || ''}|${variant?.shotId || ''}`
      if (shotKey === '|' || map.has(shotKey)) continue
      map.set(shotKey, map.size + 1)
    }
    return map
  }, [yoloQueueVariants])
  return (
        <div className={`${rightSidebarCollapsed ? 'w-12' : 'w-80'} flex-shrink-0 min-h-0 border-l border-sf-dark-700 bg-sf-dark-900 flex flex-col overflow-hidden transition-all duration-200`}>
          {rightSidebarCollapsed ? (
            <button
              type="button"
              onClick={() => setRightSidebarCollapsed(false)}
              className="flex flex-col items-center justify-center py-4 px-2 text-sf-text-muted hover:text-sf-text-primary hover:bg-sf-dark-800 transition-colors"
              title="Expand queue panel"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          ) : (
          <>
          <div className="flex-shrink-0 flex items-center justify-between gap-2 p-2 border-b border-sf-dark-700">
            <span className="text-[10px] text-sf-text-muted uppercase tracking-wider truncate">Queue</span>
            <button
              type="button"
              onClick={() => setRightSidebarCollapsed(true)}
              className="p-1 rounded text-sf-text-muted hover:text-sf-text-primary hover:bg-sf-dark-700 transition-colors flex-shrink-0"
              title="Collapse panel"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
          <div className="flex-shrink-0 p-4 border-b border-sf-dark-700">
            <button
              onClick={handleGenerate}
              disabled={isGenerateDisabled}
              className={`w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                isGenerateDisabled ? 'bg-sf-dark-700 text-sf-text-muted cursor-not-allowed'
                : 'bg-sf-accent hover:bg-sf-accent-hover text-white'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              {generationMode === 'yolo'
                ? `Queue ${yoloModeLabel} Keyframes`
                : `Queue ${selectedWorkflowManifest?.outputType === 'audio' || category === 'audio' ? 'Audio' : selectedWorkflowManifest?.outputType === 'image' || category === 'image' ? 'Image' : 'Video'}`}
            </button>
            <div className="mt-2 flex gap-2">
              {generationQueue.some(j => j.status === 'paused') && (
                <button
                  type="button"
                  onClick={handleResumeQueue}
                  className="flex-1 px-4 py-2 rounded-lg text-xs font-medium transition-colors bg-sf-accent hover:bg-sf-accent-hover text-white"
                >
                  Resume Queue
                </button>
              )}
              <button
                type="button"
                onClick={handleClearGenerationQueue}
                disabled={!hasJobs}
                className={`flex-1 px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
                  hasJobs
                    ? 'bg-sf-dark-700 hover:bg-sf-dark-600 text-sf-text-secondary'
                    : 'bg-sf-dark-800 text-sf-text-muted cursor-not-allowed'
                }`}
              >
                Clear Queue
              </button>
            </div>

            {generationMode === 'single' && (
              <div className="mt-3 rounded-lg border border-sf-dark-600 bg-sf-dark-800/60 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[10px] uppercase tracking-wider text-sf-text-muted">Workflow Dependencies</div>
                  <button
                    type="button"
                    onClick={() => { void runWorkflowDependencyCheck() }}
                    disabled={!isConnected || dependencyCheckInProgress}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] border transition-colors ${
                      !isConnected || dependencyCheckInProgress
                        ? 'border-sf-dark-600 text-sf-text-muted cursor-not-allowed'
                        : 'border-sf-dark-500 text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400'
                    }`}
                    title="Re-check required nodes/models"
                  >
                    <RefreshCw className={`w-3 h-3 ${dependencyCheckInProgress ? 'animate-spin' : ''}`} />
                    Re-check
                  </button>
                </div>

                <div className="mt-1 text-[10px] text-sf-text-muted">{currentWorkflow?.label || workflowId}</div>

                {dependencyCheck.status === 'offline' && (
                  <div className="mt-2 text-[10px] text-yellow-400">ComfyUI is offline. Start ComfyUI to run dependency checks.</div>
                )}

                {dependencyCheck.status === 'checking' && (
                  <div className="mt-2 text-[10px] text-yellow-400">Checking installed nodes and models...</div>
                )}

                {dependencyCheck.status === 'error' && (
                  <div className="mt-2 text-[10px] text-sf-error">
                    Could not validate dependencies ({dependencyCheck.error || 'unknown error'}).
                  </div>
                )}

                {dependencyCheck.status === 'no-pack' && (
                  <div className="mt-2 text-[10px] text-sf-text-muted">
                    No dependency manifest yet for this workflow. Queueing remains enabled.
                  </div>
                )}

                {dependencyCheck.status === 'ready' && (
                  <div className="mt-2 text-[10px] text-green-400">Ready. Required dependencies were detected.</div>
                )}

                {dependencyCheck.status === 'partial' && (
                  <div className="mt-2 text-[10px] text-yellow-400">
                    Partially verified. Some model lists were not exposed by ComfyUI, so manual verification may be needed.
                  </div>
                )}

                {dependencyCheck.status === 'missing' && (
                  <div className="mt-2 space-y-2">
                    <div className="text-[10px] text-sf-error">
                      Missing required dependencies. Queueing is blocked until these are installed.
                    </div>

                    {dependencyCheck.missingNodes.length > 0 && (
                      <div className="text-[10px]">
                        <div className="text-sf-text-muted mb-1">Missing nodes:</div>
                        <div className="space-y-1">
                          {dependencyCheck.missingNodes.map((node) => (
                            <div key={node.classType} className="text-sf-error">{node.classType}</div>
                          ))}
                        </div>
                      </div>
                    )}

                    {dependencyCheck.missingModels.length > 0 && (
                      <div className="text-[10px]">
                        <div className="text-sf-text-muted mb-1">Missing models:</div>
                        <div className="space-y-1">
                          {dependencyCheck.missingModels.map((model) => (
                            <div key={`${model.classType}:${model.inputKey}:${model.filename}`} className="text-sf-error break-all">
                              {model.filename}
                              {model.targetSubdir ? (
                                <span className="text-sf-text-muted">{` -> ComfyUI/models/${model.targetSubdir}`}</span>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {dependencyCheck.missingAuth && (
                      <div className="mt-1 flex items-center justify-between gap-2 rounded border border-yellow-400/30 bg-yellow-400/5 px-2 py-1.5">
                        <div className="flex items-center gap-1.5 text-[10px] text-yellow-300">
                          <KeyRound className="h-3 w-3" />
                          <span>This workflow runs on Comfy.org's API. Add your key to unlock it.</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setApiKeyDialogOpen(true)}
                          className="rounded bg-sf-accent px-2 py-0.5 text-[10px] font-medium text-white transition-colors hover:bg-sf-accent/90"
                        >
                          Set up key
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {dependencyCheck.unresolvedModels.length > 0 && dependencyCheck.status !== 'missing' && (
                  <div className="mt-2 text-[10px] text-yellow-400">
                    {dependencyCheck.unresolvedModels.length} model check(s) could not be auto-verified from ComfyUI metadata.
                  </div>
                )}

                {(dependencyCheck.status === 'missing' || dependencyCheck.status === 'partial') && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => { void handleCopyDependencyReport() }}
                      className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                    >
                      Copy report
                    </button>
                    <button
                      type="button"
                      onClick={() => { void handleOpenCurrentWorkflowInComfyUi() }}
                      className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                    >
                      Load in ComfyUI
                    </button>
                    {typeof onOpenWorkflowSetup === 'function' && (
                      <button
                        type="button"
                        onClick={() => onOpenWorkflowSetup()}
                        className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                      >
                        Workflow Setup
                      </button>
                    )}
                    {dependencyCheck.pack?.docsUrl && (
                      <a
                        href={dependencyCheck.pack.docsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[10px] text-sf-accent hover:text-sf-accent-hover"
                      >
                        Open node registry
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}

            {!isConnected && (
              <div className="mt-2 text-[10px] text-sf-error text-center">ComfyUI is not running. Start it to generate.</div>
            )}

            {generationMode === 'single' && currentWorkflow?.needsImage && !selectedAsset && !frameForAI && (
              <div className="mt-2 text-[10px] text-yellow-500 text-center">Select an input asset or use a timeline frame (right-click preview → Extend with AI)</div>
            )}
            {generationMode === 'yolo' && yoloQueueVariants.length === 0 && (
              <div className="mt-2 text-[10px] text-yellow-500 text-center">Build a plan first before queueing.</div>
            )}

            {formError && (
              <div className="mt-2 rounded-md border border-red-500/30 bg-red-500/10 p-2 text-left">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 text-[10px] font-semibold text-red-200">
                    Generation message
                  </div>
                  <button
                    type="button"
                    onClick={() => { void handleCopyFormError() }}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-red-300/30 bg-sf-dark-950/60 px-1.5 py-0.5 text-[9px] font-medium text-red-100 transition-colors hover:border-red-200/60 hover:text-white"
                    title="Copy this error and troubleshooting context"
                  >
                    <Copy className="h-3 w-3" />
                    {formErrorCopyStatus || 'Copy error'}
                  </button>
                </div>
                <pre className="mt-1 max-h-44 overflow-auto whitespace-pre-wrap break-words font-sans text-[10px] leading-4 text-sf-error">{formError}</pre>
                {formErrorTroubleshootingHints.length > 0 && (
                  <div className="mt-2 space-y-1 rounded border border-red-300/20 bg-sf-dark-950/50 p-2 text-[9px] leading-4 text-red-100">
                    <div className="font-semibold text-red-50">Troubleshooting hints</div>
                    {formErrorTroubleshootingHints.map((hint) => (
                      <div key={hint}>{hint}</div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Queue list */}
          {hasJobs && (
            <div className="p-4 border-b border-sf-dark-700 space-y-3">
              {generationQueue.map((job) => {
                const percent = Math.round(job.progress || 0)
                const isYoloAdStoryboardJob = job?.yolo?.stage === 'storyboard' && job?.yolo?.mode !== 'music'
                const referenceRoleParts = []
                if (job.referenceAssetId1) referenceRoleParts.push(isYoloAdStoryboardJob ? 'Product' : 'Ref 1')
                if (job.referenceAssetId2) referenceRoleParts.push(isYoloAdStoryboardJob ? 'Model' : 'Ref 2')
                const referenceCount = referenceRoleParts.length
                const referenceRoleLabel = referenceRoleParts.join(' + ')
                const referenceNameParts = [job.referenceAssetId1, job.referenceAssetId2]
                  .filter(Boolean)
                  .map((id) => assetNameById.get(id))
                  .filter(Boolean)
                const hasReferenceAnchors = referenceCount > 0
                const consistencyLabel = job?.yolo?.referenceConsistency
                  ? formatReferenceConsistencyLabel(job.yolo.referenceConsistency)
                  : null
                // Pass origin (music mode only). When set, render a small
                // badge so the user can see at-a-glance which pass each
                // queued job is generating for — useful while alternating
                // between master/alt builds in rapid succession.
                const jobPassType = String(job?.yolo?.pass?.type || '')
                const showJobPassBadge = jobPassType && jobPassType !== 'master'
                const jobPassBadge = showJobPassBadge ? getMusicVideoPassBadge(jobPassType) : ''
                const jobPassLabel = showJobPassBadge
                  ? (String(job?.yolo?.pass?.altLabel || '') || getMusicVideoPassDisplayName(jobPassType))
                  : ''
                const statusLabel = job.status === 'queued' ? 'Queued'
                  : job.status === 'paused' ? 'Paused'
                  : job.status === 'uploading' ? 'Uploading input'
                  : job.status === 'configuring' ? 'Configuring workflow'
                  : job.status === 'queuing' ? 'Queued in ComfyUI'
                  : job.status === 'running' ? 'Generating'
                  : job.status === 'saving' ? 'Saving to project'
                  : job.status === 'done' ? 'Complete'
                  : job.status === 'error' ? 'Failed'
                  : job.status
                const isStaleOutputError = typeof job.error === 'string'
                  && /stale\/duplicate output|stale output|duplicate output/i.test(job.error)
                // Which planned shot this job belongs to. Falls back to the raw
                // scene/shot ids when the plan was re-parsed after queueing and
                // the shot is no longer in it.
                const jobShotKey = job?.yolo ? `${job.yolo.sceneId || ''}|${job.yolo.shotId || ''}` : ''
                const jobShotNumber = jobShotKey && jobShotKey !== '|'
                  ? directorShotNumberByKey.get(jobShotKey) || null
                  : null
                const jobTake = Math.max(1, Number(job?.yolo?.take) || 1)
                const jobShotBadge = jobShotNumber
                  ? `Shot ${jobShotNumber}${jobTake > 1 ? ` · T${jobTake}` : ''}`
                  : (jobShotKey && jobShotKey !== '|' ? String(job.yolo.shotId || job.yolo.sceneId) : '')
                const jobStageLabel = job?.yolo?.stage === 'storyboard' ? 'Keyframe'
                  : job?.yolo?.stage === 'video' ? 'Video'
                  : ''
                const jobShotTooltip = jobShotBadge
                  ? [
                    jobStageLabel ? `${jobStageLabel} for ${jobShotBadge}` : jobShotBadge,
                    [job?.yolo?.sceneId, job?.yolo?.shotId, job?.yolo?.angle].filter(Boolean).join(' / '),
                    job?.yolo?.stage === 'video' && job.inputAssetName ? `From keyframe: ${job.inputAssetName}` : '',
                  ].filter(Boolean).join('\n')
                  : ''
                const title = [
                  jobShotBadge ? `${jobShotBadge} — ${job.workflowLabel || job.workflowId}` : (job.workflowLabel || job.workflowId),
                  job.prompt || '',
                ].filter(Boolean).join(' — ')
                const canCreateAngleSheet = (
                  job.status === 'done'
                  && (job.workflowId === 'multi-angles' || job.workflowId === 'multi-angles-scene')
                  && Array.isArray(job.resultAssetIds)
                  && job.resultAssetIds.length > 1
                )
                return (
                  <div key={job.id} className="bg-sf-dark-800 rounded-lg p-3 border border-sf-dark-700">
                    <div className="flex items-center justify-between gap-1.5 text-[10px] text-sf-text-muted mb-1">
                      <span className="flex min-w-0 items-center gap-1.5">
                        {jobShotBadge && (
                          <span
                            className="shrink-0 rounded border border-sf-accent/40 bg-sf-accent/15 px-1 py-0.5 text-[9px] font-semibold text-sf-accent"
                            title={jobShotTooltip}
                          >
                            {jobShotBadge}
                          </span>
                        )}
                        <span className="text-sf-text-primary truncate" title={title}>
                          {job.workflowLabel || job.workflowId}
                        </span>
                      </span>
                      <span className="tabular-nums">{percent}%</span>
                    </div>
                    <div className="h-1.5 bg-sf-dark-900 rounded-full overflow-hidden">
                      <div className="h-full bg-sf-accent transition-all duration-300" style={{ width: `${percent}%` }} />
                    </div>
                    <div className="mt-1 text-[9px] text-sf-text-muted flex items-center gap-1.5 flex-wrap">
                      <span>{statusLabel}{job.node ? ` · Node ${job.node}` : ''}</span>
                      {showJobPassBadge && (
                        <span
                          className="px-1 py-0.5 rounded border border-sf-dark-600 bg-sf-dark-900 text-[8.5px] tracking-wider uppercase text-sf-text-secondary"
                          title={`Pass: ${jobPassLabel}`}
                        >
                          {jobPassBadge}
                        </span>
                      )}
                    </div>
                    {hasReferenceAnchors && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        <span
                          className="px-1.5 py-0.5 rounded border border-sf-accent/30 bg-sf-accent/15 text-[9px] text-sf-accent"
                          title={referenceNameParts.join(' + ')}
                        >
                          {`Anchors: ${referenceRoleLabel}${referenceNameParts.length > 0 ? ` (${referenceNameParts.join(' + ')})` : ''}`}
                        </span>
                        {consistencyLabel && (
                          <span className="px-1.5 py-0.5 rounded border border-sf-dark-600 bg-sf-dark-700 text-[9px] text-sf-text-secondary">
                            Consistency: {consistencyLabel}
                          </span>
                        )}
                      </div>
                    )}
                    {job.error && (
                      <div className="mt-1 space-y-1">
                        {isStaleOutputError && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded border border-yellow-500/30 bg-yellow-500/15 text-[9px] text-yellow-300">
                            Stale output detected
                          </span>
                        )}
                        <div className="text-[9px] text-sf-error">{job.error}</div>
                      </div>
                    )}
                    {(canCreateAngleSheet || job.status === 'error') && (
                      <div className="mt-2 flex items-center gap-2">
                        {canCreateAngleSheet && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleCreateAngleSheetForJob(job)}
                              disabled={Boolean(job.isCombiningAngles)}
                              className="px-2 py-1 rounded border border-sf-dark-600 bg-sf-dark-700 hover:bg-sf-dark-600 text-[10px] text-sf-text-primary disabled:opacity-60"
                            >
                              {job.isCombiningAngles ? 'Creating Sheet...' : 'Create Angle Sheet'}
                            </button>
                            {job.combineError && (
                              <span className="text-[9px] text-sf-error">{job.combineError}</span>
                            )}
                          </>
                        )}
                        {job.status === 'error' && (
                          <button
                            type="button"
                            onClick={() => handleRequeueFailedJob(job)}
                            className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded border border-sf-dark-600 bg-sf-dark-700 text-sf-text-muted transition-colors hover:border-sf-accent/50 hover:bg-sf-dark-600 hover:text-sf-text-primary"
                            title="Retry this failed job"
                            aria-label="Retry failed job"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {/* Info panel (collapsible) */}
          <div className="p-4">
            <button
              type="button"
              onClick={() => setWorkflowInfoExpanded(prev => !prev)}
              className="w-full flex items-center justify-between gap-2 text-left text-[10px] text-sf-text-muted uppercase tracking-wider mb-2 hover:text-sf-text-primary transition-colors"
            >
              Workflow Info
              {workflowInfoExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>
            {workflowInfoExpanded && (
            <div className="space-y-2 text-[11px] text-sf-text-secondary">
              {generationMode === 'single' ? (
                <>
                  <div><span className="text-sf-text-muted">Category:</span> {category}</div>
                  <div><span className="text-sf-text-muted">Workflow:</span> {currentWorkflow?.label}</div>
                  <div><span className="text-sf-text-muted">Hardware tier:</span> {currentWorkflowTierMeta?.label || 'Unknown'}</div>
                  <div><span className="text-sf-text-muted">Runtime:</span> {currentWorkflowRuntimeLabel}</div>
                  {currentWorkflowUsesCloud && (
                    <div>
                      <span className="text-sf-text-muted">Cloud estimate / run:</span>{' '}
                      {dependencyCheck.status === 'checking'
                        ? 'Checking pricing...'
                        : dependencyCheck?.estimatedCredits
                          ? (
                            <>
                              {formatCreditsRange(dependencyCheck.estimatedCredits, 1)} ({formatUsdRangeFromCredits(dependencyCheck.estimatedCredits, 1)})
                              {dependencyCheck?.hasPriceMetadata && (
                                <span className="text-yellow-400"> (dynamic pricing)</span>
                              )}
                            </>
                          )
                          : (
                            dependencyCheck?.hasPriceMetadata
                              ? 'Dynamic pricing (estimate unavailable)'
                              : 'No credit metadata'
                          )}
                    </div>
                  )}
                  <div><span className="text-sf-text-muted">Needs input:</span> {currentWorkflow?.needsImage ? 'Yes (image)' : 'No'}</div>
                  {category === 'video' && (
                    <>
                      <div><span className="text-sf-text-muted">Output:</span> {duration}s @ {fps}fps ({getFrameCount()} frames)</div>
                      <div><span className="text-sf-text-muted">Resolution:</span> {resolution.width}x{resolution.height}</div>
                    </>
                  )}
                  {category === 'image' && currentOutputResolution && (imageResolutionControlVisible || seedreamUsesInputResolution) && (
                    <div><span className="text-sf-text-muted">Output size:</span> {currentOutputResolution.width}x{currentOutputResolution.height}</div>
                  )}
                  {category === 'audio' && (
                    <>
                      <div><span className="text-sf-text-muted">Duration:</span> {musicDuration}s</div>
                      <div><span className="text-sf-text-muted">BPM:</span> {bpm}</div>
                      <div><span className="text-sf-text-muted">Key:</span> {keyscale}</div>
                    </>
                  )}
                  <div><span className="text-sf-text-muted">Seed:</span> {seed}</div>
                </>
              ) : (
                <>
                  <div><span className="text-sf-text-muted">Mode:</span> {DIRECTOR_MODE_BETA_LABEL}</div>
                  <div><span className="text-sf-text-muted">Creation:</span> {yoloModeLabel}</div>
                  {!isYoloMusicMode && (
                    <>
                      <div>
                        <span className="text-sf-text-muted">Keyframe source:</span> {yoloStoryboardProfileRuntimeMeta?.label || yoloStoryboardProfileRuntime}
                      </div>
                      {yoloStoryboardUsesCloudTier ? (
                        <div>
                          <span className="text-sf-text-muted">Keyframe cloud tier:</span> {yoloSelectedStoryboardTierMeta?.label || yoloNormalizedAdStoryboardTier}
                        </div>
                      ) : (
                        <div>
                          <span className="text-sf-text-muted">Keyframe local workflow:</span> {yoloSelectedAdStageRouting?.imageLabel || getWorkflowDisplayLabel(yoloStoryboardWorkflowId)}
                        </div>
                      )}
                      <div>
                        <span className="text-sf-text-muted">Video source:</span> {yoloVideoProfileRuntimeMeta?.label || yoloVideoProfileRuntime}
                      </div>
                      {yoloVideoUsesCloudTier ? (
                        <div>
                          <span className="text-sf-text-muted">Video cloud tier:</span> {yoloSelectedVideoTierMeta?.label || yoloNormalizedAdVideoTier}
                        </div>
                      ) : (
                        <div>
                          <span className="text-sf-text-muted">Video local workflow:</span> {yoloSelectedAdStageRouting?.videoLabel || getWorkflowDisplayLabel(yoloDefaultVideoWorkflowId)}
                        </div>
                      )}
                      <div>
                        <span className="text-sf-text-muted">Requested video FPS:</span> {yoloVideoFps}
                        {!yoloSelectedVideoWorkflowSupportsCustomFps ? ' (provider-dependent)' : ''}
                      </div>
                    </>
                  )}
                  {isYoloMusicMode && (
                    <div><span className="text-sf-text-muted">Profile:</span> {yoloMusicQualityProfile}</div>
                  )}
                  <div><span className="text-sf-text-muted">Keyframe workflow:</span> {yoloStoryboardWorkflowId}</div>
                  <div><span className="text-sf-text-muted">Keyframe runtime:</span> {formatWorkflowHardwareRuntime(yoloStoryboardWorkflowId)}</div>
                  <div><span className="text-sf-text-muted">Video default:</span> {getWorkflowDisplayLabel(yoloDefaultVideoWorkflowId)}</div>
                  <div><span className="text-sf-text-muted">Video runtime:</span> {formatWorkflowHardwareRuntime(yoloDefaultVideoWorkflowId)}</div>
                  <div><span className="text-sf-text-muted">Video queue target:</span> {yoloSelectedVideoWorkflowLabel}</div>
                  <div><span className="text-sf-text-muted">Video target tier:</span> {yoloVideoTargetTierSummary}</div>
                  <div><span className="text-sf-text-muted">Scenes:</span> {yoloSceneCount}</div>
                  <div><span className="text-sf-text-muted">Planned variants:</span> {yoloVariants.length}</div>
                  <div><span className="text-sf-text-muted">Queue variants:</span> {yoloQueueVariants.length}</div>
                  <div><span className="text-sf-text-muted">Keyframes ready:</span> {yoloStoryboardReadyCount}/{yoloQueueVariants.length}</div>
                </>
              )}
            </div>
            )}
          </div>
          </div>
          </>
          )}
        </div>
  )
}
