/**
 * Imperative access to the short-film generation pipeline.
 *
 * GenerateWorkspace owns the queue/assemble handlers (they depend on its
 * generation queue and workflow state), so it registers a ref to them here on
 * mount. Agent surfaces and other workspaces can then drive short-film
 * generation through callShortFilmHandler() without the wizard UI being open.
 * App keeps GenerateWorkspace mounted (hidden) across tab switches, so the
 * handlers stay available for the whole session once it has mounted.
 *
 * All handlers are payload-driven and resolve to a `{ success|ok, message, ... }`
 * style result object; payload shapes match the ShortFilmEasyMode wizard calls.
 */

export const SHORT_FILM_HANDLER_NAMES = Object.freeze([
  'queueVoices',
  'queueKeyframes',
  'queueVideos',
  'queueCharacterImage',
  'queueLocationImage',
  'queueStorySuggest',
  'queueScript',
  'assembleTimeline',
])

let activeHandlersRef = null

// handlersRef is a React ref whose .current holds the latest handler map, so
// registration survives re-renders without re-subscribing. Returns an
// unregister function for unmount.
export function registerShortFilmHandlers(handlersRef) {
  activeHandlersRef = handlersRef
  return () => {
    if (activeHandlersRef === handlersRef) {
      activeHandlersRef = null
    }
  }
}

export function getAvailableShortFilmHandlerNames() {
  const handlers = activeHandlersRef?.current || {}
  return SHORT_FILM_HANDLER_NAMES.filter((name) => typeof handlers[name] === 'function')
}

export function isShortFilmPipelineAvailable() {
  return getAvailableShortFilmHandlerNames().length > 0
}

export async function callShortFilmHandler(name, payload = {}) {
  const handler = activeHandlersRef?.current?.[name]
  if (typeof handler !== 'function') {
    throw new Error(`Short film handler "${name}" is not available — the Generate workspace has not mounted.`)
  }
  return handler(payload)
}
