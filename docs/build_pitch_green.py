"""Build the dark-green PeerQuest hackathon deck from the original 10-slide copy."""

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import nsmap, qn
from pptx.util import Emu, Inches, Pt
from lxml import etree

W, H = 13.333, 7.5
BG = RGBColor(0x06, 0x12, 0x0C)
CARD = RGBColor(0x0D, 0x1F, 0x16)
CARD_2 = RGBColor(0x11, 0x28, 0x1C)
GLOW = RGBColor(0x14, 0x3A, 0x26)
GREEN = RGBColor(0x3D, 0xDC, 0x84)
GREEN_DIM = RGBColor(0x1F, 0x8F, 0x55)
GREEN_DEEP = RGBColor(0x0A, 0x2E, 0x1C)
INK = RGBColor(0xF4, 0xFF, 0xF8)
MUTED = RGBColor(0x9B, 0xB5, 0xA6)
FAINT = RGBColor(0x6A, 0x86, 0x78)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
DARK = RGBColor(0x04, 0x0C, 0x08)

FONT = "Segoe UI"
FONT_DISPLAY = "Bahnschrift"
FONT_MONO = "Consolas"

OUT_PPTX = r"C:\Users\HP\Downloads\PeerQuest_Hackathon_Pitch_Green.pptx"


def rgb_hex(value: RGBColor) -> str:
    return f"{value[0]:02X}{value[1]:02X}{value[2]:02X}"


def no_line(shape) -> None:
    shape.line.fill.background()


def fill_solid(shape, color: RGBColor) -> None:
    shape.fill.solid()
    shape.fill.fore_color.rgb = color
    no_line(shape)


def rect(slide, l, t, w, h, color, rounded=0.0):
    kind = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    shape = slide.shapes.add_shape(kind, Inches(l), Inches(t), Inches(w), Inches(h))
    fill_solid(shape, color)
    if rounded:
        try:
            shape.adjustments[0] = rounded
        except Exception:
            pass
    return shape


def oval(slide, l, t, w, h, color):
    shape = slide.shapes.add_shape(MSO_SHAPE.OVAL, Inches(l), Inches(t), Inches(w), Inches(h))
    fill_solid(shape, color)
    return shape


def shape(slide, kind, l, t, w, h, color):
    item = slide.shapes.add_shape(kind, Inches(l), Inches(t), Inches(w), Inches(h))
    fill_solid(item, color)
    return item


def textbox(slide, l, t, w, h):
    return slide.shapes.add_textbox(Inches(l), Inches(t), Inches(w), Inches(h))


def set_run(paragraph, text, size, color, bold=False, italic=False, font=FONT, align=None):
    paragraph.clear()
    if align is not None:
        paragraph.alignment = align
    run = paragraph.add_run()
    run.text = text
    run.font.size = Pt(size)
    run.font.color.rgb = color
    run.font.bold = bold
    run.font.italic = italic
    run.font.name = font
    rpr = run._r.get_or_add_rPr()
    latin = rpr.find(qn("a:latin"))
    if latin is None:
        latin = etree.SubElement(rpr, qn("a:latin"))
    latin.set("typeface", font)
    return run


def add_para(tf, text, size, color, bold=False, italic=False, font=FONT, align=None, space_before=0, space_after=0):
    if tf.paragraphs[0].text == "" and len(tf.paragraphs) == 1 and not tf.paragraphs[0].runs:
        p = tf.paragraphs[0]
    else:
        p = tf.add_paragraph()
    set_run(p, text, size, color, bold=bold, italic=italic, font=font, align=align)
    p.space_before = Pt(space_before)
    p.space_after = Pt(space_after)
    return p


def write_box(slide, l, t, w, h, lines, anchor=MSO_ANCHOR.TOP, margin=0.08):
    box = textbox(slide, l, t, w, h)
    tf = box.text_frame
    tf.word_wrap = True
    tf.auto_size = None
    tf.margin_left = Inches(margin)
    tf.margin_right = Inches(margin)
    tf.margin_top = Inches(margin * 0.6)
    tf.margin_bottom = Inches(margin * 0.4)
    try:
        tf._txBody.bodyPr.set("anchor", {MSO_ANCHOR.TOP: "t", MSO_ANCHOR.MIDDLE: "ctr", MSO_ANCHOR.BOTTOM: "b"}[anchor])
    except Exception:
        pass
    first = True
    for item in lines:
        text, size, color = item[0], item[1], item[2]
        opts = item[3] if len(item) > 3 else {}
        if first:
            p = tf.paragraphs[0]
            set_run(p, text, size, color, **{k: v for k, v in opts.items() if k in {"bold", "italic", "font", "align"}})
            p.space_before = Pt(opts.get("space_before", 0))
            p.space_after = Pt(opts.get("space_after", 4))
            first = False
        else:
            add_para(
                tf,
                text,
                size,
                color,
                bold=opts.get("bold", False),
                italic=opts.get("italic", False),
                font=opts.get("font", FONT),
                align=opts.get("align"),
                space_before=opts.get("space_before", 0),
                space_after=opts.get("space_after", 4),
            )
    return box


