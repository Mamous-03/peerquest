"""Course Understanding Agent. Turns extracted text into structured topics."""

from backend.parser import ExtractedCourseSignals, extract_course_signals
from backend.tools.course_tools import get_course_topics


def understand_course(slides_text: str, sheet_text: str = "", slide_count: int = 1) -> dict:
    """Identify topics and the grader algorithm from lecture and exercise text."""
    signals: ExtractedCourseSignals = extract_course_signals(slides_text, sheet_text, slide_count)
    return get_course_topics(signals)
