"""Read-only Passport identity context. Never import ratings into the solver."""
import logging
from circuit_models import CircuitTutorRequest

logger = logging.getLogger(__name__)
CATEGORIES = {
    'resistor': {'resistor', 'fixed resistor'},
    'led': {'led', 'light emitting diode', 'light-emitting diode'},
    'diode': {'diode', 'rectifier diode', 'rectifier'},
    'capacitor': {'capacitor', 'ceramic capacitor', 'electrolytic capacitor'},
    'inductor': {'inductor'},
}

def compatible(component_type, category):
    return isinstance(category, str) and category.strip().casefold() in CATEGORIES.get(component_type, set())

def resolve_passports(request: CircuitTutorRequest, lookup=None):
    """Return bounded identity context and generic notices, never raw evidence or IDs."""
    items, notices = [], []
    if not request.include_passport_context:
        return items, notices
    for component in request.circuit.components:
        if not component.passport_id:
            continue
        if len(items) >= 10:
            notices.append('Passport context limited to 10 linked components.')
            break
        try:
            if lookup is None:
                from passport_manager import get_passport
                lookup = get_passport
            p = lookup(component.passport_id)
        except Exception as exc:
            logger.warning('Passport lookup failed: %s', type(exc).__name__)
            notices.append('A linked Passport could not be retrieved.')
            continue
        if not isinstance(p, dict) or not compatible(component.type.value, p.get('category')):
            notices.append('A linked Passport is missing or has an incompatible category.')
            continue
        part = p.get('part_number')
        if not isinstance(part, str) or not part.strip() or not component.part_number or part.strip().casefold() != component.part_number.strip().casefold():
            notices.append('A linked Passport part number does not match the circuit component.')
            continue
        manufacturer = p.get('manufacturer')
        items.append(dict(component_id=component.id, part_number=part[:200], manufacturer=manufacturer[:200] if isinstance(manufacturer,str) else None, category=p['category'][:100], verification_status='unverified', parameter_policy='Solver parameters are user-entered; Passport identity is not independently verified.'))
    return items, list(dict.fromkeys(notices))
