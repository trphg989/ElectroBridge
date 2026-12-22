
import { useState } from 'react'

import { passportApi, getPassportMode } from './passportApi'

import type {
  Passport,
  PassportInput,
  SourceInput
} from './passportApi'

import './SaveToPassport.css'


// ==========================================
// ELECTROBRIDGE
// SAVE TO PASSPORT V0.1.0
// ==========================================

interface SaveToPassportProps {

  identity: PassportInput

  source: SourceInput

  disabled?: boolean

  disabledReason?: string

}


function normalize(value: string | null | undefined) {

  return (value || '').trim().toUpperCase()

}


function getErrorMessage(error: unknown) {

  return error instanceof Error
    ? error.message
    : 'Unable to save component passport.'

}


export default function SaveToPassport({

  identity,

  source,

  disabled = false,

  disabledReason = ''

}: SaveToPassportProps) {

  const [open, setOpen] = useState(false)
  const [guest, setGuest] = useState(false)

  const [busy, setBusy] = useState(false)

  const [error, setError] = useState('')

  const [matches, setMatches] =
    useState<Passport[]>([])

  const [selectedId, setSelectedId] =
    useState('new')

  const [saved, setSaved] =
    useState<Passport | null>(null)

  const [createdId, setCreatedId] =
    useState<string | null>(null)


  const partNumber = normalize(
    identity.part_number
  )

  const blocked = disabled || !partNumber


  // ========================================
  // FIND EXISTING PASSPORTS
  // ========================================

  async function openDialog() {

    if (blocked || busy || saved) return

    setOpen(true)

    setBusy(true)

    setError('')

    setMatches([])

    setSelectedId('')

    try {

      setGuest((await getPassportMode()) === 'guest')

      const candidates: Passport[] = []

      const pageSize = 100

      let offset = 0

      while (true) {

        const response = await passportApi.list(
          partNumber,
          pageSize,
          offset
        )

        candidates.push(...response.items)

        if (response.items.length < pageSize) {
          break
        }

        offset += pageSize

      }

      const exactMatches = candidates.filter(

        passport => {

          if (
            normalize(passport.part_number)
            !== partNumber
          ) {

            return false

          }

          const existingManufacturer =
            normalize(passport.manufacturer)

          const incomingManufacturer =
            normalize(identity.manufacturer)

          return (
            !existingManufacturer ||
            !incomingManufacturer ||
            existingManufacturer === incomingManufacturer
          )

        }

      )

      setMatches(exactMatches)

      setSelectedId(

        createdId ||
        (
          exactMatches.length === 0
            ? 'new'
            : ''
        )

      )

    } catch (err) {

      setError(getErrorMessage(err))

    } finally {

      setBusy(false)

    }

  }


  // ========================================
  // SAVE COMPONENT EVIDENCE
  // ========================================

  async function savePassport() {

    if (
      busy ||
      blocked ||
      !selectedId ||
      saved
    ) return

    setBusy(true)

    setError('')

    try {

      let passportId = selectedId

      if (selectedId === 'new') {

        const passport = await passportApi.create({

          name: identity.name.trim() || partNumber,

          part_number: partNumber,

          manufacturer:
            identity.manufacturer || null,

          category:
            identity.category || null,

          package:
            identity.package || null

        })

        passportId = passport.id

        setCreatedId(passport.id)

        setSelectedId(passport.id)

        setMatches(previous => [
          passport,
          ...previous
        ])

        window.dispatchEvent(
          new Event('passport-updated')
        )

      }

      const current = await passportApi.get(
        passportId
      )

      // Prevent an identical payload from being
      // attached repeatedly during a retry.

      const existingSource = current.sources?.find(

        item =>

          item.source_type === source.source_type &&

          (item.source_filename || null)
          === (source.source_filename || null) &&

          JSON.stringify(item.payload)
          === JSON.stringify(source.payload)

      )

      const result = existingSource

        ? current

        : await passportApi.addSource(

            passportId,

            source

          )

      setSaved(result)

      setCreatedId(null)

      setOpen(false)

      window.dispatchEvent(
        new Event('passport-updated')
      )

    } catch (err) {

      setError(getErrorMessage(err))

    } finally {

      setBusy(false)

    }

  }


  // ========================================
  // USER INTERFACE
  // ========================================

  return (

    <div className="stp-container">

      {saved ? (

        <div className="stp-success" role="status">

          <strong>
            Saved to Digital Component Passport
          </strong>

          <p>

            {saved.part_number || saved.name}

            {' · '}

            {saved.source_count} data sources

          </p>

          <small>

            Open Component Passport to view
            the stored component and its evidence.

          </small>

        </div>

      ) : (

        <>

          <button

            type="button"

            className="stp-primary"

            disabled={blocked || busy}

            onClick={() => void openDialog()}

          >

            + Save to Passport

          </button>

          {blocked && (

            <p className="stp-muted">

              {disabledReason ||
                'A known component part number is required.'}

            </p>

          )}

        </>

      )}


      {open && (

        <div className="stp-overlay">

          <section

            className="stp-dialog"

            role="dialog"

            aria-modal="true"

            aria-labelledby="stp-title"

            onKeyDown={event => {

              if (
                event.key === 'Escape' &&
                !busy
              ) {

                setOpen(false)

              }

            }}

          >

            <div className="stp-header">

              <div>

                <small>
                  DIGITAL COMPONENT PASSPORT
                </small>

                <h2 id="stp-title">
                  Save component intelligence
                </h2>

              </div>

              <button

                type="button"

                className="stp-secondary"

                disabled={busy}

                onClick={() => setOpen(false)}

              >

                Close

              </button>

            </div>


            <div className="stp-identity">

              <strong>{partNumber}</strong>

              <p>{identity.name}</p>

              <span>

                {identity.category ||
                  'Unknown category'}

                {' · '}

                {identity.package ||
                  'Unknown package'}

              </span>

            </div>


            {guest && <p className="stp-muted" role="note">Guest Mode: your Passport is stored only in this browser. Clearing site data removes it. Use Export JSON in Component Passport to keep a copy.</p>}
            <h3>Choose a destination</h3>


            {matches.map(passport => (

              <label

                className={
                  `stp-option ${
                    selectedId === passport.id
                      ? 'stp-selected'
                      : ''
                  }`
                }

                key={passport.id}

              >

                <input

                  type="radio"

                  name="passport-destination"

                  value={passport.id}

                  checked={selectedId === passport.id}

                  disabled={busy || Boolean(createdId)}

                  onChange={() =>
                    setSelectedId(passport.id)
                  }

                />

                <div>

                  <strong>

                    {passport.part_number}

                    {' — '}

                    {passport.name}

                  </strong>

                  <p>

                    {passport.manufacturer ||
                      'Unknown manufacturer'}

                    {' · '}

                    {passport.source_count} sources

                  </p>

                </div>

              </label>

            ))}


            {!createdId && (

              <label

                className={
                  `stp-option ${
                    selectedId === 'new'
                      ? 'stp-selected'
                      : ''
                  }`
                }

              >

                <input

                  type="radio"

                  name="passport-destination"

                  value="new"

                  checked={selectedId === 'new'}

                  disabled={busy}

                  onChange={() => setSelectedId('new')}

                />

                <div>

                  <strong>Create a new Passport</strong>

                  <p>
                    Store this component as a new record.
                  </p>

                </div>

              </label>

            )}


            {matches.length > 0 && !createdId && (

              <p className="stp-muted">

                Matching part numbers do not guarantee
                identical manufacturers or variants.
                Choose an existing record only if it
                represents the same component.

              </p>

            )}


            {createdId && (

              <div className="stp-warning">

                Passport created. If attaching evidence
                failed, retry using this same passport
                to avoid creating a duplicate.

              </div>

            )}


            <div className="stp-warning">

              <strong>Engineering verification</strong>

              <p>

                The original analysis and warnings will
                be preserved. Saving AI-generated data
                does not verify its technical accuracy.

              </p>

            </div>


            {error && (

              <div className="stp-error" role="alert">

                {error}

              </div>

            )}


            <button

              type="button"

              className="stp-primary"

              disabled={busy || !selectedId}

              onClick={() => void savePassport()}

            >

              {busy

                ? 'Processing...'

                : 'Confirm & Save'}

            </button>

          </section>

        </div>

      )}

    </div>

  )

}
