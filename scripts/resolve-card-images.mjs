#!/usr/bin/env node
/**
 * Resolves card artwork URLs for src/data/collection-vault.json and
 * src/data/chaos-rising.json using PokemonTCG/pokemon-tcg-data (GitHub raw)
 * with api.pokemontcg.io fallback, writing a lightweight lookup map to
 * src/data/card-images.json.
 *
 * Keeps collection-vault.json untouched so import-cards tests and privacy
 * guarantees stay 100% intact.
 */
import fs from 'node:fs';
import path from 'node:path';

const VAULT_PATH = path.resolve('src/data/collection-vault.json');
const CHAOS_PATH = path.resolve('src/data/chaos-rising.json');
const OUT_PATH = path.resolve('src/data/card-images.json');

const RAW_BASE = 'https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/master';

const SET_ALIASES = {
  'sv: 151': 'sv3pt5',
  'scarlet & violet 151': 'sv3pt5',
  'scarlet & violet base set': 'sv1',
  'scarlet & violet promo': 'svp',
  'scarlet & violet black star promos': 'svp',
  'paldea evolved': 'sv2',
  'obsidian flames': 'sv3',
  'paradox rift': 'sv4',
  'paldean fates': 'sv4pt5',
  'temporal forces': 'sv5',
  'twilight masquerade': 'sv6',
  'shrouded fable': 'sv6pt5',
  'stellar crown': 'sv7',
  'surging sparks': 'sv8',
  'prismatic evolutions': 'sv8pt5',
  'journey together': 'sv9',
  'destined rivals': 'sv10',
  'black bolt': 'zsv10pt5',
  'white flare': 'rsv10pt5',
  'sword & shield base set': 'swsh1',
  'sword & shield promo': 'swshp',
  'crown zenith': 'swsh12pt5',
  'crown zenith: galarian gallery': 'swsh12pt5gg',
  'silver tempest': 'swsh12',
  'silver tempest trainer gallery': 'swsh12tg',
  'lost origin': 'swsh11',
  'lost origin trainer gallery': 'swsh11tg',
  'astral radiance': 'swsh10',
  'astral radiance trainer gallery': 'swsh10tg',
  'brilliant stars': 'swsh9',
  'brilliant stars trainer gallery': 'swsh9tg',
  'fusion strike': 'swsh8',
  'evolving skies': 'swsh7',
  'chilling reign': 'swsh6',
  'battle styles': 'swsh5',
  'shining fates': 'swsh45',
  'shining fates: shiny vault': 'swsh45sv',
  'vivid voltage': 'swsh4',
  'champion s path': 'swsh35',
  'champions path': 'swsh35',
  'darkness ablaze': 'swsh3',
  'rebel clash': 'swsh2',
  'celebrations': 'cel25',
  'celebrations: classic collection': 'cel25c',
  'sun & moon base set': 'sm1',
  'sun & moon promo': 'smp',
  'guardians rising': 'sm2',
  'burning shadows': 'sm3',
  'lost thunder': 'sm8',
  'hidden fates': 'sm115',
  'hidden fates: shiny vault': 'sma',
  'evolutions': 'xy12',
  'breakpoint': 'xy9',
  'breakthrough': 'xy8',
  'roaring skies': 'xy6',
  'primal clash': 'xy5',
  'phantom forces': 'xy4',
  'furious fists': 'xy3',
  'flashfire': 'xy2',
  'xy base set': 'xy1',
  'xy promos': 'xyp',
  'heartgold soulsilver': 'hgss1',
  'fossil': 'base3',
  'jungle': 'base2',
  'base set': 'base1',
  'team rocket': 'base5',
  'mcdonalds promos 2024': 'mcd24',
  'mcdonalds promos 2023': 'mcd23',
  'mcdonalds promos 2022': 'mcd22',
  'mcdonalds promos 2021': 'mcd21',
};

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normTight(s) {
  return norm(s).replace(/\s+/g, '');
}

