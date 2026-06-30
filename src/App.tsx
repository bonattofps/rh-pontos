import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Alert,
  AppBar,
  Box,
  Button,
  Chip,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  IconButton,
  InputLabel,
  LinearProgress,
  MenuItem,
  Paper,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery
} from '@mui/material';
import Grid from '@mui/material/GridLegacy';
import { useTheme } from '@mui/material/styles';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import GridOnIcon from '@mui/icons-material/GridOn';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import VisibilityIcon from '@mui/icons-material/Visibility';
import SaveAltIcon from '@mui/icons-material/SaveAlt';
import BusinessCenterIcon from '@mui/icons-material/BusinessCenter';
import MoreTimeIcon from '@mui/icons-material/MoreTime';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis
} from 'recharts';
import type { DashboardFilters, EmployeeRecord, EmployeeStatus } from './types';
import { exportConsolidatedPdf, exportExcel, exportIndividualPdf } from './services/exporters';
import { calculateStatus, parsePdfFiles } from './services/pdfParser';
import { loadRecords, mergeRecords, saveRecords } from './services/storage';
import { formatMinutes, labelMonth, minutesToDecimalHours, parseBrazilianDate } from './utils/time';

const STATUS_COLORS: Record<EmployeeStatus, 'success' | 'info' | 'error' | 'warning'> = {
  Regular: 'success',
  'Com extra': 'info',
  'Acima do limite': 'error',
  Pendencia: 'warning'
};

const PIE_COLORS = ['#15406f', '#1f8a70', '#b96d16', '#c63737', '#6b7280', '#3f6e86'];

const initialFilters: DashboardFilters = {
  name: '',
  period: '',
  sector: '',
  status: '',
  minOvertimeHours: ''
};

