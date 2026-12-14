import './PassportTechnicalIntelligence.css'

type Data = Record<string, unknown>

function record(value: unknown): Data {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Data : {}
}

function rows(value: unknown): Data[] {
  return Array.isArray(value) ? value.filter(item => item && typeof item === 'object' && !Array.isArray(item)).map(record) : []
}

function text(value: unknown): string {
  return typeof value === 'string' && value.trim() ? value : typeof value === 'number' ? String(value) : typeof value === 'boolean' ? (value ? 'Yes' : 'No') : 'Not documented'
}

function Evidence({ row }: { row: Data }) {
  return <details className="pti-evidence">
    <summary>Source · page {text(row.source_page)} · {text(row.source_status)}</summary>
    <blockquote>{text(row.source_quote)}</blockquote>
  </details>
}

export default function PassportTechnicalIntelligence({ payload, sourceType }: { payload: unknown; sourceType: string }) {
  const data = record(payload)
  if (sourceType !== 'datasheet_decoder') return null
  const specs = rows(data.specifications)
  const pins = rows(data.pins)
  const validation = record(data.engineering_validation)
  const issues = rows(validation.issues)
  const check = record(data.source_check)
  const blocked = data.technical_data_blocked !== false || data.target_status === 'not_found' || validation.identity_matched !== true || validation.target_matched === false
  return <div className="pti-root">
    <h4>Technical intelligence</h4>
    <p className="pti-muted">{text(data.document_title)} · {text(data.document_type)} · {text(data.component_role)}</p>
    <p className="pti-warning">Stored analysis is not independently verified. Quotation matching does not establish technical accuracy. The original PDF is not stored in this Passport.</p>
    <div className="pti-metrics">
      <div>Source match<strong>{typeof check.source_match_rate === 'number' ? `${check.source_match_rate}%` : 'N/A'}</strong></div>
      <div>High severity issues<strong>{text(validation.high_severity_issues)}</strong></div>
      <div>Validation status<strong>{text(validation.status)}</strong></div>
    </div>
    {blocked ? <p className="pti-warning">Technical details withheld: identity or source eligibility is not confirmed.</p> : <>
      <details open>
        <summary>Specifications ({specs.length})</summary>
        {specs.length === 0 ? <p>No specifications recorded.</p> : <div className="pti-scroll"><table><thead><tr><th>Parameter</th><th>Value</th><th>Conditions and evidence</th></tr></thead><tbody>
          {specs.map((s, i) => <tr key={i}><td>{text(s.parameter)}<small>{text(s.symbol)}</small></td><td>{text(s.value)} {typeof s.unit === 'string' ? s.unit : ''}<small>{text(s.rating_type)}</small></td><td>{text(s.conditions)}<small>Applies to: {text(s.applies_to)}</small><Evidence row={s}/></td></tr>)}
        </tbody></table></div>}
      </details>
      <details>
        <summary>Pin information ({pins.length})</summary>
        {pins.length === 0 ? <p>No pin information recorded.</p> : <div className="pti-scroll"><table><thead><tr><th>Pin</th><th>Name</th><th>Function and evidence</th></tr></thead><tbody>
          {pins.map((p, i) => <tr key={i}><td>{text(p.pin)}</td><td>{text(p.name)}</td><td>{text(p.function)}<Evidence row={p}/></td></tr>)}
        </tbody></table></div>}
      </details>
    </>}
    <details>
      <summary>Engineering validation ({issues.length} recorded issues)</summary>
      <p>Identity matched: {text(validation.identity_matched)} · Target matched: {validation.target_matched === null ? 'Automatic' : text(validation.target_matched)}</p>
      {issues.length === 0 && <p>No issues listed in stored report. Manual review is still required.</p>}
      {issues.map((issue, i) => <div className="pti-issue" key={i}><strong>{text(issue.severity)} · {text(issue.code)}</strong><p>{text(issue.message)}</p><small>Field: {text(issue.field)}</small></div>)}
      <p className="pti-muted">Validator: {text(validation.validator_version)}</p>
    </details>
    {Array.isArray(data.warnings) && data.warnings.length > 0 && <details><summary>Engineering warnings</summary><ul>{data.warnings.filter((w): w is string => typeof w === 'string').map((w, i) => <li key={i}>{w}</li>)}</ul></details>}
  </div>
}
