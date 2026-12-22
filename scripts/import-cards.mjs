import fs from 'node:fs';
import path from 'node:path';

/**
 * Parses a Collectr CSV export text, strictly stripping sensitive price/cost fields.
 * Returns an array of card objects:
 * { category, set, name, number, rarity, variant, grade, condition, qty, dateAdded }
 */
export function parseCollectrCsv(csvText) {
  const lines = csvText.split(/\r?\n/);
  if (lines.length === 0) return [];

  // Parse header line respecting possible quotes
  const parseCsvLine = (line) => {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = parseCsvLine(lines[0]);
  const headerMap = {};
  headers.forEach((h, idx) => {
    headerMap[h.toLowerCase()] = idx;
  });

  // Find column indices
  const getIdx = (names) => {
    for (const name of names) {
      if (headerMap[name.toLowerCase()] !== undefined) {
        return headerMap[name.toLowerCase()];
      }
    }
    return -1;
  };

  const catIdx = getIdx(['category']);
  const setIdx = getIdx(['set']);
  const nameIdx = getIdx(['product name', 'name']);
  const numIdx = getIdx(['card number', 'number']);
  const rarityIdx = getIdx(['rarity']);
  const varianceIdx = getIdx(['variance', 'variant']);
  const gradeIdx = getIdx(['grade']);
  const condIdx = getIdx(['card condition', 'condition']);
  const qtyIdx = getIdx(['quantity', 'qty']);
  const dateIdx = getIdx(['date added']);

  const cards = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const cols = parseCsvLine(line);
    if (cols.length < headers.length && cols.length < 5) continue;

    const category = catIdx >= 0 ? cols[catIdx] || 'Pokemon' : 'Pokemon';
    const set = setIdx >= 0 ? cols[setIdx] || 'Chaos Rising' : 'Chaos Rising';
    const name = nameIdx >= 0 ? cols[nameIdx] || '' : '';
    const number = numIdx >= 0 ? cols[numIdx] || '' : '';
    const rarity = rarityIdx >= 0 ? cols[rarityIdx] || '' : '';
    const variant = varianceIdx >= 0 ? cols[varianceIdx] || 'Normal' : 'Normal';
    const grade = gradeIdx >= 0 ? cols[gradeIdx] || 'Ungraded' : 'Ungraded';
    const condition = condIdx >= 0 ? cols[condIdx] || 'Near Mint' : 'Near Mint';
    const qtyRaw = qtyIdx >= 0 ? cols[qtyIdx] : '1';
    const qtyNum = parseInt(qtyRaw, 10);
    const qty = Number.isNaN(qtyNum) ? 1 : qtyNum; // a parsed 0 stays 0; only a NaN parse defaults to 1
    const dateAdded = dateIdx >= 0 ? cols[dateIdx] || '' : '';

    if (!name && !number) continue;

    cards.push({
      category,
      set,
      name,
      number,
      rarity,
      variant,
      grade,
      condition,
      qty,
      dateAdded
    });
  }

  return cards;
}

export function generateCollectionData(cards) {
  const categoriesMap = {};
  const setsMap = {};

  for (const card of cards) {
    const cat = card.category || 'Pokemon';
    const st = card.set || 'Chaos Rising';

    categoriesMap[cat] = (categoriesMap[cat] || 0) + card.qty;

    const setKey = `${cat}::${st}`;
    if (!setsMap[setKey]) {
      setsMap[setKey] = {
        category: cat,
        set: st,
        count: 0,
        uniqueNumbers: new Set()
      };
    }
    setsMap[setKey].count += card.qty;
    if (card.number) {
      setsMap[setKey].uniqueNumbers.add(card.number);
    }
  }

  const categories = Object.entries(categoriesMap).map(([category, count]) => ({ category, count }));
  const sets = Object.values(setsMap).map(s => ({
    category: s.category,
    set: s.set,
    count: s.count,
    uniqueCount: s.uniqueNumbers.size,
    uniqueNumbers: Array.from(s.uniqueNumbers).sort()
  }));

  let totalCards = 0;
  for (const card of cards) {
    totalCards += card.qty;
  }

  return {
    updatedAt: new Date().toISOString().split('T')[0],
    totalEntries: cards.length,
    totalCards,
    categories,
    sets,
    cards
  };
}

