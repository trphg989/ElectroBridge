export type PassportMode = 'guest' | 'demo'

// Resolve once per loaded application. A reload after sign-in/out selects the new mode.
// Never interpret arbitrary API errors as permission to use a different storage backend.
export function createPassportModeResolver(fetcher: typeof fetch, development = false) {
  let pending: Promise<PassportMode> | undefined
  return function resolve(): Promise<PassportMode> {
    if (development) return Promise.resolve('demo')
    if (!pending) {
      pending = (async () => {
        const response = await fetcher('/api/session', {
          method: 'GET', credentials: 'same-origin', cache: 'no-store',
          signal: AbortSignal.timeout(5000)
        })
        if (!response.ok) throw new Error(response.status === 401 ? 'Session expired. Sign in or continue as Guest again.' : 'Unable to determine Passport storage mode. Reload and try again.')
        const data = await response.json()
        if (data?.mode !== 'guest' && data?.mode !== 'demo') throw new Error('Invalid workspace session response.')
        return data.mode as PassportMode
      })().catch(error => { pending = undefined; throw error })
    }
    return pending
  }
}

export async function routePassportOperation<T>(
  mode: () => Promise<PassportMode>, local: () => T, server: () => Promise<T>
): Promise<T> {
  return (await mode()) === 'guest' ? local() : server()
}
