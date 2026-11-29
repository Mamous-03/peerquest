"""Deterministic PDF and text parser for PeerQuest slide and exercise uploads."""

from collections import Counter
from dataclasses import dataclass
from io import BytesIO
from pathlib import Path
import re

from pypdf import PdfReader

from backend.config import MAX_PDF_PAGES, MAX_UPLOAD_BYTES

ALLOWED_EXTENSIONS = {".pdf", ".txt", ".md"}

_UMLAUT_MAP = {
    "a": "ä",
    "o": "ö",
    "u": "ü",
    "A": "Ä",
    "O": "Ö",
    "U": "Ü",
}
_CODE_LINE_RE = re.compile(
    r"^\s*(?:def\s+|function\s+|while\s+|for\s+|if\s+|elif\s+|else:|falls\s+|sonst\b|return\b|.*(?:arr\[.*\]|locate\(|insert\(|remove\(|v\.left|v\.right|key\(|<=|>=|≤|≥))"
)
_COMPLEXITY_RE = re.compile(
    r"(?<![A-Za-z0-9_])[OΘΩ]\((?:1|log\s*n|n\s*log\s*n|n\^?2|n)\)",
    re.IGNORECASE,
)
_EXERCISE_RE = re.compile(
    r"^\s*(?:(?:exercise|task|problem|aufgabe)\b|q\d+[.):]\s*|\d+[.)]\s+)",
    re.IGNORECASE,
)
_STRATEGY_FALLBACK_RE = re.compile(
    r"^\s*(?:strategie|definition:|lemma|korrektheit|beispiel:|einfachrotation|doppelrotation)",
    re.IGNORECASE,
)
_HEADING_RE = re.compile(
    r"^(?:#{1,4}\s+.+|(?:slide|week|chapter|exercise|aufgabe|lecture|unit|part|binäre|avl|\(a,\s*b\)|suchstrukturen|suchbäume)\b.*)$",
    re.IGNORECASE,
)
_STOPWORDS = {
    "with", "from", "that", "this", "have", "your", "when", "then", "than",
    "into", "will", "what", "which", "each", "only", "they", "them", "been",
    "were", "also", "more", "some", "such", "does", "code", "file", "page",
    "slide", "week", "list", "element", "elements", "array", "target",
}

_TOPIC_PATTERNS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("Binary Search Boundaries", ("binary search", "binäre suche", "left <= right", "left < right", "mid")),
    ("Duplicate Boundary Invariants", ("first occurrence", "duplicate", "duplicates", "leftmost")),
    ("Insertion Sort Index-0 Shifting", ("insertion sort", "einfügesortieren", "j >= 0", "j > 0", "shift")),
    ("Binary Search Trees (locate / insert / remove)", ("binäre suchbäume", "binärer suchbaum", "suchbaum-regel", "suchbaum-invariante", "binary search tree", "bst", "locate(")),
    ("AVL Trees & Rotations", ("avl-bäume", "avl-baum", "avl-bedingung", "höhendifferenz", "einfachrotation", "doppelrotation", "avl tree", "balance factor")),
    ("(a, b)-Trees & Split Keys", ("(a, b)-baum", "(a, b)-bäume", "(2, 4)-baum", "split-schlüssel", "konkatenation", "aufspaltung", "b-tree")),
    ("Binary Heaps & Heapsort", ("binäre heaps", "binären heap", "heapsort", "siftdown", "deletemin", "delmin", "priority queue", "prioritätswarteschlangen")),
    ("Loop Invariants & Termination", ("loop invariant", "invariant", "invariante", "korrektheit", "termination", "terminate")),
    ("Recursion & Base Cases", ("recursion", "recursive", "rekursion", "base case")),
    ("Divide & Conquer Sorting", ("merge sort", "quicksort", "divide and conquer")),
    ("Trees & Graph Traversal", ("graph", "bfs", "dfs", "tree", "traversal")),
)


def _normalize_pdf_text(text: str) -> str:
    """Repair decomposed LaTeX Beamer umlauts emitted by pypdf (e.g., 'Bin¨are', 'Bl ¨atter')."""
    text = re.sub(
        r"(?<=[A-Za-z]) ¨([aou])",
        lambda m: _UMLAUT_MAP[m.group(1)],
        text,
    )
    text = re.sub(
        r"¨([aouAOU])",
        lambda m: _UMLAUT_MAP[m.group(1)],
        text,
    )
    return (
        text.replace("a\u0308", "ä")
        .replace("o\u0308", "ö")
        .replace("u\u0308", "ü")
        .replace("A\u0308", "Ä")
        .replace("O\u0308", "Ö")
        .replace("U\u0308", "Ü")
    )


