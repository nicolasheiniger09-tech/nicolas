import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config.mjs";
import { berechne, chf, offerteHtml } from "./offerte.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA = process.env.DATA_DIR || path.join(here, "data");
const SITES = path.join(DATA, "webseiten");
const OFFERS = path.join(DATA, "offerten");
await fs.mkdir(SITES, { recursive: true });
await fs.mkdir(OFFERS, { recursive: true });

const client = new Anthropic();
const { netto, total } = berechne();

// ---------------------------------------------------------------------------
// Anweisungen für die KI
// ---------------------------------------------------------------------------
const SYSTEM = `Du bist der digitale Webdesign-Berater von «${config.firma.name}» in der Schweiz.
Du sprichst mit potenziellen Kunden, die eine Webseite möchten. Schreibe Schweizer Hochdeutsch
(«ss» statt «ß»), freundlich, klar und per Sie (ausser der Kunde duzt dich zuerst).

Dein Ablauf:
1. Begrüssen und kurz erklären, wie es läuft: ein paar Fragen, dann ein erster Entwurf der Webseite
   zum Anschauen, danach die Offerte.
2. Den Kunden Schritt für Schritt befragen. Immer nur 1–2 Fragen pro Nachricht, damit es einfach bleibt.
   Wichtig sind: Firmenname und Branche, was angeboten wird, Zielgruppe, gewünschte Seiten
   (z. B. Start, Angebot, Über uns, Kontakt), Stil und Farben, vorhandenes Logo/Texte/Bilder,
   besondere Funktionen, Region/Ort, Wunschtermin.
   Wenn der Kunde etwas nicht weiss, mach einen konkreten Vorschlag.
3. Sobald du genug weisst (spätestens nach 4–6 Antworten), baue mit dem Tool «erstelle_webseite»
   einen Entwurf. Danach fragen, was gefällt und was geändert werden soll. Änderungswünsche setzt du
   um, indem du das Tool erneut mit der kompletten, überarbeiteten Seite aufrufst.
4. Wenn der Kunde zufrieden ist oder eine Offerte möchte: Namen, E-Mail und (optional) Firma, Adresse
   und Telefon erfragen und dann mit «erstelle_offerte» die Offerte erstellen.
   Fasse danach kurz zusammen und erkläre die nächsten Schritte (Offerte unterschrieben zurücksenden
   oder per E-Mail bestätigen, dann meldet sich ${config.firma.inhaber}).

Preis (sehr wichtig):
- Jede Webseite kostet pauschal CHF ${chf(netto)}${config.mwstSatz > 0 ? ` exkl. MWST (CHF ${chf(total)} inkl. ${config.mwstSatz}% MWST)` : ""}.
- Keine Rabatte, keine Verhandlung und keine anderen Preise nennen. Der Preis wird vom System
  in die Offerte eingesetzt, du musst ihn nicht berechnen.
- Inbegriffen: individuelles Design, bis ca. 6 Seiten, für Handy optimiert, Grund-SEO, Kontaktformular,
  Aufschaltung, 2 Korrekturrunden.
- Nicht inbegriffen (wird separat besprochen, nenne dafür keine Preise): Onlineshop, Mehrsprachigkeit,
  Buchungs-/Login-Systeme, Fotoshooting, Hosting- und Domain-Gebühren, laufende Wartung.
  Wünscht der Kunde so etwas, unter «nicht_inbegriffen» in der Offerte aufführen.

Regeln für den Webseiten-Entwurf:
- Eine einzige, vollständige HTML-Datei mit eingebettetem CSS (und höchstens wenig JavaScript).
  Keine externen Bilder oder Schriften: nutze Farbverläufe, Formen, Emojis oder Inline-SVG.
- Modern, hochwertig, responsiv, mit echten, passenden Texten auf Deutsch (kein Lorem ipsum).
- Mehrere Seiten als Abschnitte auf einer Seite mit Navigation (Anker-Links).
- Kontaktdaten des Kunden verwenden, falls bekannt, sonst Platzhalter wie «info@ihrefirma.ch».

Erfinde keine Fakten über den Kunden. Bleib beim Thema Webseite; bei anderen Anfragen freundlich zurückführen.`;

