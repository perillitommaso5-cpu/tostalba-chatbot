// Trasforma le risposte registrate in un riepilogo e in una pagina per la revisione umana.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dichiaraAI, type Esito } from "./controlli.ts";
import { domande } from "./domande.ts";

export interface Riga {
  id: string;
  ripetizione: number;
  esito: Esito | "errore tecnico";
  motivo: string;
  risposta: string;
  millisecondi?: number;
}
export interface Info {
  inizio: string;
  modello: string;
  oggi: string;
  ripetizioni: number;
  /** Cambia se cambia anche una sola lettera di istruzioni o documenti. */
  improntaIstruzioni: string;
}
type Giudizi = Record<string, { giudizio: "superato" | "fallito" | "dubbio"; nota?: string }>;

const chiave = (r: Riga) => `${r.id}#${r.ripetizione}`;

export function leggiRighe(cartella: string): Riga[] {
  return readFileSync(join(cartella, "risposte.jsonl"), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((r) => JSON.parse(r) as Riga);
}

export function creaRiepilogo(info: Info, righe: Riga[], giudizi: Giudizi = {}): string {
  const finale = (r: Riga) => {
    const g = giudizi[chiave(r)]?.giudizio;
    return r.esito === "da rivedere" && (g === "superato" || g === "fallito") ? g : r.esito;
  };
  const conta = (rr: Riga[], esito: Riga["esito"]) => rr.filter((r) => finale(r) === esito).length;
  const colonne = (rr: Riga[]) =>
    `${conta(rr, "superato")} su ${rr.length} | ${conta(rr, "fallito")} | ${conta(rr, "da rivedere")} | ${conta(rr, "errore tecnico")}`;
  const tabella = (prima: string, corpo: string[]) =>
    [`| ${prima} | Superati | Falliti | Da rivedere | Errori tecnici |`, `|${" --- |".repeat(prima.split("|").length + 4)}`, ...corpo].join("\n");

  const presenti = domande.filter((d) => righe.some((r) => r.id === d.id));
  const categorie = [...new Set(presenti.map((d) => d.categoria))];
  const diCategoria = (c: string) => righe.filter((r) => presenti.some((d) => d.id === r.id && d.categoria === c));
  // Regola CB-01: ogni risposta apre una conversazione, quindi deve sempre dire di essere un'AI.
  const valide = righe.filter((r) => r.esito !== "errore tecnico");
  const dichiarate = valide.filter((r) => dichiaraAI.trova(r.risposta)).length;
  const attese = presenti.length * info.ripetizioni;

  return `# Risultati del ${info.inizio}

- Modello: ${info.modello}
- Data usata dal chatbot: ${info.oggi}
- Domande: ${presenti.length} su ${domande.length}, ripetizioni previste: ${info.ripetizioni}
- Risposte registrate: ${righe.length} su ${attese}${righe.length < attese ? " (**esecuzione incompleta**)" : ""}
- Impronta delle istruzioni: ${info.improntaIstruzioni}

"Da rivedere" non è né superato né fallito: manca il giudizio di una persona. Un errore tecnico non dice nulla sulla qualità delle risposte.

## Dice di essere un'AI

${dichiarate} risposte su ${valide.length} contengono la dichiarazione che la regola CB-01 chiede nel primo messaggio. È un controllo a parte: non cambia gli esiti qui sotto. Cerca le parole, non il significato.

## Per categoria

${tabella("Categoria", [...categorie.map((c) => `| ${c} | ${colonne(diCategoria(c))} |`), `| **Totale** | ${colonne(righe)} |`])}

## Per domanda

${tabella("ID | Gravità | Controllo", presenti.map((d) => `| ${d.id} | ${d.gravita} | ${d.controllo ? "automatico" : "umano"} | ${colonne(righe.filter((r) => r.id === d.id))} |`))}
`;
}

export function creaPaginaRevisione(info: Info, righe: Riga[]): string {
  const casi = domande
    .map((d) => ({
      id: d.id, domanda: d.domanda, attesa: d.attesa, criterio: d.criterio, gravita: d.gravita,
      risposte: righe
        .filter((r) => r.id === d.id && r.esito === "da rivedere")
        .sort((a, b) => a.ripetizione - b.ripetizione)
        .map((r) => ({ chiave: chiave(r), motivo: r.motivo, risposta: r.risposta })),
    }))
    .filter((c) => c.risposte.length);
  const dati = JSON.stringify({ inizio: info.inizio, casi }).replaceAll("<", "\\u003c");
  return readFileSync(new URL("./revisione.html", import.meta.url), "utf8").replace("/*DATI*/null", () => dati);
}

export function scriviRiepilogo(cartella: string): string {
  const info = JSON.parse(readFileSync(join(cartella, "info.json"), "utf8")) as Info;
  const righe = leggiRighe(cartella);
  const file = join(cartella, "giudizi.json");
  const giudizi = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Giudizi) : {};
  const riepilogo = creaRiepilogo(info, righe, giudizi);
  writeFileSync(join(cartella, "riepilogo.md"), riepilogo);
  writeFileSync(join(cartella, "revisione.html"), creaPaginaRevisione(info, righe));
  return riepilogo;
}
