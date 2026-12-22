import { lazy, Suspense, useEffect, useState } from 'react'

import ComponentFinder from './ComponentFinder'
import type { Passport } from './passportApi'
import type { Module, Lab } from './LearningJourney'
import './App.css'
import './Navigation.css'

// ELECTROBRIDGE FRONTEND MVP preview

const DatasheetDecoder = lazy(() => import('./DatasheetDecoder'))
const ComponentPassport = lazy(() => import('./ComponentPassport'))
const CircuitTutor = lazy(() => import('./CircuitTutor'))
const ArduinoLab = lazy(() => import('./ArduinoLab'))
const VirtualLab = lazy(() => import('./VirtualLab'))
const LearningJourney = lazy(() => import('./LearningJourney'))
const ComponentAlternatives = lazy(() => import('./ComponentAlternatives'))
const HelpCenter = lazy(() => import('./HelpCenter'))
type AppModule = Module | 'help'

function ModuleLoading() {
  return <div role="status" aria-live="polite" className="eb-module-loading"><span className="spinner" aria-hidden="true" /> Loading module…</div>
}

const API_URL = ''

export default function App() {
  const [activeModule, setActiveModule] = useState<AppModule>('journey')
  const [apiOnline, setApiOnline] = useState(false)
  const [checkingApi, setCheckingApi] = useState(true)
  const [opened, setOpened] = useState<Set<AppModule>>(() => new Set(['journey']))

  const [lab,setLab] = useState<Lab>('dc-rc')
  const [comparison,setComparison] = useState<{original:Passport|null; revision:number}>({original:null,revision:0})
  function compareOriginal(original:Passport) {
    setComparison(old=>({original,revision:old.revision+1}))
    openModule('alternatives')
  }
  function openModule(module: AppModule, targetLab?:Lab) {
    if (targetLab) setLab(targetLab)
    setOpened(previous => previous.has(module) ? previous : new Set([...previous, module]))
    setActiveModule(module)
  }

  useEffect(() => {
    let mounted = true
    async function checkHealth() {
      try {
        const response = await fetch(`${API_URL}/api/health`, {
          signal: AbortSignal.timeout(5000)
        })
        if (response.status === 401 && import.meta.env.PROD) {
          window.location.assign('/login')
          return
        }
        const data = await response.json()
        if (mounted) setApiOnline(response.ok && data.status === 'ok')
      } catch {
        if (mounted) setApiOnline(false)
      } finally {
        if (mounted) setCheckingApi(false)
      }
    }
    void checkHealth()
    const interval = window.setInterval(() => void checkHealth(), 10000)
    return () => {
      mounted = false
      window.clearInterval(interval)
    }
  }, [])

  return (
    <div className="app">
      <a className="eb-skip" href="#main-content">Skip to content</a>
      <header className="topbar">
        <div className="brand">
          <img className="brand-logo" src="/favicon.svg" alt="" width={46} height={46} />
          <div>
            <strong>ElectroBridge</strong>
            <div className="muted">AI-powered electronics learning</div>
          </div>
        </div>
        <nav className="nav eb-module-nav" aria-label="Main modules">
          <button className={`nav-item ${activeModule === 'journey' ? 'active' : ''}`} aria-pressed={activeModule === 'journey'} onClick={() => openModule('journey')}>Learning Journey</button>
          <button className={`nav-item ${activeModule === 'finder' ? 'active' : ''}`} aria-pressed={activeModule === 'finder'}
            onClick={() => openModule('finder')}>Component Finder</button>
          <button className={`nav-item ${activeModule === 'datasheet' ? 'active' : ''}`} aria-pressed={activeModule === 'datasheet'}
            onClick={() => openModule('datasheet')}>Datasheet Decoder</button>
          <button className={`nav-item ${activeModule === 'passport' ? 'active' : ''}`} aria-pressed={activeModule === 'passport'}
            onClick={() => openModule('passport')}>Component Passport</button>
          <button className={`nav-item ${activeModule === 'circuit' ? 'active' : ''}`} aria-pressed={activeModule === 'circuit'}
            onClick={() => openModule('circuit')}>Circuit Tutor</button>
          <button className={`nav-item ${activeModule === 'alternatives' ? 'active' : ''}`} aria-pressed={activeModule === 'alternatives'}
            onClick={() => openModule('alternatives')}>Component Alternatives</button>
          <button className={`nav-item ${activeModule === 'virtual-lab' ? 'active' : ''}`} aria-pressed={activeModule === 'virtual-lab'} onClick={() => openModule('virtual-lab')}>Virtual Lab</button>
        <button className={`nav-item ${activeModule === 'arduino-lab' ? 'active' : ''}`} aria-pressed={activeModule === 'arduino-lab'} onClick={() => openModule('arduino-lab')}>Arduino Lab</button>
          <button className={`nav-item ${activeModule === 'help' ? 'active' : ''}`} aria-pressed={activeModule === 'help'} onClick={() => openModule('help')}>Help</button>
        </nav>
        <div className="eb-account">
        <div className="api-status" role="status" aria-live="polite" style={{
          color: checkingApi ? '#fbbf24' : apiOnline ? '#4ade80' : '#f87171',
          fontSize: '12px'
        }}>
          {checkingApi ? 'Connecting' : apiOnline ? 'API Online' : 'API Offline'}
        </div>
        {import.meta.env.PROD && <a className="eb-logout" href="/logout">Logout</a>}
        </div>
      </header>
      <main className="workspace" id="main-content">
        <div hidden={activeModule !== 'journey'}><Suspense fallback={<ModuleLoading />}><LearningJourney open={openModule} compareOriginal={compareOriginal}/></Suspense></div>
        <div hidden={activeModule !== 'finder'}><ComponentFinder /></div>
        <div hidden={activeModule !== 'datasheet'}>
          {opened.has('datasheet') && <Suspense fallback={<ModuleLoading />}><DatasheetDecoder /></Suspense>}
        </div>
        <div hidden={activeModule !== 'passport'}>
          {opened.has('passport') && <Suspense fallback={<ModuleLoading />}><ComponentPassport /></Suspense>}
        </div>
        <div hidden={activeModule !== 'circuit'}>
          {opened.has('circuit') && <Suspense fallback={<ModuleLoading />}><CircuitTutor lab={lab} setLab={setLab} /></Suspense>}
        </div>
        <div hidden={activeModule !== 'alternatives'}>
          {opened.has('alternatives') && <Suspense fallback={<ModuleLoading />}><ComponentAlternatives key={comparison.revision} initialOriginal={comparison.original} /></Suspense>}
        </div>
        <div hidden={activeModule !== 'virtual-lab'}>{opened.has('virtual-lab') && <Suspense fallback={<ModuleLoading />}><VirtualLab active={activeModule === 'virtual-lab'} /></Suspense>}</div>
      <div hidden={activeModule !== 'arduino-lab'}>{opened.has('arduino-lab') && <Suspense fallback={<ModuleLoading />}><ArduinoLab active={activeModule === 'arduino-lab'} /></Suspense>}</div>
        <div hidden={activeModule !== 'help'}>{opened.has('help') && <Suspense fallback={<ModuleLoading />}><HelpCenter open={openModule} /></Suspense>}</div>
      </main>
      <footer className="footer">
        <span>ElectroBridge &copy; 2026</span>
        <span>V2 Development &middot; Schematic preview</span>
      </footer>
    </div>
  )
}
