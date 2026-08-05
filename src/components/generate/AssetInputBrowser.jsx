// ============================================
// Asset Input Browser (left column)
import useAssetsStore from '../../stores/assetsStore'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, FolderOpen, Music, Search } from 'lucide-react'

// ============================================
export default function AssetInputBrowser({
  selectedAsset,
  onSelectAsset,
  filterType,
  frameTime,
  onFrameTimeChange,
  assetSlots = [],
  activeSlotId = 'asset',
  onActiveSlotChange = null,
  selectedAssetFields = {},
  onSelectAssetField = null,
}) {
  const { assets, folders } = useAssetsStore()
  const [search, setSearch] = useState('')
  const [currentFolderId, setCurrentFolderId] = useState(null)
  const videoRef = useRef(null)
  const canvasRef = useRef(null)

  const normalizedSearch = search.trim().toLowerCase()
  const activeSlot = assetSlots.find((slot) => slot.id === activeSlotId) || assetSlots[0] || {
    id: 'asset',
    label: 'Input asset',
    assetType: filterType,
    isPrimary: true,
  }
  const selectedAssetForActiveSlot = activeSlot.isPrimary
    ? selectedAsset
    : (selectedAssetFields?.[activeSlot.id] || null)

  const handleSelectAssetForActiveSlot = useCallback((asset) => {
    if (activeSlot.isPrimary || activeSlot.id === 'asset') {
      onSelectAsset(asset)
      return
    }
    onSelectAssetField?.(activeSlot.id, asset)
  }, [activeSlot.id, activeSlot.isPrimary, onSelectAsset, onSelectAssetField])

  const isCompatibleAsset = useCallback((asset) => {
    if (!asset || asset.type === 'mask') return false
    if (activeSlot && !activeSlot.isPrimary && activeSlot.assetType) return asset.type === activeSlot.assetType
    if (filterType === 'image') return asset.type === 'image' || asset.type === 'video'
    if (filterType === 'video') return asset.type === 'video'
    if (filterType === 'audio') return asset.type === 'audio'
    return true
  }, [activeSlot, filterType])

  const compatibleAssets = useMemo(
    () => assets.filter(isCompatibleAsset),
    [assets, isCompatibleAsset]
  )

  const folderById = useMemo(() => {
    const map = new Map()
    ;(folders || []).forEach((folder) => {
      if (folder?.id) map.set(folder.id, folder)
    })
    return map
  }, [folders])

  const foldersByParent = useMemo(() => {
    const map = new Map()
    ;(folders || []).forEach((folder) => {
      const parentId = folder?.parentId || null
      const next = map.get(parentId) || []
      next.push(folder)
      map.set(parentId, next)
    })
    for (const list of map.values()) {
      list.sort((a, b) => String(a?.name || '').localeCompare(String(b?.name || '')))
    }
    return map
  }, [folders])

  const getFolderPath = useCallback((folderId = currentFolderId) => {
    const path = []
    let cursor = folderId
    const visited = new Set()
    while (cursor && !visited.has(cursor)) {
      visited.add(cursor)
      const folder = folderById.get(cursor)
      if (!folder) break
      path.unshift(folder)
      cursor = folder.parentId || null
    }
    return path
  }, [currentFolderId, folderById])

  const getDescendantFolderIds = useCallback((folderId) => {
    const ids = []
    const walk = (parentId) => {
      const children = foldersByParent.get(parentId) || []
      for (const child of children) {
        if (!child?.id) continue
        ids.push(child.id)
        walk(child.id)
      }
    }
    walk(folderId || null)
    return ids
  }, [foldersByParent])

  const getFolderAssetCount = useCallback((folderId) => {
    const folderIds = new Set([folderId || null, ...getDescendantFolderIds(folderId)])
    return compatibleAssets.filter((asset) => folderIds.has(asset.folderId || null)).length
  }, [compatibleAssets, getDescendantFolderIds])

  useEffect(() => {
    if (currentFolderId && !folderById.has(currentFolderId)) {
      setCurrentFolderId(null)
    }
  }, [currentFolderId, folderById])

  const currentSubfolders = useMemo(
    () => normalizedSearch ? [] : (foldersByParent.get(currentFolderId || null) || []),
    [currentFolderId, foldersByParent, normalizedSearch]
  )

  const visibleAssets = useMemo(() => {
    if (normalizedSearch) {
      return compatibleAssets.filter((asset) => {
        const nameMatches = String(asset.name || '').toLowerCase().includes(normalizedSearch)
        const pathMatches = getFolderPath(asset.folderId || null)
          .some((folder) => String(folder.name || '').toLowerCase().includes(normalizedSearch))
        return nameMatches || pathMatches
      })
    }
    return compatibleAssets.filter((asset) => (asset.folderId || null) === (currentFolderId || null))
  }, [compatibleAssets, currentFolderId, getFolderPath, normalizedSearch])

  const assetTypeLabel = filterType === 'image'
    ? 'image/video'
    : filterType || 'media'

  // When video loads, seek to frameTime
  useEffect(() => {
    if (videoRef.current && selectedAssetForActiveSlot?.type === 'video') {
      videoRef.current.currentTime = frameTime || 0
    }
  }, [frameTime, selectedAssetForActiveSlot])

  const handleVideoSeeked = () => {
    // Draw current frame to canvas for preview
    if (videoRef.current && canvasRef.current) {
      const v = videoRef.current
      const c = canvasRef.current
      c.width = v.videoWidth
      c.height = v.videoHeight
      c.getContext('2d').drawImage(v, 0, 0)
    }
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex-shrink-0 p-2 border-b border-sf-dark-700">
        <div className="text-[10px] text-sf-text-muted uppercase tracking-wider mb-2">Input Source</div>
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-sf-text-muted" />
          <input
            type="text" value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search assets..."
            className="w-full pl-7 pr-2 py-1 bg-sf-dark-800 border border-sf-dark-600 rounded text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
          />
        </div>
        <div className="mt-2 flex items-center gap-1 overflow-x-auto text-[10px]">
          <button
            type="button"
            onClick={() => setCurrentFolderId(null)}
            className={`flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors ${
              !currentFolderId && !normalizedSearch ? 'bg-sf-accent/15 text-sf-accent' : 'text-sf-text-muted hover:bg-sf-dark-700 hover:text-sf-text-primary'
            }`}
          >
            <FolderOpen className="h-3 w-3" />
            Assets
          </button>
          {getFolderPath().map((folder) => (
            <div key={folder.id} className="flex items-center gap-1">
              <ChevronRight className="h-3 w-3 flex-shrink-0 text-sf-text-muted" />
              <button
                type="button"
                onClick={() => setCurrentFolderId(folder.id)}
                className={`max-w-[120px] truncate rounded px-1.5 py-0.5 transition-colors ${
                  folder.id === currentFolderId && !normalizedSearch ? 'bg-sf-accent/15 text-sf-accent' : 'text-sf-text-muted hover:bg-sf-dark-700 hover:text-sf-text-primary'
                }`}
              >
                {folder.name}
              </button>
            </div>
          ))}
        </div>
        {normalizedSearch && (
          <div className="mt-1 text-[9px] text-sf-text-muted">
            Searching all folders
          </div>
        )}
        {assetSlots.length > 0 && (
          <div className="mt-2 space-y-1">
            <div className="text-[9px] uppercase tracking-wider text-sf-text-muted">
              Assign selected asset to
            </div>
            <div className="grid grid-cols-1 gap-1">
              {assetSlots.map((slot) => {
                const slotAsset = slot.isPrimary ? selectedAsset : selectedAssetFields?.[slot.id]
                const isActive = activeSlot.id === slot.id
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => onActiveSlotChange?.(slot.id)}
                    className={`rounded border px-2 py-1 text-left transition-colors ${
                      isActive
                        ? 'border-sf-accent bg-sf-accent/15 text-sf-accent'
                        : 'border-sf-dark-700 bg-sf-dark-800/70 text-sf-text-muted hover:border-sf-dark-500 hover:text-sf-text-primary'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[10px] font-medium">{slot.label}</span>
                      <span className="shrink-0 text-[8px] uppercase opacity-70">{slot.assetType || 'media'}</span>
                    </div>
                    <div className={`mt-0.5 truncate text-[9px] ${slotAsset ? 'text-sf-text-secondary' : 'text-sf-text-muted'}`}>
                      {slotAsset?.name || 'Nothing selected'}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Selected asset preview + frame grabber */}
      {selectedAssetForActiveSlot && (
        <div className="flex-shrink-0 border-b border-sf-dark-700 p-2">
          <div className="text-[10px] text-sf-text-muted mb-1">
            {activeSlot.label}: <span className="text-sf-text-primary">{selectedAssetForActiveSlot.name}</span>
          </div>
          {activeSlot.isPrimary && selectedAssetForActiveSlot.type === 'video' && filterType === 'image' ? (
            (() => {
              const durationSec = selectedAssetForActiveSlot.duration ?? selectedAssetForActiveSlot.settings?.duration ?? 5
              const fps = selectedAssetForActiveSlot.fps ?? selectedAssetForActiveSlot.settings?.fps ?? 24
              const totalFrames = Math.max(0, Math.floor(durationSec * fps))
              const currentFrame = Math.min(totalFrames, Math.round((frameTime || 0) * fps))
              return (
                <div className="space-y-2">
                  <div className="relative aspect-video bg-sf-dark-800 rounded overflow-hidden">
                    <video
                      ref={videoRef}
                      src={selectedAssetForActiveSlot.url}
                      className="w-full h-full object-contain"
                      muted
                      onSeeked={handleVideoSeeked}
                      onLoadedMetadata={() => { if (videoRef.current) videoRef.current.currentTime = frameTime || 0 }}
                    />
                    <canvas ref={canvasRef} className="hidden" />
                    <div className="absolute bottom-1 right-1 px-1.5 py-0.5 bg-black/70 rounded text-[9px] text-white">
                      Frame {currentFrame}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[9px] text-sf-text-muted w-6">0</span>
                    <input
                      type="range" min="0" max={durationSec} step={1 / Math.max(1, fps)}
                      value={frameTime || 0} onChange={e => onFrameTimeChange(parseFloat(e.target.value))}
                      className="flex-1 h-1 accent-sf-accent"
                    />
                    <span className="text-[9px] text-sf-text-muted w-8 text-right">{totalFrames}</span>
                  </div>
                  <div className="text-[9px] text-sf-text-muted">Drag slider to pick a frame from this video</div>
                </div>
              )
            })()
          ) : (
            <div className="aspect-video bg-sf-dark-800 rounded overflow-hidden">
              {selectedAssetForActiveSlot.type === 'video' ? (
                <video src={selectedAssetForActiveSlot.url} className="w-full h-full object-contain" muted />
              ) : selectedAssetForActiveSlot.type === 'image' ? (
                <img src={selectedAssetForActiveSlot.url} className="w-full h-full object-contain" alt={selectedAssetForActiveSlot.name} />
              ) : (
                <div className="w-full h-full flex items-center justify-center"><Music className="w-8 h-8 text-sf-text-muted" /></div>
              )}
            </div>
          )}
          <button onClick={() => handleSelectAssetForActiveSlot(null)} className="mt-1 text-[9px] text-sf-text-muted hover:text-sf-error">Clear selection</button>
        </div>
      )}

      {/* Folder-aware asset grid */}
      <div className="flex-1 overflow-auto p-2">
        {currentFolderId && !normalizedSearch && (
          <button
            type="button"
            onClick={() => setCurrentFolderId(folderById.get(currentFolderId)?.parentId || null)}
            className="mb-2 flex w-full items-center gap-2 rounded border border-sf-dark-700 bg-sf-dark-800/70 px-2 py-1.5 text-left text-[10px] text-sf-text-secondary transition-colors hover:border-sf-dark-500 hover:text-sf-text-primary"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Up one folder
          </button>
        )}

        {currentSubfolders.length > 0 && (
          <div className="mb-3 space-y-1">
            {currentSubfolders.map((folder) => {
              const count = getFolderAssetCount(folder.id)
              return (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => setCurrentFolderId(folder.id)}
                  className="flex w-full items-center gap-2 rounded border border-sf-dark-700 bg-sf-dark-800/70 px-2 py-1.5 text-left transition-colors hover:border-sf-dark-500 hover:bg-sf-dark-800"
                >
                  <FolderOpen className="h-4 w-4 flex-shrink-0 text-sf-accent" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-medium text-sf-text-primary">{folder.name}</div>
                    <div className="text-[9px] text-sf-text-muted">
                      {count} matching {count === 1 ? 'asset' : 'assets'}
                    </div>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 flex-shrink-0 text-sf-text-muted" />
                </button>
              )
            })}
          </div>
        )}

        {visibleAssets.length === 0 && currentSubfolders.length === 0 ? (
          <div className="text-center py-8 text-sf-text-muted">
            <FolderOpen className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p className="text-xs">
              {normalizedSearch ? 'No matching assets' : `No ${assetTypeLabel} assets here`}
            </p>
            <p className="text-[10px]">
              {normalizedSearch ? 'Try a different search or folder name' : 'Open another folder or import media in the Assets tab'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            {visibleAssets.map(asset => {
              const isSelected = selectedAssetForActiveSlot?.id === asset.id
              const folderPath = getFolderPath(asset.folderId || null)
              return (
                <button key={asset.id} onClick={() => handleSelectAssetForActiveSlot(asset)}
                  className={`bg-sf-dark-800 border rounded overflow-hidden text-left transition-all ${isSelected ? 'border-sf-accent ring-1 ring-sf-accent' : 'border-sf-dark-600 hover:border-sf-dark-500'}`}
                >
                  <div className="aspect-video bg-sf-dark-700 flex items-center justify-center relative overflow-hidden">
                    {asset.type === 'video' && asset.url ? (
                      <video src={asset.url} className="w-full h-full object-cover" muted preload="metadata" />
                    ) : asset.type === 'image' && asset.url ? (
                      <img src={asset.url} className="w-full h-full object-cover" alt="" />
                    ) : (
                      <Music className="w-4 h-4 text-sf-text-muted" />
                    )}
                    <div className={`absolute top-0.5 left-0.5 px-1 py-0.5 rounded text-[7px] text-white ${asset.type === 'video' ? 'bg-blue-600/80' : asset.type === 'image' ? 'bg-green-600/80' : 'bg-purple-600/80'}`}>
                      {asset.type === 'video' ? 'VID' : asset.type === 'image' ? 'IMG' : 'AUD'}
                    </div>
                  </div>
                  <div className="px-1 py-0.5">
                    <p className="text-[9px] text-sf-text-primary truncate">{asset.name}</p>
                    {normalizedSearch && folderPath.length > 0 && (
                      <p className="text-[8px] text-sf-text-muted truncate">
                        {folderPath.map((folder) => folder.name).join(' / ')}
                      </p>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
