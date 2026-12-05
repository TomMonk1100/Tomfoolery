export function formatMoney(n: number): string {
  if (!isFinite(n) || isNaN(n)) return '$0.00';
  if (n < 0) return '-' + formatMoney(-n);
  if (n < 10) return '$' + n.toFixed(2);
  if (n < 1000) return '$' + Math.floor(n).toLocaleString();
  
  const suffixes = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  const i = Math.floor(Math.log10(n) / 3);
  if (i >= suffixes.length) {
    return '$' + n.toExponential(2);
  }
  const scaled = n / Math.pow(10, i * 3);
  return '$' + scaled.toFixed(2) + suffixes[i];
}

export function formatRate(n: number): string {
  return formatMoney(n) + '/s';
}

export function formatInt(n: number): string {
  if (!isFinite(n) || isNaN(n)) return '0';
  return Math.floor(n).toLocaleString();
}

export function formatTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}
