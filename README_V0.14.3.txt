ElectroBridge V0.14.3 - ADC & Sensors
Base: v0.14.2 (d22114f). Extract patch at repository root.
No new dependencies; uses AVRADC from existing avr8js 0.21.0.
Analog A0-A5: independent voltage sources, direct 0-5 V, potentiometer,
relative light (linear), ideal LM35 0-100 C (10 mV/C).
Firmware performs actual ADC conversions. Monitor distinguishes expected 5 V
ADC from last completed firmware sample, including sample reference voltage.
Analog settings survive load/reset/stop; completed readings are cleared.
Digital GPIO and analog sources are independent in this standalone preview;
no electrical contention, physical sensor calibration or circuit coupling.
AVCC and AREF fixed at 5 V; internal 1.1 V available through firmware.
Example: C++ ADC to PWM reads A0 and drives D9 with reading / 4.
Windows acceptance (from frontend):
  node --test tests/arduinoEngine.test.cjs
  node --test tests/arduinoSignals.test.cjs
  node --test tests/arduinoAnalog.test.cjs
  npm run build
Stop current sketch, select C++ ADC to PWM, Compile & Run.
Select A0 and potentiometer; at 0/25/50/75/100% expect ADC
0/256/512/768/1023 and D9 approx 0/25/50/75/100% duty.
Verify other channels by changing analogRead(A0) to analogRead(A1)...A5.
At LM35 25 C expect 0.250 V and ADC 51 with 5 V reference.
Test reset, old Blink/GPIO/PWM and Virtual Lab. No backend change.
Local author checks: 3 sensor-model unit tests and syntax transpilation passed.
Full AVR tests and build require installed npm dependencies; not run locally.
