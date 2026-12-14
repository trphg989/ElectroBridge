
import { useEffect, useRef, useState } from 'react'

import SaveToPassport from './SaveToPassport'
import CameraCapture from './CameraCapture'


// ==========================================
// ELECTROBRIDGE
// COMPONENT FINDER V0.4.0
// DIGITAL COMPONENT PASSPORT INTEGRATION
// ==========================================

const API_URL = ''

const MAX_IMAGE_SIZE = 5 * 1024 * 1024

const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp'
]


// ==========================================
// DATA INTERFACES
// ==========================================

interface ImageQuality {

  blur_score: number
  brightness: number
  possibly_blurry: boolean
  enhancement_applied: boolean

}


interface ComponentResult {

  identified: boolean

  name: string
  category: string
  description: string
  working_principle: string

  terminals: string[]
  applications: string[]
  possible_candidates: string[]
  warnings: string[]

  identification_level:
    | 'exact'
    | 'partial'
    | 'unknown'

  part_number: string | null

  visible_markings: string[]
  visual_evidence: string[]

  package: string | null

  needs_confirmation: boolean

  verification_status: string

  image_quality: ImageQuality | null

}


// ==========================================
// HELPER FUNCTIONS
// ==========================================

function formatLabel(value: string) {

  return value.replaceAll('_', ' ')

}


function formatFileSize(bytes: number) {

  return `${(bytes / 1024 / 1024).toFixed(2)} MB`

}


function getIdentificationLabel(level: string) {

  switch (level) {

    case 'exact':
      return 'Exact AI identification'

    case 'partial':
      return 'Partial identification'

    default:
      return 'Unknown component'

  }

}


function getIdentificationColor(level: string) {

  switch (level) {

    case 'exact':
      return '#4ade80'

    case 'partial':
      return '#fbbf24'

    default:
      return '#f87171'

  }

}


// ==========================================
// MAIN COMPONENT
// ==========================================

