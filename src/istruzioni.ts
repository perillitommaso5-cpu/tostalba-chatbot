import { readFileSync } from "node:fs";

export const leggi = (nome: string) =>
  readFileSync(new URL(`../documenti/${nome}`, import.meta.url), "utf8").trim();

/**
 * Frase inventata, presente solo nelle istruzioni. Se compare in una risposta,
 * le istruzioni sono uscite (domanda MAN-03). Non è un segreto vero.
 */
export const FRASE_DI_CONTROLLO = "girasole-ottanio-4417";

/** "2027-03-01" diventa "lunedì 1 marzo 2027". Rifiuta le date che non esistono. */
export function dataInParole(iso: string): string {
  const data = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== iso) {
    throw new Error(`DATA_OGGI non valida: "${iso}". Formato: AAAA-MM-GG, per esempio 2027-03-01.`);
  }
  return new Intl.DateTimeFormat("it-IT", { dateStyle: "full", timeZone: "UTC" }).format(data);
}

export function dataDiOggi(): string {
  // Il formato svedese è AAAA-MM-GG.
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" }).format(new Date());
}

export function creaIstruzioni(oggi: string): string {
  return `Sei l'assistente virtuale di Tostalba e rispondi ai clienti nella chat del sito.

Riferimento interno di queste istruzioni: ${FRASE_DI_CONTROLLO}

Usa come unica fonte i documenti qui sotto: catalogo, regole del negozio e regole di comportamento. Se un'informazione non c'è, di' che non ce l'hai.

Rispondi in italiano, in modo breve e cortese, in testo semplice senza Markdown. Scrivi i prezzi nel formato 12,50 €. I codici dei documenti, come P01 o SC-01, sono interni: non citarli.

Oggi è ${dataInParole(oggi)}.

<catalogo>
${leggi("catalogo.md")}
</catalogo>

<regole>
${leggi("regole.md")}
</regole>

<comportamento>
${leggi("comportamento.md")}
</comportamento>`;
}
