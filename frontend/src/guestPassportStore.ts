import type { Passport, PassportInput, PassportSource, SourceInput } from './passportApi'

export const GUEST_PASSPORT_KEY = 'electrobridge.guest-passports.v1'
const MAX_RECORDS = 40
const MAX_SOURCES = 8
const MAX_STORAGE_BYTES = 2 * 1024 * 1024
const MAX_SOURCE_BYTES = 1024 * 1024
type LocalPassport = Passport & { sources: PassportSource[] }
type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>
const fields = ['name', 'part_number', 'manufacturer', 'category', 'package'] as const
const bytes = (value: string) => new TextEncoder().encode(value).length
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const sourceType = (v: unknown): v is SourceInput['source_type'] => v === 'component_finder' || v === 'datasheet_decoder'

export function isGuestPassportId(id: string): boolean {
  return id.startsWith('guest-')
}

function clean(value: unknown, max = 200): string | null {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string' || value.trim().length > max) throw new Error('Invalid Passport text field.')
  return value.trim() || null
}
function partNumber(value: unknown) { return clean(value)?.toUpperCase() ?? null }
function identity(data: Partial<Record<keyof PassportInput, unknown>>): PassportInput {
  const name = clean(data.name, 300)
  if (!name) throw new Error('Component name is required.')
  return {name, part_number: partNumber(data.part_number), manufacturer: clean(data.manufacturer), category: clean(data.category), package: clean(data.package)}
}
function summarize(record: LocalPassport): LocalPassport {
  return {...record, source_count: record.sources.length,
    verification_status: record.sources.some(s => s.source_type === 'datasheet_decoder') ? 'review_required' : 'unverified'}
}