@dataclass
class ParsedDocument:
    """Extracted text and metadata from one uploaded slide deck or exercise sheet."""

    filename: str
    file_type: str
    page_count: int
    char_count: int
    text: str
    headings: list[str]


@dataclass
class ExtractedCourseSignals:
    """Deterministic structural signals mined from uploaded lecture documents."""

    topics: list[str]
    code_snippets: list[str]
    exercise_prompts: list[str]
    complexity_terms: list[str]
    matched_algorithm: str
    slide_count: int
    total_words: int


def _extract_headings(text: str) -> list[str]:
    """Extract clean heading lines from parsed document text."""
    headings: list[str] = []
    seen: set[str] = set()
    for raw_line in text.splitlines():
        line = " ".join(raw_line.split()).strip()
        if not line or len(line) > 80:
            continue
        is_title_like = (
            _HEADING_RE.match(line) is not None
            or (4 <= len(line) <= 60 and not line.endswith((".", ";", ",", ")")) and line[0].isupper())
        )
        if not is_title_like:
            continue
        cleaned = line.lstrip("#").strip()
        if cleaned and cleaned.lower() not in seen:
            seen.add(cleaned.lower())
            headings.append(cleaned)
        if len(headings) >= 12:
            break
    return headings


def _pymupdf_pages(raw_bytes: bytes) -> list[str] | None:
    """Extract page text with PyMuPDF. Return None when the library or file cannot be read."""
    try:
        import fitz
    except ImportError:
        return None
    try:
        document = fitz.open(stream=raw_bytes, filetype="pdf")
    except Exception:
        return None
    pages: list[str] = []
    try:
        for index, page in enumerate(document):
            if index >= MAX_PDF_PAGES:
                break
            pages.append((page.get_text("text") or "").strip())
    finally:
        document.close()
    return pages


def _pypdf_pages(raw_bytes: bytes) -> list[str] | None:
    """Extract page text with pypdf when PyMuPDF returns nothing useful."""
    try:
        reader = PdfReader(BytesIO(raw_bytes))
    except Exception:
        return None
    return [(page.extract_text() or "").strip() for page in reader.pages[:MAX_PDF_PAGES]]


def _choose_pdf_pages(raw_bytes: bytes) -> tuple[list[str], bool]:
    """Prefer structured exercise text, then the extraction with more text."""
    candidates = [pages for pages in (_pymupdf_pages(raw_bytes), _pypdf_pages(raw_bytes)) if pages is not None]
    if not candidates:
        raise ValueError("The PDF could not be opened. Upload a valid .pdf, .txt, or .md file.")

    def extraction_score(pages: list[str]) -> tuple[int, int]:
        exercise_count = sum(
            1
            for line in "\n".join(pages).splitlines()
            if len(line.strip()) >= 12 and _EXERCISE_RE.match(line.strip())
        )
        return exercise_count, sum(len(part) for part in pages)

    best = max(candidates, key=extraction_score)
    has_text = any(part.strip() for part in best)
    return best, not has_text


def extract_document_text(filename: str, raw_bytes: bytes) -> ParsedDocument:
    """Parse an uploaded .pdf, .txt, or .md file without calling any LLM."""
    safe_name = Path(filename or "upload.txt").name
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        allowed = ", ".join(sorted(ALLOWED_EXTENSIONS))
        raise ValueError(f"Unsupported file type '{ext}'. Allowed types: {allowed}.")

    if not raw_bytes or len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise ValueError(
            f"Uploaded file '{safe_name}' must be between 1 byte and {MAX_UPLOAD_BYTES // (1024 * 1024)} MB."
        )

    if ext == ".pdf":
        page_texts, needs_ocr = _choose_pdf_pages(raw_bytes)
        if needs_ocr:
            raise ValueError(
                f"File '{safe_name}' has pages but no extractable text. OCR is required for this scanned or image-only PDF."
            )
        page_count = max(1, len(page_texts))
        combined = "\n\n".join(part for part in page_texts if part)
    else:
        combined = raw_bytes.decode("utf-8", errors="replace").strip()
        sections = [
            part.strip()
            for part in re.split(r"\f|^---+$|^#{1,2}\s+", combined, flags=re.MULTILINE)
            if part.strip()
        ]
        page_count = max(1, len(sections))

    normalized = "\n".join(line.rstrip() for line in combined.splitlines()).strip()
    normalized = _normalize_pdf_text(normalized)
    if len(normalized) < 15:
        raise ValueError(
            f"File '{safe_name}' contained fewer than 15 readable text characters."
        )

    return ParsedDocument(
        filename=safe_name,
        file_type=ext.lstrip("."),
        page_count=page_count,
        char_count=len(normalized),
        text=normalized,
        headings=_extract_headings(normalized),
    )


