ElectroBridge V0.14.2 - GPIO & PWM Simulation
Base: V0.14.1 source archive. No new dependencies, no backend changes.
Apply patch at project root. Keep backend 127.0.0.1:8002 and existing compiler configuration.
Frontend: node --test tests/arduinoSignals.test.cjs tests/arduinoEngine.test.cjs ; npm run build
Restart Vite if necessary, open Arduino Lab.
GPIO: select any D0-D13 or A0-A5 (digital only), drive LOW/HIGH or release. Released input defaults LOW, or HIGH with PORT pull-up; global PUD and analog floating behavior are not modeled. External drive on output is ignored, no contention simulation. Hold to GND is a momentary active-low switch. For pull-up example select D2 and Released, hold button: D2 LOW / D13 HIGH; release: D2 HIGH / D13 LOW. Drives persist across firmware reload/reset. Quick D2 checkbox sets explicit HIGH/LOW.
PWM: Stop, C++ PWM D9, Compile & Run. Select D9 trace. Expect about 490 Hz, 50% duty for analogWrite(9,128) with standard Uno core. Try 64, 192, 0, 255 by editing sketch and recompiling; endpoints are steady levels without a measurable frequency. Trace shows actual AVR port transitions and last complete rising-to-rising period, limited to 128 edges per pin; very slow or irregular signals may display a steady level or transient readings. LED brightness is a duty-based visual proxy, not physical light output. No circuit coupling or ADC. No guarantee of real-time speed.
Regression: native Blink, native Digital Input, C++ Compile & Run, pause/reset/stop, Virtual Lab. No need to reinstall Arduino CLI or npm packages.
Verification here: standalone signal tests 6/6 and syntax checks. AVR8js dependency not available in build environment; actual GPIO/PWM tests and React build pending Windows verification.
