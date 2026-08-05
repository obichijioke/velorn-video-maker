import { useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Edit3,
  Image as ImageIcon,
  Plus,
  Trash2,
} from 'lucide-react'

// Group a flat shot plan into ordered scenes by each shot's `scene` field
// (first-appearance order). Scenes are defined purely by their shots.
function buildGroups(shotPlan = []) {
  const order = []
  const map = new Map()
  for (const shot of Array.isArray(shotPlan) ? shotPlan : []) {
    const scene = String(shot?.scene || 'Scene 1')
    if (!map.has(scene)) {
      map.set(scene, [])
      order.push(scene)
    }
    map.get(scene).push(shot)
  }
  return order.map((scene) => ({ scene, shots: map.get(scene) }))
}

// Flatten grouped scenes back into a contiguous flat plan. Writing scene blocks
// contiguously keeps grouping stable after any reorder / move operation.
function flattenGroups(groups) {
  return groups.flatMap((group) => group.shots.map((shot) => ({ ...shot, scene: group.scene })))
}

function assetThumbUrl(asset) {
  return asset?.thumbnailUrl || asset?.url || asset?.proxyUrl || asset?.path || ''
}

const FieldLabel = ({ children }) => (
  <label className="text-[10px] uppercase tracking-wide text-sf-text-muted">{children}</label>
)

/**
 * Reorderable scene / beat board for the short-film Shot Plan step.
 *
 * Groups the flat shot plan by scene, and lets the user collapse scenes, reorder
 * whole scenes and shots within a scene, move a shot to a different scene, edit
 * shot details, and remove shots. Every mutation flattens back to a plan array
 * and is committed through `onShotPlanChange` so downstream (keyframes, videos,
 * assemble) picks up the new order.
 */
