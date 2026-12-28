"""Keeping documents. The server looks once more for details that were meant to be hidden."""

from ..core.errors import ConflictError, InvalidInputError, NotFoundError
from ..domain.entities import MOST_DOCUMENTS, AuditEvent, Document, Page
from ..domain.ports import AuditLog, DocumentRepository
from .deid import DeidService

SURE = 0.9  # only a confident finding stops a save


class DocumentService:
    def __init__(self, documents: DocumentRepository, audit: AuditLog, actor: str, deid: DeidService):
        self._documents, self._audit, self._actor, self._deid = documents, audit, actor, deid

    def keep(self, document: Document, confirmed: bool) -> Document:
        if self._documents.search(0, 1).total >= MOST_DOCUMENTS:
            raise ConflictError("Your saved list is full. Delete a document first.")
        if not confirmed:
            left = [
                s
                for s in self._deid.find(f"{document.title}\n{document.text}", None, "balanced")
                if s.score >= SURE
            ]
            if left:
                raise InvalidInputError(
                    "This still seems to contain {count} identifying details. Hide them, or confirm that you "
                    "want to save it as it is.",
                    count=len(left),
                )
        saved = self._documents.add(document)
        self._audit.record(AuditEvent(self._actor, "document_saved", f"id={saved.id}"))
        return saved

    def search(self, offset: int, limit: int) -> Page[Document]:
        return self._documents.search(offset, limit)

    def get(self, document_id: int) -> Document:
        if found := self._documents.get(document_id):
            return found
        raise NotFoundError

    def remove(self, document_id: int) -> None:
        if not self._documents.remove(document_id):
            raise NotFoundError
        self._audit.record(AuditEvent(self._actor, "document_deleted", f"id={document_id}"))
