"""Find identifying details with the model and the rules together, and replace them."""

from plainchart_ml import rules
from plainchart_ml.decode import Span, merge
from plainchart_ml.model import Finder
from plainchart_ml.redact import Redactor

from ..core.security import SecretBox


class DeidService:
    def __init__(self, finder: Finder, box: SecretBox):
        self._finder, self._box = finder, box

    def find(self, text: str, country: str | None, strictness: str) -> list[Span]:
        threshold = self._finder.meta["thresholds"][strictness]
        return merge([*self._finder.find(text, threshold), *rules.find(text, country)])

    def hide(
        self,
        text: str,
        *,
        owner: str,
        country: str | None = None,
        style: str = "label",
        strictness: str = "balanced",
        keep: frozenset[str] = frozenset(),
        subject: str = "",
    ) -> tuple[str, list[Span]]:
        """The text with details replaced, and where they were in the original.

        ``subject`` is the caller's own name for a patient: the same one always gets the same
        stand-ins and the same date shift. Nothing about it is stored.
        """
        spans = [s for s in self.find(text, country, strictness) if s.label not in keep]
        seed = bytes.fromhex(self._box.fingerprint(f"subject\x1f{owner}\x1f{subject or text}"))
        return Redactor(seed, country).apply(text, spans, style), spans
