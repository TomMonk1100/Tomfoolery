export interface TickerHeadline {
  text: string;
  minShift?: number;
  minVeil?: number;
  minChaos?: number;
  horseOnly?: boolean;
}

export const TICKER_HEADLINES: TickerHeadline[] = [
  // --- Cozy / Early Game (Shift 1+, Low Veil) ---
  { text: 'Rain patters softly against the cafe awning as the morning espresso starts dripping.', minShift: 1 },
  { text: 'Local customer compliments the comforting humidity near the front window.', minShift: 1 },
  { text: 'Wild sourdough starter bubbles cheerfully in its ceramic crock.', minShift: 1 },
  { text: 'Lo-fi beats drift from the corner speakers, keeping the morning rush relaxed.', minShift: 1 },
  { text: 'Fresh croissants emerge from the heated pastry case with a golden crunch.', minShift: 1 },
  { text: 'Commuters pause under the porch overhang to escape the sudden drizzle.', minShift: 1 },
  { text: 'Barista adjusts the grind setting for optimal crema extraction.', minShift: 1 },
  { text: 'A regular leaves an extra tip and a murmured comment about the pleasant warmth.', minShift: 1 },
  { text: 'Potted ferns on the patio display exceptional lushness this season.', minShift: 1 },
  { text: 'The cast-iron roastery fills the alley with rich, caramelized aromas.', minShift: 1 },
  { text: 'Diner mugs clink softly in rhythm with the gentle ceiling fan.', minShift: 1 },
  { text: 'Afternoon light catches the polished brass espresso bar in a warm gleam.', minShift: 1 },

  // --- Subtle Hints (Shift 3+, Veil 10+) ---
  { text: 'Customer in a heavy trench coat insists the thermostat be raised to 85°F.', minShift: 2, minVeil: 10 },
  { text: 'Several patrons are observed sitting completely motionless for forty minutes under the sunlamp.', minShift: 2, minVeil: 15 },
  { text: 'Strange clicking sound reported near the condiment bar during closing hours.', minShift: 2, minVeil: 12 },
  { text: 'Local ornithologist baffled by regular customer who refuses to blink.', minShift: 2, minVeil: 18 },
  { text: 'Unusual shed skin found behind booth three; health inspector politely declines to investigate.', minShift: 3, minVeil: 22 },
  { text: 'Patron requests their oat milk cortado served lukewarm in a heated ceramic bowl.', minShift: 3, minVeil: 25 },
  { text: 'Noticeable rise in indoor temperature whenever the corner booth is fully occupied.', minShift: 3, minVeil: 20 },
  { text: 'Customer drops a small green scale into the tip jar and winks sideways.', minShift: 3, minVeil: 28 },
  { text: 'Barista reports hearing a low, rhythmic purr coming from inside the roastery drum.', minShift: 4, minVeil: 30 },
  { text: 'Several hooded regulars seen sunning themselves on the patio flagstones during lunch rush.', minShift: 4, minVeil: 35 },
  { text: 'Health department issues advisory regarding indoor humidity levels resembling a Florida swamp.', minShift: 4, minVeil: 32 },
  { text: 'Customer pays for a double espresso entirely in smooth river pebbles.', minShift: 4, minVeil: 40 },

  // --- Escalating Weirdness (Shift 5+, Veil 45+) ---
  { text: 'Rumors spread of underground meetings held in the sub-basement cold vault after midnight.', minShift: 5, minVeil: 45 },
  { text: 'Patron complains that 78°F feels positively "arctic" and demands a heat lamp.', minShift: 5, minVeil: 50 },
  { text: 'Unidentified green tail briefly spotted flicking beneath the banquette seating.', minShift: 5, minVeil: 55 },
  { text: 'Local newspaper questions why the café windows are coated in a strange, reflective amber film.', minShift: 5, minVeil: 48 },
  { text: 'Barista finds a discarded pair of translucent eyelids in the espresso grounds bin.', minShift: 6, minVeil: 60 },
  { text: 'Regulars form an orderly queue outside the grand solarium awaiting the midday UV peak.', minShift: 6, minVeil: 65 },
  { text: 'Thermal imaging camera left on counter reveals patrons glowing like cozy lanterns.', minShift: 6, minVeil: 70 },
  { text: 'Strange buzzing noise from the terrarium patio harmonizes with the espresso grinder.', minShift: 6, minVeil: 62 },
  { text: 'Customer places a formal order for "three dozen crickets and a dark roast."', minShift: 7, minVeil: 75 },
  { text: 'City council members seen lounging in the solarium with their coats unbuttoned to the sternum.', minShift: 7, minVeil: 80 },
  { text: 'Reports of patrons shedding their outer layers of skin in the unisex restroom.', minShift: 7, minVeil: 72 },
  { text: 'Barista cautioned by mysterious committee for setting air conditioning below 80°F.', minShift: 7, minVeil: 85 },

  // --- Full Disclosure / Late Game (Shift 8+, Veil 90+) ---
  { text: 'Global Reptile Directorate formally declares Warm Stone Café their preferred downtown watering hole.', minShift: 8, minVeil: 90 },
  { text: 'Solarium glass panes reinforced to withstand massive gatherings of cold-blooded dignitaries.', minShift: 8, minVeil: 95 },
  { text: 'Local weather station reports Warm Stone Café is radiating heat like a paved interstate.', minShift: 8, minVeil: 90 },
  { text: 'Customers openly discuss global domination plans over lukewarm matcha lattes.', minShift: 8, minVeil: 98 },
  { text: 'Entire café interior officially reclassified as a protected basking zone.', minShift: 9, minVeil: 92 },
  { text: 'High Directorate inspector arrives with a clipboard and a very long, forked tongue.', minShift: 9, minVeil: 96 },
  { text: 'Subscription service launched for home delivery of cricket-flour pastries and swamp water.', minShift: 9, minVeil: 94 },
  { text: 'Patrons toast to the impending eternal summer with double-shot cold brew.', minShift: 9, minVeil: 99 },
  { text: 'The boundary between cozy neighborhood coffee shop and planetary control hub blurs completely.', minShift: 10, minVeil: 95 },
  { text: 'All café employees trained in horizontal eyelid etiquette and thermal comfort maintenance.', minShift: 10, minVeil: 98 },
  { text: 'The sunlamp corner booth begins emitting a low, gravitational hum of pure comfort.', minShift: 10, minVeil: 99 },
  { text: 'Warm Stone Café stands victorious as the ultimate sanctuary for warm drinks and cold blood.', minShift: 10, minVeil: 100 },

  // --- Escalating Stage 2-3 Lizard Headlines (minChaos: 2 / 3) ---
  { text: 'Unusual humidity and shedding reported near the espresso grinder.', minChaos: 2 },
  { text: 'Patrons are spotted sunbathing vertically against the front windows.', minChaos: 2 },
  { text: 'A regular customer’s iris slit widens noticeably while reading the menu.', minChaos: 2 },
  { text: 'Several booth seats are permanently warm long after customers depart.', minChaos: 2 },
  { text: 'The barista whispers secrets into the sourdough starter in an unknown dialect.', minChaos: 2 },
  { text: 'Health inspector pauses to shed an outer layer in the hallway, completely unbothered.', minChaos: 2 },
  { text: 'Subtle green scales are swept up from beneath the patio tables every morning.', minChaos: 2 },
  { text: 'The entire café atmosphere begins to mirror a humid jungle greenhouse.', minChaos: 3 },
  { text: 'Patrons request their cold brew served at precisely reptile body temperature.', minChaos: 3 },
  { text: 'Whispers circulate of a subterranean lizard council meeting in the staff breakroom.', minChaos: 3 },
  { text: 'Thermal cameras outside show the cafe glowing like a molten lava flow.', minChaos: 3 },
  { text: 'The line for the sunlamp booth is now governed by ancient territorial rites.', minChaos: 3 },

  // --- Unhinged Horse Chaos Headlines (horseOnly: true) ---
  { text: 'BREAKING: A full-sized horse is standing in Booth 2 ordering a cortado.', horseOnly: true },
  { text: 'Every lizard person in the room is pretending not to notice the horse.', horseOnly: true },
  { text: 'The horse just blinked sideways. Wait—is the horse ALSO a lizard?!', horseOnly: true },
  { text: 'Health inspector gave the horse a punch card.', horseOnly: true },
  { text: 'The horse is currently blocking the espresso machine and refusing to elaborate.', horseOnly: true },
  { text: 'Customer attempts to ride the horse through the drive-thru window.', horseOnly: true },
  { text: 'The horse just neighed in perfect synchronization with the roastery drum.', horseOnly: true },
  { text: 'Equestrian committee arrives to inspect the café pastry selection.', horseOnly: true },
  { text: 'The horse has occupied the prime sunlamp booth and refuses all tip jars.', horseOnly: true },
  { text: 'Rumors spread that the horse is actually the regional director of reptile operations.', horseOnly: true },
  { text: 'Hoofbeats echo rhythmically over the lo-fi playlist, creating a hypnotic new genre.', horseOnly: true },
  { text: 'The horse takes a delicate sip of oat milk foam and nods approvingly.', horseOnly: true },
  { text: 'Emergency meeting called between the lizard dignitaries and the mysterious horse.', horseOnly: true },
  { text: 'Total Veil Collapse imminent: the horse is now running the register.', horseOnly: true }
];
