import type { EmployeeRecord } from '../types';
import { calculateStatus } from './pdfParser';

const STORAGE_KEY = 'rh-ponto-dashboard-records';

export function loadRecords(): EmployeeRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as EmployeeRecord[]).map(normalizeRecord) : [];
  } catch {
    return [];
  }
}

export function saveRecords(records: EmployeeRecord[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

export function mergeRecords(existing: EmployeeRecord[], incoming: EmployeeRecord[], overtimeLimitMinutes: number): EmployeeRecord[] {
  const byId = new Map(existing.map((record) => [record.id, record]));

  for (const record of incoming) {
    const current = byId.get(record.id);
    byId.set(record.id, {
      ...record,
      status: calculateStatus(record.overtimeMinutes, record.absenceMinutes, record.delayMinutes, overtimeLimitMinutes),
      overtimeReason: current?.overtimeReason || record.overtimeReason,
      customReason: current?.customReason || record.customReason,
      notes: current?.notes || record.notes,
      sourceFiles: Array.from(new Set([...(current?.sourceFiles || []), ...record.sourceFiles]))
    });
  }

  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

function normalizeRecord(record: EmployeeRecord): EmployeeRecord {
  const deductedAbsenceMinutes = record.deductedAbsenceMinutes ?? record.absenceMinutes ?? 0;
  const absenceMinutes = record.absenceMinutes ?? deductedAbsenceMinutes;

  return {
    ...record,
    absenceMinutes,
    deductedAbsenceMinutes,
    hourBankMinutes: record.overtimeMinutes - absenceMinutes,
    justifiedAbsenceMinutes: record.justifiedAbsenceMinutes ?? 0,
    unjustifiedAbsenceMinutes: record.unjustifiedAbsenceMinutes ?? 0
  };
}
