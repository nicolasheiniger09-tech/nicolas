import { config } from "./config.mjs";

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Schweizer Zahlenformat: 5'405.00
export const chf = (n) =>
  n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, "'");

export function berechne() {
  const netto = config.preisProWebseite;
  const mwst = Math.round(netto * config.mwstSatz) / 100; // auf Rappen
  return { netto, mwst, total: netto + mwst };
}

export function offerteHtml(o) {
  const f = config.firma;
  const { netto, mwst, total } = o.betraege;
  const datum = new Date(o.erstellt);
  const gueltig = new Date(datum.getTime() + config.gueltigTage * 86400000);
  const d = (x) => x.toLocaleDateString("de-CH");
  const liste = (arr) => (arr || []).map((x) => `<li>${esc(x)}</li>`).join("");

  return `<!DOCTYPE html>
<html lang="de-CH"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Offerte ${esc(o.nummer)} – ${esc(o.kunde.firma || o.kunde.name)}</title>
<style>
  body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1d2330;max-width:820px;margin:40px auto;padding:0 28px;line-height:1.5}
  header{display:flex;justify-content:space-between;gap:24px;border-bottom:3px solid #2457d6;padding-bottom:16px}
  h1{font-size:28px;margin:32px 0 4px} h2{font-size:17px;margin:28px 0 8px;color:#2457d6}
  .muted{color:#667} table{width:100%;border-collapse:collapse;margin-top:8px}
  td,th{padding:8px 6px;border-bottom:1px solid #e3e6ee;text-align:left} td.r,th.r{text-align:right}
  tr.total td{font-weight:700;border-top:2px solid #1d2330;border-bottom:none;font-size:17px}
  .addr{margin-top:28px} .btn{position:fixed;right:20px;bottom:20px;background:#2457d6;color:#fff;border:0;border-radius:8px;padding:12px 18px;font-size:15px;cursor:pointer}
  .sig{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:56px} .sig div{border-top:1px solid #1d2330;padding-top:6px;font-size:13px}
  @media print{.btn{display:none} body{margin:0}}
</style></head><body>
<header>
  <div><strong style="font-size:20px">${esc(f.name)}</strong><br>${esc(f.inhaber)}<br>${esc(f.strasse)}<br>${esc(f.ort)}</div>
  <div class="muted" style="text-align:right">${esc(f.email)}<br>${esc(f.telefon)}${f.mwstNummer ? `<br>MWST: ${esc(f.mwstNummer)}` : ""}</div>
</header>

<div class="addr">
  ${o.kunde.firma ? `${esc(o.kunde.firma)}<br>` : ""}${esc(o.kunde.name)}<br>
  ${o.kunde.adresse ? `${esc(o.kunde.adresse)}<br>` : ""}${esc(o.kunde.email)}${o.kunde.telefon ? ` · ${esc(o.kunde.telefon)}` : ""}
</div>

<h1>Offerte ${esc(o.nummer)}</h1>
<div class="muted">Datum: ${d(datum)} · Gültig bis: ${d(gueltig)}</div>

<p>Guten Tag ${esc(o.kunde.name)}</p>
<p>Vielen Dank für Ihr Interesse. Gerne offerieren wir Ihnen folgende Leistungen:</p>

<h2>Projekt: ${esc(o.projekt.titel)}</h2>
<p>${esc(o.projekt.beschreibung)}</p>
${o.projekt.seiten?.length ? `<h2>Seiten</h2><ul>${liste(o.projekt.seiten)}</ul>` : ""}
${o.projekt.funktionen?.length ? `<h2>Funktionen</h2><ul>${liste(o.projekt.funktionen)}</ul>` : ""}

<h2>Im Preis inbegriffen</h2>
<ul>
  <li>Individuelles Design, abgestimmt auf Ihr Unternehmen</li>
  <li>Optimiert für Handy, Tablet und Computer</li>
  <li>Texte und Struktur in Zusammenarbeit mit Ihnen</li>
  <li>Grundlegende Suchmaschinen-Optimierung (SEO)</li>
  <li>Kontaktformular und Einbindung von Karte / Social Media</li>
  <li>Aufschaltung auf Ihrer Domain</li>
  <li>2 Korrekturrunden</li>
</ul>
${o.projekt.nicht_inbegriffen?.length ? `<h2>Nicht inbegriffen</h2><ul>${liste(o.projekt.nicht_inbegriffen)}</ul>` : ""}

<h2>Preis</h2>
<table>
  <tr><th>Position</th><th class="r">Betrag CHF</th></tr>
  <tr><td>Webseite «${esc(o.projekt.titel)}», Fixpreis</td><td class="r">${chf(netto)}</td></tr>
  ${config.mwstSatz > 0 ? `<tr><td>MWST ${config.mwstSatz}%</td><td class="r">${chf(mwst)}</td></tr>` : ""}
  <tr class="total"><td>Total</td><td class="r">CHF ${chf(total)}</td></tr>
</table>

<h2>Zahlungsbedingungen</h2>
<p>50% bei Auftragserteilung, 50% bei Aufschaltung der Webseite. Zahlbar innert 30 Tagen.</p>
${o.projekt.zeitrahmen ? `<h2>Zeitrahmen</h2><p>${esc(o.projekt.zeitrahmen)}</p>` : ""}

<p>Wir freuen uns auf Ihren Auftrag. Bei Fragen sind wir gerne für Sie da.</p>
<p>Freundliche Grüsse<br>${esc(f.inhaber)}<br>${esc(f.name)}</p>

<div class="sig"><div>Ort, Datum</div><div>Unterschrift Kunde (Auftrag erteilt)</div></div>
<button class="btn" onclick="print()">Als PDF speichern / drucken</button>
</body></html>`;
}
