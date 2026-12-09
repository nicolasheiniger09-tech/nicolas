# Webdesign-KI – Beratung, Entwurf und Offerte (CHF 5'000 pro Webseite)

Eine KI (Claude), die Kunden auf deiner Webseite berät:

1. **Führt den Kunden** Schritt für Schritt durch Fragen (Firma, Angebot, Zielgruppe, Seiten, Stil …).
2. **Baut einen Webseiten-Entwurf**, den der Kunde sofort rechts in der Vorschau sieht, und überarbeitet ihn nach seinen Wünschen.
3. **Erstellt die Offerte** zum Fixpreis von CHF 5'000.– (exkl. MWST), druckbar bzw. als PDF speicherbar.

Der Preis ist fest im Code hinterlegt. Die KI kann ihn weder ändern noch Rabatte geben.

## Starten

```bash
cd webdesign-ki
npm install
export ANTHROPIC_API_KEY=sk-ant-...   # Schlüssel von https://platform.claude.com
npm start
```

Dann http://localhost:3000 öffnen.

## Anpassen

In `config.mjs` (oder per Umgebungsvariable):

| Einstellung | Variable | Standard |
|---|---|---|
| Firmenname, Inhaber, Adresse, E-Mail, Telefon | `FIRMA_NAME`, `FIRMA_INHABER`, `FIRMA_STRASSE`, `FIRMA_ORT`, `FIRMA_EMAIL`, `FIRMA_TELEFON` | Platzhalter |
| MWST-Nummer | `FIRMA_MWST_NR` | leer |
| Preis pro Webseite (CHF, exkl. MWST) | `PREIS_CHF` | 5000 |
| MWST-Satz in % (0 = keine MWST) | `MWST_SATZ` | 8.1 |
| Gültigkeit der Offerte (Tage) | `OFFERTE_GUELTIG_TAGE` | 30 |
| Port | `PORT` | 3000 |

Was im Preis inbegriffen ist, steht in `offerte.mjs`. Wie die KI berät, steht im Text `SYSTEM` in `server.mjs`.

## Deine Offerten ansehen

Mit `ADMIN_PASSWORT=...` gestartet, listet http://localhost:3000/admin alle Offerten mit Kontaktdaten und Link zum Entwurf.
Gespeichert wird alles im Ordner `data/` (Entwürfe als HTML, Offerten als JSON).

## Hinweise

- Kosten: Jedes Gespräch ruft die Claude-API auf. Ein Gespräch mit Entwurf kostet meist einige Rappen bis etwa 1 Franken.
- Die Gespräche liegen nur im Arbeitsspeicher. Nach einem Neustart des Servers beginnen laufende Gespräche neu, Entwürfe und Offerten bleiben erhalten.
- Für den Betrieb im Internet: auf einem Server mit HTTPS betreiben (z. B. hinter Nginx/Caddy oder bei Render, Railway, Fly.io).
