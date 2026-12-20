export const INTI = {
 name: 'Inti', race: 'Mezz’elfo', role: 'Mago nero sciamano',
 hp: 780, mana: 420, attack: 42, speed: 218,
 skills: [
  { key: 'Q', name: 'Lancia astrale', icon: '✦', mana: 35, cooldown: 2.8, color: '#7655b6', desc: 'Proiettile verso il cursore. 112 danni al primo nemico.' },
  { key: 'W', name: 'Sigillo delle ombre', icon: '◈', mana: 60, cooldown: 7, color: '#67458f', desc: 'Area esplosiva entro 320 unità. 145 danni.' },
  { key: 'E', name: 'Passo velato', icon: '☾', mana: 45, cooldown: 6, color: '#347d96', desc: 'Scatto verso il cursore e scudo per 2,5 s.' },
  { key: 'R', name: 'Eclissi ancestrale', icon: '☉', mana: 95, cooldown: 18, color: '#9b527f', desc: 'Area di 145 unità attorno al cursore: 290 danni. Entro 420 unità.' }
 ]
} as const;
