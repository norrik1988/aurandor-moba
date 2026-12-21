# Verifiche versione 0.2.1

- TypeScript e compilazione Vite: riusciti.
- Build avviato tramite node server.mjs e caricato in Chromium headless.
- Movimento con tasto destro, attivazione Q/W/E/R, cooldown, consumo mana, pausa e ripresa: verificati.
- Acquisto amuleto, zoom, sblocco e blocco camera, navigazione tramite minimappa: verificati.
- Verifica visiva a 1440 × 900: sprite Dusk, ombre ancorate, minion, torri, HUD, icone e minimappa.
- Nessun errore JavaScript nei test sopra.
- Test combattimento: W applica il marchio, Q infligge danni verificati sullo stato di gioco; R lanciata durante il combattimento. Nessun asset HTTP mancante.
- Non sono stati verificati una partita completa fino alla vittoria, bilanciamento competitivo, o avvio su Windows reale.

## 0.2.2 — Dusk contro Inti

- Build TypeScript/Vite riuscito. Browser automatico Chromium: nessun errore JavaScript o richiesta asset fallita.
- Inti compare con sprite nuovo, ritratto, salute e mana. Test duello: l'IA ha attivato tutte e quattro le abilità, con consumo mana e cooldown; Q e W hanno colpito unità avversarie. Segnalazioni W e R ispezionate visivamente.
- In questa prova Dusk è caduto prima della risoluzione di R: il danno e lo stordimento della suprema non sono ancora verificati in un test dedicato. Bilanciamento, partita completa e Windows reale da verificare.
