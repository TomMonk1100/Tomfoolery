#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const archiveDir = path.join(rootDir, 'public', 'archive');
const outputPath = path.join(archiveDir, 'tweet-starfield.json');
const metaPath = path.join(archiveDir, 'tweets-meta.json');

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
}

function getDaysInYear(year) {
  return isLeapYear(year) ? 366 : 365;
}

function getDayOfYear0Based(year, month, day) {
  const daysInMonths = [
    0,
    31,
    isLeapYear(year) ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31
  ];
  let doy = 0;
  for (let m = 1; m < month; m++) {
    doy += daysInMonths[m];
  }
  doy += (day - 1);
  return doy;
}

function buildStarfieldData() {
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  const minYear = Number(meta.minYear || meta.years?.[0] || 2008);
  const maxYear = Number(meta.maxYear || meta.years?.[1] || 2018);

  const months = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
  let allTweets = [];

  for (const mStr of months) {
    const filePath = path.join(archiveDir, `tweets-m${mStr}.json`);
    if (fs.existsSync(filePath)) {
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (Array.isArray(data)) {
        allTweets.push(...data);
      }
    }
  }

  const yearCounts = {};
  for (let y = minYear; y <= maxYear; y++) {
    yearCounts[String(y)] = 0;
  }

  const monthDayCounts = {};
  const points = [];

  for (const tweet of allTweets) {
    const ts = tweet.ts; // "YYYY-MM-DD HH:MM"
    if (!ts || typeof ts !== 'string') continue;
    const year = Number(ts.slice(0, 4));
    const month = Number(ts.slice(5, 7));
    const day = Number(ts.slice(8, 10));
    const hour = Number(ts.slice(11, 13));
    const minute = Number(ts.slice(14, 16));

    const daysInYear = getDaysInYear(year);
    const dayOfYear0Based = getDayOfYear0Based(year, month, day);

    const yearOffsetFloat = Number(((year - minYear) + (dayOfYear0Based / daysInYear)).toFixed(4));
    const hourFloat = Number((hour + (minute / 60)).toFixed(3));

    points.push([yearOffsetFloat, hourFloat, month, day]);

    const yKey = String(year);
    yearCounts[yKey] = (yearCounts[yKey] || 0) + 1;

    const mdKey = `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    monthDayCounts[mdKey] = (monthDayCounts[mdKey] || 0) + 1;
  }

  // Sort points deterministically by (yearOffsetFloat, hourFloat, month, day)
  points.sort((a, b) => {
    if (a[0] !== b[0]) return a[0] - b[0];
    if (a[1] !== b[1]) return a[1] - b[1];
    if (a[2] !== b[2]) return a[2] - b[2];
    return a[3] - b[3];
  });

  // Sort yearCounts keys
  const sortedYearCounts = {};
  Object.keys(yearCounts).sort().forEach(k => {
    sortedYearCounts[k] = yearCounts[k];
  });

  // Sort monthDayCounts keys
  const sortedMonthDayCounts = {};
  Object.keys(monthDayCounts).sort().forEach(k => {
    sortedMonthDayCounts[k] = monthDayCounts[k];
  });

  return {
    total: points.length,
    minYear,
    maxYear,
    yearCounts: sortedYearCounts,
    monthDayCounts: sortedMonthDayCounts,
    points
  };
}

const isCheck = process.argv.includes('--check');

if (isCheck) {
  if (!fs.existsSync(outputPath)) {
    console.error(`Error: ${outputPath} does not exist.`);
    process.exit(1);
  }
  const existingContent = fs.readFileSync(outputPath, 'utf8');
  const generated = buildStarfieldData();
  const generatedContent = JSON.stringify(generated);

  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  if (generated.total !== meta.total) {
    console.error(`Error: Generated total (${generated.total}) does not match tweets-meta.json total (${meta.total}).`);
    process.exit(1);
  }

  if (existingContent.trim() !== generatedContent.trim()) {
    console.error(`Error: ${outputPath} is out of date or does not match generated starfield data.`);
    process.exit(1);
  }

  console.log(`✓ tweet-starfield.json check passed successfully. Total points: ${generated.total}`);
  process.exit(0);
} else {
  const data = buildStarfieldData();
  const jsonString = JSON.stringify(data);
  fs.writeFileSync(outputPath, jsonString, 'utf8');
  const stats = fs.statSync(outputPath);
  const sizeKb = (stats.size / 1024).toFixed(2);
  console.log(`✓ Generated ${outputPath} (${sizeKb} KB, total points: ${data.total})`);
}
