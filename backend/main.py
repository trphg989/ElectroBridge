
import os
import logging

import httpx

from dotenv import load_dotenv

from fastapi import (
    FastAPI,
    UploadFile,
    File,
    Form,
    HTTPException
)

from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool

from google.genai import errors

from component_finder import identify_component
from datasheet_decoder import analyze_datasheet

from database import initialize_database
from passport_api import router as passport_router
from circuit_api import router as circuit_router
from circuit_transient_api import router as transient_router
from circuit_ac_api import router as ac_router
from circuit_signal_api import router as signal_router
from circuit_fault_api import router as fault_router

# ==========================================
# ELECTROBRIDGE BACKEND V0.5.0
# AI-POWERED ELECTRONICS EDUCATION
# ==========================================

load_dotenv()

VERSION = "0.5.0"

logger = logging.getLogger("electrobridge")


# ==========================================
# APPLICATION CONFIGURATION
# ==========================================

app = FastAPI(
    title="ElectroBridge API",
    description=(
        "AI-powered electronics education platform "
        "featuring Component Finder, Datasheet Decoder "
        "and Digital Component Passport."
    ),
    version=VERSION
)


# ==========================================
# CORS CONFIGURATION
# ==========================================

app.add_middleware(
    CORSMiddleware,

    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],

    allow_credentials=True,

    allow_methods=["*"],

    allow_headers=["*"]
)


# ==========================================
# DIGITAL COMPONENT PASSPORT
# ==========================================

initialize_database()

app.include_router(passport_router)

app.include_router(circuit_router)
app.include_router(transient_router)
app.include_router(ac_router)
app.include_router(signal_router)
app.include_router(fault_router)
from spice_api import router as spice_router
app.include_router(spice_router)
from engineering_inspector_api import router as engineering_router
app.include_router(engineering_router)
from arduino_compile_api import router as arduino_compile_router
app.include_router(arduino_compile_router)

# ==========================================
# UPLOAD CONFIGURATION
# ==========================================

MAX_IMAGE_SIZE = 5 * 1024 * 1024

MAX_PDF_SIZE = 10 * 1024 * 1024

ALLOWED_IMAGE_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp"
}


# ==========================================
# GEMINI ERROR HANDLER
# ==========================================

def handle_gemini_error(error):

    status_code = getattr(
        error,
        "code",
        None
    )

    logger.warning(
        "Gemini API error: %s",
        status_code
    )

    if status_code == 429:

        return HTTPException(
            status_code=429,
            detail=(
                "AI request limit reached. "
                "Please try again later."
            )
        )

    if status_code in (404, 500, 503):

        return HTTPException(
            status_code=503,
            detail=(
                "The AI service is temporarily "
                "unavailable. Please try again."
            )
        )

    if status_code == 504:

        return HTTPException(
            status_code=504,
            detail=(
                "The AI service timed out. "
                "Please try again."
            )
        )

    return HTTPException(
        status_code=502,
        detail=(
            "The AI service could not "
            "complete the request."
        )
    )


# ==========================================
# ROOT ENDPOINT
# ==========================================

@app.get("/")
def root():

    return {

        "name": "ElectroBridge API",

        "version": VERSION,

        "status": "running",

        "description": (
            "AI-powered electronics education"
        ),

        "documentation": "/docs",

        "modules": {

            "component_finder": "available",

            "datasheet_decoder": "available",

            "digital_component_passport": "available",

            "circuit_tutor": "available",

            "physics_simulation": "available",
            "ac_simulation": "available",
            "signal_simulation": "available"

        }

    }


# ==========================================
# HEALTH CHECK
# ==========================================

@app.get("/api/health")
def health_check():

    return {

        "status": "ok",

        "service": "ElectroBridge API",

        "version": VERSION,

        "gemini_configured": bool(
            os.getenv("GEMINI_API_KEY")
        ),

        "modules": {

            "component_finder": True,

            "datasheet_decoder": True,

            "digital_component_passport": True,

            "circuit_tutor": True,

            "physics_simulation": True,
            "ac_simulation": True,
            "signal_simulation": True,
            "fault_simulation": True

        }

    }


