
import { useEffect, useState } from 'react'

import { passportApi, getPassportMode } from './passportApi'
import { GUEST_PASSPORT_KEY } from './guestPassportStore'

import type {
  Passport,
  PassportInput
} from './passportApi'

import './ComponentPassport.css'


// ==========================================
// ELECTROBRIDGE
// COMPONENT PASSPORT V0.1
// ==========================================

const EMPTY_FORM: PassportInput = {
  name: '',
  part_number: '',
  manufacturer: '',
  category: '',
  package: ''
}

const PAGE_SIZE = 50

const FORM_FIELDS: {
  key: keyof PassportInput
  label: string
  placeholder: string
}[] = [
  {
    key: 'name',
    label: 'Component name',
    placeholder: 'Silicon Rectifier Diode'
  },
  {
    key: 'part_number',
    label: 'Part number',
    placeholder: '1N4007'
  },
  {
    key: 'manufacturer',
    label: 'Manufacturer',
    placeholder: 'MCCSEMI'
  },
  {
    key: 'category',
    label: 'Category',
    placeholder: 'Diode'
  },
  {
    key: 'package',
    label: 'Package',
    placeholder: 'DO-41'
  }
]


function formatDate(value: string) {

  return new Date(value).toLocaleString()

}


function getErrorMessage(error: unknown) {

  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred.'

}


function VerificationBadge({
  status
}: {
  status: Passport['verification_status']
}) {

  return (

    <span className={`cp-badge ${status}`}>

      {status === 'review_required'
        ? 'Engineering review required'
        : 'Unverified'}

    </span>

  )

}


// ==========================================
// MAIN COMPONENT
// ==========================================

