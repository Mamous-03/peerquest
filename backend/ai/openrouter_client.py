"""OpenRouter fallback. Used only when Bedrock fails a transient call."""

from backend.bedrock_client import _openrouter_text

__all__ = ["_openrouter_text"]
