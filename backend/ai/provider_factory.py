"""Build the configured LLM client. Bedrock is primary. OpenRouter is the fallback inside the client."""

from pathlib import Path
from typing import Optional

from backend.ai.bedrock_client import PeerQuestBedrockClient


def get_llm_client(env_path: Optional[Path] = None) -> PeerQuestBedrockClient:
    """Return the shared provider. Model ids and keys come from backend/.env."""
    return PeerQuestBedrockClient(env_path=env_path)
