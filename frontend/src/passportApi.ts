import { createGuestPassportStore } from './guestPassportStore'
import { createPassportModeResolver, routePassportOperation } from './passportMode'

const API_URL = '/api/passports'

// ==========================================
// ELECTROBRIDGE PASSPORT API CLIENT V0.1
// ==========================================

export interface PassportInput {
  name: string
  part_number: string | null
  manufacturer: string | null
  category: string | null
  package: string | null
}

export interface PassportSource {
  id: string
  passport_id: string
  source_type: 'component_finder' | 'datasheet_decoder'
  source_filename: string | null
  payload: Record<string, unknown>
  created_at: string
}

export interface Passport extends PassportInput {
  id: string
  verification_status: 'unverified' | 'review_required'
  created_at: string
  updated_at: string
  source_count: number
  sources?: PassportSource[]
}

interface PassportList {
  items: Passport[]
  count: number
  limit: number
  offset: number
}

export interface SourceInput {
  source_type: 'component_finder' | 'datasheet_decoder'
  source_filename?: string | null
  payload: Record<string, unknown>
}

// ==========================================
// HTTP REQUEST HELPER
// ==========================================

async function request<T>(
  path = '',
  options: RequestInit = {}
): Promise<T> {

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers
    }
  })

  if (!response.ok) {

    const data = await response.json().catch(() => null)

    throw new Error(
      typeof data?.detail === 'string'
        ? data.detail
        : `Passport request failed (${response.status}).`
    )

  }

  if (response.status === 204) {
    return undefined as T
  }

  return response.json() as Promise<T>
}

// ==========================================
// PASSPORT OPERATIONS
// ==========================================

const serverPassportApi = {

  list(search = '', limit = 50, offset = 0) {

    const params = new URLSearchParams({
      search,
      limit: String(limit),
      offset: String(offset)
    })

    return request<PassportList>(`?${params}`)

  },

  get(id: string) {

    return request<Passport>(
      `/${encodeURIComponent(id)}`
    )

  },

  create(data: PassportInput) {

    return request<Passport>('', {
      method: 'POST',
      body: JSON.stringify(data)
    })

  },

  update(
    id: string,
    data: Partial<PassportInput>
  ) {

    return request<Passport>(
      `/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(data)
      }
    )

  },

  remove(id: string) {

    return request<void>(
      `/${encodeURIComponent(id)}`,
      {
        method: 'DELETE'
      }
    )

  },

  addSource(id: string, data: SourceInput) {

    return request<Passport>(
      `/${encodeURIComponent(id)}/sources`,
      {
        method: 'POST',
        body: JSON.stringify(data)
      }
    )

  },

  removeSource(
    passportId: string,
    sourceId: string
  ) {

    return request<void>(
      `/${encodeURIComponent(passportId)}/sources/${encodeURIComponent(sourceId)}`,
      {
        method: 'DELETE'
      }
    )

  }

}

export const getPassportMode = createPassportModeResolver((...args) => fetch(...args), import.meta.env.DEV)

function guestStore() {
  try { return createGuestPassportStore(window.localStorage) }
  catch { throw new Error('Browser storage is unavailable. Enable site storage to use Guest Passports.') }
}

const route = <T>(local: () => T, server: () => Promise<T>) =>
  routePassportOperation(getPassportMode, local, server)

// The gateway still denies all shared Passport endpoints to guests.
export const passportApi = {
  list: (search = '', limit = 50, offset = 0) =>
    route<PassportList>(() => guestStore().list(search, limit, offset), () => serverPassportApi.list(search, limit, offset)),
  get: (id: string) => route<Passport>(() => guestStore().get(id), () => serverPassportApi.get(id)),
  create: (data: PassportInput) => route<Passport>(() => guestStore().create(data), () => serverPassportApi.create(data)),
  update: (id: string, data: Partial<PassportInput>) =>
    route<Passport>(() => guestStore().update(id, data), () => serverPassportApi.update(id, data)),
  remove: (id: string) => route(() => guestStore().remove(id), () => serverPassportApi.remove(id)),
  addSource: (id: string, data: SourceInput) =>
    route<Passport>(() => guestStore().addSource(id, data), () => serverPassportApi.addSource(id, data)),
  removeSource: (id: string, sourceId: string) =>
    route(() => guestStore().removeSource(id, sourceId), () => serverPassportApi.removeSource(id, sourceId)),
}