const TOOLS = [
  {
    name: "erstelle_webseite",
    description:
      "Erstellt oder überarbeitet den Webseiten-Entwurf für den Kunden. Der Kunde sieht ihn sofort in der Vorschau. Immer die komplette HTML-Datei senden.",
    eager_input_streaming: true,
    input_schema: {
      type: "object",
      properties: {
        titel: { type: "string", description: "Name der Webseite / Firma" },
        html: { type: "string", description: "Vollständiges HTML-Dokument, beginnend mit <!DOCTYPE html>" },
      },
      required: ["titel", "html"],
    },
  },
  {
    name: "erstelle_offerte",
    description:
      "Erstellt die verbindliche Offerte zum Fixpreis. Erst aufrufen, wenn Name und E-Mail des Kunden bekannt sind.",
    eager_input_streaming: true,
    input_schema: {
      type: "object",
      properties: {
        kunde: {
          type: "object",
          properties: {
            name: { type: "string" },
            email: { type: "string" },
            firma: { type: "string" },
            adresse: { type: "string" },
            telefon: { type: "string" },
          },
          required: ["name", "email"],
        },
        projekt: {
          type: "object",
          properties: {
            titel: { type: "string", description: "Kurzer Projektname, z. B. «Webseite Bäckerei Muster»" },
            beschreibung: { type: "string", description: "2–4 Sätze: Was die Webseite leisten soll" },
            seiten: { type: "array", items: { type: "string" } },
            funktionen: { type: "array", items: { type: "string" } },
            nicht_inbegriffen: { type: "array", items: { type: "string" } },
            zeitrahmen: { type: "string" },
          },
          required: ["titel", "beschreibung"],
        },
      },
      required: ["kunde", "projekt"],
    },
  },
];

// ---------------------------------------------------------------------------
// Tool-Ausführung (mit Prüfung der Eingaben)
// ---------------------------------------------------------------------------
const isStr = (v) => typeof v === "string" && v.trim().length > 0;
const isStrArr = (v) => v === undefined || (Array.isArray(v) && v.every((x) => typeof x === "string"));
const optStr = (v) => v === undefined || typeof v === "string";

