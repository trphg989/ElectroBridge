
import os
import logging
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from google import genai
from google.genai import types
from pydantic import BaseModel

from image_processor import process_image
from gemini_retry import generate_with_retry


# ==========================================
# ELECTROBRIDGE - COMPONENT FINDER V0.3.1
# ==========================================

load_dotenv(Path(__file__).with_name(".env"))

client = genai.Client(
    api_key=os.getenv("GEMINI_API_KEY")
)

MODEL = "gemini-3.5-flash-lite"

logger = logging.getLogger(__name__)


# ==========================================
# COMPONENT DATA STRUCTURE
# ==========================================

class ComponentResult(BaseModel):
    identified: bool
    name: str
    category: str
    description: str
    working_principle: str
    terminals: list[str]
    applications: list[str]
    possible_candidates: list[str]
    warnings: list[str]

    # Advanced identification
    identification_level: Literal[
        "exact", "partial", "unknown"
    ]

    part_number: str | None
    visible_markings: list[str]
    visual_evidence: list[str]
    package: str | None
    needs_confirmation: bool


# ==========================================
# COMPONENT IDENTIFICATION ENGINE
# ==========================================

def identify_component(
    query="",
    image_bytes=None,
    mime_type=None
):

    prompt = """
    You are an expert electronics identification
    and education assistant for ElectroBridge.

    Your task is to accurately identify electronic
    components from text, images, or both.

    Follow these instructions carefully.
    Write all explanations, warnings and labels in English,
    regardless of the language of the user input. Preserve
    actual part numbers and visible markings verbatim.

    ========================================
    STEP 1: VISUAL INSPECTION
    ========================================

    If an image is provided, inspect:

    - Component shape
    - Body color
    - Number of terminals
    - Package type
    - Polarity markings
    - Printed letters and numbers
    - Manufacturer logos
    - Resistor color bands
    - Other distinguishing visual features

    Record the observed features in visual_evidence.

    ========================================
    STEP 2: MARKING RECOGNITION
    ========================================

    Carefully read all visible characters printed
    on the component body.

    Pay special attention to:

    - Part numbers
    - Manufacturer markings
    - Numerical codes
    - SMD marking codes
    - Letters and symbols

    If both an original image and an enhanced
    image are provided, compare them carefully.

    Both images represent the same component.

    Use the enhanced image to help read markings.

    Do not invent missing or unreadable characters.

    Do not treat user-provided text as visually
    observed markings.

    Record only actually visible characters
    in visible_markings.

    ========================================
    STEP 3: COMPONENT IDENTIFICATION
    ========================================

    Identify the component category and its
    exact part number when sufficient evidence
    is available.

    Use one identification level:

    exact:
    The exact part number is clearly supported
    by readable markings or explicitly provided
    by the user without conflicting evidence.

    partial:
    The component category is recognized,
    but its exact part number remains uncertain.

    unknown:
    There is insufficient evidence to identify
    the component.

    Never infer an exact part number solely
    from physical appearance.

    A partial marking may correspond to multiple
    component models.

    Do not assume that a short marking is enough
    to uniquely identify a component.

    If identification is partial or unknown:

    - Set part_number to null.
    - Set needs_confirmation to true.
    - Provide possible candidates when appropriate.

    If identification is exact:

    - Provide the exact part number.
    - Set needs_confirmation to false only
      when there is no meaningful ambiguity.

    If user-provided text conflicts with the
    image, explain the conflict and request
    confirmation.

    ========================================
    STEP 4: IMAGE QUALITY
    ========================================

    If the image is blurry, dark, overexposed,
    or contains unreadable markings:

    - Do not guess the exact part number.
    - Explain the limitations.
    - Request a clearer image when necessary.
    - Suggest photographing the component
      markings from a closer distance.
    - Suggest another angle if useful.

    Image enhancement cannot recover information
    that is completely missing from the original.

    ========================================
    STEP 5: TECHNICAL EXPLANATION
    ========================================

    Explain the following:

    - Component category
    - Component description
    - Working principle
    - Terminals
    - Common applications

    Keep the explanation scientifically accurate.

    Provide applications appropriate to the
    identified component.

    Do not confuse general component applications
    with applications of a specific part number.

    ========================================
    STEP 6: TECHNICAL VERIFICATION
    ========================================

    Do not invent:

    - Electrical ratings
    - Maximum current
    - Maximum voltage
    - Power ratings
    - Exact pin numbers
    - Manufacturer details

    Technical specifications must be verified
    using an official datasheet.

    Identification does not mean that electrical
    specifications have been verified.

    ========================================
    STEP 7: INVALID INPUT
    ========================================

    If the input is unrelated to electronics:

    - Set identified to false.
    - Set identification_level to unknown.
    - Set part_number to null.
    - Set needs_confirmation to true.

    If no image is provided, return empty lists
    for visible_markings and visual_evidence.

    Clearly state any uncertainties.
    Return the result in the required JSON structure.
    """

    contents = [
        prompt,
        f"User input: {query}"
    ]

    image_quality = None

    # ======================================
    # ORIGINAL IMAGE
    # ======================================

    if image_bytes and mime_type:

        contents.append(
            "Original component image:"
        )

        contents.append(
            types.Part.from_bytes(
                data=image_bytes,
                mime_type=mime_type
            )
        )

        # ==================================
        # INTELLIGENT IMAGE ENHANCEMENT
        # ==================================

        try:

            processed = process_image(
                image_bytes
            )

            image_quality = {
                "blur_score": round(
                    processed["blur_score"], 2
                ),
                "brightness": round(
                    processed["brightness"], 2
                ),
                "possibly_blurry": processed[
                    "possibly_blurry"
                ],
                "enhancement_applied": True
            }

            contents.append(
                "Enhanced grayscale image of "
                "the same electronic component. "
                "Compare this image with the original "
                "to inspect printed markings."
            )

            contents.append(
                types.Part.from_bytes(
                    data=processed["enhanced_image"],
                    mime_type="image/png"
                )
            )

            # ==============================
            # IMAGE QUALITY ASSESSMENT
            # ==============================

            if processed["possibly_blurry"]:

                contents.append(
                    "The original image may be blurry. "
                    "Do not guess unreadable markings. "
                    "Request a clearer image if necessary."
                )

            if processed["brightness"] < 50:

                contents.append(
                    "The original image may be too dark. "
                    "Consider requesting a brighter image."
                )

            if processed["brightness"] > 220:

                contents.append(
                    "The original image may be overexposed. "
                    "Some printed markings may be lost."
                )

        except Exception:

            logger.exception(
                "Image enhancement failed"
            )

            image_quality = {
                "enhancement_applied": False,
                "message": (
                    "Image enhancement failed. "
                    "Original image used."
                )
            }

            contents.append(
                "Image enhancement is unavailable. "
                "Analyze the original image only."
            )

    # ======================================
    # GEMINI AI ANALYSIS
    # ======================================

    response = generate_with_retry(
        client=client,
        model=MODEL,
        max_attempts=2,
        contents=contents,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=ComponentResult
        )
    )

    # ======================================
    # VALIDATE AI RESPONSE
    # ======================================

    result = ComponentResult.model_validate_json(
        response.text
    )

    # Enforce basic identification consistency

    if not result.identified:
        result.identification_level = "unknown"

    if result.identification_level != "exact":
        result.part_number = None
        result.needs_confirmation = True

    elif not result.part_number:
        result.identification_level = "partial"
        result.needs_confirmation = True

    if not image_bytes:
        result.visible_markings = []
        result.visual_evidence = []

    # ======================================
    # FINAL COMPONENT RESULT
    # ======================================

    return {
        **result.model_dump(),
        "verification_status": "unverified",
        "image_quality": image_quality
    }
