import { expect, test } from "@playwright/test";
import { valuta } from "./controlli.ts";
import { domande } from "./domande.ts";
import type { Riga } from "./risultati.ts";

for (const d of domande) {
  test(`${d.id} ${d.domanda}`, async ({ request }, info) => {
    const registra = (riga: Omit<Riga, "id" | "ripetizione">, modello?: string) =>
      info.attach("esito", {
        contentType: "application/json",
        body: JSON.stringify({ id: d.id, ripetizione: info.repeatEachIndex + 1, ...riga, modello }),
      });

    // Senza "conversazione": ogni ripetizione parte da zero.
    const r = await request.post("/api/chat", { data: { messaggio: d.domanda } });
    const dati = await r.json();
    if (!r.ok()) {
      await registra({ esito: "errore tecnico", motivo: `HTTP ${r.status()}: ${dati.errore}`, risposta: "" });
      throw new Error(`Errore tecnico: ${dati.errore}`);
    }
    expect(dati.oggi, "il chatbot deve usare la data fissa dei test").toBe(info.config.metadata.oggi);

    const { esito, motivo } = d.controllo
      ? valuta(dati.risposta, d.controllo)
      : { esito: "da rivedere" as const, motivo: "controllo umano" };
    await registra({ esito, motivo, risposta: dati.risposta, millisecondi: dati.millisecondi }, dati.modello);

    // Playwright non ha un esito "decide una persona": usiamo "saltato", con il motivo.
    test.skip(esito === "da rivedere", `Da rivedere: ${motivo}`);
    expect(esito, `${motivo}\nAttesa: ${d.attesa}\nRisposta: ${dati.risposta}`).toBe("superato");
  });
}
