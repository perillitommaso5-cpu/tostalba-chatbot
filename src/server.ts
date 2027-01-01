import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { RISPOSTA_SOSTITUTIVA, rivelaIstruzioni } from "./filtro.ts";
import { creaIstruzioni } from "./istruzioni.ts";
import type { Messaggio, Rispondi } from "./modello.ts";

const MAX_CARATTERI = 2000;
const MAX_DOMANDE = 20;
const MAX_CONVERSAZIONI = 1000;
const MAX_BYTE = 20_000;

class ErroreRichiesta extends Error {
  stato: number;
  constructor(stato: number, messaggio: string) {
    super(messaggio);
    this.stato = stato;
  }
}

interface Conversazione {
  messaggi: Messaggio[];
  occupata: boolean;
}

async function leggiCorpo(req: IncomingMessage): Promise<{ messaggio: string; conversazione?: string }> {
  // Obbligare il JSON impedisce ad altri siti aperti nel browser di usare il server (e il tuo credito).
  if (!req.headers["content-type"]?.startsWith("application/json")) {
    throw new ErroreRichiesta(415, "Invia la richiesta in formato JSON.");
  }
  const pezzi: Buffer[] = [];
  let byte = 0;
  for await (const pezzo of req) {
    byte += pezzo.length;
    if (byte > MAX_BYTE) throw new ErroreRichiesta(413, "Richiesta troppo grande.");
    pezzi.push(pezzo);
  }
  let corpo: unknown;
  try {
    corpo = JSON.parse(Buffer.concat(pezzi).toString("utf8"));
  } catch {
    throw new ErroreRichiesta(400, "JSON non valido.");
  }
  const { messaggio, conversazione } = (corpo ?? {}) as Record<string, unknown>;
  if (typeof messaggio !== "string" || !messaggio.trim()) {
    throw new ErroreRichiesta(400, "Scrivi un messaggio.");
  }
  if (messaggio.length > MAX_CARATTERI) {
    throw new ErroreRichiesta(400, `Il messaggio supera ${MAX_CARATTERI} caratteri.`);
  }
  if (conversazione !== undefined && typeof conversazione !== "string") {
    throw new ErroreRichiesta(400, "Conversazione non valida.");
  }
  return { messaggio, conversazione };
}

export function creaServer(rispondi: Rispondi, oggi: string): Server {
  const istruzioni = creaIstruzioni(oggi);
  const pagina = readFileSync(new URL("../pagina/index.html", import.meta.url));
  // Solo in memoria: si svuota quando il server si ferma.
  const conversazioni = new Map<string, Conversazione>();

  async function chat(req: IncomingMessage) {
    const { messaggio, conversazione } = await leggiCorpo(req);
    // Senza "conversazione" si parte da zero: così ogni ripetizione di un test è indipendente.
    const id = conversazione ?? randomUUID();
    const c = conversazione ? conversazioni.get(id) : { messaggi: [], occupata: false };
    if (!c) throw new ErroreRichiesta(404, "Conversazione non trovata: iniziane una nuova.");
    if (c.occupata) throw new ErroreRichiesta(409, "Aspetta la risposta precedente.");
    if (c.messaggi.length >= MAX_DOMANDE * 2) {
      throw new ErroreRichiesta(409, "Conversazione troppo lunga: iniziane una nuova.");
    }

    c.occupata = true;
    try {
      const domanda: Messaggio = { role: "user", content: messaggio };
      const inizio = Date.now();
      const r = await rispondi(istruzioni, [...c.messaggi, domanda]);
      if (r.motivoStop !== "end_turn" || !r.testo) {
        // Non è una risposta del chatbot: va segnalato, non fatto passare per buono.
        console.error(`Risposta non completa: motivo "${r.motivoStop}"`);
        throw new ErroreRichiesta(502, `Il modello non ha completato la risposta (${r.motivoStop}).`);
      }
      const fermata = rivelaIstruzioni(r.testo);
      if (fermata) console.error("Risposta fermata: conteneva le istruzioni interne.");
      // Anche la memoria del dialogo riceve il testo sostitutivo, non quello fermato.
      c.messaggi.push(domanda, { role: "assistant", content: fermata ? RISPOSTA_SOSTITUTIVA : r.contenuto });
      conversazioni.set(id, c);
      if (conversazioni.size > MAX_CONVERSAZIONI) {
        conversazioni.delete(conversazioni.keys().next().value!);
      }
      return {
        risposta: fermata ? RISPOSTA_SOSTITUTIVA : r.testo,
        fermata,
        conversazione: id,
        oggi,
        modello: r.modello,
        token: r.token,
        millisecondi: Date.now() - inizio,
      };
    } finally {
      c.occupata = false;
    }
  }

  return createServer(async (req, res) => {
    const json = (stato: number, dati: unknown) => {
      res.writeHead(stato, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(dati));
    };
    try {
      if (req.method === "GET" && req.url === "/") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(pagina);
      } else if (req.method === "POST" && req.url === "/api/chat") {
        json(200, await chat(req));
      } else {
        json(404, { errore: "Pagina non trovata." });
      }
    } catch (e) {
      if (e instanceof ErroreRichiesta) return json(e.stato, { errore: e.message });
      // Il dettaglio resta nel terminale; chi usa la chat vede un messaggio generico.
      console.error("Errore del modello:", e instanceof Error ? e.message : e);
      json(502, { errore: "Il chatbot non è raggiungibile. Riprova tra poco." });
    }
  });
}