export default function ShortFilmSceneBoard({
  shotPlan = [],
  onShotPlanChange,
  onUpdateShot,
  locations = [],
  characters = [],
  dialogueLines = [],
  keyframeAssetByShotId = new Map(),
}) {
  const [collapsed, setCollapsed] = useState({})
  const [editingShotId, setEditingShotId] = useState('')

  const groups = buildGroups(shotPlan)
  const commit = (nextGroups) => onShotPlanChange?.(flattenGroups(nextGroups.filter((group) => group.shots.length > 0)))

  const toggleCollapsed = (scene) => setCollapsed((prev) => ({ ...prev, [scene]: !prev[scene] }))

  const moveScene = (index, direction) => {
    const target = index + direction
    if (target < 0 || target >= groups.length) return
    const next = groups.slice()
    const [group] = next.splice(index, 1)
    next.splice(target, 0, group)
    commit(next)
  }

  const renameScene = (index, name) => {
    const trimmed = String(name || '').trim()
    if (!trimmed) return
    commit(groups.map((group, i) => (i === index ? { ...group, scene: trimmed } : group)))
  }

  const addScene = () => {
    const name = `Scene ${groups.length + 1}`
    const newShot = {
      id: `shot-${Date.now()}`,
      scene: name,
      title: 'New shot',
      type: 'shot',
      locationSlug: locations[0]?.slug || '',
      characterSlug: '',
      dialogueId: '',
      keyframe: '',
      motion: '',
      duration: 4,
    }
    commit([...groups, { scene: name, shots: [newShot] }])
  }

  const moveShotWithinScene = (sceneIndex, shotIndex, direction) => {
    const target = shotIndex + direction
    const group = groups[sceneIndex]
    if (!group || target < 0 || target >= group.shots.length) return
    const shots = group.shots.slice()
    const [shot] = shots.splice(shotIndex, 1)
    shots.splice(target, 0, shot)
    commit(groups.map((entry, i) => (i === sceneIndex ? { ...entry, shots } : entry)))
  }

  const moveShotToScene = (shot, targetScene) => {
    if (!targetScene || shot.scene === targetScene) return
    const stripped = groups.map((group) => ({ ...group, shots: group.shots.filter((s) => s.id !== shot.id) }))
    let targetGroup = stripped.find((group) => group.scene === targetScene)
    if (!targetGroup) {
      targetGroup = { scene: targetScene, shots: [] }
      stripped.push(targetGroup)
    }
    targetGroup.shots.push({ ...shot, scene: targetScene })
    commit(stripped)
  }

  const removeShot = (shot) => {
    commit(groups.map((group) => ({ ...group, shots: group.shots.filter((s) => s.id !== shot.id) })))
  }

  const sceneNames = groups.map((group) => group.scene)

  if (groups.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-sf-dark-600 bg-sf-dark-900/80 px-4 py-8 text-center text-sm text-sf-text-muted">
        Generate a shot plan after pasting the screenplay.
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-sf-text-muted">
          Scenes and shots assemble to the timeline in this order. Reorder scenes and shots, or move a shot to another scene.
        </p>
        <button
          type="button"
          onClick={addScene}
          className="inline-flex items-center gap-1.5 rounded-lg border border-sf-dark-600 bg-sf-dark-800 px-2.5 py-1.5 text-[11px] font-semibold text-sf-text-secondary hover:border-sf-dark-500 hover:text-sf-text-primary"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Scene
        </button>
      </div>

      {groups.map((group, sceneIndex) => {
        const isCollapsed = Boolean(collapsed[group.scene])
        const totalDuration = group.shots.reduce((sum, shot) => sum + (Number(shot.duration) || 0), 0)
        return (
          <div key={group.scene} className="rounded-xl border border-sf-dark-700 bg-sf-dark-900/80">
            <div className="flex items-center gap-2 border-b border-sf-dark-700 px-3 py-2">
              <button
                type="button"
                onClick={() => toggleCollapsed(group.scene)}
                className="text-sf-text-muted hover:text-sf-text-primary"
                title={isCollapsed ? 'Expand scene' : 'Collapse scene'}
              >
                {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              <input
                defaultValue={group.scene}
                key={`${group.scene}-name`}
                onBlur={(event) => renameScene(sceneIndex, event.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-sf-text-primary outline-none hover:border-sf-dark-600 focus:border-sf-accent"
              />
              <span className="whitespace-nowrap text-[10px] text-sf-text-muted">
                {group.shots.length} shot{group.shots.length === 1 ? '' : 's'} · {totalDuration}s
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => moveScene(sceneIndex, -1)}
                  disabled={sceneIndex === 0}
                  className="rounded border border-sf-dark-700 p-1 text-sf-text-muted hover:border-sf-dark-500 hover:text-sf-text-primary disabled:opacity-30"
                  title="Move scene up"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveScene(sceneIndex, 1)}
                  disabled={sceneIndex === groups.length - 1}
                  className="rounded border border-sf-dark-700 p-1 text-sf-text-muted hover:border-sf-dark-500 hover:text-sf-text-primary disabled:opacity-30"
                  title="Move scene down"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {!isCollapsed && (
              <div className="space-y-2 p-3">
                {group.shots.map((shot, shotIndex) => {
                  const location = locations.find((entry) => entry.slug === shot.locationSlug)
                  const character = characters.find((entry) => entry.slug === shot.characterSlug)
                  const dialogue = dialogueLines.find((entry) => entry.id === shot.dialogueId)
                  const keyframeAsset = keyframeAssetByShotId.get(shot.id)
                  const thumbUrl = assetThumbUrl(keyframeAsset)
                  const isEditing = editingShotId === shot.id
                  return (
                    <div key={shot.id} className="rounded-lg border border-sf-dark-700 bg-sf-dark-950 p-3">
                      <div className="flex items-start gap-3">
                        <div className="flex flex-col gap-1 pt-0.5">
                          <button
                            type="button"
                            onClick={() => moveShotWithinScene(sceneIndex, shotIndex, -1)}
                            disabled={shotIndex === 0}
                            className="rounded border border-sf-dark-700 p-0.5 text-sf-text-muted hover:border-sf-dark-500 hover:text-sf-text-primary disabled:opacity-30"
                            title="Move shot up"
                          >
                            <ChevronUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveShotWithinScene(sceneIndex, shotIndex, 1)}
                            disabled={shotIndex === group.shots.length - 1}
                            className="rounded border border-sf-dark-700 p-0.5 text-sf-text-muted hover:border-sf-dark-500 hover:text-sf-text-primary disabled:opacity-30"
                            title="Move shot down"
                          >
                            <ChevronDown className="h-3 w-3" />
                          </button>
                        </div>

                        {thumbUrl ? (
                          <div className="h-12 w-20 shrink-0 overflow-hidden rounded border border-sf-dark-700 bg-sf-dark-900">
                            <img src={thumbUrl} alt={shot.title || 'shot'} className="h-full w-full object-cover" />
                          </div>
                        ) : (
                          <div className="flex h-12 w-20 shrink-0 items-center justify-center rounded border border-dashed border-sf-dark-600 bg-sf-dark-900 text-sf-text-muted">
                            <ImageIcon className="h-4 w-4" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-sf-text-primary">{shot.title || 'Untitled shot'}</div>
                          <div className="mt-1 flex flex-wrap gap-1 text-[10px]">
                            <span className="rounded-full border border-sf-dark-600 px-2 py-0.5 text-sf-text-muted">{shot.type || 'shot'}</span>
                            <span className="rounded-full border border-sf-dark-600 px-2 py-0.5 text-sf-text-muted">{location?.name || shot.locationSlug || 'no location'}</span>
                            <span className="rounded-full border border-sf-dark-600 px-2 py-0.5 text-sf-text-muted">{shot.duration || 4}s</span>
                            {character && <span className="rounded-full border border-sf-accent/50 px-2 py-0.5 text-sf-accent">{character.name}</span>}
                            {dialogue && <span className="rounded-full border border-emerald-500/40 px-2 py-0.5 text-emerald-200">has dialogue</span>}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingShotId(isEditing ? '' : shot.id)}
                            className="rounded border border-sf-dark-700 p-1.5 text-sf-text-muted hover:border-sf-dark-500 hover:text-sf-text-primary"
                            title={isEditing ? 'Close editor' : 'Edit shot'}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeShot(shot)}
                            className="rounded border border-sf-dark-700 p-1.5 text-sf-text-muted hover:border-red-500/60 hover:text-red-300"
                            title="Remove shot"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="mt-3 border-t border-sf-dark-700 pt-3">
                          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                            <label className="block">
                              <FieldLabel>Shot title</FieldLabel>
                              <input
                                value={shot.title || ''}
                                onChange={(event) => onUpdateShot?.(shot.id, { title: event.target.value })}
                                className="mt-1 w-full rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
                              />
                            </label>
                            <label className="block">
                              <FieldLabel>Shot type</FieldLabel>
                              <input
                                value={shot.type || ''}
                                onChange={(event) => onUpdateShot?.(shot.id, { type: event.target.value })}
                                className="mt-1 w-full rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
                              />
                            </label>
                            <label className="block">
                              <FieldLabel>Duration</FieldLabel>
                              <input
                                type="number"
                                min="1"
                                max="30"
                                value={shot.duration || 4}
                                onChange={(event) => onUpdateShot?.(shot.id, { duration: Math.max(1, Math.min(30, Number(event.target.value) || 1)) })}
                                className="mt-1 w-full rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
                              />
                            </label>
                            <label className="block">
                              <FieldLabel>Move to scene</FieldLabel>
                              <select
                                value={shot.scene || group.scene}
                                onChange={(event) => moveShotToScene(shot, event.target.value)}
                                className="mt-1 w-full rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
                              >
                                {sceneNames.map((name) => (
                                  <option key={name} value={name}>{name}</option>
                                ))}
                              </select>
                            </label>
                          </div>
                          <div className="mt-3 grid gap-3 md:grid-cols-3">
                            <label className="block">
                              <FieldLabel>Location</FieldLabel>
                              <select
                                value={shot.locationSlug || ''}
                                onChange={(event) => onUpdateShot?.(shot.id, { locationSlug: event.target.value })}
                                className="mt-1 w-full rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
                              >
                                {locations.map((entry) => (
                                  <option key={entry.slug} value={entry.slug}>{entry.name}</option>
                                ))}
                              </select>
                            </label>
                            <label className="block">
                              <FieldLabel>Character reference</FieldLabel>
                              <select
                                value={shot.characterSlug || ''}
                                onChange={(event) => onUpdateShot?.(shot.id, { characterSlug: event.target.value })}
                                className="mt-1 w-full rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
                              >
                                <option value="">No specific character</option>
                                {characters.map((entry) => (
                                  <option key={entry.slug} value={entry.slug}>{entry.name}</option>
                                ))}
                              </select>
                            </label>
                            <label className="block">
                              <FieldLabel>Dialogue audio</FieldLabel>
                              <select
                                value={shot.dialogueId || ''}
                                onChange={(event) => onUpdateShot?.(shot.id, { dialogueId: event.target.value })}
                                className="mt-1 w-full rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
                              >
                                <option value="">No dialogue audio</option>
                                {dialogueLines.map((line) => (
                                  <option key={line.id} value={line.id}>{line.speaker}: {line.text}</option>
                                ))}
                              </select>
                            </label>
                          </div>
                          <div className="mt-3 grid gap-3 lg:grid-cols-2">
                            <label className="block">
                              <FieldLabel>Keyframe prompt</FieldLabel>
                              <textarea
                                value={shot.keyframe || ''}
                                onChange={(event) => onUpdateShot?.(shot.id, { keyframe: event.target.value })}
                                rows={4}
                                className="mt-1 w-full resize-y rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs leading-relaxed text-sf-text-primary outline-none focus:border-sf-accent"
                              />
                            </label>
                            <label className="block">
                              <FieldLabel>Motion prompt</FieldLabel>
                              <textarea
                                value={shot.motion || ''}
                                onChange={(event) => onUpdateShot?.(shot.id, { motion: event.target.value })}
                                rows={4}
                                className="mt-1 w-full resize-y rounded-lg border border-sf-dark-700 bg-sf-dark-950 px-3 py-2 text-xs leading-relaxed text-sf-text-primary outline-none focus:border-sf-accent"
                              />
                            </label>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
