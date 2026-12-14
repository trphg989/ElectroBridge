import type { Circuit, Simulation } from './circuitApi'

export type Direction = 'higher' | 'lower' | 'same'
export type Choice = { id: string; label: string }
export type QuizQuestion = { id: string; prompt: string; choices: Choice[]; answer: string; explanation: string }
export const QUIZ_TOTAL = 5
export function displayValue(n: number): string {
  return Object.is(n, -0) || n === 0 ? '0' : Number(n.toPrecision(6)).toString()
}
export function compareMagnitude(before: number, after: number): Direction {
  const a = Math.abs(before), b = Math.abs(after)
  const tolerance = Math.max(1e-12, 1e-7 * Math.max(a, b))
  return Math.abs(a - b) <= tolerance ? 'same' : b > a ? 'higher' : 'lower'
}
function numericQuestion(id: string, prompt: string, value: number, unit: string, position: number, explanation: string): QuizQuestion {
  const correctLabel = `${displayValue(value)} ${unit}`
  const delta = value === 0 ? 1 : Math.abs(value)
  const labels = new Set<string>([correctLabel])
  for (const candidate of [value * 2, value / 2, 0, -value, value + delta, value - delta, value + 3 * delta, 1, -1, 2, 3]) {
    if (Number.isFinite(candidate)) labels.add(`${displayValue(candidate)} ${unit}`)
    if (labels.size === 4) break
  }
  const distractors = [...labels].filter(x => x !== correctLabel).slice(0, 3)
  const choices: Choice[] = distractors.map((label, i) => ({ id: `wrong-${i}`, label }))
  choices.splice(position, 0, { id: 'correct', label: correctLabel })
  return { id, prompt, choices, answer: 'correct', explanation }
}

// The four non-experiment questions are derived from the successful baseline
// solver result. No AI-generated correct answers or guessed simulation data.
export function buildQuiz(circuit: Circuit, result: Simulation) {
  if (!result.success || circuit.analysis_type !== 'dc') return null
  const resistor = circuit.components.find(c => c.type === 'resistor')
  if (!resistor) return null
  const resistance = resistor.parameters.resistance
  const branch = result.component_results.find(c => c.component_id === resistor.id)
  if (typeof resistance !== 'number' || !Number.isFinite(resistance) || resistance <= 0 || !branch) return null
  const { voltage, current, power } = branch
  if (voltage == null || current == null || power == null || ![voltage, current, power, current * 1000, power * 1000].every(Number.isFinite)) return null
  const [first, second] = resistor.terminals
  const v1 = result.node_voltages[first], v2 = result.node_voltages[second]
  if (![v1, v2].every(Number.isFinite)) return null
  const q: QuizQuestion[] = [
    numericQuestion('voltage', `What is the signed voltage across ${resistor.id} (${first} to ${second}) in the original circuit?`, voltage, 'V', 1,
      `Subtract the second terminal's node voltage from the first: ${displayValue(v1)} V minus ${displayValue(v2)} V. The solver reports ${displayValue(voltage)} V.`),
    numericQuestion('current', `What is the magnitude of current through ${resistor.id} in the original circuit?`, Math.abs(current) * 1000, 'mA', 2,
      `Ohm's law: current magnitude equals voltage magnitude divided by resistance. Use ${displayValue(Math.abs(voltage))} V and ${displayValue(resistance)} Ω. The solver reports ${displayValue(Math.abs(current) * 1000)} mA.`),
    numericQuestion('power', `How much electrical power does ${resistor.id} absorb in the original circuit?`, power * 1000, 'mW', 0,
      `For an ideal resistor, P = I²R = VI. Use the original voltage and current, not the experimental circuit. The solver reports ${displayValue(power * 1000)} mW.`),
    { id: 'sign', prompt: 'Under the passive sign convention, what does negative electrical power for a component mean?', choices: [
      {id:'a',label:'It must be damaged.'}, {id:'b',label:'It absorbs electrical energy.'}, {id:'c',label:'It supplies electrical energy to the rest of the circuit.'}, {id:'d',label:'It has no voltage across its terminals.'}], answer:'c', explanation:'With current defined as entering the positive voltage terminal, P = VI. Positive power is absorbed; negative power is supplied.' },
  ]
  return { resistor, resistance, before: current, questions: q }
}
