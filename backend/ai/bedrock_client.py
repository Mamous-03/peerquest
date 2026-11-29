"""Amazon Bedrock adapter. The working client stays in backend.bedrock_client."""

from backend.bedrock_client import PeerQuestBedrockClient

__all__ = ["PeerQuestBedrockClient"]