def chrome(slide, index: str) -> None:
    rect(slide, 0, 0, W, H, BG)
    oval(slide, -1.6, -1.8, 4.2, 4.2, GREEN_DEEP)
    oval(slide, 11.4, 5.4, 3.4, 3.4, GREEN_DEEP)
    rect(slide, 0, 0, W, 0.06, GREEN)
    write_box(
        slide,
        0.45,
        0.18,
        5.2,
        0.32,
        [("PEERQUEST", 11, GREEN, {"bold": True, "font": FONT_MONO, "space_after": 0})],
    )
    write_box(
        slide,
        7.6,
        0.18,
        5.2,
        0.32,
        [
            (
                f"HACKATHON PITCH  ·  {index}",
                11,
                MUTED,
                {"bold": True, "font": FONT_MONO, "align": PP_ALIGN.RIGHT, "space_after": 0},
            )
        ],
        margin=0.02,
    )


def footer(slide, label: str) -> None:
    rect(slide, 0.45, 7.18, 12.4, 0.015, GREEN_DIM)
    write_box(
        slide,
        0.45,
        7.22,
        8.5,
        0.22,
        [(label, 10, FAINT, {"font": FONT_MONO, "space_after": 0})],
        margin=0.0,
    )


def kicker(slide, code: str, title: str) -> None:
    write_box(
        slide,
        0.5,
        0.52,
        12.3,
        0.28,
        [(code, 12, GREEN, {"bold": True, "font": FONT_MONO, "space_after": 0})],
        margin=0.0,
    )
    write_box(
        slide,
        0.48,
        0.78,
        12.3,
        0.7,
        [(title, 28, INK, {"bold": True, "font": FONT_DISPLAY, "space_after": 0})],
        margin=0.0,
    )


def badge(slide, l, t, n: str, size=0.42):
    oval(slide, l, t, size, size, GREEN)
    write_box(
        slide,
        l,
        t + 0.04,
        size,
        size,
        [(n, 12, DARK, {"bold": True, "font": FONT_MONO, "align": PP_ALIGN.CENTER, "space_after": 0})],
        margin=0.0,
    )


def icon_disk(slide, l, t, size=0.62):
    oval(slide, l - 0.04, t - 0.04, size + 0.08, size + 0.08, GLOW)
    oval(slide, l, t, size, size, GREEN_DEEP)
    return l, t, size


def icon_doc(slide, l, t):
    icon_disk(slide, l, t)
    shape(slide, MSO_SHAPE.FOLDED_CORNER, l + 0.18, t + 0.14, 0.26, 0.34, GREEN)


def icon_spark(slide, l, t):
    icon_disk(slide, l, t)
    shape(slide, MSO_SHAPE.DIAMOND, l + 0.2, t + 0.16, 0.22, 0.3, GREEN)


def icon_play(slide, l, t):
    icon_disk(slide, l, t)
    shape(slide, MSO_SHAPE.RIGHT_ARROW, l + 0.16, t + 0.21, 0.3, 0.2, GREEN)


def icon_loop(slide, l, t):
    icon_disk(slide, l, t)
    shape(slide, MSO_SHAPE.DONUT, l + 0.16, t + 0.16, 0.3, 0.3, GREEN)


def icon_book(slide, l, t):
    icon_disk(slide, l, t)
    shape(slide, MSO_SHAPE.FOLDED_CORNER, l + 0.17, t + 0.13, 0.28, 0.36, GREEN)


def icon_gap(slide, l, t):
    icon_disk(slide, l, t)
    shape(slide, MSO_SHAPE.LIGHTNING_BOLT, l + 0.18, t + 0.13, 0.26, 0.36, GREEN)


def icon_bot(slide, l, t):
    icon_disk(slide, l, t)
    rect(slide, l + 0.16, t + 0.18, 0.3, 0.26, GREEN, 0.25)
    oval(slide, l + 0.22, t + 0.25, 0.07, 0.07, DARK)
    oval(slide, l + 0.33, t + 0.25, 0.07, 0.07, DARK)


