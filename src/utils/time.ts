export function parseTimeToMinutes(value?: string | null): number {
  if (!value) return 0;
  const trimmed = value.trim();
  const negative = trimmed.startsWith('-') || trimmed.endsWith('-');
  const normalized = trimmed.replace(/[\[\]+-]/g, '');
  const match = normalized.match(/(\d{1,4}):(\d{2})/);
  if (!match) return 0;
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return negative ? -minutes : minutes;
}

export function formatMinutes(minutes: number, options: { signed?: boolean; zeroDash?: boolean } = {}): string {
  if (options.zeroDash && minutes === 0) return '-';
  const sign = minutes < 0 ? '-' : options.signed && minutes > 0 ? '+' : '';
  const absolute = Math.abs(Math.round(minutes));
  const hours = Math.floor(absolute / 60);
  const mins = absolute % 60;
  return `${sign}${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function minutesToDecimalHours(minutes: number): number {
  return Math.round((minutes / 60) * 100) / 100;
}

export function parseBrazilianDate(value: string): Date | null {
  const match = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  return new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
}

export function monthKeyFromPeriod(periodStart: string, periodLabel: string): string {
  const date = parseBrazilianDate(periodStart);
  if (date) return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  return periodLabel || 'Sem periodo';
}

export function labelMonth(key: string): string {
  const [year, month] = key.split('-');
  if (!year || !month) return key;
  return `${month}/${year}`;
}
