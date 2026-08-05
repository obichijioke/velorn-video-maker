// Manual AI-director workspace (script -> storyboards -> videos) for yolo
// mode, extracted from GenerateWorkspace.jsx. Receives all state and
// handlers as props from GenerateWorkspace.
import { DIRECTOR_MODE_BETA_LABEL, getWorkflowDisplayLabel, YOLO_AD_CAMERA_CHIP_OPTIONS, YOLO_AD_COMMERCIAL_BEAT_OPTIONS, YOLO_AD_ENERGY_OPTIONS, YOLO_AD_FORMAT_PRESETS, YOLO_AD_LOCAL_VIDEO_WORKFLOW_OPTIONS, YOLO_AD_PLATFORM_PRESETS, YOLO_AD_PRODUCT_VIEW_OPTIONS, YOLO_AD_REFERENCE_CONSISTENCY_OPTIONS, YOLO_AD_TALENT_MODE_OPTIONS, YOLO_CAMERA_PRESET_OPTIONS } from '../../config/generateWorkspaceConfig'
import { formatSecondsAsMMSS, getMusicVideoAudioKindOption, MUSIC_VIDEO_AUDIO_KIND_OPTIONS, MUSIC_VIDEO_CAMERA_MOVE_OPTIONS, MUSIC_VIDEO_CAST_ROLE_OPTIONS, MUSIC_VIDEO_ENERGY_OPTIONS, MUSIC_VIDEO_PERFORMANCE_MODE_OPTIONS, MUSIC_VIDEO_SCRIPT_TEMPLATE, MUSIC_VIDEO_SHOT_SIZE_OPTIONS, MUSIC_VIDEO_STYLE_CARD_OPTIONS } from '../../config/musicVideoShotConfig'
import { buildMusicVideoLLMPrompt, getMusicVideoPassBadge, getMusicVideoPassDisplayName } from '../../services/musicVideoPlanning'
import { copyTextToClipboard, DIRECTOR_SCRIPT_TEMPLATE, DIRECTOR_SUBTABS, DIRECTOR_VIDEO_FPS_OPTIONS, formatCreditsRange, formatUsdRangeFromCredits, sanitizeDirectorStyleNotesInput } from './generateWorkspaceHelpers'
import { ChevronDown, ChevronRight, KeyRound, Loader2, RefreshCw, Upload, Wand2, X } from 'lucide-react'

