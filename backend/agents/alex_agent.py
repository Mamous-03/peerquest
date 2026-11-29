"""Alex Study Buddy. Alex may argue. Alex may not mark a technical answer correct."""

from backend.tools.verification_tools import verify_counterexample


def teach_with_evidence(algorithm: str, selected_option_id: str, explanation: str):
    """Grade the concept choice first. Dialogue is generated only after this result exists."""
    return verify_counterexample(algorithm, selected_option_id, explanation)