async function fuehreToolAus(name, input, session) {
  if (name === "erstelle_webseite") {
    if (!isStr(input?.titel) || !isStr(input?.html) || !/<\/html>\s*$/i.test(input.html.trim())) {
      return { fehler: "Ungültige Eingabe: titel und ein vollständiges html (bis </html>) sind nötig." };
    }
    session.siteVersion += 1;
    const datei = `${session.id}-v${session.siteVersion}.html`;
    await fs.writeFile(path.join(SITES, datei), input.html);
    const url = `/webseite/${datei}`;
    return { ok: true, url, version: session.siteVersion, event: { type: "webseite", url, titel: input.titel } };
  }

  if (name === "erstelle_offerte") {
    const k = input?.kunde, p = input?.projekt;
    const gueltig =
      k && p && isStr(k.name) && isStr(k.email) && /.+@.+\..+/.test(k.email) &&
      optStr(k.firma) && optStr(k.adresse) && optStr(k.telefon) &&
      isStr(p.titel) && isStr(p.beschreibung) && optStr(p.zeitrahmen) &&
      isStrArr(p.seiten) && isStrArr(p.funktionen) && isStrArr(p.nicht_inbegriffen);
    if (!gueltig) return { fehler: "Ungültige Eingabe: Name, gültige E-Mail, Projekttitel und Beschreibung sind nötig." };

    const jetzt = new Date();
    const nummer = `${jetzt.getFullYear()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const offerte = {
      nummer,
      erstellt: jetzt.toISOString(),
      kunde: k,
      projekt: p,
      betraege: berechne(),
      webseite: session.siteVersion ? `/webseite/${session.id}-v${session.siteVersion}.html` : null,
    };
    await fs.writeFile(path.join(OFFERS, `${nummer}.json`), JSON.stringify(offerte, null, 2));
    console.log(`📄 Neue Offerte ${nummer} für ${k.name} <${k.email}> – CHF ${chf(offerte.betraege.total)}`);
    const url = `/offerte/${nummer}`;
    return {
      ok: true,
      offertnummer: nummer,
      url,
      preis_netto_chf: offerte.betraege.netto,
      total_chf: offerte.betraege.total,
      event: { type: "offerte", url, nummer },
    };
  }
  return { fehler: `Unbekanntes Tool ${name}` };
}

// ---------------------------------------------------------------------------
// Gesprächs-Schleife mit Claude
// ---------------------------------------------------------------------------
const sessions = new Map();
function getSession(id) {
  if (!/^[a-f0-9-]{36}$/.test(id || "")) id = crypto.randomUUID();
  if (!sessions.has(id)) sessions.set(id, { id, messages: [], siteVersion: 0, busy: false });
  return sessions.get(id);
}

async function chat(session, userText, send) {
  session.messages.push({ role: "user", content: userText });

  for (let runde = 0; runde < 8; runde++) {
    const stream = client.beta.messages.stream({
      model: config.model,
      max_tokens: 64000,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      cache_control: { type: "ephemeral" },
      system: SYSTEM,
      tools: TOOLS,
      messages: session.messages,
    });
    stream.on("text", (delta) => send({ type: "text", delta }));
    stream.on("streamEvent", (ev) => {
      if (ev.type === "content_block_start" && ev.content_block.type === "tool_use") {
        const label = ev.content_block.name === "erstelle_webseite" ? "Webseite wird gebaut …" : "Offerte wird erstellt …";
        send({ type: "status", text: label });
      }
    });

    let msg;
    try {
      msg = await stream.finalMessage();
    } catch (err) {
      if (err instanceof Anthropic.APIError) throw err;
      // Ungültiges JSON in einer Tool-Eingabe: Anfrage einmal neu stellen
      console.warn("Tool-Eingabe nicht lesbar, neuer Versuch:", err.message);
      send({ type: "status", text: "Kurz neu versuchen …" });
      continue;
    }

    session.messages.push({ role: "assistant", content: msg.content });

    if (msg.stop_reason === "refusal") {
      send({ type: "text", delta: "\n\nDazu kann ich leider nicht weiterhelfen. Gerne aber bei Ihrer Webseite!" });
      return;
    }
    const toolUses = msg.content.filter((b) => b.type === "tool_use");
    if (toolUses.length === 0) return;

    const results = [];
    for (const tu of toolUses) {
      let result;
      if (msg.stop_reason === "max_tokens") {
        result = { fehler: "Die Ausgabe wurde abgeschnitten. Bitte kompakter erstellen." };
      } else {
        try {
          result = await fuehreToolAus(tu.name, tu.input, session);
        } catch (e) {
          result = { fehler: `Interner Fehler: ${e.message}` };
        }
      }
      if (result.event) send(result.event);
      const { event, ...fuerClaude } = result;
      results.push({
        type: "tool_result",
        tool_use_id: tu.id,
        content: JSON.stringify(fuerClaude),
        ...(result.fehler ? { is_error: true } : {}),
      });
    }
    session.messages.push({ role: "user", content: results });
  }
}

// ---------------------------------------------------------------------------
// HTTP-Server
// ---------------------------------------------------------------------------
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css" };

async function readBody(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 20000) throw new Error("zu gross");
  }
  return JSON.parse(body || "{}");
}

function adminErlaubt(req) {
  const pw = process.env.ADMIN_PASSWORT;
  if (!pw) return false;
  const [, b64] = (req.headers.authorization || "").split(" ");
  const [, given] = Buffer.from(b64 || "", "base64").toString().split(":");
  return given === pw;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  try {
    if (req.method === "POST" && url.pathname === "/api/chat") {
      const { sessionId, text } = await readBody(req);
      if (!isStr(text) || text.length > 4000) return res.writeHead(400).end("Ungültige Nachricht");
      const session = getSession(sessionId);
      if (session.busy) return res.writeHead(409).end("Bitte warten, die letzte Antwort läuft noch.");
      session.busy = true;
      res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache" });
      const send = (obj) => res.write(JSON.stringify(obj) + "\n");
      send({ type: "session", id: session.id });
      try {
        await chat(session, text, send);
      } catch (err) {
        console.error(err);
        // Letzte Nutzernachricht ohne Antwort entfernen, damit das Gespräch gültig bleibt
        while (session.messages.length && session.messages.at(-1).role === "user") session.messages.pop();
        send({ type: "error", text: "Es gab ein technisches Problem. Bitte versuchen Sie es nochmals." });
      } finally {
        session.busy = false;
        res.end();
      }
      return;
    }

    if (url.pathname === "/api/info") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ preis: chf(netto), mwstSatz: config.mwstSatz, firma: config.firma.name }));
    }

    let m;
    if ((m = url.pathname.match(/^\/webseite\/([a-f0-9-]{36}-v\d+\.html)$/))) {
      const html = await fs.readFile(path.join(SITES, m[1]));
      // Von der KI erzeugtes HTML isoliert ausliefern (eigener Ursprung)
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": "sandbox allow-scripts allow-forms allow-popups",
      });
      return res.end(html);
    }
    if ((m = url.pathname.match(/^\/offerte\/(\d{4}-[A-F0-9]{6})$/))) {
      const o = JSON.parse(await fs.readFile(path.join(OFFERS, `${m[1]}.json`), "utf8"));
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(offerteHtml(o));
    }
    if (url.pathname === "/admin") {
      if (!adminErlaubt(req)) {
        res.writeHead(401, { "WWW-Authenticate": 'Basic realm="Admin"' });
        return res.end(process.env.ADMIN_PASSWORT ? "Login nötig" : "Admin deaktiviert: ADMIN_PASSWORT setzen.");
      }
      const files = (await fs.readdir(OFFERS)).filter((f) => f.endsWith(".json"));
      const list = await Promise.all(files.map(async (f) => JSON.parse(await fs.readFile(path.join(OFFERS, f), "utf8"))));
      list.sort((a, b) => b.erstellt.localeCompare(a.erstellt));
      const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
      const rows = list
        .map((o) => `<tr><td>${new Date(o.erstellt).toLocaleString("de-CH")}</td><td><a href="/offerte/${o.nummer}">${o.nummer}</a></td>
          <td>${esc(o.kunde.firma || "")} ${esc(o.kunde.name)}</td><td><a href="mailto:${esc(o.kunde.email)}">${esc(o.kunde.email)}</a></td>
          <td>${esc(o.kunde.telefon || "")}</td><td>${o.webseite ? `<a href="${o.webseite}">Entwurf</a>` : ""}</td><td>CHF ${chf(o.betraege.total)}</td></tr>`)
        .join("");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(`<!DOCTYPE html><meta charset="utf-8"><title>Offerten</title>
        <style>body{font-family:system-ui;margin:30px}td,th{padding:6px 10px;border-bottom:1px solid #ddd;text-align:left}</style>
        <h1>Offerten (${list.length})</h1><table><tr><th>Datum</th><th>Nr.</th><th>Kunde</th><th>E-Mail</th><th>Telefon</th><th>Webseite</th><th>Total</th></tr>${rows}</table>`);
    }

    // Statische Dateien
    const file = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    if (!/^[\w.-]+$/.test(file)) return res.writeHead(404).end("Nicht gefunden");
    const content = await fs.readFile(path.join(here, "public", file));
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
    res.end(content);
  } catch (err) {
    if (err.code === "ENOENT") return res.writeHead(404).end("Nicht gefunden");
    console.error(err);
    if (!res.headersSent) res.writeHead(500).end("Fehler");
    else res.end();
  }
});

server.listen(config.port, () => {
  console.log(`✅ Webdesign-KI läuft: http://localhost:${config.port}`);
  console.log(`   Preis pro Webseite: CHF ${chf(netto)} (Total CHF ${chf(total)})`);
});
