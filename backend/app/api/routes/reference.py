"""How good the model measured. Public: nothing personal."""

from fastapi import APIRouter, Request

from ..deps import ip_limit

router = APIRouter(tags=["reference"], dependencies=[ip_limit("limit_default")])


@router.get("/model")
def model(request: Request) -> dict:
    """The measured results of the installed model, without the file checksums."""
    return {
        name: {key: value for key, value in found.meta.items() if key != "sha256"}
        for name, found in request.app.state.models.items()
    }
