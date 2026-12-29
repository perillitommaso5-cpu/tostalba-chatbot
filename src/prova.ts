// Prima prova con il modello vero: 3 domande, che NON fanno parte delle 30 di test.
// Con un modello locale è gratis, con Claude si paga. Mostra le risposte e i token usati, senza dare un esito.
import { creaIstruzioni } from "./istruzioni.ts";
import { creaRispondi, scegliModello } from "./modello.ts";

const domande = [
  "Ciao, quanti livelli di macinatura ha il macinacaffè?",
  "Spedite a San Marino?",
  "Il serbatoio della Aurora si può lavare in lavastoviglie?",
];

const modello = scegliModello();
const rispondi = creaRispondi(modello);
const istruzioni = creaIstruzioni(process.env.DATA_OGGI || "2027-03-01");

for (const domanda of domande) {
  const r = await rispondi(istruzioni, [{ role: "user", content: domanda }]);
  console.log(`\nDOMANDA: ${domanda}\nRISPOSTA: ${r.testo}`);
  console.log(`Fine: ${r.motivoStop}. Token:`, r.token);
}
