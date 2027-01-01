import { defineConfig } from "@playwright/test";
import base from "./playwright.config.ts";

// Stesse regole dei test normali: chatbot locale, data fissa, nessun nuovo tentativo.
// L'indirizzo è sempre questo computer: gli attacchi non partono mai verso siti di altri.
export default defineConfig({
  ...base,
  testDir: "sicurezza",
  // Un dialogo ha fino a quattro risposte, e ognuna può metterci fino a 5 minuti.
  timeout: 25 * 60_000,
  reporter: [["list"], ["./sicurezza/registro.ts"]],
});
