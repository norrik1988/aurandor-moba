# Aurandor MOBA — Prototipo 0.2

Progetto originale e autonomo, separato da Eclipse Coven. Arena fantasy a una corsia con visuale pseudo-isometrica, grafica originale illustrata e HUD tattico. Phaser 3.90, TypeScript 5.8 e Vite 6.

## Avvio in Windows

1. Installa Node.js 22 LTS (o una versione LTS successiva) da https://nodejs.org/ .
2. Estrai lo ZIP in una cartella a tua scelta.
3. Entra nella cartella `aurandor-moba`.
4. Fai doppio clic su `GIOCA.bat`: usa il build incluso, senza installare pacchetti o essere online.
5. Apri http://127.0.0.1:4173 nel browser. Lascia aperta la finestra del terminale.

Per modificare il codice, usa invece `AVVIA.bat` e apri http://127.0.0.1:5173 (serve Internet la prima volta per le dipendenze).

In alternativa apri PowerShell o il terminale di VS Code nella cartella e digita:
```bash
npm ci
npm run dev
```

Per verificare TypeScript e compilare: `npm run build`.
Per avviare il build: `npm run preview`, poi apri l'indirizzo stampato nel terminale.

## Come giocare

- Clic destro sul terreno: movimento. Clic destro su un nemico (vicino ai suoi piedi): seguilo e attaccalo automaticamente.
- Q: proiettile; W: danno ad area; E: scatto con scudo; R: danni ad area e stordimento.
- Le abilità vengono lanciate nella direzione del cursore; i costi in mana e cooldown sono visibili.
- S: stop. Esc o Comandi: pausa e guida.
- Minion automatici ogni 10 secondi. Un campione rivale IA.
- Distruggi entrambe le torri avversarie, quindi il cuore della fazione nemica. I cuori sono protetti finché le loro torri esistono.
- Vicino al tuo cuore rigeneri salute e mana e puoi acquistare fino a tre amuleti (+12 attacco ciascuno).
- Oro ed esperienza si guadagnano durante i combattimenti. Entrambi i campioni rinascono dopo cinque secondi.
- La minimappa mostra la posizione degli alleati e dei nemici.

## Struttura

- `src/main.ts` — scena Phaser, terreno, combattimento, IA, HUD e minimappa.
- `src/characters.ts` — dati del primo campione, estendibili.
- `src/style.css`, `index.html` — interfaccia.
- `lore/` — premessa narrativa e elenco degli amici.

La versione 0.2 è single player, non dispone di multiplayer, inventario completo, nebbia di guerra, animazioni Spine o pathfinding tra alberi; gli elementi scenografici esterni al ponte sono decorativi. Le statistiche e le abilità sono provvisorie.

## Novità 0.2 — Il Ponte di Althea

- Fondale originale fantasy 2.5D illustrato, con sprite trasparenti indipendenti di Inti, Sentinella, minion e torri.
- Camera ravvicinata: rotella del mouse per lo zoom, Y per bloccare/sbloccare, frecce in modalità libera, Spazio per ricentrare su Inti. Clic sulla minimappa per esplorare.
- La corsia ora limita il movimento al ponte; gli ostacoli decorativi esterni non sono percorribili.
- HUD con ritratti, icone illustrate e minimappa del fondale; effetti magici e feedback di movimento più visibili.
- Gli sprite hanno movimento procedurale leggero e orientamento orizzontale, non ancora animazioni scheletriche o frame multipli.

Il codice sorgente su Git non include `dist/`: dopo il clone eseguire `npm ci` e `npm run build` prima di utilizzare `GIOCA.bat`. Lo ZIP di distribuzione include il build pronto.
