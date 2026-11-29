"""Provider contract. Structured output is always validated by the caller."""

from typing import Protocol, TypeVar

from pydantic import BaseModel

SchemaT = TypeVar("SchemaT", bound=BaseModel)


class StructuredLLM(Protocol):
    """Generate one schema-validated object. Temperature is owned by the provider."""

    def generate_structured(self, *args, **kwargs):  # noqa: ANN002, ANN003
        """Return (model, provider_name, model_id)."""
