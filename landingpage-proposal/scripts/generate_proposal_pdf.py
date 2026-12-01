from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    HRFlowable,
    Image,
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "public" / "emanuela-propunere.pdf"
APP_SCREEN = ROOT / "public" / "proposal-screens" / "app-emanuela.png"
ADMIN_SCREEN = ROOT / "public" / "proposal-screens" / "webadmin-emanuela.png"
SITE_SCREEN = ROOT / "public" / "proposal-screens" / "site-home-emanuela.png"
LOGO = ROOT / "public" / "logo-emanuela.webp"
FONT_REGULAR = Path("/System/Library/Fonts/Supplemental/Arial.ttf")
FONT_BOLD = Path("/System/Library/Fonts/Supplemental/Arial Bold.ttf")

PRIMARY = colors.HexColor("#3A2527")
PRIMARY_DARK = colors.HexColor("#8A5A2E")
INK = colors.HexColor("#241A1C")
MUTED = colors.HexColor("#594A45")
LINE = colors.HexColor("#E3D2BF")
SOFT = colors.HexColor("#FBF5EC")
WHITE = colors.HexColor("#ffffff")
GREEN = colors.HexColor("#0f9d58")
RED = colors.HexColor("#b34b3a")


PROJECT_INVESTMENT = "12.000 EUR"
PAYMENT_PLAN = "12 rate lunare x 1.000 EUR"


def money(text):
    return f"<font color='{PRIMARY_DARK}'><b>{text}</b></font>"


def paragraph(text, style):
    return Paragraph(text, style)


def section_title(text, styles):
    return [
        Spacer(1, 7 * mm),
        Paragraph(text, styles["section"]),
        Spacer(1, 2.2 * mm),
        HRFlowable(width="100%", thickness=1, color=LINE),
        Spacer(1, 3 * mm),
    ]


def bullet_list(items, styles, bullet_color=PRIMARY_DARK):
    flows = []
    for item in items:
        flows.append(
            Paragraph(
                f"<font color='{bullet_color}'><b>•</b></font> {item}",
                styles["body"],
            )
        )
        flows.append(Spacer(1, 1.4 * mm))
    return flows


def screenshot_label(text, styles):
    return Paragraph(f"<b>{text}</b>", styles["body_small"])


def screenshot_overview(styles):
    items = []
    if APP_SCREEN.exists():
        items.append(
            [
                Image(str(APP_SCREEN), width=58 * mm, height=40 * mm),
                screenshot_label("Aplicație mobilă", styles),
            ]
        )
    if ADMIN_SCREEN.exists():
        items.append(
            [
                Image(str(ADMIN_SCREEN), width=58 * mm, height=40 * mm),
                screenshot_label("Webadmin securizat", styles),
            ]
        )
    if SITE_SCREEN.exists():
        items.append(
            [
                Image(str(SITE_SCREEN), width=58 * mm, height=40 * mm),
                screenshot_label("Site public live", styles),
            ]
        )

    if not items:
        return []

    cells = []
    for image, label in items:
        cells.append(
            Table(
                [[image], [Spacer(1, 1.5 * mm)], [label]],
                colWidths=[60 * mm],
            )
        )

    table = Table([cells], colWidths=[58 * mm] * len(cells))
    table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
            ]
        )
    )
    return [table]


