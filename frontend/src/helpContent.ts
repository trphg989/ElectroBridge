import type { Lab, Module } from './LearningJourney'

export type HelpTopic = {
  id: string
  title: string
  group: 'Start here' | 'Components' | 'Circuit simulation' | 'Arduino & debugging'
  overview: string
  steps: string[]
  results: string[]
  notes: string[]
  target?: { module: Module; lab?: Lab; label: string }
}

export const helpTopics: HelpTopic[] = [
  {
    id: 'getting-started', title: 'Getting Started', group: 'Start here',
    overview: 'ElectroBridge connects component research, circuit physics, schematic simulation and Arduino development in one browser workspace.',
    steps: [
      'Start in Learning Journey for a suggested sequence, or choose a tool directly from the navigation bar.',
      'To identify a physical part, use Component Finder, then check the manufacturer datasheet in Datasheet Decoder.',
      'For a first experiment, open Circuit Tutor, select a DC circuit template and run the simulation. Use Virtual Lab when you want to draw your own circuit.',
      'For programming, open Arduino Lab, select Blink example and press Run / Resume. No physical Arduino is required.'
    ],
    results: ['Solver results describe a mathematical model; AI explanations help interpret evidence but are not measurements.', 'The API status at the top indicates backend connectivity, not the availability of every AI or compiler feature.'],
    notes: ['Start with low-voltage educational circuits. Verify ratings, pinouts and safety independently before building real hardware.', 'Guest Passports are stored in this browser; shared records and some AI usage are restricted. Help itself does not require an AI request.'],
    target: {module: 'journey', label: 'Open Learning Journey'}
  },
  {
    id: 'journey', title: 'Learning Journey', group: 'Start here',
    overview: 'A guided checklist connecting component identification, datasheet research, simulation, fault diagnosis and replacement screening.',
    steps: ['Use Start with a component or Explore Fault Lab to begin.', 'If available, search saved Passports by part number and select a record to review its identity.', 'Follow the checklist, open each tool and manually mark completed steps. Explore AC Lab and Signal Lab for additional physics.'],
    results: ['The progress bar counts manually completed steps. Passport verification status and source count describe the selected evidence record.'],
    notes: ['Checklist progress is session-only. A selected Passport does not automatically transfer verified ratings to a circuit or certify compatibility.'],
    target: {module: 'journey', label: 'Open Learning Journey'}
  },
  {
    id: 'finder', title: 'Component Finder', group: 'Components',
    overview: 'Identify a possible electronic component from a part number, description or image, and obtain technical context for further research.',
    steps: ['Enter a component marking or description, such as NE555 or 1N4007. Alternatively, upload or capture a clear image of the part.', 'Choose Identify Component. Review the suggested identity, package, manufacturer and available specifications.', 'Compare the marking and pinout with the manufacturer datasheet. Save relevant evidence to a Passport.'],
    results: ['An identification is a candidate, not proof of a part’s identity. Technical descriptions and source references are starting points for verification.'],
    notes: ['Similar-looking components can have different functions, pinouts and ratings. Do not rely on a photo alone. Remove private information from uploaded images.'],
    target: {module: 'finder', label: 'Open Component Finder'}
  },
  {
    id: 'datasheet', title: 'Datasheet Decoder', group: 'Components',
    overview: 'Extract and explain component specifications, pin information, working principles and engineering warnings from a PDF document.',
    steps: ['Choose a manufacturer PDF (up to 10 MB) or drag it into Upload document.', 'Optionally enter the exact target part number, especially for documents covering several variants.', 'Select Analyze Datasheet. Review the context map, technical specifications and pin information.', 'Open the original PDF and inspect the relevant source pages. Review the engineering consistency report before saving evidence.'],
    results: ['Parameter values may depend on temperature, voltage, current and test conditions. Absolute maximum ratings are not recommended operating conditions.', 'Source evidence and consistency warnings help distinguish supported claims from uncertain or missing information.'],
    notes: ['PDF extraction and AI interpretation may be incomplete or incorrect. Verify the exact variant, units, package and source text.'],
    target: {module: 'datasheet', label: 'Open Datasheet Decoder'}
  },
  {
    id: 'passport', title: 'Component Passport', group: 'Components',
    overview: 'A component evidence library for organizing identities, specifications, source documents and verification status.',
    steps: ['Open Component Passport and search the library by component name or part number.', 'Select an existing record to inspect its identity, technical intelligence and data provenance.', 'Create or edit a record, or save results from Component Finder or Datasheet Decoder.', 'Review the source documents and verification status before reusing a component record.'],
    results: ['Source count, verification status and provenance indicate the evidence associated with a record, not an independent laboratory certification.'],
    notes: ['Guest Passports are separate from the shared library and persist only in the current browser profile. Export important records before clearing site data. Guest storage is limited to 40 records, 8 sources per record and 2 MB total. A saved record does not automatically validate an electrical model or copy ratings into simulation.'],
    target: {module: 'passport', label: 'Open Component Passport'}
  },
  {
    id: 'alternatives', title: 'Component Alternatives', group: 'Components',
    overview: 'Conservatively screen an original component against a possible replacement using entered manufacturer datasheet information.',
    steps: ['Select the correct component family.', 'Enter both part identities, exact package or footprint, pin mapping, polarity and datasheet references. You can import identity from a Passport if available.', 'Fill in comparable family-specific ratings using the displayed units. Leave unknown values unknown instead of guessing.', 'Confirm that both datasheets and comparable test conditions have been checked, then select Compare components.'],
    results: ['Mismatch means at least one entered check fails. Insufficient evidence means more information is needed. A candidate passing the entered checks still requires engineering review.'],
    notes: ['Changing family resets the comparison. Imported Passport identity does not populate verified ratings. Thermal behavior, physical fit and application-specific limits require independent checks.'],
    target: {module: 'alternatives', label: 'Open Component Alternatives'}
  },
  {
    id: 'dc-rc', title: 'Circuit Tutor: DC & RC', group: 'Circuit simulation',
    overview: 'Explore ideal DC circuits and capacitor transients using deterministic physics, parameter editing, graphs and optional AI explanations.',
    steps: ['Select DC & RC Lab and choose a Circuit template. Edit component parameters in the indicated units.', 'Select Run simulation and review the schematic, node voltages and branch results. Try changing a resistor and comparing the new current.', 'For the RC charging template, choose a charging, discharging or voltage-step experiment. Enter source voltage, initial capacitor voltage, resistance and capacitance; select Run RC simulation.', 'Use playback and the time cursor to inspect the transient. For DC questions, use the graph controls or AI Tutor with a specific question and learning mode.'],
    results: ['Voltage is a potential difference; current and power depend on the chosen sign convention. Review the solver assumptions.', 'The RC time constant is resistance multiplied by capacitance (seconds when using ohms and farads). The cursor shows the modeled state at the selected time.'],
    notes: ['AI Tutor explanations are unverified; the numerical simulation is separate. Optional Passport context shares identity information, not verified ratings. Guest-local Passports can be viewed for manual parameter entry but cannot be linked to server-side AI context.'],
    target: {module: 'circuit', lab: 'dc-rc', label: 'Open DC & RC Lab'}
  },
  {
    id: 'ac', title: 'Circuit Tutor: AC Lab', group: 'Circuit simulation',
    overview: 'Investigate sinusoidal steady-state behavior, impedance, phase and frequency dependence in supported AC circuit topologies.',
    steps: ['Select AC Lab and choose a circuit topology.', 'Enter the source and component parameters in the displayed units; select Run AC simulation.', 'Inspect voltage and current waveforms, component phasors and frequency-response information where available. Move the time cursor or adjust displayed cycles.'],
    results: ['A phasor represents magnitude and phase relative to the source reference. Compare phase differences, impedance and waveform values using the displayed units.', 'Frequency response describes how the modeled circuit behaves as frequency changes.'],
    notes: ['The AC Lab uses supported ideal circuit models and steady-state assumptions. It is not a general arbitrary-circuit SPICE simulator.'],
    target: {module: 'circuit', lab: 'ac', label: 'Open AC Lab'}
  },
  {
    id: 'signal', title: 'Circuit Tutor: Signal Lab', group: 'Circuit simulation',
    overview: 'Analyze generated signals in the time and frequency domains, including sine, square, triangle, sawtooth and PWM waveforms.',
    steps: ['Choose Signal Lab, select a waveform and enter its configuration.', 'Select the number of Fourier harmonics and Run signal analysis.', 'Switch between Oscilloscope, Fourier reconstruction and FFT spectrum. Use the cursor to read values and compare how the spectrum changes with waveform or duty cycle.'],
    results: ['Oscilloscope shows amplitude over time. Fourier reconstruction approximates a periodic waveform with harmonics; FFT spectrum shows sampled frequency content.', 'Finite sampling, harmonic truncation and the selected display range affect the result.'],
    notes: ['Signals are generated mathematical examples, not measurements from physical instruments. Review model assumptions and sampling limits.'],
    target: {module: 'circuit', lab: 'signal', label: 'Open Signal Lab'}
  },
  {
    id: 'fault', title: 'Circuit Tutor: Fault Lab', group: 'Circuit simulation',
    overview: 'Learn fault diagnosis by comparing a healthy circuit, an injected fault and a restored model.',
    steps: ['Open Fault Lab and choose a preset Experiment. Adjust the injected value if the preset permits it.', 'Select Inject fault & simulate. Switch between Healthy, Faulty and Repaired views.', 'Read the before/after comparison and diagnosis, then select View restored simulation to inspect repair verification.'],
    results: ['Changes in voltage, current or operating state provide evidence about the preset fault. Repair verification compares the modeled restoration with the baseline.'],
    notes: ['Scenarios are preset educational faults, not automatic diagnosis of arbitrary physical circuit failures. A restored model is not proof of a safe hardware repair.'],
    target: {module: 'circuit', lab: 'fault', label: 'Open Fault Lab'}
  },
  {
    id: 'virtual-lab', title: 'Virtual Electronics Lab', group: 'Circuit simulation',
    overview: 'Build a schematic with supported component models, connect terminals and select an appropriate simulation engine.',
    steps: ['Search Component library and click a model to place it. Use Select / Move to drag or select a component. Edit its value in Inspector.', 'Select Draw wire, click the first terminal, optionally click empty canvas to add bends, then click the destination terminal. Use Add junction to branch into a wire; crossings alone do not connect.', 'Include a ground reference for electrical analysis. Select Automatic or a compatible engine: Live DC, SPICE, Digital Logic or Arduino MCU.', 'Run or configure the selected engine. Review Instant Circuit Warnings and Results. Use Export JSON for a portable design backup or Export Project + Code for a combined project.'],
    results: ['DC results include signed component voltage/current, power and node voltages. Negative power means supplied power; some wire currents cannot be uniquely inferred.', 'Digital Logic reports modeled logic states; Arduino MCU uses sampled firmware-driven behavior. Model-only symbols may not be supported by the selected engine.'],
    notes: ['Save and export before replacing a design with New or Load / Import. Check the engine-specific model notes. Never interpret an educational simulation as hardware safety certification.'],
    target: {module: 'virtual-lab', label: 'Open Virtual Lab'}
  },
  {
    id: 'spice', title: 'Virtual Lab: SPICE & Instruments', group: 'Circuit simulation',
    overview: 'Run supported circuit models through the SPICE backend for operating-point, transient, AC sweep or DC sweep analysis.',
    steps: ['Build a compatible grounded schematic in Virtual Lab and select SPICE as the engine. Select Configure SPICE.', 'In SPICE Analysis choose DC operating point, Transient, AC sweep or DC sweep / I-V. Enter the required duration, frequency or voltage sweep settings.', 'Select Run SPICE. Examine simulation results, virtual instruments and Semiconductor Inspector where supported. Use Refresh status if the engine is unavailable.'],
    results: ['Operating point is the modeled DC equilibrium; transient is time-domain behavior; AC sweep is frequency response; DC sweep varies an independent source.', 'Solver convergence errors, unavailable measurements and component-model warnings should be investigated, not treated as zero measurements.'],
    notes: ['SPICE requires the available backend and compatible models. Fixed educational semiconductor models do not reproduce every manufacturer-specific characteristic.'],
    target: {module: 'virtual-lab', label: 'Open Virtual Lab'}
  },
  {
    id: 'inspector', title: 'AI Engineering Inspector', group: 'Circuit simulation',
    overview: 'Review local rule-based electrical findings in Virtual Lab and optionally request an AI explanation of the available evidence.',
    steps: ['Build or import your schematic. Review Instant Circuit Warnings and open Results.', 'Find AI Engineering Inspector and select Inspect circuit. Filter findings by Errors, Warnings or Observations.', 'Read the evidence and suggested repair; use Select component when available. Correct the design manually and re-run the appropriate simulation.', 'Optionally select Explain with Gemini or Export inspection JSON.'],
    results: ['Critical findings highlight potentially serious design issues, such as a direct LED connection. Counts and rule-based findings describe implemented checks; AI adds interpretation, not a new physical measurement.'],
    notes: ['No issues detected is not a certification. Gemini receives circuit labels, connectivity and the local report on request. Verify suggested changes independently.'],
    target: {module: 'virtual-lab', label: 'Open Virtual Lab'}
  },
  {
    id: 'arduino', title: 'Arduino Lab', group: 'Arduino & debugging',
    overview: 'Run Arduino Uno R3 firmware on a standalone ATmega328P simulation. Observe GPIO, analog inputs, PWM and serial output without a physical board.',
    steps: ['For a first run, select Blink example and press Run / Resume in Simulation controls. Observe the L / D13 indicator.', 'To use source code, select a C++ example or import an .ino file in Arduino C++ Sketch. Edit the sketch and select Compile or Compile & Run when the compiler is available.', 'Alternatively, import an Intel HEX file or paste supported firmware into Firmware and select Load HEX. Load shared firmware explicitly if you compiled in the other lab.', 'Use Pause to hold the current execution state, Reset to restart the loaded firmware in ready state, or Stop to reset and stop. Use Run / Resume to execute again.', 'Inspect GPIO modes and drive inputs, change analog sensor values, choose supported PWM pins and view Serial Monitor while firmware runs.'],
    results: ['Compile success means the source produced firmware, not that the program behaves correctly. The UNO indicator and pin table show simulated logic states.', 'The analog monitor distinguishes configured input voltage, expected ADC at a 5 V reference and the last completed firmware conversion. PWM and serial values come from simulated firmware activity.', 'Simulated time, cycles and program counter measure emulated execution, not real elapsed time.'],
    notes: ['Browser compilation uses the PCBKit core-only C++ toolchain when enabled. Declare functions before use; full Arduino IDE preprocessing and arbitrary external libraries are not assured.', 'Source edits invalidate shared firmware. Compilation does not upload to hardware. Standalone Arduino Lab does not electrically couple its GPIO to a Virtual Lab schematic.'],
    target: {module: 'arduino-lab', label: 'Open Arduino Lab'}
  },
  {
    id: 'arduino-bridge', title: 'Virtual Lab: Arduino Circuit Bridge', group: 'Arduino & debugging',
    overview: 'Experiment with a supported Arduino Uno schematic driven by sampled GPIO, ADC and PWM firmware behavior.',
    steps: ['Place an Arduino Uno and compatible circuit components in Virtual Lab. Connect terminals and a shared ground reference. Check pin mapping in Inspector.', 'Select Arduino MCU and Configure Arduino. Open Results and locate Arduino circuit bridge.', 'Use Native Blink or compile and explicitly load the intended firmware in the shared sketch workflow. Select Run GPIO bridge or Step 31.25 ms.', 'Inspect sampled GPIO, completed ADC conversions, PWM averages and the circuit operating point. If electrical protection stops execution, review and correct the reported issue before resetting firmware.'],
    results: ['Sampled circuit states depend on the loaded firmware and wiring. PWM phase-weighted averages and RC transient steps are model-specific interpretations.'],
    notes: ['Experimental coupling is limited to supported components and sampled behavior. Changing wiring or component models may reset the bridge. Never bypass electrical protection.'],
    target: {module: 'virtual-lab', label: 'Open Virtual Lab'}
  },
  {
    id: 'copilot', title: 'AI Engineering Copilot', group: 'Arduino & debugging',
    overview: 'Diagnose Arduino source problems and, where available, circuit evidence; distinguish software issues from hardware issues and suggest repairs.',
    steps: ['Pause execution and compile your current sketch to capture relevant diagnostics. Open AI Engineering Copilot below Arduino C++ Sketch.', 'Describe the issue in the question field. Use Local diagnostic checklist or explicitly allow sending the sketch, diagnostics, question and available circuit snapshot to Gemini; then select Analyze with Gemini.', 'Review the captured evidence, findings and proposed source changes. If your sketch or circuit changed, re-analyze before using the result.', 'Select Verify AI Fix to compile-check a candidate when available. After reviewing the changes, apply the fix explicitly, then compile and test its simulation behavior. Undo AI fix is available while its tracked edit remains current.'],
    results: ['The report distinguishes observed evidence from recommendations and identifies whether Gemini or an offline checklist provided the response.', 'Compile verified means the proposed source compiled with the chosen compiler; it does not verify wiring, electrical safety or intended behavior.'],
    notes: ['Remove secrets before consenting to Gemini or exporting a report. Verification may fail or be unavailable. Never apply a suggestion blindly; hardware-only problems may not have a code repair.'],
    target: {module: 'arduino-lab', label: 'Open Arduino Lab'}
  },
  {
    id: 'faq', title: 'Troubleshooting & FAQ', group: 'Start here',
    overview: 'Common checks when an analysis, simulation or compiler does not behave as expected.',
    steps: ['API Offline: wait for the hosted service to become available and retry. Check the connection; Help remains readable without an AI request.', 'Compile disabled: check whether the browser compiler is enabled, whether compilation is already in progress, and whether the simulator is running. Pause when necessary. A bundled Blink example or compatible HEX can still be used without source compilation.', 'No blinking LED: confirm the correct firmware is loaded, press Run / Resume and inspect D13. In Virtual Lab, also verify the physical terminal mapping and ground.', 'Circuit solver failure: check the ground reference, terminal connections, component models and values, and whether the chosen engine supports the analysis.', 'AI unavailable: retry later or use available local explanations/checks. Review any fallback reason shown in the tool.'],
    results: ['Separate compiler errors, simulator state, unavailable services and electrical findings before changing the design.'],
    notes: ['Guest limits and deployment settings can affect available functions. Do not share API keys, passwords or private source code in the help workflow.']
  }
]

export function filterHelpTopics(query: string): HelpTopic[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return helpTopics.filter(topic => {
    const content = [topic.title, topic.group, topic.overview, ...topic.steps, ...topic.results, ...topic.notes].join(' ').toLowerCase()
    return words.every(word => content.includes(word))
  })
}
