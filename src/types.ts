export type EmployeeStatus = 'Regular' | 'Com extra' | 'Acima do limite' | 'Pendencia';

export type OvertimeReason =
  | ''
  | 'Atendimento emergencial'
  | 'Manutencao programada'
  | 'Atividade operacional'
  | 'Cobertura de escala'
  | 'Projeto especial'
  | 'Outro';

export interface DailyEntry {
  date: string;
  weekday: string;
  workedMinutes: number;
  balanceMinutes: number;
  description: string;
  isAbsence: boolean;
}

export interface EmployeeRecord {
  id: string;
  employeeNumber: string;
  registration: string;
  name: string;
  role: string;
  sector: string;
  group: string;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  monthKey: string;
  hoursWorkedMinutes: number;
  overtimeMinutes: number;
  hourBankMinutes: number;
  delayMinutes: number;
  absenceMinutes: number;
  deductedAbsenceMinutes: number;
  justifiedAbsenceMinutes: number;
  unjustifiedAbsenceMinutes: number;
  status: EmployeeStatus;
  overtimeReason: OvertimeReason;
  customReason: string;
  notes: string;
  sourceFiles: string[];
  dailyEntries: DailyEntry[];
  rawText: string;
}

export interface DashboardFilters {
  name: string;
  period: string;
  sector: string;
  status: string;
  minOvertimeHours: string;
}

export interface ImportResult {
  records: EmployeeRecord[];
  pagesRead: number;
  filesRead: number;
}