# ==========================================
# COMPONENT FINDER
# POST /api/identify
# ==========================================

@app.post(
    "/api/identify",
    tags=["Component Finder"]
)
async def identify(

    query: str = Form(default=""),

    image: UploadFile | None = File(default=None)

):

    query = query.strip()

    image_bytes = None

    mime_type = None

    # Validate input

    if not query and image is None:

        raise HTTPException(
            status_code=400,
            detail=(
                "Enter a component name "
                "or upload an image."
            )
        )

    # Validate image upload

    if image is not None:

        try:

            mime_type = image.content_type

            if mime_type not in ALLOWED_IMAGE_TYPES:

                raise HTTPException(
                    status_code=400,
                    detail=(
                        "Only JPG, PNG and WEBP "
                        "images are supported."
                    )
                )

            image_bytes = await image.read(
                MAX_IMAGE_SIZE + 1
            )

            if not image_bytes:

                raise HTTPException(
                    status_code=400,
                    detail="The uploaded image is empty."
                )

            if len(image_bytes) > MAX_IMAGE_SIZE:

                raise HTTPException(
                    status_code=413,
                    detail="Image must not exceed 5 MB."
                )

        finally:

            await image.close()

    # Run component identification

    try:

        result = await run_in_threadpool(
            identify_component,

            query=query,

            image_bytes=image_bytes,

            mime_type=mime_type

        )

        return result

    except HTTPException:

        raise

    except errors.APIError as error:

        raise handle_gemini_error(error) from error

    except ValueError as error:

        raise HTTPException(
            status_code=400,
            detail=str(error)
        ) from error

    except Exception as error:

        logger.exception(
            "Component identification failed."
        )

        raise HTTPException(
            status_code=500,
            detail=(
                "An internal error occurred "
                "during component identification."
            )
        ) from error


# ==========================================
# DATASHEET DECODER
# POST /api/datasheet/analyze
# ==========================================

@app.post(
    "/api/datasheet/analyze",
    tags=["Datasheet Decoder"]
)
async def decode_datasheet(

    file: UploadFile = File(...),

    target_component: str = Form(default="")

):

    filename = file.filename or "datasheet.pdf"

    target_component = target_component.strip()

    # Validate uploaded document

    try:

        if file.content_type != "application/pdf":

            raise HTTPException(
                status_code=400,
                detail="Only PDF documents are supported."
            )

        pdf_bytes = await file.read(
            MAX_PDF_SIZE + 1
        )

        if not pdf_bytes:

            raise HTTPException(
                status_code=400,
                detail="The uploaded PDF is empty."
            )

        if len(pdf_bytes) > MAX_PDF_SIZE:

            raise HTTPException(
                status_code=413,
                detail="PDF must not exceed 10 MB."
            )

        if b"%PDF-" not in pdf_bytes[:1024]:

            raise HTTPException(
                status_code=400,
                detail="Invalid PDF document."
            )

    finally:

        await file.close()

    # Run datasheet analysis

    try:

        # PDF extraction, synchronous Gemini calls and retry sleeps must
        # not block the ASGI event loop or other users' health requests.
        result = await run_in_threadpool(
            analyze_datasheet,

            pdf_bytes,

            filename,

            target_component

        )

        return result

    except HTTPException:

        raise

    except errors.APIError as error:

        raise handle_gemini_error(error) from error

    except ValueError as error:

        raise HTTPException(
            status_code=400,
            detail=str(error)
        ) from error

    except (httpx.TimeoutException, TimeoutError) as error:

        raise HTTPException(
            status_code=504,
            detail="The AI service timed out. Please try again."
        ) from error

    except Exception as error:

        logger.exception(
            "Datasheet analysis failed."
        )

        raise HTTPException(
            status_code=500,
            detail=(
                "An internal error occurred "
                "during datasheet analysis."
            )
        ) from error


# ==========================================
# BACKEND ENTRY POINT
# ==========================================

if __name__ == "__main__":

    import uvicorn

    uvicorn.run(
        app,
        host="127.0.0.1",
        port=8000
    )
