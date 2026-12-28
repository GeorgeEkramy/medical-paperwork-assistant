"""The signed-in person's kept documents."""

from typing import Annotated

from fastapi import APIRouter, Query

from ...domain.entities import Document
from ..deps import Documents, OwnAccount, User, user_limit
from ..schemas import DocumentIn, DocumentPage, DocumentSummary, DocumentView

router = APIRouter(prefix="/documents", tags=["documents"], dependencies=[user_limit("limit_default")])


@router.post("", status_code=201, dependencies=[OwnAccount, user_limit("limit_deidentify")])
def keep(body: DocumentIn, documents: Documents, user: User) -> DocumentView:
    document = Document(body.title, body.kind, body.text, user.username)
    return DocumentView.model_validate(documents.keep(document, body.confirmed))


@router.get("")
def mine(
    documents: Documents,
    offset: Annotated[int, Query(ge=0, le=100_000)] = 0,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> DocumentPage:
    page = documents.search(offset, limit)
    return DocumentPage(items=[DocumentSummary.model_validate(d) for d in page.items], total=page.total)


@router.get("/{document_id}")
def one(document_id: int, documents: Documents) -> DocumentView:
    return DocumentView.model_validate(documents.get(document_id))


@router.delete("/{document_id}", status_code=204, dependencies=[OwnAccount])
def remove(document_id: int, documents: Documents) -> None:
    documents.remove(document_id)
