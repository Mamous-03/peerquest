"""LLM provider package. Business logic talks to this package, not to a vendor SDK."""

from backend.ai.provider_factory import get_llm_client

__all__ = ["get_llm_client"]