def icon_lock(slide, l, t):
    icon_disk(slide, l, t)
    oval(slide, l + 0.21, t + 0.12, 0.2, 0.2, GREEN)
    oval(slide, l + 0.24, t + 0.15, 0.14, 0.14, GREEN_DEEP)
    rect(slide, l + 0.18, t + 0.24, 0.26, 0.22, GREEN, 0.12)


def icon_blocks(slide, l, t):
    icon_disk(slide, l, t)
    rect(slide, l + 0.14, t + 0.28, 0.16, 0.16, GREEN, 0.12)
    rect(slide, l + 0.32, t + 0.28, 0.16, 0.16, GREEN, 0.12)
    rect(slide, l + 0.23, t + 0.14, 0.16, 0.16, GREEN, 0.12)


def icon_chat(slide, l, t):
    icon_disk(slide, l, t)
    rect(slide, l + 0.15, t + 0.16, 0.32, 0.24, GREEN, 0.3)
    shape(slide, MSO_SHAPE.DOWN_ARROW, l + 0.2, t + 0.36, 0.1, 0.1, GREEN)


def icon_hex(slide, l, t):
    icon_disk(slide, l, t)
    shape(slide, MSO_SHAPE.HEXAGON, l + 0.14, t + 0.15, 0.34, 0.32, GREEN)


def icon_up(slide, l, t):
    icon_disk(slide, l, t)
    shape(slide, MSO_SHAPE.UP_ARROW, l + 0.22, t + 0.14, 0.18, 0.34, GREEN)


def icon_door(slide, l, t):
    icon_disk(slide, l, t)
    rect(slide, l + 0.2, t + 0.12, 0.22, 0.38, GREEN, 0.08)
    oval(slide, l + 0.34, t + 0.28, 0.05, 0.05, DARK)


def icon_wrench(slide, l, t):
    icon_disk(slide, l, t)
    shape(slide, MSO_SHAPE.PENTAGON, l + 0.16, t + 0.16, 0.3, 0.3, GREEN)


def icon_check(slide, l, t):
    icon_disk(slide, l, t)
    bar = rect(slide, l + 0.22, t + 0.3, 0.08, 0.16, GREEN, 0.0)
    bar.rotation = 40
    bar2 = rect(slide, l + 0.27, t + 0.18, 0.08, 0.26, GREEN, 0.0)
    bar2.rotation = -40


def door_card(slide, l, t, w, h, n, title, glow=False):
    if glow:
        rect(slide, l - 0.04, t - 0.04, w + 0.08, h + 0.08, GLOW, 0.12)
    rect(slide, l, t, w, h, CARD, 0.1)
    rect(slide, l + 0.18, t + 0.16, w - 0.36, 0.06, GREEN if glow else GREEN_DIM, 0.4)
    write_box(
        slide,
        l + 0.1,
        t + 0.32,
        w - 0.2,
        0.32,
        [(n, 18, GREEN, {"bold": True, "font": FONT_MONO, "align": PP_ALIGN.CENTER, "space_after": 0})],
        margin=0.0,
    )
    write_box(
        slide,
        l + 0.08,
        t + 0.62,
        w - 0.16,
        0.4,
        [(title, 13, INK, {"bold": True, "align": PP_ALIGN.CENTER, "space_after": 0})],
        margin=0.0,
    )
    oval(slide, l + w / 2 - 0.07, t + h - 0.32, 0.14, 0.14, GREEN)


