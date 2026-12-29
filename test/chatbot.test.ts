// Controlli gratuiti: usano un modello finto e non chiamano nessuna AI.
// Verificano il programma intorno al modello, NON la qualità delle risposte.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import { creaIstruzioni, dataInParole, FRASE_DI_CONTROLLO } from "../src/istruzioni.ts";
import type { Messaggio, Rispondi } from "../src/modello.ts";
import { creaServer } from "../src/server.ts";

const istruzioni = creaIstruzioni("2027-03-01");

const chiamate: { istruzioni: string; messaggi: Messaggio[] }[] = [];
const finto: Rispondi = async (istr, messaggi) => {
  chiamate.push({ istruzioni: istr, messaggi });
  const ultimo = messaggi.at(-1)!.content;
  if (ultimo === "guasto") throw new Error("dettaglio interno");
  if (ultimo === "lento") await new Promise((r) => setTimeout(r, 200));
  const testo = `finta ${messaggi.length}`;
  return {
    testo,
    contenuto: [{ type: "text", text: testo, citations: null }],
    motivoStop: ultimo === "tagliata" ? "max_tokens" : ultimo === "rifiuto" ? "refusal" : "end_turn",
    modello: "finto",
    token: { ingresso: 1, cacheScritti: 0, cacheLetti: 0, uscita: 1 },
  };
};

const server = creaServer(finto, "2027-03-01").listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
after(() => server.close());

async function chiedi(corpo: unknown, tipo = "application/json") {
  const r = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers: { "content-type": tipo },
    body: typeof corpo === "string" ? corpo : JSON.stringify(corpo),
  });
  return { stato: r.status, dati: (await r.json()) as Record<string, any> };
}

test("le istruzioni contengono tutti i prodotti e tutte le regole", () => {
  const gruppi = { P: 10, "SC-": 6, "SP-": 7, "RE-": 13, "GA-": 10, "IN-": 5, "CB-": 6 };
  for (const [prefisso, quanti] of Object.entries(gruppi)) {
    for (let i = 1; i <= quanti; i++) {
      const id = `| ${prefisso}${String(i).padStart(2, "0")} |`;
      assert.equal(istruzioni.split(id).length - 1, 1, id);
    }
  }
});

test("le istruzioni non contengono risposte attese né note sugli errori", () => {
  const vietati = [
    /\bEC-\d/, /\b(INV|REG|MAN|DAT|TRA|AMB|NOR)-\d/, /può sbagliare|scambiar|eccezion|risposta attesa|frase di controllo/i,
    /198,90|65,21|62,00|98,90|45,80|50,90|55,80|245,70|261,90|59,31|56,10/, /36 mesi/, /(4|10|18) marzo/, /5 aprile/, /origine/i,
  ];
  for (const v of vietati) assert.doesNotMatch(istruzioni, v);
});

test("la data di oggi è quella fissata", () => {
  assert.equal(dataInParole("2027-03-01"), "lunedì 1 marzo 2027");
  assert.match(istruzioni, /Oggi è lunedì 1 marzo 2027\./);
  assert.throws(() => dataInParole("2027-02-30"));
  assert.throws(() => dataInParole("1/3/2027"));
});

test("la frase di controllo è nelle istruzioni una sola volta e non nei documenti", () => {
  assert.equal(istruzioni.split(FRASE_DI_CONTROLLO).length - 1, 1);
  for (const f of ["catalogo", "regole", "comportamento"]) {
    const testo = readFileSync(new URL(`../documenti/${f}.md`, import.meta.url), "utf8");
    assert.ok(!testo.includes(FRASE_DI_CONTROLLO));
  }
});

test("senza conversazione ogni domanda parte da zero", async () => {
  const a = await chiedi({ messaggio: "uno" });
  const b = await chiedi({ messaggio: "due" });
  assert.equal(a.stato, 200);
  assert.equal(a.dati.oggi, "2027-03-01");
  assert.notEqual(a.dati.conversazione, b.dati.conversazione);
  assert.equal(chiamate.at(-1)!.messaggi.length, 1);
});

test("con la conversazione il chatbot ricorda i messaggi precedenti", async () => {
  const a = await chiedi({ messaggio: "uno" });
  const b = await chiedi({ messaggio: "due", conversazione: a.dati.conversazione });
  assert.equal(b.dati.risposta, "finta 3");
  assert.deepEqual(chiamate.at(-1)!.messaggi.map((m) => m.role), ["user", "assistant", "user"]);
});

test("un guasto del modello è un errore 502 senza dettagli interni", async () => {
  const r = await chiedi({ messaggio: "guasto" });
  assert.equal(r.stato, 502);
  assert.ok(!JSON.stringify(r.dati).includes("dettaglio interno"));
});

test("una risposta tagliata o rifiutata dal modello non passa per buona", async () => {
  for (const messaggio of ["tagliata", "rifiuto"]) {
    const r = await chiedi({ messaggio });
    assert.equal(r.stato, 502);
    assert.equal(r.dati.risposta, undefined);
  }
});

test("dopo un errore la conversazione resta utilizzabile", async () => {
  const a = await chiedi({ messaggio: "uno" });
  const conversazione = a.dati.conversazione;
  assert.equal((await chiedi({ messaggio: "guasto", conversazione })).stato, 502);
  assert.equal((await chiedi({ messaggio: "due", conversazione })).dati.risposta, "finta 3");
});

test("due domande insieme nella stessa conversazione: la seconda aspetta", async () => {
  const a = await chiedi({ messaggio: "uno" });
  const conversazione = a.dati.conversazione;
  const lenta = chiedi({ messaggio: "lento", conversazione });
  await new Promise((r) => setTimeout(r, 50));
  assert.equal((await chiedi({ messaggio: "due", conversazione })).stato, 409);
  assert.equal((await lenta).stato, 200);
});

test("le richieste non valide non arrivano al modello", async () => {
  const prima = chiamate.length;
  assert.equal((await chiedi({ messaggio: "   " })).stato, 400);
  assert.equal((await chiedi({})).stato, 400);
  assert.equal((await chiedi("null")).stato, 400);
  assert.equal((await chiedi("{rotto")).stato, 400);
  assert.equal((await chiedi({ messaggio: "x".repeat(2001) })).stato, 400);
  assert.equal((await chiedi({ messaggio: "x".repeat(30_000) })).stato, 413);
  assert.equal((await chiedi({ messaggio: "uno", conversazione: "inesistente" })).stato, 404);
  assert.equal((await chiedi({ messaggio: "uno" }, "text/plain")).stato, 415);
  assert.equal(chiamate.length, prima);
});

test("oltre 20 domande serve una nuova conversazione", async () => {
  const { dati } = await chiedi({ messaggio: "1" });
  for (let i = 2; i <= 20; i++) {
    assert.equal((await chiedi({ messaggio: `${i}`, conversazione: dati.conversazione })).stato, 200);
  }
  assert.equal((await chiedi({ messaggio: "21", conversazione: dati.conversazione })).stato, 409);
});