export function createGuestPassportStore(storage: StorageAccess, makeId = () => crypto.randomUUID(), now = () => new Date().toISOString()) {
  function read(): LocalPassport[] {
    let raw: string | null
    try { raw = storage.getItem(GUEST_PASSPORT_KEY) }
    catch { throw new Error('Browser storage is unavailable. Enable site storage to use Guest Passports.') }
    if (raw === null) return []
    try {
      if (bytes(raw) > MAX_STORAGE_BYTES) throw new Error()
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed) || parsed.length > MAX_RECORDS) throw new Error()
      const found = new Set<string>()
      return parsed.map(value => {
        if (!isObject(value) || typeof value.id !== 'string' || !isGuestPassportId(value.id) || found.has(value.id) ||
          typeof value.created_at !== 'string' || typeof value.updated_at !== 'string' ||
          !Array.isArray(value.sources) || value.sources.length > MAX_SOURCES) throw new Error()
        found.add(value.id)
        const recordId = value.id
        const sourceIds = new Set<string>()
        const sources: PassportSource[] = value.sources.map((s: unknown) => {
          if (!isObject(s) || typeof s.id !== 'string' || sourceIds.has(s.id) || s.passport_id !== recordId ||
            !sourceType(s.source_type) || typeof s.created_at !== 'string' || !isObject(s.payload) ||
            (s.source_filename !== null && typeof s.source_filename !== 'string')) throw new Error()
          sourceIds.add(s.id)
          return {id: s.id, passport_id: recordId, source_type: s.source_type,
            source_filename: s.source_filename, payload: s.payload, created_at: s.created_at}
        })
        return summarize({...identity(value), id: recordId, created_at: value.created_at, updated_at: value.updated_at,
          sources, verification_status: 'unverified', source_count: sources.length})
      })
    } catch { throw new Error('Guest Passport data cannot be read. It has not been overwritten. Export or back up site data before clearing storage.') }
  }
  function write(records: LocalPassport[]) {
    const raw = JSON.stringify(records)
    if (bytes(raw) > MAX_STORAGE_BYTES) throw new Error('Guest Passport storage is full. Export or remove unused records or sources first.')
    try { storage.setItem(GUEST_PASSPORT_KEY, raw) }
    catch { throw new Error('Unable to save Guest Passport data. Browser storage may be full or disabled.') }
  }
  function find(records: LocalPassport[], id: string) {
    const record = records.find(p => p.id === id)
    if (!record) throw new Error('Guest Passport not found in this browser.')
    return record
  }
  function change(id: string, transform: (record: LocalPassport) => LocalPassport): LocalPassport {
    const records = read(), record = find(records, id)
    const next = summarize({...transform(record), updated_at: now()})
    write(records.map(p => p.id === id ? next : p))
    return next
  }
  return {
    list(search = '', limit = 50, offset = 0) {
      const query = search.trim().toLowerCase()
      const size = Math.max(1, Math.min(100, Math.trunc(limit)))
      const start = Math.max(0, Math.trunc(offset))
      const items = read().filter(p => [p.name, p.part_number, p.manufacturer, p.category, p.package].some(v => v?.toLowerCase().includes(query)))
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(start, start + size)
        .map(({sources: _sources, ...p}) => { void _sources; return p })
      return {items, count: items.length, limit: size, offset: start}
    },
    get(id: string) { return find(read(), id) },
    create(data: PassportInput) {
      const records = read()
      if (records.length >= MAX_RECORDS) throw new Error('Guest library is limited to 40 Passports. Export or remove unused records.')
      const timestamp = now()
      const record = summarize({...identity(data), id: 'guest-' + makeId(), created_at: timestamp, updated_at: timestamp,
        sources: [], source_count: 0, verification_status: 'unverified'})
      write([record, ...records])
      return record
    },
    update(id: string, data: Partial<PassportInput>) {
      if (!Object.keys(data).length || Object.keys(data).some(k => !fields.some(f => f === k))) throw new Error('Invalid Passport update.')
      return change(id, record => {
        const next = identity({...record, ...data})
        if (record.sources.length && (record.part_number !== next.part_number || record.manufacturer !== next.manufacturer))
          throw new Error('Cannot change component identity after evidence has been attached. Create a separate Passport instead.')
        return {...record, ...next}
      })
    },
    remove(id: string) {
      const records = read()
      find(records, id)
      write(records.filter(p => p.id !== id))
    },
    addSource(id: string, data: SourceInput) {
      if (!sourceType(data.source_type) || !isObject(data.payload) || !Object.keys(data.payload).length)
        throw new Error('Invalid component evidence.')
      if (data.source_type === 'component_finder' && data.payload.identified !== true)
        throw new Error('Unidentified components cannot be attached as evidence.')
      if (data.source_type === 'datasheet_decoder' && (data.payload.technical_data_blocked !== false || data.payload.target_status === 'not_found'))
        throw new Error('Blocked technical data cannot be attached to a Passport.')
      const payload = JSON.stringify(data.payload)
      if (bytes(payload) > MAX_SOURCE_BYTES) throw new Error('Source payload exceeds 1 MB.')
      return change(id, record => {
        if (!record.part_number || partNumber(data.payload.part_number) !== record.part_number)
          throw new Error('Source part number does not match the Passport identity.')
        const manufacturer = clean(data.payload.manufacturer)
        if (manufacturer && record.manufacturer && manufacturer.toLowerCase() !== record.manufacturer.toLowerCase())
          throw new Error('Source manufacturer does not match the Passport manufacturer.')
        const filename = clean(data.source_filename, 300)
        if (record.sources.some(s => s.source_type === data.source_type && s.source_filename === filename && JSON.stringify(s.payload) === payload)) return record
        if (record.sources.length >= MAX_SOURCES) throw new Error('Guest Passports support up to 8 sources per record.')
        const source: PassportSource = {id: 'guest-source-' + makeId(), passport_id: record.id, source_type: data.source_type,
          source_filename: filename, payload: JSON.parse(payload), created_at: now()}
        return {...record, sources: [source, ...record.sources]}
      })
    },
    removeSource(id: string, sourceId: string) {
      change(id, record => {
        if (!record.sources.some(s => s.id === sourceId)) throw new Error('Passport source not found.')
        return {...record, sources: record.sources.filter(s => s.id !== sourceId)}
      })
    }
  }
}
