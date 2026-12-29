"""Create blank, offline field trial forms. Run from the repository root."""

from pathlib import Path

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

logo = next(Path("docs/brand").glob("*-on-light.png"))
name = logo.name.removesuffix("-on-light.png")
pdfmetrics.registerFont(TTFont("Body", "packages/views/fonts/Lato-Regular.ttf"))
font = "Helvetica-Bold"
W, H = A4
M = 38
R, U = W - M, W - 2 * M
ink = "#101933"
blue = "#254fd7"
teal = "#087479"
body = "#25375a"
gray = "#485d7a"
rule = "#d3ddeb"
pale = "#f3f6fd"
white = "#ffffff"


def build(lang, destination):
    def t(en, sv):
        return sv if lang == "sv" else en

    c = Canvas(str(destination), pagesize=A4, invariant=1, lang=lang, pageCompression=1)
    c.setTitle(name + " - " + t("First-use trial", "Användartest"))
    c.setAuthor("Johan Caripson")
    c.setSubject(t("Facilitator guide and blank record sheets", "Testledning och tomma protokoll"))
    brand = ImageReader(str(logo))
    iw, ih = brand.getSize()

    def box(x, y, w, h, color, radius=0):
        c.setFillColor(HexColor(color))
        c.roundRect(x, H - y - h, w, h, radius, stroke=0, fill=1)

    def label(x, y, s, size=11, f="Body", color=body, align="left", limit=None):
        w = pdfmetrics.stringWidth(s, f, size)
        left = x if align == "left" else x - w / (2 if align == "center" else 1)
        if left < M - 1 or left + w > R + 1 or (limit and w > limit):
            raise ValueError(f"{lang} page {c.getPageNumber()} y {y} width {w:.1f} {s}")
        c.setFont(f, size)
        c.setFillColor(HexColor(color))
        c.drawString(left, H - y, s)

    def paragraph(y, s, x=M, width=U, size=11.2, leading=15, color=body, bottom=None):
        line = ""
        for word in s.split():
            next_line = (line + " " + word).lstrip()
            if pdfmetrics.stringWidth(next_line, "Body", size) > width:
                label(x, y, line, size, "Body", color, limit=width)
                y += leading
                line = word
            else:
                line = next_line
        label(x, y, line, size, "Body", color, limit=width)
        if bottom and y > bottom:
            raise ValueError(f"Text runs to {y}, last baseline is {bottom}")
        return y

    def header(page, title, caption):
        c.drawImage(brand, M, H - 53, width=113, height=113 * ih / iw, mask="auto")
        label(R, 48, t("FIELD TRIAL", "ANVÄNDARTEST") + "     /     " + lang.upper(), 9.5, font, gray, "right")
        box(M, 68, U, 1, rule)
        box(M, 67, 60, 3, blue)
        box(M + 60, 67, 24, 3, "#12b7b1")
        label(M, 111, title, 26, font, ink)
        paragraph(134, caption, bottom=150)
        label(
            M,
            806,
            name + "    /    " + t("Keep completed forms private", "Förvara ifyllda protokoll privat"),
            9,
            "Body",
            gray,
        )
        label(R, 806, f"0{page}    /    03", 9.6, font, gray, "right")
        box(M, 786, U, 0.8, rule)
        c.bookmarkPage("p" + str(page))
        c.addOutlineEntry(title, "p" + str(page))

    def section(y, number, title):
        box(M, y - 15, 24, 21, blue, 5)
        label(M + 12, y, number, 10.5, font, white, "center")
        label(M + 34, y, title, 15, font, ink)

    def field(key, title, x, y, w, h=22, maxlen=None):
        c.acroForm.textfield(
            name=key,
            tooltip=title,
            x=x,
            y=H - y - h,
            width=w,
            height=h,
            fontName="Helvetica",
            fontSize=10.4,
            value="",
            borderWidth=0.65,
            fillColor=HexColor("#fbfcff"),
            textColor=HexColor(ink),
            borderColor=HexColor("#9aaed1"),
            maxlen=maxlen or int((w - 6) / 7),
            annotationFlags="print",
            fieldFlags="doNotScroll",
            forceBorder=True,
        )

    def inputs(y, items):
        x = M
        for key, title, w in items:
            label(x, y, title, 9.1, font, gray, limit=w + 1)
            field(key, title, x, y + 6, w)
            x += w + 10
        assert abs(x - R - 10) < 1

    def table(y, rows, cols, prefix, row_h=31):
        # The first column holds a fixed printed label. Use the same names
        # and reading order for the visible headers and keyboard tooltips.
        assert abs(sum(w for _, _, w in cols) - U) < 1
        box(M, y, U, 25, pale, 4)
        x = M
        for i, (_, title, w) in enumerate(cols):
            label(x + (w / 2 if i else 7), y + 16, title, 9.1, font, gray, "center" if i else "left", w - 4)
            x += w
        for n, (id_, title) in enumerate(rows):
            top = y + 25 + n * row_h
            label(M + 7, top + row_h / 2 + 3.3, title, 10.2, font, ink, limit=cols[0][2] - 8)
            x = M + cols[0][2]
            for key, heading, w in cols[1:]:
                field(prefix + "_" + id_ + "_" + key, title + " / " + heading, x + 3, top + 4, w - 6, row_h - 8)
                x += w
        return y + 25 + row_h * len(rows)

    header(
        1,
        t("First use at three metres", "Första gången vid skärmen"),
        t(
            "Facilitator guide. Run one group of five new operators in the browser and a second group of five with the local installation. Use one copy of page 2 per person.",
            "För testledaren. Låt fem nya användare prova webbläsaren och fem andra prova den lokala installationen. Använd ett exemplar av sida 2 per person.",
        ),
    )

    section(191, "01", t("Prepare the same conditions", "Ge alla samma förutsättningar"))
    paragraph(
        217,
        t(
            "Prepare the device, network, browser and an approved test account with synthetic monitors. Use a read-only key. Keep it off the form. Record device and account preparation separately. Confirm access to the native TV view and a configured Grafana playlist.",
            "Förbered dator, nätverk, webbläsare och ett godkänt testkonto med fiktiva tjänster. Använd en skrivskyddad nyckel. Skriv inte upp den. Ta tid på förberedelserna separat. Kontrollera tillgång till leverantörens TV-vy och en förberedd spellista i Grafana.",
        ),
        bottom=263,
    )
    section(296, "02", t("Time the first rotation", "Ta tid till första hela varvet"))
    for i, (heading, text) in enumerate(
        [
            (
                t("Browser", "Webbläsare"),
                t(
                    "Start on the landing page. Include app launch, vault creation, key entry and service selection.",
                    "Starta på hemsidan. Räkna in appstart, nytt valv, nyckel och val av tjänster.",
                ),
            ),
            (
                t("Local", "Lokalt"),
                t(
                    "Start at the installation guide. Include setup, key entry, service mapping and kiosk selection.",
                    "Starta i installationsguiden. Räkna in installation, nyckel, tjänstekopplingar och kioskläge.",
                ),
            ),
        ]
    ):
        baseline = 323 + i * 40
        label(M, baseline, heading, 11, font, blue)
        paragraph(baseline, text, M + 89, U - 89, bottom=baseline + 15)
    paragraph(
        403,
        t(
            "Stop only after a current sync and one full rotation. Log help and failures. The offline demo cannot establish a live setup time.",
            "Stoppa först efter en aktuell synkronisering och ett helt varv. Anteckna hjälp och fel. En offlineövning kan inte ge en giltig installationstid.",
        ),
        bottom=419,
    )
    section(460, "03", t("Observe the first response", "Mät den första reaktionen"))
    box(M, 479, U, 54, pale, 7)
    label(M + 14, 501, t("Ask before the takeover", "Fråga före avbrottet"), 10, font, teal)
    label(
        M + 14,
        521,
        t(
            "Which service is affected, who owns it and what do you do next?",
            "Vilken tjänst berörs, vem ansvarar och vad gör du nu?",
        ),
        13.1,
        font,
        ink,
    )
    paragraph(
        556,
        t(
            "Stand three metres away. Start the clock when the incident first appears. Stop when all three answers are given. Record each answer separately. Randomise the order of the three tools and use equivalent cases with different answers to avoid recall.",
            "Stå tre meter från skärmen. Starta när incidenten syns. Stoppa när du fått alla tre svar. Bedöm svaren var för sig. Slumpa ordningen på verktygen. Använd likvärdiga fall med olika svar så att deltagaren inte kan svara ur minnet.",
        ),
        bottom=602,
    )
    section(633, "04", t("Check the recipient and scope", "Kontrollera mottagare och innehåll"))
    paragraph(
        659,
        t(
            "Give the same handoff task in each tool. Time it separately from the request until the first correct preview. Check the recipient, service and permitted fields against the answer key. Count every wrong preview. Never send a message or induce an outage.",
            "Ge samma uppgift i varje verktyg. Ta tid från uppgiften till första korrekta förhandsvisning. Jämför mottagare, tjänst och tillåtna uppgifter med facit. Räkna alla felriktade förhandsvisningar. Skicka inget och framkalla aldrig avbrott.",
        ),
        bottom=704,
    )
    box(M, 722, 3, 43, teal)
    paragraph(
        734,
        t(
            "Use approved fictional cases and agree on the correct answers in advance. Keep rehearsals separate. Save completed copies outside the repository. Omit names, addresses, account details and screenshots.",
            "Använd godkända fiktiva fall med facit bestämt i förväg. Håll övningar åtskilda. Spara ifyllda kopior utanför repot. Utelämna namn, adresser, kontouppgifter och skärmbilder.",
        ),
        M + 12,
        U - 12,
        10.7,
        14,
        gray,
        763,
    )
    c.showPage()

    header(
        2,
        t("One operator, three tools", "En deltagare, tre verktyg"),
        t(
            "Use a fresh copy for each operator. Record seconds, including late finishes. Enter X for an unfinished task and NA for an unavailable feature. Leave unobserved values blank.",
            "Använd en ny kopia för varje deltagare. Ange sekunder även om tiden överskrids. Skriv X för en oavslutad uppgift och NA om funktionen saknas. Lämna omätta värden tomma.",
        ),
    )
    inputs(
        185,
        [
            ("run", t("Run ID", "Testkod"), 66),
            ("date", t("Date", "Datum"), 80),
            ("mode", t("Edition", "Driftform"), 91),
            ("build", t("Build", "Version"), 86),
            ("kind", t("Trial or rehearsal", "Test eller övning"), U - 363),
        ],
    )
    inputs(
        238,
        [
            ("device", t("Device / OS", "Enhet / OS"), 120),
            ("browser", t("Browser / version", "Webbläsare / version"), 118),
            ("display", t("Screen / resolution", "Skärm / upplösning"), 113),
            ("appearance", t("Language / appearance", "Språk / utseende"), U - 381),
        ],
    )
    section(306, "01", t("Preparation and first rotation", "Förberedelse och första varv"))
    inputs(
        335,
        [
            ("unbox", t("Unbox (s)", "Packa upp (s)"), 69),
            ("os", t("OS setup (s)", "Installera OS (s)"), 81),
            ("signup", t("Account prep (s)", "Konto (s)"), 85),
            ("first", t("Setup to rotation (s)", "Start till helt varv (s)"), 106),
            ("help", t("Help or error code", "Hjälp eller felkod"), U - 381),
        ],
    )
    section(402, "02", t("Response from three metres", "Svar på tre meters avstånd"))
    paragraph(
        427,
        t(
            "Record the tool order and a fictional case ID. Score each answer 1 if correct or 0 otherwise. Record the time taken for all three answers, then the separate time to a correct preview.",
            "Ange ordningen och det fiktiva fallets kod. Skriv 1 för varje rätt svar och annars 0. Ange tiden för de tre svaren och därefter tiden till rätt förhandsvisning i ett separat fält.",
        ),
        bottom=443,
    )
    tools = [("nocloop", name), ("native", t("TV mode", "TV-läge")), ("playlist", "Grafana")]
    table(
        456,
        tools,
        [
            ("", t("Tool", "Verktyg"), 80),
            ("order", t("Order", "Tur"), 42),
            ("case", t("Case", "Fall"), 42),
            ("service", t("Service", "Tjänst"), 54),
            ("owner", t("Owner", "Ansvar"), 49),
            ("action", t("Action", "Åtgärd"), 49),
            ("answer", t("Reply (s)", "Svar (s)"), 59),
            ("preview", t("Preview (s)", "Granska (s)"), 75),
            ("wrong", t("Wrong", "Fel"), U - 450),
        ],
        "response",
        33,
    )
    paragraph(
        598,
        t(
            "Wrong = number of previews with an incorrect recipient or forbidden data. Enter 0 only after observing the task. Record unavailable features separately.",
            "Fel = antal förhandsvisningar med fel mottagare eller otillåtna uppgifter. Skriv 0 endast efter utfört prov. Markera saknade funktioner separat.",
        ),
        size=10.4,
        leading=14,
        color=gray,
        bottom=613,
    )
    section(651, "03", t("What slowed the operator down?", "Vad tog tid för deltagaren?"))
    inputs(
        678,
        [
            (
                "friction",
                t(
                    "Step, error and help given. Omit identifying details.",
                    "Steg, fel och given hjälp. Utelämna identifierande uppgifter.",
                ),
                U,
            )
        ],
    )
    inputs(
        735,
        [
            (
                "instruction",
                t("Would clearer instructions have been enough?", "Hade tydligare instruktioner räckt?"),
                U,
            )
        ],
    )
    c.showPage()

    header(
        3,
        t("Results by edition", "Resultat per driftform"),
        t(
            "Apply the targets below to each group of five. Include only observed first-use trials. Record missed or interrupted runs. Keep the two groups separate.",
            "Bedöm varje grupp med fem deltagare mot målen nedan. Ta bara med observerade förstagångstest. Redovisa saknade och avbrutna test. Håll grupperna åtskilda.",
        ),
    )
    box(M, 165, U, 58, pale, 8)
    box(M, 165, 82, 58, blue, 8)
    label(M + 41, 198, t("Targets", "Mål"), 11, font, white, "center")
    for i, (metric, caption) in enumerate(
        [
            ("4 / 5", t("Ready within 900 s", "Klara inom 900 s")),
            ("4 / 5", t("All correct within 10 s", "Alla rätt inom 10 s")),
            ("0", t("Wrong previews", "Felriktade visningar")),
        ]
    ):
        pos = M + 82 + (U - 82) * (i + 0.5) / 3
        if i:
            box(pos - (U - 82) / 6, 175, 0.8, 37, rule)
        label(pos, 191, metric, 17, font, blue, "center")
        label(pos, 210, caption, 10.1, "Body", ink, "center", (U - 82) / 3 - 10)
    categories = [
        ("", t("Run", "Test"), 56),
        ("setup", t("Setup (s)", "Start (s)"), 79),
        ("correct", t("Right / 3", "Rätt / 3"), 72),
        ("reply", t("Reply (s)", "Svar (s)"), 70),
        ("preview", t("Preview (s)", "Granska (s)"), 78),
        ("wrong", t("Wrong", "Fel"), 57),
        ("finding", t("Finding code", "Resultatkod"), U - 412),
    ]
    for i, (code, group) in enumerate(
        [("B", t("Browser", "Webbläsare")), ("L", t("Local installation", "Lokal installation"))]
    ):
        baseline = 257 + 207 * i
        section(baseline, "0" + str(i + 1), group)
        label(R, baseline, name, 10, font, gray, "right")
        rows = [(code + str(j), code + "0" + str(j)) for j in range(1, 6)]
        table(baseline + 14, rows, categories, "sum", 26)
    label(
        M,
        664,
        t("Compare like cases within each group", "Jämför likvärdiga fall inom varje grupp"),
        13.2,
        font,
        ink,
    )
    paragraph(
        686,
        t(
            "Compare owner accuracy, preview times, missing features and errors from page 2. Record differences in a private note. If alternatives tie, revisit recipient routing before adding integrations. A missing preview cannot count as a safe preview.",
            "Jämför rätt ansvarig, tider, saknade funktioner och fel från sida 2. Dokumentera skillnader privat. Vid oavgjort, se över mottagarvalet före fler integrationer. En utebliven förhandsvisning kan inte räknas som godkänd.",
        ),
        size=10.7,
        leading=14,
        bottom=715,
    )
    inputs(
        737,
        [
            ("summary_b", t("Browser decision and reason", "Webbläsare, beslut och motivering"), 253),
            ("summary_l", t("Local decision and reason", "Lokalt, beslut och motivering"), U - 263),
        ],
    )
    c.showPage()
    c.save()


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="Empty folder for blank forms")
    out = parser.parse_args().folder
    out.mkdir(parents=True, exist_ok=True)
    for language in ("en", "sv"):
        target = out / f"{name}-trial-{language}.pdf"
        if target.exists():
            raise SystemExit("Choose an empty output folder. Existing forms are never overwritten.")
        build(language, target)
