export const DUSK = {
 name: 'Dusk', race: 'Umano', role: 'ADC · Pistolero alchemico',
 hp: 690, mana: 385, attack: 54, speed: 225, range: 235,
 skills: [
  { key: 'Q', name: 'Proiettile runico', icon: '➶', mana: 30, cooldown: 3, color: '#378e88', desc: 'Colpo perforante lungo 445 unità: 96 danni a ogni bersaglio attraversato.' },
  { key: 'W', name: 'Marchio del crepuscolo', icon: '⊙', mana: 45, cooldown: 7, color: '#96783b', desc: 'Marchia il nemico più vicino al cursore entro la zona. Dusk gli infligge il 25% di danni in più per 4 secondi.' },
  { key: 'E', name: 'Passo fugace', icon: '»', mana: 35, cooldown: 5.5, color: '#347d96', desc: 'Scatto di 160 unità verso il cursore. Azzera la ricarica dell’attacco base.' },
  { key: 'R', name: 'Ultima luce', icon: '✷', mana: 85, cooldown: 16, color: '#a68646', desc: 'Sette proiettili in un ventaglio verso il cursore, 55 danni ciascuno al primo bersaglio.' }
 ]
} as const;
