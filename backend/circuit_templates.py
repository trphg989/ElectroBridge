"""Educational templates. Ratings and LED forward voltage are illustrative."""
from circuit_models import CircuitDefinition


def _component(id, type, a, b, **parameters):
    return dict(id=id, type=type, terminals=[a, b], parameters=parameters)


def _circuit(name, description, nodes, components):
    return CircuitDefinition.model_validate(dict(
        name=name, description=description,
        nodes=[dict(id=n, is_ground=(n == 'GND')) for n in nodes],
        components=components,
    ))


def create_ohms_law_circuit():
    return _circuit("Ohm's Law Circuit", '5 V across 1 kΩ.', ['GND', 'N1'], [
        _component('V1', 'dc_source', 'N1', 'GND', voltage=5),
        _component('R1', 'resistor', 'N1', 'GND', resistance=1000, max_power=0.25),
    ])


def create_led_circuit():
    return _circuit('LED Series Circuit', 'Assumed LED forward voltage 2 V; illustrative 20 mA rating.', ['GND', 'N1', 'N2'], [
        _component('V1', 'dc_source', 'N1', 'GND', voltage=5),
        _component('R1', 'resistor', 'N1', 'N2', resistance=220, max_power=0.25),
        _component('D1', 'led', 'N2', 'GND', forward_voltage=2, max_current=0.02),
    ])


def create_voltage_divider_circuit():
    return _circuit('Voltage Divider', 'Unloaded equal-resistor divider.', ['GND', 'N1', 'OUT'], [
        _component('V1', 'dc_source', 'N1', 'GND', voltage=10),
        _component('R1', 'resistor', 'N1', 'OUT', resistance=1000),
        _component('R2', 'resistor', 'OUT', 'GND', resistance=1000),
    ])


def create_parallel_resistor_circuit():
    return _circuit('Parallel Resistors', 'Two resistors across a 6 V source.', ['GND', 'N1'], [
        _component('V1', 'dc_source', 'N1', 'GND', voltage=6),
        _component('R1', 'resistor', 'N1', 'GND', resistance=1000),
        _component('R2', 'resistor', 'N1', 'GND', resistance=2000),
    ])


def create_rc_circuit():
    circuit = _circuit('RC Charging Circuit', 'Transient example; no transient solver yet.', ['GND', 'N1', 'OUT'], [
        _component('V1', 'dc_source', 'N1', 'GND', voltage=5),
        _component('R1', 'resistor', 'N1', 'OUT', resistance=1000),
        _component('C1', 'capacitor', 'OUT', 'GND', capacitance=100e-6),
    ])
    return CircuitDefinition.model_validate({**circuit.model_dump(), 'analysis_type': 'transient'})


TEMPLATES = {
    'ohms_law': create_ohms_law_circuit,
    'led_series': create_led_circuit,
    'voltage_divider': create_voltage_divider_circuit,
    'parallel_resistors': create_parallel_resistor_circuit,
    'rc_charging': create_rc_circuit,
}


def get_template(template_id: str) -> CircuitDefinition:
    return TEMPLATES[template_id]()


def list_templates() -> list[dict]:
    return [dict(id=key, name=c.name, description=c.description,
                 analysis_type=c.analysis_type.value)
            for key, factory in TEMPLATES.items() for c in [factory()]]
