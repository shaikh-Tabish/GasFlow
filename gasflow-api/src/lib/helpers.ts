/** Counter map for auto-incrementing sequence numbers */
const counters: Record<string, number> = {};

export async function nextSequence(key: string, startAt = 1): Promise<number> {
  if (counters[key] === undefined) {
    counters[key] = startAt;
  }
  return counters[key]++;
}

export function generateSequenceNumber(prefix: string, seq: number): string {
  const year = new Date().getFullYear();
  const padded = String(seq).padStart(4, '0');
  return `${prefix}-${year}-${padded}`;
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function daysAhead(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

