"""ElectroBridge circuit data contract v0.1.0. All quantities use SI units."""
from enum import Enum
from pydantic import BaseModel, ConfigDict, Field, model_validator

CIRCUIT_MODEL_VERSION = '0.1.0'

class ComponentType(str, Enum):
    DC_SOURCE = 'dc_source'
    RESISTOR = 'resistor'
    LED = 'led'
    DIODE = 'diode'
    CAPACITOR = 'capacitor'
    INDUCTOR = 'inductor'
    SWITCH = 'switch'
    GROUND = 'ground'
    WIRE = 'wire'

class AnalysisType(str, Enum):
    DC = 'dc'
    TRANSIENT = 'transient'
    AC = 'ac'

class CircuitBaseModel(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True, allow_inf_nan=False)

class CircuitNode(CircuitBaseModel):
    id: str = Field(min_length=1, max_length=80)
    label: str | None = Field(default=None, max_length=100)
    is_ground: bool = False

class ComponentParameters(CircuitBaseModel):
    voltage: float | None = None
    resistance: float | None = Field(default=None, gt=0)
    capacitance: float | None = Field(default=None, gt=0)
    inductance: float | None = Field(default=None, gt=0)
    forward_voltage: float | None = Field(default=None, ge=0)
    max_current: float | None = Field(default=None, gt=0)
    max_power: float | None = Field(default=None, gt=0)
    switch_closed: bool | None = None

_REQUIRED = {
    ComponentType.DC_SOURCE: 'voltage', ComponentType.RESISTOR: 'resistance',
    ComponentType.LED: 'forward_voltage', ComponentType.DIODE: 'forward_voltage',
    ComponentType.CAPACITOR: 'capacitance', ComponentType.INDUCTOR: 'inductance',
    ComponentType.SWITCH: 'switch_closed',
}

class CircuitComponent(CircuitBaseModel):
    id: str = Field(min_length=1, max_length=80)
    type: ComponentType
    label: str | None = Field(default=None, max_length=150)
    part_number: str | None = Field(default=None, max_length=200)
    passport_id: str | None = Field(default=None, min_length=1, max_length=100)
    # Terminal order determines voltage and current sign: first -> second.
    # For diode/LED: anode, cathode. For source: positive, negative.
    terminals: list[str] = Field(min_length=1, max_length=2)
    parameters: ComponentParameters = Field(default_factory=ComponentParameters)

    @model_validator(mode='after')
    def validate_component(self):
        expected = 1 if self.type == ComponentType.GROUND else 2
        if len(self.terminals) != expected:
            raise ValueError(f'{self.id} requires {expected} terminal(s).')
        if any(not t or len(t) > 80 for t in self.terminals):
            raise ValueError(f'{self.id} contains an invalid terminal node ID.')
        if len(set(self.terminals)) != len(self.terminals):
            raise ValueError(f'{self.id} connects both terminals to the same node.')
        required = _REQUIRED.get(self.type)
        if required and getattr(self.parameters, required) is None:
            raise ValueError(f'{self.id} requires parameter {required}.')
        return self

class CircuitDefinition(CircuitBaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str = Field(default='', max_length=3000)
    analysis_type: AnalysisType = AnalysisType.DC
    nodes: list[CircuitNode] = Field(min_length=2, max_length=100)
    components: list[CircuitComponent] = Field(min_length=1, max_length=100)

    @model_validator(mode='after')
    def validate_topology(self):
        ids = [n.id for n in self.nodes]
        if len(set(ids)) != len(ids):
            raise ValueError('Duplicate node IDs.')
        component_ids = [c.id for c in self.components]
        if len(set(component_ids)) != len(component_ids):
            raise ValueError('Duplicate component IDs.')
        grounds = [n.id for n in self.nodes if n.is_ground]
        if len(grounds) != 1:
            raise ValueError('Exactly one reference ground node is required.')
        known = set(ids)
        for c in self.components:
            for t in c.terminals:
                if t not in known:
                    raise ValueError(f'{c.id} references unknown node {t}.')
            if c.type == ComponentType.GROUND and c.terminals[0] != grounds[0]:
                raise ValueError(f'{c.id} must connect to reference ground.')
        # Solvability (floating nodes, shorts, unsupported models) belongs to solver.
        return self

class CircuitIssue(CircuitBaseModel):
    code: str
    severity: str
    message: str
    component_id: str | None = None

class ComponentSimulationResult(CircuitBaseModel):
    component_id: str
    voltage: float | None = None
    current: float | None = None
    power: float | None = None
    operating_state: str | None = None

class CircuitSimulationResult(CircuitBaseModel):
    success: bool
    circuit_name: str
    analysis_type: AnalysisType
    solver_name: str
    solver_version: str
    node_voltages: dict[str, float] = Field(default_factory=dict)
    component_results: list[ComponentSimulationResult] = Field(default_factory=list)
    issues: list[CircuitIssue] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    supported: bool = True

class CircuitTutorRequest(CircuitBaseModel):
    circuit: CircuitDefinition
    question: str = Field(default='Explain how this circuit works.', min_length=1, max_length=3000)
    beginner_mode: bool = True
    include_passport_context: bool = True
