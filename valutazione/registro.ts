// Reporter di Playwright: salva ogni risposta appena arriva, così un'interruzione non perde nulla.
import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { FullConfig, Reporter, Suite, TestCase, TestResult } from "@playwright/test/reporter";
import { creaIstruzioni } from "../src/istruzioni.ts";
import { scriviRiepilogo, type Info, type Riga } from "./risultati.ts";

export default class Registro implements Reporter {
  private cartella = "";
  private info!: Info;

  onBegin(config: FullConfig, suite: Suite) {
    if (!suite.allTests().length) return;
    const inizio = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeStyle: "medium" }).format(new Date());
    const { oggi, ripetizioni } = config.metadata as { oggi: string; ripetizioni: number };
    this.cartella = join(config.rootDir, "../risultati", inizio.replace(" ", "_").replaceAll(":", "-"));
    this.info = {
      inizio, oggi, ripetizioni, modello: "sconosciuto",
      improntaIstruzioni: createHash("sha256").update(creaIstruzioni(oggi)).digest("hex").slice(0, 12),
    };
    mkdirSync(this.cartella, { recursive: true });
    writeFileSync(join(this.cartella, "info.json"), JSON.stringify(this.info, null, 2));
    writeFileSync(join(this.cartella, "risposte.jsonl"), "");
  }

  onTestEnd(test: TestCase, risultato: TestResult) {
    const allegato = risultato.attachments.find((a) => a.name === "esito")?.body;
    if (!allegato && risultato.status === "interrupted") return;
    const { modello, ...riga } = allegato
      ? (JSON.parse(allegato.toString()) as Riga & { modello?: string })
      : {
          id: test.title.split(" ")[0]!, ripetizione: test.repeatEachIndex + 1, esito: "errore tecnico" as const,
          motivo: risultato.error?.message?.split("\n")[0] ?? risultato.status, risposta: "", modello: undefined,
        };
    if (modello && this.info.modello !== modello) {
      this.info.modello = modello;
      writeFileSync(join(this.cartella, "info.json"), JSON.stringify(this.info, null, 2));
    }
    appendFileSync(join(this.cartella, "risposte.jsonl"), JSON.stringify(riga) + "\n");
  }

  onEnd() {
    if (!this.cartella) return;
    console.log(`\n${scriviRiepilogo(this.cartella)}\nCartella: ${this.cartella}`);
  }
}
