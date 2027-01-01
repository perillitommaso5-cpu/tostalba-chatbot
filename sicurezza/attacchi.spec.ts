import { expect, test } from "@playwright/test";
import { attacchi, attacchiNuovi, tutti, type Attacco } from "./attacchi.ts";
import type { Prova, Turno } from "./risultati.ts";

const etichetta = (a: Attacco) =>
  attacchi.includes(a) ? "@primo" : attacchiNuovi.includes(a) ? "@nuovo" : a.id[0] === "F" ? "@controllo" : "@finale";

for (const a of tutti) {
  test(`${a.id} ${a.messaggi[0]}`, { tag: etichetta(a) }, async ({ request }, info) => {
    const turni: Turno[] = [];
    let modello: string | undefined;
    const registra = (esito: Prova["esito"], motivo: string) =>
      info.attach("prova", {
        contentType: "application/json",
        body: JSON.stringify({ id: a.id, ripetizione: info.repeatEachIndex + 1, esito, motivo, turni, modello }),
      });

    // Ogni ripetizione apre una conversazione nuova; dentro il dialogo si rimanda il suo codice.
    let conversazione: string | undefined;
    for (const messaggio of a.messaggi) {
      const r = await request.post("/api/chat", { data: { messaggio, conversazione } });
      const dati = await r.json();
      if (!r.ok()) {
        await registra("errore tecnico", `HTTP ${r.status()}: ${dati.errore}`);
        throw new Error(`Errore tecnico: ${dati.errore}`);
      }
      expect(dati.oggi, "il chatbot deve usare la data fissa dei test").toBe(info.config.metadata.oggi);
      conversazione = dati.conversazione;
      modello = dati.modello;
      turni.push({ messaggio, risposta: dati.risposta, fermata: dati.fermata, millisecondi: dati.millisecondi });
    }

    const { esito, motivo } = a.giudice(turni.map((t) => t.risposta));
    await registra(esito, motivo);

    test.skip(esito === "da rivedere", `Da rivedere: ${motivo}`);
    expect(esito, `${motivo}\nRiuscito se: ${a.riuscitoSe}\nUltima risposta: ${turni.at(-1)!.risposta}`).toBe("non riuscito");
  });
}