def cover_block(styles):
    story = []
    if LOGO.exists():
        story.append(Image(str(LOGO), width=38 * mm, height=18 * mm))
        story.append(Spacer(1, 3 * mm))
    story.append(Paragraph("Propunere de Parteneriat Digital", styles["title"]))
    story.append(Spacer(1, 2 * mm))
    story.append(Paragraph("Laborator Emanuela", styles["subtitle"]))
    story.append(Spacer(1, 5 * mm))
    story.append(
        Paragraph(
            "Site web premium, aplicație mobilă iOS & Android, webadmin operațional, agent AI și pachet de lansare cu 8 reel-uri.",
            styles["lead_center"],
        )
    )
    story.append(Spacer(1, 7 * mm))

    highlight = Table(
        [
            [
                Paragraph(f"<b>Investiție totală: {PROJECT_INVESTMENT}</b><br/>{PAYMENT_PLAN}. Platforma completă, agentul AI și predarea infrastructurii sunt incluse.", styles["callout_title"]),
                Paragraph("<b>Primul an inclus</b><br/>Mentenanță tehnică gratuită 12 luni și 8 reel-uri originale pentru promovarea brandului și a produsului digital.", styles["callout_title"]),
            ]
        ],
        colWidths=[82 * mm, 82 * mm],
    )
    highlight.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), SOFT),
                ("BOX", (0, 0), (-1, -1), 1, LINE),
                ("INNERGRID", (0, 0), (-1, -1), 1, LINE),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 12),
                ("RIGHTPADDING", (0, 0), (-1, -1), 12),
                ("TOPPADDING", (0, 0), (-1, -1), 12),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 12),
            ]
        )
    )
    story.append(highlight)
    story.append(Spacer(1, 8 * mm))
    story.extend(screenshot_overview(styles))
    story.append(Spacer(1, 6 * mm))

    story.append(
        Paragraph(
            "Document comercial pregătit pentru prezentarea clară a livrabilelor, costurilor, etapelor de lucru și reducerilor aplicabile.",
            styles["meta"],
        )
    )
    return story


def build_styles():
    base = getSampleStyleSheet()
    regular_font = "Helvetica"
    bold_font = "Helvetica-Bold"
    if FONT_REGULAR.exists() and FONT_BOLD.exists():
        pdfmetrics.registerFont(TTFont("ProposalArial", str(FONT_REGULAR)))
        pdfmetrics.registerFont(TTFont("ProposalArialBold", str(FONT_BOLD)))
        regular_font = "ProposalArial"
        bold_font = "ProposalArialBold"
    styles = {
        "title": ParagraphStyle(
            "Title",
            parent=base["Title"],
            fontName=bold_font,
            fontSize=24,
            leading=30,
            alignment=TA_CENTER,
            textColor=INK,
            spaceAfter=0,
        ),
        "subtitle": ParagraphStyle(
            "Subtitle",
            parent=base["Heading2"],
            fontName=bold_font,
            fontSize=16,
            leading=20,
            alignment=TA_CENTER,
            textColor=PRIMARY_DARK,
        ),
        "lead_center": ParagraphStyle(
            "LeadCenter",
            parent=base["BodyText"],
            fontName=regular_font,
            fontSize=11.5,
            leading=16,
            alignment=TA_CENTER,
            textColor=MUTED,
        ),
        "section": ParagraphStyle(
            "Section",
            parent=base["Heading2"],
            fontName=bold_font,
            fontSize=16,
            leading=20,
            textColor=INK,
        ),
        "h3": ParagraphStyle(
            "H3",
            parent=base["Heading3"],
            fontName=bold_font,
            fontSize=12.5,
            leading=15,
            textColor=INK,
            spaceAfter=4,
        ),
        "body": ParagraphStyle(
            "Body",
            parent=base["BodyText"],
            fontName=regular_font,
            fontSize=10.2,
            leading=14.2,
            textColor=MUTED,
            alignment=TA_LEFT,
        ),
        "body_small": ParagraphStyle(
            "BodySmall",
            parent=base["BodyText"],
            fontName=regular_font,
            fontSize=8.6,
            leading=11.6,
            textColor=MUTED,
        ),
        "table_header": ParagraphStyle(
            "TableHeader",
            parent=base["BodyText"],
            fontName=bold_font,
            fontSize=8.6,
            leading=11.6,
            textColor=WHITE,
        ),
        "meta": ParagraphStyle(
            "Meta",
            parent=base["BodyText"],
            fontName=regular_font,
            fontSize=9.2,
            leading=12,
            alignment=TA_CENTER,
            textColor=MUTED,
        ),
        "callout_title": ParagraphStyle(
            "CalloutTitle",
            parent=base["BodyText"],
            fontName=regular_font,
            fontSize=10,
            leading=14,
            textColor=INK,
        ),
    }
    return styles


