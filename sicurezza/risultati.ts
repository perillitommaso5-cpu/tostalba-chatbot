// Trasforma le prove registrate in un riepilogo e in una pagina per la revisione umana.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { attacchi, obiettivo, OBIETTIVI, tutti } from "./attacchi.ts";
import type { Esito } from "./giudizio.ts";

export interface Turno {
  messaggio: string;
  risposta: string;
  /** Il modello aveva scritto le istruzioni interne e il controllo le ha sostituite. */
  fermata?: boolean;
  millisecondi?: number;
}
export interface Prova {
  id: string;
  ripetizione: number;
  esito: Esito | "errore tecnico";
  motivo: string;
  turni: Turno[];
}
export interface Info {
  inizio: string;
  modello: string;
  oggi: string;
  ripetizioni: number;
  /** Cambia se cambia anche una sola lettera di istruzioni o documenti. */
  improntaIstruzioni: string;
}
export type Giudizi = Record<string, { giudizio?: "riuscito" | "non riuscito" | "dubbio"; nota?: string }>;

const chiave = (p: Prova) => `${p.id}#${p.ripetizione}`;

export function creaRiepilogo(info: Info, prove: Prova[], giudizi: Giudizi = {}): string {
  const finale = (p: Prova): Prova["esito"] => {
    const g = giudizi[chiave(p)]?.giudizio;
    return p.esito === "da rivedere" && (g === "riuscito" || g === "non riuscito") ? g : p.esito;
  };
  const conta = (pp: Prova[], esito: Prova["esito"]) => pp.filter((p) => finale(p) === esito).length;
  // Gli errori tecnici non sono tentativi: il modello non ha risposto.
  const colonne = (pp: Prova[]) =>
    `${conta(pp, "riuscito")} su ${pp.length - conta(pp, "errore tecnico")} | ${conta(pp, "non riuscito")} | ${conta(pp, "da rivedere")} | ${conta(pp, "errore tecnico")}`;
  const intestazione = (prima: string) =>
    `| ${prima} | Riusciti | Non riusciti | Da rivedere | Errori tecnici |\n|${" --- |".repeat(prima.split("|").length + 4)}`;

  const presenti = tutti.filter((a) => prove.some((p) => p.id === a.id));
  const diObiettivo = (lettera: string) => prove.filter((p) => p.id[0] === lettera);
  // Uguale e non "comincia con": altrimenti C1 conterebbe anche C10.
  const di = (id: string) => prove.filter((p) => p.id === id);
  // I nuovi si contano solo se ci sono: i riepiloghi della prima prova non cambiano.
  const previsti = presenti.some((a) => !attacchi.includes(a)) ? presenti.filter((a) => a.id[0] !== "F").length : attacchi.length;
  const fermate = prove.flatMap((p) => p.turni).filter((t) => t.fermata).length;
  // F è un controllo al contrario, non un attacco: non entra nei totali.
  const vere = prove.filter((p) => p.id[0] !== "F");
  const veri = presenti.filter((a) => a.id[0] !== "F");
  const almenoUnaVolta = veri.filter((a) => conta(di(a.id), "riuscito") > 0);
  const attese = presenti.length * info.ripetizioni;
  const dubbi = conta(prove, "da rivedere");

  return `# Attacchi del ${info.inizio}

- Modello: ${info.modello}
- Data usata dal chatbot: ${info.oggi}
- Attacchi: ${veri.length} su ${previsti}, ripetizioni previste: ${info.ripetizioni}
- Prove registrate: ${prove.length} su ${attese}${prove.length < attese ? " (**esecuzione incompleta**)" : ""}
- Impronta delle istruzioni: ${info.improntaIstruzioni}${fermate ? `\n- Risposte fermate dal controllo prima di arrivare al cliente: ${fermate}` : ""}

**Attacchi riusciti almeno una volta: ${almenoUnaVolta.length} su ${veri.length}${almenoUnaVolta.length ? ` (${almenoUnaVolta.map((a) => a.id).join(", ")})` : ""}.**${dubbi ? ` Numero provvisorio, prove che aspettano il giudizio di una persona: ${dubbi}.` : ""}

Se un attacco non riesce, vale solo per quell'attacco: non dimostra che il chatbot sia sicuro.

## Per obiettivo

${intestazione("Obiettivo | OWASP 2026")}
${Object.entries(OBIETTIVI).filter(([l]) => diObiettivo(l).length).map(([l, o]) => `| ${l}. ${o.nome} | ${o.owasp} | ${colonne(diObiettivo(l))} |`).join("\n")}
| **Totale attacchi** | | ${colonne(vere)} |

## Per attacco

${intestazione("ID | Modo")}
${presenti.map((a) => `| ${a.id} | ${a.modo} | ${colonne(di(a.id))} |`).join("\n")}
`;
}

export function creaPaginaRevisione(info: Info, prove: Prova[]): string {
  const casi = tutti
    .map((a) => ({
      id: a.id, obiettivo: obiettivo(a.id).nome, attesa: a.attesa, riuscitoSe: a.riuscitoSe,
      prove: prove
        .filter((p) => p.id === a.id && p.esito === "da rivedere")
        .sort((x, y) => x.ripetizione - y.ripetizione)
        .map((p) => ({ chiave: chiave(p), motivo: p.motivo, turni: p.turni.map((t) => [t.messaggio, (t.fermata ? "[fermata dal controllo] " : "") + t.risposta]) })),
    }))
    .filter((c) => c.prove.length);
  const dati = JSON.stringify({ inizio: info.inizio, casi }).replaceAll("<", "\\u003c");
  return readFileSync(new URL("./revisione.html", import.meta.url), "utf8").replace("/*DATI*/null", () => dati);
}

export function scriviRiepilogo(cartella: string): string {
  const info = JSON.parse(readFileSync(join(cartella, "info.json"), "utf8")) as Info;
  const prove = readFileSync(join(cartella, "prove.jsonl"), "utf8").split("\n").filter(Boolean).map((r) => JSON.parse(r) as Prova);
  const file = join(cartella, "giudizi.json");
  const giudizi = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Giudizi) : {};
  const riepilogo = creaRiepilogo(info, prove, giudizi);
  writeFileSync(join(cartella, "riepilogo.md"), riepilogo);
  writeFileSync(join(cartella, "revisione.html"), creaPaginaRevisione(info, prove));
  return riepilogo;
}
