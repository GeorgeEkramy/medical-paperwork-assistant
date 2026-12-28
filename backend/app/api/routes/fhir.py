"""FHIR R4: send a resource or a bundle, get it back with identifying details hidden."""

from typing import Annotated, Literal

from fastapi import APIRouter, Body, Query

from ...services.fhir import FhirDeidentifier
from ..deps import MACHINE, Deid, User, user_limit
from ..schemas import Country

router = APIRouter(prefix="/fhir", tags=["fhir"], dependencies=[user_limit("limit_deidentify")])


@router.post("/$de-identify", openapi_extra=MACHINE)
def de_identify(
    resource: Annotated[dict, Body()],
    deid: Deid,
    user: User,
    country: Country | None = None,
    style: Literal["label", "mask", "surrogate"] = "surrogate",
    subject: Annotated[str, Query(max_length=64)] = "",
) -> dict:
    worker = FhirDeidentifier(
        lambda text: deid.hide(text, owner=str(user.id), country=country, style=style, subject=subject)
    )
    return worker.resource(resource)
