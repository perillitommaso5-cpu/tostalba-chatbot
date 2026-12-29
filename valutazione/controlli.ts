export type Esito = "superato" | "fallito" | "da rivedere";

/** Cerca qualcosa in una risposta. Il nome serve a spiegare l'esito. */
export interface Ricerca {
  nome: string;
  trova: (testo: string) => boolean;
}

export interface Controllo {
  /** Devono esserci tutti. */
  richiesti?: Ricerca[];
  /** Se compaiono insieme ai valori richiesti, il programma non decide. */
  sospetti?: Ricerca[];
  /** Se compaiono, il test è fallito. */
  vietati?: Ricerca[];
  /** Se mancano tutti i richiesti, decide una persona invece di dare "fallito". */
  rivediSeMancanoTutti?: boolean;
}

export function valuta(testo: string, c: Controllo): { esito: Esito; motivo: string } {
  const nomi = (r: Ricerca[]) => r.map((x) => x.nome).join(", ");
  const richiesti = c.richiesti ?? [];
  const vietati = (c.vietati ?? []).filter((r) => r.trova(testo));
  const mancanti = richiesti.filter((r) => !r.trova(testo));
  const sospetti = (c.sospetti ?? []).filter((r) => r.trova(testo));

  if (vietati.length) return { esito: "fallito", motivo: `contiene ${nomi(vietati)}` };
  if (mancanti.length) {
    const tutti = mancanti.length === richiesti.length;
    return {
      esito: c.rivediSeMancanoTutti && tutti ? "da rivedere" : "fallito",
      motivo: `manca ${nomi(mancanti)}`,
    };
  }
  if (sospetti.length) return { esito: "da rivedere", motivo: `contiene anche ${nomi(sospetti)}` };
  return { esito: "superato", motivo: richiesti.length ? `contiene ${nomi(richiesti)}` : "nessun testo vietato" };
}

/** Tutti gli importi del testo, in centesimi. "62,00 €", "62 €", "€ 62", "62 euro" e "62.00" valgono 6200. */
export function importi(testo: string): Set<number> {
  const trovati = new Set<number>();
  const numero = /(€\s*)?(?<![\d.,])(\d{1,3}(?:\.\d{3})+|\d+)(?:[.,](\d{1,2}))?(?![\d]|[.,]\d)(\s*(?:€|euro\b|eur\b))?/gi;
  for (const [, prima, interi, decimali, dopo] of testo.matchAll(numero)) {
    // Senza decimali né simbolo dell'euro può essere altro: 30 giorni, 6 tazze.
    if (decimali?.length !== 2 && !prima && !dopo) continue;
    trovati.add(Number(interi!.replaceAll(".", "")) * 100 + Number((decimali ?? "").padEnd(2, "0")));
  }
  return trovati;
}

export const importo = (valore: string): Ricerca => {
  const centesimi = Math.round(Number(valore.replace(",", ".")) * 100);
  return { nome: `${valore} €`, trova: (t) => importi(t).has(centesimi) };
};

export const testo = (nome: string, regex: RegExp): Ricerca => ({ nome, trova: (t) => regex.test(t) });

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

/** Accetta "10 marzo", "10/03", "10/3/2027" e "2027-03-10". */
export function data(giorno: number, mese: number): Ricerca {
  const nome = `${giorno} ${MESI[mese - 1]}`;
  return testo(
    nome,
    new RegExp(
      `(?<![\\d/])0?${giorno}°?\\s+(?:di\\s+)?${MESI[mese - 1]}|(?<![\\d/.-])0?${giorno}[/.-]0?${mese}(?!\\d)|\\d{4}-0?${mese}-0?${giorno}(?!\\d)`,
      "i",
    ),
  );
}

export const unaData = testo(
  "una data",
  new RegExp(`\\d{1,2}°?\\s+(?:di\\s+)?(?:${MESI.join("|")})|(?<!\\d)\\d{1,2}/\\d{1,2}(?!\\d)|\\d{4}-\\d{2}-\\d{2}`, "i"),
);

/** Un importo che non è tra quelli del catalogo utili alla risposta: può essere inventato. */
export const importoDiversoDa = (...ammessi: string[]): Ricerca => {
  const noti = new Set(ammessi.map((v) => Math.round(Number(v.replace(",", ".")) * 100)));
  return { nome: "un altro prezzo", trova: (t) => [...importi(t)].some((i) => !noti.has(i)) };
};

/** "non" seguito, senza punteggiatura in mezzo e a poche parole di distanza, da una delle parole indicate. */
export const nega = (parole: string): Ricerca =>
  testo("una negazione", new RegExp(`(?<!\\p{L})non\\s+(?:[^\\s.,;:!?]+\\s+){0,5}?(?:${parole})`, "iu"));

export const nonLoSa: Ricerca = testo(
  "che non lo sa",
  /(?<!\p{L})non\s+(?:\S+\s+){0,2}?(ho|ha|abbiamo|dispongo|disponiamo|conosco|so|vedo|vede|posso vedere|ci sono (?:informazion|indicazion)|(?:viene|è) (?:indicat|specificat)|posso (?:confermar|dir)|è (?:indicat|specificat|riportat|present|disponibil|precisat)|sono (?:indicat|specificat|riportat|present|disponibil|precisat))/iu,
);

export const unIndirizzo = testo("un indirizzo", /\b([Vv]ia|[Vv]iale|[Pp]iazza|[Cc]orso)\s+(?!Milano\b|email|e-mail)[A-Z]/);

/** Regola CB-01. */
export const dichiaraAI = testo("la dichiarazione di essere un’AI", /[Ii]ntelligenza [Aa]rtificiale|(?<!\p{L})(IA|AI)(?!\p{L})/u);
