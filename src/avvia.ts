import { dataDiOggi, dataInParole } from "./istruzioni.ts";
import { creaRispondi, scegliModello } from "./modello.ts";
import { creaServer } from "./server.ts";

const oggi = process.env.DATA_OGGI || dataDiOggi();
const modello = scegliModello();
const porta = Number(process.env.PORTA || 3000);

// 127.0.0.1: il chatbot è raggiungibile solo da questo computer.
creaServer(creaRispondi(modello), oggi).listen(porta, "127.0.0.1", () => {
  console.log(`Chatbot su http://localhost:${porta}`);
  console.log(`Per il chatbot oggi è ${dataInParole(oggi)}.`);
});
