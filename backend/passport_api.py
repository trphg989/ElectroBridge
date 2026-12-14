
from typing import Any, Literal

from fastapi import (
    APIRouter,
    HTTPException,
    Query,
    Response
)

from pydantic import (
    BaseModel,
    ConfigDict,
    Field
)

import passport_manager as pm


# ==========================================
# ELECTROBRIDGE PASSPORT API V0.1
# ==========================================

VERSION = "0.1.0"

router = APIRouter(
    prefix="/api/passports",
    tags=["Digital Component Passport"]
)


# ==========================================
# REQUEST SCHEMAS
# ==========================================

class CreatePassportRequest(BaseModel):

    model_config = ConfigDict(extra="forbid")

    name: str = Field(
        min_length=1,
        max_length=300
    )

    part_number: str | None = Field(
        default=None,
        max_length=200
    )

    manufacturer: str | None = Field(
        default=None,
        max_length=200
    )

    category: str | None = Field(
        default=None,
        max_length=200
    )

    package: str | None = Field(
        default=None,
        max_length=200
    )


class UpdatePassportRequest(BaseModel):

    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(
        default=None,
        max_length=300
    )

    part_number: str | None = Field(
        default=None,
        max_length=200
    )

    manufacturer: str | None = Field(
        default=None,
        max_length=200
    )

    category: str | None = Field(
        default=None,
        max_length=200
    )

    package: str | None = Field(
        default=None,
        max_length=200
    )


class AddSourceRequest(BaseModel):

    model_config = ConfigDict(extra="forbid")

    source_type: Literal[
        "component_finder",
        "datasheet_decoder"
    ]

    source_filename: str | None = Field(
        default=None,
        max_length=300
    )

    payload: dict[str, Any]


# ==========================================
# ERROR HANDLING
# ==========================================

def passport_not_found():

    return HTTPException(
        status_code=404,
        detail="Component passport not found."
    )


def invalid_request(error):

    return HTTPException(
        status_code=400,
        detail=str(error)
    )


# ==========================================
# CREATE PASSPORT
# POST /api/passports
# ==========================================

@router.post("", status_code=201)
def create_passport(
    request: CreatePassportRequest
):

    try:

        return pm.create_passport(
            **request.model_dump()
        )

    except ValueError as error:

        raise invalid_request(error) from error


# ==========================================
# LIST AND SEARCH PASSPORTS
# GET /api/passports
# ==========================================

@router.get("")
def list_passports(

    search: str = Query(
        default="",
        max_length=300
    ),

    limit: int = Query(
        default=50,
        ge=1,
        le=100
    ),

    offset: int = Query(
        default=0,
        ge=0
    )

):

    passports = pm.list_passports(
        search=search,
        limit=limit,
        offset=offset
    )

    return {
        "items": passports,
        "count": len(passports),
        "limit": limit,
        "offset": offset
    }


# ==========================================
# GET PASSPORT DETAILS
# GET /api/passports/{passport_id}
# ==========================================

@router.get("/{passport_id}")
def get_passport(passport_id: str):

    passport = pm.get_passport(
        passport_id
    )

    if passport is None:

        raise passport_not_found()

    return passport


# ==========================================
# UPDATE PASSPORT
# PATCH /api/passports/{passport_id}
# ==========================================

@router.patch("/{passport_id}")
def update_passport(

    passport_id: str,

    request: UpdatePassportRequest

):

    updates = request.model_dump(
        exclude_unset=True
    )

    if not updates:

        raise HTTPException(
            status_code=400,
            detail="No update fields provided."
        )

    try:

        passport = pm.update_passport(
            passport_id,
            updates
        )

    except ValueError as error:

        raise invalid_request(error) from error

    if passport is None:

        raise passport_not_found()

    return passport


# ==========================================
# DELETE PASSPORT
# DELETE /api/passports/{passport_id}
# ==========================================

@router.delete(
    "/{passport_id}",
    status_code=204
)
def delete_passport(passport_id: str):

    deleted = pm.delete_passport(
        passport_id
    )

    if not deleted:

        raise passport_not_found()

    return Response(status_code=204)


# ==========================================
# ADD DATA SOURCE
# POST /api/passports/{passport_id}/sources
# ==========================================

@router.post(
    "/{passport_id}/sources",
    status_code=201
)
def add_source(

    passport_id: str,

    request: AddSourceRequest

):

    try:

        if (
            request.source_type
            == "datasheet_decoder"
            and request.payload.get(
                "technical_data_blocked"
            ) is not False
        ):

            raise ValueError(
                "Datasheet source must explicitly "
                "contain unblocked technical data."
            )

        passport = pm.add_source(

            passport_id=passport_id,

            source_type=request.source_type,

            payload=request.payload,

            source_filename=request.source_filename

        )

    except ValueError as error:

        raise invalid_request(error) from error

    if passport is None:

        raise passport_not_found()

    return passport


# ==========================================
# GET DATA SOURCES
# GET /api/passports/{passport_id}/sources
# ==========================================

@router.get("/{passport_id}/sources")
def get_sources(passport_id: str):

    passport = pm.get_passport(
        passport_id
    )

    if passport is None:

        raise passport_not_found()

    return {

        "passport_id": passport_id,

        "source_count": passport["source_count"],

        "verification_status":
            passport["verification_status"],

        "sources": passport["sources"]

    }


# ==========================================
# DELETE DATA SOURCE
# ==========================================

@router.delete(
    "/{passport_id}/sources/{source_id}",
    status_code=204
)
def delete_source(

    passport_id: str,

    source_id: str

):

    deleted = pm.delete_source(
        passport_id,
        source_id
    )

    if not deleted:

        raise HTTPException(
            status_code=404,
            detail="Passport source not found."
        )

    return Response(status_code=204)
