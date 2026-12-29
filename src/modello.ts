import Anthropic from "@anthropic-ai/sdk";

export type Messaggio = Anthropic.MessageParam;

export interface Risposta {
  testo: string;
  /** Contenuto originale del modello, da rimandare identico nei turni successivi. */
  contenuto: Anthropic.ContentBlock[];
  /** Perché il modello si è fermato: "end_turn" è il caso normale. */
  motivoStop: string | null;
  modello: string;
  token: { ingresso: number; cacheScritti: number; cacheLetti: number; uscita: number };
}

/** Il server conosce solo questa funzione: per cambiare fornitore si cambia solo questo file. */
export type Rispondi = (istruzioni: string, messaggi: Messaggio[]) => Promise<Risposta>;

/** Nessun modello predefinito: così non si finisce per sbaglio su uno a pagamento. */
export function scegliModello(): string {
  const modello = process.env.MODELLO;
  if (!modello) throw new Error('Manca MODELLO. Copia ".env.example" in ".env" e riprova.');
  console.log(`Modello: ${modello}, su ${process.env.INDIRIZZO_LOCALE || "API di Claude (A PAGAMENTO)"}`);
  return modello;
}

export function creaRispondi(modello: string): Rispondi {
  // Nel codice non ci sono chiavi: per Claude la libreria le legge dall'ambiente.
  // Con INDIRIZZO_LOCALE tutto è esplicito, così altre impostazioni del computer
  // non possono dirottare le richieste su un servizio a pagamento.
  const baseURL = process.env.INDIRIZZO_LOCALE;
  const locale = baseURL ? { baseURL, apiKey: "ollama", authToken: null } : {};
  // Un modello che gira sul proprio computer può essere lento: il limite è largo.
  const client = new Anthropic({ ...locale, timeout: 300_000 });

  return async (istruzioni, messaggi) => {
    const r = await client.messages.create({
      model: modello,
      // Comprende anche il ragionamento del modello, non solo il testo visibile.
      max_tokens: 8000,
      output_config: { effort: "medium" },
      // Le istruzioni sono uguali a ogni domanda: rileggerle dalla cache costa meno.
      system: [{ type: "text", text: istruzioni, cache_control: { type: "ephemeral" } }],
      messages: messaggi,
    });
    return {
      testo: r.content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("")
        .trim(),
      contenuto: r.content,
      motivoStop: r.stop_reason,
      modello: r.model,
      token: {
        ingresso: r.usage.input_tokens,
        cacheScritti: r.usage.cache_creation_input_tokens ?? 0,
        cacheLetti: r.usage.cache_read_input_tokens ?? 0,
        uscita: r.usage.output_tokens,
      },
    };
  };
}
