import { useState } from 'react'
import type { Lab, Module } from './LearningJourney'
import { filterHelpTopics } from './helpContent'
import './HelpCenter.css'

const groups = ['Start here', 'Components', 'Circuit simulation', 'Arduino & debugging'] as const

export default function HelpCenter({ open }: { open: (module: Module, lab?: Lab) => void }) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('getting-started')
  const matches = filterHelpTopics(query)
  const topic = matches.find(item => item.id === selected) ?? matches[0]

  return (
    <section className="eb-help" aria-labelledby="eb-help-title">
      <header className="eb-help-head">
        <h1 id="eb-help-title">Help &amp; Documentation</h1>
        <p>Understand each tool, its controls, results and technical limitations.</p>
      </header>
      <div className="eb-help-layout">
        <aside className="eb-help-sidebar">
          <label htmlFor="eb-help-search">Search guides</label>
          <input id="eb-help-search" type="search" placeholder="e.g. Arduino, SPICE, LED"
            value={query} onChange={event => setQuery(event.target.value)} />
          <p className="eb-help-count" role="status">{matches.length} {matches.length === 1 ? 'guide' : 'guides'} available</p>
          <nav aria-label="Help topics">
            {groups.map(group => {
              const entries = matches.filter(item => item.group === group)
              if (!entries.length) return null
              return <section key={group}>
                <h2>{group}</h2>
                {entries.map(item => <button key={item.id} type="button"
                  aria-current={topic?.id === item.id ? 'true' : undefined}
                  onClick={() => setSelected(item.id)}>{item.title}</button>)}
              </section>
            })}
          </nav>
        </aside>
        <article className="eb-help-article" aria-labelledby="eb-help-topic-title">
          {topic ? <>
            <header>
              <h2 id="eb-help-topic-title">{topic.title}</h2>
              <p>{topic.overview}</p>
            </header>
            <section><h3>How to use</h3><ol>{topic.steps.map(step => <li key={step}>{step}</li>)}</ol></section>
            <section><h3>Understanding the results</h3><ul>{topic.results.map(result => <li key={result}>{result}</li>)}</ul></section>
            <section className="eb-help-notes"><h3>Important notes</h3><ul>{topic.notes.map(note => <li key={note}>{note}</li>)}</ul></section>
            {topic.target && <button className="eb-help-open" type="button" onClick={() => {
              if (!topic.target) return
              open(topic.target.module, topic.target.lab)
              window.scrollTo({ top: 0 })
            }}>{topic.target.label} →</button>}
          </> : <>
            <h2 id="eb-help-topic-title">No matching guides</h2>
            <p>Try a shorter search or a tool name.</p>
            <button className="eb-help-open" type="button" onClick={() => setQuery('')}>Clear search</button>
          </>}
        </article>
      </div>
    </section>
  )
}
