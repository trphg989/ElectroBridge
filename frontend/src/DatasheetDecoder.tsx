
import { useEffect, useRef, useState } from 'react'
import './DatasheetDecoder.css'
import SaveToPassport from './SaveToPassport'

const API_URL = ''
const MAX_FILE_SIZE = 10 * 1024 * 1024

// ==========================================
// ELECTROBRIDGE
// DATASHEET DECODER FRONTEND V1.1
// ==========================================

interface DocumentComponent {
  part_number: string
  name: string
  manufacturer: string | null
  role: string
  reference_designators: string[]
  source_page: number
  source_quote: string
  source_status: string
  identity_matched: boolean
}

interface Specification {
  parameter: string
  symbol: string
  value: string
  unit: string
  conditions: string
  rating_type: string
  explanation: string
  applies_to: string
  source_page: number
  source_quote: string
  source_status: string
}

interface PinInformation {
  pin: string
  name: string
  function: string
  source_page: number
  source_quote: string
  source_status: string
}

interface EngineeringIssue {
  code: string
  severity: string
  message: string
  field: string
}

interface DatasheetResult {
  document_type: string
  document_title: string
  document_components: DocumentComponent[]

  component_name: string
  part_number: string | null
  manufacturer: string | null
  category: string
  package: string | null
  component_role: string
  target_status: string

  description: string
  working_principle: string
  specifications: Specification[]
  pins: PinInformation[]

  applications: string[]
  design_considerations: string[]
  warnings: string[]
  beginner_explanation: string
  summary: string

  document_info: {
    filename: string
    page_count: number
    character_count: number
    empty_pages: number[]
    target_component: string | null
  }

  source_check: {
    total_specifications: number
    matched_quotes: number
    unmatched_quotes: number
    source_match_rate: number | null
    total_pins: number
    matched_pin_quotes: number
    unmatched_pin_quotes: number
  }

  engineering_validation: {
    identity_matched: boolean
    target_matched: boolean | null
    issues: EngineeringIssue[]
    total_issues: number
    high_severity_issues: number
    medium_severity_issues: number
    status: string
    validator_version: string
  }

  technical_data_blocked: boolean

  analysis_info: {
    model: string | null
    primary_model: string
    decoder_version: string
    validator_version: string
    retry_enabled: boolean
    fallback_enabled: boolean
    max_attempts: number
  }

  verification_status: string
}

type ResultTab = 'overview' | 'specifications' | 'pins' | 'validation'

// ==========================================
// HELPER FUNCTIONS
// ==========================================

function formatLabel(value: string) {
  return value.replaceAll('_', ' ')
}

