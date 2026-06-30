import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';
import type { DailyEntry, EmployeeRecord, EmployeeStatus, ImportResult } from '../types';
import { monthKeyFromPeriod, parseTimeToMinutes } from '../utils/time';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

const EMPTY_REASON = '';
const BR_DATE = String.raw`\d{2}\/\d{2}\/\d{4}`;
const TIME_TOKEN = /[\[]?-?\d{1,4}:\d{2}[\]]?-?/g;

export async function parsePdfFiles(files: File[], overtimeLimitMinutes: number): Promise<ImportResult> {
  const batches = await Promise.all(files.map((file) => parseSinglePdf(file, overtimeLimitMinutes)));
  return {
    records: batches.flatMap((batch) => batch.records),
    pagesRead: batches.reduce((sum, batch) => sum + batch.pagesRead, 0),
    filesRead: files.length
  };
}

async function parseSinglePdf(file: File, overtimeLimitMinutes: number): Promise<ImportResult> {
  const bytes = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
  const records: EmployeeRecord[] = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const text = await extractPageText(page);
    const record = parseEmployeePage(text, file.name, overtimeLimitMinutes);
    if (record) records.push(record);
  }

  return { records, pagesRead: pdf.numPages, filesRead: 1 };
}

async function extractPageText(page: { getTextContent: () => Promise<{ items: unknown[] }> }) {
  const content = await page.getTextContent();
  const rows: Array<{ y: number; items: Array<{ x: number; text: string }> }> = [];

  for (const item of content.items as Array<{ str: string; transform: number[] }>) {
    const text = item.str.trim();
    if (!text) continue;
    const x = item.transform[4];
    const y = item.transform[5];
    let row = rows.find((candidate) => Math.abs(candidate.y - y) <= 2);
    if (!row) {
      row = { y, items: [] };
      rows.push(row);
    }
    row.items.push({ x, text });
  }

  return rows
    .sort((a, b) => b.y - a.y)
    .map((row) =>
      row.items
        .sort((a, b) => a.x - b.x)
        .map((item) => item.text)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean)
    .join('\n');
}

function parseEmployeePage(text: string, sourceFile: string, overtimeLimitMinutes: number): EmployeeRecord | null {
  const lines = text
    .split(/\r?\n/)
    .map(cleanLine)
    .filter(Boolean);

  const period = parsePeriod(text);
  const employeeIndex = lines.findIndex(
    (line, index) =>
      index > 2 &&
      /^\d{1,8}\s+-\s+.{5,}$/.test(line) &&
      !line.includes('UNI SERVICOS') &&
      !line.includes('REGISTROS DE PONTO')
  );

  if (employeeIndex < 0) return null;

  const employeeMatch = lines[employeeIndex].match(/^(\d{1,8})\s+-\s+(.+)$/);
  if (!employeeMatch) return null;

  const employeeNumber = employeeMatch[1].trim();
  const name = titleCase(employeeMatch[2].trim());
  const role = findRole(lines, employeeIndex);
  const group = findLineValue(lines, /^Grupo:\s*(.+)$/i);
  const sector = inferSector(role, group);
  const dailyEntries = parseDailyEntries(lines);
  const hoursWorkedMinutes =
    parseTotal(text, /Horas trabalhadas\s+([+\-]?\[?\d{1,4}:\d{2}\]?-?)/i) ||
    parseTotal(text, /Totais:\s+([+\-]?\[?\d{1,4}:\d{2}\]?-?)/i);
  const overtimeMinutes = Math.max(0, parseTotal(text, /Horas extras\s+([+\-]?\[?\d{1,4}:\d{2}\]?-?)/i));
  const justifiedAbsenceMinutes = parseTotal(text, /HFJ\s+-\s+Horas faltas justificadas\s+\[?(\d{1,4}:\d{2})\]?/i);
  const unjustifiedAbsenceMinutes = parseTotal(text, /HFNJ\s+-\s+Horas faltas n[aã]o justificadas\s+\[?(\d{1,4}:\d{2})\]?/i);
  const deductedAbsenceMinutes = parseTotal(text, /\(\s*-\s*\)\s+Horas faltas\s+([+\-]?\[?\d{1,4}:\d{2}\]?-?)/i);
  const absenceMinutes = deductedAbsenceMinutes || justifiedAbsenceMinutes + unjustifiedAbsenceMinutes;
  const hourBankMinutes = overtimeMinutes - absenceMinutes;
  const delayMinutes = dailyEntries
    .filter((entry) => entry.balanceMinutes < 0)
    .reduce((sum, entry) => sum + Math.abs(entry.balanceMinutes), 0);

  const status = calculateStatus(overtimeMinutes, absenceMinutes, delayMinutes, overtimeLimitMinutes);
  const monthKey = monthKeyFromPeriod(period.start, period.label);
  const id = `${employeeNumber}-${period.start}-${period.end}`.replace(/[^\w-]/g, '-');

  return {
    id,
    employeeNumber,
    registration: employeeNumber,
    name,
    role,
    sector,
    group,
    periodLabel: period.label,
    periodStart: period.start,
    periodEnd: period.end,
    monthKey,
    hoursWorkedMinutes,
    overtimeMinutes,
    hourBankMinutes,
    delayMinutes,
    absenceMinutes,
    deductedAbsenceMinutes,
    justifiedAbsenceMinutes,
    unjustifiedAbsenceMinutes,
    status,
    overtimeReason: EMPTY_REASON,
    customReason: '',
    notes: '',
    sourceFiles: [sourceFile],
    dailyEntries,
    rawText: text
  };
}