def _fallback_topics(combined: str, headings: list[str]) -> list[str]:
    """Derive fallback topics from headings or frequent keywords when patterns miss."""
    if headings:
        return headings[:4]
    words = re.findall(r"[A-Za-z][A-Za-z0-9_-]{3,}", combined.lower())
    counts = Counter(word for word in words if word not in _STOPWORDS)
    top = [word.title() for word, _ in counts.most_common(4)]
    return top or ["Algorithm Logic & Edge Cases"]


def extract_course_signals(
    slides_text: str,
    sheet_text: str = "",
    slide_count: int = 1,
) -> ExtractedCourseSignals:
    """Extract deterministic topics, code lines, complexity terms, and matched verifier algorithm."""
    combined = _normalize_pdf_text(f"{slides_text}\n\n{sheet_text}".strip())
    lowered = combined.lower()

    code_snippets: list[str] = []
    exercise_prompts: list[str] = []
    strategy_prompts: list[str] = []
    for raw_line in combined.splitlines():
        stripped = raw_line.strip()
        if not stripped:
            continue
        if (
            _EXERCISE_RE.match(stripped)
            and len(stripped) >= 12
            and stripped not in exercise_prompts
        ):
            exercise_prompts.append(stripped[:160])
        elif _CODE_LINE_RE.match(stripped) and stripped not in code_snippets:
            code_snippets.append(stripped[:140])
        elif (
            _STRATEGY_FALLBACK_RE.match(stripped)
            and len(stripped) >= 12
            and stripped not in strategy_prompts
        ):
            strategy_prompts.append(stripped[:160])

    if not exercise_prompts and strategy_prompts:
        exercise_prompts = strategy_prompts[:5]

    complexity_terms: list[str] = []
    for match in _COMPLEXITY_RE.findall(combined):
        norm = match.replace(" ", "")
        if norm not in complexity_terms:
            complexity_terms.append(norm)

    topics: list[str] = []
    for topic_name, keywords in _TOPIC_PATTERNS:
        if any(kw in lowered for kw in keywords):
            topics.append(topic_name)

    if not topics:
        topics = _fallback_topics(combined, _extract_headings(combined))

    insertion_hits = sum(
        lowered.count(kw)
        for kw in ("insertion sort", "einfügesortieren", "j >= 0", "j > 0", "shift")
    )
    binary_hits = sum(
        lowered.count(kw)
        for kw in ("binary search", "binäre suche", "left <= right", "left < right", "mid")
    )
    dup_hits = sum(
        lowered.count(kw) for kw in ("first occurrence", "duplicate", "duplicates", "leftmost")
    )
    bst_hits = sum(
        lowered.count(kw)
        for kw in (
            "suchbaum",
            "suchbäume",
            "binary search tree",
            "avl-baum",
            "avl-bäume",
            "(a, b)-baum",
            "locate(",
            "v.left",
            "v.right",
            "suchbaum-regel",
            "splitter key",
        )
    )

    if bst_hits > 0 and bst_hits >= max(insertion_hits, binary_hits):
        matched_algorithm = "bst_locate"
    elif insertion_hits > binary_hits and insertion_hits > 0:
        matched_algorithm = "insertion_sort"
    elif dup_hits > 0:
        matched_algorithm = "binary_search_first_occurrence"
    else:
        matched_algorithm = "binary_search"

    total_words = len(re.findall(r"\S+", combined))
    return ExtractedCourseSignals(
        topics=topics[:6],
        code_snippets=code_snippets[:10],
        exercise_prompts=exercise_prompts[:8],
        complexity_terms=complexity_terms[:6],
        matched_algorithm=matched_algorithm,
        slide_count=max(1, slide_count),
        total_words=total_words,
    )