def slide_01(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    chrome(s, "01")
    oval(s, 8.6, 0.5, 5.6, 5.6, GREEN_DEEP)
    oval(s, 9.15, 1.05, 4.5, 4.5, RGBColor(0x08, 0x1C, 0x12))
    oval(s, 9.7, 1.6, 3.4, 3.4, RGBColor(0x0B, 0x26, 0x18))
    shape(s, MSO_SHAPE.HEXAGON, 10.55, 2.45, 1.7, 1.7, GREEN)
    write_box(
        s,
        10.55,
        2.95,
        1.7,
        0.7,
        [("PQ", 36, DARK, {"bold": True, "font": FONT_DISPLAY, "align": PP_ALIGN.CENTER, "space_after": 0})],
        margin=0.0,
    )
    write_box(
        s,
        0.5,
        0.58,
        8.4,
        0.28,
        [("HACKATHON PITCH  •  2026", 12, GREEN, {"bold": True, "font": FONT_MONO, "space_after": 0})],
        margin=0.0,
    )
    write_box(
        s,
        0.48,
        1.05,
        8.8,
        1.9,
        [
            ("Learning should", 42, INK, {"bold": True, "font": FONT_DISPLAY, "space_after": 0}),
            ("be an adventure.", 42, GREEN, {"bold": True, "font": FONT_DISPLAY, "space_after": 0}),
        ],
        margin=0.0,
    )
    write_box(
        s,
        0.5,
        3.05,
        8.4,
        0.4,
        [("Meet PeerQuest", 20, INK, {"bold": True, "space_after": 0})],
        margin=0.0,
    )
    write_box(
        s,
        0.5,
        3.42,
        8.2,
        0.7,
        [
            (
                "Turn university course materials into interactive missions that build real understanding.",
                16,
                MUTED,
                {"space_after": 0},
            )
        ],
        margin=0.0,
    )
    write_box(
        s,
        0.5,
        4.18,
        8.2,
        0.3,
        [("ESCAPE THE GLITCH VAULT", 12, GREEN, {"bold": True, "font": FONT_MONO, "space_after": 0})],
        margin=0.0,
    )
    doors = [("1", "TRACE"), ("2", "PATCH"), ("3", "TEACH"), ("4", "BOSS")]
    for i, (n, title) in enumerate(doors):
        door_card(s, 0.5 + i * 2.05, 4.52, 1.9, 1.55, n, title, glow=(i == 3))
    write_box(
        s,
        0.5,
        6.2,
        8.2,
        0.3,
        [("LEARN  •  PLAY  •  UNDERSTAND", 12, MUTED, {"bold": True, "font": FONT_MONO, "space_after": 0})],
        margin=0.0,
    )
    footer(s, "PEERQUEST  •  HACKATHON PITCH")


def slide_02(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    chrome(s, "02")
    kicker(s, "01  /  THE PROBLEM", "Students don't just need more answers.")
    write_box(
        s,
        0.5,
        1.48,
        12.3,
        0.4,
        [("They need help turning information into understanding.", 16, MUTED, {"space_after": 0})],
        margin=0.0,
    )
    cards = [
        (icon_book, "01", "Passive learning", "Reading slides doesn't guarantee students can apply what they learn."),
        (icon_gap, "02", "Hidden learning gaps", "Students may know an answer is wrong—but not understand why."),
        (icon_bot, "03", "Answer-first AI", "Generic assistance can solve the task without building the student's reasoning."),
    ]
    for i, (draw, n, title, body) in enumerate(cards):
        l = 0.5 + i * 4.2
        rect(s, l, 2.05, 3.95, 3.85, CARD, 0.08)
        rect(s, l, 2.05, 0.08, 3.85, GREEN)
        draw(s, l + 0.28, 2.28)
        write_box(
            s,
            l + 1.05,
            2.38,
            2.5,
            0.4,
            [(n, 18, GREEN, {"bold": True, "font": FONT_MONO, "space_after": 0})],
            margin=0.0,
        )
        write_box(
            s,
            l + 0.28,
            3.15,
            3.4,
            0.9,
            [(title, 22, INK, {"bold": True, "font": FONT_DISPLAY, "space_after": 0})],
            margin=0.0,
        )
        write_box(
            s,
            l + 0.28,
            4.15,
            3.4,
            1.4,
            [(body, 15, MUTED, {"space_after": 0})],
            margin=0.0,
        )
    rect(s, 0.5, 6.1, 12.35, 0.72, CARD_2, 0.08)
    write_box(
        s,
        0.7,
        6.25,
        12.0,
        0.45,
        [
            (
                "The gap: from seeing the material  →  to being able to use it.",
                16,
                GREEN,
                {"bold": True, "space_after": 0},
            )
        ],
        margin=0.0,
    )
    footer(s, "PEERQUEST  •  HACKATHON PITCH")


def slide_03(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    chrome(s, "03")
    kicker(s, "02  /  THE SOLUTION", "From course files to a learning adventure.")
    write_box(
        s,
        0.5,
        1.48,
        12.3,
        0.4,
        [
            (
                "PeerQuest transforms a student's own materials into active, guided practice.",
                16,
                MUTED,
                {"space_after": 0},
            )
        ],
        margin=0.0,
    )
    steps = [
        (icon_up, "1", "UPLOAD", "Lecture PDF\n+ exercise sheet"),
        (icon_spark, "2", "GENERATE", "Course-based\nmission chapter"),
        (icon_play, "3", "PLAY", "Solve, debug\nand explain"),
        (icon_loop, "4", "ADAPT", "Use mistakes to\nshape next challenge"),
    ]
    for i, (draw, n, title, body) in enumerate(steps):
        l = 0.7 + i * 3.15
        rect(s, l, 2.1, 2.85, 3.55, CARD, 0.1)
        draw(s, l + 1.12, 2.32)
        badge(s, l + 0.18, 2.28, n)
        write_box(
            s,
            l + 0.12,
            3.15,
            2.6,
            0.45,
            [(title, 18, GREEN, {"bold": True, "font": FONT_MONO, "align": PP_ALIGN.CENTER, "space_after": 0})],
            margin=0.0,
        )
        line1, line2 = body.split("\n")
        write_box(
            s,
            l + 0.12,
            3.65,
            2.6,
            1.5,
            [
                (line1, 15, INK, {"align": PP_ALIGN.CENTER, "space_after": 0}),
                (line2, 15, MUTED, {"align": PP_ALIGN.CENTER, "space_after": 0}),
            ],
            margin=0.0,
        )
        if i < 3:
            shape(s, MSO_SHAPE.RIGHT_ARROW, l + 2.72, 3.7, 0.32, 0.18, GREEN)
    write_box(
        s,
        0.5,
        5.85,
        12.3,
        0.4,
        [
            (
                "A course-specific experience—not a generic quiz feed.",
                15,
                GREEN,
                {"bold": True, "space_after": 0},
            )
        ],
        margin=0.0,
    )
    footer(s, "PEERQUEST  •  HACKATHON PITCH")


def slide_04(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    chrome(s, "04")
    kicker(s, "03  /  THE EXPERIENCE", "One chapter. Four missions. One escape.")
    write_box(
        s,
        0.5,
        1.48,
        12.3,
        0.35,
        [("Our MVP chapter: Escape the Glitch Vault.", 16, MUTED, {"space_after": 0})],
        margin=0.0,
    )
    missions = [
        (icon_lock, "01", "TRACE LOCK", "Trace arrays, pointers and loops step by step."),
        (icon_blocks, "02", "BRIDGE PATCH", "Repair a broken loop by arranging trusted code blocks."),
        (icon_chat, "03", "TEACH ALEX", "Pin the bug, prove it with a counterexample, explain the fix."),
        (icon_hex, "04", "DREAMER BOSS", "Face a final challenge based on mistakes from earlier missions."),
    ]
    for i, (draw, n, title, body) in enumerate(missions):
        t = 1.95 + i * 1.15
        glow = i == 3
        if glow:
            rect(s, 0.46, t - 0.04, 12.42, 1.08, GLOW, 0.1)
        rect(s, 0.5, t, 12.35, 1.0, CARD, 0.08)
        rect(s, 0.5, t, 0.1, 1.0, GREEN)
        draw(s, 0.78, t + 0.18)
        write_box(
            s,
            1.62,
            t + 0.12,
            10.8,
            0.35,
            [(f"{n}   {title}", 16, GREEN if glow else INK, {"bold": True, "font": FONT_MONO, "space_after": 0})],
            margin=0.0,
        )
        write_box(
            s,
            1.62,
            t + 0.48,
            10.8,
            0.4,
            [(body, 15, MUTED, {"space_after": 0})],
            margin=0.0,
        )
    write_box(
        s,
        0.5,
        6.55,
        12.3,
        0.3,
        [
            (
                "Progression is earned: complete the mission to unlock the next door.",
                14,
                GREEN,
                {"bold": True, "space_after": 0},
            )
        ],
        margin=0.0,
    )
    footer(s, "PEERQUEST  •  HACKATHON PITCH")


def slide_05(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    chrome(s, "05")
    kicker(s, "04  /  THE STUDY BUDDY", "Meet Alex: a guide, not an answer machine.")
    write_box(
        s,
        0.5,
        1.48,
        12.3,
        0.4,
        [
            (
                "Alex helps students explain their thinking—and learn from evidence.",
                16,
                MUTED,
                {"space_after": 0},
            )
        ],
        margin=0.0,
    )
    rect(s, 0.5, 2.05, 4.35, 4.55, CARD, 0.1)
    oval(s, 1.7, 2.35, 1.9, 1.9, GLOW)
    oval(s, 1.88, 2.53, 1.54, 1.54, GREEN)
    write_box(
        s,
        1.88,
        2.95,
        1.54,
        0.8,
        [("A", 48, DARK, {"bold": True, "font": FONT_DISPLAY, "align": PP_ALIGN.CENTER, "space_after": 0})],
        margin=0.0,
    )
    write_box(
        s,
        0.7,
        4.45,
        4.0,
        1.8,
        [
            ("ALEX", 14, GREEN, {"bold": True, "font": FONT_MONO, "align": PP_ALIGN.CENTER, "space_after": 6}),
            ("Curious. Supportive.", 18, INK, {"bold": True, "align": PP_ALIGN.CENTER, "space_after": 2}),
            ("Willing to push back.", 18, INK, {"bold": True, "align": PP_ALIGN.CENTER, "space_after": 0}),
        ],
        margin=0.0,
    )

    def bubble(l, t, w, h, speaker, quote, accent=False):
        rect(s, l, t, w, h, CARD_2 if accent else CARD, 0.12)
        rect(s, l, t, 0.1, h, GREEN if accent else GREEN_DIM)
        write_box(
            s,
            l + 0.28,
            t + 0.12,
            w - 0.4,
            0.28,
            [(speaker, 11, GREEN, {"bold": True, "font": FONT_MONO, "space_after": 0})],
            margin=0.0,
        )
        write_box(
            s,
            l + 0.28,
            t + 0.42,
            w - 0.4,
            h - 0.55,
            [(quote, 16, INK, {"italic": True, "space_after": 0})],
            margin=0.0,
        )

    bubble(5.15, 2.05, 7.7, 1.45, "STUDENT", "“I think this loop skips the last item.”")
    bubble(
        5.15,
        3.65,
        7.7,
        1.55,
        "ALEX",
        "“Show me a counterexample. Which input proves it?”",
        accent=True,
    )
    rect(s, 5.15, 5.4, 7.7, 0.7, CARD_2, 0.1)
    write_box(
        s,
        5.25,
        5.52,
        7.5,
        0.48,
        [
            (
                "The student does the reasoning. Alex prompts the next step.",
                15,
                GREEN,
                {"bold": True, "space_after": 0},
            )
        ],
        margin=0.0,
    )
    footer(s, "PEERQUEST  •  HACKATHON PITCH")


def slide_06(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    chrome(s, "06")
    kicker(s, "05  /  THE ENGINE", "AI creativity. Deterministic correctness.")
    write_box(
        s,
        0.5,
        1.48,
        12.3,
        0.35,
        [("Three cooperating layers power the learning loop.", 16, MUTED, {"space_after": 0})],
        margin=0.0,
    )
    layers = [
        (icon_spark, "AI AGENTS", "Interpret course content and generate chapters, dialogue and challenges.", "GENERATE"),
        (icon_check, "VERIFIERS", "Python checks traces, code patches and counterexamples against trusted rules.", "VERIFY"),
        (icon_loop, "DREAMER", "Groups mistake patterns and selects a weakness for the next boss challenge.", "ADAPT"),
    ]
    for i, (draw, title, body, tag) in enumerate(layers):
        t = 1.95 + i * 1.35
        rect(s, 0.5, t, 12.35, 1.22, CARD, 0.08)
        draw(s, 0.78, t + 0.28)
        write_box(
            s,
            1.7,
            t + 0.16,
            8.2,
            0.38,
            [(title, 18, INK, {"bold": True, "font": FONT_DISPLAY, "space_after": 0})],
            margin=0.0,
        )
        write_box(
            s,
            1.7,
            t + 0.55,
            8.2,
            0.5,
            [(body, 14, MUTED, {"space_after": 0})],
            margin=0.0,
        )
        rect(s, 10.15, t + 0.36, 2.4, 0.5, GREEN_DEEP, 0.3)
        write_box(
            s,
            10.15,
            t + 0.42,
            2.4,
            0.4,
            [(tag, 13, GREEN, {"bold": True, "font": FONT_MONO, "align": PP_ALIGN.CENTER, "space_after": 0})],
            margin=0.0,
        )
    write_box(
        s,
        0.5,
        6.15,
        12.3,
        0.5,
        [
            (
                "AI creates the learning experience. Trusted Python logic decides whether an answer is correct.",
                15,
                GREEN,
                {"bold": True, "space_after": 0},
            )
        ],
        margin=0.0,
    )
    footer(s, "PEERQUEST  •  HACKATHON PITCH")


def slide_07(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    chrome(s, "07")
    kicker(s, "06  /  THE DEMO", "Don't tell the jury. Let them play.")
    write_box(
        s,
        0.5,
        1.48,
        12.3,
        0.35,
        [("A focused walkthrough of the current MVP experience.", 16, MUTED, {"space_after": 0})],
        margin=0.0,
    )
    rect(s, 0.95, 3.18, 11.4, 0.08, GREEN_DIM, 0.4)
    steps = [
        (icon_up, "1", "UPLOAD", "Add a lecture PDF and exercise sheet."),
        (icon_door, "2", "ENTER", "Open the generated chapter."),
        (icon_wrench, "3", "SOLVE", "Trace or repair a coding challenge."),
        (icon_check, "4", "PROVE", "Teach Alex with a verified counterexample."),
        (icon_loop, "5", "ADAPT", "See a boss challenge built around mistakes."),
    ]
    for i, (draw, n, title, body) in enumerate(steps):
        l = 0.5 + i * 2.52
        oval(s, l + 0.86, 2.95, 0.28, 0.28, GREEN)
        rect(s, l, 3.45, 2.35, 2.35, CARD, 0.1)
        draw(s, l + 0.86, 3.6)
        write_box(
            s,
            l + 0.1,
            4.38,
            2.15,
            0.35,
            [(title, 14, GREEN, {"bold": True, "font": FONT_MONO, "align": PP_ALIGN.CENTER, "space_after": 0})],
            margin=0.0,
        )
        write_box(
            s,
            l + 0.1,
            4.75,
            2.15,
            0.9,
            [(body, 12, MUTED, {"align": PP_ALIGN.CENTER, "space_after": 0})],
            margin=0.0,
        )
        write_box(
            s,
            l + 0.86,
            2.96,
            0.28,
            0.28,
            [(n, 10, DARK, {"bold": True, "font": FONT_MONO, "align": PP_ALIGN.CENTER, "space_after": 0})],
            margin=0.0,
        )
    write_box(
        s,
        0.5,
        6.0,
        12.3,
        0.45,
        [
            (
                "Demo tip: show one complete learning moment—not every feature.",
                15,
                GREEN,
                {"bold": True, "space_after": 0},
            )
        ],
        margin=0.0,
    )
    footer(s, "PEERQUEST  •  HACKATHON PITCH")


def slide_08(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    chrome(s, "08")
    kicker(s, "07  /  DIFFERENTIATION", "Not another chatbot. A learning loop.")
    write_box(
        s,
        0.5,
        1.48,
        12.3,
        0.35,
        [
            (
                "PeerQuest connects course content, active practice, evidence and adaptation.",
                16,
                MUTED,
                {"space_after": 0},
            )
        ],
        margin=0.0,
    )
    typical = ["Read slides", "Get an answer", "See a mistake", "Repeat generic exercises"]
    ours = [
        "Practice with course-based missions",
        "Explain and prove your reasoning",
        "Record and learn from the mistake",
        "Face a targeted next challenge",
    ]
    rect(s, 0.5, 2.0, 5.85, 4.05, CARD, 0.1)
    rect(s, 6.95, 2.0, 5.9, 4.05, CARD, 0.1)
    rect(s, 6.95, 2.0, 5.9, 0.08, GREEN)
    write_box(
        s,
        0.7,
        2.18,
        5.45,
        0.4,
        [("TYPICAL STUDY FLOW", 13, FAINT, {"bold": True, "font": FONT_MONO, "space_after": 0})],
        margin=0.0,
    )
    write_box(
        s,
        7.15,
        2.18,
        5.5,
        0.4,
        [("PEERQUEST", 13, GREEN, {"bold": True, "font": FONT_MONO, "space_after": 0})],
        margin=0.0,
    )
    for i, line in enumerate(typical):
        t = 2.7 + i * 0.75
        oval(s, 0.78, t + 0.08, 0.22, 0.22, GREEN_DIM)
        write_box(s, 1.15, t, 4.9, 0.5, [(line, 16, MUTED, {"space_after": 0})], margin=0.0)
    for i, line in enumerate(ours):
        t = 2.7 + i * 0.75
        oval(s, 7.22, t + 0.08, 0.22, 0.22, GREEN)
        write_box(s, 7.58, t, 5.0, 0.5, [(line, 16, INK, {"bold": True, "space_after": 0})], margin=0.0)
    oval(s, 6.32, 3.7, 0.7, 0.7, GREEN)
    write_box(
        s,
        6.32,
        3.86,
        0.7,
        0.4,
        [("VS", 12, DARK, {"bold": True, "font": FONT_MONO, "align": PP_ALIGN.CENTER, "space_after": 0})],
        margin=0.0,
    )
    write_box(
        s,
        0.5,
        6.2,
        12.3,
        0.4,
        [
            (
                "Our difference is the loop: learn  →  attempt  →  verify  →  adapt.",
                16,
                GREEN,
                {"bold": True, "space_after": 0},
            )
        ],
        margin=0.0,
    )
    footer(s, "PEERQUEST  •  HACKATHON PITCH")


def slide_09(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    chrome(s, "09")
    kicker(s, "08  /  VIABILITY & ROADMAP", "Start focused. Expand with evidence.")
    write_box(
        s,
        0.5,
        1.48,
        12.3,
        0.35,
        [
            (
                "A practical first step: course-specific learning for programming students.",
                16,
                MUTED,
                {"space_after": 0},
            )
        ],
        margin=0.0,
    )
    cols = [
        (
            "CURRENT SCOPE",
            "NOW  /  MVP",
            ["One chapter with four missions", "PDF/TXT course input", "Structured challenges and verification"],
            True,
        ),
        (
            "VALIDATION",
            "NEXT  /  IMPROVE",
            ["Test with students", "Refine challenge quality", "Improve adaptation from mistake patterns"],
            False,
        ),
        (
            "FUTURE DIRECTION",
            "LATER  /  EXPAND",
            ["More course topics", "Richer learning paths", "Broader university subjects"],
            False,
        ),
    ]
    rect(s, 1.05, 2.55, 11.2, 0.06, GREEN_DIM, 0.4)
    for i, (label, when, bullets, now) in enumerate(cols):
        l = 0.5 + i * 4.2
        oval(s, l + 1.7, 2.42, 0.32, 0.32, GREEN if now else GREEN_DIM)
        rect(s, l, 2.95, 3.95, 2.85, CARD, 0.1)
        if now:
            rect(s, l, 2.95, 3.95, 0.08, GREEN)
        write_box(
            s,
            l + 0.2,
            3.12,
            3.55,
            0.3,
            [(label, 11, FAINT, {"bold": True, "font": FONT_MONO, "space_after": 0})],
            margin=0.0,
        )
        write_box(
            s,
            l + 0.2,
            3.42,
            3.55,
            0.4,
            [(when, 16, GREEN if now else INK, {"bold": True, "font": FONT_DISPLAY, "space_after": 0})],
            margin=0.0,
        )
        lines = []
        for b in bullets:
            lines.append((f"▸  {b}", 14, MUTED, {"space_after": 8}))
        write_box(s, l + 0.2, 3.9, 3.55, 1.7, lines, margin=0.0)
    write_box(
        s,
        0.5,
        6.05,
        12.3,
        0.5,
        [
            (
                "We will validate learning usefulness through real student testing—not assumed impact metrics.",
                14,
                GREEN,
                {"bold": True, "space_after": 0},
            )
        ],
        margin=0.0,
    )
    footer(s, "PEERQUEST  •  HACKATHON PITCH")


def slide_10(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    chrome(s, "10")
    oval(s, 4.4, 0.55, 4.6, 4.6, GREEN_DEEP)
    oval(s, 4.95, 1.1, 3.5, 3.5, RGBColor(0x08, 0x1C, 0x12))
    write_box(
        s,
        0.5,
        0.7,
        12.3,
        0.4,
        [("PEERQUEST", 14, GREEN, {"bold": True, "font": FONT_MONO, "align": PP_ALIGN.CENTER, "space_after": 0})],
        margin=0.0,
    )
    write_box(
        s,
        0.7,
        1.25,
        11.9,
        2.4,
        [
            ("Don't just learn", 40, INK, {"bold": True, "font": FONT_DISPLAY, "align": PP_ALIGN.CENTER, "space_after": 0}),
            ("the answer.", 40, GREEN, {"bold": True, "font": FONT_DISPLAY, "align": PP_ALIGN.CENTER, "space_after": 0}),
        ],
        margin=0.0,
    )
    write_box(
        s,
        1.5,
        3.7,
        10.3,
        1.1,
        [
            ("Learn how to find it.", 22, INK, {"align": PP_ALIGN.CENTER, "space_after": 2}),
            ("Learn why it works.", 22, INK, {"align": PP_ALIGN.CENTER, "space_after": 0}),
        ],
        margin=0.0,
    )
    write_box(
        s,
        1.5,
        4.85,
        10.3,
        0.45,
        [
            (
                "Turn every mistake into the next step forward.",
                16,
                MUTED,
                {"align": PP_ALIGN.CENTER, "space_after": 0},
            )
        ],
        margin=0.0,
    )
    rect(s, 3.55, 5.5, 6.2, 0.7, GREEN, 0.25)
    write_box(
        s,
        3.55,
        5.62,
        6.2,
        0.5,
        [
            (
                "LEARN  •  PLAY  •  GROW     |     Experience the demo",
                14,
                DARK,
                {"bold": True, "font": FONT_MONO, "align": PP_ALIGN.CENTER, "space_after": 0},
            )
        ],
        margin=0.0,
    )
    footer(s, "PEERQUEST  •  HACKATHON PITCH")


def build():
    prs = Presentation()
    prs.slide_width = Inches(W)
    prs.slide_height = Inches(H)
    slide_01(prs)
    slide_02(prs)
    slide_03(prs)
    slide_04(prs)
    slide_05(prs)
    slide_06(prs)
    slide_07(prs)
    slide_08(prs)
    slide_09(prs)
    slide_10(prs)
    prs.save(OUT_PPTX)
    print(OUT_PPTX)


if __name__ == "__main__":
    build()
