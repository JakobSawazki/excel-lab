(function () {
  "use strict";

  window.EXCEL_LAB_FORMULA_DETAILS = {
    "Rechnen mit Zellen": {
      id: "rechnen-mit-zellen",
      task: "Für eine Firmenfeier kaufst du 12 Flaschen zu je 1,50 €. Berechne den Gesamtpreis in D4.",
      cells: { A3: "Getränk", B3: "Einzelpreis", C3: "Menge", D3: "Gesamtpreis", A4: "Fanta", B4: "1,50 €", C4: "12" },
      target: "D4", formula: "=B4*C4", result: "18,00 €",
      explanation: "Mit = beginnst du die Formel. B4 und C4 sind die Zelladressen für Preis und Menge. Das Sternchen * multipliziert die beiden Werte. Für Addition, Subtraktion und Division verwendest du +, - und /.",
      practice: "Ändere C4 auf 20. Excel berechnet den Gesamtpreis automatisch neu. In D4 steht dann 30,00 €."
    },
    "SUMME": {
      id: "summe",
      task: "Fünf Teams melden ihre Teilnehmerzahl. Berechne in C11, wie viele Personen insgesamt kommen.",
      cells: { B5: "Team", C5: "Teilnehmer", B6: "A", C6: "8", B7: "B", C7: "12", B8: "C", C8: "5", B9: "D", C9: "10", B10: "E", C10: "15", B11: "Gesamt" },
      target: "C11", formula: "=SUMME(C6:C10)", result: "50",
      explanation: "Der Doppelpunkt bezeichnet den durchgehenden Bereich von C6 bis C10. SUMME addiert die fünf Zahlen zu 50.",
      practice: "Ändere C8 von 5 auf 7. Das Ergebnis steigt auf 52."
    },
    "MITTELWERT": {
      id: "mittelwert",
      task: "An fünf Tagen wurden unterschiedlich viele Aufträge bearbeitet. Berechne den Durchschnitt pro Tag.",
      cells: { B5: "Tag", C5: "Aufträge", B6: "Mo", C6: "8", B7: "Di", C7: "10", B8: "Mi", C8: "12", B9: "Do", C9: "6", B10: "Fr", C10: "14", B11: "Durchschnitt" },
      target: "C11", formula: "=MITTELWERT(C6:C10)", result: "10",
      explanation: "Excel addiert die Zahlen im Bereich und teilt die Summe durch die Anzahl der Zahlen. Hier ergibt 50 geteilt durch 5 genau 10.",
      practice: "Leere C10. Der Durchschnitt beträgt jetzt 9. Trägst du stattdessen eine 0 ein, zählt sie mit und der Durchschnitt beträgt 7,2."
    },
    "MIN": {
      id: "min",
      task: "Du vergleichst drei Reiseangebote. Ermittle den niedrigsten Preis in D10.",
      cells: { C6: "Anbieter", D6: "Preis", C7: "Nord", D7: "280 €", C8: "Mitte", D8: "230 €", C9: "Süd", D9: "310 €", C10: "Niedrigster Preis" },
      target: "D10", formula: "=MIN(D7:D9)", result: "230 €",
      explanation: "MIN vergleicht die Zahlen in D7 bis D9 und gibt die kleinste Zahl zurück.",
      practice: "Setze den Preis in D9 auf 210 €. Das Ergebnis wechselt zu 210 €."
    },
    "MAX": {
      id: "max",
      task: "Bestimme den höchsten Umsatz aus drei Monaten.",
      cells: { C6: "Monat", D6: "Umsatz", C7: "März", D7: "4.200 €", C8: "April", D8: "5.100 €", C9: "Mai", D9: "4.800 €", C10: "Höchster Umsatz" },
      target: "D10", formula: "=MAX(D7:D9)", result: "5.100 €",
      explanation: "MAX vergleicht die Zahlen in D7 bis D9 und gibt die größte Zahl zurück.",
      practice: "Setze D9 auf 5.200 €. Der höchste Umsatz beträgt jetzt 5.200 €."
    },
    "ANZAHL": {
      id: "anzahl",
      task: "Bei vier Messungen wurden zwei Zahlen eingetragen. Zähle die vorhandenen Messwerte.",
      cells: { B3: "Messung", C3: "Messwert", B4: "1", C4: "12", B5: "2", C5: "offen", B6: "3", B7: "4", C7: "0", B8: "Anzahl" },
      target: "C8", formula: "=ANZAHL(C4:C7)", result: "2",
      explanation: "ANZAHL zählt die beiden Zahlen 12 und 0. Text wie „offen“ und leere Zellen bleiben bei der Zählung außen vor.",
      practice: "Trage in C6 die Zahl 9 ein. Jetzt liefert die Formel 3."
    },
    "WENN": {
      id: "wenn",
      task: "Ordne einer 16-jährigen Person die passende Tarifgruppe zu.",
      cells: { B1: "Alter", C1: "Tarifgruppe", B2: "16" },
      target: "C2", formula: '=WENN(B2<18;"Jugend";"Erwachsen")', result: "Jugend",
      explanation: "Excel prüft zuerst B2<18. Ist die Bedingung wahr, liefert WENN den ersten Text. Ist sie falsch, liefert WENN den zweiten Text. Textwerte stehen in Anführungszeichen.",
      practice: "Ändere das Alter auf 18. Die Prüfung ist jetzt falsch und die Tarifgruppe wechselt zu „Erwachsen“."
    },
    "WENN verschachtelt": {
      id: "wenn-verschachtelt",
      task: "Für eine Veranstaltung gibt es drei Tarifgruppen. Ordne ein Alter von 15 Jahren zu.",
      cells: { B1: "Alter", C1: "Tarifgruppe", B2: "15" },
      target: "C2", formula: '=WENN(B2<=12;"Kind";WENN(B2<18;"Jugend";"Erwachsen"))', result: "Jugend",
      explanation: "Die erste Prüfung erfasst alle bis einschließlich 12 Jahre. Nur für die übrigen prüft das zweite WENN, ob das Alter unter 18 liegt. Ab 18 ergibt die Formel „Erwachsen“.",
      practice: "Teste 12 und 18 als Grenzwerte. Excel zeigt zuerst „Kind“ und danach „Erwachsen“."
    },
    "JAHR": {
      id: "jahr",
      task: "Ergänze neben einem Reisedatum die Jahreszahl, nach der du später filtern kannst.",
      cells: { B3: "Reisedatum", C3: "Reisejahr", B4: "14.09.2026" },
      target: "C4", formula: "=JAHR(B4)", result: "2026",
      explanation: "Excel speichert ein erkanntes Datum als Zahl mit Datumsformat. JAHR entnimmt diesem Datum die Jahreszahl.",
      practice: "Gib in B4 das Datum 02.01.2027 ein. C4 zeigt 2027. Formatiere C4 bei Bedarf als Standard oder Zahl."
    },
    "ZÄHLENWENN": {
      id: "zaehlenwenn",
      task: "Ermittle, wie viele Anmeldungen zur Tarifgruppe „Jugend“ gehören.",
      cells: { A1: "Tarifgruppe", B1: "Gesuchter Tarif", C1: "Anzahl", A2: "Jugend", B2: "Jugend", A3: "Erwachsen", A4: "Jugend", A5: "Kind" },
      target: "C2", formula: "=ZÄHLENWENN($A$2:$A$5;B2)", result: "2",
      explanation: "Excel prüft jede Zelle in A2:A5. Der zweite Teil der Formel gibt das Kriterium an. In B2 steht „Jugend“. Die Dollarzeichen halten den Suchbereich beim Kopieren fest.",
      practice: "Ersetze in B2 „Jugend“ durch „Kind“. Es gibt einen Treffer."
    },
    "SUMMEWENN": {
      id: "summewenn",
      task: "Berechne, wie viel Umsatz alle Verkäufe der Tarifgruppe „Jugend“ zusammen ergeben.",
      cells: { A1: "Tarifgruppe", B1: "Umsatz", C1: "Gesuchter Tarif", D1: "Summe", A2: "Jugend", B2: "12 €", C2: "Jugend", A3: "Erwachsen", B3: "20 €", A4: "Jugend", B4: "15 €", A5: "Kind", B5: "8 €" },
      target: "D2", formula: "=SUMMEWENN($A$2:$A$5;C2;$B$2:$B$5)", result: "27 €",
      explanation: "Excel sucht in Spalte A den Tarif aus C2. Für jede passende Zeile addiert es den Betrag aus Spalte B. Hier sind das B2 und B4.",
      practice: "Trage in C2 „Erwachsen“ ein. Excel zeigt 20 €."
    },
    "SVERWEIS genau": {
      id: "sverweis-genau",
      task: "Suche zu einer Artikelnummer den Preis aus einer kleinen Preisliste.",
      cells: { A1: "Gesuchter Artikel", B1: "Preis", C1: "Artikelnr.", D1: "Produkt", E1: "Listenpreis", A2: "A110", C2: "A100", D2: "Heft", E2: "1,50 €", C3: "A110", D3: "Stift", E3: "2,40 €", C4: "A120", D4: "Mappe", E4: "3,20 €" },
      target: "B2", formula: "=SVERWEIS(A2;$C$2:$E$4;3;FALSCH)", result: "2,40 €",
      explanation: "SVERWEIS sucht A110 in der ersten Spalte des Bereichs C2:E4. Die 3 wählt die dritte Spalte innerhalb dieses Bereichs, also E. FALSCH verlangt einen exakten Treffer.",
      practice: "Trage A120 in A2 ein. Excel gibt 3,20 € zurück. Mit A999 erhältst du #NV."
    },
    "SVERWEIS Bereich": {
      id: "sverweis-bereich",
      task: "Bestimme den Rabatt für 35 bestellte Stück anhand der Rabattstaffel.",
      cells: { A1: "Menge", B1: "Rabatt", C1: "Ab Stück", D1: "Rabattstaffel", A2: "35", C2: "0", D2: "0 %", C3: "20", D3: "5 %", C4: "50", D4: "10 %" },
      target: "B2", formula: "=SVERWEIS(A2;$C$2:$D$4;2;WAHR)", result: "5 %",
      explanation: "Mit WAHR nimmt Excel die größte Untergrenze, die höchstens so groß wie die Menge ist. Für 35 ist das 20. Die erste Spalte des Suchbereichs muss aufsteigend sortiert sein. Formatiere das Ergebnis als Prozent.",
      practice: "Ändere die Menge auf 50. Jetzt gilt die nächste Stufe mit 10 %."
    },
    "XVERWEIS": {
      id: "xverweis",
      task: "Hole anhand einer Artikelnummer den Namen eines Produkts aus der Liste.",
      cells: { A1: "Gesuchter Artikel", B1: "Produktname", C1: "Produktliste", D1: "Artikelnr.", A2: "A110", C2: "Heft", D2: "A100", C3: "Stift", D3: "A110", C4: "Mappe", D4: "A120" },
      target: "B2", formula: '=XVERWEIS(A2;D2:D4;C2:C4;"nicht gefunden")', result: "Stift",
      explanation: "Excel sucht A110 in D2:D4 und liefert den zugehörigen Eintrag aus C2:C4. Such- und Rückgabebereich sind getrennt. Hier liegt das Ergebnis links vom Suchbereich. XVERWEIS sucht standardmäßig genau.",
      practice: "Trage A999 in A2 ein. Der vierte Teil der Formel sorgt dafür, dass „nicht gefunden“ angezeigt wird."
    },
    "ISTNV": {
      id: "istnv",
      task: "Prüfe, ob eine Artikelnummer in der Preisliste fehlt.",
      cells: { A1: "Gesuchter Artikel", B1: "Fehlt?", C1: "Artikelnr.", D1: "Preis", A2: "A999", C2: "A100", D2: "1,50 €", C3: "A110", D3: "2,40 €" },
      target: "B2", formula: "=ISTNV(SVERWEIS(A2;$C$2:$D$3;2;FALSCH))", result: "WAHR",
      explanation: "Der innere SVERWEIS findet A999 nicht und ergibt #NV. ISTNV erkennt genau diesen Fehlerwert und liefert WAHR.",
      practice: "Tippe A100 in A2 ein. SVERWEIS findet den Preis und ISTNV liefert FALSCH."
    },
    "WENNFEHLER": {
      id: "wennfehler",
      task: "Zeige den Stückpreis an. Wenn die Artikelnummer nicht gefunden wird, soll ein verständlicher Hinweis erscheinen.",
      cells: { A1: "Gesuchter Artikel", B1: "Preis oder Hinweis", C1: "Artikelnr.", D1: "Preis", A2: "A999", C2: "A100", D2: "1,50 €", C3: "A110", D3: "2,40 €" },
      target: "B2", formula: '=WENNFEHLER(SVERWEIS(A2;$C$2:$D$3;2;FALSCH);"Artikel fehlt")', result: "Artikel fehlt",
      explanation: "Excel versucht zuerst den SVERWEIS. Liefert er einen Fehlerwert, zeigt WENNFEHLER den Ersatztext. Die Funktion fängt auch andere Fehlerwerte ab. Prüfe daher vor dem Einsatz, ob die innere Formel mit bekannten Daten korrekt rechnet.",
      practice: "Trage A110 in A2 ein. Jetzt erscheint der Stückpreis 2,40 €, wenn B2 als Währung formatiert ist."
    },
    "RUNDEN": {
      id: "runden",
      task: "Runde einen errechneten Stückpreis auf zwei Nachkommastellen.",
      cells: { H3: "Unrunder Preis", I3: "Gerundeter Preis", H4: "12,347" },
      target: "I4", formula: "=RUNDEN(H4;2)", result: "12,35",
      explanation: "Die 2 gibt die Zahl der Nachkommastellen an. Die dritte Nachkommastelle ist 7, daher wird aufgerundet. Der gerundete Wert wird auch beim Weiterrechnen verwendet.",
      practice: "Ändere die 2 in der Formel zu 0. Das Ergebnis ist dann 12."
    },
    "Relativer Bezug": {
      id: "relativer-bezug",
      task: "Berechne den Gesamtpreis in F6 und übertrage die Berechnung in die nächste Zeile.",
      cells: { D5: "Preis je Stück", E5: "Menge", F5: "Gesamtpreis", D6: "2 €", E6: "5", D7: "3 €", E7: "4" },
      target: "F6", formula: "=D6*E6", result: "10 €",
      explanation: "D6 und E6 sind relative Bezüge. Beim Kopieren von F6 nach F7 wandern beide Bezüge eine Zeile nach unten. Die Spalten bleiben beim Kopieren nach unten gleich.",
      practice: "Ziehe das Ausfüllkästchen unten rechts an F6 eine Zeile nach unten. Prüfe in F7 die Formel =D7*E7 und das Ergebnis 12 €."
    },
    "Absolute Adressierung": {
      id: "absoluter-bezug",
      task: "Rechne zu jeder Bestellung dieselbe Versandpauschale aus B3 hinzu.",
      cells: { A3: "Versand", B3: "5 €", A5: "Warenwert", B5: "Gesamt mit Versand", A6: "20 €", A7: "30 €" },
      target: "B6", formula: "=A6+$B$3", result: "25 €",
      explanation: "Die Dollarzeichen halten bei $B$3 sowohl Spalte B als auch Zeile 3 fest. A6 bleibt relativ und passt sich der Bestellzeile an.",
      practice: "Kopiere die Formel nach B7. Excel verwendet =A7+$B$3 und berechnet 35 €."
    },
    "Gemischter Bezug": {
      id: "gemischter-bezug",
      task: "Berechne Preise für zwei Bestellmengen bei zwei Anbietern. Die Anbieterpreise stehen oben, die Mengen links.",
      cells: { A3: "Menge", B3: "Anbieter A", C3: "Anbieter B", A4: "Preis je Stück", B4: "2 €", C4: "3 €", A5: "10", A6: "20" },
      target: "B5", formula: "=B$4*$A5", result: "20 €",
      explanation: "Bei B$4 bleibt die Preiszeile 4 fest. Die Spalte wandert beim Kopieren nach rechts. Bei $A5 bleibt die Mengenspalte A fest. Die Zeile wandert beim Kopieren nach unten.",
      practice: "Kopiere die Formel erst nach rechts und dann beide Formeln nach unten. In C6 steht =C$4*$A6 und das Ergebnis 60 €."
    },
    "#NV": {
      id: "fehler-nv",
      task: "Eine Preisabfrage sucht A250. Die Preisliste enthält nur A100 und A110.",
      cells: { A1: "Artikelnr.", B1: "Preis", C1: "Gesuchter Artikel", D1: "Ergebnis", A2: "A100", B2: "1,50 €", C2: "A250", A3: "A110", B3: "2,40 €" },
      target: "D2", formula: "=SVERWEIS(C2;$A$2:$B$3;2;FALSCH)", result: "#NV",
      explanation: "Mit FALSCH muss die Artikelnummer exakt vorkommen. Excel meldet #NV, weil A250 im Suchbereich fehlt.",
      practice: "Gib A110 in C2 ein. Excel findet den Artikel und liefert den Preis 2,40 €. Prüfe bei echten Daten auch Leerzeichen und das Zellformat."
    },
    "#DIV/0!": {
      id: "fehler-div-0",
      task: "Eine Bestellung kostet 60 €. Die endgültige Personenzahl steht noch aus. In F2 steht vorläufig eine 0.",
      cells: { E1: "Gesamtpreis", F1: "Personen", G1: "Preis pro Person", E2: "60 €", F2: "0" },
      target: "G2", formula: "=E2/F2", result: "#DIV/0!",
      explanation: "Excel kann 60 nicht durch 0 teilen. Eine leere Zelle im Nenner führt bei dieser Rechnung zum selben Fehler.",
      fix: '=WENN(F2=0;"";E2/F2)',
      practice: "Mit der korrigierten Formel bleibt G2 leer, solange F2 leer oder 0 ist. Gib 12 Personen ein. Das Ergebnis beträgt 5 €."
    },
    "#WERT!": {
      id: "fehler-wert",
      task: "Excel soll 12 Stück mit dem Einzelpreis multiplizieren. In der Mengenzelle steht die Einheit als Teil der Eingabe.",
      cells: { E1: "Einzelpreis", F1: "Menge", G1: "Gesamtpreis", E2: "2 €", F2: "12 Stück" },
      target: "G2", formula: "=E2*F2", result: "#WERT!",
      explanation: "Die Eingabe „12 Stück“ ist Text. Excel kann sie in dieser Multiplikation nicht als Zahl verwenden.",
      practice: 'Gib in F2 nur 12 ein. Das Ergebnis lautet 24 €. Mit dem benutzerdefinierten Zahlenformat 0 "Stück" kannst du die Einheit wieder anzeigen.'
    },
    "#NAME?": {
      id: "fehler-name",
      task: "Du möchtest drei Auftragswerte addieren. Beim Eingeben der Formel fehlt der letzte Buchstabe des Funktionsnamens.",
      cells: { E1: "Auftragswert", F1: "Gesamtsumme", E2: "15 €", E3: "20 €", E4: "25 €" },
      target: "F2", formula: "=SUMM(E2:E4)", result: "#NAME?",
      explanation: "Excel kennt keine Funktion namens SUMM. Auch bei einem falsch geschriebenen Bereichsnamen kann #NAME? erscheinen.",
      fix: "=SUMME(E2:E4)",
      practice: "Korrigiere den Funktionsnamen zu SUMME. Excel zeigt als Ergebnis 60 €."
    },
    "#BEZUG!": {
      id: "fehler-bezug",
      task: "Du suchst den Preis eines Artikels. Der Suchbereich hat zwei Spalten, die Formel verlangt aber die dritte.",
      cells: { H1: "Artikelnr.", I1: "Preis", J1: "Gesuchter Preis", H2: "10", I2: "2,40 €", H3: "20", I3: "3,10 €" },
      target: "J2", formula: "=SVERWEIS(10;$H$2:$I$3;3;FALSCH)", result: "#BEZUG!",
      explanation: "Im Bereich H2:I3 ist H die erste und I die zweite Spalte. Für den Index 3 gibt es keine Spalte im gewählten Bereich.",
      fix: "=SVERWEIS(10;$H$2:$I$3;2;FALSCH)",
      practice: "Setze den Index auf 2. Excel liefert 2,40 €. Wenn #BEZUG! nach dem Löschen einer Zeile oder Spalte auftritt, prüfe in der Formel den betroffenen Zellbezug."
    },
    "#ZAHL!": {
      id: "fehler-zahl",
      task: "Du berechnest die Seitenlänge eines Quadrats aus seiner Fläche. Als Fläche wurde versehentlich −9 eingetragen.",
      cells: { A1: "Fläche in m²", B1: "Seitenlänge in m", A2: "-9" },
      target: "B2", formula: "=WURZEL(A2)", result: "#ZAHL!",
      explanation: "WURZEL erwartet eine Zahl ab 0. Eine negative Fläche führt deshalb zu #ZAHL!. Prüfe den eingegebenen Wert, bevor du weiterrechnest.",
      practice: "Korrigiere den Flächenwert in A2 auf 9. B2 zeigt dann 3."
    },
    "#####": {
      id: "rautenanzeige",
      task: "Der Rechnungsbetrag ist als Währung formatiert. In der schmalen Spalte B erscheinen nur Rauten.",
      cells: { A1: "Rechnung", B1: "Betrag", A2: "2026-015" },
      target: "B2", formula: "123456,78", result: "#####",
      explanation: "Der eingegebene Betrag ist weiterhin in B2 gespeichert. Die Rauten zeigen hier, dass die formatierte Anzeige mehr Platz braucht.",
      practice: "Gib 123456,78 in B2 ein, wähle das Währungsformat und ziehe Spalte B so schmal, bis Rauten erscheinen. Doppelklicke danach auf den rechten Rand des Spaltenkopfs B. Die Spalte passt sich an und zeigt 123.456,78 €."
    }
  };
})();