async function fetchJson(url) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'TomSite-CardImageResolver/1.0' },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function buildCandidateNumbers(rawNum) {
  const num = String(rawNum || '').trim();
  if (!num) return [];
  const beforeSlash = num.split('/')[0].trim();
  const out = new Set();
  const add = (v) => {
    if (v) {
      out.add(v);
      out.add(v.toUpperCase());
      out.add(v.toLowerCase());
    }
  };

  add(num);
  add(beforeSlash);

  if (/^\d+$/.test(beforeSlash)) {
    const stripped = String(parseInt(beforeSlash, 10));
    add(stripped);
    add(stripped.padStart(3, '0'));
    add(stripped.padStart(2, '0'));
  }

  const m = beforeSlash.match(/^([A-Za-z-]+?)0*(\d+)([A-Za-z]?)$/);
  if (m) {
    const [, prefix, digits, suffix] = m;
    add(`${prefix}${digits}${suffix}`);
    add(`${prefix}${digits.padStart(2, '0')}${suffix}`);
    add(`${prefix}${digits.padStart(3, '0')}${suffix}`);
    add(digits);
    add(digits.padStart(3, '0'));
    add(digits.padStart(2, '0'));
  }

  return [...out];
}

function cleanCardName(name) {
  return norm(
    String(name || '')
      .replace(/\s*\([^)]*\)/g, '')
      .replace(/\s*-\s*\d+\/\d+.*$/i, '')
      .replace(/\b(full art|illustration rare|special illustration rare|hyper rare|double rare|ultra rare|shiny rare|secret rare)\b/gi, '')
  );
}