export default function App() {
  const theme = useTheme();
  const isSmall = useMediaQuery(theme.breakpoints.down('md'));
  const uploadRef = useRef<HTMLInputElement | null>(null);
  const [records, setRecords] = useState<EmployeeRecord[]>(() => loadRecords());
  const [filters, setFilters] = useState<DashboardFilters>(initialFilters);
  const [selected, setSelected] = useState<EmployeeRecord | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [message, setMessage] = useState('');
  const [overtimeLimitHours, setOvertimeLimitHours] = useState(2);

  const overtimeLimitMinutes = overtimeLimitHours * 60;

  useEffect(() => {
    saveRecords(records);
  }, [records]);

  const recordsWithStatus = useMemo(
    () =>
      records.map((record) => ({
        ...record,
        status: calculateStatus(record.overtimeMinutes, record.absenceMinutes, record.delayMinutes, overtimeLimitMinutes)
      })),
    [records, overtimeLimitMinutes]
  );
  const filteredRecords = useMemo(() => applyFilters(recordsWithStatus, filters), [recordsWithStatus, filters]);
  const metrics = useMemo(() => calculateMetrics(filteredRecords), [filteredRecords]);
  const sectors = useMemo(() => Array.from(new Set(recordsWithStatus.map((record) => record.sector))).filter(Boolean), [recordsWithStatus]);
  const periods = useMemo(() => Array.from(new Set(recordsWithStatus.map((record) => record.periodLabel))).filter(Boolean), [recordsWithStatus]);
  const chartData = useMemo(() => buildCharts(filteredRecords), [filteredRecords]);

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    setIsImporting(true);
    setMessage('');
    try {
      const result = await parsePdfFiles(Array.from(files), overtimeLimitMinutes);
      setRecords((current) => mergeRecords(current, result.records, overtimeLimitMinutes));
      setMessage(`${result.records.length} colaborador(es) importado(s) de ${result.filesRead} arquivo(s), com ${result.pagesRead} pagina(s) lidas.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel ler os PDFs enviados.');
    } finally {
      setIsImporting(false);
      if (uploadRef.current) uploadRef.current.value = '';
    }
  }

  function updateRecord(id: string, patch: Partial<EmployeeRecord>) {
    setRecords((current) => current.map((record) => (record.id === id ? { ...record, ...patch } : record)));
    setSelected((current) => (current?.id === id ? { ...current, ...patch } : current));
  }

  function clearData() {
    setRecords([]);
    setSelected(null);
    setMessage('Dados locais removidos.');
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar position="sticky" color="inherit" elevation={0} sx={{ borderBottom: '1px solid #dfe7f1' }}>
        <Toolbar sx={{ gap: 2, minHeight: 72 }}>
          <Box
            sx={{
              width: 40,
              height: 40,
              borderRadius: 2,
              bgcolor: 'primary.main',
              color: '#fff',
              display: 'grid',
              placeItems: 'center',
              fontWeight: 900
            }}
          >
            RH
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="h6" noWrap>
              Ponto Executivo
            </Typography>
            <Typography variant="body2" color="text.secondary" noWrap>
              Leitura automatica de folhas de ponto e gestao de horas extras
            </Typography>
          </Box>
          {!isSmall && (
            <Stack direction="row" spacing={1}>
              <Button startIcon={<PictureAsPdfIcon />} variant="outlined" disabled={!filteredRecords.length} onClick={() => exportConsolidatedPdf(filteredRecords)}>
                PDF RH
              </Button>
              <Button startIcon={<GridOnIcon />} variant="outlined" disabled={!filteredRecords.length} onClick={() => exportExcel(filteredRecords, filters)}>
                Excel
              </Button>
              <Button startIcon={<UploadFileIcon />} variant="contained" onClick={() => uploadRef.current?.click()}>
                Importar PDFs
              </Button>
            </Stack>
          )}
        </Toolbar>
      </AppBar>

      <input ref={uploadRef} type="file" accept="application/pdf" multiple onChange={(event) => handleFiles(event.target.files)} />

      <Container maxWidth="xl" sx={{ py: 3 }}>
        {isImporting && <LinearProgress sx={{ mb: 2, borderRadius: 2 }} />}
        {message && (
          <Alert severity={message.includes('Nao foi') ? 'error' : 'success'} sx={{ mb: 2 }}>
            {message}
          </Alert>
        )}

        <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, mb: 3, border: '1px solid #dfe7f1' }}>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} lg={5}>
              <Typography variant="h5">Dashboard RH</Typography>
              <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                Importe PDFs do RH NET Social ou folhas de ponto com estrutura similar para consolidar horas, motivos e relatorios.
              </Typography>
            </Grid>
            <Grid item xs={12} md={6} lg={3}>
              <TextField
                fullWidth
                type="number"
                label="Limite do banco de horas"
                value={overtimeLimitHours}
                inputProps={{ min: 0, step: 0.5 }}
                onChange={(event) => setOvertimeLimitHours(Number(event.target.value || 0))}
                helperText="Banco positivo acima deste limite fica em vermelho."
              />
            </Grid>
            <Grid item xs={12} md={6} lg={4}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} justifyContent="flex-end">
                <Button startIcon={<UploadFileIcon />} variant="contained" onClick={() => uploadRef.current?.click()}>
                  Importar PDFs
                </Button>
                <Button startIcon={<SaveAltIcon />} variant="outlined" disabled={!filteredRecords.length} onClick={() => exportConsolidatedPdf(filteredRecords)}>
                  PDF RH
                </Button>
                <Button startIcon={<GridOnIcon />} variant="outlined" disabled={!filteredRecords.length} onClick={() => exportExcel(filteredRecords, filters)}>
                  Excel
                </Button>
              </Stack>
            </Grid>
          </Grid>
        </Paper>

        <Grid container spacing={2} sx={{ mb: 3 }}>
          <KpiCard icon={<BusinessCenterIcon />} label="Colaboradores" value={String(metrics.totalEmployees)} accent="#15406f" />
          <KpiCard icon={<MoreTimeIcon />} label="Horas extras" value={formatMinutes(metrics.overtime)} accent="#1f8a70" />
          <KpiCard icon={<EventBusyIcon />} label="(-) Horas faltas" value={formatMinutes(metrics.absences)} accent="#c63737" />
          <KpiCard icon={<AccountBalanceIcon />} label="Banco de horas" value={formatMinutes(metrics.hourBank, { signed: true })} accent="#3f6e86" />
          <KpiCard icon={<WarningAmberIcon />} label="Atrasos" value={formatMinutes(metrics.delays)} accent="#b96d16" />
        </Grid>

        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} lg={6}>
            <ChartPanel title="Horas extras por colaborador">
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={chartData.overtimeByEmployee}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5ebf2" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-20} textAnchor="end" height={70} />
                  <YAxis tickFormatter={(value) => `${value}h`} />
                  <ChartTooltip formatter={(value) => [`${value}h`, 'Horas extras']} />
                  <Bar dataKey="horas" radius={[4, 4, 0, 0]} fill="#1f8a70" />
                </BarChart>
              </ResponsiveContainer>
            </ChartPanel>
          </Grid>
          <Grid item xs={12} lg={6}>
            <ChartPanel title="Ranking de horas extras">
              <ResponsiveContainer width="100%" height={300}>
                <BarChart layout="vertical" data={chartData.ranking}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5ebf2" />
                  <XAxis type="number" tickFormatter={(value) => `${value}h`} />
                  <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 11 }} />
                  <ChartTooltip formatter={(value) => [`${value}h`, 'Horas extras']} />
                  <Bar dataKey="horas" radius={[0, 4, 4, 0]} fill="#15406f" />
                </BarChart>
              </ResponsiveContainer>
            </ChartPanel>
          </Grid>
          <Grid item xs={12} md={5}>
            <ChartPanel title="Distribuicao por setor">
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie data={chartData.sectorDistribution} dataKey="value" nameKey="name" innerRadius={58} outerRadius={92} paddingAngle={2}>
                    {chartData.sectorDistribution.map((_, index) => (
                      <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <ChartTooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </ChartPanel>
          </Grid>
          <Grid item xs={12} md={7}>
            <ChartPanel title="Evolucao mensal das horas extras">
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={chartData.monthlyEvolution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5ebf2" />
                  <XAxis dataKey="month" />
                  <YAxis tickFormatter={(value) => `${value}h`} />
                  <ChartTooltip formatter={(value) => [`${value}h`, 'Horas extras']} />
                  <Line type="monotone" dataKey="horas" stroke="#c63737" strokeWidth={3} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </ChartPanel>
          </Grid>
        </Grid>

        <Paper elevation={0} sx={{ border: '1px solid #dfe7f1', overflow: 'hidden' }}>
          <Box sx={{ p: 2.5 }}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
              <Box sx={{ flex: 1 }}>
                <Typography variant="h6">Colaboradores</Typography>
                <Typography variant="body2" color="text.secondary">
                  {filteredRecords.length} registro(s) exibido(s)
                </Typography>
              </Box>
              <Button color="error" startIcon={<DeleteOutlineIcon />} disabled={!records.length} onClick={clearData}>
                Limpar dados
              </Button>
            </Stack>
            <Grid container spacing={2} sx={{ mt: 1 }}>
              <Grid item xs={12} md={3}>
                <TextField fullWidth label="Nome" value={filters.name} onChange={(event) => setFilters({ ...filters, name: event.target.value })} />
              </Grid>
              <Grid item xs={12} md={2}>
                <FormControl fullWidth>
                  <InputLabel>Periodo</InputLabel>
                  <Select label="Periodo" value={filters.period} onChange={(event) => setFilters({ ...filters, period: event.target.value })}>
                    <MenuItem value="">Todos</MenuItem>
                    {periods.map((period) => (
                      <MenuItem key={period} value={period}>
                        {period}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={2}>
                <TextField
                  fullWidth
                  type="number"
                  label="Min. extras"
                  value={filters.minOvertimeHours}
                  onChange={(event) => setFilters({ ...filters, minOvertimeHours: event.target.value })}
                />
              </Grid>
              <Grid item xs={12} md={3}>
                <FormControl fullWidth>
                  <InputLabel>Setor</InputLabel>
                  <Select label="Setor" value={filters.sector} onChange={(event) => setFilters({ ...filters, sector: event.target.value })}>
                    <MenuItem value="">Todos</MenuItem>
                    {sectors.map((sector) => (
                      <MenuItem key={sector} value={sector}>
                        {sector}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={2}>
                <FormControl fullWidth>
                  <InputLabel>Status</InputLabel>
                  <Select label="Status" value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
                    <MenuItem value="">Todos</MenuItem>
                    {(['Regular', 'Com extra', 'Acima do limite', 'Pendencia'] as EmployeeStatus[]).map((status) => (
                      <MenuItem key={status} value={status}>
                        {status}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
            </Grid>
          </Box>
          <Divider />
          <TableContainer sx={{ maxHeight: 560 }}>
            <Table stickyHeader size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Nome</TableCell>
                  <TableCell>Matricula</TableCell>
                  <TableCell>Periodo</TableCell>
                  <TableCell align="right">Extras</TableCell>
                  <TableCell align="right">(-) Faltas</TableCell>
                  <TableCell align="right">Banco</TableCell>
                  <TableCell>Motivo da hora extra</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Acoes</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredRecords.map((record) => (
                  <TableRow key={record.id} hover>
                    <TableCell sx={{ minWidth: 220 }}>
                      <Typography fontWeight={750}>{record.name}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {record.role}
                      </Typography>
                    </TableCell>
                    <TableCell>{record.employeeNumber}</TableCell>
                    <TableCell>{record.periodLabel}</TableCell>
                    <TableCell align="right" sx={{ color: 'text.primary', fontWeight: 700 }}>
                      {formatMinutes(record.overtimeMinutes)}
                    </TableCell>
                    <TableCell align="right" sx={{ color: 'text.primary', fontWeight: 700 }}>
                      {formatMinutes(record.absenceMinutes)}
                    </TableCell>
                    <TableCell align="right" sx={bankCellSx(record.hourBankMinutes, overtimeLimitMinutes)}>
                      {formatMinutes(record.hourBankMinutes, { signed: true })}
                    </TableCell>
                    <TableCell sx={{ minWidth: 260 }}>
                      <TextField
                        size="small"
                        fullWidth
                        placeholder="Escreva o motivo"
                        value={manualReason(record)}
                        onChange={(event) => updateRecord(record.id, { customReason: event.target.value, overtimeReason: '' })}
                      />
                    </TableCell>
                    <TableCell>
                      <Chip size="small" color={STATUS_COLORS[record.status]} label={record.status} />
                    </TableCell>
                    <TableCell align="right">
                      <Tooltip title="Detalhar colaborador">
                        <IconButton onClick={() => setSelected(record)}>
                          <VisibilityIcon />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
                {!filteredRecords.length && (
                  <TableRow>
                    <TableCell colSpan={9} align="center" sx={{ py: 6 }}>
                      <Typography color="text.secondary">Importe uma ou mais folhas de ponto em PDF para iniciar a analise.</Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      </Container>

      <EmployeeDialog record={selected} onClose={() => setSelected(null)} onUpdate={updateRecord} />
    </Box>
  );
}

function KpiCard({ icon, label, value, accent }: { icon: ReactNode; label: string; value: string; accent: string }) {
  return (
    <Grid item xs={12} sm={6} lg={2.4}>
      <Paper elevation={0} sx={{ p: 2.25, border: '1px solid #dfe7f1', boxShadow: '0 10px 30px rgba(22, 48, 82, 0.06)' }}>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Box sx={{ width: 42, height: 42, borderRadius: 2, bgcolor: `${accent}14`, color: accent, display: 'grid', placeItems: 'center' }}>{icon}</Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" color="text.secondary" noWrap>
              {label}
            </Typography>
            <Typography variant="h5" sx={{ mt: 0.25 }}>
              {value}
            </Typography>
          </Box>
        </Stack>
      </Paper>
    </Grid>
  );
}

function ChartPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Paper elevation={0} sx={{ p: 2.25, border: '1px solid #dfe7f1', height: '100%' }}>
      <Typography variant="h6" sx={{ mb: 1.5 }}>
        {title}
      </Typography>
      {children}
    </Paper>
  );
}

function EmployeeDialog({
  record,
  onClose,
  onUpdate
}: {
  record: EmployeeRecord | null;
  onClose: () => void;
  onUpdate: (id: string, patch: Partial<EmployeeRecord>) => void;
}) {
  if (!record) return null;
  const positiveHistory = record.dailyEntries.filter((entry) => entry.balanceMinutes > 0);

  return (
    <Dialog open={Boolean(record)} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Stack direction="row" alignItems="center" spacing={1} justifyContent="space-between">
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h6" noWrap>
              {record.name}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Matricula {record.employeeNumber} - {record.periodLabel}
            </Typography>
          </Box>
          <Chip color={STATUS_COLORS[record.status]} label={record.status} />
        </Stack>
      </DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={2}>
          {[
            ['Cargo', record.role],
            ['Setor', record.sector],
            ['Horas trabalhadas', formatMinutes(record.hoursWorkedMinutes)],
            ['Horas extras', formatMinutes(record.overtimeMinutes)],
            ['(-) Horas faltas', formatMinutes(record.absenceMinutes)],
            ['Banco de horas', formatMinutes(record.hourBankMinutes, { signed: true })],
            ['Atrasos', formatMinutes(record.delayMinutes)],
            ['HFJ justificadas', formatMinutes(record.justifiedAbsenceMinutes)],
            ['HFNJ nao justificadas', formatMinutes(record.unjustifiedAbsenceMinutes)],
            ['Fonte', record.sourceFiles.join(', ')]
          ].map(([label, value]) => (
            <Grid item xs={12} sm={6} md={3} key={label}>
              <Paper variant="outlined" sx={{ p: 1.5, height: '100%' }}>
                <Typography variant="caption" color="text.secondary">
                  {label}
                </Typography>
                <Typography fontWeight={800}>{value}</Typography>
              </Paper>
            </Grid>
          ))}
          <Grid item xs={12}>
            <TextField
              fullWidth
              label="Motivo da hora extra"
              placeholder="Escreva a justificativa manualmente"
              value={manualReason(record)}
              onChange={(event) => onUpdate(record.id, { customReason: event.target.value, overtimeReason: '' })}
            />
          </Grid>
          <Grid item xs={12}>
            <TextField
              fullWidth
              multiline
              minRows={3}
              label="Observacoes livres"
              value={record.notes}
              onChange={(event) => onUpdate(record.id, { notes: event.target.value })}
            />
          </Grid>
          <Grid item xs={12}>
            <Typography variant="h6" sx={{ mb: 1 }}>
              Historico de horas extras
            </Typography>
            <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 260 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>Data</TableCell>
                    <TableCell>Dia</TableCell>
                    <TableCell align="right">Trabalhadas</TableCell>
                    <TableCell align="right">Saldo</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(positiveHistory.length ? positiveHistory : record.dailyEntries).map((entry) => (
                    <TableRow key={`${record.id}-${entry.date}`}>
                      <TableCell>{entry.date}</TableCell>
                      <TableCell>{entry.weekday}</TableCell>
                      <TableCell align="right">{formatMinutes(entry.workedMinutes)}</TableCell>
                      <TableCell align="right">{formatMinutes(entry.balanceMinutes, { signed: true })}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Fechar</Button>
        <Button startIcon={<PictureAsPdfIcon />} variant="contained" onClick={() => exportIndividualPdf(record)}>
          Gerar PDF individual
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function applyFilters(records: EmployeeRecord[], filters: DashboardFilters) {
  const minOvertime = Number(filters.minOvertimeHours || 0) * 60;
  return records.filter((record) => {
    const byName = !filters.name || record.name.toLocaleLowerCase('pt-BR').includes(filters.name.toLocaleLowerCase('pt-BR'));
    const byPeriod = !filters.period || record.periodLabel === filters.period;
    const bySector = !filters.sector || record.sector === filters.sector;
    const byStatus = !filters.status || record.status === filters.status;
    const byOvertime = record.overtimeMinutes >= minOvertime;
    return byName && byPeriod && bySector && byStatus && byOvertime;
  });
}

function manualReason(record: EmployeeRecord): string {
  if (record.customReason) return record.customReason;
  if (record.overtimeReason && record.overtimeReason !== 'Outro') return record.overtimeReason;
  return '';
}

function bankCellSx(hourBankMinutes: number, overtimeLimitMinutes: number) {
  if (hourBankMinutes > overtimeLimitMinutes) {
    return {
      color: 'error.main',
      fontWeight: 850,
      bgcolor: '#fff4f4'
    };
  }

  if (hourBankMinutes < 0) {
    return {
      color: 'warning.main',
      fontWeight: 850,
      bgcolor: '#fff8ed'
    };
  }

  return {
    color: 'text.primary',
    fontWeight: 700
  };
}

function calculateMetrics(records: EmployeeRecord[]) {
  return records.reduce(
    (acc, record) => ({
      totalEmployees: acc.totalEmployees + 1,
      overtime: acc.overtime + record.overtimeMinutes,
      delays: acc.delays + record.delayMinutes,
      absences: acc.absences + record.absenceMinutes,
      hourBank: acc.hourBank + record.hourBankMinutes
    }),
    { totalEmployees: 0, overtime: 0, delays: 0, absences: 0, hourBank: 0 }
  );
}

function buildCharts(records: EmployeeRecord[]) {
  const overtimeByEmployee = records
    .filter((record) => record.overtimeMinutes > 0)
    .map((record) => ({ name: shortName(record.name), horas: minutesToDecimalHours(record.overtimeMinutes) }))
    .sort((a, b) => b.horas - a.horas)
    .slice(0, 10);

  const sectorMap = new Map<string, number>();
  records.forEach((record) => sectorMap.set(record.sector, (sectorMap.get(record.sector) || 0) + 1));

  const monthMap = new Map<string, number>();
  records.forEach((record) => {
    const dailyPositive = record.dailyEntries
      .filter((entry) => entry.balanceMinutes > 0)
      .reduce((sum, entry) => {
        const date = parseBrazilianDate(entry.date);
        const key = date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}` : record.monthKey;
        monthMap.set(key, (monthMap.get(key) || 0) + entry.balanceMinutes);
        return sum + entry.balanceMinutes;
      }, 0);
    if (!dailyPositive) {
      monthMap.set(record.monthKey, (monthMap.get(record.monthKey) || 0) + record.overtimeMinutes);
    }
  });

  return {
    overtimeByEmployee,
    ranking: overtimeByEmployee.slice(0, 7),
    sectorDistribution: Array.from(sectorMap.entries()).map(([name, value]) => ({ name, value })),
    monthlyEvolution: Array.from(monthMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, minutes]) => ({ month: labelMonth(month), horas: minutesToDecimalHours(minutes) }))
  };
}

function shortName(name: string) {
  const parts = name.split(' ').filter(Boolean);
  if (parts.length <= 2) return name;
  return `${parts[0]} ${parts[parts.length - 1]}`;
}
