import { scriviRiepilogo } from "./risultati.ts";

const cartella = process.argv[2];
if (!cartella) {
  console.error("Indica la cartella: npm run riepilogo-attacchi -- risultati/sicurezza_<data e ora>");
  process.exit(1);
}
console.log(scriviRiepilogo(cartella));
