ElectroBridge V0.14.0 - Arduino Simulation Engine (development candidate)
Base: V0.13.0 source + V0.13.1 patch; not independently compared with local tag 589ef2a.
Apply only the patch files to project root. Back up or use clean git checkout first.
In frontend: npm install --save-exact avr8js@0.21.0
Then: node --test tests/arduinoEngine.test.cjs
Then: npm run build
Then: npm run dev
No backend changes. AVR8js dependency must be installed locally; package.json and lock updated by npm, not included in patch.
Arduino Lab appears in top navigation. Select Blink, Run, observe D13 toggling; Pause freezes cycles, Resume continues, Reset and Stop clear cycles. Select Digital input example, Run, toggle external D2, observe D13. Import a valid ATmega328P Intel HEX; invalid checksum, missing EOF or out-of-range flash rejected. Avoid bootloader HEX; use compiled sketch-only HEX.
Two native machine-code examples, not Arduino C++ sketches. 16 MHz simulation clock; wall-clock speed is best effort. A0-A5 digital only. No ADC, UART, PWM UI, sketch compiler, electrical coupling or full-board emulation promised. Only D2 external input available. Leaving module suspends simulation while hidden.
Verification: 5 parser assertions passed using global TypeScript 5.8.3 and Node. npm registry unavailable in authoring environment; actual AVR8js tests and React build not run. Do not treat as accepted until local test passes.
