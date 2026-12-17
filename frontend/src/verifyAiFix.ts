import { parseIntelHex } from './arduinoHex'

export type FixVerification = { status: 'verified' | 'failed' | 'unavailable'; detail: string }
export async function verifyAiFix(source: string, signal: AbortSignal, request: typeof fetch = fetch): Promise<FixVerification> {
  if (!source.trim() || source.length > 32000 || source.includes('\0')) return {status:'failed',detail:'Invalid proposed sketch.'}
  try {
    const response = await request('/api/arduino/compile', {
      method:'POST', headers:{'Content-Type':'application/json','X-ElectroBridge-Local':'1'},
      body:JSON.stringify({source}), signal,
    })
    if (!response.ok) return {status:'unavailable',detail:`Compiler unavailable or rejected request (HTTP ${response.status}).`}
    const data = await response.json()
    if (!data || typeof data.diagnostics !== 'string' || data.diagnostics.length > 24000) throw new Error('Invalid compiler response')
    if (data.success === false && data.hex === null) return {status:'failed',detail:data.diagnostics || 'Proposed sketch did not compile.'}
    if (data.success !== true || typeof data.hex !== 'string' || !data.hex.length || data.hex.length > 500000) throw new Error('Invalid firmware')
    parseIntelHex(data.hex)
    return {status:'verified',detail:'Proposed sketch compiled successfully. Circuit behavior is not verified.'}
  } catch {
    return {status:'unavailable',detail:'Verification could not finish or returned invalid firmware. Retry if the compiler is available.'}
  }
}