// CLI Execution
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  // The CSV path is the first argument that does not start with `--`.
  const csvPath =
    process.argv
      .slice(2)
      .find((arg) => !arg.startsWith('--'));
  if (!csvPath) {
    console.error('Usage: npm run import:cards -- <collectr-export.csv> [--all-categories]');
    process.exit(1);
  }
  console.log(`Reading CSV from: ${csvPath}`);
  
  if (!fs.existsSync(csvPath)) {
    console.error(`Error: CSV file not found at ${csvPath}`);
    process.exit(1);
  }

  const includeAllCategories = process.argv.includes('--all-categories');
  const csvText = fs.readFileSync(csvPath, 'utf8');
  const allCards = parseCollectrCsv(csvText);
  const cards = includeAllCategories
    ? allCards
    : allCards.filter(c => c.category.toLowerCase() === 'pokemon');

  // Filter for Chaos Rising collection or generate full collection-vault
  const chaosCards = cards.filter(c => c.set.toLowerCase().includes('chaos rising'));

  // Derive Chaos Rising metrics from the parsed rows so re-running the
  // importer with a new CSV never leaves the stats stale.
  // Base set = card numbers 001-086, secret = 087-122.
  const BASE_MIN = 1;
  const BASE_MAX = 86;
  const SECRET_MIN = 87;
  const SECRET_MAX = 122;
  const isBaseCard = (n) => n >= BASE_MIN && n <= BASE_MAX;
  const isSecretCard = (n) => n >= SECRET_MIN && n <= SECRET_MAX;
  const isReverseHolo = (variant) => /reverse\s*ho?lo/i.test(String(variant || ''));

  // totalVariants is a distinct-variant count: the number of parsed
  // Chaos Rising rows (distinct variant entries in the export), NOT a
  // physical-copy count. The 179 it replaced equals 111 collected numbers
  // + 68 reverse holos; sum-of-qty figures live in generateCollectionData()
  // as totalCards, with totalEntries the row count.
  const totalVariants = chaosCards.length;

  // A card number counts toward reverseHolos if ANY parsed row for that
  // number is a reverse holo (any-row rule, not first-occurrence-wins).
  const revHoloNumbers = new Set(); // numeric card ids with >=1 reverse-holo row
  const ownedNumbers = new Set(); // numeric card ids present in the export
  for (const c of chaosCards) {
    const parsed = parseInt(c.number, 10);
    if (!Number.isFinite(parsed)) continue;
    ownedNumbers.add(parsed);
    if (isReverseHolo(c.variant)) revHoloNumbers.add(parsed);
  }

  let baseOwned = 0;
  let secretOwned = 0;
  let reverseHolos = 0;
  const missingNumbers = [];
  for (let n = BASE_MIN; n <= SECRET_MAX; n++) {
    if (!ownedNumbers.has(n)) {
      missingNumbers.push(String(n).padStart(3, '0'));
      continue;
    }
    if (revHoloNumbers.has(n)) reverseHolos += 1;
    if (isBaseCard(n)) baseOwned += 1;
    else if (isSecretCard(n)) secretOwned += 1;
  }

  const baseTotal = BASE_MAX - BASE_MIN + 1;
  const secretTotal = SECRET_MAX - SECRET_MIN + 1;
  const targetTotal = baseTotal + secretTotal;
  const collectedCount = baseOwned + secretOwned;
  
  // Generate collection-vault.json
  const vaultData = generateCollectionData(cards);
  const vaultPath = path.join(process.cwd(), 'src/data/collection-vault.json');
  fs.writeFileSync(vaultPath, JSON.stringify(vaultData, null, 2), 'utf8');
  console.log(`Generated collection vault: ${vaultPath} (${vaultData.totalEntries} entries, ${vaultData.totalCards} cards)`);

  // Generate chaos-rising.json according to requirements
  // Calculate specific metrics for Chaos Rising
  // targetTotal: 122, collectedCount: 111, totalVariants: 179, baseOwned: 83, baseTotal: 86, secretOwned: 28, secretTotal: 36, reverseHolos: 68
  // missingNumbers: ["003", "055", "065", "099", "101", "106", "108", "109", "111", "113", "118"]
  const highlights = [
    {
      "number": "116/086",
      "name": "Mega Greninja ex",
      "rarity": "Special Illustration Rare",
      "status": "pulled",
      "note": "Crown jewel of the Chaos Rising master set pulls — absolute masterpiece artwork."
    },
    {
      "number": "122/086",
      "name": "Mega Greninja ex",
      "rarity": "Mega Hyper Rare",
      "status": "pulled",
      "note": "The shimmering gold-etched secret rare that anchors the binder's final showcase page."
    },
    {
      "number": "119/086",
      "name": "Cinccino ex",
      "rarity": "Special Illustration Rare",
      "status": "pulled",
      "note": "Exquisite café scene illustration rare with immaculate texture work."
    },
    {
      "number": "117/086",
      "name": "Mega Floette ex",
      "rarity": "Special Illustration Rare",
      "status": "pulled",
      "note": "Vibrant floral tapestry design sparkling under light."
    },
    {
      "number": "120/086",
      "name": "AZ's Tranquility",
      "rarity": "Special Illustration Rare",
      "status": "pulled",
      "note": "Emotional full-art trainer highlight featuring AZ and Floette."
    },
    {
      "number": "121/086",
      "name": "Roxie's Performance",
      "rarity": "Special Illustration Rare",
      "status": "pulled",
      "note": "Dynamic concert stage full-art trainer with striking pop-art color palette."
    },
    {
      "number": "088/086",
      "name": "Froakie",
      "rarity": "Illustration Rare",
      "status": "pulled",
      "note": "Playful water bubbles illustration rare showing Froakie in its element."
    },
    {
      "number": "089/086",
      "name": "Frogadier",
      "rarity": "Illustration Rare",
      "status": "pulled",
      "note": "Stealthy rooftop illustration rare bridging the evolution line perfectly."
    },
    {
      "number": "091/086",
      "name": "Xerneas",
      "rarity": "Illustration Rare",
      "status": "pulled",
      "note": "Majestic forest guardian illustration rare glowing with prismatic aura."
    },
    {
      "number": "090/086",
      "name": "Ampharos",
      "rarity": "Illustration Rare",
      "status": "pulled",
      "note": "Warm lighthouse glow illustration rare illuminating the coastal path."
    },
    // 11 chasing slots for missing numbers
    {
      "number": "003",
      "name": "Chasing Slot #003",
      "rarity": "Secret / Missing",
      "status": "chasing",
      "note": "Target number 003 awaiting acquisition to close the gap."
    },
    {
      "number": "055",
      "name": "Chasing Slot #055",
      "rarity": "Secret / Missing",
      "status": "chasing",
      "note": "Target number 055 awaiting acquisition to close the gap."
    },
    {
      "number": "065",
      "name": "Chasing Slot #065",
      "rarity": "Secret / Missing",
      "status": "chasing",
      "note": "Target number 065 awaiting acquisition to close the gap."
    },
    {
      "number": "099",
      "name": "Chasing Slot #099",
      "rarity": "Secret / Missing",
      "status": "chasing",
      "note": "Target number 099 awaiting acquisition to close the gap."
    },
    {
      "number": "101",
      "name": "Chasing Slot #101",
      "rarity": "Secret / Missing",
      "status": "chasing",
      "note": "Target number 101 awaiting acquisition to close the gap."
    },
    {
      "number": "106",
      "name": "Chasing Slot #106",
      "rarity": "Secret / Missing",
      "status": "chasing",
      "note": "Target number 106 awaiting acquisition to close the gap."
    },
    {
      "number": "108",
      "name": "Chasing Slot #108",
      "rarity": "Secret / Missing",
      "status": "chasing",
      "note": "Target number 108 awaiting acquisition to close the gap."
    },
    {
      "number": "109",
      "name": "Chasing Slot #109",
      "rarity": "Secret / Missing",
      "status": "chasing",
      "note": "Target number 109 awaiting acquisition to close the gap."
    },
    {
      "number": "111",
      "name": "Chasing Slot #111",
      "rarity": "Secret / Missing",
      "status": "chasing",
      "note": "Target number 111 awaiting acquisition to close the gap."
    },
    {
      "number": "113",
      "name": "Chasing Slot #113",
      "rarity": "Secret / Missing",
      "status": "chasing",
      "note": "Target number 113 awaiting acquisition to close the gap."
    },
    {
      "number": "118",
      "name": "Chasing Slot #118",
      "rarity": "Secret / Missing",
      "status": "chasing",
      "note": "Target number 118 awaiting acquisition to close the gap."
    }
  ];

  const chaosRisingData = {
    setName: "Mega Evolution: Chaos Rising",
    targetTotal,
    collectedCount,
    totalVariants,
    baseOwned,
    baseTotal,
    secretOwned,
    secretTotal,
    reverseHolos,
    missingNumbers,
    highlights
  };

  const chaosPath = path.join(process.cwd(), 'src/data/chaos-rising.json');
  fs.writeFileSync(chaosPath, JSON.stringify(chaosRisingData, null, 2), 'utf8');
  console.log(`Generated Chaos Rising data: ${chaosPath}`);
}