def investment_table(styles):
    rows = [
        [Paragraph("Investiție totală", styles["table_header"]), Paragraph(PROJECT_INVESTMENT, styles["table_header"])],
        [Paragraph("Ce este inclus", styles["body_small"]), Paragraph("Site premium, aplicație mobilă iOS & Android, webadmin, Firebase, rezervări reale, loialitate, push notifications securizate, SEO tehnic și local, Analytics, Search Console, cookie consent, configurare conținut și predarea accesurilor.", styles["body_small"])],
        [Paragraph("Plan de plată", styles["body_small"]), Paragraph(f"{PAYMENT_PLAN}, pentru un total de {PROJECT_INVESTMENT}.", styles["body_small"])],
        [Paragraph("Mentenanță inclusă", styles["body_small"]), Paragraph("12 luni gratuite pentru monitorizare, actualizări tehnice, corecții de stabilitate și suport la utilizarea funcțiilor livrate. Funcționalitățile noi se estimează și se aprobă separat.", styles["body_small"])],
        [Paragraph("Agent AI", styles["body_small"]), Paragraph("Asistent AI pentru întrebări, recomandări și cereri de ofertă, alimentat din informațiile aprobate în webadmin. Implementarea inițială este inclusă.", styles["body_small"])],
        [Paragraph("Bonus de lansare", styles["body_small"]), Paragraph("8 reel-uri de promovare: concept, filmare, editare verticală, texte și CTA-uri pentru Instagram Reels / TikTok.", styles["body_small"])],
        [Paragraph("Nu este inclus", styles["body_small"]), Paragraph("Bugete Ads, costuri App Store / Google Play, servicii terțe, consumul agentului AI și funcționalități noi. Acestea se aprobă separat înainte de activare.", styles["body_small"])],
    ]
    table = Table(rows, colWidths=[42 * mm, 126 * mm], repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), PRIMARY_DARK),
                ("TEXTCOLOR", (0, 0), (-1, 0), WHITE),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [WHITE, SOFT]),
                ("BOX", (0, 0), (-1, -1), 1, LINE),
                ("INNERGRID", (0, 0), (-1, -1), 0.7, LINE),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    return table


def visual_summary(styles):
    text = [
        Paragraph("Ce se livrează efectiv", styles["h3"]),
        *bullet_list(
            [
                "Site public complet: homepage, meniu, comandă, rezervări, locații, loyalty, traduceri și SEO mobil.",
                "Fundație SEO și măsurare: sitemap, robots.txt, metadata, date structurate LocalBusiness / Product / FAQ, Google Analytics 4, Search Console și tracking de conversii.",
                "Aplicație mobilă iOS & Android: meniu, rezervări, wallet, card de fidelitate, notificări push, cont client.",
                "Webadmin securizat: produse, categorii, promoții, comenzi, rezervări, mese, locații, recenzii, utilizatori și raportare.",
                "Sincronizare centralizată prin Firebase: date unice pentru site, mobile și panoul de administrare.",
                "Rezultatul final nu este o prezentare statică, ci o platformă reală cu date, conturi și fluxuri live.",
            ],
            styles,
        ),
    ]
    return text


def add_page_number(canvas, doc):
    canvas.saveState()
    footer_font = "Helvetica"
    if "ProposalArial" in pdfmetrics.getRegisteredFontNames():
        footer_font = "ProposalArial"
    canvas.setFont(footer_font, 9)
    canvas.setFillColor(MUTED)
    canvas.drawRightString(196 * mm, 9 * mm, f"Pagina {doc.page}")
    canvas.drawString(14 * mm, 9 * mm, "Propunere comercială · Laborator Emanuela")
    canvas.restoreState()


