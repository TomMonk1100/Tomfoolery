/** Cards from the collection, photographed in Tom's hand. */
export interface CardPhoto {
  readonly src: string;
  readonly srcset: string;
  readonly width: number;
  readonly height: number;
  readonly alt: string;
  readonly caption: string;
}

function photo(file: string, caption: string, alt: string, width = 1200, height = 1600, small = 480): CardPhoto {
  const src = `/images/pokemon/pokemon-${file}.webp`;
  const srcset = `/images/pokemon/pokemon-${file}-640.webp ${small}w, ${src} ${width}w`;
  return { src, srcset, width, height, alt, caption };
}

export const CARD_PHOTOS: readonly CardPhoto[] = [
  // The first hand on the table.
  photo('mega-greninja-ex-in-hand', 'Mega Greninja ex', 'A Mega Greninja ex Pokémon card held in hand.'),
  photo('pikachu-ex-in-hand', 'Pikachu ex', 'A Pikachu ex Pokémon card held in hand.'),
  photo('charizard-ex-in-hand', 'Charizard ex', 'A Charizard ex Pokémon card held in hand.'),
  photo('gengar-ex-in-hand', 'Gengar ex', 'A Gengar ex Pokémon card held in hand.'),
  photo('espeon-ex-in-hand', 'Espeon ex', 'An Espeon ex Pokémon card held in hand.'),
  photo('mew-ex-in-hand', 'Mew ex', 'A Mew ex Pokémon card held in hand.'),
  photo('slowpoke-psyduck-gx-in-hand', 'Slowpoke & Psyduck GX', 'A Slowpoke & Psyduck GX Pokémon card held in hand.'),
  photo('sylveon-ex-in-hand', 'Sylveon ex', 'A Sylveon ex Pokémon card held in hand.'),
  photo('lugia-ex-in-hand', 'Lugia ex', 'A Lugia ex Pokémon card held in hand.'),
  photo('team-rockets-meowth-in-hand', 'Team Rocket\'s Meowth', 'A Team Rocket\'s Meowth Pokémon card held in hand.'),
  photo('mewtwo-ex-in-hand', 'Mewtwo ex', 'A Mewtwo ex Pokémon card held in hand.'),
  photo('mega-gardevoir-in-hand', 'Mega Gardevoir', 'A Mega Gardevoir Pokémon card held in hand.'),
  // Then by name, with the card backs last.
  photo('alakazam-ex-in-hand', 'Alakazam ex', 'An Alakazam ex Pokémon card held in hand.'),
  photo('ampharos-in-hand', 'Ampharos', 'An Ampharos Pokémon card held in hand.'),
  photo('biancas-devotion-in-hand', 'Bianca\'s Devotion', 'A Bianca\'s Devotion Pokémon card held in hand.'),
  photo('bombirdier-in-hand', 'Bombirdier', 'A Bombirdier Pokémon card held in hand.'),
  photo('buzzwole-gx-in-hand', 'Buzzwole GX', 'A Buzzwole GX Pokémon card held in hand.'),
  photo('charmeleon-shiny-in-hand', 'Charmeleon (shiny)', 'A Charmeleon (shiny) Pokémon card held in hand.'),
  photo('cinccino-ex-in-hand', 'Cinccino ex', 'A Cinccino ex Pokémon card held in hand.'),
  photo('clefairy-in-hand', 'Clefairy', 'A Clefairy Pokémon card held in hand.'),
  photo('crobat-in-hand', 'Crobat', 'A Crobat Pokémon card held in hand.'),
  photo('dark-slowbro-in-hand', 'Dark Slowbro', 'A Dark Slowbro Pokémon card held in hand.'),
  photo('dark-tyranitar-in-hand', 'Dark Tyranitar', 'A Dark Tyranitar Pokémon card held in hand.'),
  photo('dark-wartortle-in-hand', 'Dark Wartortle', 'A Dark Wartortle Pokémon card held in hand.'),
  photo('diancie-in-hand', 'Diancie', 'A Diancie Pokémon card held in hand.'),
  photo('drifloon-in-hand', 'Drifloon', 'A Drifloon Pokémon card held in hand.'),
  photo('eevee-in-hand-2', 'Eevee, take 2', 'An Eevee Pokémon card held in hand.'),
  photo('eevee-in-hand', 'Eevee', 'An Eevee Pokémon card held in hand.'),
  photo('fennekin-in-hand', 'Fennekin', 'A Fennekin Pokémon card held in hand.'),
  photo('fezandipiti-ex-in-hand', 'Fezandipiti ex', 'A Fezandipiti ex Pokémon card held in hand.'),
  photo('flaaffy-in-hand', 'Flaaffy', 'A Flaaffy Pokémon card held in hand.'),
  photo('frogadier-in-hand', 'Frogadier', 'A Frogadier Pokémon card held in hand.'),
  photo('gastly-in-hand', 'Gastly', 'A Gastly Pokémon card held in hand.'),
  photo('gengar-ex-in-hand-2', 'Gengar ex, take 2', 'A Gengar ex Pokémon card held in hand.', 1161, 1475, 504),
  photo('gholdengo-in-hand', 'Gholdengo', 'A Gholdengo Pokémon card held in hand.'),
  photo('iron-hands-ex-in-hand', 'Iron Hands ex', 'An Iron Hands ex Pokémon card held in hand.'),
  photo('iron-hands-ex-sir-in-hand', 'Iron Hands ex, SIR', 'An Iron Hands ex, SIR Pokémon card held in hand.'),
  photo('jirachi-ex-in-hand-2', 'Jirachi ex, take 2', 'A Jirachi ex Pokémon card held in hand.'),
  photo('jirachi-ex-in-hand', 'Jirachi ex', 'A Jirachi ex Pokémon card held in hand.'),
  photo('lapras-in-hand', 'Lapras', 'A Lapras Pokémon card held in hand.'),
  photo('leafeon-vstar-in-hand', 'Leafeon VSTAR', 'A Leafeon VSTAR Pokémon card held in hand.'),
  photo('master-ball-in-hand', 'Master Ball', 'A Master Ball Pokémon card held in hand.'),
  photo('maushold-in-hand', 'Maushold', 'A Maushold Pokémon card held in hand.'),
  photo('mega-emboar-ex-in-hand', 'Mega Emboar ex', 'A Mega Emboar ex Pokémon card held in hand.'),
  photo('mega-floette-ex-in-hand', 'Mega Floette ex', 'A Mega Floette ex Pokémon card held in hand.'),
  photo('mega-golurk-ex-in-hand', 'Mega Golurk ex', 'A Mega Golurk ex Pokémon card held in hand.'),
  photo('mega-greninja-ex-in-hand-2', 'Mega Greninja ex, take 2', 'A Mega Greninja ex Pokémon card held in hand.'),
  photo('mega-greninja-ex-in-hand-3', 'Mega Greninja ex, take 3', 'A Mega Greninja ex Pokémon card held in hand.'),
  photo('mega-greninja-gold-in-hand-2', 'Mega Greninja (gold), take 2', 'A Mega Greninja (gold) Pokémon card held in hand.'),
  photo('mega-greninja-gold-in-hand', 'Mega Greninja (gold)', 'A Mega Greninja (gold) Pokémon card held in hand.'),
  photo('mega-meganium-ex-in-hand', 'Mega Meganium ex', 'A Mega Meganium ex Pokémon card held in hand.'),
  photo('mega-sharpedo-ex-in-hand', 'Mega Sharpedo ex', 'A Mega Sharpedo ex Pokémon card held in hand.'),
  photo('meowth-ex-in-hand', 'Meowth ex', 'A Meowth ex Pokémon card held in hand.'),
  photo('meowth-in-hand', 'Meowth', 'A Meowth Pokémon card held in hand.'),
  photo('metang-in-hand', 'Metang', 'A Metang Pokémon card held in hand.'),
  photo('mew-ex-in-hand-2', 'Mew ex, take 2', 'A Mew ex Pokémon card held in hand.'),
  photo('mimikyu-in-hand', 'Mimikyu', 'A Mimikyu Pokémon card held in hand.'),
  photo('morpeko-ex-in-hand-2', 'Morpeko ex, take 2', 'A Morpeko ex Pokémon card held in hand.'),
  photo('morpeko-ex-in-hand', 'Morpeko ex', 'A Morpeko ex Pokémon card held in hand.'),
  photo('morpeko-in-hand', 'Morpeko', 'A Morpeko Pokémon card held in hand.'),
  photo('nidorina-in-hand', 'Nidorina', 'A Nidorina Pokémon card held in hand.'),
  photo('ninetales-in-hand-2', 'Ninetales, take 2', 'A Ninetales Pokémon card held in hand.'),
  photo('ninetales-in-hand-3', 'Ninetales, take 3', 'A Ninetales Pokémon card held in hand.'),
  photo('ninetales-in-hand', 'Ninetales', 'A Ninetales Pokémon card held in hand.'),
  photo('octillery-in-hand', 'Octillery', 'An Octillery Pokémon card held in hand.'),
  photo('pikachu-in-hand-2', 'Pikachu, take 2', 'A Pikachu Pokémon card held in hand.'),
  photo('pikachu-in-hand', 'Pikachu', 'A Pikachu Pokémon card held in hand.'),
  photo('primarina-in-hand', 'Primarina', 'A Primarina Pokémon card held in hand.'),
  photo('raging-bolt-ex-in-hand', 'Raging Bolt ex', 'A Raging Bolt ex Pokémon card held in hand.'),
  photo('sandy-shocks-ex-in-hand', 'Sandy Shocks ex', 'A Sandy Shocks ex Pokémon card held in hand.'),
  photo('scorbunny-in-hand', 'Scorbunny', 'A Scorbunny Pokémon card held in hand.'),
  photo('sliggoo-in-hand', 'Sliggoo', 'A Sliggoo Pokémon card held in hand.'),
  photo('slowbro-in-hand', 'Slowbro', 'A Slowbro Pokémon card held in hand.'),
  photo('slowpoke-in-hand-2', 'Slowpoke, take 2', 'A Slowpoke Pokémon card held in hand.'),
  photo('slowpoke-in-hand', 'Slowpoke', 'A Slowpoke Pokémon card held in hand.'),
  photo('sprigatito-in-hand', 'Sprigatito', 'A Sprigatito Pokémon card held in hand.'),
  photo('stevens-metagross-ex-in-hand', 'Steven\'s Metagross ex', 'A Steven\'s Metagross ex Pokémon card held in hand.'),
  photo('tangela-in-hand', 'Tangela', 'A Tangela Pokémon card held in hand.'),
  photo('toxtricity-in-hand', 'Toxtricity', 'A Toxtricity Pokémon card held in hand.'),
  photo('wartortle-in-hand', 'Wartortle', 'A Wartortle Pokémon card held in hand.'),
  photo('wo-chien-ex-gold-in-hand', 'Wo-Chien ex (gold)', 'A Wo-Chien ex (gold) Pokémon card held in hand.'),
  photo('zeraora-vstar-in-hand', 'Zeraora VSTAR', 'A Zeraora VSTAR Pokémon card held in hand.'),
  photo('card-back-in-hand-2', 'Card back, take 2', 'The back of a Pokémon card, held in hand.'),
  photo('card-back-in-hand', 'Card back', 'The back of a Pokémon card, held in hand.'),
];