export default function ComponentPassport() {

  const [passports, setPassports] =
    useState<Passport[]>([])

  const [selected, setSelected] =
    useState<Passport | null>(null)

  const [guest, setGuest] = useState(false)

  const [search, setSearch] = useState('')

  const [activeSearch, setActiveSearch] = useState('')

  const [offset, setOffset] = useState(0)

  const [revision, setRevision] = useState(0)

  const [loading, setLoading] = useState(true)

  const [busy, setBusy] = useState(false)

  const [error, setError] = useState('')

  const [notice, setNotice] = useState('')

  const [formOpen, setFormOpen] = useState(false)

  const [editingId, setEditingId] =
    useState<string | null>(null)

  const [form, setForm] =
    useState<PassportInput>({ ...EMPTY_FORM })


  // ========================================
  // LOAD PASSPORT LIBRARY
  // ========================================

  useEffect(() => {

    let cancelled = false

    async function loadLibrary() {

      try {

        const mode = await getPassportMode()
        if (!cancelled) setGuest(mode === 'guest')
        const data = await passportApi.list(
          activeSearch,
          PAGE_SIZE,
          offset
        )

        if (!cancelled) {
          setPassports(data.items)
        }

      } catch (err) {

        if (!cancelled) {
          setError(getErrorMessage(err))
        }

      } finally {

        if (!cancelled) {
          setLoading(false)
        }

      }

    }

    void loadLibrary()

    return () => {
      cancelled = true
    }

  }, [activeSearch, offset, revision])


  useEffect(() => {
    const refresh = () => { setLoading(true); setRevision(value => value + 1) }
    const onStorage = (event: StorageEvent) => {
      if (event.key === GUEST_PASSPORT_KEY || event.key === null) refresh()
    }
    window.addEventListener('passport-updated', refresh)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('passport-updated', refresh)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  function refreshLibrary() {

    setLoading(true)

    setRevision(value => value + 1)

  }


  function searchLibrary() {

    setError('')

    setLoading(true)

    setOffset(0)

    setActiveSearch(search.trim())

    setRevision(value => value + 1)

  }


  function changePage(nextOffset: number) {

    setLoading(true)

    setOffset(Math.max(0, nextOffset))

  }


  // ========================================
  // CREATE / EDIT FORM
  // ========================================

  function openCreateForm() {

    setEditingId(null)

    setForm({ ...EMPTY_FORM })

    setError('')

    setNotice('')

    setFormOpen(true)

  }


  function openEditForm(passport: Passport) {

    setEditingId(passport.id)

    setForm({
      name: passport.name,
      part_number: passport.part_number,
      manufacturer: passport.manufacturer,
      category: passport.category,
      package: passport.package
    })

    setError('')

    setNotice('')

    setFormOpen(true)

  }


  function closeForm() {

    setFormOpen(false)

    setEditingId(null)

    setForm({ ...EMPTY_FORM })

  }


  async function savePassport() {

    if (busy) return

    if (!form.name.trim()) {
      setError('Component name is required.')
      return
    }

    setBusy(true)

    setError('')

    setNotice('')

    const payload: PassportInput = {
      name: form.name.trim(),
      part_number: form.part_number?.trim() || null,
      manufacturer: form.manufacturer?.trim() || null,
      category: form.category?.trim() || null,
      package: form.package?.trim() || null
    }

    try {

      const saved = editingId

        ? await passportApi.update(
            editingId,
            payload
          )

        : await passportApi.create(payload)

      setSelected(saved)

      setNotice(
        editingId
          ? 'Passport updated successfully.'
          : 'Passport created successfully.'
      )

      closeForm()

      refreshLibrary()

    } catch (err) {

      setError(getErrorMessage(err))

    } finally {

      setBusy(false)

    }

  }


  // ========================================
  // OPEN PASSPORT
  // ========================================

  async function viewPassport(id: string) {

    if (busy) return

    setBusy(true)

    setError('')

    setNotice('')

    try {

      const data = await passportApi.get(id)

      setSelected(data)

      closeForm()

    } catch (err) {

      setError(getErrorMessage(err))

    } finally {

      setBusy(false)

    }

  }


  // ========================================
  // DELETE PASSPORT
  // ========================================

  async function deletePassport(passport: Passport) {

    if (busy) return

    const confirmed = window.confirm(
      `Delete ${passport.part_number || passport.name}? All attached sources will also be deleted.`
    )

    if (!confirmed) return

    setBusy(true)

    setError('')

    setNotice('')

    try {

      await passportApi.remove(passport.id)

      if (selected?.id === passport.id) {
        setSelected(null)
      }

      setNotice('Passport deleted successfully.')

      closeForm()

      refreshLibrary()

    } catch (err) {

      setError(getErrorMessage(err))

    } finally {

      setBusy(false)

    }

  }


  // ========================================
  // DELETE SOURCE
  // ========================================

  async function deleteSource(sourceId: string) {

    if (!selected || busy) return

    const confirmed = window.confirm(
      'Remove this source from the passport?'
    )

    if (!confirmed) return

    setBusy(true)

    setError('')

    setNotice('')

    try {

      await passportApi.removeSource(
        selected.id,
        sourceId
      )

      const updated = await passportApi.get(
        selected.id
      )

      setSelected(updated)

      setNotice('Source removed successfully.')

      refreshLibrary()

    } catch (err) {

      setError(getErrorMessage(err))

    } finally {

      setBusy(false)

    }

  }


  // ========================================
  // EXPORT PASSPORT
  // ========================================

  function exportPassport() {

    if (!selected) return

    const blob = new Blob(
      [JSON.stringify(selected, null, 2)],
      { type: 'application/json' }
    )

    const url = URL.createObjectURL(blob)

    const link = document.createElement('a')

    link.href = url

    link.download =
      `${selected.part_number || 'component'}-passport.json`

    link.click()

    window.setTimeout(
      () => URL.revokeObjectURL(url),
      1000
    )

  }


  const sourceCount = passports.reduce(
    (total, passport) =>
      total + passport.source_count,
    0
  )

  const reviewCount = passports.filter(
    passport =>
      passport.verification_status === 'review_required'
  ).length

  const identityLocked = Boolean(
    editingId &&
    selected?.id === editingId &&
    selected.source_count > 0
  )


  // ========================================
  // USER INTERFACE
  // ========================================

  return (

    <section className="cp-container">

      <header className="cp-heading">

        <div className="cp-eyebrow">
          ELECTROBRIDGE KNOWLEDGE ENGINE
        </div>

        <h1>Your component library.</h1>

        <p>
          Collect, organize and reuse component intelligence
          through Digital Component Passports.
        </p>

        <div className="cp-features">

          <span>{guest ? 'Local browser storage' : 'Persistent storage'}</span>

          <span>Data provenance</span>

          <span>Engineering review</span>

        </div>

        {guest && <p role="note" className="cp-muted">Guest library: saved only in this browser, separate from shared records. Anyone using this browser profile can access these records in Guest Mode. Export important Passports before clearing site data.</p>}
      </header>


      {/* LIBRARY METRICS */}

      <div className="cp-metrics">

        <div className="cp-metric">

          <span>Passports on this page</span>

          <strong>{passports.length}</strong>

        </div>

        <div className="cp-metric">

          <span>Attached sources</span>

          <strong>{sourceCount}</strong>

        </div>

        <div className="cp-metric">

          <span>Review required</span>

          <strong>{reviewCount}</strong>

        </div>

      </div>


      {/* LIBRARY TOOLBAR */}

      <div className="cp-toolbar">

        <form
          className="cp-search"
          onSubmit={event => {
            event.preventDefault()
            searchLibrary()
          }}
        >

          <input
            aria-label="Search components"
            placeholder="Search part number, name or manufacturer..."
            value={search}
            onChange={event => setSearch(event.target.value)}
          />

          <button
            type="submit"
            className="cp-secondary"
            disabled={busy}
          >
            Search
          </button>

        </form>

        <button
          className="cp-secondary"
          disabled={busy}
          onClick={refreshLibrary}
        >
          Refresh
        </button>

        <button
          className="cp-primary"
          disabled={busy}
          onClick={openCreateForm}
        >
          + New Passport
        </button>

      </div>


      {error && (

        <div className="cp-error" role="alert">
          {error}
        </div>

      )}

      {notice && (

        <div className="cp-success" role="status">
          {notice}
        </div>

      )}


      {/* CREATE / EDIT PANEL */}

      {formOpen && (

        <section className="cp-panel cp-form-panel">

          <div className="cp-section-heading">

            <h2>
              {editingId ? 'Edit Passport' : 'Create Passport'}
            </h2>

            <button
              className="cp-secondary"
              disabled={busy}
              onClick={closeForm}
            >
              Close
            </button>

          </div>

          <form
            onSubmit={event => {
              event.preventDefault()
              void savePassport()
            }}
          >

            <div className="cp-form-grid">

              {FORM_FIELDS.map(field => (

                <label key={field.key}>

                  <span>
                    {field.label}
                    {field.key === 'name' ? ' *' : ''}
                  </span>

                  <input
                    value={form[field.key] || ''}
                    placeholder={field.placeholder}
                    required={field.key === 'name'}
                    maxLength={field.key === 'name' ? 300 : 200}
                    disabled={
                      busy ||
                      (
                        identityLocked &&
                        (
                          field.key === 'part_number' ||
                          field.key === 'manufacturer'
                        )
                      )
                    }
                    onChange={event => {

                      setForm(previous => ({
                        ...previous,
                        [field.key]: event.target.value
                      }))

                    }}
                  />

                </label>

              ))}

            </div>

            {identityLocked && (

              <p className="cp-muted">
                Part number and manufacturer are locked
                because evidence has already been attached.
              </p>

            )}

            <button
              type="submit"
              className="cp-primary"
              disabled={busy}
            >
              {busy ? 'Saving...' : 'Save Passport'}
            </button>

          </form>

        </section>

      )}


      {/* PASSPORT LIBRARY */}

      <div className="cp-layout">

        <section className="cp-panel">

          <div className="cp-section-heading">

            <h2>Component Library</h2>

            <span className="cp-muted">
              {passports.length} records
            </span>

          </div>

          {loading ? (

            <div className="cp-empty">

              <div className="cp-spinner" />

              <p>Loading component library...</p>

            </div>

          ) : passports.length === 0 ? (

            <div className="cp-empty">

              <div className="cp-empty-icon">◇</div>

              <h3>No passports found</h3>

              <p>
                Create a passport to start building
                your engineering knowledge base.
              </p>

            </div>

          ) : (

            <div className="cp-library">

              {passports.map(passport => (

                <button
                  key={passport.id}
                  className={
                    `cp-passport-card ${
                      selected?.id === passport.id
                        ? 'cp-active'
                        : ''
                    }`
                  }
                  disabled={busy}
                  onClick={() =>
                    void viewPassport(passport.id)
                  }
                >

                  <div className="cp-component-icon">
                    IC
                  </div>

                  <div className="cp-card-content">

                    <strong>
                      {passport.part_number || passport.name}
                    </strong>

                    <p>{passport.name}</p>

                    <small>
                      {passport.manufacturer || 'Unknown manufacturer'}
                      {' · '}
                      {passport.source_count} sources
                    </small>

                    <VerificationBadge
                      status={passport.verification_status}
                    />

                  </div>

                  <span className="cp-arrow">›</span>

                </button>

              ))}

            </div>

          )}

          <div className="cp-pagination">

            <button
              className="cp-secondary"
              disabled={loading || offset === 0}
              onClick={() =>
                changePage(offset - PAGE_SIZE)
              }
            >
              Previous
            </button>

            <span className="cp-muted">
              Page {Math.floor(offset / PAGE_SIZE) + 1}
            </span>

            <button
              className="cp-secondary"
              disabled={
                loading ||
                passports.length < PAGE_SIZE
              }
              onClick={() =>
                changePage(offset + PAGE_SIZE)
              }
            >
              Next
            </button>

          </div>

        </section>


        {/* PASSPORT DETAIL */}

        <section className="cp-panel">

          <div className="cp-section-heading">

            <h2>Passport intelligence</h2>

            {selected && (

              <button
                className="cp-secondary"
                disabled={busy}
                onClick={() => {
                  setSelected(null)
                  closeForm()
                }}
              >
                Close
              </button>

            )}

          </div>

          {!selected ? (

            <div className="cp-empty">

              <div className="cp-empty-icon">◎</div>

              <h3>Select a component</h3>

              <p>
                Explore component identity, technical evidence
                and source history.
              </p>

            </div>

          ) : (

            <>

              <div className="cp-detail-header">

                <div className="cp-eyebrow">
                  DIGITAL COMPONENT PASSPORT
                </div>

                <h2>
                  {selected.part_number || selected.name}
                </h2>

                <p>{selected.name}</p>

                <VerificationBadge
                  status={selected.verification_status}
                />

              </div>


              <div className="cp-detail-grid">

                {FORM_FIELDS.map(field => (

                  <div key={field.key}>

                    <span>{field.label}</span>

                    <strong>
                      {selected[field.key] || 'Not specified'}
                    </strong>

                  </div>

                ))}

                <div>

                  <span>Data sources</span>

                  <strong>{selected.source_count}</strong>

                </div>

              </div>


              <div className="cp-metadata">

                <p>Passport ID: {selected.id}</p>

                <p>
                  Created: {formatDate(selected.created_at)}
                </p>

                <p>
                  Updated: {formatDate(selected.updated_at)}
                </p>

              </div>


              {/* SOURCE HISTORY */}

              <div className="cp-source-heading">

                <h3>Data provenance</h3>

                <span className="cp-muted">
                  {selected.source_count} sources
                </span>

              </div>

              {!selected.sources?.length ? (

                <div className="cp-info">

                  No technical evidence attached yet.
                  Identification and datasheet results
                  can be linked to this passport in the
                  upcoming module integration.

                </div>

              ) : (

                <div className="cp-source-list">

                  {selected.sources.map(source => (

                    <article
                      className="cp-source-card"
                      key={source.id}
                    >

                      <div className="cp-source-title">

                        <strong>

                          {source.source_type === 'component_finder'
                            ? 'Component Finder'
                            : 'Datasheet Decoder'}

                        </strong>

                        <button
                          className="cp-danger"
                          disabled={busy}
                          onClick={() =>
                            void deleteSource(source.id)
                          }
                        >
                          Remove
                        </button>

                      </div>

                      {source.source_filename && (

                        <p>{source.source_filename}</p>

                      )}

                      <small>
                        {formatDate(source.created_at)}
                      </small>

                      <details>

                        <summary>View original analysis data</summary>

                        <pre>

                          {JSON.stringify(
                            source.payload,
                            null,
                            2
                          )}

                        </pre>

                      </details>

                    </article>

                  ))}

                </div>

              )}


              {/* VERIFICATION DISCLAIMER */}

              <div className="cp-warning">

                <strong>Engineering disclaimer</strong>

                <p>
                  Stored AI results and source quotations
                  do not guarantee technical accuracy.
                  Verify component information against the
                  official manufacturer datasheet.
                </p>

              </div>


              {/* PASSPORT ACTIONS */}

              <div className="cp-actions">

                <button
                  className="cp-secondary"
                  disabled={busy}
                  onClick={() => openEditForm(selected)}
                >
                  Edit Passport
                </button>

                <button
                  className="cp-secondary"
                  disabled={busy}
                  onClick={exportPassport}
                >
                  Export JSON
                </button>

                <button
                  className="cp-danger"
                  disabled={busy}
                  onClick={() =>
                    void deletePassport(selected)
                  }
                >
                  Delete Passport
                </button>

              </div>

              <button
                className="cp-primary cp-circuit-button"
                disabled
              >
                Use in Circuit Tutor — Coming soon
              </button>

            </>

          )}

        </section>

      </div>

    </section>

  )

}
