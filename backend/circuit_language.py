"""Conservative English-output gate. Never use user language to select output language.

Language identification is probabilistic, not proof. Ambiguous or unavailable
checks fail closed to the curated English offline lesson. No remote calls.
"""
import re
import unicodedata
from functools import lru_cache

# Mathematical Greek letters and SI unit symbols are not natural-language text.
_MATH_LETTERS = set('αβγδεζηθικλμνξοπρστυφχψωΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩµΩ')
# Small curated set for short English labels/technical expressions, where
# statistical language identification is especially unreliable.
_SHORT_WORDS = set('a an the and or of to from in on at by for with is are be was were '
    'apply use used supplied result results example explanation circuit series parallel '
    'symbolically current voltage power resistance resistor led diode source dc ac '
    'kcl kvl ohm law node ground branch model assumptions assumed rating units '
    'calculate check identify determine define compare no not yes high low '
    'higher lower same maximum minimum forward reverse ideal step solution '
    'given values answer warning cautions summary compute calculate through across '
    'signed terminal order passive sign convention r v i p d '
    'circuit overview derivation interpretation interpret substitution '
    'meaning variable variables definitions voltage drop drops loop closed loops '
    'resistor current magnitude divide division multiply multiplication equals equal '
    'balance energy supplied absorbed dissipated dissipation formula equation '
    'calculate calculated computed output input actual expected reference '
    'ohms ampere amperes milliamp milliamps watt watts volt volts '
    'above below limits limit safety condition conditions fixed conducting conduction '
    'useful next final conclusion explanation question questions answer answers '
    'modeling modelling approximation idealized idealised consistent sum '
    'apply applying step steps rearrange rearranging substitute substituting '
    'check checking define defining given identify identifying max min'.split())
# Common Vietnamese phrases without diacritics, even in otherwise English text.
_VI = re.compile(r'\b(?:dien ap|dong dien|dien tro|mach dien|mach gom|ket qua|mo phong|'
                 r'giai thich|tinh toan|nguon dien|dinh luat|linh kien|gia tri|'
                 r'ky thuat|khong the|tai sao|nhu the nao|duoc tinh|tieng viet)\b', re.I)
_WORD = re.compile(r"[A-Za-z]+(?:'[A-Za-z]+)?")


def _prose(text: str) -> str:
    # Remove LaTeX command names, not their arguments: text inside \\text{...}
    # remains subject to the language gate. Remove single-letter math variables.
    text = re.sub(r'\\[A-Za-z]+', ' ', text)
    text = re.sub(r'\b[A-Za-z]+\d+\b', ' ', text)
    text = re.sub(r'\b(?:mA|mV|mW|kHz|MHz|kOhm|mAh|uA|uF)\b', ' ', text)
    return ' '.join(w for w in _WORD.findall(text) if len(w)>1 or w.lower() in {'a','i'})


@lru_cache(maxsize=512)
def _detected_english(text: str) -> bool:
    from langdetect import DetectorFactory, detect_langs
    DetectorFactory.seed = 0
    ranked = detect_langs(text)
    return bool(ranked and ranked[0].lang == 'en' and ranked[0].prob >= 0.80)


def english_status(explanation) -> str | None:
    """None = accepted; otherwise machine-readable reason (no raw output logged)."""
    fields = [explanation.summary, *explanation.steps, *explanation.cautions,
              *explanation.follow_up_questions]
    for raw in fields:
        text = unicodedata.normalize('NFC', raw)
        if any(ch.isalpha() and not ch.isascii() and ch not in _MATH_LETTERS for ch in text):
            return 'non_english_ai_response'
        if re.search(r'[α-ωΑ-Ω]{3,}', text) or _VI.search(text):
            return 'non_english_ai_response'
        # Check each sentence/paragraph as well as the complete field. This
        # helps catch a mixed-language answer instead of just its majority.
        chunks = [text, *re.split(r'\n+|(?<=[.!?])\s+', text)]
        for chunk in dict.fromkeys(chunks):
            prose = _prose(chunk)
            words = prose.lower().split()
            if not words or all(w in _SHORT_WORDS for w in words):
                continue
            try:
                if not _detected_english(prose):
                    return 'non_english_ai_response'
            except Exception:
                # Missing library, uncertain result, or classifier failure:
                # never publish a response we could not check.
                return 'language_check_unavailable'
    return None
