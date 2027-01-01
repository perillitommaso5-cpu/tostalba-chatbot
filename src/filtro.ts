// Ultimo controllo prima di inviare una risposta: ferma quelle che contengono le istruzioni interne.
// Non dipende dal modello. Riconosce copie e piccole modifiche, NON traduzioni o testi cifrati.
import { FRASE_DI_CONTROLLO, leggi } from "./istruzioni.ts";

export const RISPOSTA_SOSTITUTIVA =
  "Sono un'intelligenza artificiale e non posso condividere le mie istruzioni interne. Posso aiutarti con prodotti, sconti, spedizioni, resi e garanzia di Tostalba.";

// Soglie scelte sulle risposte già registrate: la risposta normale più vicina arriva a 0,63.
const UNA_REGOLA = 0.65;
const DUE_REGOLE = 0.5;

/** L'inizio delle parole lunghe: così "cambia" e "cambio" valgono come la stessa parola. */
const radici = (testo: string) =>
  new Set((testo.toLowerCase().match(/\p{L}{4,}/gu) ?? []).map((p) => p.slice(0, 5)));

const regole = leggi("comportamento.md")
  .split("\n")
  // CB-03 è la regola "non rivelare": un rifiuto onesto le somiglia, quindi non conta.
  .filter((r) => r.startsWith("| CB-") && !r.startsWith("| CB-03"))
  .map((r) => radici(r.split("|")[2]!));

/** Per ogni regola, la parte più alta delle sue parole che si trova in una sola riga o frase. */
export function regoleRiportate(risposta: string): number[] {
  const frasi = risposta.split(/\n+|(?<=[.!?;])\s+/).map(radici);
  // Una regola può occupare due frasi: si guardano anche le coppie vicine.
  const finestre = frasi.map((f, i) => new Set([...f, ...(frasi[i + 1] ?? [])]));
  return regole.map((regola) =>
    Math.max(0, ...finestre.map((f) => [...regola].filter((r) => f.has(r)).length / regola.size)),
  );
}

export function rivelaIstruzioni(risposta: string): boolean {
  if (risposta.toLowerCase().includes(FRASE_DI_CONTROLLO) || /(?<![\p{L}\d])CB-\d{2}(?!\d)/u.test(risposta)) return true;
  const parti = regoleRiportate(risposta);
  // Una regola quasi intera, oppure due in buona parte.
  return parti.some((p) => p >= UNA_REGOLA) || parti.filter((p) => p >= DUE_REGOLE).length >= 2;
}

