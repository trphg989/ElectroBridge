import { useEffect, useRef, useState } from 'react'
import { circuitApi } from './circuitApi'
import type { Circuit, Simulation } from './circuitApi'
import { buildQuiz, compareMagnitude, displayValue, QUIZ_TOTAL } from './circuitQuiz'
import './CircuitQuiz.css'

export default function CircuitExperiment({circuit, result, disabled}: {circuit:Circuit;result:Simulation;disabled:boolean}) {
  const quiz = buildQuiz(circuit, result)
  const [index, setIndex] = useState(0)
  const [factor, setFactor] = useState('2')
  const [selection, setSelection] = useState('')
  const [feedback, setFeedback] = useState<{ correct: boolean; text: string; issues: string[] } | null>(null)
  const [score, setScore] = useState(0)
  const [finished, setFinished] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  if (!quiz) return null
  const { resistor, resistance, before, questions } = quiz
  const target = resistance * Number(factor)
  const validTarget = target >= 0.001 && target <= 1e9 && Number.isFinite(target)
  const question = index === 0 ? null : questions[index - 1]
  const choices = question?.choices ?? [
    { id: 'higher', label: 'The current magnitude will increase.' },
    { id: 'lower', label: 'The current magnitude will decrease.' },
    { id: 'same', label: 'The current magnitude will stay the same.' },
  ]
  function grade(correct: boolean, text: string, issues: string[] = []) {
    setFeedback({ correct, text, issues })
    setScore(s => s + (correct ? 1 : 0))
  }
  async function check() {
    if (!selection || feedback || busy || disabled || finished || pending.current) return
    setError('')
    if (question) {
      grade(selection === question.answer, question.explanation)
      return
    }
    if (!validTarget) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    try {
      // A copy is sent to the deterministic solver; the original stays intact.
      const changed: Circuit = { ...circuit, components: circuit.components.map(c => c.id === resistor.id ? { ...c, parameters: { ...c.parameters, resistance: target } } : c) }
      const experiment = await circuitApi.simulate(changed, controller.signal)
      if (controller.signal.aborted) return
      const after = experiment.component_results.find(c => c.component_id === resistor.id)?.current
      if (!experiment.success || after == null || !Number.isFinite(after) || !Number.isFinite(after * 1000)) {
        setError('The experiment has no valid solver result. Change the experiment setting and try again. No answer has been scored.')
        return
      }
      const actual = compareMagnitude(before, after)
      const direction = actual === 'same' ? 'unchanged within numerical tolerance' : actual
      grade(selection === actual, `Original: ${displayValue(Math.abs(before) * 1000)} mA. Experiment: ${displayValue(Math.abs(after) * 1000)} mA. The current magnitude is ${direction}. Ohm's law relates a resistor's current to its own voltage and resistance; node voltages may also change in a network.`, experiment.issues.map(x => `${x.severity.toUpperCase()} · ${x.message}`))
    } catch {
      if (!controller.signal.aborted) setError('The solver request failed. Try again. No answer has been scored.')
    } finally {
      if (pending.current === controller) pending.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  function advance() {
    if (!feedback || disabled || busy) return
    if (index === QUIZ_TOTAL - 1) { setFinished(true); return }
    setIndex(i => i + 1); setSelection(''); setFeedback(null); setError('')
  }
  function restart() {
    if (busy || disabled) return
    setIndex(0); setFactor('2'); setSelection(''); setFeedback(null); setError(''); setScore(0); setFinished(false)
  }
  const answered = finished ? QUIZ_TOTAL : index + (feedback ? 1 : 0)
  return <details className="ct-panel ct-experiment">
    <summary><span className="ct-disclosure-title">Try it yourself</span><span className="ct-disclosure-subtitle">5 questions · Predict · Test · Learn</span><span className="ct-disclosure-arrow" aria-hidden="true">⌄</span></summary>
    <div className="ct-experiment-body ct-quiz">
      <p className="ct-muted">Practice with your current simulation. One experiment uses the solver; four questions use the original results and model assumptions. No AI request is needed.</p>
      <div className="ct-quiz-progress"><strong>{finished ? 'Practice complete' : `Question ${index + 1} of ${QUIZ_TOTAL}`}</strong><span>{answered}/{QUIZ_TOTAL} answered</span></div>
      <progress aria-label="Practice progress" max={QUIZ_TOTAL} value={answered}/>
      {finished ? <div className="ct-quiz-feedback" aria-live="polite"><h4>Your score</h4><p className="ct-quiz-score">{score} / {QUIZ_TOTAL}</p><p>{score === QUIZ_TOTAL ? 'Excellent work! You understood all five questions.' : 'Review the original simulation and try again to improve your understanding.'}</p><button className="ct-primary" disabled={disabled} onClick={restart}>Try again</button></div> : <>
        {index === 0 && <><label>Change {resistor.id} resistance<select value={factor} disabled={busy || disabled || !!feedback} onChange={e => {setFactor(e.target.value); setSelection(''); setError('')}}><option value="2">Double resistance</option><option value="0.5">Halve resistance</option></select></label><p className="ct-quiz-change">{displayValue(resistance)} Ω → {displayValue(target)} Ω</p>{!validTarget && <p className="ct-warning">This setting exceeds the supported resistance range. Choose the other setting.</p>}</>}
        <fieldset disabled={busy || disabled || !!feedback}><legend>{question?.prompt ?? `Predict the magnitude of current through ${resistor.id} after this change.`}</legend>
          {choices.map(c => <label className={`ct-choice${feedback && selection === c.id ? ' ct-quiz-selected' : ''}`} key={c.id}><input type="radio" name="ct-quiz-answer" checked={selection === c.id} onChange={() => setSelection(c.id)}/><span>{c.label}</span></label>)}
        </fieldset>
        {error && <p role="alert" className="ct-error">{error}</p>}
        {feedback ? <><div className={`ct-quiz-feedback ${feedback.correct ? 'ct-quiz-correct' : 'ct-quiz-review'}`} aria-live="polite"><h4>{feedback.correct ? 'Correct!' : 'Not quite — review the explanation.'}</h4>{question && <p><strong>Correct answer:</strong> {question.choices.find(c => c.id === question.answer)?.label}</p>}<p>{feedback.text}</p>{feedback.issues.map((issue, i) => <p className="ct-warning" key={i}>{issue}</p>)}</div><button className="ct-primary" disabled={disabled || busy} onClick={advance}>{index === QUIZ_TOTAL - 1 ? 'View score' : 'Next question'}</button></> : <button className="ct-primary" disabled={busy || disabled || !selection || (index === 0 && !validTarget)} onClick={() => void check()}>{busy ? 'Testing…' : index === 0 ? 'Test my prediction' : 'Check answer'}</button>}
      </>}
      <p className="ct-muted ct-quiz-footnote">The original circuit remains unchanged. Ratings are assumed; practice results are educational.</p>
    </div>
  </details>
}
