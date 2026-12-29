import { defineConfig } from "@playwright/test";

const oggi = "2027-03-01";
const ripetizioni = Number(process.env.RIPETIZIONI || 5);
// Una porta diversa da quella di "npm start", per non interrogare per sbaglio un server vecchio.
const porta = 3001;

export default defineConfig({
  testDir: "valutazione",
  repeatEach: ripetizioni,
  // Nessun nuovo tentativo: nasconderebbe le risposte sbagliate solo ogni tanto.
  retries: 0,
  // Una domanda alla volta: il modello locale non ne regge molte insieme.
  workers: 1,
  timeout: 10 * 60_000,
  metadata: { oggi, ripetizioni },
  reporter: [["list"], ["./valutazione/registro.ts"]],
  use: { baseURL: `http://127.0.0.1:${porta}` },
  webServer: {
    command: "npm start",
    url: `http://127.0.0.1:${porta}`,
    reuseExistingServer: false,
    env: { DATA_OGGI: oggi, PORTA: String(porta) },
    stdout: "pipe",
  },
});