export default function DirectorManualWorkspace(props) {
  const {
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
  } = props
  return (
                  <>
                    <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-900/40 p-2">
                      <div
                        role="tablist"
                        aria-label="Director workflow steps"
                        className="flex items-center gap-1 p-1 rounded-lg bg-sf-dark-800 border border-sf-dark-700"
                      >
                        {DIRECTOR_SUBTABS.map((tab) => {
                          const isActive = directorSubTab === tab.id
                          const needsPlan = tab.id === 'scene-shot' || tab.id === 'video-pass'
                          const needsStoryboard = tab.id === 'video-pass' && yoloStoryboardReadyCount === 0
                          const isDisabled = (needsPlan && !yoloCanEditScenes) || needsStoryboard
                          const disabledTitle = !yoloCanEditScenes
                            ? 'Build a plan first to unlock this step'
                            : 'Create at least one keyframe to unlock Videos'
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              role="tab"
                              aria-selected={isActive}
                              disabled={isDisabled}
                              onClick={() => setDirectorSubTab(tab.id)}
                              title={isDisabled ? disabledTitle : ''}
                              className={`flex-1 px-3 py-1.5 rounded text-xs transition-colors ${
                                isDisabled
                                  ? 'text-sf-text-muted/60 cursor-not-allowed'
                                  : isActive
                                    ? 'bg-sf-accent text-white'
                                    : 'text-sf-text-muted hover:text-sf-text-primary hover:bg-sf-dark-700'
                              }`}
                            >
                              {tab.label}
                            </button>
                          )
                        })}
                      </div>
                      <div className="mt-2 rounded-lg border border-sf-accent/40 bg-gradient-to-r from-sf-accent/20 via-sf-dark-800/90 to-sf-dark-900/90 px-3 py-2.5 text-center ring-1 ring-sf-accent/20 shadow-sm">
                        <div className="text-[10px] uppercase tracking-[0.12em] text-sf-accent/90 font-semibold">
                          Current Step: {yoloSubTabTitle}
                        </div>
                        <div className="mt-1 text-sm md:text-base font-semibold leading-snug text-sf-text-primary">
                          {yoloSubTabHelperText}
                        </div>
                      </div>
                    </div>

                    {directorSubTab === 'plan-script' && isYoloMusicMode && (
                      <>
                        {/*
                          Music Video brief — lyrics-first. Produces a plan with
                          {shotType, audioStart, length, shotPrompt, referenceImagePrompt}
                          that feeds the shared storyboard + video passes.
                          Gotcha: the LTX 2.3 audio-conditioned workflow cannot be
                          swapped for cloud (no lip-sync grounding elsewhere) — the
                          Quality picker in Setup only affects the storyboard/still
                          pass, not the video pass.
                        */}
                        <div>
                          <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Audio Type</label>
                          <div className="mt-1 grid grid-cols-3 gap-1">
                            {MUSIC_VIDEO_AUDIO_KIND_OPTIONS.map((option) => {
                              const isSelected = yoloMusicAudioKind === option.id
                              return (
                                <button
                                  key={`audio-kind-${option.id}`}
                                  type="button"
                                  onClick={() => setYoloMusicAudioKind(option.id)}
                                  title={option.description}
                                  className={`rounded px-2 py-1 text-[10px] transition-colors ${
                                    isSelected
                                      ? 'bg-sf-accent text-white'
                                      : 'border border-sf-dark-600 text-sf-text-muted hover:text-sf-text-primary hover:border-sf-dark-500'
                                  }`}
                                >
                                  {option.label}
                                </button>
                              )
                            })}
                          </div>
                          <div className="mt-1 text-[10px] text-sf-text-muted">
                            {getMusicVideoAudioKindOption(yoloMusicAudioKind)?.description || ''}
                          </div>

                          <div className="mt-3">
                            <div className="flex items-center justify-between gap-2">
                              <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Song Audio</label>
                              <button
                                type="button"
                                onClick={handleImportYoloMusicAudio}
                                disabled={yoloMusicAudioImporting || !currentProjectHandle}
                                title={currentProjectHandle ? 'Import a song audio file into this project.' : 'Open or create a project first.'}
                                className="inline-flex items-center gap-1.5 rounded border border-sf-accent/40 bg-sf-accent/10 px-2 py-1 text-[10px] font-medium text-sf-accent transition-colors hover:bg-sf-accent/20 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {yoloMusicAudioImporting ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Upload className="h-3 w-3" />
                                )}
                                {yoloMusicAudioImporting ? 'Importing' : 'Import song'}
                              </button>
                            </div>
                            <select
                              value={yoloMusicAudioAssetId || ''}
                              onChange={e => setYoloMusicAudioAssetId(e.target.value || null)}
                              className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                            >
                              <option value="">Pick an audio asset…</option>
                              {yoloMusicAudioAssets.map((asset) => (
                                <option key={asset.id} value={asset.id}>{asset.name}</option>
                              ))}
                            </select>
                            {yoloMusicAudioAssets.length === 0 && (
                              <div className="mt-1 text-[10px] text-yellow-400">
                                No song audio in this project yet.
                              </div>
                            )}
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">
                              Lyrics Timing
                            </label>
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              {yoloMusicParsedLyrics.isTimed && yoloMusicParsedLyrics.lines.length > 0 && (
                                <span className="text-[10px] text-emerald-400">
                                  {yoloMusicParsedLyrics.format.toUpperCase()} · {yoloMusicParsedLyrics.lines.length} timed lines
                                </span>
                              )}
                              {yoloMusicAlignProvidedLyrics && yoloMusicProvidedLyricsLines.length > 0 && (
                                <span className="text-[10px] text-sf-text-muted">Plain lyrics - {yoloMusicProvidedLyricsLines.length} lines</span>
                              )}
                              <button
                                type="button"
                                onClick={handleYoloMusicTranscribeSrt}
                                disabled={!yoloMusicAudioAsset || yoloMusicTranscribingSrt}
                                title={yoloMusicAudioAsset
                                  ? (yoloMusicAlignProvidedLyrics
                                    ? 'Align the pasted plain lyrics to the song audio and write the timed SRT output below.'
                                    : 'Transcribe the song audio into SRT and write it into the output box.')
                                  : 'Select a song audio asset first.'}
                                className="inline-flex items-center gap-1.5 rounded border border-cyan-400/40 bg-cyan-400/10 px-2 py-1 text-[10px] font-medium text-cyan-200 transition-colors hover:bg-cyan-400/20 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {yoloMusicTranscribingSrt ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Wand2 className="h-3 w-3" />
                                )}
                                {yoloMusicAlignProvidedLyrics ? 'Prepare Timing' : 'Transcribe song audio to SRT'}
                              </button>
                            </div>
                          </div>
                          <div className="mt-2 rounded-lg border border-sf-dark-700 bg-sf-dark-900/60 p-3">
                            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                              <div className="text-[10px] leading-5 text-sf-text-secondary">
                                <div className="font-semibold text-sf-text-primary">Lyrics source</div>
                                {yoloMusicAlignProvidedLyrics
                                  ? 'Paste plain lyrics below. Velorn listens to the selected audio for timing, then writes your lyrics as SRT.'
                                  : 'Velorn listens to the selected audio and writes timed SRT output.'}
                              </div>
                              <div className="inline-flex rounded-lg border border-sf-dark-600 bg-sf-dark-950 p-1">
                                <button
                                  type="button"
                                  aria-pressed={!yoloMusicAlignProvidedLyrics}
                                  onClick={() => setYoloMusicAlignProvidedLyrics(false)}
                                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                                    !yoloMusicAlignProvidedLyrics
                                      ? 'bg-sf-accent text-white'
                                      : 'text-sf-text-secondary hover:text-sf-text-primary'
                                  }`}
                                >
                                  Transcribe Song
                                </button>
                                <button
                                  type="button"
                                  aria-pressed={Boolean(yoloMusicAlignProvidedLyrics)}
                                  onClick={() => setYoloMusicAlignProvidedLyrics(true)}
                                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                                    yoloMusicAlignProvidedLyrics
                                      ? 'bg-sf-accent text-white'
                                      : 'text-sf-text-secondary hover:text-sf-text-primary'
                                  }`}
                                >
                                  Align My Lyrics
                                </button>
                              </div>
                            </div>
                          </div>
                          {yoloMusicAlignProvidedLyrics && (
                            <div className="mt-3 rounded-lg border border-sf-dark-700 bg-sf-dark-900/60 p-3">
                              <div className="mb-2 text-[10px] text-sf-text-muted">
                                Plain lyrics - {yoloMusicProvidedLyricsLines.length} lines
                              </div>
                              <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">
                                Plain Lyrics Input
                              </label>
                              <textarea
                                value={yoloMusicProvidedLyrics}
                                onChange={e => setYoloMusicProvidedLyrics(e.target.value)}
                                rows={6}
                                className="mt-1 w-full resize-y rounded-lg border border-sf-dark-600 bg-sf-dark-800 px-3 py-2 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
                                placeholder={'Paste plain lyrics here, one line per row.\n\n[Rose]\nYou paint your eyelids with correction fluid moons\nChewed up saints on the floor\n\n[Jake]\nSwollen sound inside my head'}
                              />
                            </div>
                          )}
                          <div className="mt-3">
                            <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">
                              SRT Output
                            </label>
                            <textarea
                              value={yoloMusicLyrics}
                              onChange={e => setYoloMusicLyrics(e.target.value)}
                              rows={10}
                              readOnly={!yoloMusicAlignProvidedLyrics}
                              className={`mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-y ${yoloMusicParsedLyrics.isTimed ? 'font-mono' : ''} ${!yoloMusicAlignProvidedLyrics ? 'opacity-90' : ''}`}
                              placeholder={'Timed lyrics will appear here after transcription or alignment.\n\nThis box is the final SRT output, not the source lyrics input.'}
                            />
                          </div>
                          {yoloMusicParsedLyrics.error && (
                            <div className="mt-1 text-[10px] text-amber-400">
                              {yoloMusicParsedLyrics.error}
                            </div>
                          )}
                          {yoloMusicTranscriptionStatus && (
                            <div className="mt-1 text-[10px] text-cyan-300">
                              {yoloMusicTranscriptionStatus}
                            </div>
                          )}
                          <div className="mt-1 text-[10px] text-sf-text-muted">
                            {yoloMusicAlignProvidedLyrics
                              ? <>Alignment mode - paste plain lyrics, then generate timed SRT output for the planner to use.</>
                              : yoloMusicParsedLyrics.isTimed
                                ? <>Timed lyrics detected - planner uses real times to resolve each shot's <span className="font-mono text-sf-text-secondary">Lyric moment:</span> and to cross-check any <span className="font-mono text-sf-text-secondary">Start at:</span> the LLM produced.</>
                                : <>Transcription mode - generate SRT from song audio first. Optional <span className="font-mono text-sf-text-secondary">[Name]</span> tags above verses pick which cast member sings if you later switch to alignment mode.</>}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Concept (optional)</label>
                            <textarea
                              value={yoloMusicConcept}
                              onChange={e => setYoloMusicConcept(e.target.value)}
                              rows={3}
                              className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-y"
                              placeholder="e.g. a lonely drive through neon-lit city streets, the singer never looks back."
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Song Style / Look Notes (optional)</label>
                            <textarea
                              value={yoloMusicStyleNotes}
                              onChange={e => setYoloMusicStyleNotes(e.target.value)}
                              rows={3}
                              className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-y"
                              placeholder="e.g. grainy 16mm, warm tungsten interiors, cool neon exteriors, wardrobe: denim + leather."
                            />
                          </div>
                        </div>

                        <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/35 p-3">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-[10px] uppercase tracking-wider text-sf-text-muted">Project Style Cards</div>
                              <p className="mt-1 text-[10px] text-sf-text-secondary">
                                Pick a look once, then every shot and chat-AI prompt can inherit it through Style / Look Notes.
                              </p>
                            </div>
                            <span className="rounded-full border border-sf-dark-600 bg-sf-dark-900 px-2 py-0.5 text-[10px] text-sf-text-muted">
                              First-class style
                            </span>
                          </div>
                          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
                            {MUSIC_VIDEO_STYLE_CARD_OPTIONS.map((styleCard) => (
                              <button
                                key={styleCard.id}
                                type="button"
                                onClick={() => handleMusicStyleCardApply(styleCard.notes)}
                                className="rounded-lg border border-sf-dark-600 bg-sf-dark-900/70 px-3 py-2 text-left transition-colors hover:border-sf-accent/60 hover:bg-sf-accent/10"
                                title={styleCard.notes}
                              >
                                <div className="text-xs font-semibold text-sf-text-primary">{styleCard.label}</div>
                                <div className="mt-1 line-clamp-2 text-[10px] text-sf-text-muted">{styleCard.notes}</div>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">
                              Project Cast {yoloMusicCast.length > 0 ? `(${yoloMusicCast.length})` : ''}
                            </label>
                            <button
                              type="button"
                              onClick={handleYoloMusicCastAdd}
                              className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                            >
                              + Add cast member
                            </button>
                          </div>
                          {yoloMusicCast.length === 0 ? (
                            <div className="mt-1 rounded-lg border border-dashed border-sf-dark-600 bg-sf-dark-800/40 px-3 py-3 text-[11px] text-sf-text-muted">
                              No cast yet. Click <span className="text-sf-text-secondary">+ Add cast member</span> to pick
                              an image asset (a still of the singer / band member) and give them a short handle like
                              <span className="font-mono text-sf-text-secondary">rose</span>. You can then reference them in
                              your script with <span className="font-mono text-sf-text-secondary">Artist: rose</span> or in
                              lyrics with <span className="font-mono text-sf-text-secondary">[Rose]</span> tag lines.
                            </div>
                          ) : (
                            <div className="mt-1 space-y-1.5">
                              {yoloMusicCast.map((entry, idx) => {
                                const assetOption = assets.find((a) => a?.id === entry?.assetId && a?.type === 'image')
                                const isDefault = idx === 0
                                return (
                                  <div
                                    key={entry.id || `cast-row-${idx}`}
                                    className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/60 p-2"
                                  >
                                    <div className="grid grid-cols-1 md:grid-cols-[1fr_120px_1fr_120px_32px] gap-1.5 items-center">
                                      <select
                                        value={entry?.assetId || ''}
                                        onChange={(e) => handleYoloMusicCastAssetChange(entry.id, e.target.value || null)}
                                        className="bg-sf-dark-900 border border-sf-dark-600 rounded px-2 py-1 text-[11px] text-sf-text-primary focus:outline-none focus:border-sf-accent"
                                      >
                                        <option value="">Pick image asset…</option>
                                        {assets.filter((asset) => asset?.type === 'image').map((asset) => (
                                          <option key={`cast-asset-${entry.id}-${asset.id}`} value={asset.id}>{asset.name}</option>
                                        ))}
                                      </select>
                                      <input
                                        type="text"
                                        value={entry?.slug || ''}
                                        onChange={(e) => handleYoloMusicCastSlugChange(entry.id, e.target.value)}
                                        placeholder="slug (e.g. rose)"
                                        className="bg-sf-dark-900 border border-sf-dark-600 rounded px-2 py-1 text-[11px] text-sf-text-primary font-mono focus:outline-none focus:border-sf-accent"
                                      />
                                      <input
                                        type="text"
                                        value={entry?.label || ''}
                                        onChange={(e) => handleYoloMusicCastLabelChange(entry.id, e.target.value)}
                                        placeholder="Display name"
                                        className="bg-sf-dark-900 border border-sf-dark-600 rounded px-2 py-1 text-[11px] text-sf-text-primary focus:outline-none focus:border-sf-accent"
                                      />
                                      <select
                                        value={entry?.role || 'lead'}
                                        onChange={(e) => handleYoloMusicCastRoleChange(entry.id, e.target.value)}
                                        className="bg-sf-dark-900 border border-sf-dark-600 rounded px-2 py-1 text-[11px] text-sf-text-primary focus:outline-none focus:border-sf-accent"
                                      >
                                        {MUSIC_VIDEO_CAST_ROLE_OPTIONS.map((option) => (
                                          <option key={`cast-role-${entry.id}-${option.id}`} value={option.id}>{option.label}</option>
                                        ))}
                                      </select>
                                      <button
                                        type="button"
                                        onClick={() => handleYoloMusicCastRemove(entry.id)}
                                        className="h-7 w-7 rounded border border-sf-dark-600 text-sf-text-muted hover:text-red-400 hover:border-red-500/60 transition-colors flex items-center justify-center"
                                        title="Remove cast member"
                                        aria-label={`Remove cast member ${entry?.label || ''}`.trim()}
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    </div>
                                    <input
                                      type="text"
                                      value={entry?.notes || ''}
                                      onChange={(e) => handleYoloMusicCastNotesChange(entry.id, e.target.value)}
                                      placeholder="Optional notes for the LLM brief, e.g. female voice, harsh vocal, guitarist, never sings"
                                      className="mt-1.5 w-full bg-sf-dark-900 border border-sf-dark-600 rounded px-2 py-1 text-[11px] text-sf-text-primary focus:outline-none focus:border-sf-accent"
                                    />
                                    {isDefault && (
                                      <div className="mt-1 text-[10px] text-sf-text-muted">
                                        Default lead — used when a shot has no <span className="font-mono">Artist:</span> override and the matched lyric line has no <span className="font-mono">[Name]</span> tag.
                                      </div>
                                    )}
                                    {!assetOption && entry?.assetId && (
                                      <div className="mt-1 text-[10px] text-yellow-400">
                                        Image asset missing — it may have been deleted. Pick a replacement or remove this row.
                                      </div>
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                          )}
                          <div className="mt-2 text-[10px] text-sf-text-muted">
                            <div>
                              Reference cast in your script with <span className="font-mono text-sf-text-secondary">Artist: rose</span>,
                              <span className="font-mono text-sf-text-secondary">Artist: jake</span>, or
                              <span className="font-mono text-sf-text-secondary">Artist: both</span> (also
                              <span className="font-mono">all</span> / <span className="font-mono">band</span>). In lyrics, drop a tag line above the verse:
                              <span className="font-mono text-sf-text-secondary">[Rose]</span>,
                              <span className="font-mono text-sf-text-secondary">[Jake]</span>, or
                              <span className="font-mono text-sf-text-secondary">[Rose, Jake]</span>.
                              Section markers like <span className="font-mono">[Chorus]</span> and <span className="font-mono">[Verse 1]</span> are ignored.
                            </div>
                          </div>
                        </div>

                        <div>
                          {/* Tab strip — Master + one tab per saved alt pass.
                              Clicking a tab switches the script panel below to
                              that slot; the textarea rebinds automatically.
                              Shared renderer so the banner on Keyframes/Videos
                              can pivot between passes using the same controls. */}
                          {renderPassTabStrip('full')}

                          {/* Header row — contents depend on whether the
                              active tab is Master or an alt pass. */}
                          {yoloMusicIsMasterActive ? (
                            <>
                              <div className="flex items-center justify-between gap-2 mt-2">
                                <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Director Script</label>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      // Only overwrite when the script is empty — otherwise we'd
                                      // clobber the user's in-progress work. If they want a fresh
                                      // start, they can clear the textarea first.
                                      if (!yoloMusicScript.trim()) {
                                        setYoloMusicScript(MUSIC_VIDEO_SCRIPT_TEMPLATE)
                                      } else if (window.confirm('Replace the current script with the template?')) {
                                        setYoloMusicScript(MUSIC_VIDEO_SCRIPT_TEMPLATE)
                                      }
                                    }}
                                    className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                                  >
                                    Start from template
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => { void copyTextToClipboard(MUSIC_VIDEO_SCRIPT_TEMPLATE) }}
                                    className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                                  >
                                    Copy Template
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const llmPrompt = buildMusicVideoLLMPrompt({
                                        songName: yoloMusicAudioAsset?.name || '',
                                        songDurationSeconds: yoloMusicSongDurationSeconds,
                                        targetDuration: yoloMusicTargetDuration,
                                        concept: yoloMusicConcept,
                                        styleNotes: yoloMusicBriefStyleNotes,
                                        lyrics: yoloMusicLyrics,
                                        cast: yoloMusicResolvedCast,
                                      })
                                      void copyTextToClipboard(llmPrompt)
                                    }}
                                    title="Copy a ready-to-paste prompt (cast + concept + lyrics/SRT + strict format spec) you can hand to Claude/GPT/Gemini to generate a timing-correct script."
                                    className="px-2 py-1 rounded border border-sf-accent/50 bg-sf-accent/10 text-[10px] text-sf-accent hover:bg-sf-accent/20 transition-colors"
                                  >
                                    Copy LLM Prompt
                                  </button>
                                </div>
                              </div>
                              <div className="mt-2 flex flex-wrap items-center gap-2">
                                <span className="text-[10px] uppercase tracking-wider text-sf-text-muted">
                                  Alt passes:
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!yoloMusicScript.trim()) {
                                      setFormError('Write or paste your master Director Script first — alt passes inherit its timings.')
                                      return
                                    }
                                    // eslint-disable-next-line no-alert
                                    const variant = window.prompt(
                                      'Describe the alt performance setting (e.g. "Jake alone in the Volvo at night, dash glow on his face"). Leave blank to cancel.',
                                      ''
                                    )
                                    if (!variant || !variant.trim()) return
                                    handleCreateMusicAltScript({ passType: 'alt_performance', variantDescriptor: variant.trim() })
                                  }}
                                  title="Second performance pass in a different setting (car, rooftop, etc.) that intercuts with the master. Creates a new tab and copies the LLM prompt."
                                  className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                                >
                                  + Alt Performance
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleCreateMusicAltScript({ passType: 'environmental_broll' })
                                  }}
                                  title="No-performer b-roll of the world: empty rooms, exteriors, weather, landscapes. Creates a new tab and copies the LLM prompt."
                                  className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                                >
                                  + Environmental B-roll
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleCreateMusicAltScript({ passType: 'detail_broll' })
                                  }}
                                  title="Tight macro/insert b-roll: gear, objects, hands, textures. Creates a new tab and copies the LLM prompt."
                                  className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                                >
                                  + Detail B-roll
                                </button>
                                <span className="text-[10px] text-sf-text-muted">
                                  Each alt pass opens in its own tab and inherits this master's timings.
                                </span>
                              </div>
                            </>
                          ) : (
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <span className="px-1.5 py-0.5 rounded bg-sf-dark-700 text-[9px] font-bold tracking-wider text-sf-text-secondary">
                                  {getMusicVideoPassBadge(yoloMusicActiveAltScript.passType)}
                                </span>
                                <input
                                  type="text"
                                  value={yoloMusicActiveAltScript.label}
                                  onChange={(e) => handleMusicAltScriptRename(yoloMusicActiveAltScript.id, e.target.value)}
                                  placeholder="Pass label"
                                  className="flex-1 min-w-[8rem] max-w-[20rem] bg-sf-dark-900 border border-sf-dark-600 rounded px-2 py-1 text-[11px] text-sf-text-primary focus:outline-none focus:border-sf-accent"
                                />
                                {yoloMusicActiveAltScript.passType === 'alt_performance' && yoloMusicActiveAltScript.variantDescriptor && (
                                  <span className="text-[10px] text-sf-text-muted truncate" title={yoloMusicActiveAltScript.variantDescriptor}>
                                    variant: {yoloMusicActiveAltScript.variantDescriptor}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!yoloMusicScript.trim()) {
                                      setFormError('Write or paste your master Director Script first — this alt pass inherits its timings.')
                                      return
                                    }
                                    const prompt = buildMusicVideoAltPrompt({
                                      passType: yoloMusicActiveAltScript.passType,
                                      variantDescriptor: yoloMusicActiveAltScript.variantDescriptor,
                                    })
                                    void copyTextToClipboard(prompt)
                                  }}
                                  title="Re-copy this pass's LLM prompt using the CURRENT master script. Useful when the master changed after the pass was first created."
                                  className="px-2 py-1 rounded border border-sf-accent/50 bg-sf-accent/10 text-[10px] text-sf-accent hover:bg-sf-accent/20 transition-colors"
                                >
                                  Re-copy LLM Prompt
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMusicAltScriptDelete(yoloMusicActiveAltScript.id)}
                                  title="Delete this alt pass."
                                  className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-red-400 hover:border-red-500/60 transition-colors"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          )}

                          <div className="mt-3 rounded-lg border border-sf-dark-700 bg-sf-dark-800/45 p-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="text-[10px] uppercase tracking-wider text-sf-text-muted">Shot control chips</div>
                                <p className="mt-1 text-[10px] text-sf-text-secondary">
                                  Click a chip to add director-format guidance to the active script. These compile into the same Camera, Keyframe prompt, Motion prompt, and Shot type fields used by the planner.
                                </p>
                              </div>
                              <span className="rounded-full border border-sf-dark-600 bg-sf-dark-900 px-2 py-0.5 text-[10px] text-sf-text-muted">
                                LTX-style quick controls
                              </span>
                            </div>
                            <div className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
                              {[
                                ['Camera', MUSIC_VIDEO_CAMERA_MOVE_OPTIONS],
                                ['Shot size', MUSIC_VIDEO_SHOT_SIZE_OPTIONS],
                                ['Energy', MUSIC_VIDEO_ENERGY_OPTIONS],
                                ['Performance mode', MUSIC_VIDEO_PERFORMANCE_MODE_OPTIONS],
                              ].map(([groupLabel, options]) => (
                                <div key={groupLabel} className="rounded-lg border border-sf-dark-700 bg-sf-dark-900/55 p-2">
                                  <div className="mb-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-sf-text-muted">{groupLabel}</div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {options.map((option) => (
                                      <button
                                        key={`${groupLabel}-${option.id}`}
                                        type="button"
                                        onClick={() => handleMusicScriptQuickChip(option.scriptLine)}
                                        className="rounded-full border border-sf-dark-600 px-2 py-1 text-[10px] text-sf-text-secondary transition-colors hover:border-sf-accent/60 hover:bg-sf-accent/10 hover:text-sf-text-primary"
                                        title={option.scriptLine}
                                      >
                                        {option.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>

                          <textarea
                            value={yoloMusicIsMasterActive ? yoloMusicScript : yoloMusicActiveAltScript.script}
                            onChange={e => {
                              if (yoloMusicIsMasterActive) {
                                setYoloMusicScript(e.target.value)
                              } else {
                                handleMusicAltScriptChangeContent(yoloMusicActiveAltScript.id, e.target.value)
                              }
                            }}
                            rows={16}
                            className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-y font-mono"
                            placeholder={yoloMusicIsMasterActive
                              ? 'Shot 1: ...\nStart at: 0:00\nLyric moment: "..."\nShot type: performance | performance_wide | b_roll\nArtist: rose | jake | both\nKeyframe prompt: ...\nMotion prompt: ...\nCamera: ...\nLength: 3\n\nShot 2: ...\n'
                              : 'Paste the alt pass output from your LLM here.\n\nShot 1: ...\nStart at: 0:00\nShot type: b_roll\nKeyframe prompt: ...\nMotion prompt: ...\nCamera: ...\nLength: 4\n\nShot 2: ...\n'
                            }
                          />
                          <div className="mt-1 text-[10px] text-sf-text-muted">
                            {yoloMusicIsMasterActive ? (
                              <>One shot per block. <span className="font-mono text-sf-text-secondary">Start at:</span> pins the shot to an absolute time (use the SRT above). <span className="font-mono text-sf-text-secondary">Shot type</span> drives whether the singer is visible lip-syncing (performance / performance_wide) or cut away (b_roll). Each shot runs the LTX 2.3 audio workflow independently.</>
                            ) : (
                              <>This is an alt <span className="text-sf-text-secondary">{getMusicVideoPassDisplayName(yoloMusicActiveAltScript.passType)}</span> pass. Click <span className="text-sf-text-secondary">Build Plan</span> to parse it into shots — after that the storyboard, keyframe, and video steps operate on this pass&apos;s shots just like the master. Switch back to Master anytime; each pass keeps its own plan.</>
                            )}
                          </div>
                          {!yoloMusicIsMasterActive && yoloMusicActiveAltParse && (() => {
                            const parse = yoloMusicActiveAltParse
                            if (parse.state === 'empty') {
                              return (
                                <div className="mt-2 rounded-lg border border-sf-dark-700 bg-sf-dark-800/40 px-3 py-2 text-[10px] text-sf-text-muted">
                                  Paste the LLM output above to see a parse preview (shot count, coverage, warnings).
                                </div>
                              )
                            }
                            if (parse.state === 'unparsed') {
                              return (
                                <div className="mt-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2">
                                  <div className="text-[10px] uppercase tracking-wider text-red-400">
                                    Could not parse this script
                                  </div>
                                  <div className="mt-1 text-[11px] text-red-200/90 leading-snug">
                                    The parser didn't find any valid shot blocks. Make sure each shot starts with <span className="font-mono">Shot N:</span> and includes at least a <span className="font-mono">Keyframe prompt</span> and <span className="font-mono">Motion prompt</span>.
                                  </div>
                                  {parse.warnings.length > 0 && (
                                    <ul className="mt-1 space-y-0.5">
                                      {parse.warnings.slice(0, 4).map((w, idx) => (
                                        <li key={`alt-unparsed-w-${idx}`} className="text-[10px] text-red-200/80 leading-snug">
                                          {w?.message || String(w)}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              )
                            }
                            const tone = parse.state === 'warning'
                              ? { border: 'border-yellow-500/40', bg: 'bg-yellow-500/10', label: 'text-yellow-400', body: 'text-yellow-200/90', soft: 'text-yellow-200/60' }
                              : { border: 'border-emerald-500/40', bg: 'bg-emerald-500/10', label: 'text-emerald-400', body: 'text-emerald-200/90', soft: 'text-emerald-200/60' }
                            const coveragePct = yoloMusicSongDurationSeconds > 0
                              ? Math.round((parse.totalLengthSec / yoloMusicSongDurationSeconds) * 100)
                              : null
                            return (
                              <div className={`mt-2 rounded-lg border ${tone.border} ${tone.bg} px-3 py-2`}>
                                <div className={`text-[10px] uppercase tracking-wider ${tone.label}`}>
                                  Parse preview · {parse.state === 'warning' ? `${parse.warnings.length} warning${parse.warnings.length === 1 ? '' : 's'}` : 'clean'}
                                </div>
                                <div className={`mt-1 text-[11px] ${tone.body} leading-snug flex flex-wrap gap-x-3 gap-y-0.5`}>
                                  <span><span className="font-mono">{parse.shotCount}</span> shot{parse.shotCount === 1 ? '' : 's'}</span>
                                  <span><span className="font-mono">{formatSecondsAsMMSS(parse.totalLengthSec)}</span> total length{coveragePct !== null ? ` (${coveragePct}% of song)` : ''}</span>
                                  {parse.coverageGaps.length > 0 && (
                                    <span className={tone.soft}>
                                      {parse.coverageGaps.length} gap{parse.coverageGaps.length === 1 ? '' : 's'}: {parse.coverageGaps.slice(0, 3).map((g) => `${formatSecondsAsMMSS(g.start)}–${formatSecondsAsMMSS(g.end)}`).join(', ')}{parse.coverageGaps.length > 3 ? '…' : ''}
                                    </span>
                                  )}
                                </div>
                                {parse.state === 'warning' && parse.warnings.length > 0 && (
                                  <ul className="mt-1 space-y-0.5">
                                    {parse.warnings.slice(0, 4).map((w, idx) => (
                                      <li key={`alt-w-${idx}`} className={`text-[11px] ${tone.body} leading-snug`}>
                                        {w?.message || String(w)}
                                      </li>
                                    ))}
                                    {parse.warnings.length > 4 && (
                                      <li className={`text-[10px] ${tone.soft}`}>
                                        …and {parse.warnings.length - 4} more.
                                      </li>
                                    )}
                                  </ul>
                                )}
                                <div className={`mt-1 text-[10px] ${tone.soft}`}>
                                  Live parse of the textarea. Click <span className="font-mono">Build Plan</span> to promote this into the shot plan for the Storyboard / Keyframes / Videos steps.
                                </div>
                              </div>
                            )
                          })()}
                          {!yoloMusicIsMasterActive
                            && yoloMusicActiveAltParse
                            && (yoloMusicActiveAltParse.state === 'ok' || yoloMusicActiveAltParse.state === 'warning')
                            && yoloMusicSongDurationSeconds > 0
                            && (() => {
                              // Coverage sparkline — a single-row horizontal bar where each
                              // parsed shot maps to a proportional slice of the song duration.
                              // Overlapping shots will overlap visually (that's fine; the
                              // planner warnings already flag overlaps).
                              const songDur = yoloMusicSongDurationSeconds
                              const scenes = yoloMusicActiveAltParse.scenes || []
                              const isWarning = yoloMusicActiveAltParse.state === 'warning'
                              const barColor = isWarning ? 'bg-yellow-400/80' : 'bg-emerald-400/80'
                              const segments = []
                              for (const scene of scenes) {
                                for (const shot of scene?.shots || []) {
                                  const start = Math.max(0, Number(shot?.audioStart ?? 0) || 0)
                                  const len = Math.max(0, Number(shot?.durationSeconds ?? shot?.length ?? 0) || 0)
                                  if (len <= 0) continue
                                  const leftPct = Math.min(100, (start / songDur) * 100)
                                  const widthPct = Math.max(0.4, Math.min(100 - leftPct, (len / songDur) * 100))
                                  segments.push({
                                    key: `${scene.id}-${shot.id}`,
                                    leftPct,
                                    widthPct,
                                    title: `${scene.label || `Shot ${scene.index}`} · ${formatSecondsAsMMSS(start)}–${formatSecondsAsMMSS(start + len)} (${len.toFixed(1)}s)`,
                                  })
                                }
                              }
                              if (segments.length === 0) return null
                              return (
                                <div className="mt-2 rounded-lg border border-sf-dark-700 bg-sf-dark-800/40 px-3 py-2">
                                  <div className="flex items-center justify-between text-[10px] text-sf-text-muted mb-1">
                                    <span className="uppercase tracking-wider">Coverage map</span>
                                    <span>
                                      <span className="font-mono text-sf-text-secondary">{formatSecondsAsMMSS(0)}</span>
                                      {' → '}
                                      <span className="font-mono text-sf-text-secondary">{formatSecondsAsMMSS(songDur)}</span>
                                    </span>
                                  </div>
                                  <div className="relative h-3 w-full rounded bg-sf-dark-900/70 overflow-hidden">
                                    {segments.map((seg) => (
                                      <div
                                        key={seg.key}
                                        className={`absolute top-0 bottom-0 ${barColor} rounded-sm`}
                                        style={{ left: `${seg.leftPct}%`, width: `${seg.widthPct}%` }}
                                        title={seg.title}
                                      />
                                    ))}
                                  </div>
                                  <div className="mt-1 text-[10px] text-sf-text-muted">
                                    Each bar is one parsed shot placed at its <span className="font-mono">Start at:</span> on the song timeline. Dark gaps are uncovered seconds — fill them in the LLM prompt if the pass needs full coverage.
                                  </div>
                                </div>
                              )
                            })()}
                          {!yoloMusicIsMasterActive
                            && yoloMusicActiveAltParse
                            && (yoloMusicActiveAltParse.state === 'ok' || yoloMusicActiveAltParse.state === 'warning')
                            && (() => {
                              const scenes = yoloMusicActiveAltParse.scenes || []
                              const flatShots = []
                              for (const scene of scenes) {
                                for (const shot of scene?.shots || []) {
                                  flatShots.push({ scene, shot })
                                }
                              }
                              if (flatShots.length === 0) return null
                              const truncate = (text, max = 140) => {
                                const s = String(text || '').trim()
                                if (!s) return ''
                                return s.length > max ? `${s.slice(0, max - 1)}…` : s
                              }
                              return (
                                <div className="mt-2 rounded-lg border border-sf-dark-700 bg-sf-dark-800/40">
                                  <button
                                    type="button"
                                    onClick={() => setAltPassBreakdownExpanded((prev) => !prev)}
                                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
                                  >
                                    <span className="text-[10px] uppercase tracking-wider text-sf-text-muted">
                                      Shot breakdown ({flatShots.length})
                                    </span>
                                    {altPassBreakdownExpanded ? (
                                      <ChevronDown className="h-3.5 w-3.5 text-sf-text-muted" />
                                    ) : (
                                      <ChevronRight className="h-3.5 w-3.5 text-sf-text-muted" />
                                    )}
                                  </button>
                                  {altPassBreakdownExpanded && (
                                    <div className="border-t border-sf-dark-700 px-3 py-2 max-h-80 overflow-y-auto space-y-2">
                                      {flatShots.map(({ scene, shot }) => {
                                        const start = Number(shot?.audioStart ?? 0) || 0
                                        const len = Number(shot?.durationSeconds ?? shot?.length ?? 0) || 0
                                        const musicShotType = String(shot?.musicShotType || '')
                                        const lyricMoment = String(shot?.scriptLyricMoment || '').trim()
                                        const keyframe = truncate(shot?.keyframePromptRaw || shot?.imageBeat)
                                        const motion = truncate(shot?.motionPromptRaw || shot?.videoBeat)
                                        const camera = String(shot?.cameraDirection || '').trim()
                                        return (
                                          <div
                                            key={`${scene.id}-${shot.id}`}
                                            className="rounded border border-sf-dark-700/60 bg-sf-dark-900/40 px-2 py-1.5"
                                          >
                                            <div className="flex items-center justify-between gap-2 text-[10px]">
                                              <span className="font-mono text-sf-text-secondary truncate">
                                                {scene.label || `Shot ${scene.index}`}
                                              </span>
                                              <span className="text-sf-text-muted flex items-center gap-2 flex-shrink-0">
                                                {musicShotType && (
                                                  <span className="rounded bg-sf-dark-700 px-1 py-[1px] text-[9px] uppercase tracking-wider">
                                                    {musicShotType}
                                                  </span>
                                                )}
                                                <span className="font-mono">
                                                  {formatSecondsAsMMSS(start)} · {len.toFixed(1)}s
                                                </span>
                                              </span>
                                            </div>
                                            {lyricMoment && (
                                              <div className="mt-0.5 text-[10px] italic text-sf-text-muted truncate">
                                                “{lyricMoment}”
                                              </div>
                                            )}
                                            {keyframe && (
                                              <div className="mt-1 text-[10px] text-sf-text-secondary leading-snug">
                                                <span className="text-sf-text-muted">Keyframe: </span>
                                                {keyframe}
                                              </div>
                                            )}
                                            {motion && (
                                              <div className="mt-0.5 text-[10px] text-sf-text-secondary leading-snug">
                                                <span className="text-sf-text-muted">Motion: </span>
                                                {motion}
                                              </div>
                                            )}
                                            {camera && (
                                              <div className="mt-0.5 text-[10px] text-sf-text-muted leading-snug">
                                                <span>Camera: </span>
                                                <span className="font-mono text-sf-text-secondary">{camera}</span>
                                              </div>
                                            )}
                                          </div>
                                        )
                                      })}
                                    </div>
                                  )}
                                </div>
                              )
                            })()}
                          <div className="mt-2 rounded-lg border border-sf-dark-700 bg-sf-dark-800/45 p-3">
                            <button
                              type="button"
                              onClick={() => setDirectorFormatExpanded((prev) => !prev)}
                              className="flex w-full items-center justify-between gap-2 text-left"
                            >
                              <span className="text-[10px] uppercase tracking-wider text-yellow-400">Recommended Director Format (Music Video)</span>
                              {directorFormatExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5 text-sf-text-muted" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 text-sf-text-muted" />
                              )}
                            </button>
                            {directorFormatExpanded && (
                              <>
                                <div className="mt-1 text-[10px] text-sf-text-muted">
                                  Ask your AI to return this exact structure. Each Shot block becomes one generated video clip. <span className="font-mono text-sf-text-secondary">Start at:</span>, Lyric moment, Artist, and Shot type are music-video-only fields; everything else mirrors the ad format. The "Copy LLM Prompt" button assembles this plus your cast, lyrics, and SRT — hand it to Claude/GPT/Gemini and paste the result back.
                                </div>
                                <textarea
                                  readOnly
                                  value={MUSIC_VIDEO_SCRIPT_TEMPLATE}
                                  rows={16}
                                  spellCheck={false}
                                  onFocus={(event) => event.target.select()}
                                  onClick={(event) => event.target.select()}
                                  className="mt-2 w-full resize-y overflow-auto rounded border border-sf-dark-700 bg-sf-dark-900/70 p-2 font-mono text-[10px] leading-5 text-sf-text-secondary focus:outline-none focus:border-sf-accent"
                                />
                              </>
                            )}
                          </div>
                        </div>

                        {yoloMusicActiveTargetPlanWarnings.length > 0 && (
                          <div className="rounded-lg border border-yellow-500/40 bg-yellow-500/10 px-3 py-2">
                            <div className="text-[10px] uppercase tracking-wider text-yellow-400">
                              Planner warnings ({yoloMusicActiveTargetPlanWarnings.length})
                            </div>
                            <ul className="mt-1 space-y-0.5">
                              {yoloMusicActiveTargetPlanWarnings.slice(0, 6).map((warning, idx) => (
                                <li
                                  key={`mv-warning-${idx}`}
                                  className="text-[11px] text-yellow-200/90 leading-snug"
                                >
                                  {warning?.message || String(warning)}
                                </li>
                              ))}
                              {yoloMusicActiveTargetPlanWarnings.length > 6 && (
                                <li className="text-[10px] text-yellow-200/60">
                                  …and {yoloMusicActiveTargetPlanWarnings.length - 6} more. Fix the highlighted rows and rebuild the plan.
                                </li>
                              )}
                            </ul>
                            <div className="mt-1 text-[10px] text-yellow-200/60">
                              These are advisory — the plan still built, but those shots fell back to the default cast member (or no reference at all).
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {directorSubTab === 'plan-script' && !isYoloMusicMode && (
                      <>
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Ad Script</label>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (!yoloScript.trim()) {
                                    setYoloScript(DIRECTOR_SCRIPT_TEMPLATE)
                                  } else if (window.confirm('Replace the current ad script with the template?')) {
                                    setYoloScript(DIRECTOR_SCRIPT_TEMPLATE)
                                  }
                                }}
                                className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                              >
                                Start from template
                              </button>
                              <button
                                type="button"
                                onClick={() => { void copyTextToClipboard(DIRECTOR_SCRIPT_TEMPLATE) }}
                                className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                              >
                                Copy Template
                              </button>
                              <button
                                type="button"
                                onClick={handleInsertAdNativeTextClips}
                                disabled={yoloAdNativeTextEntries.length === 0}
                                title={yoloAdNativeTextEntries.length === 0 ? 'Build a plan with Text overlay or End card fields first' : 'Insert text-overlay and end-card fields as timeline text clips'}
                                className={`px-2 py-1 rounded border text-[10px] transition-colors ${
                                  yoloAdNativeTextEntries.length === 0
                                    ? 'border-sf-dark-600 text-sf-text-muted cursor-not-allowed'
                                    : 'border-sf-accent/50 bg-sf-accent/10 text-sf-accent hover:bg-sf-accent/20'
                                }`}
                              >
                                Insert Text Cards
                              </button>
                            </div>
                          </div>
                          <div className="mt-2 rounded-lg border border-sf-dark-700 bg-sf-dark-800/35 p-3">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <div className="text-[10px] uppercase tracking-wider text-sf-text-muted">Ad shot control chips</div>
                                <p className="mt-1 text-[10px] text-sf-text-muted">
                                  Click a chip to append valid ad director-format lines to the current script.
                                </p>
                              </div>
                              <span className="rounded-full border border-sf-dark-600 bg-sf-dark-900 px-2 py-0.5 text-[10px] text-sf-text-muted">
                                Commercial grammar
                              </span>
                            </div>
                            {[
                              { label: 'Commercial beat', options: YOLO_AD_COMMERCIAL_BEAT_OPTIONS },
                              { label: 'Product view', options: YOLO_AD_PRODUCT_VIEW_OPTIONS },
                              { label: 'Camera', options: YOLO_AD_CAMERA_CHIP_OPTIONS },
                              { label: 'Energy', options: YOLO_AD_ENERGY_OPTIONS },
                              { label: 'Talent', options: YOLO_AD_TALENT_MODE_OPTIONS },
                            ].map((group) => (
                              <div key={`ad-chip-group-${group.label}`} className="mt-3">
                                <div className="mb-1 text-[10px] uppercase tracking-wider text-sf-text-muted">{group.label}</div>
                                <div className="flex flex-wrap gap-1">
                                  {group.options.map((option) => (
                                    <button
                                      key={`ad-chip-${group.label}-${option.id}`}
                                      type="button"
                                      onClick={() => handleAdScriptQuickChip(option.scriptLine)}
                                      className="rounded-full border border-sf-dark-600 bg-sf-dark-900/70 px-2 py-1 text-[10px] text-sf-text-secondary transition-colors hover:border-sf-accent/60 hover:text-sf-text-primary hover:bg-sf-accent/10"
                                      title={option.scriptLine}
                                    >
                                      {option.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                          <textarea
                            value={yoloScript}
                            onChange={e => setYoloScript(e.target.value)}
                            rows={12}
                            className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-y"
                            placeholder="Paste your director script here. Recommended: Scene 1 + Scene context + Shot 1 + Ad beat + Product mode + Talent mode + Shot type + Keyframe prompt + Motion prompt + Camera + Text overlay / End card + Duration."
                          />
                          <div className="mt-2 rounded-lg border border-sf-dark-700 bg-sf-dark-800/45 p-3">
                            <button
                              type="button"
                              onClick={() => setDirectorFormatExpanded((prev) => !prev)}
                              className="flex w-full items-center justify-between gap-2 text-left"
                            >
                              <span className="text-[10px] uppercase tracking-wider text-yellow-400">Recommended Director Format</span>
                              {directorFormatExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5 text-sf-text-muted" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 text-sf-text-muted" />
                              )}
                            </button>
                            {directorFormatExpanded && (
                              <>
                                <div className="mt-1 text-[10px] text-sf-text-muted">
                                  Ask your AI to return this exact structure. Director Mode uses commercial beat, product mode, talent mode, dialogue, text overlay, end card, prompts, camera notes, and duration when present. Text-heavy fields should become editor-native text clips, not AI-rendered typography.
                                </div>
                                <textarea
                                  readOnly
                                  value={DIRECTOR_SCRIPT_TEMPLATE}
                                  rows={14}
                                  spellCheck={false}
                                  onFocus={(event) => event.target.select()}
                                  onClick={(event) => event.target.select()}
                                  className="mt-2 w-full resize-y overflow-auto rounded border border-sf-dark-700 bg-sf-dark-900/70 p-2 font-mono text-[10px] leading-5 text-sf-text-secondary focus:outline-none focus:border-sf-accent"
                                />
                              </>
                            )}
                          </div>
                        </div>

                        <div>
                          <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Style / Brand Notes (optional)</label>
                          <textarea
                            value={yoloStyleNotes}
                            onChange={e => setYoloStyleNotes(sanitizeDirectorStyleNotesInput(e.target.value))}
                            rows={3}
                            className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-y"
                            placeholder="e.g. premium skincare brand, warm daylight, soft contrast, modern typography."
                          />
                          <div className="mt-1 text-[10px] text-sf-text-muted">
                            Build/Rebuild Plan combines these notes with the product, brand, model, format, and platform controls above.
                          </div>
                        </div>
                      </>
                    )}

                    {directorSubTab === 'setup' && isYoloMusicMode && (
                      <>
                        {/*
                          Music Video setup — simplified vs Ad. We only need song
                          length, keyframe quality, and a heads-up that the video
                          pass workflow is fixed (LTX 2.3 audio-conditioned).
                        */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
                          <div className="h-full p-3 rounded-lg bg-sf-dark-800/45 border border-sf-dark-700">
                            <div className="text-[10px] text-sf-text-muted uppercase tracking-wider">Song Length</div>
                            <p className="mt-1 text-[10px] text-sf-text-muted">
                              Total song duration in seconds. Used to estimate each shot's position
                              in the song when a Lyric moment is declared in the script. Shot count is
                              driven entirely by the director script — one "Shot N:" block = one clip.
                            </p>
                            <div className="mt-2">
                              <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Song Duration (s)</label>
                              <input
                                type="number"
                                min={5}
                                max={600}
                                value={yoloMusicTargetDuration}
                                onChange={e => setYoloMusicTargetDuration(Number(e.target.value) || 30)}
                                className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                              />
                            </div>
                          </div>

                          <div className="h-full p-3 rounded-lg bg-sf-dark-800/45 border border-sf-dark-700">
                            <div className="text-[10px] text-sf-text-muted uppercase tracking-wider">Quality</div>
                            <p className="mt-1 text-[10px] text-sf-text-muted">
                              Picks the keyframe (still) workflow. The video pass is fixed to the
                              LTX 2.3 audio-conditioned workflow because lip-sync grounding only
                              works there.
                            </p>
                            <div className="mt-2 grid grid-cols-3 gap-1">
                              {['draft', 'balanced', 'premium'].map((profileId) => {
                                const isSelected = yoloMusicQualityProfile === profileId
                                return (
                                  <button
                                    key={`mv-quality-${profileId}`}
                                    type="button"
                                    onClick={() => setYoloMusicQualityProfile(profileId)}
                                    className={`rounded px-2 py-1.5 text-[10px] transition-colors capitalize ${
                                      isSelected
                                        ? 'bg-sf-accent text-white'
                                        : 'border border-sf-dark-600 text-sf-text-muted hover:text-sf-text-primary hover:border-sf-dark-500'
                                    }`}
                                  >
                                    {profileId}
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        </div>

                        <div className="p-3 rounded-lg border border-amber-500/25 bg-amber-500/10">
                          <div className="text-[10px] uppercase tracking-[0.14em] text-amber-300 font-semibold">Heads up</div>
                          <div className="mt-1 text-[10px] text-sf-text-secondary leading-relaxed">
                            The Music Video video pass always runs the LTX 2.3 audio-conditioned
                            workflow locally (requires ~24GB VRAM). Cloud upscaling is available
                            after the fact via the Assets panel.
                          </div>
                        </div>
                      </>
                    )}

                    {directorSubTab === 'setup' && !isYoloMusicMode && (
                      <>
                        <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 items-stretch">
                          <div className="h-full p-3 rounded-lg bg-sf-dark-800/45 border border-sf-dark-700">
                            <div className="text-[10px] text-sf-text-muted uppercase tracking-wider">Product / Brand</div>
                            <p className="mt-1 text-[10px] text-sf-text-muted">
                              Product and brand details become global prompt anchors and native end-card defaults.
                            </p>
                            <div className="mt-2 grid grid-cols-1 gap-2">
                              <input
                                type="text"
                                value={yoloAdBrandName}
                                onChange={e => setYoloAdBrandName(e.target.value)}
                                placeholder="Brand name"
                                className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                              />
                              <input
                                type="text"
                                value={yoloAdProductName}
                                onChange={e => setYoloAdProductName(e.target.value)}
                                placeholder="Product name"
                                className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                              />
                              <input
                                type="text"
                                value={yoloAdColorPalette}
                                onChange={e => setYoloAdColorPalette(e.target.value)}
                                placeholder="Color palette (e.g. coral, cream, teal)"
                                className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                              />
                              <textarea
                                value={yoloAdLogoConstraints}
                                onChange={e => setYoloAdLogoConstraints(e.target.value)}
                                rows={2}
                                placeholder="Logo/text constraints, claims, disclaimer rules..."
                                className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-y"
                              />
                            </div>
                          </div>

                          <div className="h-full p-3 rounded-lg bg-sf-dark-800/45 border border-sf-dark-700">
                            <div className="text-[10px] text-sf-text-muted uppercase tracking-wider">Talent / Voice</div>
                            <p className="mt-1 text-[10px] text-sf-text-muted">
                              Spokesperson and testimonial shots can use this voiceover with the audio-conditioned LTX route.
                            </p>
                            <div className="mt-2 grid grid-cols-1 gap-2">
                              <input
                                type="text"
                                value={yoloAdSpokespersonRole}
                                onChange={e => setYoloAdSpokespersonRole(e.target.value)}
                                placeholder="Role (e.g. founder, customer, hand model)"
                                className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                              />
                              <input
                                type="text"
                                value={yoloAdWardrobeNotes}
                                onChange={e => setYoloAdWardrobeNotes(e.target.value)}
                                placeholder="Wardrobe / identity notes"
                                className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                              />
                              <select
                                value={yoloAdVoiceoverAssetId || ''}
                                onChange={e => setYoloAdVoiceoverAssetId(e.target.value || null)}
                                className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                              >
                                <option value="">Voiceover/dialogue audio (none)</option>
                                {assets.filter((asset) => asset?.type === 'audio').map((asset) => (
                                  <option key={`ad-voiceover-${asset.id}`} value={asset.id}>{asset.name}</option>
                                ))}
                              </select>
                              {yoloAdVoiceoverAsset && (
                                <div className="text-[10px] text-emerald-400">
                                  Voiceover selected: {yoloAdVoiceoverAsset.name}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="h-full p-3 rounded-lg bg-sf-dark-800/45 border border-sf-dark-700">
                            <div className="text-[10px] text-sf-text-muted uppercase tracking-wider">Format / Platform</div>
                            <p className="mt-1 text-[10px] text-sf-text-muted">
                              Choose the commercial pattern and delivery shape before building the script.
                            </p>
                            <div className="mt-2 grid grid-cols-1 gap-2">
                              <select
                                value={yoloAdFormatPreset}
                                onChange={e => handleAdFormatPresetChange(e.target.value)}
                                className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                              >
                                {YOLO_AD_FORMAT_PRESETS.map((preset) => (
                                  <option key={`ad-format-${preset.id}`} value={preset.id}>{preset.label}</option>
                                ))}
                              </select>
                              <div className="text-[10px] text-sf-text-muted">
                                {yoloSelectedAdFormatPreset?.description || ''}
                              </div>
                              <select
                                value={yoloAdPlatformPreset}
                                onChange={e => handleAdPlatformPresetChange(e.target.value)}
                                className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                              >
                                {YOLO_AD_PLATFORM_PRESETS.map((preset) => (
                                  <option key={`ad-platform-${preset.id}`} value={preset.id}>{preset.label}</option>
                                ))}
                              </select>
                              <div className="flex flex-wrap gap-1">
                                {(yoloSelectedAdPlatformPreset?.durationPresets || [6, 15, 30, 60]).map((seconds) => (
                                  <button
                                    key={`ad-duration-preset-${seconds}`}
                                    type="button"
                                    onClick={() => setYoloTargetDuration(seconds)}
                                    className={`rounded px-2 py-1 text-[10px] transition-colors ${
                                      yoloTargetDuration === seconds
                                        ? 'bg-sf-accent text-white'
                                        : 'border border-sf-dark-600 text-sf-text-muted hover:text-sf-text-primary hover:border-sf-dark-500'
                                    }`}
                                  >
                                    {seconds}s
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
                          <div className="h-full p-3 rounded-lg bg-sf-dark-800/45 border border-sf-dark-700">
                            <div className="text-[10px] text-sf-text-muted uppercase tracking-wider">Structure</div>
                            <p className="mt-1 text-[10px] text-sf-text-muted">
                              Set ad length and shot density first.
                            </p>
                            <div className="mt-2 grid grid-cols-2 gap-3">
                              <div>
                                <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Target Duration (s)</label>
                                <input
                                  type="number"
                                  min={5}
                                  max={300}
                                  value={yoloTargetDuration}
                                  onChange={e => setYoloTargetDuration(Number(e.target.value) || 5)}
                                  className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Shots Per Scene</label>
                                <input
                                  type="number"
                                  min={1}
                                  max={12}
                                  value={yoloShotsPerScene}
                                  onChange={e => setYoloShotsPerScene(Number(e.target.value) || 1)}
                                  className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Angles Per Shot</label>
                                <input
                                  type="number"
                                  min={1}
                                  max={8}
                                  value={yoloAnglesPerShot}
                                  onChange={e => setYoloAnglesPerShot(Number(e.target.value) || 1)}
                                  className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Takes Per Angle</label>
                                <input
                                  type="number"
                                  min={1}
                                  max={4}
                                  value={yoloTakesPerAngle}
                                  onChange={e => setYoloTakesPerAngle(Number(e.target.value) || 1)}
                                  className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="h-full p-3 rounded-lg bg-sf-dark-800/45 border border-sf-dark-700">
                            <div className="text-[10px] text-sf-text-muted uppercase tracking-wider">Quality</div>
                            <p className="mt-1 text-[10px] text-sf-text-muted">
                              Choose speed versus fidelity.
                            </p>
                            <div className="mt-2 grid grid-cols-1 gap-2 lg:grid-cols-2">
                              <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/35 px-2 py-1.5">
                                <div className="text-[10px] uppercase tracking-wider text-sf-text-muted">Keyframes (Images)</div>
                                <div className="mt-1 grid grid-cols-2 gap-1 rounded border border-sf-dark-700 bg-sf-dark-900/40 p-0.5">
                                  {yoloAdRuntimeOptions.map((runtimeOption) => {
                                    const isSelected = yoloStoryboardProfileRuntime === runtimeOption.id
                                    return (
                                      <button
                                        key={`storyboard-${runtimeOption.id}`}
                                        type="button"
                                        onClick={() => setYoloAdStoryboardSource(runtimeOption.id)}
                                        className={`rounded px-2 py-1 text-[10px] transition-colors ${
                                          isSelected
                                            ? 'bg-sf-accent text-white'
                                            : 'text-sf-text-muted hover:text-sf-text-primary hover:bg-sf-dark-800'
                                        }`}
                                      >
                                        {runtimeOption.label}
                                      </button>
                                    )
                                  })}
                                </div>
                                {yoloStoryboardUsesCloudTier ? (
                                  <>
                                    <div className="mt-1 text-[10px] text-sf-text-muted uppercase tracking-wider">Cloud Tier</div>
                                    <div className="mt-0.5 grid grid-cols-2 gap-1">
                                      {yoloStoryboardTierOptions.map((tierOption) => {
                                        const isSelectedTier = yoloNormalizedAdStoryboardTier === tierOption.id
                                        return (
                                          <button
                                            key={`storyboard-tier-${tierOption.id}`}
                                            type="button"
                                            onClick={() => setYoloAdStoryboardTier(tierOption.id)}
                                            className={`rounded px-2 py-1 text-[10px] transition-colors ${
                                              isSelectedTier
                                                ? 'bg-sf-accent text-white'
                                                : 'border border-sf-dark-600 text-sf-text-muted hover:text-sf-text-primary hover:border-sf-dark-500'
                                            }`}
                                          >
                                            {tierOption.label}
                                          </button>
                                        )
                                      })}
                                    </div>
                                    <div className="mt-1 text-[10px] text-sf-text-muted">
                                      Workflow: <span className="text-sf-text-secondary">{yoloSelectedAdStageRouting?.imageLabel || getWorkflowDisplayLabel(yoloStoryboardWorkflowId)}</span>
                                    </div>
                                  </>
                                ) : (
                                  <div className="mt-1 text-[10px] text-sf-text-muted">
                                    Local workflow: <span className="text-sf-text-secondary">{yoloSelectedAdStageRouting?.imageLabel || getWorkflowDisplayLabel(yoloStoryboardWorkflowId)}</span>
                                  </div>
                                )}
                              </div>

                              <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/35 px-2 py-1.5">
                                <div className="text-[10px] uppercase tracking-wider text-sf-text-muted">Video</div>
                                <div className="mt-1 grid grid-cols-2 gap-1 rounded border border-sf-dark-700 bg-sf-dark-900/40 p-0.5">
                                  {yoloAdRuntimeOptions.map((runtimeOption) => {
                                    const isSelected = yoloVideoProfileRuntime === runtimeOption.id
                                    return (
                                      <button
                                        key={`video-${runtimeOption.id}`}
                                        type="button"
                                        onClick={() => setYoloAdVideoSource(runtimeOption.id)}
                                        className={`rounded px-2 py-1 text-[10px] transition-colors ${
                                          isSelected
                                            ? 'bg-sf-accent text-white'
                                            : 'text-sf-text-muted hover:text-sf-text-primary hover:bg-sf-dark-800'
                                        }`}
                                      >
                                        {runtimeOption.label}
                                      </button>
                                    )
                                  })}
                                </div>
                                {yoloVideoUsesCloudTier ? (
                                  <>
                                    <div className="mt-1 text-[10px] text-sf-text-muted uppercase tracking-wider">Cloud Tier</div>
                                    <div className="mt-0.5 grid grid-cols-2 gap-1">
                                      {yoloVideoTierOptions.map((tierOption) => {
                                        const isSelectedTier = yoloNormalizedAdVideoTier === tierOption.id
                                        return (
                                          <button
                                            key={`video-tier-${tierOption.id}`}
                                            type="button"
                                            onClick={() => setYoloAdVideoTier(tierOption.id)}
                                            className={`rounded px-2 py-1 text-[10px] transition-colors ${
                                              isSelectedTier
                                                ? 'bg-sf-accent text-white'
                                                : 'border border-sf-dark-600 text-sf-text-muted hover:text-sf-text-primary hover:border-sf-dark-500'
                                            }`}
                                          >
                                            {tierOption.label}
                                          </button>
                                        )
                                      })}
                                    </div>
                                    <div className="mt-1 text-[10px] text-sf-text-muted">
                                      Workflow: <span className="text-sf-text-secondary">{yoloSelectedAdStageRouting?.videoLabel || getWorkflowDisplayLabel(yoloDefaultVideoWorkflowId)}</span>
                                    </div>
                                  </>
                                ) : (
                                  <div className="mt-2 rounded-lg border border-sf-dark-700 bg-sf-dark-900/40 p-2">
                                    <div className="text-[10px] text-sf-text-muted uppercase tracking-wider">Local Video Model</div>
                                    <div className="mt-1 grid grid-cols-2 gap-1">
                                      {YOLO_AD_LOCAL_VIDEO_WORKFLOW_OPTIONS.map((option) => {
                                        const isSelected = yoloAdLocalVideoWorkflowId === option.id
                                        return (
                                          <button
                                            key={`ad-local-video-${option.id}`}
                                            type="button"
                                            onClick={() => setYoloAdLocalVideoWorkflowId(option.id)}
                                            title={option.description}
                                            className={`rounded px-2 py-1 text-[10px] transition-colors ${
                                              isSelected
                                                ? 'bg-sf-accent text-white'
                                                : 'border border-sf-dark-600 text-sf-text-muted hover:text-sf-text-primary hover:border-sf-dark-500'
                                            }`}
                                          >
                                            {option.label}
                                          </button>
                                        )
                                      })}
                                    </div>
                                    <div className="mt-1 text-[10px] text-sf-text-muted">
                                      {yoloAdSelectedLocalVideoWorkflow?.description || ''}
                                    </div>
                                    <div className="mt-1 text-[10px] text-sf-text-muted">
                                      Current: <span className="text-sf-text-secondary">{yoloSelectedAdStageRouting?.videoLabel || getWorkflowDisplayLabel(yoloDefaultVideoWorkflowId)}</span>
                                    </div>
                                  </div>
                                )}
                                <div className="mt-2">
                                  <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">FPS</label>
                                  <select
                                    value={yoloVideoFps}
                                    onChange={e => setYoloVideoFps(Number(e.target.value) || 24)}
                                    className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                  >
                                    {DIRECTOR_VIDEO_FPS_OPTIONS.map((fpsOption) => (
                                      <option key={`director-video-fps-${fpsOption}`} value={fpsOption}>
                                        {fpsOption} fps
                                      </option>
                                    ))}
                                  </select>
                                  <div className="mt-1 text-[10px] text-sf-text-muted">
                                    {yoloSelectedVideoWorkflowSupportsCustomFps
                                      ? 'Applied to local renders (LTX 2.3 / WAN 2.2) in Director Mode.'
                                      : 'Cloud video providers may use their own output FPS and ignore this setting.'}
                                  </div>
                                </div>
                              </div>
                            </div>

                          </div>
                        </div>

                        <div className="p-3 rounded-lg bg-sf-dark-800/70 border border-sf-dark-700">
                          <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Set References (optional)</label>
                          <p className="mt-1 text-[10px] text-sf-text-muted">
                            Add a product image and/or model image to keep ad identity consistent across keyframe shots.
                          </p>
                          <div className="mt-2 grid grid-cols-2 gap-2">
                            <select
                              value={yoloAdProductAssetId || ''}
                              onChange={e => setYoloAdProductAssetId(e.target.value || null)}
                              className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                            >
                              <option value="">Product image (none)</option>
                              {assets.filter((asset) => asset.type === 'image').map((asset) => (
                                <option key={asset.id} value={asset.id}>{asset.name}</option>
                              ))}
                            </select>
                            <select
                              value={yoloAdModelAssetId || ''}
                              onChange={e => setYoloAdModelAssetId(e.target.value || null)}
                              className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                            >
                              <option value="">Model image (none)</option>
                              {assets.filter((asset) => asset.type === 'image').map((asset) => (
                                <option key={asset.id} value={asset.id}>{asset.name}</option>
                              ))}
                            </select>
                          </div>
                          <div className="mt-2">
                            <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Consistency Strength</label>
                            <select
                              value={yoloAdConsistency}
                              onChange={e => setYoloAdConsistency(e.target.value)}
                              className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                            >
                              {Object.entries(YOLO_AD_REFERENCE_CONSISTENCY_OPTIONS).map(([value, label]) => (
                                <option key={value} value={value}>{label}</option>
                              ))}
                            </select>
                            {yoloAdHasReferenceAnchors && !yoloStoryboardSupportsReferenceAnchors && (
                              <div className="mt-1 text-[10px] text-yellow-400">
                                The selected keyframe workflow does not support product/model anchors.
                              </div>
                            )}
                          </div>
                        </div>
                      </>
                    )}

                    {directorSubTab === 'setup' && (
                  <>
                    <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/50 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[10px] uppercase tracking-wider text-sf-text-muted">{DIRECTOR_MODE_BETA_LABEL} dependencies</div>
                        <button
                          type="button"
                          onClick={() => {
                            void runYoloDependencySnapshotCheck()
                          }}
                          disabled={!isConnected || yoloDependencyPanel.status === 'checking' || yoloDependencyCheckInProgress}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] border transition-colors ${
                            !isConnected || yoloDependencyPanel.status === 'checking' || yoloDependencyCheckInProgress
                              ? 'border-sf-dark-600 text-sf-text-muted cursor-not-allowed'
                              : 'border-sf-dark-500 text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400'
                          }`}
                        >
                          <RefreshCw className={`w-3 h-3 ${
                            yoloDependencyPanel.status === 'checking' || yoloDependencyCheckInProgress ? 'animate-spin' : ''
                          }`} />
                          Re-check
                        </button>
                      </div>

                      {yoloDependencyPanel.status === 'offline' && (
                        <div className="mt-2 text-[10px] text-yellow-400">ComfyUI is offline. Start ComfyUI to verify dependencies.</div>
                      )}
                      {yoloDependencyPanel.status === 'checking' && (
                        <div className="mt-2 text-[10px] text-yellow-400">Checking storyboard/video workflow dependencies...</div>
                      )}
                      {yoloDependencyPanel.status === 'error' && (
                        <div className="mt-2 text-[10px] text-sf-error">
                          Dependency check failed{yoloDependencyPanel.error ? ` (${yoloDependencyPanel.error})` : ''}.
                        </div>
                      )}

                      <div className="mt-2 space-y-1.5">
                        {yoloDependencyWorkflowIds.map((workflow) => {
                          const result = yoloDependencyPanel.byWorkflow?.[workflow]
                          const isMissing = Boolean(result?.hasPack && result?.hasBlockingIssues)
                          const rowStatus = !result
                            ? (yoloDependencyPanel.status === 'checking' ? 'Checking...' : 'Not checked')
                            : result.status === 'error'
                              ? 'Check failed'
                              : result.status === 'no-pack' || !result.hasPack
                                ? 'No manifest'
                                : isMissing
                                  ? 'Missing required'
                                  : result.status === 'partial'
                                    ? 'Partially verified'
                                    : 'Ready'
                          const rowToneClass = isMissing
                            ? 'text-sf-error'
                            : result?.status === 'partial'
                              ? 'text-yellow-400'
                              : result?.status === 'ready'
                                ? 'text-green-400'
                                : 'text-sf-text-muted'

                          return (
                            <details key={workflow} open={isMissing} className="rounded border border-sf-dark-700 bg-sf-dark-900/50 px-2 py-1">
                              <summary className="cursor-pointer list-none flex items-center justify-between gap-2 text-[10px]">
                                <span className="text-sf-text-secondary truncate">{getWorkflowDisplayLabel(workflow)}</span>
                                <span className={rowToneClass}>{rowStatus}</span>
                              </summary>

                              {result && (
                                <div className="mt-1.5 space-y-1 text-[10px]">
                                  {result.missingNodes?.length > 0 && (
                                    <div>
                                      <div className="text-sf-text-muted mb-0.5">Missing nodes</div>
                                      <div className="space-y-0.5">
                                        {result.missingNodes.map((node) => (
                                          <div key={node.classType} className="text-sf-error break-all">{node.classType}</div>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {result.missingModels?.length > 0 && (
                                    <div>
                                      <div className="text-sf-text-muted mb-0.5">Missing models</div>
                                      <div className="space-y-0.5">
                                        {result.missingModels.map((model) => (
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

                                  {result.missingAuth && (
                                    <div className="flex items-center justify-between gap-2 rounded border border-yellow-400/30 bg-yellow-400/5 px-2 py-1.5">
                                      <div className="flex items-center gap-1.5 text-yellow-300">
                                        <KeyRound className="h-3 w-3" />
                                        <span>Cloud API key needed</span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={(event) => { event.stopPropagation(); setApiKeyDialogOpen(true) }}
                                        className="rounded bg-sf-accent px-2 py-0.5 text-[10px] font-medium text-white transition-colors hover:bg-sf-accent/90"
                                      >
                                        Set up key
                                      </button>
                                    </div>
                                  )}

                                  {result.hasPriceMetadata && (
                                    <div>
                                      <div className="text-sf-text-muted mb-0.5">Price metadata</div>
                                      {result.estimatedCredits ? (
                                        <div className="text-amber-300">
                                          Estimated per run: {formatCreditsRange(result.estimatedCredits, 1)}
                                        </div>
                                      ) : (
                                        <div className="text-yellow-400">
                                          Price badge found, but numeric credits could not be parsed.
                                        </div>
                                      )}
                                      {result.badgeSummaries?.slice(0, 2).map((entry, idx) => (
                                        <div key={`${entry.classType}:${idx}`} className="text-sf-text-muted break-all">
                                          {entry.classType}: {entry.text}
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {result.unresolvedModels?.length > 0 && result.status !== 'missing' && (
                                    <div className="text-yellow-400">
                                      {result.unresolvedModels.length} model check(s) could not be auto-verified.
                                    </div>
                                  )}
                                </div>
                              )}
                            </details>
                          )
                        })}
                      </div>
                    </div>

                    <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/50 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[10px] uppercase tracking-wider text-sf-text-muted">Cloud credits (estimate)</div>
                      </div>

                      <div className="mt-2 text-[10px] text-sf-text-secondary space-y-1.5">
                        {yoloCloudCreditRows.map((row) => {
                          const runCountLabel = `${Math.max(0, Number(row.runCount) || 0)} run${Math.max(0, Number(row.runCount) || 0) === 1 ? '' : 's'}`
                          const lineLabel = `${row.stageLabel} (${row.workflowLabel})`
                          if (!row.isCloud) {
                            return (
                              <div key={row.id} className="flex items-center justify-between gap-2">
                                <span className="truncate">{lineLabel}</span>
                                <span className="text-sf-text-muted">Local (no credits)</span>
                              </div>
                            )
                          }
                          if (row.estimatedCredits) {
                            return (
                              <div key={row.id} className="space-y-0.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="truncate">{lineLabel}</span>
                                  <span className="flex items-center gap-1 text-amber-300 whitespace-nowrap">
                                    <span>
                                      {formatCreditsRange(row.estimatedCredits, 1)} / run
                                      <span className="text-sf-text-muted"> ({formatUsdRangeFromCredits(row.estimatedCredits, 1)} / run)</span>
                                    </span>
                                    {row.hasPriceMetadata && (
                                      <span className="text-yellow-400">(dynamic pricing)</span>
                                    )}
                                  </span>
                                </div>
                                <div className="text-sf-text-muted">
                                  Plan ({runCountLabel}): {formatCreditsRange(row.estimatedCredits, row.runCount)} ({formatUsdRangeFromCredits(row.estimatedCredits, row.runCount)})
                                </div>
                              </div>
                            )
                          }
                          return (
                            <div key={row.id} className="flex items-center justify-between gap-2">
                              <span className="truncate">{lineLabel}</span>
                              <span className="text-yellow-400">
                                {row.hasPriceMetadata ? 'Dynamic pricing (estimate unavailable)' : 'No credit metadata'}
                              </span>
                            </div>
                          )
                        })}

                        {yoloCloudCreditProjection.hasAnyCloudRows ? (
                          <div className="pt-1.5 border-t border-sf-dark-700">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sf-text-muted">Projected cloud total (current plan)</span>
                              <span className="text-amber-300">
                                {yoloCloudCreditProjection.hasKnownCloudEstimates
                                  ? (
                                    yoloCloudCreditProjection.hasUnknownCloudEstimates
                                      ? `${formatCreditsRange({ min: yoloCloudCreditProjection.minTotal, max: yoloCloudCreditProjection.maxTotal }, 1)} (${formatUsdRangeFromCredits({ min: yoloCloudCreditProjection.minTotal, max: yoloCloudCreditProjection.maxTotal }, 1)}) + unknown`
                                      : `${formatCreditsRange({ min: yoloCloudCreditProjection.minTotal, max: yoloCloudCreditProjection.maxTotal }, 1)} (${formatUsdRangeFromCredits({ min: yoloCloudCreditProjection.minTotal, max: yoloCloudCreditProjection.maxTotal }, 1)})`
                                  )
                                  : 'Unknown'}
                              </span>
                            </div>
                            {yoloCloudCreditProjection.hasUnknownCloudEstimates && (
                              <div className="mt-0.5 text-yellow-400">
                                Some selected cloud workflows have unknown credit estimates.
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="pt-1.5 border-t border-sf-dark-700 text-sf-text-muted">
                            No cloud workflows selected.
                          </div>
                        )}
                      </div>

                      <div className="mt-2 text-[9px] text-sf-text-muted">
                        Estimates are derived from workflow node price metadata when available. USD values use 211 credits = $1. Final billing can vary by runtime provider settings.
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setDirectorSubTab('plan-script')}
                      className="w-full px-3 py-2 rounded-lg bg-sf-accent hover:bg-sf-accent-hover text-white text-xs"
                    >
                      Next: Script
                    </button>
                  </>
                )}

                    {directorSubTab === 'plan-script' && (
                  <>
                    <div className="grid grid-cols-1 gap-2">
                      <button
                        type="button"
                        onClick={handleBuildActiveYoloPlan}
                        className="px-3 py-2 rounded-lg bg-sf-accent hover:bg-sf-accent-hover text-white text-xs"
                      >
                        {(() => {
                          const isAltActive = isYoloMusicMode && !yoloMusicIsMasterActive
                          const verb = yoloActivePlanIsStale ? 'Rebuild' : 'Build'
                          if (isAltActive) {
                            const passName = getMusicVideoPassDisplayName(yoloMusicActiveAltScript.passType)
                            return `${verb} Plan — ${passName}${yoloMusicActiveAltScript.label ? `: ${yoloMusicActiveAltScript.label}` : ''}`
                          }
                          return `${verb} Plan`
                        })()}
                      </button>
                      <div className="text-[10px] text-sf-text-muted">
                        {(() => {
                          const isAltActive = isYoloMusicMode && !yoloMusicIsMasterActive
                          if (yoloActivePlanIsStale) {
                            return isAltActive
                              ? 'This alt pass\u2019s script or the shared settings changed since the last build. Rebuild to refresh its shots.'
                              : 'Your script or reference settings changed since the last build. Rebuild the plan to refresh all keyframe and video prompts.'
                          }
                          return isAltActive
                            ? 'Each alt pass keeps its own plan. Build it, then continue into Storyboard / Keyframes / Videos to generate just this pass.'
                            : 'Build plan, then continue through Keyframes and Videos for batch generation.'
                        })()}
                      </div>
                    </div>

                  </>
                )}

                    {(isYoloStillsStep || isYoloVideoStep) && (
                  yoloCanEditScenes ? (
                  <div className="space-y-3">
                    {yoloDependencyCheckInProgress && (
                      <div className="text-[10px] text-yellow-400">Checking {DIRECTOR_MODE_BETA_LABEL} workflow dependencies...</div>
                    )}

                    {isYoloMusicMode && (() => {
                      // Active-pass banner — always visible on the Keyframes/Videos
                      // steps so the user never has to guess which pass they're
                      // editing. Renders the full pass switcher (Master + every
                      // alt) so the user can pivot between any pass without
                      // bouncing back to the Script step first.
                      //
                      // The banner also flips border/tone between neutral
                      // (master) and accent (alt) so a quick glance confirms
                      // whether the current view is the backbone performance or
                      // an editorial alt pass.
                      const isAltActive = !yoloMusicIsMasterActive
                      const tone = isAltActive
                        ? 'border-sf-accent/60 bg-sf-accent/10'
                        : 'border-sf-dark-700 bg-sf-dark-800/60'
                      return (
                        <div className={`rounded-lg border ${tone} px-3 py-2`}>
                          <div className="flex items-center justify-between gap-3 flex-wrap">
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span className="text-[10px] uppercase tracking-wider text-sf-text-muted whitespace-nowrap">
                                Editing pass:
                              </span>
                              {renderPassTabStrip('compact')}
                            </div>
                            <button
                              type="button"
                              onClick={() => setDirectorSubTab('plan-script')}
                              className="text-[10px] px-2 py-1 rounded bg-sf-dark-700 hover:bg-sf-dark-600 text-sf-text-secondary hover:text-sf-text-primary flex-shrink-0"
                              title="Jump to the Script step for the active pass"
                            >
                              Edit script
                            </button>
                          </div>
                        </div>
                      )
                    })()}

                    <div className="p-3 rounded-lg bg-sf-dark-800/70 border border-sf-dark-700 text-xs text-sf-text-secondary">
                      <div className="font-medium text-sf-text-primary mb-1">{yoloModeLabel} Plan Status</div>
                      <div>Scenes: {yoloSceneCount}</div>
                      <div>Planned variants: {yoloVariants.length}</div>
                      <div>Queue variants: {yoloQueueVariants.length}</div>
                      <div>Keyframes ready: {yoloStoryboardReadyCount} / {yoloQueueVariants.length}</div>
                      {yoloActivePlanIsStale && (
                        <div className="mt-1 text-yellow-300">Plan is stale. Rebuild before creating keyframes or videos.</div>
                      )}
                    </div>
                    <div className="text-[10px] text-yellow-300/90 leading-relaxed">
                      Tip: Scene text is reference-only. Refine the keyframe prompt, motion prompt, camera direction, camera preset, duration, and takes before creating keyframes or videos.
                    </div>

                  <div className="grid grid-cols-[220px_minmax(0,1fr)] gap-4">
                    <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/40 p-3 h-fit sticky top-2">
                      <div className="text-[10px] text-sf-text-muted uppercase tracking-wider">Scene Navigator</div>
                      <div className="mt-2 space-y-1 max-h-[70vh] overflow-y-auto pr-1">
                        {yoloActivePlan.map((scene) => {
                          const stats = yoloSceneStats.get(scene.id) || { shotCount: 0, variantCount: 0, readyCount: 0 }
                          const isSelected = scene.id === selectedYoloSceneId
                          return (
                            <button
                              key={scene.id}
                              type="button"
                              onClick={() => setSelectedYoloSceneId(scene.id)}
                              className={`w-full text-left rounded border px-2 py-1.5 transition-colors ${
                                isSelected
                                  ? 'border-sf-accent bg-sf-accent/15 text-sf-accent'
                                  : 'border-sf-dark-700 bg-sf-dark-900/70 text-sf-text-secondary hover:border-sf-dark-500'
                              }`}
                            >
                              <div className="text-[11px] font-medium">{scene.id}</div>
                              <div className="mt-0.5 text-[9px] opacity-80">
                                Shots: {stats.shotCount}
                              </div>
                              <div className="text-[9px] opacity-80">
                                Keyframes: {stats.readyCount}/{stats.variantCount}
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div className="space-y-3">
                      {selectedYoloScene && (
                        <div key={selectedYoloScene.id} className="p-3 rounded-lg border border-sf-dark-700 bg-sf-dark-800/40 space-y-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="text-xs font-semibold text-sf-text-primary">
                              {selectedYoloScene.id}
                              {selectedYoloSceneIndex >= 0 ? ` (${selectedYoloSceneIndex + 1}/${yoloActivePlan.length})` : ''}
                            </div>
                          </div>

                          <div>
                            <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Scene</label>
                            <div className="mt-1 w-full bg-sf-dark-900 border border-sf-dark-700 rounded px-2 py-1 text-xs text-sf-text-secondary">
                              {selectedYoloScene.contextText || selectedYoloScene.summary || selectedYoloScene.rawText || 'Scene details'}
                            </div>
                          </div>

                          <div className="space-y-2">
                            {(selectedYoloScene.shots || []).map((shot) => {
                              const hasShotStoryboardFrame = yoloQueueVariants.some((variant) => (
                                variant.sceneId === selectedYoloScene.id
                                && variant.shotId === shot.id
                                && yoloStoryboardAssetMap.has(variant.key)
                              ))
                              return (
                              <div key={shot.id} className="rounded border border-sf-dark-700 bg-sf-dark-900/70 p-2 space-y-2">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <div className="text-[11px] text-sf-text-primary">{shot.id}</div>
                                  </div>
                                  <div className="flex flex-wrap items-center justify-end gap-2">
                                    {isYoloStillsStep && (
                                      <button
                                        type="button"
                                        onClick={() => { void handleQueueYoloShotStoryboard(selectedYoloScene.id, shot.id) }}
                                        disabled={yoloDependencyCheckInProgress}
                                        className={`px-2 py-1 rounded text-[10px] whitespace-nowrap ${
                                          yoloDependencyCheckInProgress
                                            ? 'bg-sf-dark-700 text-sf-text-muted cursor-not-allowed'
                                            : 'bg-sf-accent hover:bg-sf-accent-hover text-white'
                                        }`}
                                      >
                                        Create Keyframe
                                      </button>
                                    )}
                                    {isYoloVideoStep && (
                                      <button
                                        type="button"
                                        onClick={() => { void handleQueueYoloShotVideo(selectedYoloScene.id, shot.id) }}
                                        disabled={yoloDependencyCheckInProgress || !hasShotStoryboardFrame}
                                        title={!hasShotStoryboardFrame ? 'Create this shot keyframe first' : ''}
                                        className={`px-2 py-1 rounded text-[10px] whitespace-nowrap ${
                                          yoloDependencyCheckInProgress || !hasShotStoryboardFrame
                                            ? 'bg-sf-dark-700 text-sf-text-muted cursor-not-allowed'
                                            : 'bg-sf-accent hover:bg-sf-accent-hover text-white'
                                        }`}
                                      >
                                        {yoloSelectedVideoWorkflowIds.length > 1 ? 'Create Shot Video (A/B)' : 'Create Shot Video'}
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <div className="space-y-2">
                                  <div>
                                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Keyframe Prompt</label>
                                    <input
                                      type="text"
                                      value={shot.imageBeat || shot.beat || ''}
                                      onChange={e => handleYoloShotImageBeatChange(selectedYoloScene.id, shot.id, e.target.value)}
                                      className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Motion Prompt</label>
                                    <input
                                      type="text"
                                      value={shot.videoBeat || shot.beat || ''}
                                      onChange={e => handleYoloShotVideoBeatChange(selectedYoloScene.id, shot.id, e.target.value)}
                                      className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Camera Direction</label>
                                    <input
                                      type="text"
                                      value={shot.cameraDirection || ''}
                                      onChange={e => handleYoloShotCameraDirectionChange(selectedYoloScene.id, shot.id, e.target.value)}
                                      className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                      placeholder="e.g. subtle push-in, locked close-up, gentle backward tracking"
                                    />
                                  </div>
                                </div>

                                <div>
                                  <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Camera Setup Preset</label>
                                  <select
                                    value={shot.cameraPresetId || 'auto'}
                                    onChange={e => handleYoloShotCameraPresetChange(selectedYoloScene.id, shot.id, e.target.value)}
                                    className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                  >
                                    {YOLO_CAMERA_PRESET_OPTIONS.map((preset) => (
                                      <option key={preset.id} value={preset.id}>{preset.label}</option>
                                    ))}
                                  </select>
                                  <div className="mt-1 text-[10px] text-sf-text-muted">
                                    Active angles: {(shot.angles || []).join(', ')}
                                  </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Duration (s)</label>
                                    <input
                                      type="number"
                                      min={2}
                                      max={5}
                                      step={0.5}
                                      value={shot.durationSeconds}
                                      onChange={e => handleYoloShotDurationChange(selectedYoloScene.id, shot.id, e.target.value)}
                                      className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Takes</label>
                                    <input
                                      type="number"
                                      min={1}
                                      max={4}
                                      value={shot.takesPerAngle}
                                      onChange={e => handleYoloShotTakesChange(selectedYoloScene.id, shot.id, e.target.value)}
                                      className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                    />
                                  </div>
                                </div>
                              </div>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                    <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/50 p-3">
                      <div className="text-[10px] uppercase tracking-wider text-sf-text-muted flex items-center gap-2">
                        <span>
                          {isYoloStillsStep ? 'Batch Create Keyframes (All Scenes & Shots)' : 'Batch Create Videos (All Scenes & Shots)'}
                        </span>
                        {isYoloMusicMode && yoloMusicActiveAltScript && (
                          <span
                            className="px-1.5 py-0.5 rounded bg-sf-dark-900 border border-sf-dark-600 text-[9px] tracking-wider text-sf-text-secondary normal-case"
                            title={`Generating for alt pass: ${yoloMusicActiveAltScript.label}`}
                          >
                            For: {getMusicVideoPassBadge(yoloMusicActiveAltScript.passType)} · {yoloMusicActiveAltScript.label}
                          </span>
                        )}
                        {isYoloMusicMode && !yoloMusicActiveAltScript && (
                          <span className="px-1.5 py-0.5 rounded bg-sf-dark-900 border border-sf-dark-600 text-[9px] tracking-wider text-sf-text-secondary normal-case">
                            For: Master Performance
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[10px] text-sf-text-muted">
                        {isYoloStillsStep
                          ? (
                            isYoloMusicMode
                              ? `These actions run across the full plan of the ${yoloMusicActiveAltScript ? `"${yoloMusicActiveAltScript.label}" alt` : 'Master'} pass. Generated assets will be tagged with this pass.`
                              : 'These actions run across the full plan, not just the selected shot.'
                          )
                          : `Keyframes ready: ${yoloStoryboardReadyCount}/${yoloQueueVariants.length}. Videos use keyframe images.`}
                      </div>
                      <div className={`mt-2 grid grid-cols-1 gap-2 ${isYoloStillsStep ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
                        {isYoloStillsStep ? (
                          <>
                            <button
                              type="button"
                              onClick={() => { void handleQueueYoloStoryboards() }}
                              disabled={yoloDependencyCheckInProgress}
                              title={yoloDependencyCheckInProgress
                                ? 'Wait for dependency check to finish'
                                : (isYoloMusicMode && yoloMusicActiveAltScript
                                  ? `Generate keyframes for the "${yoloMusicActiveAltScript.label}" alt pass. Assets will be tagged with this pass.`
                                  : (isYoloMusicMode
                                    ? 'Generate keyframes for the Master Performance pass.'
                                    : 'Queues still-image jobs for all shots in this plan'))}
                              className={`px-3 py-2 rounded-lg text-xs ${
                                yoloDependencyCheckInProgress
                                  ? 'bg-sf-dark-700 text-sf-text-muted cursor-not-allowed'
                                  : 'bg-sf-accent hover:bg-sf-accent-hover text-white'
                              }`}
                            >
                              {isYoloMusicMode && yoloMusicActiveAltScript
                                ? `Create Keyframes [${getMusicVideoPassBadge(yoloMusicActiveAltScript.passType)}]`
                                : 'Create Keyframes'}
                            </button>
                            <button
                              type="button"
                              onClick={() => { void handleCreateStoryboardPdf() }}
                              disabled={creatingStoryboardPdf || yoloStoryboardAssetMap.size === 0}
                              className={`px-3 py-2 rounded-lg text-xs inline-flex items-center justify-center gap-1 ${
                                creatingStoryboardPdf || yoloStoryboardAssetMap.size === 0
                                  ? 'bg-sf-dark-700 text-sf-text-muted cursor-not-allowed'
                                  : 'bg-sf-dark-700 hover:bg-sf-dark-600 text-sf-text-secondary'
                              }`}
                              title={yoloStoryboardAssetMap.size === 0 ? 'Generate keyframe images first' : 'Create a PDF from the latest keyframe images'}
                            >
                              {creatingStoryboardPdf && <Loader2 className="w-3 h-3 animate-spin" />}
                              {creatingStoryboardPdf ? 'Creating PDF...' : 'Create Storyboard PDF'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDirectorSubTab('video-pass')}
                              disabled={yoloStoryboardReadyCount === 0}
                              title={yoloStoryboardReadyCount === 0 ? 'Create at least one keyframe first' : 'Continue to Videos step'}
                              className={`px-3 py-2 rounded-lg text-xs ${
                                yoloStoryboardReadyCount === 0
                                  ? 'bg-sf-dark-700 text-sf-text-muted cursor-not-allowed'
                                  : 'bg-sf-accent hover:bg-sf-accent-hover text-white'
                              }`}
                            >
                              Next: Videos
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setDirectorSubTab('scene-shot')}
                              className="px-3 py-2 rounded-lg text-xs bg-sf-dark-700 hover:bg-sf-dark-600 text-sf-text-secondary"
                            >
                              Back: Keyframes
                            </button>
                            <button
                              type="button"
                              onClick={() => { void handleQueueYoloVideos() }}
                              disabled={yoloDependencyCheckInProgress || yoloStoryboardReadyCount === 0}
                              title={yoloDependencyCheckInProgress
                                ? 'Wait for dependency check to finish'
                                : yoloStoryboardReadyCount === 0
                                  ? 'Create keyframes first'
                                  : (isYoloMusicMode && yoloMusicActiveAltScript
                                    ? `Generate videos for the "${yoloMusicActiveAltScript.label}" alt pass. Assets will be tagged with this pass.`
                                    : (isYoloMusicMode
                                      ? 'Generate videos for the Master Performance pass.'
                                      : 'Queues video generation jobs for all shots in this plan'))}
                              className={`px-3 py-2 rounded-lg text-xs ${
                                yoloDependencyCheckInProgress || yoloStoryboardReadyCount === 0
                                  ? 'bg-sf-dark-700 text-sf-text-muted cursor-not-allowed'
                                  : 'bg-sf-accent hover:bg-sf-accent-hover text-white'
                              }`}
                            >
                              {isYoloMusicMode && yoloMusicActiveAltScript
                                ? `Create Videos [${getMusicVideoPassBadge(yoloMusicActiveAltScript.passType)}]`
                                : 'Create Videos'}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  ) : (
                    <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/40 p-3 text-xs text-sf-text-secondary space-y-2">
                      <div className="font-medium text-sf-text-primary">Build a plan to unlock Keyframes and Videos</div>
                      <div>Go to Step 2 (Script), click Build Plan, then continue into Steps 3 and 4.</div>
                      <button
                        type="button"
                        onClick={() => setDirectorSubTab('plan-script')}
                        className="px-3 py-1.5 rounded bg-sf-dark-700 hover:bg-sf-dark-600 text-sf-text-secondary text-[11px]"
                      >
                        Go to Script
                      </button>
                    </div>
                  )
                    )}
                  </>
  )
}