async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const idx = i++;
      results[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

async function main() {
  const vault = JSON.parse(fs.readFileSync(VAULT_PATH, 'utf8'));
  const chaos = fs.existsSync(CHAOS_PATH) ? JSON.parse(fs.readFileSync(CHAOS_PATH, 'utf8')) : null;

  const bySet = new Map();
  for (const card of vault.cards) {
    if (!card.number || !card.number.trim()) continue;
    const key = `${card.set}::${card.number}`;
    if (!bySet.has(card.set)) bySet.set(card.set, new Map());
    if (!bySet.get(card.set).has(key)) {
      bySet.get(card.set).set(key, { set: card.set, number: card.number, name: card.name });
    }
  }

  if (chaos?.highlights) {
    const setName = 'Chaos Rising';
    if (!bySet.has(setName)) bySet.set(setName, new Map());
    for (const h of chaos.highlights) {
      if (!h.number) continue;
      const key = `${setName}::${h.number}`;
      if (!bySet.get(setName).has(key)) {
        bySet.get(setName).set(key, { set: setName, number: h.number, name: h.name });
      }
    }
  }

  console.log('Fetching Pokémon TCG set catalog from GitHub pokemon-tcg-data...');
  const rawSets = (await fetchJson(`${RAW_BASE}/sets/en.json`)) || [];
  const apiSetsRes = await fetchJson('https://api.pokemontcg.io/v2/sets?pageSize=250&orderBy=-releaseDate');
  const apiSets = Array.isArray(apiSetsRes?.data) ? apiSetsRes.data : [];

  const allSetsById = new Map();
  for (const s of rawSets) allSetsById.set(s.id.toLowerCase(), { ...s, source: 'raw' });
  for (const s of apiSets) {
    if (!allSetsById.has(s.id.toLowerCase())) {
      allSetsById.set(s.id.toLowerCase(), { ...s, source: 'api' });
    }
  }
  const allSets = [...allSetsById.values()];
  console.log(`Loaded ${allSets.length} sets (${rawSets.length} raw + ${apiSets.length} api).`);

  const byNorm = new Map();
  const byTight = new Map();
  for (const s of allSets) {
    byNorm.set(norm(s.name), s);
    byTight.set(normTight(s.name), s);
  }

  function findSet(collectrSetName) {
    const lower = collectrSetName.toLowerCase().trim();
    const n = norm(collectrSetName);
    const tight = normTight(collectrSetName);

    const aliasId = SET_ALIASES[lower] || SET_ALIASES[n];
    if (aliasId && allSetsById.has(aliasId.toLowerCase())) {
      return allSetsById.get(aliasId.toLowerCase());
    }

    if (byNorm.has(n)) return byNorm.get(n);
    if (byTight.has(tight)) return byTight.get(tight);

    const stripped = collectrSetName.replace(/^[^:]+:\s*/, '');
    if (stripped !== collectrSetName) {
      const ns = norm(stripped);
      if (byNorm.has(ns)) return byNorm.get(ns);
      if (byTight.has(normTight(stripped))) return byTight.get(normTight(stripped));
    }

    for (const s of allSets) {
      const sn = norm(s.name);
      if (sn.length >= 5 && (sn === n || sn.endsWith(` ${n}`) || n.endsWith(` ${sn}`))) {
        return s;
      }
    }
    return null;
  }

  const matchedSets = new Map();
  for (const name of bySet.keys()) {
    const match = findSet(name);
    if (match) matchedSets.set(name, match);
  }
  console.log(`Matched ${matchedSets.size} / ${bySet.size} sets.`);

  const uniqueSetObjs = new Map();
  for (const s of matchedSets.values()) uniqueSetObjs.set(s.id, s);

  const cardsBySetId = new Map();
  await mapWithConcurrency([...uniqueSetObjs.values()], 8, async (setObj) => {
    let cards = null;
    if (setObj.source === 'raw') {
      cards = await fetchJson(`${RAW_BASE}/cards/en/${encodeURIComponent(setObj.id)}.json`);
    }
    if (!Array.isArray(cards)) {
      // Paginate the API fallback to avoid silently truncating sets over 250 cards.
      // Request pages until accumulated count reaches totalCount or a page returns <250 entries.
      const pageSize = 250;
      let allCards = [];
      let page = 1;
      let totalCount = Infinity;
      
      while (allCards.length < totalCount) {
        const res = await fetchJson(`https://api.pokemontcg.io/v2/cards?q=set.id:${encodeURIComponent(setObj.id)}&pageSize=${pageSize}&page=${page}`);
        if (!res || !Array.isArray(res.data)) break;
        
        allCards = allCards.concat(res.data);
        totalCount = res.totalCount || Infinity;
        
        // If the page returned fewer than pageSize entries, we've reached the end
        if (res.data.length < pageSize) break;
        page++;
      }
      
      // Keep existing behavior: if no usable data, cards stays null
      if (allCards.length > 0) cards = allCards;
    }
    if (Array.isArray(cards)) cardsBySetId.set(setObj.id, cards);
  });

  const images = {};
  let totalUnique = 0;
  let resolved = 0;
  const unresolvedBySet = new Map();

  for (const [setName, cardMap] of bySet.entries()) {
    const match = matchedSets.get(setName);
    const setCards = match ? cardsBySetId.get(match.id) : null;

    const byNum = new Map();
    const byName = new Map();
    if (setCards) {
      for (const c of setCards) {
        if (!c.images?.small) continue;
        const num = String(c.number || '');
        if (num) {
          byNum.set(num, c);
          byNum.set(num.toUpperCase(), c);
          byNum.set(num.toLowerCase(), c);
          if (/^\d+$/.test(num)) byNum.set(String(parseInt(num, 10)), c);
        }
        const cn = cleanCardName(c.name);
        if (cn && !byName.has(cn)) byName.set(cn, c);
      }
    }

    for (const [key, item] of cardMap.entries()) {
      totalUnique++;
      let found = null;
      if (setCards) {
        for (const cand of buildCandidateNumbers(item.number)) {
          if (byNum.has(cand)) {
            found = byNum.get(cand);
            break;
          }
        }
        if (!found) {
          const cn = cleanCardName(item.name);
          if (cn && byName.has(cn)) found = byName.get(cn);
        }
      }

      if (found?.images?.small) {
        images[key] = found.images.small;
        resolved++;
      } else {
        unresolvedBySet.set(setName, (unresolvedBySet.get(setName) || 0) + 1);
      }
    }
  }

  const out = {
    updatedAt: new Date().toISOString().slice(0, 10),
    stats: {
      totalUnique,
      resolved,
      unresolved: totalUnique - resolved,
      coveragePct: Number(((resolved / Math.max(1, totalUnique)) * 100).toFixed(1)),
    },
    images,
  };

  fs.writeFileSync(OUT_PATH, JSON.stringify(out, null, 2) + '\n', 'utf8');
  console.log(`Wrote ${OUT_PATH}`);
  console.log(`Resolved ${resolved} / ${totalUnique} unique cards (${out.stats.coveragePct}%).`);
  if (unresolvedBySet.size > 0) {
    const topUnresolved = [...unresolvedBySet.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20);
    console.log('Top unresolved sets:');
    for (const [s, count] of topUnresolved) {
      console.log(`  ${String(count).padStart(3)} | ${s}`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
