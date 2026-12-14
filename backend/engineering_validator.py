
import re
import unicodedata


# ==========================================
# ELECTROBRIDGE
# ENGINEERING CONSISTENCY ENGINE V0.1
# ==========================================


def normalize_text(text: str):

    text = unicodedata.normalize(
        "NFKC", text or ""
    )

    text = text.replace("\u00ad", "")

    text = re.sub(
        r"\s+", " ", text
    )

    return text.strip().casefold()


# ==========================================
# PART NUMBER VALIDATION
# ==========================================

def part_number_exists(
    part_number: str | None,
    document_text: str
):

    if not part_number:
        return False

    pattern = (
        r"(?<![a-zA-Z0-9_-])"
        + re.escape(part_number.strip())
        + r"(?![a-zA-Z0-9_-])"
    )

    return bool(
        re.search(
            pattern,
            document_text,
            re.IGNORECASE
        )
    )


# ==========================================
# SOURCE QUOTE VALIDATION
# ==========================================

def check_source(
    source_page: int,
    source_quote: str,
    pages: list
):

    if source_page < 1 or source_page > len(pages):
        return "invalid_page"

    quote = normalize_text(source_quote)

    if not quote:
        return "quote_missing"

    original_text = normalize_text(
        pages[source_page - 1]["text"]
    )

    if quote in original_text:
        return "quote_matched"

    return "quote_not_matched"


# ==========================================
# ENGINEERING CONSISTENCY VALIDATION
# ==========================================