function formatFileSize(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

// ==========================================
// MAIN COMPONENT
// ==========================================

export default function DatasheetDecoder() {
  const [file, setFile] = useState<File | null>(null)
  const [pdfUrl, setPdfUrl] = useState('')
  const [target, setTarget] = useState('')
  const [result, setResult] = useState<DatasheetResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState<ResultTab>('overview')
  const [sourcePage, setSourcePage] = useState(1)
  const [sourceQuote, setSourceQuote] = useState('')
  const [viewerOpen, setViewerOpen] = useState(false)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const viewerRef = useRef<HTMLDivElement>(null)
  const requestRef = useRef<AbortController | null>(null)

  // Manage PDF preview URL.

  useEffect(() => {
  return () => {
    if (pdfUrl) {
      URL.revokeObjectURL(pdfUrl)
    }
  }
}, [pdfUrl])

function updatePdfFile(nextFile: File | null) {
  const nextUrl = nextFile
    ? URL.createObjectURL(nextFile)
    : ''

  setFile(nextFile)
  setPdfUrl(nextUrl)
}

  useEffect(() => {
    return () => requestRef.current?.abort()
  }, [])

  // ========================================
  // FILE UPLOAD
  // ========================================

  function selectFile(selectedFile: File) {
    if (loading) return

    setError('')

    const isPdf =
      selectedFile.type === 'application/pdf' ||
      selectedFile.name.toLowerCase().endsWith('.pdf')

    if (!isPdf) {
      setError('Please upload a valid PDF document.')
      return
    }

    if (selectedFile.size > MAX_FILE_SIZE) {
      setError('PDF file must not exceed 10 MB.')
      return
    }

    if (selectedFile.size === 0) {
      setError('The selected PDF is empty.')
      return
    }

    updatePdfFile(selectedFile)
    setResult(null)
    setViewerOpen(false)
    setSourcePage(1)
    setSourceQuote('')
    setActiveTab('overview')
  }

  // ========================================
  // API REQUEST
  // ========================================

  async function analyzeDatasheet(
    selectedTarget: string = target
  ) {
    if (!file || loading || requestRef.current) return

    const controller = new AbortController()

    requestRef.current = controller

    setLoading(true)
    setError('')
    setResult(null)
    setActiveTab('overview')
    setViewerOpen(false)

    try {
      const formData = new FormData()

      formData.append('file', file)
      formData.append(
        'target_component',
        selectedTarget.trim()
      )

      const response = await fetch(
        `${API_URL}/api/datasheet/analyze`,
        {
          method: 'POST',
          body: formData,
          signal: controller.signal
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          typeof data.detail === 'string'
            ? data.detail
            : `Request failed (${response.status}).`
        )
      }

      if (!controller.signal.aborted) {
        setResult(data as DatasheetResult)
      }

    } catch (err) {
      if (controller.signal.aborted) return

      setError(
        err instanceof Error
          ? err.message
          : 'Unable to analyze the datasheet.'
      )

    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null
        setLoading(false)
      }
    }
  }

  // ========================================
  // COMPONENT SELECTION
  // ========================================

  function selectComponent(partNumber: string) {
    if (loading) return

    setTarget(partNumber)

    void analyzeDatasheet(partNumber)
  }

  // ========================================
  // SOURCE VIEWER
  // ========================================

  function openSource(page: number, quote: string) {
    setSourcePage(page)
    setSourceQuote(quote)
    setViewerOpen(true)

    window.setTimeout(() => {
      viewerRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      })
    }, 100)
  }

  // ========================================
  // RESET
  // ========================================

  function resetDecoder() {
    requestRef.current?.abort()
    requestRef.current = null

    updatePdfFile(null)
    setTarget('')
    setResult(null)
    setError('')
    setLoading(false)
    setViewerOpen(false)
    setSourcePage(1)
    setSourceQuote('')
    setActiveTab('overview')

    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  // ========================================
  // JSON EXPORT
  // ========================================

  function exportResult() {
    if (!result) return

    const blob = new Blob(
      [JSON.stringify(result, null, 2)],
      { type: 'application/json' }
    )

    const url = URL.createObjectURL(blob)

    const link = document.createElement('a')

    link.href = url

    link.download =
      `${result.part_number || 'datasheet'}-analysis.json`

    link.click()

    window.setTimeout(
      () => URL.revokeObjectURL(url),
      1000
    )
  }

  // Store only results with a confirmed document identity.
  // Source matching does not establish engineering accuracy.
  const canSavePassport = Boolean(
    result &&
    !loading &&
    result.part_number?.trim() &&
    result.target_status &&
    result.target_status !== 'not_found' &&
    result.technical_data_blocked === false &&
    result.engineering_validation.identity_matched === true &&
    result.engineering_validation.target_matched !== false
  )

  // ========================================
  // USER INTERFACE
  // ========================================

  return (
    <section className="dd-container">

      <header className="dd-heading">

        <div className="dd-eyebrow">
          ELECTROBRIDGE INTELLIGENCE
        </div>

        <h1>Decode the complexity.</h1>

        <p>
          Transform technical documents into
          understandable engineering knowledge.
        </p>

        <div className="dd-features">
          <span>AI-powered analysis</span>
          <span>Source grounding</span>
          <span>Engineering validation</span>
        </div>

      </header>

      <div className="dd-layout">

        {/* UPLOAD PANEL */}

        <aside className="dd-panel dd-input-panel">

          <div className="dd-panel-heading">
            <span className="dd-step">01</span>
            <h2>Upload document</h2>
          </div>

          <p className="dd-muted">
            Upload a component datasheet,
            application note or evaluation board guide.
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            hidden
            disabled={loading}
            onChange={(event) => {
              const selected = event.target.files?.[0]
              if (selected) selectFile(selected)
              event.target.value = ''
            }}
          />

          <div
            className="dd-dropzone"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              const selected = event.dataTransfer.files[0]
              if (selected) selectFile(selected)
            }}
          >

            <button
              type="button"
              className="dd-upload-button"
              disabled={loading}
              onClick={() => fileInputRef.current?.click()}
            >

              <span className="dd-file-icon">PDF</span>

              <strong>
                {file ? file.name : 'Choose a PDF file'}
              </strong>

              <span className="dd-muted">
                {file
                  ? formatFileSize(file.size)
                  : 'Click or drag and drop'}
              </span>

              <small>Maximum file size: 10 MB</small>

            </button>

          </div>

          {pdfUrl && (
            <button
              className="dd-secondary-button"
              onClick={() => openSource(1, '')}
            >
              Preview original PDF
            </button>
          )}

          <div className="dd-field">

            <label htmlFor="dd-target">
              Target component
              <span>Optional</span>
            </label>

            <input
              id="dd-target"
              className="dd-input"
              value={target}
              disabled={loading}
              placeholder="e.g. 1N4007, NE555"
              onChange={(event) =>
                setTarget(event.target.value)
              }
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  void analyzeDatasheet()
                }
              }}
            />

            <small className="dd-muted">
              Leave empty to automatically identify
              the primary component.
            </small>

          </div>

          <button
            className="dd-primary-button"
            disabled={!file || loading}
            onClick={() => void analyzeDatasheet()}
          >
            {loading ? (
              <>
                <span className="dd-spinner" />
                Analyzing document...
              </>
            ) : (
              'Analyze Datasheet'
            )}
          </button>

          <button
            className="dd-secondary-button"
            onClick={resetDecoder}
          >
            {loading ? 'Cancel & Reset' : 'Reset'}
          </button>

          {error && (
            <div className="dd-error" role="alert">
              <strong>Analysis failed</strong>
              <p>{error}</p>
            </div>
          )}

          <div className="dd-info-box">

            <strong>Analysis pipeline</strong>

            <div>01 — Document extraction</div>
            <div>02 — Document classification</div>
            <div>03 — Component context mapping</div>
            <div>04 — Technical analysis</div>
            <div>05 — Source verification</div>
            <div>06 — Engineering validation</div>

          </div>

        </aside>

        {/* RESULT PANEL */}

        <main className="dd-panel dd-result-panel">

          <div className="dd-panel-heading">
            <span className="dd-step">02</span>
            <h2>Document intelligence</h2>
          </div>

          {loading ? (

            <div className="dd-empty-state" aria-live="polite">

              <div className="dd-spinner dd-large-spinner" />

              <h3>Analyzing your document</h3>

              <p>
                ElectroBridge is extracting technical
                information and checking source evidence.
              </p>

              <small>
                Temporary API errors may trigger
                automatic retries or model fallback.
              </small>

            </div>

          ) : !result ? (

            <div className="dd-empty-state">

              <div className="dd-empty-icon">PDF</div>

              <h3>Ready to decode</h3>

              <p>
                Upload a technical document to explore
                its components, specifications and
                engineering insights.
              </p>

            </div>

          ) : (

            <>

              {/* DOCUMENT IDENTITY */}

              <div className="dd-document-header">

                <span className="dd-tag">
                  {formatLabel(result.document_type)}
                </span>

                <h2>
                  {result.part_number ||
                    result.component_name}
                </h2>

                <p>
                  {result.manufacturer ||
                    'Manufacturer not confirmed'}
                  {' · '}
                  {formatLabel(result.component_role)}
                </p>

                <small>
                  {result.document_title}
                </small>

              </div>

              {/* BLOCKED DATA NOTICE */}

              {result.technical_data_blocked && (

                <div className="dd-error" role="alert">

                  <strong>Component not confirmed</strong>

                  <p>
                    The requested component could not
                    be confirmed from this document.
                    Component-specific data has been withheld.
                  </p>

                  <p>
                    Select another component from
                    the component map below.
                  </p>

                </div>

              )}

              {/* METRICS */}

              <div className="dd-metrics">

                <div className="dd-metric">
                  <span>Source match</span>
                  <strong>
                    {result.source_check.source_match_rate === null
                      ? 'N/A'
                      : `${result.source_check.source_match_rate}%`}
                  </strong>
                  <small>
                    {result.source_check.matched_quotes}/
                    {result.source_check.total_specifications}
                    {' quotations'}
                  </small>
                </div>

                <div className="dd-metric">
                  <span>Components</span>
                  <strong>
                    {result.document_components.length}
                  </strong>
                  <small>Mapped entities</small>
                </div>

                <div className="dd-metric">
                  <span>Specifications</span>
                  <strong>
                    {result.specifications.length}
                  </strong>
                  <small>Extracted parameters</small>
                </div>

                <div className="dd-metric">
                  <span>Issues detected</span>
                  <strong className="dd-warning-text">
                    {result.engineering_validation.total_issues}
                  </strong>
                  <small>Engineering review</small>
                </div>

              </div>

              <p className="dd-disclaimer">
                Source match measures quotation matching,
                not overall technical accuracy.
              </p>

              {/* COMPONENT CONTEXT MAP */}

              <section className="dd-section">

                <div className="dd-section-heading">
                  <h3>Component Context Map</h3>
                  <span>
                    {result.document_components.length} entities
                  </span>
                </div>

                <p className="dd-muted">
                  Select a component to analyze its
                  documented technical information.
                </p>

                <div className="dd-component-map">

                  {result.document_components.map(
                    (component, index) => (

                      <button
                        key={`${component.part_number}-${index}`}
                        className={
                          'dd-component-card' +
                          (component.part_number ===
                          result.part_number
                            ? ' dd-component-active'
                            : '')
                        }
                        disabled={loading}
                        onClick={() =>
                          selectComponent(component.part_number)
                        }
                      >

                        <span className="dd-role">
                          {formatLabel(component.role)}
                        </span>

                        <strong>
                          {component.part_number}
                        </strong>

                        <span>{component.name}</span>

                        <small>
                          {component.reference_designators
                            .join(', ') || 'Document entity'}
                        </small>

                        <small>
                          Page {component.source_page}
                          {' · '}
                          {formatLabel(component.source_status)}
                        </small>

                      </button>

                    )
                  )}

                </div>

              </section>

              {/* RESULT TABS */}

              <nav className="dd-tabs" aria-label="Analysis sections">

                {([
                  ['overview', 'Overview'],
                  ['specifications', 'Specifications'],
                  ['pins', 'Pin information'],
                  ['validation', 'Validation']
                ] as const).map(([id, label]) => (

                  <button
                    key={id}
                    className={
                      activeTab === id
                        ? 'dd-tab dd-tab-active'
                        : 'dd-tab'
                    }
                    aria-pressed={activeTab === id}
                    onClick={() => setActiveTab(id)}
                  >
                    {label}
                  </button>

                ))}

              </nav>

              {/* OVERVIEW TAB */}

              {activeTab === 'overview' && (

                <div className="dd-section">

                  <div className="dd-detail-grid">

                    <div>
                      <span>Part number</span>
                      <strong>{result.part_number || 'N/A'}</strong>
                    </div>

                    <div>
                      <span>Category</span>
                      <strong>{result.category}</strong>
                    </div>

                    <div>
                      <span>Manufacturer</span>
                      <strong>{result.manufacturer || 'N/A'}</strong>
                    </div>

                    <div>
                      <span>Package</span>
                      <strong>{result.package || 'Not documented'}</strong>
                    </div>

                  </div>

                  <h3>Component overview</h3>
                  <p>{result.description}</p>

                  {result.working_principle && (
                    <>
                      <h3>Working principle</h3>
                      <p>{result.working_principle}</p>
                    </>
                  )}

                  <div className="dd-learning-box">

                    <span className="dd-eyebrow">
                      LEARNING MODE
                    </span>

                    <h3>Explain like a beginner</h3>

                    <p>{result.beginner_explanation}</p>

                  </div>

                  {result.applications.length > 0 && (
                    <>
                      <h3>Applications</h3>
                      <ul>
                        {result.applications.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </>
                  )}

                  {result.design_considerations.length > 0 && (
                    <>
                      <h3>Design considerations</h3>
                      <ul>
                        {result.design_considerations.map(
                          (item, i) => (
                            <li key={i}>{item}</li>
                          )
                        )}
                      </ul>
                    </>
                  )}

                  <h3>Summary</h3>
                  <p>{result.summary}</p>

                </div>

              )}

              {/* SPECIFICATIONS TAB */}

              {activeTab === 'specifications' && (

                <section className="dd-section">

                  <h3>Technical specifications</h3>

                  {result.specifications.length === 0 ? (

                    <p className="dd-muted">
                      No supported specifications available.
                    </p>

                  ) : (

                    <div className="dd-spec-list">

                      {result.specifications.map((spec, i) => (

                        <article className="dd-spec-card" key={i}>

                          <div className="dd-spec-top">

                            <div>
                              <span className="dd-muted">
                                {spec.symbol || 'Parameter'}
                              </span>
                              <h4>{spec.parameter}</h4>
                            </div>

                            <strong className="dd-spec-value">
                              {spec.value} {spec.unit}
                            </strong>

                          </div>

                          <span className="dd-tag">
                            {formatLabel(spec.rating_type)}
                          </span>

                          <p>{spec.explanation}</p>

                          {spec.conditions && (
                            <p className="dd-muted">
                              Conditions: {spec.conditions}
                            </p>
                          )}

                          <small>
                            Applies to: {spec.applies_to}
                          </small>

                          <div className="dd-source-row">

                            <span
                              className={
                                spec.source_status === 'quote_matched'
                                  ? 'dd-source-matched'
                                  : 'dd-warning-text'
                              }
                            >
                              {formatLabel(spec.source_status)}
                            </span>

                            <button
                              className="dd-source-button"
                              onClick={() =>
                                openSource(
                                  spec.source_page,
                                  spec.source_quote
                                )
                              }
                            >
                              View source · p.{spec.source_page}
                            </button>

                          </div>

                        </article>

                      ))}

                    </div>

                  )}

                </section>

              )}

              {/* PIN INFORMATION TAB */}

              {activeTab === 'pins' && (

                <section className="dd-section">

                  <h3>Pin information</h3>

                  {result.pins.length === 0 ? (

                    <p className="dd-muted">
                      Pin information is not available
                      in the source document.
                    </p>

                  ) : (

                    <div className="dd-table-wrapper">

                      <table className="dd-table">

                        <thead>
                          <tr>
                            <th>Pin</th>
                            <th>Name</th>
                            <th>Function</th>
                            <th>Source</th>
                          </tr>
                        </thead>

                        <tbody>

                          {result.pins.map((pin, i) => (

                            <tr key={i}>

                              <td>
                                <span className="dd-pin-number">
                                  {pin.pin}
                                </span>
                              </td>

                              <td><strong>{pin.name}</strong></td>

                              <td>{pin.function}</td>

                              <td>
                                <button
                                  className="dd-source-button"
                                  onClick={() =>
                                    openSource(
                                      pin.source_page,
                                      pin.source_quote
                                    )
                                  }
                                >
                                  p.{pin.source_page}
                                </button>
                                <small>
                                  {formatLabel(pin.source_status)}
                                </small>
                              </td>

                            </tr>

                          ))}

                        </tbody>

                      </table>

                    </div>

                  )}

                </section>

              )}

              {/* VALIDATION TAB */}

              {activeTab === 'validation' && (

                <section className="dd-section">

                  <h3>Engineering Consistency Report</h3>

                  <div className="dd-detail-grid">

                    <div>
                      <span>Identity matched</span>
                      <strong>
                        {result.engineering_validation.identity_matched
                          ? 'Yes'
                          : 'No'}
                      </strong>
                    </div>

                    <div>
                      <span>Target matched</span>
                      <strong>
                        {result.engineering_validation.target_matched === null
                          ? 'Automatic'
                          : result.engineering_validation.target_matched
                            ? 'Yes'
                            : 'No'}
                      </strong>
                    </div>

                    <div>
                      <span>High severity issues</span>
                      <strong>
                        {result.engineering_validation.high_severity_issues}
                      </strong>
                    </div>

                    <div>
                      <span>Medium severity issues</span>
                      <strong>
                        {result.engineering_validation.medium_severity_issues}
                      </strong>
                    </div>

                  </div>

                  {result.engineering_validation.issues.length === 0 && (
                    <p className="dd-muted">
                      No conflicts detected by the current rules.
                      Manual review is still recommended.
                    </p>
                  )}

                  {result.engineering_validation.issues.map(
                    (issue, i) => (

                      <div
                        key={i}
                        className={
                          issue.severity === 'high'
                            ? 'dd-issue dd-issue-high'
                            : 'dd-issue'
                        }
                      >

                        <span className="dd-role">
                          {issue.severity} severity
                        </span>

                        <strong>
                          {formatLabel(issue.code)}
                        </strong>

                        <p>{issue.message}</p>

                        <small>Field: {issue.field}</small>

                      </div>

                    )
                  )}

                  <h3>Analysis metadata</h3>

                  <div className="dd-detail-grid">

                    <div>
                      <span>Reported model</span>
                      <strong>
                        {result.analysis_info.model ||
                          'Not reported'}
                      </strong>
                    </div>

                    <div>
                      <span>Decoder version</span>
                      <strong>
                        {result.analysis_info.decoder_version}
                      </strong>
                    </div>

                    <div>
                      <span>Document pages</span>
                      <strong>
                        {result.document_info.page_count}
                      </strong>
                    </div>

                    <div>
                      <span>Verification status</span>
                      <strong>
                        {formatLabel(result.verification_status)}
                      </strong>
                    </div>

                  </div>

                </section>

              )}

              {/* ENGINEERING WARNINGS */}

              {result.warnings.length > 0 && (

                <section className="dd-warning-box">

                  <h3>Engineering warnings</h3>

                  <ul>
                    {result.warnings.map((warning, i) => (
                      <li key={i}>{warning}</li>
                    ))}
                  </ul>

                </section>

              )}

              {/* DIGITAL COMPONENT PASSPORT */}

              <section className="dd-section">
                <div className="dd-eyebrow">
                  ELECTROBRIDGE KNOWLEDGE ENGINE
                </div>
                <h3>Digital Component Passport</h3>
                <p className="dd-muted">
                  Save the original analysis, specifications, pin information,
                  source quotations and engineering validation to your library.
                  The PDF file itself is not stored.
                </p>

                <SaveToPassport
                  identity={{
                    name: result.component_name || result.part_number || 'Unknown component',
                    part_number: result.part_number || null,
                    manufacturer: result.manufacturer || null,
                    category: result.category || null,
                    package: result.package || null
                  }}
                  source={{
                    source_type: 'datasheet_decoder',
                    source_filename: result.document_info.filename || file?.name || null,
                    payload: { ...result }
                  }}
                  disabled={!canSavePassport}
                  disabledReason="Saving requires a confirmed component identity and unblocked technical data."
                />

                <p className="dd-disclaimer">
                  Stored technical information requires independent engineering review.
                  Source quotations do not guarantee correct interpretation or ratings.
                </p>
              </section>

              {/* EXPORT */}

              <button
                className="dd-secondary-button"
                onClick={exportResult}
              >
                Export analysis JSON
              </button>

            </>

          )}

        </main>

      </div>

      {/* ORIGINAL PDF VIEWER */}

      {viewerOpen && pdfUrl && (

        <div
          ref={viewerRef}
          className="dd-panel dd-viewer"
        >

          <div className="dd-section-heading">

            <div>
              <h2>Original source document</h2>
              <p className="dd-muted">
                {file?.name} · Page {sourcePage}
              </p>
            </div>

            <button
              className="dd-secondary-button"
              onClick={() => setViewerOpen(false)}
            >
              Close viewer
            </button>

          </div>

          {sourceQuote && (

            <div className="dd-quote-box">

              <span>Extracted source quotation</span>

              <blockquote>{sourceQuote}</blockquote>

            </div>

          )}

          <iframe
            key={`${pdfUrl}-${sourcePage}`}
            src={`${pdfUrl}#page=${sourcePage}`}
            title={`Original PDF page ${sourcePage}`}
            className="dd-pdf-frame"
          />

          <a
            className="dd-source-button"
            href={`${pdfUrl}#page=${sourcePage}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open original PDF in a new tab
          </a>

        </div>

      )}

    </section>
  )
}
