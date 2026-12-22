import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {helpTopics, filterHelpTopics} from '../src/helpContent.ts'

test('all guides have unique IDs and complete explanatory sections', () => {
  assert.equal(new Set(helpTopics.map(t => t.id)).size, helpTopics.length)
  for (const topic of helpTopics) {
    assert.ok(topic.title && topic.overview && topic.steps.length && topic.results.length && topic.notes.length)
  }
})
test('all existing modules and Circuit Tutor labs have help destinations', () => {
  const modules = ['journey','finder','datasheet','passport','alternatives','circuit','virtual-lab','arduino-lab']
  assert.deepEqual(new Set(helpTopics.flatMap(t => t.target ? [t.target.module] : [])), new Set(modules))
  assert.deepEqual(new Set(helpTopics.flatMap(t => t.target?.lab ? [t.target.lab] : [])), new Set(['dc-rc','ac','signal','fault']))
})
test('search supports blank, case-insensitive multiword content and no results', () => {
  assert.equal(filterHelpTopics('  ').length, helpTopics.length)
  assert.ok(filterHelpTopics('ARDUINO PWM').some(t => t.id === 'arduino'))
  assert.ok(filterHelpTopics('SPICE sweep').some(t => t.id === 'spice'))
  assert.deepEqual(filterHelpTopics('zzzz_no_matching_topic_zzzz'), [])
})
test('Help uses the existing lazy module navigation', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
  assert.match(app, /lazy\(\(\) => import\('\.\/HelpCenter'\)\)/)
  assert.match(app, /openModule\('help'\)/)
  assert.match(app, /hidden=\{activeModule !== 'help'\}/)
  assert.match(app, /<HelpCenter open=\{openModule\}/)
})
test('standalone Arduino controls occur once above the sketch and monitors', () => {
  const lab = readFileSync(new URL('../src/ArduinoLab.tsx', import.meta.url), 'utf8')
  for (const label of ['Run / Resume','Pause','Reset','Stop']) {
    assert.equal(lab.split('>'+label+'</button>').length - 1, 1)
  }
  assert.ok(lab.indexOf('>Run / Resume</button>') < lab.indexOf('<ArduinoSketchEditor'))
  assert.match(lab, /disabled=\{compiling\|\|status==='running'\|\|status==='error'\|\|hex!==loaded\} onClick=\{run\}/)
})
