import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parseCollectrCsv } from '../../../scripts/import-cards.mjs';

describe('Collectr CSV Importer & Privacy Rules', () => {
  it('parses Collectr CSV correctly and strips sensitive price/cost fields', () => {
    const csvText = [
      'Portfolio Name,Category,Set,Product Name,Card Number,Rarity,Variance,Grade,Card Condition,Average Cost Paid,Quantity,Market Price (As of 2026-12-02),Price Override,Watchlist,Date Added,Notes',
      'Main,Pokemon,Chaos Rising,Pikachu ex,025/086,Double Rare,Holofoil,Ungraded,Near Mint,12.50,2,24.99,0,false,2026-11-30,personal note',
      'Main,Magic: The Gathering,Foundations,"Sol Ring, Foil",101,Uncommon,Foil,PSA 9.0 MINT,Near Mint,4.00,1,19.99,,false,2026-12-01,'
    ].join('\n');
    const cards = parseCollectrCsv(csvText);

    expect(cards).toHaveLength(2);

    // Verify every parsed card object
    for (const card of cards) {
      // Check expected keys only
      const keys = Object.keys(card);
      expect(keys).toEqual([
        'category',
        'set',
        'name',
        'number',
        'rarity',
        'variant',
        'grade',
        'condition',
        'qty',
        'dateAdded'
      ]);

      // Ensure no price/cost values or keys are present
      const serialized = JSON.stringify(card).toLowerCase();
      expect(serialized).not.toContain('price');
      expect(serialized).not.toContain('cost');
      expect(serialized).not.toContain('override');
      expect(serialized).not.toContain('watchlist');
      expect(serialized).not.toContain('portfolio');
      expect(serialized).not.toContain('12.50');
      expect(serialized).not.toContain('24.99');
      expect(serialized).not.toContain('19.99');
      expect(serialized).not.toContain('personal note');
    }
  });

  it('verifies chaos-rising.json and collection-vault.json stats and absence of price fields', () => {
    const chaosPath = path.join(process.cwd(), 'src/data/chaos-rising.json');
    const raw = fs.readFileSync(chaosPath, 'utf8');
    const data = JSON.parse(raw);

    expect(data.collectedCount).toBe(111);
    expect(data.targetTotal).toBe(122);

    const serialized = raw.toLowerCase();
    expect(serialized).not.toContain('price');
    expect(serialized).not.toContain('cost');
    expect(serialized).not.toContain('dollar');
    expect(serialized).not.toContain('$');

    const vaultPath = path.join(process.cwd(), 'src/data/collection-vault.json');
    const vaultRaw = fs.readFileSync(vaultPath, 'utf8');
    const vault = JSON.parse(vaultRaw);

    expect(vault.totalCards).toBeGreaterThan(1000);
    expect(vault.categories.map((c: { category: string }) => c.category)).toEqual(['Pokemon']);
    expect(vault.cards.every((c: { category: string }) => c.category === 'Pokemon')).toBe(true);
    expect(vaultRaw.toLowerCase()).not.toContain('market price');
    expect(vaultRaw.toLowerCase()).not.toContain('average cost');
    expect(vaultRaw).not.toMatch(/\$[0-9]/);
  });
});
