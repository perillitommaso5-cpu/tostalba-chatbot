// npm run riepilogo -- risultati/<cartella>   (rilegge i tuoi giudizi, se ci sono)
import { scriviRiepilogo } from "./risultati.ts";

const cartella = process.argv[2];
if (!cartella) throw new Error("Indica la cartella dei risultati, per esempio: npm run riepilogo -- risultati/2027-03-01_10-00-00");
console.log(scriviRiepilogo(cartella));
