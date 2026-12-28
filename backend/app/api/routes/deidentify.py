"""Hide identifying details. Nothing sent here is stored or logged."""

from collections import Counter

from fastapi import APIRouter

from ..deps import MACHINE, Deid, User, user_limit
from ..schemas import BatchRequest, BatchResult, DeidRequest, DeidResult, SpanView

router = APIRouter(tags=["deidentify"], dependencies=[user_limit("limit_deidentify")])


def _run(deid, user, text: str, body) -> DeidResult:
    new, spans = deid.hide(
        text,
        owner=str(user.id),
        country=body.country,
        style=body.style,
        strictness=body.strictness,
        keep=frozenset(body.keep),
        subject=body.subject,
    )
    return DeidResult(
        text=new,
        spans=[SpanView(start=s.start, end=s.end, label=s.label, score=round(s.score, 3)) for s in spans],
        counts=Counter(s.label for s in spans),
    )


@router.post("/deidentify", openapi_extra=MACHINE)
def deidentify(body: DeidRequest, deid: Deid, user: User) -> DeidResult:
    return _run(deid, user, body.text, body)


@router.post("/deidentify/batch", openapi_extra=MACHINE, dependencies=[user_limit("limit_deidentify")])
def batch(body: BatchRequest, deid: Deid, user: User) -> BatchResult:
    return BatchResult(results=[_run(deid, user, text, body) for text in body.texts])
