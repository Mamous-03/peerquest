"""Chapter service used by upload generation. Parsing stays non-AI. Story temperature is 0."""

from backend.agents.course_agent import understand_course
from backend.config import LLM_TEMPERATURE


def prepare_upload(slides_text: str, sheet_text: str, slide_count: int, week_label: str, theme: str) -> dict:
    """Return the course understanding and the chapter brief for one upload."""
    knowledge = understand_course(slides_text, sheet_text, slide_count)
    return {
        "knowledge": knowledge,
        "brief": {
            "week_label": week_label,
            "theme": theme,
            "temperature": LLM_TEMPERATURE,
            "topics": knowledge["topics"],
        },
    }