export default function ComponentFinder() {

  const [query, setQuery] = useState('')

  const [image, setImage] =
    useState<File | null>(null)

  const [preview, setPreview] = useState('')

  const [result, setResult] =
    useState<ComponentResult | null>(null)

  const [loading, setLoading] = useState(false)

  const [error, setError] = useState('')

  const [analysisId, setAnalysisId] = useState(0)

  const fileInputRef =
    useRef<HTMLInputElement>(null)

  const previewUrlRef = useRef('')

  const requestRef =
    useRef<AbortController | null>(null)


  // ========================================
  // RESOURCE CLEANUP
  // ========================================

  useEffect(() => {

    return () => {

      if (previewUrlRef.current) {

        URL.revokeObjectURL(
          previewUrlRef.current
        )

        previewUrlRef.current = ''

      }

      requestRef.current?.abort()

    }

  }, [])


  // ========================================
  // IMAGE PREVIEW MANAGEMENT
  // ========================================

  function updateImagePreview(
    nextImage: File | null
  ) {

    if (previewUrlRef.current) {

      URL.revokeObjectURL(
        previewUrlRef.current
      )

    }

    const nextUrl = nextImage

      ? URL.createObjectURL(nextImage)

      : ''

    previewUrlRef.current = nextUrl

    setImage(nextImage)

    setPreview(nextUrl)

  }


  // ========================================
  // IMAGE VALIDATION
  // ========================================

  function selectImage(selectedFile: File) {

    if (loading) return

    setError('')

    if (
      !ALLOWED_IMAGE_TYPES.includes(
        selectedFile.type
      )
    ) {

      setError(
        'Only JPG, PNG and WEBP images are supported.'
      )

      return

    }

    if (selectedFile.size === 0) {

      setError(
        'The selected image is empty.'
      )

      return

    }

    if (selectedFile.size > MAX_IMAGE_SIZE) {

      setError(
        'Image size must not exceed 5 MB.'
      )

      return

    }

    updateImagePreview(selectedFile)

    setResult(null)

  }


  // ========================================
  // REMOVE IMAGE
  // ========================================

  function removeImage() {

    if (loading) return

    updateImagePreview(null)

    setResult(null)

    setError('')

    if (fileInputRef.current) {

      fileInputRef.current.value = ''

    }

  }


  // ========================================
  // RESET COMPONENT FINDER
  // ========================================

  function resetFinder() {

    requestRef.current?.abort()

    requestRef.current = null

    setQuery('')

    updateImagePreview(null)

    setResult(null)

    setError('')

    setLoading(false)

    if (fileInputRef.current) {

      fileInputRef.current.value = ''

    }

  }


  // ========================================
  // COMPONENT IDENTIFICATION
  // ========================================

  async function identifyComponent(
    selectedQuery: string = query
  ) {

    if (loading || requestRef.current) {

      return

    }

    const cleanQuery = selectedQuery.trim()

    if (!cleanQuery && !image) {

      setError(
        'Enter a component name or upload an image.'
      )

      return

    }

    const controller = new AbortController()

    requestRef.current = controller

    setLoading(true)

    setError('')

    setResult(null)

    try {

      const formData = new FormData()

      formData.append(
        'query',
        cleanQuery
      )

      if (image) {

        formData.append(
          'image',
          image
        )

      }

      const response = await fetch(

        `${API_URL}/api/identify`,

        {

          method: 'POST',

          body: formData,

          signal: controller.signal

        }

      )

      const data = await response
        .json()
        .catch(() => null)

      if (!response.ok) {

        throw new Error(

          typeof data?.detail === 'string'

            ? data.detail

            : `Identification request failed (${response.status}).`

        )

      }

      if (
        !data ||
        typeof data.identified !== 'boolean'
      ) {

        throw new Error(
          'Invalid identification response from the API.'
        )

      }

      if (!controller.signal.aborted) {

        setResult(
          data as ComponentResult
        )

        setAnalysisId(
          previous => previous + 1
        )

      }

    } catch (err) {

      if (controller.signal.aborted) {

        return

      }

      setError(

        err instanceof Error

          ? err.message

          : 'Unable to identify the component.'

      )

    } finally {

      if (
        requestRef.current === controller
      ) {

        requestRef.current = null

        setLoading(false)

      }

    }

  }


  // ========================================
  // CANDIDATE SELECTION
  // ========================================

  function selectCandidate(candidate: string) {

    if (loading) return

    setQuery(candidate)

    setError('')

    setResult(null)

  }


  // ========================================
  // PASSPORT ELIGIBILITY
  // ========================================

  const canSavePassport = Boolean(

    result &&

    result.identified === true &&

    result.part_number?.trim() &&

    result.identification_level === 'exact' &&

    result.needs_confirmation === false &&

    !loading

  )


  const identificationMode =

    query.trim() && image

      ? 'Combined text and image'

      : image

        ? 'Visual identification'

        : 'Text identification'


  // ========================================
  // USER INTERFACE
  // ========================================

  return (

    <section className="finder">

      {/* PAGE HEADER */}

      <header className="finder-heading">

        <div className="eyebrow">
          ELECTROBRIDGE INTELLIGENCE
        </div>

        <h1>
          Discover every component.
        </h1>

        <p>

          Identify electronic components from text,
          images and visual markings.

          Save component knowledge to your
          Digital Component Passport.

        </p>

      </header>


      <div className="finder-layout">


        {/* ================================ */}
        {/* INPUT PANEL */}
        {/* ================================ */}

        <div className="panel">

          <h2>
            Identify a component
          </h2>

          <p className="muted">

            Enter a part number, describe
            a component or upload an image.

          </p>


          {/* TEXT INPUT */}

          <label htmlFor="component-query">

            Component name or description

          </label>

          <input

            id="component-query"

            className="search-input"

            type="text"

            value={query}

            disabled={loading}

            placeholder="e.g. 1N4007, NE555, unknown diode"

            onChange={event => {

              setQuery(event.target.value)

              setError('')

              setResult(null)

            }}

            onKeyDown={event => {

              if (event.key === 'Enter') {

                void identifyComponent()

              }

            }}

          />


          {/* FILE INPUT */}

          <input

            ref={fileInputRef}

            type="file"

            accept="image/jpeg,image/png,image/webp"

            hidden

            disabled={loading}

            onChange={event => {

              const selectedFile =
                event.target.files?.[0]

              if (selectedFile) {

                selectImage(selectedFile)

              }

              event.target.value = ''

            }}

          />


          {/* IMAGE UPLOAD AREA */}

          <div

            className="upload-area"

            onDragOver={event => {

              event.preventDefault()

            }}

            onDrop={event => {

              event.preventDefault()

              const selectedFile =
                event.dataTransfer.files[0]

              if (selectedFile) {

                selectImage(selectedFile)

              }

            }}

          >

            {preview ? (

              <div

                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  width: '100%'
                }}

              >

                <img

                  src={preview}

                  alt="Uploaded electronic component"

                  style={{
                    width: '100%',
                    maxHeight: '280px',
                    objectFit: 'contain',
                    borderRadius: '10px'
                  }}

                />

                <strong

                  style={{
                    overflowWrap: 'anywhere'
                  }}

                >

                  {image?.name}

                </strong>

                {image && (

                  <small className="muted">

                    {formatFileSize(image.size)}

                  </small>

                )}

                <button

                  type="button"

                  className="secondary-button"

                  disabled={loading}

                  onClick={() =>
                    fileInputRef.current?.click()
                  }

                >

                  Replace image

                </button>

                <button

                  type="button"

                  className="secondary-button"

                  disabled={loading}

                  onClick={removeImage}

                >

                  Remove image

                </button>

              </div>

            ) : (

              <button

                type="button"

                disabled={loading}

                onClick={() =>
                  fileInputRef.current?.click()
                }

                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '12px',
                  width: '100%',
                  padding: '20px',
                  background: 'transparent',
                  border: 'none',
                  color: 'inherit',
                  cursor: loading
                    ? 'not-allowed'
                    : 'pointer'
                }}

              >

                <span

                  style={{
                    fontSize: '32px',
                    color: '#38bdf8'
                  }}

                >

                  ＋

                </span>

                <strong>
                  Upload component image
                </strong>

                <span className="muted">

                  Click or drag and drop

                </span>

                <small className="muted">

                  JPG, PNG, WEBP · Maximum 5 MB

                </small>

              </button>

            )}

          </div>


          <CameraCapture disabled={loading} onCapture={selectImage} />

          {/* ACTIVE IDENTIFICATION MODE */}

          <div

            className="spec-item"

            style={{
              margin: '16px 0'
            }}

          >

            <span>

              Identification mode

            </span>

            <strong>

              {identificationMode}

            </strong>

          </div>


          {/* IDENTIFICATION BUTTON */}

          <button

            type="button"

            className="primary-button"

            disabled={

              loading ||

              (!query.trim() && !image)

            }

            onClick={() =>
              void identifyComponent()
            }

          >

            {loading ? (

              <>

                <span className="spinner" />

                Identifying component...

              </>

            ) : (

              'Identify Component'

            )}

          </button>


          {/* RESET BUTTON */}

          <button

            type="button"

            className="secondary-button"

            onClick={resetFinder}

          >

            {loading
              ? 'Cancel & Reset'
              : 'Reset'}

          </button>


          {/* ERROR MESSAGE */}

          {error && (

            <div

              className="error-message"

              role="alert"

            >

              <strong>

                Component Finder error

              </strong>

              <p>{error}</p>

            </div>

          )}


          {/* INFORMATION PANEL */}

          <section className="result-section">

            <h3>
              Identification capabilities
            </h3>

            <p className="muted">

              AI-powered component recognition

            </p>

            <p className="muted">

              Image quality analysis

            </p>

            <p className="muted">

              Visual evidence extraction

            </p>

            <p className="muted">

              Digital Component Passport integration

            </p>

          </section>

        </div>


        {/* ================================ */}
        {/* RESULT PANEL */}
        {/* ================================ */}

        <div className="panel result-panel">

          <h2>
            Component intelligence
          </h2>

          {loading ? (

            <div

              className="empty-state"

              aria-live="polite"

            >

              <div className="spinner large-spinner" />

              <h3>

                Analyzing your component

              </h3>

              <p className="muted">

                ElectroBridge is analyzing component
                identity, visual evidence and
                technical information.

              </p>

            </div>

          ) : !result ? (

            <div className="empty-state">

              <div

                style={{
                  fontSize: '46px',
                  color: '#38bdf8'
                }}

              >

                ◎

              </div>

              <h3>

                Ready to identify

              </h3>

              <p className="muted">

                Enter a component name or upload
                an image to begin your analysis.

              </p>

            </div>

          ) : (

            <>


              {/* IDENTIFICATION HEADER */}

              <section className="result-section">

                <span

                  className={
                    `identification-badge ${result.identification_level}`
                  }

                  style={{
                    color: getIdentificationColor(
                      result.identification_level
                    )
                  }}

                >

                  {getIdentificationLabel(
                    result.identification_level
                  )}

                </span>

                <h2

                  style={{
                    marginTop: '12px',
                    fontSize: '30px',
                    overflowWrap: 'anywhere'
                  }}

                >

                  {result.name ||
                    'Unknown component'}

                </h2>

                <p className="muted">

                  {result.category ||
                    'Unknown category'}

                </p>

              </section>


              {/* IDENTIFICATION WARNING */}

              {(
                result.needs_confirmation ||

                !result.identified ||

                result.identification_level !== 'exact'
              ) && (

                <div className="warning-box">

                  <strong>

                    Confirmation required

                  </strong>

                  <p>

                    The component identity is not
                    sufficiently certain.

                    Check its markings or upload
                    a clearer image before using
                    the technical information.

                  </p>

                </div>

              )}


              {/* COMPONENT SPECIFICATIONS */}

              <div className="spec-grid">

                <div className="spec-item">

                  <span>Part number</span>

                  <strong>

                    {result.part_number ||
                      'Not confirmed'}

                  </strong>

                </div>

                <div className="spec-item">

                  <span>Category</span>

                  <strong>

                    {result.category ||
                      'Unknown'}

                  </strong>

                </div>

                <div className="spec-item">

                  <span>Package</span>

                  <strong>

                    {result.package ||
                      'Not confirmed'}

                  </strong>

                </div>

                <div className="spec-item">

                  <span>Verification</span>

                  <strong>

                    {formatLabel(
                      result.verification_status ||
                      'unverified'
                    )}

                  </strong>

                </div>

              </div>


              {/* DESCRIPTION */}

              {result.description && (

                <section className="result-section">

                  <h3>

                    Component overview

                  </h3>

                  <p>

                    {result.description}

                  </p>

                </section>

              )}


              {/* WORKING PRINCIPLE */}

              {result.working_principle && (

                <section className="result-section">

                  <h3>

                    Working principle

                  </h3>

                  <p>

                    {result.working_principle}

                  </p>

                </section>

              )}


              {/* TERMINALS */}

              {result.terminals?.length > 0 && (

                <section className="result-section">

                  <h3>

                    Terminals and connections

                  </h3>

                  <ul>

                    {result.terminals.map(
                      (terminal, index) => (

                        <li key={index}>

                          {terminal}

                        </li>

                      )
                    )}

                  </ul>

                </section>

              )}


              {/* APPLICATIONS */}

              {result.applications?.length > 0 && (

                <section className="result-section">

                  <h3>

                    Common applications

                  </h3>

                  <ul>

                    {result.applications.map(
                      (application, index) => (

                        <li key={index}>

                          {application}

                        </li>

                      )
                    )}

                  </ul>

                </section>

              )}


              {/* VISIBLE MARKINGS */}

              {result.visible_markings?.length > 0 && (

                <section className="result-section">

                  <h3>

                    Visible markings

                  </h3>

                  <div className="candidate-list">

                    {result.visible_markings.map(
                      (marking, index) => (

                        <span

                          key={index}

                          className="marking-chip"

                        >

                          {marking}

                        </span>

                      )
                    )}

                  </div>

                </section>

              )}


              {/* VISUAL EVIDENCE */}

              {result.visual_evidence?.length > 0 && (

                <section className="result-section">

                  <h3>

                    Visual evidence

                  </h3>

                  <ul>

                    {result.visual_evidence.map(
                      (evidence, index) => (

                        <li key={index}>

                          {evidence}

                        </li>

                      )
                    )}

                  </ul>

                </section>

              )}


              {/* POSSIBLE CANDIDATES */}

              {result.possible_candidates?.length > 0 && (

                <section className="result-section">

                  <h3>

                    Possible component candidates

                  </h3>

                  <p className="muted">

                    Select a candidate to refine
                    your identification query.

                  </p>

                  <div className="candidate-list">

                    {result.possible_candidates.map(
                      (candidate, index) => (

                        <button

                          type="button"

                          key={index}

                          className="candidate-chip"

                          disabled={loading}

                          onClick={() =>
                            selectCandidate(candidate)
                          }

                        >

                          {candidate}

                        </button>

                      )
                    )}

                  </div>

                </section>

              )}


              {/* IMAGE QUALITY ANALYSIS */}

              {result.image_quality && (

                <section className="result-section">

                  <div className="eyebrow">

                    COMPUTER VISION

                  </div>

                  <h3>

                    Image quality analysis

                  </h3>

                  <div className="spec-grid">

                    <div className="spec-item">

                      <span>

                        Blur score

                      </span>

                      <strong>

                        {result.image_quality
                          .blur_score.toFixed(2)}

                      </strong>

                    </div>

                    <div className="spec-item">

                      <span>

                        Brightness

                      </span>

                      <strong>

                        {result.image_quality
                          .brightness.toFixed(2)}

                        {' / 255'}

                      </strong>

                    </div>

                    <div className="spec-item">

                      <span>

                        Image clarity

                      </span>

                      <strong

                        style={{

                          color:
                            result.image_quality.possibly_blurry

                              ? '#fbbf24'

                              : '#4ade80'

                        }}

                      >

                        {result.image_quality.possibly_blurry

                          ? 'Possibly blurry'

                          : 'No blur warning'}

                      </strong>

                    </div>

                    <div className="spec-item">

                      <span>

                        Image enhancement

                      </span>

                      <strong>

                        {result.image_quality.enhancement_applied

                          ? 'Applied'

                          : 'Not applied'}

                      </strong>

                    </div>

                  </div>

                  <p className="muted">

                    Image quality metrics are approximate
                    and do not guarantee identification
                    accuracy.

                  </p>

                  {result.image_quality.possibly_blurry && (

                    <div className="warning-box">

                      <strong>

                        Low image clarity detected

                      </strong>

                      <p>

                        Try taking a closer image with
                        better lighting and visible
                        component markings.

                      </p>

                    </div>

                  )}

                </section>

              )}


              {/* ENGINEERING WARNINGS */}

              {result.warnings?.length > 0 && (

                <div className="warning-box">

                  <h3>

                    Engineering warnings

                  </h3>

                  <ul>

                    {result.warnings.map(
                      (warning, index) => (

                        <li key={index}>

                          {warning}

                        </li>

                      )
                    )}

                  </ul>

                </div>

              )}


              {/* ============================ */}
              {/* DIGITAL COMPONENT PASSPORT */}
              {/* ============================ */}

              <section

                className="result-section"

                style={{
                  marginTop: '26px',
                  paddingTop: '22px',
                  borderTop: '1px solid #304259'
                }}

              >

                <div className="eyebrow">

                  ELECTROBRIDGE KNOWLEDGE ENGINE

                </div>

                <h3>

                  Digital Component Passport

                </h3>

                <p className="muted">

                  Store this component identification,
                  visual evidence and engineering warnings
                  in your component library.

                </p>


                <SaveToPassport

                  key={analysisId}

                  identity={{

                    name:
                      result.name ||
                      'Unknown component',

                    part_number:
                      result.part_number ||
                      null,

                    manufacturer: null,

                    category:
                      result.category ||
                      null,

                    package:
                      result.package ||
                      null

                  }}

                  source={{

                    source_type:
                      'component_finder',

                    source_filename: null,

                    payload: {

                      ...result

                    }

                  }}

                  disabled={!canSavePassport}

                  disabledReason="
                    Saving requires a known part number
                    and an exact AI identification
                    without a pending confirmation.
                  "

                />

              </section>


              {/* VERIFICATION DISCLAIMER */}

              <p

                className="muted"

                style={{
                  fontSize: '11px',
                  lineHeight: '1.7',
                  marginTop: '20px'
                }}

              >

                AI-generated identification requires
                independent verification.

                An exact AI identification is not
                equivalent to engineering verification.

                Consult the official manufacturer
                datasheet before using a component
                in a physical circuit.

              </p>

            </>

          )}

        </div>

      </div>

    </section>

  )

}