function parsePeriod(text: string) {
  const match = text.match(new RegExp(`REGISTROS DE PONTO\\s+-\\s+(.+?)\\s+-\\s+(${BR_DATE})\\s+a\\s+(${BR_DATE})`, 'i'));
  return {
    label: match?.[1]?.trim() || 'Periodo nao identificado',
    start: match?.[2] || '',
    end: match?.[3] || ''
  };
}

function findRole(lines: string[], employeeIndex: number): string {
  const roleLine = lines
    .slice(employeeIndex + 1, employeeIndex + 10)
    .find((line) => /^\d{2,8}\s+-\s+.+/.test(line) && !new RegExp(`^${BR_DATE}`).test(line));
  return roleLine?.replace(/^\d{2,8}\s+-\s+/, '').trim() || 'Cargo nao identificado';
}

function findLineValue(lines: string[], expression: RegExp): string {
  for (const line of lines) {
    const match = line.match(expression);
    if (match) return titleCase(match[1].trim());
  }
  return '';
}

function inferSector(role: string, group: string): string {
  if (role && role !== 'Cargo nao identificado') {
    const [firstPart] = role.split(/\s+-\s+/);
    return titleCase(firstPart.trim());
  }
  return group || 'Nao informado';
}

function parseTotal(text: string, expression: RegExp): number {
  const match = text.match(expression);
  return parseTimeToMinutes(match?.[1]);
}

function parseDailyEntries(lines: string[]): DailyEntry[] {
  return lines.flatMap((line) => {
    const match = line.match(new RegExp(`^(${BR_DATE})\\s+([A-ZÀ-Ú]{3})\\s+(.+)$`));
    if (!match) return [];
    const description = match[3].trim();
    const residual = description.replace(/(?:AFAST\.|\d{2}:\d{2})\s*-\s*(?:AFAST\.|\d{2}:\d{2})/g, ' ').trim();
    const tokens = residual.match(TIME_TOKEN) || [];
    const workedMinutes = tokens.length >= 1 ? parseTimeToMinutes(tokens[0]) : 0;
    const balanceMinutes = tokens.length >= 2 ? parseTimeToMinutes(tokens[1]) : 0;

    return [
      {
        date: match[1],
        weekday: match[2],
        workedMinutes,
        balanceMinutes,
        description,
        isAbsence: /AFAST|FALTA|F[EÉ]RIAS|ATESTADO/i.test(description)
      }
    ];
  });
}

export function calculateStatus(
  overtimeMinutes: number,
  absenceMinutes: number,
  delayMinutes: number,
  overtimeLimitMinutes: number
): EmployeeStatus {
  const hourBankMinutes = overtimeMinutes - absenceMinutes;
  if (hourBankMinutes > overtimeLimitMinutes) return 'Acima do limite';
  if (hourBankMinutes < 0) return 'Pendencia';
  if (overtimeMinutes > 0) return 'Com extra';
  if (absenceMinutes > 0 || delayMinutes > 0) return 'Pendencia';
  return 'Regular';
}

function cleanLine(line: string): string {
  return line.normalize('NFC').replace(/\s+/g, ' ').trim();
}

function titleCase(value: string): string {
  const lowerWords = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'ao']);
  return value
    .toLocaleLowerCase('pt-BR')
    .split(' ')
    .map((word, index) => (index > 0 && lowerWords.has(word) ? word : word.charAt(0).toLocaleUpperCase('pt-BR') + word.slice(1)))
    .join(' ');
}
