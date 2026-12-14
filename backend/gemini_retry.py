
import time
import random
import logging

from google.genai import errors


# ==========================================
# ELECTROBRIDGE
# AI RESILIENCE ENGINE V0.2
# ==========================================

logger = logging.getLogger(__name__)


# ==========================================
# FALLBACK MODEL CONFIGURATION
# ==========================================

FALLBACK_MODELS = [
    "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash"
]


RETRYABLE_ERRORS = [
    500,
    503,
    504
]


FALLBACK_ERRORS = [
    404,
    429,
    500,
    503,
    504
]


# ==========================================
# AUTOMATIC RETRY AND MODEL FALLBACK
# ==========================================

def generate_with_retry(
    client,
    model,
    contents,
    config,
    max_attempts=3
):

    models = list(dict.fromkeys(
        [model] + FALLBACK_MODELS
    ))

    last_error = None

    total_attempts = 0

    for model_index, current_model in enumerate(
        models
    ):

        # Limit retries to avoid excessive requests.

        attempts_for_model = (
            max(1, min(max_attempts, 2))
            if model_index == 0
            else 1
        )

        logger.info(
            "Selected model: %s",
            current_model
        )

        for attempt in range(attempts_for_model):

            total_attempts += 1

            try:

                logger.info(
                    "Gemini request %s | "
                    "Model: %s | Attempt: %s/%s",
                    total_attempts,
                    current_model,
                    attempt + 1,
                    attempts_for_model
                )

                response = client.models.generate_content(
                    model=current_model,
                    contents=contents,
                    config=config
                )

                if not response.text:

                    raise RuntimeError(
                        "Gemini returned an empty response."
                    )

                logger.info(
                    "Gemini request successful | "
                    "Model: %s | Total attempts: %s",
                    current_model,
                    total_attempts
                )

                return response

            except errors.APIError as exc:

                last_error = exc

                error_code = exc.code

                logger.warning(
                    "Gemini request failed | "
                    "Model: %s | Error: %s",
                    current_model,
                    error_code
                )

                # Do not retry invalid requests,
                # authentication or permission errors.

                if error_code not in FALLBACK_ERRORS:

                    raise

                # Retry temporary server errors.

                if (
                    error_code in RETRYABLE_ERRORS
                    and attempt < attempts_for_model - 1
                ):

                    delay = (
                        2 ** (attempt + 1)
                        + random.uniform(0, 1)
                    )

                    logger.warning(
                        "Retrying %s in %.2f seconds.",
                        current_model,
                        delay
                    )

                    time.sleep(delay)

                    continue

                # Quota errors should not trigger
                # immediate repeated requests.

                if error_code == 429:

                    logger.warning(
                        "Rate limit or quota reached."
                    )

                    raise

                # Try the next available model.

                logger.warning(
                    "Model %s unavailable.",
                    current_model
                )

                break

        if model_index < len(models) - 1:

            logger.warning(
                "Switching to fallback model: %s",
                models[model_index + 1]
            )

            time.sleep(
                1 + random.uniform(0, 1)
            )

    # All models failed.

    logger.error(
        "All configured Gemini models failed."
    )

    if last_error is not None:

        raise last_error

    raise RuntimeError(
        "No Gemini model returned a valid response."
    )