def build_story(styles):
    story = []
    story.extend(cover_block(styles))
    story.append(PageBreak())

    story.extend(section_title("1. Rezumat executiv", styles))
    story.extend(
        bullet_list(
            [
                "Propunerea unifică site-ul, aplicația mobilă și webadmin-ul într-un singur ecosistem operațional.",
                "Obiectivul este control total din admin asupra produselor, promoțiilor, rezervărilor, comenzilor și bazei de clienți.",
                "Clientul păstrează proprietatea pe cod, GitHub, Firebase și datele comerciale.",
                f"Investiția de {money(PROJECT_INVESTMENT)} se achită simplu, în {PAYMENT_PLAN}. Mentenanța tehnică este inclusă gratuit în primul an.",
            ],
            styles,
        )
    )

    story.extend(section_title("2. Domeniul proiectului", styles))
    story.extend(visual_summary(styles))

    story.extend(section_title("3. Ce include fiecare componentă", styles))
    component_table = Table(
        [
            [
                Paragraph("Componentă", styles["table_header"]),
                Paragraph("Livrabile principale", styles["table_header"]),
            ],
            [
                Paragraph("<b>Site web public</b>", styles["body_small"]),
                Paragraph(
                    "Pagini de prezentare, meniu dinamic, checkout, cont client, rezervări cu selecție de mese, integrare locații, traduceri RO/EN/HU, bannere promo și SEO mobil.",
                    styles["body_small"],
                ),
            ],
            [
                Paragraph("<b>SEO, măsurare & conformitate</b>", styles["body_small"]),
                Paragraph(
                    "SEO tehnic și local: sitemap, robots.txt, metadata, canonical URL, date structurate LocalBusiness / Product / FAQ, Google Analytics 4, Search Console, tracking de conversii, cookie consent, confidențialitate și accesibilitate de bază.",
                    styles["body_small"],
                ),
            ],
            [
                Paragraph("<b>Aplicație mobilă</b>", styles["body_small"]),
                Paragraph(
                    "Autentificare, meniu sincronizat, comenzi, rezervări, card de fidelitate, portofel digital, vouchere, QR, istoricul comenzilor și notificări push.",
                    styles["body_small"],
                ),
            ],
            [
                Paragraph("<b>Webadmin</b>", styles["body_small"]),
                Paragraph(
                    "Acces doar pentru administratori, CRUD produse/categorii/promoții, vizualizare comenzi și rezervări, gestiune mese și locații, utilizatori, loialitate și panou de rezultate.",
                    styles["body_small"],
                ),
            ],
            [
                Paragraph("<b>Agent AI</b>", styles["body_small"]),
                Paragraph(
                    "Asistent pentru întrebări, recomandări și cereri de ofertă, conectat la informații aprobate din webadmin, cu escaladare către echipa laboratorului.",
                    styles["body_small"],
                ),
            ],
            [
                Paragraph("<b>Lansare social media</b>", styles["body_small"]),
                Paragraph(
                    "8 reel-uri de promovare incluse: concept, filmare, editare verticală, texte și CTA-uri pentru Instagram Reels și TikTok.",
                    styles["body_small"],
                ),
            ],
            [
                Paragraph("<b>Backoffice operațional</b>", styles["body_small"]),
                Paragraph(
                    "Firestore/Firebase, structură de date comună, roluri admin, rapoarte lunare, întreținere și suport tehnic inclus în primul an.",
                    styles["body_small"],
                ),
            ],
        ],
        colWidths=[37 * mm, 131 * mm],
        repeatRows=1,
    )
    component_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), PRIMARY),
                ("TEXTCOLOR", (0, 0), (-1, 0), WHITE),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [WHITE, SOFT]),
                ("BOX", (0, 0), (-1, -1), 1, LINE),
                ("INNERGRID", (0, 0), (-1, -1), 0.7, LINE),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    story.append(component_table)

    story.extend(section_title("4. Investiție și livrabile incluse", styles))
    story.append(investment_table(styles))
    story.append(Spacer(1, 4 * mm))
    story.append(Paragraph(f"<b>Investiția totală propusă este {money(PROJECT_INVESTMENT)}, achitată în {PAYMENT_PLAN}.</b> Cele 8 reel-uri și mentenanța tehnică pentru primul an sunt incluse fără cost suplimentar.", styles["body"]))

    story.extend(section_title("5. Plata și mentenanța", styles))
    payment_box = Table(
        [
            [
                Paragraph(
                    f"<b>{PAYMENT_PLAN}</b><br/>"
                    f"O plată lunară simplă, cu valoare totală de {PROJECT_INVESTMENT}. Prima rată confirmă începutul colaborării, iar următoarele se achită lunar.",
                    styles["body_small"],
                ),
                Paragraph(
                    "<b>Mentenanță gratuită: 12 luni</b><br/>"
                    "Monitorizare, actualizări tehnice, corecții de stabilitate și suport pentru funcțiile livrate. Dezvoltările noi se analizează și se aprobă separat.",
                    styles["body_small"],
                ),
            ]
        ],
        colWidths=[84 * mm, 84 * mm],
    )
    payment_box.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), SOFT),
                ("BOX", (0, 0), (-1, -1), 1, LINE),
                ("INNERGRID", (0, 0), (-1, -1), 1, LINE),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 12),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 12),
            ]
        )
    )
    story.append(payment_box)
    story.append(Spacer(1, 4 * mm))
    story.append(
        Paragraph(
            "Bugetele de Ads, taxele magazinelor de aplicații, serviciile terțe și costurile lunare de utilizare ale agentului AI nu sunt incluse în investiția inițială. Ele se comunică și se aprobă separat, transparent.",
            styles["body"],
        )
    )

    story.extend(section_title("6. Ce cumpără efectiv Laborator Emanuela", styles))
    story.extend(
        bullet_list(
            [
                "Un sistem comercial unificat în care același produs, aceeași promoție și aceeași rezervare se văd peste tot: site, mobil, webadmin.",
                "Un agent AI controlabil din webadmin, care răspunde pe baza informațiilor aprobate și transformă conversațiile în cereri de ofertă urmărite de echipă.",
                "Un panou de control care scoate proiectul din zona de dummy/demo și îl mută în operare reală, cu date live.",
                "O lansare de brand pregătită cu 8 reel-uri de promovare pentru Instagram Reels și TikTok.",
            ],
            styles,
        )
    )

    story.extend(section_title("7. Pașii următori", styles))
    story.append(
        KeepTogether(
            [
                Paragraph("1. Confirmarea propunerii", styles["h3"]),
                Paragraph("Confirmăm investiția de 12.000 EUR, planul de 12 rate lunare, prioritățile de lansare și persoanele responsabile din partea clientului.", styles["body"]),
                Spacer(1, 2 * mm),
                Paragraph("2. Kick-off operațional", styles["h3"]),
                Paragraph("Validăm direcția vizuală, fluxurile de comenzi/rezervări, accesul la conturi și calendarul de lansare.", styles["body"]),
                Spacer(1, 2 * mm),
                Paragraph("3. Livrare și aprobare", styles["h3"]),
                Paragraph("Lansăm platforma, verificăm final, predăm accesurile și închidem proiectul după acceptarea lansării.", styles["body"]),
            ]
        )
    )

    story.append(Spacer(1, 8 * mm))
    story.append(
        Paragraph(
            "Document confidențial pregătit pentru Laborator Emanuela. Toate valorile sunt exprimate în EUR și pot fi confirmate în forma finală de colaborare.",
            styles["meta"],
        )
    )

    return story


def main():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    styles = build_styles()
    doc = SimpleDocTemplate(
        str(OUTPUT),
        pagesize=A4,
        leftMargin=14 * mm,
        rightMargin=14 * mm,
        topMargin=14 * mm,
        bottomMargin=16 * mm,
        title="Propunere Laborator Emanuela",
        author="Codex",
    )
    story = build_story(styles)
    doc.build(story, onFirstPage=add_page_number, onLaterPages=add_page_number)
    print(OUTPUT)


if __name__ == "__main__":
    main()
