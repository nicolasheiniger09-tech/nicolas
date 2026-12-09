// Firmen- und Preis-Einstellungen. Hier anpassen (oder per Umgebungsvariable setzen).
export const config = {
  firma: {
    name: process.env.FIRMA_NAME || "Heiniger Webdesign",
    inhaber: process.env.FIRMA_INHABER || "Nicolas Heiniger",
    strasse: process.env.FIRMA_STRASSE || "Musterstrasse 1",
    ort: process.env.FIRMA_ORT || "8000 Zürich",
    email: process.env.FIRMA_EMAIL || "info@example.ch",
    telefon: process.env.FIRMA_TELEFON || "+41 00 000 00 00",
    // Leer lassen, wenn die Firma nicht MWST-pflichtig ist.
    mwstNummer: process.env.FIRMA_MWST_NR || "",
  },
  // Fixpreis pro Webseite in CHF (exkl. MWST)
  preisProWebseite: Number(process.env.PREIS_CHF || 5000),
  // MWST-Satz Schweiz in Prozent. 0 setzen, wenn keine MWST verrechnet wird.
  mwstSatz: Number(process.env.MWST_SATZ ?? 8.1),
  // Wie lange die Offerte gültig ist (Tage)
  gueltigTage: Number(process.env.OFFERTE_GUELTIG_TAGE || 30),
  port: Number(process.env.PORT || 3000),
  model: process.env.CLAUDE_MODEL || "claude-opus-5-5",
};
