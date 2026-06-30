import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { DashboardFilters, EmployeeRecord } from '../types';
import { formatMinutes, minutesToDecimalHours } from '../utils/time';

const issuedAt = () => new Date().toLocaleString('pt-BR');

export function exportConsolidatedPdf(records: EmployeeRecord[]) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  drawHeader(doc, 'Relatorio RH Consolidado');
  doc.setFontSize(9);
  doc.text(`Data da emissao: ${issuedAt()}`, 16, 32);

  autoTable(doc, {
    startY: 40,
    head: [['Colaborador', 'Matricula', 'Periodo', 'Setor', 'Horas extras', '(-) Faltas', 'Banco', 'Motivo', 'Status']],
    body: records.map((record) => [
      record.name,
      record.employeeNumber,
      record.periodLabel,
      record.sector,
      formatMinutes(record.overtimeMinutes),
      formatMinutes(record.absenceMinutes),
      formatMinutes(record.hourBankMinutes, { signed: true }),
      reasonLabel(record),
      record.status
    ]),
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [21, 64, 111] },
    columnStyles: { 0: { cellWidth: 48 }, 7: { cellWidth: 42 } }
  });

  const finalY = Math.max((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 170, 170);
  doc.setDrawColor(120);
  doc.line(184, finalY + 18, 270, finalY + 18);
  doc.setFontSize(9);
  doc.text('Assinatura do responsavel', 207, finalY + 24);
  doc.save(`relatorio-rh-consolidado-${Date.now()}.pdf`);
}

export function exportIndividualPdf(record: EmployeeRecord) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawHeader(doc, `Relatorio Individual - ${record.name}`);
  doc.setFontSize(10);
  doc.text(`Data da emissao: ${issuedAt()}`, 16, 34);

  autoTable(doc, {
    startY: 44,
    theme: 'grid',
    body: [
      ['Colaborador', record.name],
      ['Matricula', record.employeeNumber],
      ['Cargo', record.role],
      ['Setor', record.sector],
      ['Periodo', `${record.periodLabel} (${record.periodStart} a ${record.periodEnd})`],
      ['Horas trabalhadas', formatMinutes(record.hoursWorkedMinutes)],
      ['Horas extras', formatMinutes(record.overtimeMinutes)],
      ['(-) Horas faltas', formatMinutes(record.absenceMinutes)],
      ['Banco de horas', formatMinutes(record.hourBankMinutes, { signed: true })],
      ['Atrasos', formatMinutes(record.delayMinutes)],
      ['HFJ justificadas', formatMinutes(record.justifiedAbsenceMinutes)],
      ['HFNJ nao justificadas', formatMinutes(record.unjustifiedAbsenceMinutes)],
      ['Motivo', reasonLabel(record)],
      ['Observacoes', record.notes || '-']
    ],
    styles: { fontSize: 9, cellPadding: 3 },
    columnStyles: { 0: { fillColor: [238, 243, 248], fontStyle: 'bold', cellWidth: 42 } }
  });

  autoTable(doc, {
    startY: ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 118) + 10,
    head: [['Data', 'Dia', 'Trabalhadas', 'Saldo']],
    body: record.dailyEntries.map((entry) => [
      entry.date,
      entry.weekday,
      formatMinutes(entry.workedMinutes),
      formatMinutes(entry.balanceMinutes, { signed: true })
    ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [21, 64, 111] }
  });

  doc.save(`relatorio-individual-${record.employeeNumber}-${Date.now()}.pdf`);
}

export function exportExcel(records: EmployeeRecord[], filters: DashboardFilters) {
  const workbook = XLSX.utils.book_new();
  const dashboard = [
    ['Indicador', 'Valor'],
    ['Total de colaboradores', records.length],
    ['Total de horas extras', minutesToDecimalHours(records.reduce((sum, item) => sum + item.overtimeMinutes, 0))],
    ['Total de atrasos', minutesToDecimalHours(records.reduce((sum, item) => sum + item.delayMinutes, 0))],
    ['Total (-) horas faltas', minutesToDecimalHours(records.reduce((sum, item) => sum + item.absenceMinutes, 0))],
    ['Total banco de horas', minutesToDecimalHours(records.reduce((sum, item) => sum + item.hourBankMinutes, 0))]
  ];

  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(dashboard), 'Dashboard');
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(
      records.map((record) => ({
        Nome: record.name,
        Matricula: record.employeeNumber,
        Cargo: record.role,
        Setor: record.sector,
        Periodo: record.periodLabel,
        'Inicio periodo': record.periodStart,
        'Fim periodo': record.periodEnd,
        'Horas trabalhadas': formatMinutes(record.hoursWorkedMinutes),
        'Horas extras': formatMinutes(record.overtimeMinutes),
        '(-) Horas faltas': formatMinutes(record.absenceMinutes),
        'Banco de horas': formatMinutes(record.hourBankMinutes, { signed: true }),
        Atrasos: formatMinutes(record.delayMinutes),
        'HFJ justificadas': formatMinutes(record.justifiedAbsenceMinutes),
        'HFNJ nao justificadas': formatMinutes(record.unjustifiedAbsenceMinutes),
        Status: record.status,
        Motivo: reasonLabel(record),
        Observacoes: record.notes,
        Arquivos: record.sourceFiles.join(', ')
      }))
    ),
    'Colaboradores'
  );

  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(
      records.flatMap((record) =>
        record.dailyEntries.map((entry) => ({
          Colaborador: record.name,
          Matricula: record.employeeNumber,
          Data: entry.date,
          Dia: entry.weekday,
          Trabalhadas: formatMinutes(entry.workedMinutes),
          Saldo: formatMinutes(entry.balanceMinutes, { signed: true })
        }))
      )
    ),
    'Historico diario'
  );

  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet([
      {
        Nome: filters.name || 'Todos',
        Periodo: filters.period || 'Todos',
        Setor: filters.sector || 'Todos',
        Status: filters.status || 'Todos',
        'Minimo horas extras': filters.minOvertimeHours || '0'
      }
    ]),
    'Filtros ativos'
  );

  XLSX.writeFile(workbook, `dashboard-rh-${Date.now()}.xlsx`);
}

function drawHeader(doc: jsPDF, title: string) {
  doc.setFillColor(21, 64, 111);
  doc.roundedRect(14, 12, 11, 11, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.text('RH', 16.2, 19.3);
  doc.setTextColor(28, 37, 54);
  doc.setFontSize(16);
  doc.text(title, 30, 20);
  doc.setFontSize(9);
  doc.setTextColor(86, 98, 115);
  doc.text('Gestao executiva de ponto e horas extras', 30, 26);
}

function reasonLabel(record: EmployeeRecord): string {
  if (record.customReason) return record.customReason;
  if (record.overtimeReason && record.overtimeReason !== 'Outro') return record.overtimeReason;
  return '-';
}