def validate_engineering_data(
    result: dict,
    document: dict,
    target_component: str = ""
):

    issues = []

    full_text = document["full_text"]
    pages = document["pages"]

    def add_issue(
        code,
        severity,
        message,
        field
    ):

        issues.append({
            "code": code,
            "severity": severity,
            "message": message,
            "field": field
        })

    # --------------------------------------
    # 1. COMPONENT IDENTITY
    # --------------------------------------

    part_number = result.get("part_number")

    identity_matched = part_number_exists(
        part_number,
        full_text
    )

    if part_number and not identity_matched:

        add_issue(
            "PART_NUMBER_NOT_FOUND",
            "high",
            "The identified part number was not "
            "found as an exact token in the source.",
            "part_number"
        )

    # --------------------------------------
    # 2. TARGET COMPONENT CHECK
    # --------------------------------------

    target_matched = None

    if target_component:

        target_matched = part_number_exists(
            target_component,
            full_text
        )

        if not target_matched:

            add_issue(
                "TARGET_NOT_FOUND",
                "high",
                "The requested component was not "
                "found as an exact token in the document.",
                "target_component"
            )

        if (
            part_number
            and normalize_text(part_number)
            != normalize_text(target_component)
        ):

            add_issue(
                "TARGET_MISMATCH",
                "high",
                "The identified part number differs "
                "from the requested component.",
                "part_number"
            )

    # --------------------------------------
    # 3. DOCUMENT TYPE CHECK
    # --------------------------------------

    document_type = result.get(
        "document_type", "unknown"
    )

    if document_type != "datasheet":

        add_issue(
            "NON_DATASHEET_DOCUMENT",
            "medium",
            "This document is not a dedicated "
            "component datasheet. Technical data "
            "may have limited coverage.",
            "document_type"
        )

    # --------------------------------------
    # 4. SPECIFICATION VALIDATION
    # --------------------------------------

    for index, specification in enumerate(
        result.get("specifications", [])
    ):

        field = f"specifications[{index}]"

        status = check_source(
            specification["source_page"],
            specification["source_quote"],
            pages
        )

        specification["source_status"] = status

        if status != "quote_matched":

            add_issue(
                "SPECIFICATION_SOURCE_UNMATCHED",
                "high",
                "The specification quotation could "
                "not be matched to the source page.",
                field
            )

        # Check whether the numeric tokens in
        # the claimed value appear in the quote.

        value_numbers = re.findall(
            r"\d+(?:\.\d+)?",
            normalize_text(
                specification["value"]
            )
        )

        quote_numbers = re.findall(
            r"\d+(?:\.\d+)?",
            normalize_text(
                specification["source_quote"]
            )
        )

        if value_numbers and any(
            number not in quote_numbers
            for number in value_numbers
        ):

            add_issue(
                "VALUE_NOT_IN_QUOTE",
                "high",
                "At least one numeric value is "
                "missing from the quoted evidence.",
                field
            )

        # Check which component owns the value.

        owner = specification.get(
            "applies_to", ""
        )

        if (
            part_number
            and normalize_text(owner)
            != normalize_text(part_number)
        ):

            add_issue(
                "SPECIFICATION_SCOPE_MISMATCH",
                "high",
                "The specification may belong "
                "to a different component or board.",
                field
            )

        # Check maximum-rating language.

        rating_type = normalize_text(
            specification["rating_type"]
        )

        explanation = normalize_text(
            specification["explanation"]
        )

        if (
            "absolute maximum" in rating_type
            or rating_type == "maximum_unspecified"
        ):

            unsafe_phrases = [
                "safely applied",
                "safe to operate",
                "safe operating voltage",
                "safe operating current",
                "guaranteed safe"
            ]

            if any(
                phrase in explanation
                for phrase in unsafe_phrases
            ):

                add_issue(
                    "UNSAFE_RATING_INTERPRETATION",
                    "high",
                    "A maximum rating must not be "
                    "presented as a guaranteed safe "
                    "operating condition.",
                    field
                )

    # --------------------------------------
    # 5. PIN SOURCE VALIDATION
    # --------------------------------------

    for index, pin in enumerate(
        result.get("pins", [])
    ):

        status = check_source(
            pin["source_page"],
            pin["source_quote"],
            pages
        )

        pin["source_status"] = status

        if status != "quote_matched":

            add_issue(
                "PIN_SOURCE_UNMATCHED",
                "high",
                "The pin description could not "
                "be matched to the source page.",
                f"pins[{index}]"
            )

    # --------------------------------------
    # 6. MOSFET CONSISTENCY CHECK
    # --------------------------------------

    description = normalize_text(
        result.get("description", "")
        + " "
        + result.get("working_principle", "")
        + " "
        + result.get("summary", "")
    )

    pin_text = normalize_text(
        " ".join(
            pin.get("function", "")
            for pin in result.get("pins", [])
        )
    )

    integrated_mosfet_phrases = [
        "built-in mosfet",
        "integrated mosfet",
        "internal mosfet",
        "embedded mosfet"
    ]

    external_mosfet_phrases = [
        "external mosfet",
        "external power mosfet"
    ]

    has_integrated_claim = any(
        phrase in description
        for phrase in integrated_mosfet_phrases
    )

    has_external_claim = any(
        phrase in pin_text
        for phrase in external_mosfet_phrases
    )

    if has_integrated_claim and has_external_claim:

        add_issue(
            "MOSFET_ARCHITECTURE_CONFLICT",
            "high",
            "The description claims an integrated "
            "MOSFET while the pin information "
            "describes external MOSFET control. "
            "Review the actual device architecture.",
            "description"
        )

    # --------------------------------------
    # 7. ANALYSIS SCOPE CHECK
    # --------------------------------------

    component_role = result.get(
        "component_role", "unknown"
    )

    if component_role == "secondary":

        add_issue(
            "LIMITED_COMPONENT_COVERAGE",
            "medium",
            "The selected component is a secondary "
            "part in the document. A dedicated "
            "datasheet is recommended.",
            "component_role"
        )

    # --------------------------------------
    # 8. VALIDATION SUMMARY
    # --------------------------------------

    high_count = sum(
        issue["severity"] == "high"
        for issue in issues
    )

    medium_count = sum(
        issue["severity"] == "medium"
        for issue in issues
    )

    return {

        "identity_matched": identity_matched,

        "target_matched": target_matched,

        "issues": issues,

        "total_issues": len(issues),

        "high_severity_issues": high_count,

        "medium_severity_issues": medium_count,

        "status": (
            "conflicts_detected"
            if high_count > 0
            else "review_required"
            if issues
            else "no_rule_conflicts_detected"
        ),

        "validator_version": "0.1"
    }
