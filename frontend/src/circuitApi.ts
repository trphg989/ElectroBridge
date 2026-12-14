import type { ACRequest, ACResult } from './acWaveform'
import type { RCRequest, RCResult } from './rcTransient'
export type AnalysisType = 'dc' | 'transient' | 'ac'
export interface Component {
  id: string; type: string; label: string | null; part_number: string | null; passport_id: string | null;
  terminals: string[]; parameters: Record<string, number | boolean | null>
}
export interface Circuit {
  name: string; description: string; analysis_type: AnalysisType;
  nodes: {id: string; label: string | null; is_ground: boolean}[]; components: Component[]
}
export interface Template {id: string; name: string; description: string; analysis_type: AnalysisType}
export interface Simulation {
  success: boolean; supported: boolean; circuit_name: string; analysis_type: AnalysisType;
  solver_name: string; solver_version: string; node_voltages: Record<string, number>;
  component_results: {component_id: string; voltage: number | null; current: number | null; power: number | null; operating_state: string | null}[];
  issues: {code: string; severity: string; message: string; component_id: string | null}[]; assumptions: string[]
}
export interface Tutor {
  tutor_version: string; response_source: 'gemini' | 'offline'; model: string | null; fallback_reason: string | null;
  simulation_performed: boolean; verification_status: string; passport_context_used: boolean;
  knowledge_context?: {passport_notices?: string[]};
  explanation: {summary: string; steps: string[]; cautions: string[]; follow_up_questions: string[]}
}
export interface Analysis {api_version: string; simulation: Simulation; tutor: Tutor}
const BASE = '/api/circuit'
async function request<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(BASE + path, {signal, ...(body === undefined ? {} : {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)})})
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    const detail = data?.detail
    throw new Error(typeof detail === 'string' ? detail : Array.isArray(detail) ? detail.map(x => x.msg).join('; ') : `HTTP ${response.status}`)
  }
  return await response.json() as T
}
export const circuitApi = {
  ac: (body: ACRequest, signal?: AbortSignal) => request<ACResult>('/ac/simulate', body, signal),
  templates: (signal?: AbortSignal) => request<{items: Template[]}>('/templates', undefined, signal),
  template: (id: string, signal?: AbortSignal) => request<Circuit>('/templates/' + encodeURIComponent(id), undefined, signal),
  transient: (body: RCRequest, signal?: AbortSignal) => request<RCResult>('/transient/simulate', body, signal),
  simulate: (circuit: Circuit, signal?: AbortSignal) => request<Simulation>('/simulate', circuit, signal),
  analyze: (circuit: Circuit, question: string, beginner: boolean, signal?: AbortSignal, includePassport = false) => request<Analysis>('/analyze', {circuit, question, beginner_mode: beginner, include_passport_context: includePassport}, signal),
}
