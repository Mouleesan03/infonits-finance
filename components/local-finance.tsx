'use client';

import {
  Fragment,
  lazy,
  startTransition,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  AlertTriangle,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Check,
  CircleDollarSign,
  Copy,
  CreditCard,
  Eye,
  FileCheck2,
  FilePlus2,
  FileText,
  Globe2,
  HandCoins,
  Download,
  LayoutDashboard,
  ListTodo,
  Flag,
  RadioTower,
  Mail,
  Menu,
  MessageCircle,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  Sun,
  MessagesSquare,
  Pencil,
  Repeat,
  Building2,
  PieChart,
  Plus,
  ReceiptText,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  UserPlus,
  UserCircle2,
  Users,
  UsersRound,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import type { OfficeSection } from './local-office-modules';
import { invoiceMoneyByProject, projectReceipts } from '@/lib/project-receipts';
import { AttentionBoard, type AttentionHealth, type AttentionItem } from './attention-board';
import { whatsappNumber } from './invoice-share';
import { invoiceReminderMessage } from '@/lib/invoice-reminder';
import { lastCloudSyncKey, LocalCloudSync } from './local-cloud-sync';
import { buildMobilePreviewData, mobilePreviewSeedVersion } from '@/lib/mobile-preview-data';
import {
  projectToCollect,
  projectCompletionMonth,
  projectValueAfterDiscount,
  resolveProjectPaymentStatus,
  summarizeProjectAmounts,
  type ProjectPaymentStatus,
} from '@/lib/local-project-finance';
import { StatusSelect } from './ui/status-select';
import {
  invoicePaymentsById,
  invoiceStatusOverride,
  invoiceTotal,
  resolveInvoiceStatus,
} from '@/lib/local-invoice-status';
import { PageTitle } from './ui/typography';
import { ConfirmDialog } from './ui/confirm-dialog';
import { IdleLock, idleLockOptions, WorkspaceSettingsPage } from './workspace-settings';
import { FormModal } from './ui/form-modal';
import {
  DailyBriefing,
  markBriefingShown,
  shouldShowBriefing,
  type BriefingItem,
} from './daily-briefing';
import {
  costDraftsFrom,
  entryDraftsFrom,
  emptyProjectDraft,
  ProjectSheet,
  type ProjectDraft,
  type ProjectValues,
} from './project-sheet';
import { SuppliersBoard } from './suppliers-board';
import {
  cleanCosts,
  cleanEntries,
  knownSuppliers,
  supplierMoney,
  withTeamWorkers,
  type MoneyEntry,
  type ProjectCost,
} from '@/lib/project-costs';
import { DescriptionAssistant } from './ui/description-assistant';
import { formatWorkspaceMonth, workspaceToday as today } from '@/lib/workspace-date';
import { advanceRecurringDate, type RecurringFrequency } from '@/lib/recurring';
import {
  invoiceProjectIds,
  invoiceProjectShares,
  projectInvoiceRows,
  type InvoiceLine,
} from '@/lib/invoice-lines';
import { paidInvoiceNote, suggestedPaidDate } from '@/lib/paid-invoice';
import {
  cleanExpense,
  expenseTotalForMonth,
  monthlyRunRate,
  occurrencesForMonth,
  paidExpenseEntries,
  unpaidBills,
  type ExpenseRecord,
} from '@/lib/expenses';
import { ExpenseBoard } from './expense-board';
import {
  formatCompactMoney,
  formatCompactNumber,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  formatShortDate,
} from '@/lib/format';
import { PAGE_SIZE, Pagination } from './ui/pagination';
import { moneyDueWithin, moneyReminders, type MoneySources } from '@/lib/money-reminders';

function WorkspaceModuleLoading() {
  return (
    <div className="office-loading" role="status">
      Opening module…
    </div>
  );
}

// The office pages and agent leads are large, so they load on demand. Page switches
// run in a transition, so React keeps the current page on screen while one loads.
const loadOfficeModules = () => import('./local-office-modules');
const loadAgentLeads = () => import('./agent-leads');
const LocalOfficeModule = lazy(() =>
  loadOfficeModules().then((module) => ({ default: module.LocalOfficeModule })),
);
const AgentLeads = lazy(() => loadAgentLeads().then((module) => ({ default: module.AgentLeads })));

type Section =
  | 'dashboard'
  | 'attention'
  | 'projects'
  | 'clients'
  | 'leads'
  | 'expenses'
  | 'suppliers'
  | 'settings'
  | OfficeSection;
export type WorkspacePreferences = {
  businessName: string;
  invoiceBankDefault: boolean;
  bankDetails: string;
  showPaymentTerms: boolean;
  paymentTerms: string;
  notificationsEnabled: boolean;
  invoiceReminderDays: number;
  renewalReminderDays: number;
  eventReminderDays: number;
  idleLockMinutes: number;
};
type LocalClient = {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  country: string;
  address?: string;
  followUpDate?: string;
  notes?: string;
};
type LocalRow = {
  id: string;
  project: string;
  clientId: string;
  value: number;
  currency: string;
  exchangeRate: number;
  note: string;
  discount: number;
  advance: number;
  workDue: number;
  workPaid: number;
  status: ProjectPaymentStatus;
  manualStatus?: ProjectPaymentStatus;
  manualStatusMonth?: string;
  createdAt: string;
  startMonth: string;
  completedMonth?: string;
  recurring: boolean;
  receivedLkr?: number;
  /** Optional stage label such as "Phase 1"; each phase is its own project row. */
  phase?: string;
  /** Optional deadline or planned finish (YYYY-MM-DD), shown on the calendar. */
  endDate?: string;
  /** Outside work by people, printers or companies; sets workDue and workPaid. */
  costs?: ProjectCost[];
  /** Each advance from the client with its day; when present, `advance` is their total. */
  advances?: MoneyEntry[];
};
type LocalExpense = ExpenseRecord;
type FxRate = { date: string; base: string; quote: string; rate: number };
type OfficeOverview = MoneySources & {
  /** Team members from the Team page, offered as workers on project items. */
  team?: Array<{ name: string; status?: string }>;
  documents: Array<{
    id: string;
    kind: 'Invoice' | 'Quotation';
    number: string;
    projectId: string;
    items?: InvoiceLine[];
    clientId?: string;
    issueDate?: string;
    serviceMonth?: string;
    dueDate: string;
    status: string;
    statusOverride?: ReturnType<typeof invoiceStatusOverride>;
    /** Invoices saved as already paid: the day the last money came in. */
    paidDate?: string;
    amount: number;
    taxRate?: number;
    discount?: number;
    advance?: number;
    currency: string;
    exchangeRate: number;
    description?: string;
    notes?: string;
    includeBankDetails?: boolean;
    bankDetails?: string;
    sourceQuotationId?: string;
  }>;
  trashedDocuments: Array<OfficeOverview['documents'][number] & { deletedAt: string }>;
  activityLog: Array<{
    id: string;
    action: string;
    entity: string;
    recordId: string;
    label: string;
    occurredAt: string;
  }>;
  payments: Array<{
    id: string;
    type: 'Income' | 'Expense' | 'Saving' | 'Gold' | 'Loan';
    note: string;
    category: string;
    date: string;
    status: string;
    amount: number;
    currency: string;
    exchangeRate: number;
    invoiceId?: string;
    projectId?: string;
    receiptNumber?: string;
  }>;
  renewals: Array<{
    id: string;
    website: string;
    username?: string;
    websiteUrl?: string;
    siteStatus?: 'Unknown' | 'Online' | 'Issue' | 'Offline' | 'Maintenance';
    monitorError?: string;
    agentConnected?: boolean;
    agentLastSeen?: string;
    sslExpires?: string;
    agentErrors?: Array<{ level: string; lastAt: string }>;
    domainDue: string;
    hostingDue: string;
  }>;
  events: Array<{
    id: string;
    title: string;
    date: string;
    type: string;
    completed?: boolean;
    priority?: 'Low' | 'Medium' | 'High';
    remarks?: string;
    clientId?: string;
    projectId?: string;
    memberId?: string;
  }>;
  letters: Array<{ id: string; client: string; subject: string; date: string }>;
  recurringInvoices: Array<{
    id: string;
    clientId: string;
    projectId: string;
    amount: number;
    currency: string;
    exchangeRate: number;
    frequency: RecurringFrequency;
    nextRun: string;
    description: string;
    active: boolean;
    lastGenerated?: string;
  }>;
};

const storageKey = 'infonits-finance-local-v1';
const officeStorageKey = 'infonits-finance-office-v1';
const previewSeedKey = 'infonits-mobile-preview-seed-version';
const previewSections: Section[] = [
  'dashboard',
  'attention',
  'calendar',
  'todos',
  'leads',
  'clients',
  'invoices',
  'quotations',
  'projects',
  'suppliers',
  'team',
  'posts',
  'payments',
  'expenses',
  'reports',
  'renewals',
  'settings',
  'users',
];
const currencies = ['LKR', 'USD', 'GBP', 'EUR', 'AUD', 'CAD', 'INR', 'AED', 'SGD', 'JPY'];
const countries = [
  'Sri Lanka',
  'Australia',
  'Canada',
  'France',
  'Switzerland',
  'India',
  'Singapore',
  'United Arab Emirates',
  'United Kingdom',
  'United States',
  'Other',
];
const countryFlags: Record<string, string> = {
  'Sri Lanka': '🇱🇰',
  Australia: '🇦🇺',
  Canada: '🇨🇦',
  France: '🇫🇷',
  Switzerland: '🇨🇭',
  India: '🇮🇳',
  Singapore: '🇸🇬',
  'United Arab Emirates': '🇦🇪',
  'United Kingdom': '🇬🇧',
  'United States': '🇺🇸',
  Other: '🌐',
};
const addDays = (date: string, days: number) => {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};
const emptyClient = {
  name: '',
  company: '',
  email: '',
  phone: '',
  country: 'Sri Lanka',
  address: '',
  followUpDate: '',
  notes: '',
};
const defaultPreferences: WorkspacePreferences = {
  businessName: 'Infonits (Pvt) Ltd',
  invoiceBankDefault: false,
  bankDetails: '',
  showPaymentTerms: true,
  paymentTerms: 'Payment is due within 10 days of the invoice date.',
  notificationsEnabled: true,
  invoiceReminderDays: 7,
  renewalReminderDays: 30,
  eventReminderDays: 7,
  idleLockMinutes: 15,
};
/** "Phase 1" → "Phase 2", "Stage 3" → "Stage 4"; anything else becomes "Phase 2". */
function nextPhaseLabel(current: string) {
  const match = current.match(/^(.*?)(\d+)\s*$/);
  return match ? `${match[1]}${Number(match[2]) + 1}` : 'Phase 2';
}
const projectLabel = (row: Pick<LocalRow, 'project' | 'phase'>) =>
  row.phase ? `${row.project} · ${row.phase}` : row.project;
// All money and date text comes from lib/format so every page matches.
const money = (value: number) => formatMoney(value);
const compactNumber = formatCompactNumber;
const compactMoney = (value: number) => formatCompactMoney(value);
const projectMoney = (value: number, currency = 'LKR') => formatMoney(value, currency);
const compactCurrency = (value: number, currency: string) => formatCompactMoney(value, currency);
const shortDate = (value: string, includeYear = true) =>
  includeYear ? formatDate(value) : formatShortDate(value);
const localValue = (value: number, rate: number) => value * rate;
const clientLabel = (client: Pick<LocalClient, 'name' | 'company'>) =>
  client.company.trim() || client.name;

/** Whole days from one YYYY-MM-DD date to another. */
const daysBetweenIso = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

function readOfficeOverview(): OfficeOverview {
  try {
    const saved = JSON.parse(
      localStorage.getItem(officeStorageKey) ?? '{}',
    ) as Partial<OfficeOverview>;
    const paidByInvoice = invoicePaymentsById(saved.payments ?? []);
    return {
      documents: (saved.documents ?? []).map((item) =>
        item.kind === 'Invoice'
          ? {
              ...item,
              status: resolveInvoiceStatus(item, today(), paidByInvoice.get(item.id) ?? 0),
            }
          : item,
      ),
      trashedDocuments: saved.trashedDocuments ?? [],
      activityLog: saved.activityLog ?? [],
      payments: saved.payments ?? [],
      renewals: saved.renewals ?? [],
      events: saved.events ?? [],
      letters: saved.letters ?? [],
      recurringInvoices: saved.recurringInvoices ?? [],
      goldLoans: saved.goldLoans ?? [],
      savingsDeposits: saved.savingsDeposits ?? [],
      personLoans: saved.personLoans ?? [],
      team: saved.team ?? [],
    };
  } catch {
    return {
      documents: [],
      trashedDocuments: [],
      activityLog: [],
      payments: [],
      renewals: [],
      events: [],
      letters: [],
      recurringInvoices: [],
    };
  }
}

type WorkspaceNotification = {
  id: string;
  kind: 'invoice' | 'renewal' | 'event' | 'task' | 'client' | 'bill' | 'money';
  tone: 'urgent' | 'warning' | 'info';
  title: string;
  detail: string;
  when: string;
  sortKey: number;
  section: Section;
};

const notificationIcons = {
  invoice: ReceiptText,
  renewal: Globe2,
  event: CalendarDays,
  task: ListTodo,
  client: UsersRound,
  bill: Wallet,
  money: HandCoins,
} as const;

/** "Today", "Tomorrow", "In 4 days" or "6 days late", counted from today. */
function relativeDueLabel(date: string) {
  if (!date) return '';
  const days = Math.round(
    (new Date(`${date}T00:00:00`).getTime() - new Date(`${today()}T00:00:00`).getTime()) /
      86_400_000,
  );
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return '1 day late';
  if (days < 0) return `${-days} days late`;
  return `In ${days} days`;
}

/** Urgent first, then warnings, then the rest; earliest date first inside each group. */
function sortNotifications(items: WorkspaceNotification[]) {
  const rank = { urgent: 0, warning: 1, info: 2 };
  return [...items].sort((a, b) => rank[a.tone] - rank[b.tone] || a.sortKey - b.sortKey);
}

export function LocalFinance() {
  const [currentMonth, setCurrentMonth] = useState(() => today().slice(0, 7));
  const [viewedMonth, setViewedMonth] = useState('');
  const [storedMonth, setStoredMonth] = useState(currentMonth);
  const month = viewedMonth || currentMonth;
  const [projectTab, setProjectTab] = useState<'active' | 'completed' | 'started'>('active');
  const [projectQuery, setProjectQuery] = useState('');
  const [projectSort, setProjectSort] = useState('recent');
  const [rows, setRows] = useState<LocalRow[]>([]);
  const [clients, setClients] = useState<LocalClient[]>([]);
  const [expenses, setExpenses] = useState<LocalExpense[]>([]);
  const [fxRates, setFxRates] = useState<Record<string, number>>({ LKR: 1 });
  const [fxDate, setFxDate] = useState('');
  const [, setFxStatus] = useState<'loading' | 'live' | 'saved'>('loading');
  const [section, setSection] = useState<Section>('dashboard');
  const [menuOpen, setMenuOpen] = useState(false);
  const [projectFormOpen, setProjectFormOpen] = useState(false);
  const [clientFormOpen, setClientFormOpen] = useState(false);
  const [expenseFormOpen, setExpenseFormOpen] = useState(false);
  const [projectDraft, setProjectDraft] = useState<ProjectDraft>(emptyProjectDraft);
  const [clientDraft, setClientDraft] = useState(emptyClient);
  const [officeOverview, setOfficeOverview] = useState<OfficeOverview>({
    documents: [],
    trashedDocuments: [],
    activityLog: [],
    payments: [],
    renewals: [],
    events: [],
    letters: [],
    recurringInvoices: [],
  });
  const [selectedProjectId, setSelectedProjectId] = useState('');
  /** Suppliers used before, plus active team members offered as workers. */
  const supplierList = withTeamWorkers(
    knownSuppliers(rows, currentMonth),
    (officeOverview.team ?? [])
      .filter((member) => member.status !== 'Inactive')
      .map((member) => member.name),
  );
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [officeFormRequest, setOfficeFormRequest] = useState<OfficeSection | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [briefingOpen, setBriefingOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [notificationTab, setNotificationTab] = useState<'notifications' | 'today'>(
    'notifications',
  );
  const [seenNotifications, setSeenNotifications] = useState<string[]>([]);
  const notificationRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!notificationsOpen) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (!notificationRef.current?.contains(event.target as Node)) setNotificationsOpen(false);
    };
    window.addEventListener('pointerdown', closeOnOutside);
    return () => window.removeEventListener('pointerdown', closeOnOutside);
  }, [notificationsOpen]);
  const [preferences, setPreferences] = useState<WorkspacePreferences>(defaultPreferences);
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => {
    if (!settingsOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSettingsOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [settingsOpen]);
  const [loaded, setLoaded] = useState(false);
  const [deletingProjectId, setDeletingProjectId] = useState('');
  const [mobilePreview, setMobilePreview] = useState(false);
  const incomingFinance = useRef<string | null>(null);

  // Load the large office-module code once the dashboard is idle, so the first
  // visit to Invoices, Calendar, To-do and the other office pages opens instantly.
  useEffect(() => {
    const preload = () => {
      void loadOfficeModules();
      void loadAgentLeads();
    };
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(preload, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = window.setTimeout(preload, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setGlobalSearchOpen(true);
      }
      if (event.key === 'Escape') {
        setGlobalSearchOpen(false);
        setQuickAddOpen(false);
        setMenuOpen(false);
        setNotificationsOpen(false);
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  useEffect(() => {
    const refreshMonth = () => setCurrentMonth(today().slice(0, 7));
    const timer = window.setInterval(refreshMonth, 30_000);
    window.addEventListener('focus', refreshMonth);
    document.addEventListener('visibilitychange', refreshMonth);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshMonth);
      document.removeEventListener('visibilitychange', refreshMonth);
    };
  }, []);

  // Saved data is read before the first paint, so no loading screen is shown.
  useLayoutEffect(() => {
    let active = true;
    let savedDate = '';
    function loadFinance(fromSync = false) {
      const todayDate = today();
      const parsed = JSON.parse(localStorage.getItem(storageKey) ?? '{}') as {
        month?: string;
        rows?: Array<Partial<LocalRow> & { id: string; project: string; value: number }>;
        clients?: LocalClient[];
        expenses?: LocalExpense[];
        fxRates?: Record<string, number>;
        fxDate?: string;
        preferences?: Partial<WorkspacePreferences>;
      } | null;
      const snapshot = {
        month: parsed?.month || todayDate.slice(0, 7),
        rows: (parsed?.rows ?? [])
          .map((row) => ({
            id: row.id,
            project: row.project,
            clientId: row.clientId ?? '',
            value: Number(row.value) || 0,
            currency: row.currency ?? 'LKR',
            exchangeRate: Number(row.exchangeRate) || 1,
            note: row.note ?? '',
            discount: Number(row.discount) || 0,
            advance: Number(row.advance) || 0,
            workDue: Number(row.workDue) || 0,
            workPaid: Number(row.workPaid) || 0,
            status: row.status ?? ('Waiting' as const),
            manualStatus: row.manualStatus,
            manualStatusMonth: row.manualStatusMonth,
            createdAt: row.createdAt ?? todayDate,
            startMonth: row.startMonth ?? (row.createdAt ?? todayDate).slice(0, 7),
            completedMonth: row.completedMonth,
            recurring: row.recurring ?? false,
            phase: typeof row.phase === 'string' && row.phase.trim() ? row.phase.trim() : undefined,
            endDate:
              typeof row.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.endDate)
                ? row.endDate
                : undefined,
            costs: cleanCosts(row.costs),
            advances: cleanEntries(row.advances),
          }))
          .filter(
            (row) =>
              row.project.trim() ||
              row.value ||
              row.discount ||
              row.advance ||
              row.workDue ||
              row.workPaid,
          ),
        clients: (parsed?.clients ?? []).map((client) => ({
          ...client,
          country: client.country ?? '',
          followUpDate: client.followUpDate ?? '',
          notes: client.notes ?? '',
        })),
        expenses: (parsed?.expenses ?? []).map(cleanExpense),
        fxRates: parsed?.fxRates ?? { LKR: 1 },
        fxDate: parsed?.fxDate ?? '',
        preferences: {
          ...defaultPreferences,
          ...parsed?.preferences,
          idleLockMinutes: idleLockOptions.includes(Number(parsed?.preferences?.idleLockMinutes))
            ? Number(parsed?.preferences?.idleLockMinutes)
            : defaultPreferences.idleLockMinutes,
        },
      };
      // The cloud sync has already stored this snapshot. Don't upload it back as a local edit.
      if (fromSync) incomingFinance.current = JSON.stringify(snapshot);
      setStoredMonth(snapshot.month);
      setRows(snapshot.rows);
      setClients(snapshot.clients);
      setExpenses(snapshot.expenses);
      setFxRates(snapshot.fxRates);
      setFxDate(snapshot.fxDate);
      setPreferences(snapshot.preferences);
      return snapshot.fxDate;
    }

    function refreshFinance() {
      try {
        loadFinance(true);
      } catch {
        // A malformed snapshot must not replace the records currently displayed.
      }
    }

    function onStorage(event: StorageEvent) {
      if (event.key === storageKey && event.newValue !== null) refreshFinance();
    }

    window.addEventListener('infonits:cloud-update', refreshFinance);
    window.addEventListener('storage', onStorage);
    try {
      const previewQuery = new URLSearchParams(window.location.search);
      const previewSection = previewQuery.get('ui-section');
      const isMobilePreview =
        process.env.NODE_ENV === 'development' && previewQuery.get('mobile-preview') === '1';
      const isUiPreview =
        process.env.NODE_ENV === 'development' && previewQuery.get('ui-preview') === '1';
      setMobilePreview(isMobilePreview || isUiPreview);
      if (
        process.env.NODE_ENV === 'development' &&
        previewSection &&
        previewSections.includes(previewSection as Section)
      ) {
        setSection(previewSection as Section);
      }
      if (isMobilePreview && localStorage.getItem(previewSeedKey) !== mobilePreviewSeedVersion) {
        const previewData = buildMobilePreviewData();
        localStorage.setItem(storageKey, JSON.stringify(previewData.finance));
        localStorage.setItem(officeStorageKey, JSON.stringify(previewData.office));
        localStorage.setItem(previewSeedKey, mobilePreviewSeedVersion);
      }
      savedDate = loadFinance();
      setFxStatus(savedDate ? 'saved' : 'loading');
      setOfficeOverview(readOfficeOverview());
      setSeenNotifications(
        JSON.parse(localStorage.getItem('infonits-seen-notifications') ?? '[]') as string[],
      );
    } catch {
      setRows([]);
    } finally {
      setLoaded(true);
    }

    async function refreshRates() {
      if (savedDate === today()) {
        if (active) setFxStatus('live');
        return;
      }
      try {
        const response = await fetch(
          'https://api.frankfurter.dev/v2/rates?base=USD&quotes=LKR,GBP,EUR,AUD,CAD,INR,AED,SGD,JPY',
        );
        if (!response.ok) throw new Error('Rate service unavailable');
        const data = (await response.json()) as FxRate[];
        const usdLkr = data.find((item) => item.quote === 'LKR');
        if (!usdLkr) throw new Error('LKR rate unavailable');
        const next: Record<string, number> = { LKR: 1, USD: usdLkr.rate };
        for (const item of data) {
          if (item.quote !== 'LKR') next[item.quote] = usdLkr.rate / item.rate;
        }
        if (!active) return;
        setFxRates(next);
        setFxDate(usdLkr.date);
        setFxStatus('live');
      } catch {
        if (active) setFxStatus('saved');
      }
    }
    void refreshRates();
    return () => {
      active = false;
      window.removeEventListener('infonits:cloud-update', refreshFinance);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const snapshot = JSON.stringify({
      month: storedMonth,
      rows,
      clients,
      expenses,
      fxRates,
      fxDate,
      preferences,
    });
    const receivedSnapshot = incomingFinance.current;
    incomingFinance.current = null;
    if (snapshot === receivedSnapshot) return;
    localStorage.setItem(storageKey, snapshot);
    window.dispatchEvent(new Event('infonits:local-change'));
  }, [clients, expenses, fxDate, fxRates, loaded, preferences, rows, storedMonth]);

  useEffect(() => {
    if (!loaded) return;
    const office = readOfficeOverview();
    const due = office.recurringInvoices.filter(
      (item) => item.active && item.nextRun <= today() && item.lastGenerated !== item.nextRun,
    );
    if (!due.length) return;
    const documents = [...office.documents];
    const generatedActivity: OfficeOverview['activityLog'] = [];
    const recurringInvoices = office.recurringInvoices.map((schedule) => {
      if (!due.some((item) => item.id === schedule.id)) return schedule;
      const sequence =
        documents
          .filter((item) => item.kind === 'Invoice')
          .reduce(
            (highest, item) => Math.max(highest, Number(item.number.split('-').at(-1)) || 0),
            0,
          ) + 1;
      const runDate = schedule.nextRun;
      const invoiceId = crypto.randomUUID();
      const invoiceNumber = `INV-${new Date().getFullYear()}-${String(sequence).padStart(3, '0')}`;
      documents.unshift({
        id: invoiceId,
        kind: 'Invoice',
        number: invoiceNumber,
        clientId: schedule.clientId,
        projectId: schedule.projectId,
        issueDate: runDate,
        dueDate: addDays(runDate, 10),
        status: 'Pending',
        amount: schedule.amount,
        currency: schedule.currency,
        exchangeRate: schedule.exchangeRate,
        description: schedule.description,
        notes: preferences.showPaymentTerms ? preferences.paymentTerms : '',
        includeBankDetails: preferences.invoiceBankDefault,
        bankDetails: preferences.invoiceBankDefault ? preferences.bankDetails : '',
      });
      generatedActivity.push({
        id: crypto.randomUUID(),
        action: 'Generated',
        entity: 'Recurring invoice',
        recordId: invoiceId,
        label: invoiceNumber,
        occurredAt: new Date().toISOString(),
      });
      let nextRun = advanceRecurringDate(runDate, schedule.frequency);
      while (nextRun <= today()) nextRun = advanceRecurringDate(nextRun, schedule.frequency);
      return { ...schedule, lastGenerated: runDate, nextRun };
    });
    const raw = JSON.parse(localStorage.getItem(officeStorageKey) ?? '{}') as Record<
      string,
      unknown
    >;
    localStorage.setItem(
      officeStorageKey,
      JSON.stringify({
        ...raw,
        documents,
        recurringInvoices,
        activityLog: [...generatedActivity, ...office.activityLog].slice(0, 200),
      }),
    );
    setOfficeOverview({
      ...office,
      documents,
      recurringInvoices,
      activityLog: [...generatedActivity, ...office.activityLog].slice(0, 200),
    });
    window.dispatchEvent(new Event('infonits:local-change'));
  }, [loaded]);

  useEffect(() => {
    const refreshOfficeOverview = () => setOfficeOverview(readOfficeOverview());
    window.addEventListener('infonits:local-change', refreshOfficeOverview);
    window.addEventListener('infonits:cloud-update', refreshOfficeOverview);
    window.addEventListener('storage', refreshOfficeOverview);
    return () => {
      window.removeEventListener('infonits:local-change', refreshOfficeOverview);
      window.removeEventListener('infonits:cloud-update', refreshOfficeOverview);
      window.removeEventListener('storage', refreshOfficeOverview);
    };
  }, []);

  const paidInvoiceTotals = useMemo(() => {
    const linkedPayments = new Map<string, OfficeOverview['payments']>();
    for (const payment of officeOverview.payments) {
      if (!payment.invoiceId || payment.type !== 'Income' || payment.status !== 'Paid') continue;
      const linked = linkedPayments.get(payment.invoiceId);
      if (linked) linked.push(payment);
      else linkedPayments.set(payment.invoiceId, [payment]);
    }
    const values = new Map<
      string,
      { total: number; lastReceiptMonth: string; byServiceMonth: Map<string, number> }
    >();
    for (const invoice of officeOverview.documents) {
      if (invoice.kind !== 'Invoice') continue;
      const shares = invoiceProjectShares(invoice);
      if (!shares.length) continue;
      const linked = linkedPayments.get(invoice.id) ?? [];
      const invoiceMonth = (invoice.issueDate || invoice.dueDate).slice(0, 7);
      const invoiceReceived = linked.length
        ? linked.reduce((sum, payment) => sum + localValue(payment.amount, payment.exchangeRate), 0)
        : invoice.status === 'Paid'
          ? localValue(invoiceTotal(invoice), invoice.exchangeRate)
          : 0;
      if (!invoiceReceived) continue;
      const latestDate = linked.reduce(
        (latest, payment) => (payment.date > latest ? payment.date : latest),
        '',
      );
      const receiptMonth = (latestDate || invoice.paidDate || '').slice(0, 7) || invoiceMonth;
      const serviceMonth = invoice.serviceMonth || invoiceMonth;
      // A multi-project invoice credits each project with its share of what was paid.
      for (const [projectId, share] of shares) {
        const received = invoiceReceived * share;
        const receipts = values.get(projectId) ?? {
          total: 0,
          lastReceiptMonth: '',
          byServiceMonth: new Map<string, number>(),
        };
        receipts.total += received;
        if (receiptMonth > receipts.lastReceiptMonth) receipts.lastReceiptMonth = receiptMonth;
        receipts.byServiceMonth.set(
          serviceMonth,
          (receipts.byServiceMonth.get(serviceMonth) ?? 0) + received,
        );
        values.set(projectId, receipts);
      }
    }
    return values;
  }, [officeOverview.documents, officeOverview.payments]);

  const effectiveRows = useMemo(
    () =>
      rows.map((row) => {
        const value = localValue(projectValueAfterDiscount(row), row.exchangeRate);
        const receipts = paidInvoiceTotals.get(row.id);
        const recordedReceived =
          !row.recurring || month === row.startMonth
            ? localValue(row.advance, row.exchangeRate)
            : 0;
        const invoiceReceived = row.recurring
          ? receipts?.byServiceMonth.get(month)
          : receipts?.total;
        // Invoices bill what is left after the advance, so the two add up.
        const receivedLkr = recordedReceived + (invoiceReceived ?? 0);
        const manualStatus =
          row.recurring && row.manualStatusMonth && row.manualStatusMonth !== month
            ? undefined
            : row.manualStatus;
        const status = resolveProjectPaymentStatus(row.status, manualStatus, receivedLkr, value);
        return {
          ...row,
          manualStatus,
          // A project marked Paid has received its whole value: nothing is left to collect.
          receivedLkr: status === 'Paid' ? Math.max(receivedLkr, value) : receivedLkr,
          status,
          completedMonth: projectCompletionMonth({ ...row, status }, receipts?.lastReceiptMonth),
        };
      }),
    [month, paidInvoiceTotals, rows],
  );

  // Office modules (invoices, calendar, to-do) show "Project · Phase 2" so phases are told apart.
  const officeProjects = useMemo(
    () => effectiveRows.map((row) => ({ ...row, project: projectLabel(row) })),
    [effectiveRows],
  );

  const monthRows = useMemo(
    () =>
      effectiveRows.filter((row) => {
        if (row.startMonth > month) return false;
        if (row.recurring) return true;
        return !row.completedMonth || month <= row.completedMonth;
      }),
    [effectiveRows, month],
  );
  const activeProjects = useMemo(
    () => monthRows.filter((row) => !row.completedMonth || row.completedMonth > month),
    [monthRows, month],
  );
  const completedProjects = useMemo(
    () => effectiveRows.filter((row) => row.completedMonth && row.completedMonth <= month),
    [effectiveRows, month],
  );
  const startedProjects = useMemo(
    () => effectiveRows.filter((row) => row.startMonth === month),
    [effectiveRows, month],
  );
  const visibleProjects = {
    active: activeProjects,
    completed: completedProjects,
    started: startedProjects,
  }[projectTab];
  const projectClientNames = useMemo(
    () => new Map(clients.map((client) => [client.id, clientLabel(client)])),
    [clients],
  );
  const projectSearch = projectQuery.trim().toLowerCase();
  const filteredProjects = useMemo(() => {
    if (section !== 'projects') return [];
    const matches = projectSearch
      ? visibleProjects.filter((row) =>
          [row.project, row.phase, projectClientNames.get(row.clientId), row.status, row.currency]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(projectSearch),
        )
      : visibleProjects;
    return matches.toSorted((a, b) => {
      if (projectSort === 'balance') return projectToCollect(b).lkr - projectToCollect(a).lkr;
      if (projectSort === 'name') return a.project.localeCompare(b.project);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [projectClientNames, projectSearch, projectSort, section, visibleProjects]);

  // Reports count money actually spent: one-time costs and the bill months marked paid.
  const paidExpenses = useMemo(() => paidExpenseEntries(expenses), [expenses]);
  const billsDueItems = useMemo(
    () =>
      unpaidBills(expenses, today()).map((item) => ({
        id: `bill-${item.key}`,
        label: item.expense.description,
        detail: `${item.expense.category} · monthly bill`,
        value: item.value,
        date: item.dueDate,
      })),
    [expenses],
  );
  const billsToPay = billsDueItems.length;
  const monthlyBillsTotal = useMemo(
    () => monthlyRunRate(expenses, today().slice(0, 7)),
    [expenses],
  );
  const activeProjectTotals = useMemo(
    () => summarizeProjectAmounts(activeProjects),
    [activeProjects],
  );
  const totals = useMemo(() => {
    const projects = summarizeProjectAmounts(monthRows);
    const expenseTotal = expenseTotalForMonth(expenses, month, today());
    const additionalIncome = officeOverview.payments
      .filter(
        (payment) =>
          payment.date.slice(0, 7) === month &&
          payment.status === 'Paid' &&
          payment.type === 'Income' &&
          !payment.invoiceId,
      )
      .reduce((sum, payment) => sum + localValue(payment.amount, payment.exchangeRate), 0);
    const additionalExpenses = officeOverview.payments
      .filter(
        (payment) =>
          payment.date.slice(0, 7) === month &&
          payment.status === 'Paid' &&
          payment.type === 'Expense',
      )
      .reduce((sum, payment) => sum + localValue(payment.amount, payment.exchangeRate), 0);
    return {
      otherIncome: additionalIncome,
      work: projects.work,
      expenses: expenseTotal + additionalExpenses,
      net: projects.valueAfterDiscount - projects.work - expenseTotal - additionalExpenses,
    };
  }, [expenses, month, monthRows, officeOverview.payments]);

  // Same rules as the Finance tracker: paid money in minus paid money out.
  const cash = useMemo(() => {
    const value = (amount: number, rate: number) => localValue(amount, rate);
    const paid = officeOverview.payments.filter((payment) => payment.status === 'Paid');
    const linkedInvoices = new Set(paid.map((payment) => payment.invoiceId).filter(Boolean));
    const moneyIn =
      paid
        .filter((payment) => payment.type === 'Income')
        .reduce((sum, payment) => sum + value(payment.amount, payment.exchangeRate), 0) +
      officeOverview.documents
        .filter(
          (item) =>
            item.kind === 'Invoice' && item.status === 'Paid' && !linkedInvoices.has(item.id),
        )
        .reduce((sum, item) => sum + value(invoiceTotal(item), item.exchangeRate), 0) +
      // Client money recorded on projects that invoices have not already counted.
      (() => {
        const invoiceMoney = invoiceMoneyByProject(officeOverview.documents, paid);
        return effectiveRows
          .flatMap((row) => projectReceipts(row, invoiceMoney.get(row.id), today()))
          .filter((receipt) => receipt.date <= today())
          .reduce((sum, receipt) => {
            const row = effectiveRows.find((item) => item.id === receipt.projectId);
            return sum + value(receipt.amount, row?.exchangeRate || 1);
          }, 0);
      })();
    const moneyOut =
      paidExpenses.reduce((sum, item) => sum + value(item.amount, item.exchangeRate), 0) +
      paid
        .filter((payment) => payment.type === 'Expense')
        .reduce((sum, payment) => sum + value(payment.amount, payment.exchangeRate), 0) +
      effectiveRows.reduce((sum, row) => sum + value(row.workPaid, row.exchangeRate || 1), 0);
    const toPay =
      billsDueItems.reduce((sum, item) => sum + item.value, 0) +
      effectiveRows.reduce((sum, row) => sum + value(row.workDue, row.exchangeRate || 1), 0) +
      officeOverview.payments
        .filter((payment) => payment.type === 'Expense' && payment.status === 'Pending')
        .reduce((sum, payment) => sum + value(payment.amount, payment.exchangeRate), 0);
    // Biggest cost this month, to point at where savings are.
    const byCategory = new Map<string, number>();
    for (const item of occurrencesForMonth(expenses, month, today())) {
      if (item.status === 'skipped') continue;
      byCategory.set(
        item.expense.category,
        (byCategory.get(item.expense.category) ?? 0) + item.value,
      );
    }
    const [topCategory, topValue] =
      [...byCategory.entries()].toSorted((a, b) => b[1] - a[1])[0] ?? [];
    return { inHand: moneyIn - moneyOut, toPay, topCategory, topValue: topValue ?? 0 };
  }, [billsDueItems, effectiveRows, expenses, month, officeOverview, paidExpenses]);

  const supplierDueList = useMemo(() => supplierDues(effectiveRows), [effectiveRows]);
  const suppliersOwed = useMemo(() => {
    const dues = supplierDueList;
    return {
      count: dues.length,
      amount: dues.reduce((sum, item) => sum + item.amount, 0),
      top: dues[0]?.name,
    };
  }, [supplierDueList]);
  const attentionTotal = useMemo(
    () => buildAttentionItems(officeOverview, clients, expenses, preferences, effectiveRows).length,
    [officeOverview, clients, expenses, preferences, effectiveRows],
  );
  const notifications = useMemo(() => {
    if (!preferences.notificationsEnabled) return [];
    const now = new Date(`${today()}T00:00:00`).getTime();
    const clientNames = new Map(clients.map((client) => [client.id, clientLabel(client)]));
    const dayMs = 86_400_000;
    const invoiceItems = officeOverview.documents
      .filter((item) => {
        if (item.kind !== 'Invoice' || item.status === 'Paid') return false;
        const due = new Date(`${item.dueDate || today()}T00:00:00`).getTime();
        return due - now <= preferences.invoiceReminderDays * dayMs;
      })
      .map((item): WorkspaceNotification => {
        const due = item.dueDate ? new Date(`${item.dueDate}T00:00:00`).getTime() : now;
        const overdue = item.status === 'Overdue' || due < now;
        return {
          id: `invoice-${item.id}`,
          kind: 'invoice',
          tone: overdue ? 'urgent' : 'info',
          title: `${item.number} ${overdue ? 'is overdue' : 'is due soon'}`,
          detail: `${clientNames.get(item.clientId ?? '') ?? 'Unknown client'} · ${compactCurrency(item.amount, item.currency)}`,
          when: relativeDueLabel(item.dueDate),
          sortKey: due,
          section: 'invoices',
        };
      });
    const renewalItems = officeOverview.renewals
      .flatMap((item) => [
        { id: `domain-${item.id}`, label: 'Domain', website: item.website, date: item.domainDue },
        {
          id: `hosting-${item.id}`,
          label: 'Hosting',
          website: item.website,
          date: item.hostingDue,
        },
      ])
      .filter((item) => {
        if (!item.date) return false;
        const due = new Date(`${item.date}T00:00:00`).getTime();
        return due - now <= preferences.renewalReminderDays * dayMs;
      })
      .map((item): WorkspaceNotification => {
        const due = new Date(`${item.date}T00:00:00`).getTime();
        return {
          id: item.id,
          kind: 'renewal',
          tone: due < now ? 'urgent' : 'warning',
          title: `${item.label} renewal`,
          detail: `${item.website || 'Website'} · ${shortDate(item.date)}`,
          when: relativeDueLabel(item.date),
          sortKey: due,
          section: 'renewals',
        };
      });
    const eventItems = officeOverview.events
      .filter((item) => {
        if (!item.date || item.completed) return false;
        const due = new Date(`${item.date}T00:00:00`).getTime();
        return due >= now && due - now <= preferences.eventReminderDays * dayMs;
      })
      .map((item): WorkspaceNotification => ({
        id: `event-${item.id}`,
        kind: item.type === 'Task' ? 'task' : 'event',
        tone: 'info',
        title: item.title,
        detail: `${item.type} · ${shortDate(item.date)}`,
        when: relativeDueLabel(item.date),
        sortKey: new Date(`${item.date}T00:00:00`).getTime(),
        section: item.type === 'Task' ? 'todos' : 'calendar',
      }));
    // Monthly bills (rent, internet…) due within 3 days or not paid on time.
    const billItems = unpaidBills(expenses, today())
      .filter((item) => new Date(`${item.dueDate}T00:00:00`).getTime() - now <= 3 * dayMs)
      .map((item): WorkspaceNotification => {
        const due = new Date(`${item.dueDate}T00:00:00`).getTime();
        return {
          id: `bill-${item.key}`,
          kind: 'bill',
          tone: item.status === 'overdue' ? 'urgent' : 'warning',
          title: `Pay ${item.expense.description}`,
          detail: `${item.expense.category} · ${compactCurrency(item.expense.amount, item.expense.currency)}`,
          when: relativeDueLabel(item.dueDate),
          sortKey: due,
          section: 'expenses',
        };
      });
    // Gold loan maturity, deposits ready to use and money to settle with people.
    const moneyItems = moneyDueWithin(moneyReminders(officeOverview, today()), today(), 14).map(
      (item): WorkspaceNotification => ({
        id: `money-${item.id}`,
        kind: 'money',
        tone: item.tone,
        title: item.title,
        detail: `${item.detail} · ${compactMoney(item.amount)}`,
        when:
          item.kind === 'deposit' && item.date < today() ? 'Ready' : relativeDueLabel(item.date),
        sortKey: new Date(`${item.date}T00:00:00`).getTime(),
        section: 'payments',
      }),
    );
    return sortNotifications([
      ...invoiceItems,
      ...billItems,
      ...moneyItems,
      ...renewalItems,
      ...eventItems,
    ]).slice(0, 20);
  }, [
    expenses,
    clients,
    officeOverview,
    preferences.eventReminderDays,
    preferences.invoiceReminderDays,
    preferences.notificationsEnabled,
    preferences.renewalReminderDays,
  ]);

  const todayNotifications = useMemo(() => {
    const clientNames = new Map(clients.map((client) => [client.id, clientLabel(client)]));
    const at = (date: string) => new Date(`${date}T00:00:00`).getTime();
    return sortNotifications([
      ...officeOverview.events
        .filter((item) => item.type === 'Task' && !item.completed && item.date <= today())
        .map((item): WorkspaceNotification => ({
          id: `today-task-${item.id}`,
          kind: 'task',
          tone: item.date < today() ? 'urgent' : 'info',
          title: item.title,
          detail: item.remarks || 'Task',
          when: relativeDueLabel(item.date),
          sortKey: at(item.date),
          section: 'todos',
        })),
      ...clients
        .filter((client) => client.followUpDate && client.followUpDate <= today())
        .map((client): WorkspaceNotification => ({
          id: `today-client-${client.id}`,
          kind: 'client',
          tone: 'warning',
          title: `Follow up ${clientLabel(client)}`,
          detail: client.notes || client.email || client.phone || 'Open client profile',
          when: relativeDueLabel(client.followUpDate ?? today()),
          sortKey: at(client.followUpDate ?? today()),
          section: 'clients',
        })),
      ...officeOverview.documents
        .filter(
          (item) =>
            item.kind === 'Invoice' &&
            item.status !== 'Paid' &&
            Boolean(item.dueDate) &&
            item.dueDate < today(),
        )
        .map((item): WorkspaceNotification => ({
          id: `today-invoice-${item.id}`,
          kind: 'invoice',
          tone: 'urgent',
          title: `Chase ${item.number}`,
          detail: `${clientNames.get(item.clientId ?? '') ?? 'Unknown client'} · ${compactCurrency(item.amount, item.currency)}`,
          when: relativeDueLabel(item.dueDate),
          sortKey: at(item.dueDate),
          section: 'invoices',
        })),
    ]).slice(0, 12);
  }, [clients, officeOverview.documents, officeOverview.events]);

  const unreadNotifications = notifications.filter(
    (notification) => !seenNotifications.includes(notification.id),
  ).length;
  const visibleNotificationItems = notificationTab === 'today' ? todayNotifications : notifications;
  const markNotificationsSeen = (ids: string[]) => {
    const next = [...new Set([...seenNotifications, ...ids])];
    setSeenNotifications(next);
    try {
      localStorage.setItem('infonits-seen-notifications', JSON.stringify(next));
    } catch {
      // Storage can be unavailable (private mode); the read state then lasts for this visit only.
    }
  };
  useEffect(() => {
    try {
      // Restoring saved display choices after mount keeps server and client markup the same.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSidebarCollapsed(localStorage.getItem('infonits-sidebar-collapsed') === '1');
    } catch {
      // Storage unavailable: start expanded.
    }
    setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  }, []);
  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((current) => {
      try {
        localStorage.setItem('infonits-sidebar-collapsed', current ? '0' : '1');
      } catch {
        // Storage unavailable: the choice lasts for this visit.
      }
      return !current;
    });
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleSidebar]);
  // Collapsed sidebar shows icons only, so give each link a hover label.
  useEffect(() => {
    document.querySelectorAll<HTMLButtonElement>('.local-nav button').forEach((button) => {
      const label = button.querySelector('span')?.textContent ?? '';
      if (sidebarCollapsed) button.title = label;
      else button.removeAttribute('title');
    });
  }, [sidebarCollapsed, section]);
  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('infonits-theme', next);
    } catch {
      // Storage unavailable: the theme lasts for this visit.
    }
  }

  const briefingItems = useMemo((): BriefingItem[] => {
    const seen = new Set<string>();
    const fromNotifications = [...todayNotifications, ...notifications]
      .filter((item) => {
        // "today-invoice-1" and "invoice-1" are the same invoice; keep the first one.
        const key = item.id.replace(/^today-/, '');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((item) => ({
        id: item.id,
        icon: notificationIcons[item.kind],
        tone: item.tone,
        title: item.title,
        detail: item.detail,
        when: item.when,
        onOpen: () => {
          setBriefingOpen(false);
          changeSection(item.section);
        },
      }));
    const soon = new Date(`${today()}T00:00:00`);
    soon.setDate(soon.getDate() + 7);
    const soonDate = soon.toISOString().slice(0, 10);
    const deadlines = effectiveRows
      .filter(
        (row) => row.endDate && row.endDate <= soonDate && row.status !== 'Paid' && !row.recurring,
      )
      .map((row) => ({
        id: `deadline-${row.id}`,
        icon: BriefcaseBusiness,
        tone: (row.endDate! < today() ? 'urgent' : 'warning') as BriefingItem['tone'],
        title: `${projectLabel(row)} deadline`,
        detail: clients.find((client) => client.id === row.clientId)?.name ?? 'Project',
        when: relativeDueLabel(row.endDate!),
        onOpen: () => {
          setBriefingOpen(false);
          changeSection('projects');
          setSelectedProjectId(row.id);
        },
      }));
    return [...deadlines, ...fromNotifications].slice(0, 12);
    // changeSection is stable enough for this list; it only switches the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clients, effectiveRows, notifications, todayNotifications]);

  useEffect(() => {
    if (!loaded || !briefingItems.length || !shouldShowBriefing(today())) return;
    markBriefingShown(today());
    const timer = window.setTimeout(() => setBriefingOpen(true), 600);
    return () => window.clearTimeout(timer);
  }, [briefingItems.length, loaded]);

  const globalSearchItems = useMemo(
    () => [
      ...clients.map((client) => ({
        id: `client-${client.id}`,
        recordId: client.id,
        kind: 'Client',
        title: clientLabel(client),
        subtitle: client.email || client.phone || 'Client record',
        section: 'clients' as Section,
      })),
      ...effectiveRows.map((project) => ({
        id: `project-${project.id}`,
        recordId: project.id,
        kind: 'Project',
        title: project.project,
        subtitle: `${formatMoney(project.value, project.currency)} · ${project.status}`,
        section: 'projects' as Section,
      })),
      ...officeOverview.documents.map((document) => ({
        id: `document-${document.id}`,
        recordId: document.id,
        kind: document.kind,
        title: document.number,
        subtitle: `${formatMoney(document.amount, document.currency)} · ${document.status}`,
        section: (document.kind === 'Invoice' ? 'invoices' : 'quotations') as Section,
      })),
      ...officeOverview.renewals.map((website) => ({
        id: `website-${website.id}`,
        recordId: website.id,
        kind: 'Website',
        title: website.website,
        subtitle: website.websiteUrl || website.siteStatus || 'Website care',
        section: 'renewals' as Section,
      })),
      ...officeOverview.events.map((event) => ({
        id: `event-${event.id}`,
        recordId: event.id,
        kind: event.type,
        title: event.title,
        subtitle: `${formatDate(event.date)}${event.completed ? ' · Completed' : ''}`,
        section: (event.type === 'Task' ? 'todos' : 'calendar') as Section,
      })),
    ],
    [
      clients,
      effectiveRows,
      officeOverview.documents,
      officeOverview.events,
      officeOverview.renewals,
    ],
  );

  const selectedProject = effectiveRows.find((row) => row.id === selectedProjectId);
  const selectedProjectClient = clients.find((client) => client.id === selectedProject?.clientId);
  const selectedProjectInvoices = officeOverview.documents.filter(
    (document) => document.kind === 'Invoice' && document.projectId === selectedProjectId,
  );

  function changeSection(next: Section) {
    // Settings open as a popup over the current page.
    if (next === 'settings') {
      setSettingsOpen(true);
      setMenuOpen(false);
      setNotificationsOpen(false);
      return;
    }
    if (next === 'projects' && section !== 'projects') {
      setProjectTab('active');
      setProjectQuery('');
    }
    // A transition keeps the current page on screen until the next page's code is
    // ready, instead of flashing the "Opening module…" placeholder.
    startTransition(() => setSection(next));
    setMenuOpen(false);
    setNotificationsOpen(false);
  }

  function rateFor(currency: string) {
    return currency === 'LKR' ? 1 : (fxRates[currency] ?? 1);
  }

  function addProject(values: ProjectValues) {
    setRows((current) => [
      {
        id: crypto.randomUUID(),
        ...values,
        status: 'Waiting',
      },
      ...current,
    ]);
    setProjectDraft(emptyProjectDraft);
    setProjectFormOpen(false);
    setProjectTab('active');
    setSection('projects');
  }

  function updateProject(id: string, patch: Partial<LocalRow>) {
    setRows((current) =>
      current.map((row) => {
        if (row.id !== id) return row;
        const next = { ...row, ...patch };
        if ('manualStatus' in patch) {
          next.manualStatusMonth = patch.manualStatus && next.recurring ? month : undefined;
          next.completedMonth =
            patch.manualStatus === 'Paid' && !next.recurring
              ? (row.completedMonth ?? today().slice(0, 7))
              : undefined;
          if (!patch.manualStatus) next.status = 'Waiting';
        }
        return next;
      }),
    );
  }

  /** Opens the new-project form pre-filled as the next phase of `row`. */
  function startNextPhase(row: LocalRow) {
    const current = row.phase?.trim() || 'Phase 1';
    if (!row.phase) updateProject(row.id, { phase: current });
    setProjectDraft({
      ...emptyProjectDraft,
      project: row.project,
      clientId: row.clientId,
      currency: row.currency,
      exchangeRate: String(rateFor(row.currency)),
      phase: nextPhaseLabel(current),
    });
    setSelectedProjectId('');
    setSection('projects');
    setProjectFormOpen(true);
  }

  function addClient(event: React.FormEvent) {
    event.preventDefault();
    const name = clientDraft.name.trim();
    if (!name) return;
    setClients((current) => [...current, { id: crypto.randomUUID(), ...clientDraft, name }]);
    setClientDraft(emptyClient);
    setClientFormOpen(false);
  }

  function openProjectForm() {
    setProjectFormOpen(true);
    changeSection('projects');
  }

  function quickAdd(type: 'project' | 'client' | 'expense' | 'invoice' | 'task') {
    setQuickAddOpen(false);
    if (type === 'project') {
      openProjectForm();
      return;
    }
    if (type === 'client') {
      setSection('clients');
      setClientFormOpen(true);
      return;
    }
    if (type === 'expense') {
      setSection('expenses');
      setExpenseFormOpen(true);
      return;
    }
    if (type === 'task') {
      changeSection('todos');
      setOfficeFormRequest('todos');
      return;
    }
    changeSection('invoices');
    setOfficeFormRequest('invoices');
  }

  /**
   * Opens a paid invoice for a finished project. When the project already has an invoice,
   * that one is used, because a second would count the same money twice.
   */
  function createPaidInvoice(row: LocalRow) {
    const invoices = officeOverview.documents.filter(
      (item) => item.kind === 'Invoice' && invoiceProjectIds(item).includes(row.id),
    );
    const unpaid = invoices.find((item) => item.status !== 'Paid');
    if (unpaid) openDashboardInvoice(unpaid.id, 'edit');
    else if (invoices.length) openDashboardInvoice(invoices[0].id, 'view');
    else createInvoice(row, true);
  }

  function createInvoice(row: LocalRow, paid = false) {
    // Printing and other priced items get their own rows with quantity and client unit price.
    const [first, ...rest] = projectInvoiceRows(row);
    localStorage.setItem(
      'infonits-invoice-draft',
      JSON.stringify({
        clientId: row.clientId,
        projectId: row.id,
        amount: first.amount,
        quantity: first.quantity ?? '',
        unitPrice: first.unitPrice ?? '',
        lineTitle: first.title ?? '',
        extraLines: rest,
        currency: row.currency,
        description: first.description,
        discount: String(row.discount),
        advance: String(row.recurring ? 0 : row.advance),
        serviceMonth: row.recurring ? month : '',
        notes: paid
          ? paidInvoiceNote
          : preferences.showPaymentTerms
            ? preferences.paymentTerms
            : '',
        ...(paid ? { paid, paidDate: suggestedPaidDate(row, today()) } : {}),
        includeBankDetails: !paid && preferences.invoiceBankDefault,
        bankDetails: preferences.invoiceBankDefault ? preferences.bankDetails : '',
      }),
    );
    startTransition(() => setSection('invoices'));
    setMenuOpen(false);
  }

  function openDashboardInvoice(id: string, mode: 'view' | 'edit') {
    localStorage.setItem(`infonits-invoice-${mode}-id`, id);
    setNotificationsOpen(false);
    startTransition(() => setSection('invoices'));
  }

  function exportCsv() {
    const clientNames = new Map(clients.map((client) => [client.id, clientLabel(client)]));
    const csv = [
      [
        'Project',
        'Client',
        'Amount',
        'Currency',
        'Rate to LKR',
        'Value LKR',
        'Received',
        'Received LKR',
        'Work due',
        'Work due LKR',
        'Work paid',
        'Work paid LKR',
        'Status',
        'Note',
      ],
      ...filteredProjects.map((row) => [
        row.project,
        clientNames.get(row.clientId) ?? '',
        row.value,
        row.currency,
        row.exchangeRate,
        localValue(row.value, row.exchangeRate),
        (row.receivedLkr ?? localValue(row.advance, row.exchangeRate)) / (row.exchangeRate || 1),
        row.receivedLkr ?? localValue(row.advance, row.exchangeRate),
        row.workDue,
        localValue(row.workDue, row.exchangeRate),
        row.workPaid,
        localValue(row.workPaid, row.exchangeRate),
        row.status,
        row.note,
      ]),
    ]
      .map((line) => line.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `infonits-projects-${month}-${projectTab}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  // Server render and the first client render show only the empty app background.
  if (!loaded) return <div className="local-app finance-workspace" aria-busy="true" />;

  return (
    <div className={`local-app finance-workspace${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
      {menuOpen && (
        <button
          className="local-overlay"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside className={`local-sidebar ${menuOpen ? 'is-open' : ''}`}>
        <div className="local-brand">
          <img src="/infonits-logo.png" alt="Infonits" width={154} height={36} />
          <span className="local-brand-compact" aria-hidden="true">
            IN
          </span>
          <button
            type="button"
            className="local-sidebar-collapse"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-keyshortcuts="Control+b Meta+b"
            title={sidebarCollapsed ? 'Expand sidebar (⌘B)' : 'Collapse sidebar (⌘B)'}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <button
            className="local-sidebar-close"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
        <button
          type="button"
          className="local-sidebar-search"
          aria-label="Search workspace"
          title="Search (⌘K)"
          onClick={() => {
            setMenuOpen(false);
            setGlobalSearchOpen(true);
          }}
        >
          <Search size={17} />
          <span>Quick search</span>
          <kbd aria-hidden="true">⌘K</kbd>
        </button>
        <nav className="local-nav" aria-label="Workspace navigation">
          <SidebarGroup label="Overview">
            <button
              className={section === 'dashboard' ? 'active' : ''}
              onClick={() => changeSection('dashboard')}
            >
              <LayoutDashboard size={19} />
              <span>Dashboard</span>
            </button>
            <button
              className={section === 'attention' ? 'active' : ''}
              onClick={() => changeSection('attention')}
            >
              <AlertTriangle size={19} />
              <span>Attention</span>
              <b>{attentionTotal}</b>
            </button>
            <button
              className={section === 'calendar' ? 'active is-desktop-only' : 'is-desktop-only'}
              onClick={() => changeSection('calendar')}
            >
              <CalendarDays size={19} />
              <span>Calendar</span>
            </button>
            <button
              className={section === 'todos' ? 'active' : ''}
              onClick={() => changeSection('todos')}
            >
              <ListTodo size={19} />
              <span>To-do</span>
              <b>
                {
                  officeOverview.events.filter((event) => event.type === 'Task' && !event.completed)
                    .length
                }
              </b>
            </button>
          </SidebarGroup>
          <SidebarGroup label="Sales">
            <button
              className={section === 'leads' ? 'active is-desktop-only' : 'is-desktop-only'}
              onClick={() => changeSection('leads')}
            >
              <RadioTower size={19} />
              <span>Agent leads</span>
            </button>
            <button
              className={section === 'clients' ? 'active' : ''}
              onClick={() => changeSection('clients')}
            >
              <Users size={19} />
              <span>Clients</span>
              <b>{clients.length}</b>
            </button>
            <button
              className={section === 'invoices' ? 'active' : ''}
              onClick={() => changeSection('invoices')}
            >
              <FileText size={19} />
              <span>Invoices</span>
            </button>
            <button
              className={section === 'quotations' ? 'active is-desktop-only' : 'is-desktop-only'}
              onClick={() => changeSection('quotations')}
            >
              <FileCheck2 size={19} />
              <span>Quotations</span>
            </button>
          </SidebarGroup>
          <SidebarGroup label="Work">
            <button
              className={section === 'projects' ? 'active' : ''}
              onClick={() => changeSection('projects')}
            >
              <BriefcaseBusiness size={19} />
              <span>Projects</span>
              <b title="Active projects for the selected month">{activeProjects.length}</b>
            </button>
            <button
              className={section === 'suppliers' ? 'active is-desktop-only' : 'is-desktop-only'}
              onClick={() => changeSection('suppliers')}
            >
              <Truck size={19} />
              <span>Suppliers</span>
            </button>
            <button
              className={section === 'team' ? 'active is-desktop-only' : 'is-desktop-only'}
              onClick={() => changeSection('team')}
            >
              <UsersRound size={19} />
              <span>Team</span>
            </button>
            <button
              className={section === 'posts' ? 'active is-desktop-only' : 'is-desktop-only'}
              onClick={() => changeSection('posts')}
            >
              <MessagesSquare size={19} />
              <span>Social media</span>
            </button>
          </SidebarGroup>
          <SidebarGroup label="Finance">
            <button
              className={section === 'payments' ? 'active' : ''}
              onClick={() => changeSection('payments')}
            >
              <CircleDollarSign size={19} />
              <span>Finance tracker</span>
            </button>
            <button
              className={section === 'expenses' ? 'active' : ''}
              onClick={() => changeSection('expenses')}
            >
              <ReceiptText size={19} />
              <span>Expenses</span>
              {billsToPay ? <b title="Bills to pay">{billsToPay}</b> : null}
            </button>
            <button
              className={section === 'reports' ? 'active is-desktop-only' : 'is-desktop-only'}
              onClick={() => changeSection('reports')}
            >
              <PieChart size={19} />
              <span>Reports</span>
            </button>
          </SidebarGroup>
          <SidebarGroup label="Admin" desktopOnly>
            <button
              className={section === 'renewals' ? 'active is-desktop-only' : 'is-desktop-only'}
              onClick={() => changeSection('renewals')}
            >
              <Globe2 size={19} />
              <span>Website care</span>
            </button>
          </SidebarGroup>
        </nav>
      </aside>

      <div className="local-content">
        <header className="local-topbar">
          <button
            className="local-menu-button"
            aria-label="Open navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={21} />
          </button>
          <span className="local-topbar-title">
            Infonits<em> Finance</em>
          </span>
          <div className="local-topbar-actions">
            <button
              type="button"
              className="local-global-search-button"
              aria-label="Search workspace"
              aria-keyshortcuts="Control+k Meta+k"
              onClick={() => setGlobalSearchOpen(true)}
            >
              <Search size={17} /> <span>Search workspace</span>
              <kbd aria-hidden="true">⌘ K</kbd>
            </button>
            <button
              type="button"
              className={`local-theme-toggle is-${theme}`}
              role="switch"
              aria-checked={theme === 'dark'}
              aria-label="Dark mode"
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={toggleTheme}
            >
              <span className="local-theme-track" aria-hidden="true">
                <Sun size={13} />
                <Moon size={13} />
                <i />
              </span>
            </button>
            <div className="local-notification-wrap" ref={notificationRef}>
              <button
                type="button"
                className="local-notification-button"
                aria-label={`Notifications${unreadNotifications ? `, ${unreadNotifications} unread` : ''}`}
                aria-expanded={notificationsOpen}
                onClick={() => setNotificationsOpen((open) => !open)}
              >
                <Bell size={18} />
                {unreadNotifications > 0 && <b>{unreadNotifications}</b>}
              </button>
              {notificationsOpen && (
                <section className="notif-panel" role="dialog" aria-label="Notifications">
                  <header className="notif-head">
                    <div>
                      <strong>Notifications</strong>
                      <small>
                        {unreadNotifications
                          ? `${unreadNotifications} unread`
                          : 'Everything is read'}
                      </small>
                    </div>
                    <div className="notif-head-actions">
                      {notificationTab === 'notifications' && unreadNotifications > 0 && (
                        <button
                          type="button"
                          className="notif-link"
                          onClick={() =>
                            markNotificationsSeen(notifications.map((item) => item.id))
                          }
                        >
                          <Check size={14} /> Mark all read
                        </button>
                      )}
                      <button
                        type="button"
                        className="notif-close"
                        aria-label="Close notifications"
                        onClick={() => setNotificationsOpen(false)}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </header>
                  <div className="notif-tabs" role="tablist" aria-label="Notification view">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={notificationTab === 'notifications'}
                      className={notificationTab === 'notifications' ? 'active' : ''}
                      onClick={() => setNotificationTab('notifications')}
                    >
                      All <b>{notifications.length}</b>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={notificationTab === 'today'}
                      className={notificationTab === 'today' ? 'active' : ''}
                      onClick={() => setNotificationTab('today')}
                    >
                      Today <b>{todayNotifications.length}</b>
                    </button>
                  </div>
                  <div className="notif-list">
                    {visibleNotificationItems.length ? (
                      (
                        [
                          [
                            'Needs action',
                            visibleNotificationItems.filter((item) => item.tone === 'urgent'),
                          ],
                          [
                            'Coming up',
                            visibleNotificationItems.filter((item) => item.tone !== 'urgent'),
                          ],
                        ] as const
                      )
                        .filter(([, items]) => items.length)
                        .map(([label, items]) => (
                          <div className="notif-group" key={label}>
                            <h3>{label}</h3>
                            {items.map((notification) => {
                              const Icon = notificationIcons[notification.kind];
                              const unread =
                                notificationTab === 'notifications' &&
                                !seenNotifications.includes(notification.id);
                              return (
                                <button
                                  type="button"
                                  key={notification.id}
                                  className={`notif-item tone-${notification.tone}${unread ? ' is-unread' : ''}`}
                                  onClick={() => {
                                    if (notificationTab === 'notifications')
                                      markNotificationsSeen([notification.id]);
                                    setNotificationsOpen(false);
                                    changeSection(notification.section);
                                  }}
                                >
                                  <span className="notif-icon" aria-hidden="true">
                                    <Icon size={16} />
                                  </span>
                                  <span className="notif-copy">
                                    <strong>{notification.title}</strong>
                                    <small>{notification.detail}</small>
                                  </span>
                                  <span className="notif-when">
                                    {notification.when}
                                    {unread && <i className="notif-dot" aria-label="Unread" />}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        ))
                    ) : (
                      <p className="notif-empty">
                        <ShieldCheck size={22} />
                        <strong>You are all caught up</strong>
                        <small>
                          {notificationTab === 'today'
                            ? 'No tasks, follow-ups or late invoices today.'
                            : 'Invoice, renewal and event reminders will show here.'}
                        </small>
                      </p>
                    )}
                  </div>
                  <footer className="notif-foot">
                    <button
                      type="button"
                      onClick={() => {
                        setNotificationsOpen(false);
                        changeSection('settings');
                      }}
                    >
                      <Settings2 size={14} /> Reminder settings
                    </button>
                  </footer>
                </section>
              )}
            </div>
            <LocalCloudSync />
            <IdleLock minutes={preferences.idleLockMinutes} disabled={mobilePreview} />
            <div className="local-profile-wrap">
              <button
                type="button"
                className="local-profile-button"
                aria-label="Open profile and settings"
                title="Profile and settings"
                onClick={() => changeSection('settings')}
              >
                <UserCircle2 size={19} />
                <span className="local-profile-name">
                  <b>{preferences.businessName || 'Workspace'}</b>
                  <small>Administrator</small>
                </span>
              </button>
            </div>
          </div>
        </header>

        {settingsOpen && (
          <div
            className="local-modal-layer settings-layer"
            role="presentation"
            onMouseDown={() => setSettingsOpen(false)}
          >
            <section
              className="local-modal settings-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Settings"
              onMouseDown={(event) => event.stopPropagation()}
            >
              <WorkspaceSettingsPage
                preferences={preferences}
                onChange={setPreferences}
                counts={{
                  clients: clients.length,
                  projects: rows.length,
                  expenses: expenses.length,
                }}
                preview={mobilePreview}
                theme={theme}
                onThemeChange={(next) => next !== theme && toggleTheme()}
                onClose={() => setSettingsOpen(false)}
                teamPanel={
                  <Suspense fallback={<WorkspaceModuleLoading />}>
                    <LocalOfficeModule
                      section="users"
                      clients={clients}
                      projects={rows}
                      expenses={expenses}
                      rates={fxRates}
                      preview={mobilePreview}
                    />
                  </Suspense>
                }
              />
            </section>
          </div>
        )}

        <main className="local-main">
          <Suspense fallback={<WorkspaceModuleLoading />}>
            {section === 'dashboard' && (
              <Dashboard
                totals={totals}
                cash={cash}
                activeProjectTotals={activeProjectTotals}
                activeProjects={activeProjects}
                month={month}
                onMonthChange={(value) => setViewedMonth(value === currentMonth ? '' : value)}
                onProjectView={setSelectedProjectId}
                clients={clients}
                office={officeOverview}
                onCreate={() => setQuickAddOpen(true)}
                onSection={changeSection}
                onInvoiceView={(id) => openDashboardInvoice(id, 'view')}
                suppliersOwed={suppliersOwed}
              />
            )}

            {section === 'attention' && (
              <AttentionCenter
                office={officeOverview}
                clients={clients}
                expenses={expenses}
                preferences={preferences}
                rows={effectiveRows}
                onSection={changeSection}
              />
            )}

            {section === 'settings' && (
              <WorkspaceSettings
                preferences={preferences}
                onChange={setPreferences}
                clients={clients}
                projects={rows}
                expenses={expenses}
                rates={fxRates}
                preview={mobilePreview}
              />
            )}

            {section === 'suppliers' && (
              <SuppliersBoard
                projects={rows}
                clients={clients}
                onOpenProject={(id) => setSelectedProjectId(id)}
              />
            )}
            {section === 'projects' && (
              <>
                <PageHeading
                  eyebrow="WORK"
                  title="Projects"
                  subtitle="Track every project in its original currency with the LKR equivalent underneath."
                >
                  <MonthStepper
                    month={month}
                    onChange={(value) => setViewedMonth(value === currentMonth ? '' : value)}
                  />
                  <button
                    onClick={exportCsv}
                    disabled={!filteredProjects.length}
                    className="button button-outline"
                  >
                    <Download size={16} /> Export
                  </button>
                  <button
                    className="button button-primary"
                    onClick={() => setProjectFormOpen(true)}
                  >
                    <Plus size={16} /> Add project
                  </button>
                </PageHeading>
                {projectFormOpen && (
                  <FormModal
                    title="Add project"
                    subtitle="Keep project value, client and currency in one clear record."
                    icon={<BriefcaseBusiness size={19} />}
                    className="ps-modal"
                    onClose={() => setProjectFormOpen(false)}
                  >
                    <ProjectSheet
                      mode="add"
                      draft={projectDraft}
                      setDraft={setProjectDraft}
                      clients={clients}
                      currencies={currencies}
                      rates={fxRates}
                      defaultStartDate={month === today().slice(0, 7) ? today() : `${month}-01`}
                      suppliers={supplierList}
                      onSubmit={addProject}
                      onCancel={() => setProjectFormOpen(false)}
                    />
                  </FormModal>
                )}
                <section className="local-sheet-card">
                  <div className="local-invoice-filters" role="group" aria-label="Project sections">
                    <button
                      aria-pressed={projectTab === 'active'}
                      className={projectTab === 'active' ? 'active' : ''}
                      onClick={() => setProjectTab('active')}
                    >
                      Active ({activeProjects.length})
                    </button>
                    <button
                      aria-pressed={projectTab === 'completed'}
                      className={projectTab === 'completed' ? 'active' : ''}
                      onClick={() => setProjectTab('completed')}
                    >
                      Completed ({completedProjects.length})
                    </button>
                    <button
                      aria-pressed={projectTab === 'started'}
                      className={projectTab === 'started' ? 'active' : ''}
                      onClick={() => setProjectTab('started')}
                    >
                      Started this month ({startedProjects.length})
                    </button>
                  </div>
                  <div className="finance-project-tools">
                    <label className="finance-project-search">
                      <Search size={17} aria-hidden="true" />
                      <input
                        type="search"
                        aria-label="Search projects"
                        placeholder="Search projects or clients"
                        value={projectQuery}
                        onChange={(event) => setProjectQuery(event.target.value)}
                      />
                    </label>
                    <label className="finance-project-sort">
                      <span>Sort</span>
                      <select
                        aria-label="Sort projects"
                        value={projectSort}
                        onChange={(event) => setProjectSort(event.target.value)}
                      >
                        <option value="recent">Newest first</option>
                        <option value="balance">Most to collect</option>
                        <option value="name">Project name</option>
                      </select>
                    </label>
                    <span aria-live="polite">
                      {filteredProjects.length}{' '}
                      {filteredProjects.length === 1 ? 'project' : 'projects'}
                    </span>
                  </div>
                  <ProjectTable
                    key={`${month}-${projectTab}-${projectQuery}-${projectSort}`}
                    rows={filteredProjects}
                    suppliers={supplierList}
                    totals={
                      projectTab === 'active' && !projectSearch
                        ? activeProjectTotals
                        : summarizeProjectAmounts(filteredProjects)
                    }
                    emptyLabel={
                      projectSearch
                        ? 'No projects match your search'
                        : {
                            active: 'No active projects',
                            completed: 'No completed projects',
                            started: `No projects started in ${formatWorkspaceMonth(month)}`,
                          }[projectTab]
                    }
                    clients={clients}
                    rates={fxRates}
                    onUpdate={updateProject}
                    onView={setSelectedProjectId}
                    onInvoice={(row) => createInvoice(row)}
                    onDelete={setDeletingProjectId}
                  />
                </section>
                {(() => {
                  const deleting = rows.find((project) => project.id === deletingProjectId);
                  if (!deleting) return null;
                  const linkedInvoices = officeOverview.documents.filter(
                    (document) => document.projectId === deleting.id && document.kind === 'Invoice',
                  ).length;
                  return (
                    <ConfirmDialog
                      title={`Delete ${deleting.project}?`}
                      description={`This removes the project and its amounts from Projects and the dashboard.${
                        linkedInvoices
                          ? ` Its ${linkedInvoices} ${linkedInvoices === 1 ? 'invoice stays' : 'invoices stay'} in Invoices.`
                          : ''
                      } This can't be undone.`}
                      confirmLabel="Delete project"
                      onCancel={() => setDeletingProjectId('')}
                      onConfirm={() => {
                        setRows((current) =>
                          current.filter((project) => project.id !== deleting.id),
                        );
                        if (selectedProjectId === deleting.id) setSelectedProjectId('');
                        setDeletingProjectId('');
                      }}
                    />
                  );
                })()}
              </>
            )}

            {section === 'clients' && (
              <>
                <PageHeading
                  eyebrow="RELATIONSHIPS"
                  title="Clients"
                  subtitle="Keep client contacts connected to their projects."
                >
                  <button className="button button-primary" onClick={() => setClientFormOpen(true)}>
                    <UserPlus size={16} /> Add client
                  </button>
                </PageHeading>
                {clientFormOpen && (
                  <FormModal
                    title="Add client"
                    subtitle="Create a client profile and connect it to future projects."
                    icon={<UserPlus size={19} />}
                    onClose={() => setClientFormOpen(false)}
                  >
                    <ClientForm
                      draft={clientDraft}
                      setDraft={setClientDraft}
                      onSubmit={addClient}
                    />
                  </FormModal>
                )}
                <ClientList
                  clients={clients}
                  rows={effectiveRows}
                  office={officeOverview}
                  onAdd={() => setClientFormOpen(true)}
                  onUpdate={(id, patch) =>
                    setClients((current) =>
                      current.map((client) =>
                        client.id === id ? { ...client, ...patch } : client,
                      ),
                    )
                  }
                  onRemove={(id) => {
                    setClients((current) => current.filter((client) => client.id !== id));
                    setRows((current) =>
                      current.map((row) => (row.clientId === id ? { ...row, clientId: '' } : row)),
                    );
                  }}
                />
              </>
            )}

            {section === 'leads' && <AgentLeads preview={mobilePreview} />}

            {section === 'expenses' && (
              <>
                <PageHeading
                  eyebrow="OUTGOING"
                  title="Expenses"
                  subtitle="Monthly bills like rent and internet, plus one-time costs."
                >
                  <button
                    className="button button-primary"
                    onClick={() => setExpenseFormOpen(true)}
                  >
                    <Plus size={16} /> Add expense
                  </button>
                </PageHeading>
                <ExpenseBoard
                  expenses={expenses}
                  month={month}
                  today={today()}
                  rates={fxRates}
                  currencies={currencies}
                  formOpen={expenseFormOpen}
                  onFormOpenChange={setExpenseFormOpen}
                  onMonthChange={(value) => setViewedMonth(value === currentMonth ? '' : value)}
                  onChange={setExpenses}
                  supplierDues={supplierDueList}
                  onOpenSuppliers={() => changeSection('suppliers')}
                />
              </>
            )}

            {![
              'dashboard',
              'attention',
              'projects',
              'clients',
              'leads',
              'expenses',
              'suppliers',
              'settings',
            ].includes(section) && (
              <LocalOfficeModule
                section={section as OfficeSection}
                clients={clients}
                projects={officeProjects}
                expenses={paidExpenses}
                billsDue={billsDueItems}
                monthlyBills={monthlyBillsTotal}
                rates={fxRates}
                openFormRequest={officeFormRequest}
                onFormRequestHandled={setOfficeFormRequest}
                invoiceDefaults={{
                  includeBankDetails: preferences.invoiceBankDefault,
                  bankDetails: preferences.bankDetails,
                  notes: preferences.showPaymentTerms ? preferences.paymentTerms : '',
                }}
                preview={mobilePreview}
              />
            )}
          </Suspense>
        </main>
        <nav className="local-mobile-nav" aria-label="Mobile workspace navigation">
          <button
            className={section === 'dashboard' ? 'active' : ''}
            onClick={() => changeSection('dashboard')}
          >
            <LayoutDashboard size={20} />
            <span>Home</span>
          </button>
          <button
            className={section === 'invoices' ? 'active' : ''}
            onClick={() => changeSection('invoices')}
          >
            <FileText size={20} />
            <span>Invoices</span>
          </button>
          <button className="add" aria-label="Quick add" onClick={() => setQuickAddOpen(true)}>
            <Plus size={24} />
          </button>
          <button
            className={section === 'projects' ? 'active' : ''}
            onClick={() => changeSection('projects')}
          >
            <BriefcaseBusiness size={20} />
            <span>Projects</span>
          </button>
          <button
            className={section === 'payments' ? 'active' : ''}
            onClick={() => changeSection('payments')}
          >
            <CircleDollarSign size={20} />
            <span>Money</span>
          </button>
        </nav>
      </div>
      {quickAddOpen ? (
        <QuickAddMenu onClose={() => setQuickAddOpen(false)} onAdd={quickAdd} />
      ) : null}
      {globalSearchOpen ? (
        <GlobalSearch
          items={globalSearchItems}
          onClose={() => setGlobalSearchOpen(false)}
          onSelect={(item) => {
            setGlobalSearchOpen(false);
            if (item.kind === 'Invoice') openDashboardInvoice(item.recordId, 'view');
            else {
              changeSection(item.section);
              if (item.kind === 'Project') setSelectedProjectId(item.recordId);
            }
          }}
        />
      ) : null}
      {selectedProject ? (
        <ProjectDetail
          row={selectedProject}
          rates={fxRates}
          client={selectedProjectClient}
          invoices={selectedProjectInvoices}
          payments={officeOverview.payments}
          tasks={officeOverview.events.filter(
            (event) => event.type === 'Task' && event.projectId === selectedProject.id,
          )}
          onClose={() => setSelectedProjectId('')}
          onInvoice={(row) => {
            setSelectedProjectId('');
            createInvoice(row);
          }}
          onPaidInvoice={(row) => {
            setSelectedProjectId('');
            createPaidInvoice(row);
          }}
          onNextPhase={startNextPhase}
        />
      ) : null}
      {briefingOpen && (
        <DailyBriefing
          dateLabel={new Intl.DateTimeFormat('en', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          }).format(new Date(`${today()}T00:00:00`))}
          stats={[
            {
              label: 'Overdue invoices',
              value: notifications.filter((n) => n.kind === 'invoice' && n.tone === 'urgent')
                .length,
              tone: 'urgent',
            },
            {
              label: 'Invoices due soon',
              value: notifications.filter((n) => n.kind === 'invoice' && n.tone !== 'urgent')
                .length,
              tone: 'warning',
            },
            {
              label: 'Tasks today',
              value: todayNotifications.filter((n) => n.kind === 'task').length,
            },
            {
              label: 'Renewals',
              value: notifications.filter((n) => n.kind === 'renewal').length,
            },
          ]}
          items={briefingItems}
          onClose={() => setBriefingOpen(false)}
          onOpenAll={() => {
            setBriefingOpen(false);
            setNotificationsOpen(true);
          }}
        />
      )}
    </div>
  );
}

function SidebarGroup({
  label,
  desktopOnly = false,
  children,
}: {
  label: string;
  /** Hidden on phones, where only the everyday sections are kept. */
  desktopOnly?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      className={
        desktopOnly ? 'local-nav-group is-open is-desktop-only' : 'local-nav-group is-open'
      }
    >
      <div className="local-nav-group-toggle">
        <span>{label}</span>
      </div>
      <div className="local-nav-group-links">{children}</div>
    </section>
  );
}

function WorkspaceSettings({
  preferences,
  onChange,
  clients,
  projects,
  expenses,
  rates,
  preview,
}: {
  preferences: WorkspacePreferences;
  onChange: React.Dispatch<React.SetStateAction<WorkspacePreferences>>;
  clients: LocalClient[];
  projects: LocalRow[];
  expenses: LocalExpense[];
  rates: Record<string, number>;
  preview: boolean;
}) {
  return (
    <>
      <PageHeading
        eyebrow="WORKSPACE"
        title="Settings"
        subtitle="Business details, invoice defaults, reminders, team access and security."
      />
      <WorkspaceSettingsPage
        preferences={preferences}
        onChange={onChange}
        counts={{ clients: clients.length, projects: projects.length, expenses: expenses.length }}
        preview={preview}
        teamPanel={
          <Suspense fallback={<WorkspaceModuleLoading />}>
            <LocalOfficeModule
              section="users"
              clients={clients}
              projects={projects}
              expenses={expenses}
              rates={rates}
              preview={preview}
            />
          </Suspense>
        }
      />
    </>
  );
}

function PageHeading({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="local-titlebar">
      <div>
        <span className="local-eyebrow">{eyebrow}</span>
        <PageTitle>{title}</PageTitle>
        <p>{subtitle}</p>
      </div>
      <div className="local-actions">{children}</div>
    </section>
  );
}

function QuickAddMenu({
  onClose,
  onAdd,
}: {
  onClose: () => void;
  onAdd: (type: 'project' | 'client' | 'expense' | 'invoice' | 'task') => void;
}) {
  const actions = [
    { id: 'project' as const, label: 'Project', hint: 'Start new work', icon: BriefcaseBusiness },
    { id: 'client' as const, label: 'Client', hint: 'Add contact', icon: Users },
    { id: 'expense' as const, label: 'Expense', hint: 'Record a cost', icon: ReceiptText },
    { id: 'invoice' as const, label: 'Invoice', hint: 'Create a bill', icon: CreditCard },
    { id: 'task' as const, label: 'Task', hint: 'Add to calendar', icon: ListTodo },
  ];
  return (
    <div className="local-modal-layer" role="presentation" onMouseDown={onClose}>
      <section
        className="local-modal local-quick-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-add-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <h2 id="quick-add-title">Quick add</h2>
            <p>What do you want to create?</p>
          </div>
          <button type="button" aria-label="Close quick add" onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        <div className="local-quick-grid">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <button key={action.id} type="button" onClick={() => onAdd(action.id)}>
                <span>
                  <Icon size={21} />
                </span>
                <strong>{action.label}</strong>
                <small>{action.hint}</small>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

type GlobalSearchItem = {
  id: string;
  recordId: string;
  kind: string;
  title: string;
  subtitle: string;
  section: Section;
};

function GlobalSearch({
  items,
  onClose,
  onSelect,
}: {
  items: GlobalSearchItem[];
  onClose: () => void;
  onSelect: (item: GlobalSearchItem) => void;
}) {
  const [query, setQuery] = useState('');
  const normalized = query.trim().toLowerCase();
  const results = normalized
    ? items
        .filter((item) =>
          `${item.kind} ${item.title} ${item.subtitle}`.toLowerCase().includes(normalized),
        )
        .slice(0, 12)
    : items.slice(0, 8);
  return (
    <div
      className="local-modal-layer global-search-layer"
      role="presentation"
      onMouseDown={onClose}
    >
      <section
        className="local-modal global-search-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="global-search-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <span className="local-modal-icon">
              <Search size={19} />
            </span>
            <div>
              <h2 id="global-search-title">Search workspace</h2>
              <p>Clients, projects, invoices, websites and tasks</p>
            </div>
          </div>
          <button aria-label="Close search" onClick={onClose}>
            <X size={19} />
          </button>
        </header>
        <label className="global-search-input">
          <Search size={18} />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search anything…"
            onKeyDown={(event) => {
              if (event.key === 'Enter' && results[0]) onSelect(results[0]);
            }}
          />
        </label>
        <div className="global-search-results">
          {results.length ? (
            results.map((item) => (
              <button key={item.id} type="button" onClick={() => onSelect(item)}>
                <span>{item.kind}</span>
                <div>
                  <strong>{item.title}</strong>
                  <small>{item.subtitle}</small>
                </div>
                <ArrowUpRight size={15} />
              </button>
            ))
          ) : (
            <div className="global-search-empty">
              <Search size={23} />
              <strong>No matching records</strong>
              <small>Try a client, project, invoice number or website.</small>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function ProjectDetail({
  row,
  rates,
  client,
  invoices,
  payments,
  tasks,
  onClose,
  onInvoice,
  onPaidInvoice,
  onNextPhase,
}: {
  row: LocalRow;
  rates: Record<string, number>;
  client?: LocalClient;
  invoices: OfficeOverview['documents'];
  payments: OfficeOverview['payments'];
  tasks: OfficeOverview['events'];
  onClose: () => void;
  onInvoice: (row: LocalRow) => void;
  onPaidInvoice: (row: LocalRow) => void;
  onNextPhase: (row: LocalRow) => void;
}) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);
  const received = row.receivedLkr ?? localValue(row.advance, row.exchangeRate);
  const work = localValue(row.workDue + row.workPaid, row.exchangeRate);
  const toCollect = projectToCollect(row);
  const netValue = localValue(projectValueAfterDiscount(row), row.exchangeRate);
  const profit = netValue - work;
  const collectedShare = netValue ? Math.min(100, Math.round((received / netValue) * 100)) : 0;
  const projectRate = row.exchangeRate || rates[row.currency] || 1;
  const receivedOriginal = received / projectRate;
  const workOriginal = work / projectRate;
  const invoiceIds = new Set(invoices.map((invoice) => invoice.id));
  const projectPayments = payments
    .filter(
      (payment) =>
        payment.projectId === row.id ||
        (payment.invoiceId ? invoiceIds.has(payment.invoiceId) : false),
    )
    .toSorted((left, right) => right.date.localeCompare(left.date));
  const todayIso = today();
  const timeline: Array<{
    id: string;
    date: string;
    kind: 'project' | 'invoice' | 'payment' | 'task' | 'deadline' | 'advance' | 'payout';
    title: string;
    detail: string;
    amount?: string;
    status?: string;
    done?: boolean;
  }> = [
    {
      id: `created-${row.id}`,
      date: row.createdAt,
      kind: 'project' as const,
      title: 'Project started',
      detail: client ? clientLabel(client) : 'No client assigned',
      amount: compactCurrency(projectValueAfterDiscount(row), row.currency),
    },
    ...invoices.map((invoice) => ({
      id: `invoice-${invoice.id}`,
      date: invoice.issueDate || invoice.dueDate,
      kind: 'invoice' as const,
      title: `${invoice.kind} ${invoice.number}`,
      detail:
        invoice.status === 'Paid' && invoice.paidDate
          ? `Paid on ${shortDate(invoice.paidDate)}`
          : invoice.dueDate
            ? `Due ${shortDate(invoice.dueDate)}`
            : 'No due date',
      amount: compactCurrency(invoice.amount, invoice.currency),
      status: invoice.status,
      done: invoice.status === 'Paid',
    })),
    ...projectPayments.map((payment) => ({
      id: `payment-${payment.id}`,
      date: payment.date,
      kind: 'payment' as const,
      title: payment.note || payment.receiptNumber || 'Payment received',
      detail: payment.category || 'Payment',
      amount: formatMoney(payment.amount, payment.currency),
      status: payment.status,
      done: true,
    })),
    ...(row.advances ?? []).map((entry, index, list) => ({
      id: `advance-${entry.id}`,
      date: entry.date,
      kind: 'advance' as const,
      title: list.length > 1 ? `Advance ${index + 1} of ${list.length}` : 'Advance received',
      detail: client ? clientLabel(client) : 'From the client',
      amount: formatMoney(entry.amount, row.currency),
      done: true,
    })),
    ...(row.costs ?? []).flatMap((line) =>
      (line.payments ?? []).map((entry) => ({
        id: `payout-${line.id}-${entry.id}`,
        date: entry.date,
        kind: 'payout' as const,
        title: `Paid ${line.supplier || 'supplier'}`,
        detail: [line.kind, line.item].filter(Boolean).join(' · '),
        amount: `−${formatMoney(entry.amount, row.currency)}`,
        done: true,
      })),
    ),
    ...(row.endDate && !row.recurring
      ? [
          {
            id: `deadline-${row.id}`,
            date: row.endDate,
            kind: 'deadline' as const,
            title: 'Deadline',
            detail:
              row.status === 'Paid'
                ? 'Project paid'
                : row.endDate < todayIso
                  ? `${daysBetweenIso(row.endDate, todayIso)} days late`
                  : row.endDate === todayIso
                    ? 'Today'
                    : `In ${daysBetweenIso(todayIso, row.endDate)} days`,
            done: row.status === 'Paid',
          },
        ]
      : []),
    ...tasks.map((task) => ({
      id: `task-${task.id}`,
      date: task.date,
      kind: 'task' as const,
      title: task.title,
      detail: task.completed ? 'Completed' : task.date < todayIso ? 'Task overdue' : 'Task due',
      done: Boolean(task.completed),
    })),
  ].toSorted((left, right) => left.date.localeCompare(right.date));
  const firstUpcoming = timeline.findIndex((item) => item.date > todayIso);
  const timelineIcons = {
    project: BriefcaseBusiness,
    invoice: ReceiptText,
    payment: CircleDollarSign,
    task: ListTodo,
    deadline: Flag,
    advance: HandCoins,
    payout: Wallet,
  } as const;
  const lines = row.costs ?? [];
  const itemsTotal = lines.reduce((sum, line) => sum + (line.charged ?? 0), 0);
  const outside = lines.filter((line) => line.supplier || line.cost > 0);
  const outsideCost = outside.reduce((sum, line) => sum + line.cost, 0);
  const outsidePaid = outside.reduce((sum, line) => sum + line.paid, 0);
  return (
    <div className="local-modal-layer" role="presentation" onMouseDown={onClose}>
      <section
        className="local-modal local-project-detail"
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-detail-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <h2 id="project-detail-title">
              {row.project}
              {row.phase && <span className="project-phase-tag">{row.phase}</span>}
            </h2>
            <p>
              {[
                client ? clientLabel(client) : 'No client assigned',
                row.endDate
                  ? `${shortDate(row.createdAt)} → ${shortDate(row.endDate)}`
                  : shortDate(row.createdAt),
              ].join(' · ')}
            </p>
          </div>
          <span className={`local-detail-status ${row.status.toLowerCase()}`}>{row.status}</span>
          <button type="button" aria-label="Close project details" onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        <div className="project-detail-kpis">
          <article className="tone-blue">
            <span>Project value</span>
            <strong title={money(netValue)}>
              {compactCurrency(projectValueAfterDiscount(row), row.currency)}
            </strong>
            <small>
              {row.currency !== 'LKR' ? compactMoney(netValue) : ''}
              {row.discount ? ` · ${compactCurrency(row.discount, row.currency)} discount` : ''}
            </small>
          </article>
          <article className="tone-green">
            <span>Received</span>
            <strong className="is-in" title={money(received)}>
              {compactCurrency(receivedOriginal, row.currency)}
            </strong>
            <span className="project-detail-meter" aria-label={`${collectedShare}% collected`}>
              <i style={{ width: `${collectedShare}%` }} />
            </span>
            <small>
              {collectedShare}% collected
              {(row.advances?.length ?? 0) > 1 ? ` · ${row.advances!.length} advances` : ''}
            </small>
          </article>
          <article className={toCollect.lkr ? 'tone-amber' : 'tone-green'}>
            <span>To collect</span>
            <strong className={toCollect.lkr ? 'is-due' : 'is-in'} title={money(toCollect.lkr)}>
              {toCollect.lkr ? compactCurrency(toCollect.original, row.currency) : 'Done'}
            </strong>
            <small>
              {row.currency !== 'LKR' && toCollect.lkr ? compactMoney(toCollect.lkr) : ''}
            </small>
          </article>
          <article className={profit < 0 ? 'tone-red' : 'tone-green'}>
            <span>{profit < 0 ? 'Loss' : 'Profit'}</span>
            <strong className={profit < 0 ? 'is-out' : 'is-in'} title={money(profit)}>
              {compactCurrency(profit / projectRate, row.currency)}
            </strong>
            <small>Work cost {compactCurrency(workOriginal, row.currency)}</small>
          </article>
        </div>
        <dl className="project-detail-facts">
          {row.currency !== 'LKR' ? (
            <div>
              <dt>Exchange rate</dt>
              <dd>
                1 {row.currency} = {formatNumber(row.exchangeRate)} LKR
              </dd>
            </div>
          ) : null}
          <div>
            <dt>Invoices</dt>
            <dd>{invoices.length}</dd>
          </div>
          <div>
            <dt>Contact</dt>
            <dd>{client?.email || client?.phone || 'Not added'}</dd>
          </div>
          {row.endDate && !row.recurring ? (
            <div>
              <dt>Deadline</dt>
              <dd className={row.status !== 'Paid' && row.endDate < todayIso ? 'is-late' : ''}>
                {shortDate(row.endDate)}
                {row.status !== 'Paid' && row.endDate < todayIso
                  ? ` · ${daysBetweenIso(row.endDate, todayIso)}d late`
                  : ''}
              </dd>
            </div>
          ) : null}
          {outside.length ? (
            <div>
              <dt>Done by</dt>
              <dd>
                {[...new Set(outside.map((line) => line.supplier).filter(Boolean))].join(', ') ||
                  'Not named'}
              </dd>
            </div>
          ) : null}
          {row.recurring ? (
            <div>
              <dt>Billing</dt>
              <dd>Monthly recurring</dd>
            </div>
          ) : null}
        </dl>
        {row.note ? (
          <div className="local-detail-note">
            <span>Description</span>
            <p>{row.note}</p>
          </div>
        ) : null}
        {lines.length ? (
          <section className="project-items">
            <header>
              <strong>Items & who does it</strong>
              <span>
                {lines.length} {lines.length === 1 ? 'item' : 'items'}
                {outside.length
                  ? ` · pay them ${compactCurrency(outsideCost, row.currency)}, ${
                      outsideCost - outsidePaid > 0.005
                        ? `${compactCurrency(outsideCost - outsidePaid, row.currency)} still to pay`
                        : 'all paid'
                    }`
                  : ''}
              </span>
            </header>
            <div className="project-items-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Qty</th>
                    <th>Price</th>
                    <th>Done by</th>
                    <th>You pay</th>
                    <th>Paid</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line) => {
                    const qty = line.qty ?? 1;
                    const isOutside = Boolean(line.supplier) || line.cost > 0;
                    const due = Math.max(0, line.cost - line.paid);
                    return (
                      <tr key={line.id}>
                        <td>
                          <strong>{line.item || 'Item'}</strong>
                        </td>
                        <td>{formatNumber(qty)}</td>
                        <td>
                          {line.charged ? (
                            <>
                              {formatMoney(line.charged, row.currency)}
                              {qty !== 1 ? (
                                <small>{formatMoney(line.charged / qty, row.currency)} each</small>
                              ) : null}
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>
                          {isOutside ? (
                            <>
                              {line.supplier || 'Not named'}
                              <small>{line.kind}</small>
                            </>
                          ) : (
                            <span className="project-items-own">We do it</span>
                          )}
                        </td>
                        <td>{isOutside ? formatMoney(line.cost, row.currency) : '—'}</td>
                        <td>
                          {isOutside ? (
                            <>
                              {formatMoney(line.paid, row.currency)}
                              {(line.payments?.length ?? 0) > 1 ? (
                                <small>
                                  in {line.payments!.length} payments, last{' '}
                                  {shortDate(line.payments!.at(-1)!.date)}
                                </small>
                              ) : line.paidOn ? (
                                <small>on {shortDate(line.paidOn)}</small>
                              ) : null}
                              {due > 0.005 ? (
                                <small className="is-due">
                                  {formatMoney(due, row.currency)} to pay
                                </small>
                              ) : (
                                <small className="is-paid">Paid</small>
                              )}
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {itemsTotal > 0 ? (
                  <tfoot>
                    <tr>
                      <td colSpan={2}>Total</td>
                      <td>{formatMoney(itemsTotal, row.currency)}</td>
                      <td />
                      <td>{outside.length ? formatMoney(outsideCost, row.currency) : ''}</td>
                      <td>{outside.length ? formatMoney(outsidePaid, row.currency) : ''}</td>
                    </tr>
                  </tfoot>
                ) : null}
              </table>
            </div>
          </section>
        ) : null}
        <section className="project-activity">
          <header>
            <strong>Timeline</strong>
            <span>
              {invoices.length} {invoices.length === 1 ? 'invoice' : 'invoices'} ·{' '}
              {projectPayments.length} {projectPayments.length === 1 ? 'payment' : 'payments'} ·{' '}
              {tasks.filter((task) => !task.completed).length} open{' '}
              {tasks.filter((task) => !task.completed).length === 1 ? 'task' : 'tasks'}
            </span>
          </header>
          <ol>
            {timeline.map((item, index) => {
              const Icon = item.kind === 'task' && item.done ? Check : timelineIcons[item.kind];
              const late = item.kind === 'task' && !item.done && item.date < todayIso;
              return (
                <Fragment key={item.id}>
                  {index === firstUpcoming && (
                    <li className="project-activity-today" aria-label="Today">
                      <span>Today · {shortDate(todayIso)}</span>
                    </li>
                  )}
                  <li
                    className={`project-activity-item kind-${item.kind}${item.done ? ' is-done' : ''}${late ? ' is-late' : ''}${item.date > todayIso ? ' is-future' : ''}`}
                  >
                    <span className="project-activity-icon" aria-hidden="true">
                      <Icon size={14} />
                    </span>
                    <div className="project-activity-body">
                      <div className="project-activity-line">
                        <strong>{item.title}</strong>
                        {item.amount ? <b>{item.amount}</b> : null}
                      </div>
                      <div className="project-activity-meta">
                        <time dateTime={item.date}>{shortDate(item.date)}</time>
                        <span>{item.detail}</span>
                        {item.status ? (
                          <em className={`office-pill ${item.status.toLowerCase()}`}>
                            {item.status}
                          </em>
                        ) : null}
                      </div>
                    </div>
                  </li>
                </Fragment>
              );
            })}
          </ol>
          {!projectPayments.length && !row.advances?.length && received > 0 ? (
            <p className="project-activity-note">
              {compactCurrency(receivedOriginal, row.currency)} received is recorded on the project
              but not linked to a payment record yet.
            </p>
          ) : null}
        </section>
        <footer>
          <button type="button" className="button button-outline" onClick={onClose}>
            Close
          </button>
          {!row.recurring && (
            <button
              type="button"
              className="button button-outline"
              onClick={() => onNextPhase(row)}
              title="Add the next phase as its own project with its own value and payments"
            >
              <Plus size={16} /> Start {nextPhaseLabel(row.phase?.trim() || 'Phase 1')}
            </button>
          )}
          {!row.recurring && (
            <button
              type="button"
              className={`button ${row.status === 'Paid' ? 'button-primary' : 'button-outline'}`}
              onClick={() => onPaidInvoice(row)}
              title="For a client who has paid everything and asks for an invoice"
            >
              <ReceiptText size={16} /> Paid invoice
            </button>
          )}
          <button
            type="button"
            className={`button ${
              row.status === 'Paid' && !row.recurring ? 'button-outline' : 'button-primary'
            }`}
            onClick={() => onInvoice(row)}
          >
            <FilePlus2 size={16} /> Create invoice
          </button>
        </footer>
      </section>
    </div>
  );
}

/** Everything that needs attention: shared by the Attention page and the sidebar badge. */
/** What is still owed to suppliers, one entry per supplier, biggest first (LKR). */
function supplierDues(rows: LocalRow[]) {
  const bySupplier = new Map<
    string,
    { key: string; name: string; amount: number; items: string[]; projects: Set<string> }
  >();
  for (const line of supplierMoney(
    rows.map((row) => ({ ...row, project: projectLabel(row) })),
    today(),
  )) {
    if (line.due <= 0) continue;
    const key = line.kind === 'Team' ? `team-${line.projectId}` : line.supplier.toLowerCase();
    const entry = bySupplier.get(key) ?? {
      key,
      name: line.kind === 'Team' ? `Team on ${line.project}` : line.supplier,
      amount: 0,
      items: [],
      projects: new Set<string>(),
    };
    entry.amount += localValue(line.due, line.exchangeRate);
    if (line.kind !== 'Team' && !entry.items.includes(line.item)) entry.items.push(line.item);
    entry.projects.add(line.project);
    bySupplier.set(key, entry);
  }
  return [...bySupplier.values()].toSorted((a, b) => b.amount - a.amount);
}

function buildAttentionItems(
  office: OfficeOverview,
  clients: LocalClient[],
  expenses: LocalExpense[],
  preferences: WorkspacePreferences,
  rows: LocalRow[] = [],
): AttentionItem[] {
  const now = new Date(`${today()}T00:00:00`).getTime();
  const day = 86_400_000;
  const dayOf = (date?: string) => (date ? new Date(`${date}T00:00:00`).getTime() : now);
  const late = (due: number) => `${Math.ceil((now - due) / day)}d overdue`;
  const remind = preferences.notificationsEnabled;
  const clientNames = new Map(clients.map((client) => [client.id, clientLabel(client)]));
  const invoicePaid = (invoiceId: string) =>
    office.payments
      .filter(
        (payment) =>
          payment.invoiceId === invoiceId && payment.type === 'Income' && payment.status === 'Paid',
      )
      .reduce((sum, payment) => sum + localValue(payment.amount, payment.exchangeRate), 0);

  return [
    ...office.documents
      .filter(
        (item) =>
          remind &&
          item.kind === 'Invoice' &&
          item.status !== 'Paid' &&
          dayOf(item.dueDate) - now <= preferences.invoiceReminderDays * day,
      )
      .map((item) => {
        const due = dayOf(item.dueDate);
        const balance = Math.max(
          0,
          localValue(item.amount, item.exchangeRate) - invoicePaid(item.id),
        );
        const urgent = due < now;
        const client = clients.find((entry) => entry.id === item.clientId);
        const phone = whatsappNumber(client?.phone, client?.country);
        const message = invoiceReminderMessage({
          name: client?.name || client?.company,
          number: item.number,
          // The balance is kept in LKR; the client sees it in the invoice's own currency.
          currency: item.currency,
          balance:
            Math.round((balance / (item.currency === 'LKR' ? 1 : item.exchangeRate || 1)) * 100) /
            100,
          dueDate: item.dueDate,
          today: today(),
        });
        return {
          id: `invoice-${item.id}`,
          remind: phone ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}` : undefined,
          kind: 'invoice' as const,
          title: urgent ? `${item.number} is overdue` : `${item.number} needs payment`,
          detail: `${clientNames.get(item.clientId ?? '') ?? 'Unknown client'} · ${compactMoney(balance)}`,
          date: due,
          dateLabel: urgent
            ? late(due)
            : due === now
              ? 'Due today'
              : `Due ${shortDate(item.dueDate)}`,
          urgent,
          amount: balance,
          section: 'invoices',
        };
      })
      .filter((item) => item.amount > 0),
    ...office.payments
      .filter((payment) => payment.status === 'Pending')
      .map((payment) => {
        const due = dayOf(payment.date);
        const urgent = due < now;
        return {
          id: `payment-${payment.id}`,
          kind: 'bill' as const,
          title: payment.note || `${payment.category} payment`,
          detail: `${payment.category} · ${formatMoney(payment.amount, payment.currency)}`,
          date: due,
          dateLabel: urgent ? late(due) : due === now ? 'Today' : shortDate(payment.date),
          urgent,
          section: 'payments',
        };
      }),
    ...supplierDues(rows).map((supplier) => ({
      id: `supplier-${supplier.key}`,
      kind: 'bill' as const,
      title: `Pay ${supplier.name}`,
      detail: `${[...supplier.items, ...supplier.projects].slice(0, 2).join(' · ')} · ${compactMoney(supplier.amount)}`,
      date: now,
      dateLabel: 'To pay',
      urgent: false,
      amount: supplier.amount,
      section: 'suppliers',
    })),
    ...moneyDueWithin(moneyReminders(office, today()), today(), 30).map((item) => {
      const due = dayOf(item.date);
      const urgent = item.overdue || item.tone === 'urgent';
      return {
        id: `money-${item.id}`,
        kind: 'loan' as const,
        title: item.title,
        detail: `${item.detail} · ${compactMoney(item.amount)}`,
        date: due,
        dateLabel: item.overdue
          ? late(due)
          : due <= now
            ? item.kind === 'deposit'
              ? 'Ready'
              : 'Today'
            : `${Math.ceil((due - now) / day)}d left`,
        urgent,
        section: 'payments',
      };
    }),
    ...office.recurringInvoices
      .filter(
        (schedule) =>
          schedule.active && schedule.nextRun && dayOf(schedule.nextRun) - now <= 7 * day,
      )
      .map((schedule) => {
        const due = dayOf(schedule.nextRun);
        const urgent = due < now;
        return {
          id: `recurring-${schedule.id}`,
          kind: 'recurring' as const,
          title: schedule.description || 'Recurring invoice',
          detail: `${clientNames.get(schedule.clientId) ?? 'Unknown client'} · ${formatMoney(schedule.amount, schedule.currency)}`,
          date: due,
          dateLabel: urgent ? 'Not generated' : `Runs ${shortDate(schedule.nextRun)}`,
          urgent,
          section: 'invoices',
        };
      }),
    ...office.renewals
      .filter((site) => site.siteStatus === 'Offline' || site.siteStatus === 'Issue')
      .map((site) => ({
        id: `website-${site.id}`,
        kind: 'website' as const,
        title:
          site.siteStatus === 'Offline'
            ? `${site.website} is down`
            : `${site.website} has an error`,
        detail: site.monitorError || 'Open Website care for details',
        date: now,
        dateLabel: site.siteStatus === 'Offline' ? 'Down' : 'Error',
        urgent: true,
        section: 'renewals',
      })),
    ...office.renewals
      .filter((site) =>
        (site.agentErrors ?? []).some(
          (error) => error.level === 'Fatal' && Date.now() - Date.parse(error.lastAt) < day,
        ),
      )
      .map((site) => ({
        id: `php-${site.id}`,
        kind: 'website' as const,
        title: `${site.website} has PHP fatal errors`,
        detail: 'Check the Activity tab in Website care',
        date: now,
        dateLabel: 'Today',
        urgent: true,
        section: 'renewals',
      })),
    ...office.renewals.flatMap((site) =>
      [
        {
          label: 'Domain',
          date: site.domainDue,
          kind: 'renewal' as const,
          within: preferences.renewalReminderDays,
        },
        {
          label: 'Hosting',
          date: site.hostingDue,
          kind: 'renewal' as const,
          within: preferences.renewalReminderDays,
        },
        { label: 'SSL', date: site.sslExpires ?? '', kind: 'ssl' as const, within: 14 },
      ]
        .filter(({ date, within }) => remind && date && dayOf(date) - now <= within * day)
        .map(({ label, date, kind }) => {
          const due = dayOf(date);
          const urgent = due < now || (kind === 'ssl' && due - now <= 3 * day);
          return {
            id: `renewal-${site.id}-${label}`,
            kind,
            title:
              kind === 'ssl'
                ? `${site.website} SSL certificate expires`
                : `${site.website} ${label.toLowerCase()} renewal`,
            detail: due < now ? 'Renewal is overdue' : `${label} renews ${shortDate(date)}`,
            date: due,
            dateLabel: due < now ? late(due) : `${Math.ceil((due - now) / day)}d left`,
            urgent,
            section: 'renewals',
          };
        }),
    ),
    ...office.events
      .filter((event) => {
        if (event.completed || !remind) return false;
        const time = dayOf(event.date);
        // Unfinished to-dos stay until done; other events only while upcoming.
        if (event.type === 'Task') return time - now <= preferences.eventReminderDays * day;
        return time >= now && time - now <= preferences.eventReminderDays * day;
      })
      .map((event) => {
        const due = dayOf(event.date);
        const task = event.type === 'Task';
        const urgent = task && due < now;
        return {
          id: `event-${event.id}`,
          kind: task ? ('task' as const) : ('event' as const),
          title: event.title,
          detail: [
            task ? (event.priority ? `${event.priority} priority` : 'To-do') : event.type,
            clientNames.get(event.clientId ?? ''),
          ]
            .filter(Boolean)
            .join(' · '),
          date: due,
          dateLabel: urgent ? late(due) : due === now ? 'Today' : shortDate(event.date),
          urgent,
          section: task ? 'todos' : 'calendar',
        };
      }),
    // Monthly bills (rent, internet…) due within 3 days or not paid on time.
    ...unpaidBills(expenses, today())
      .filter((bill) => dayOf(bill.dueDate) - now <= 3 * day)
      .map((bill) => {
        const due = dayOf(bill.dueDate);
        const urgent = bill.status === 'overdue' || due < now;
        return {
          id: `bill-${bill.key}`,
          kind: 'bill' as const,
          title: `Pay ${bill.expense.description}`,
          detail: `${bill.expense.category} · ${compactCurrency(bill.expense.amount, bill.expense.currency)}`,
          date: due,
          dateLabel: urgent ? late(due) : due === now ? 'Today' : shortDate(bill.dueDate),
          urgent,
          section: 'expenses',
        };
      }),
    ...clients
      .filter((client) => client.followUpDate && dayOf(client.followUpDate) - now <= 3 * day)
      .map((client) => {
        const due = dayOf(client.followUpDate);
        const urgent = due < now;
        return {
          id: `client-${client.id}`,
          kind: 'client' as const,
          title: `Follow up ${clientLabel(client)}`,
          detail: client.notes || client.email || client.phone || 'Open client profile',
          date: due,
          dateLabel: urgent
            ? late(due)
            : due === now
              ? 'Today'
              : shortDate(client.followUpDate ?? today()),
          urgent,
          section: 'clients',
        };
      }),
  ].toSorted((left, right) => Number(right.urgent) - Number(left.urgent) || left.date - right.date);
}

function AttentionCenter({
  office,
  clients,
  expenses,
  preferences,
  rows,
  onSection,
}: {
  office: OfficeOverview;
  clients: LocalClient[];
  expenses: LocalExpense[];
  preferences: WorkspacePreferences;
  rows: LocalRow[];
  onSection: (section: Section) => void;
}) {
  const [lastCloudSync, setLastCloudSync] = useState('');
  useEffect(() => {
    const refresh = (event?: Event) => {
      const detail = (event as CustomEvent<{ syncedAt?: string }> | undefined)?.detail;
      setLastCloudSync(detail?.syncedAt ?? localStorage.getItem(lastCloudSyncKey) ?? '');
    };
    refresh();
    window.addEventListener('infonits:sync-status', refresh);
    return () => window.removeEventListener('infonits:sync-status', refresh);
  }, []);
  const now = new Date(`${today()}T00:00:00`).getTime();
  const day = 86_400_000;
  const items = useMemo(
    () => buildAttentionItems(office, clients, expenses, preferences, rows),
    [office, clients, expenses, preferences, rows],
  );
  const lastCloudSyncTime = lastCloudSync ? Date.parse(lastCloudSync) : 0;
  const health: AttentionHealth = {
    backupOk: lastCloudSyncTime > 0 && lastCloudSyncTime >= now - day,
    backupLabel: lastCloudSyncTime
      ? `Last saved ${formatDateTime(lastCloudSync)}`
      : 'Not backed up yet · tap to sync',
    websites: office.renewals.length,
    websiteIssues: office.renewals.filter(
      (site) => site.siteStatus === 'Offline' || site.siteStatus === 'Issue',
    ).length,
    automations: office.recurringInvoices.filter((item) => item.active).length,
    trash: office.trashedDocuments.length,
  };
  return (
    <>
      <PageHeading
        eyebrow="PRIORITIES"
        title="Attention"
        subtitle="What is overdue, broken or due soon across money, work and websites."
      />
      <AttentionBoard
        items={items}
        today={now}
        health={health}
        formatAmount={compactMoney}
        onSection={(section) => onSection(section as Section)}
        onSync={() => window.dispatchEvent(new Event('infonits:sync-now'))}
      />
    </>
  );
}

function MonthStepper({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const shift = (delta: number) => {
    const [year, monthNumber] = month.split('-').map(Number);
    const next = new Date(Date.UTC(year, monthNumber - 1 + delta, 1));
    onChange(`${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}`);
  };
  return (
    <div className="dash-month-stepper" role="group" aria-label="Month">
      <button type="button" aria-label="Previous month" onClick={() => shift(-1)}>
        <ChevronLeft size={16} />
      </button>
      <button
        type="button"
        className="dash-month-label"
        aria-label={`Change month, ${formatWorkspaceMonth(month)}`}
        onClick={() => inputRef.current?.showPicker?.()}
      >
        <CalendarDays size={15} aria-hidden="true" />
        {formatWorkspaceMonth(month)}
      </button>
      <input
        ref={inputRef}
        className="dash-month-input"
        aria-label="Finance month"
        tabIndex={-1}
        type="month"
        value={month}
        onChange={(event) => event.currentTarget.value && onChange(event.currentTarget.value)}
      />
      <button type="button" aria-label="Next month" onClick={() => shift(1)}>
        <ChevronRight size={16} />
      </button>
    </div>
  );
}

/** Rows per dashboard panel: more on taller screens, so the page never needs to scroll. */
function useDashboardRows() {
  const [rows, setRows] = useState(3);
  useEffect(() => {
    const fit = () =>
      setRows(
        window.innerHeight >= 1080
          ? 6
          : window.innerHeight >= 960
            ? 5
            : window.innerHeight >= 880
              ? 4
              : 3,
      );
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  return rows;
}

function Dashboard({
  totals,
  activeProjectTotals,
  activeProjects,
  month,
  onMonthChange,
  onProjectView,
  clients,
  office,
  onCreate,
  onSection,
  onInvoiceView,
  cash,
  suppliersOwed,
}: {
  suppliersOwed: { count: number; amount: number; top?: string };
  totals: {
    otherIncome: number;
    work: number;
    expenses: number;
    net: number;
  };
  cash: { inHand: number; toPay: number; topCategory?: string; topValue: number };
  activeProjectTotals: ReturnType<typeof summarizeProjectAmounts>;
  activeProjects: LocalRow[];
  month: string;
  onMonthChange: (month: string) => void;
  onProjectView: (id: string) => void;
  clients: LocalClient[];
  office: OfficeOverview;
  onCreate: () => void;
  onSection: (section: Section) => void;
  onInvoiceView: (id: string) => void;
}) {
  const [collectPage, setCollectPage] = useState(0);
  const [projectPage, setProjectPage] = useState(0);
  const dashRows = useDashboardRows();
  const now = new Date(`${today()}T00:00:00`).getTime();
  const day = 86_400_000;
  const totalOutcome = totals.work + totals.expenses;
  const collectionRate = activeProjectTotals.valueAfterDiscount
    ? Math.min(
        100,
        Math.round((activeProjectTotals.received / activeProjectTotals.valueAfterDiscount) * 100),
      )
    : 0;
  const outstandingInvoices = office.documents.filter(
    (item) => item.kind === 'Invoice' && item.status !== 'Paid',
  );
  const invoiceReceived = (invoiceId: string) =>
    office.payments
      .filter(
        (payment) =>
          payment.invoiceId === invoiceId && payment.type === 'Income' && payment.status === 'Paid',
      )
      .reduce((sum, payment) => sum + localValue(payment.amount, payment.exchangeRate), 0);
  const outstandingTotal = outstandingInvoices.reduce(
    (sum, item) =>
      sum +
      Math.max(0, localValue(invoiceTotal(item), item.exchangeRate) - invoiceReceived(item.id)),
    0,
  );
  const outstandingClientCount = new Set(
    outstandingInvoices.map((item) => item.clientId).filter(Boolean),
  ).size;
  const clientNames = new Map(clients.map((client) => [client.id, clientLabel(client)]));

  // "Today at a glance": the few things worth checking first, each one click away.
  const todayKey = today();
  const dateKeyAfter = (days: number) => {
    const date = new Date(`${todayKey}T00:00:00`);
    date.setDate(date.getDate() + days);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };
  const weekEndKey = dateKeyAfter(7);
  const renewalEndKey = dateKeyAfter(30);
  const invoiceBalance = (item: (typeof outstandingInvoices)[number]) =>
    Math.max(0, localValue(invoiceTotal(item), item.exchangeRate) - invoiceReceived(item.id));
  const overdueInvoices = outstandingInvoices.filter(
    (item) => item.status === 'Overdue' || (item.dueDate && item.dueDate < todayKey),
  );
  const dueSoonInvoices = outstandingInvoices.filter(
    (item) =>
      !overdueInvoices.includes(item) &&
      item.dueDate &&
      item.dueDate >= todayKey &&
      item.dueDate <= weekEndKey,
  );
  const openTasks = office.events.filter(
    (event) => event.type === 'Task' && !event.completed && event.date && event.date <= todayKey,
  );
  const lateTasks = openTasks.filter((event) => event.date < todayKey).length;
  const upcomingRenewals = office.renewals.flatMap((item) =>
    [item.domainDue, item.hostingDue].filter((date) => date && date <= renewalEndKey),
  );
  const lateRenewals = upcomingRenewals.filter((date) => date < todayKey).length;
  const moneyDue = moneyDueWithin(moneyReminders(office, todayKey), todayKey, 30);
  const moneyUrgent = moneyDue.filter((item) => item.tone === 'urgent').length;
  const glance = [
    {
      id: 'overdue',
      label: 'Overdue invoices',
      count: overdueInvoices.length,
      detail: overdueInvoices.length
        ? `${compactMoney(overdueInvoices.reduce((sum, item) => sum + invoiceBalance(item), 0))} to collect`
        : 'Nothing overdue',
      tone: overdueInvoices.length ? 'urgent' : 'clear',
      section: 'invoices' as Section,
    },
    {
      id: 'due-soon',
      label: 'Due this week',
      count: dueSoonInvoices.length,
      detail: dueSoonInvoices.length
        ? `${compactMoney(dueSoonInvoices.reduce((sum, item) => sum + invoiceBalance(item), 0))} expected`
        : 'No invoices due',
      tone: dueSoonInvoices.length ? 'waiting' : 'clear',
      section: 'invoices' as Section,
    },
    {
      id: 'tasks',
      label: 'Tasks today',
      count: openTasks.length,
      detail: openTasks.length
        ? lateTasks
          ? `${lateTasks} carried over from earlier`
          : 'All due today'
        : 'Nothing due today',
      tone: lateTasks ? 'urgent' : openTasks.length ? 'waiting' : 'clear',
      section: 'todos' as Section,
    },
    {
      id: 'renewals',
      label: 'Renewals · 30 days',
      count: upcomingRenewals.length,
      detail: upcomingRenewals.length
        ? lateRenewals
          ? `${lateRenewals} already past due`
          : 'Domains and hosting'
        : 'No renewals coming up',
      tone: lateRenewals ? 'urgent' : upcomingRenewals.length ? 'waiting' : 'clear',
      section: 'renewals' as Section,
    },
    // Only when a supplier is still owed money, so the row stays short.
    ...(suppliersOwed.count
      ? [
          {
            id: 'suppliers',
            label: 'Suppliers to pay',
            count: suppliersOwed.count,
            detail: `${compactMoney(suppliersOwed.amount)} owed${suppliersOwed.top ? ` · ${suppliersOwed.top}` : ''}`,
            tone: 'waiting',
            section: 'suppliers' as Section,
          },
        ]
      : []),
    // Only when a loan, deposit or person-money date is close, so the row stays short.
    ...(moneyDue.length
      ? [
          {
            id: 'money',
            label: 'Loans & savings · 30 days',
            count: moneyDue.length,
            detail: moneyUrgent
              ? `${moneyUrgent} ${moneyUrgent === 1 ? 'needs' : 'need'} action now`
              : `Next: ${moneyDue[0].title.toLowerCase()}`,
            tone: moneyUrgent ? 'urgent' : 'waiting',
            section: 'payments' as Section,
          },
        ]
      : []),
  ];

  const dueLabel = (dueDate: string, overdue: boolean) => {
    if (!dueDate) return overdue ? 'Overdue' : 'No due date';
    const days = Math.round((new Date(`${dueDate}T00:00:00`).getTime() - now) / day);
    if (days < 0 || overdue) {
      const late = Math.max(0, -days);
      return late ? `Overdue by ${late} ${late === 1 ? 'day' : 'days'}` : 'Overdue';
    }
    if (days === 0) return 'Due today';
    return `Due in ${days} ${days === 1 ? 'day' : 'days'}`;
  };
  const overdueTotal = overdueInvoices.reduce((sum, item) => sum + invoiceBalance(item), 0);
  const upcomingTotal = Math.max(0, outstandingTotal - overdueTotal);
  const overdueShare = outstandingTotal ? Math.round((overdueTotal / outstandingTotal) * 100) : 0;
  const collectList = outstandingInvoices
    .map((item) => ({
      item,
      balance: invoiceBalance(item),
      overdue: overdueInvoices.includes(item),
    }))
    .filter(({ balance }) => balance > 0)
    .toSorted((left, right) =>
      (left.item.dueDate || '9999').localeCompare(right.item.dueDate || '9999'),
    );
  // A few rows per panel with a pager, so the dashboard fits one screen.
  const PROJECT_ROWS = dashRows;
  const COLLECT_ROWS = Math.max(2, dashRows - 1);
  const collectPages = Math.max(1, Math.ceil(collectList.length / COLLECT_ROWS));
  const safeCollectPage = Math.min(collectPage, collectPages - 1);
  const projectPages = Math.max(1, Math.ceil(activeProjects.length / PROJECT_ROWS));
  const safeProjectPage = Math.min(projectPage, projectPages - 1);

  const attentionCount = glance.reduce(
    (sum, item) => sum + (item.tone === 'clear' ? 0 : item.count),
    0,
  );

  return (
    <div className="local-dashboard-page">
      <header className="finance-overview">
        <PageTitle>Dashboard</PageTitle>
        <div className="finance-overview-controls">
          <MonthStepper month={month} onChange={onMonthChange} />
          <button className="button button-primary" onClick={onCreate}>
            <Plus size={16} /> Create
          </button>
        </div>
      </header>
      {/* Phone only: the four numbers that matter, each one tap from its page. */}
      <section className="dash-phone-kpis" aria-label="Key numbers">
        <button type="button" className="is-collect" onClick={() => onSection('invoices')}>
          <span>To collect</span>
          <strong title={money(outstandingTotal)}>{compactMoney(outstandingTotal)}</strong>
          <small>
            {overdueTotal > 0 ? `${compactMoney(overdueTotal)} overdue` : 'Nothing overdue'}
          </small>
        </button>
        <button type="button" className="is-received" onClick={() => onSection('payments')}>
          <span>Received</span>
          <strong title={projectMoney(activeProjectTotals.received)}>
            {compactMoney(activeProjectTotals.received)}
          </strong>
          <small>{collectionRate}% of this month</small>
        </button>
        <button type="button" className="is-costs" onClick={() => onSection('expenses')}>
          <span>Costs</span>
          <strong title={money(totalOutcome)}>{compactMoney(totalOutcome)}</strong>
          <small>Team and running</small>
        </button>
        <button type="button" className="is-cash" onClick={() => onSection('payments')}>
          <span>Cash in hand</span>
          <strong className={cash.inHand < 0 ? 'is-negative' : ''} title={money(cash.inHand)}>
            {compactMoney(cash.inHand)}
          </strong>
          <small>{cash.toPay > 0 ? `${compactMoney(cash.toPay)} to pay` : 'All paid'}</small>
        </button>
      </section>
      <section className="dash-attention" aria-labelledby="dash-attention-title">
        <header>
          <h2 id="dash-attention-title">Needs attention</h2>
          <span className={attentionCount ? 'is-busy' : 'is-clear'}>
            {attentionCount ? `${attentionCount} to check` : 'All clear'}
          </span>
        </header>
        <div className={`dash-attention-list${glance.length > 4 ? ' has-five' : ''}`}>
          {glance.map(({ id, label, count, detail, tone, section }) => (
            <button
              key={id}
              type="button"
              className={`dash-attention-item ${tone}`}
              onClick={() => onSection(section)}
              aria-label={`${label}: ${count}. ${detail}. Open`}
            >
              <span className="dash-attention-count" aria-hidden="true">
                {tone === 'clear' ? <Check size={15} strokeWidth={2.6} /> : count}
              </span>
              <span className="dash-attention-text">
                <strong>{label}</strong>
                <small>{detail}</small>
              </span>
              <ChevronRight className="dash-attention-arrow" size={16} aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>
      <section className="dash-month" aria-labelledby="dash-month-title">
        <header>
          <h2 id="dash-month-title">This month&apos;s money</h2>
          <small>Active projects · {formatWorkspaceMonth(month)}</small>
        </header>
        <div className="dash-month-grid">
          <div className="dash-kpi">
            <span>Project value</span>
            <strong title={projectMoney(activeProjectTotals.value)}>
              {compactMoney(activeProjectTotals.value)}
            </strong>
            <small>
              {activeProjects.length} active {activeProjects.length === 1 ? 'project' : 'projects'}
            </small>
          </div>
          <div className="dash-kpi">
            <span>Received</span>
            <strong title={projectMoney(activeProjectTotals.received)}>
              {compactMoney(activeProjectTotals.received)}
            </strong>
            <div
              className="dash-meter"
              role="meter"
              aria-label="Collected"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={collectionRate}
            >
              <i style={{ width: `${collectionRate}%` }} />
            </div>
            <small>
              {collectionRate}% collected
              {totals.otherIncome !== 0 && (
                <span title={projectMoney(totals.otherIncome)}>
                  {' '}
                  · +{compactMoney(totals.otherIncome)} other
                </span>
              )}
            </small>
          </div>
          <div
            className="dash-kpi"
            title="Team and freelancer cost for these projects, plus this month's running costs (rent, internet, bills, one-time expenses)."
          >
            <span>Costs this month</span>
            <strong title={money(totalOutcome)}>{compactMoney(totalOutcome)}</strong>
            <small>
              Team {compactNumber(totals.work)} · Running {compactNumber(totals.expenses)}
            </small>
          </div>
          <div
            className={`dash-kpi dash-kpi-result ${totals.net < 0 ? 'is-loss' : 'is-gain'}`}
            title="Project value after discounts, minus team cost and running costs. An estimate: unpaid amounts are included."
          >
            <span>{totals.net < 0 ? 'Loss this month' : 'Profit this month'}</span>
            <strong title={money(totals.net)}>
              {totals.net < 0 ? <ArrowDownRight size={20} /> : <ArrowUpRight size={20} />}
              {compactMoney(totals.net)}
            </strong>
            <small>
              {totals.net < 0
                ? 'Costs are higher than project value'
                : 'Project value left after all costs'}
            </small>
          </div>
        </div>
        <div className="dash-cash">
          <button type="button" className="dash-cash-main" onClick={() => onSection('payments')}>
            <span className="dash-cash-icon" aria-hidden="true">
              <Wallet size={16} />
            </span>
            <span className="dash-cash-copy">
              <small>Cash in hand now</small>
              <strong className={cash.inHand < 0 ? 'is-negative' : ''} title={money(cash.inHand)}>
                {compactMoney(cash.inHand)}
              </strong>
            </span>
            <ChevronRight size={15} className="dash-cash-arrow" aria-hidden="true" />
          </button>
          <div
            className="dash-cash-item"
            title="Unpaid monthly bills, team or freelancer balances and pending expenses"
          >
            <small>Still to pay</small>
            <strong title={money(cash.toPay)}>{compactMoney(cash.toPay)}</strong>
          </div>
          {cash.topCategory && totalOutcome > 0 ? (
            <button
              type="button"
              className="dash-cash-item dash-cash-tip"
              onClick={() => onSection('expenses')}
            >
              <small>Biggest running cost</small>
              <strong>
                {cash.topCategory}
                <em>{Math.round((cash.topValue / totalOutcome) * 100)}% of costs</em>
              </strong>
              <span className="dash-cash-cta">
                Cut costs <ChevronRight size={13} />
              </span>
            </button>
          ) : null}
        </div>
      </section>
      <section className="dash-row dash-row-main">
        <article className="dash-panel dash-collect">
          <header className="dash-panel-head">
            <div>
              <h2>Money to collect</h2>
              <p>Unpaid invoice balances</p>
            </div>
            <div className="dash-panel-tools">
              <Pagination
                compact
                page={safeCollectPage}
                pageCount={collectPages}
                onPageChange={setCollectPage}
                label="Unpaid invoice pages"
              />
              <button className="dash-link" onClick={() => onSection('invoices')}>
                Invoices <ArrowUpRight size={14} />
              </button>
            </div>
          </header>
          <div className="dash-collect-total">
            <strong title={money(outstandingTotal)}>{compactMoney(outstandingTotal)}</strong>
            <span>
              {collectList.length} unpaid {collectList.length === 1 ? 'invoice' : 'invoices'}
              {outstandingClientCount
                ? ` · ${outstandingClientCount} ${outstandingClientCount === 1 ? 'client' : 'clients'}`
                : ''}
            </span>
          </div>
          {outstandingTotal > 0 && (
            <>
              <div className="dash-split-bar" aria-hidden="true">
                <i className="overdue" style={{ width: `${overdueShare}%` }} />
                <i className="upcoming" style={{ width: `${100 - overdueShare}%` }} />
              </div>
              <dl className="dash-split-legend">
                <div>
                  <dt>
                    <i className="overdue" /> Overdue
                  </dt>
                  <dd title={money(overdueTotal)}>{compactMoney(overdueTotal)}</dd>
                </div>
                <div>
                  <dt>
                    <i className="upcoming" /> Not yet due
                  </dt>
                  <dd title={money(upcomingTotal)}>{compactMoney(upcomingTotal)}</dd>
                </div>
              </dl>
            </>
          )}
          {collectList.length ? (
            <ul className="dash-collect-list">
              {collectList
                .slice(
                  safeCollectPage * COLLECT_ROWS,
                  safeCollectPage * COLLECT_ROWS + COLLECT_ROWS,
                )
                .map(({ item, balance, overdue }) => (
                  <li key={item.id}>
                    <button onClick={() => onInvoiceView(item.id)}>
                      <span>
                        <strong>{item.number}</strong>
                        <small>
                          {(item.clientId && clientNames.get(item.clientId)) || 'Unknown client'}
                        </small>
                      </span>
                      <span className="dash-collect-amount">
                        <b title={money(balance)}>{compactMoney(balance)}</b>
                        <small className={overdue ? 'is-overdue' : 'is-upcoming'}>
                          {dueLabel(item.dueDate, overdue)}
                        </small>
                      </span>
                    </button>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="dash-empty">
              <ShieldCheck size={18} /> Every invoice is paid.
            </p>
          )}
        </article>
        <article className="dash-panel dash-projects">
          <header className="dash-panel-head">
            <div>
              <h2>Active projects</h2>
              <p>How much of each project is collected · {formatWorkspaceMonth(month)}</p>
            </div>
            <div className="dash-panel-tools">
              <Pagination
                compact
                page={safeProjectPage}
                pageCount={projectPages}
                onPageChange={setProjectPage}
                label="Active project pages"
              />
              <button className="dash-link" onClick={() => onSection('projects')}>
                View all <ArrowUpRight size={14} />
              </button>
            </div>
          </header>
          {activeProjects.length ? (
            <div className="dash-project-table" role="table" aria-label="Active projects">
              <div className="dash-project-head" role="row">
                <span role="columnheader">Project</span>
                <span role="columnheader">Value</span>
                <span role="columnheader">Collected</span>
                <span role="columnheader">To collect</span>
                <span role="columnheader">Status</span>
              </div>
              {activeProjects
                .slice(
                  safeProjectPage * PROJECT_ROWS,
                  safeProjectPage * PROJECT_ROWS + PROJECT_ROWS,
                )
                .map((row) => {
                  const rate = row.exchangeRate || 1;
                  const valueLkr = projectValueAfterDiscount(row) * rate;
                  const receivedLkr = row.receivedLkr ?? localValue(row.advance, rate);
                  const toCollectLkr = Math.max(0, valueLkr - receivedLkr);
                  const share = valueLkr
                    ? Math.min(100, Math.round((receivedLkr / valueLkr) * 100))
                    : 0;
                  return (
                    <button
                      key={row.id}
                      className="dash-project-row"
                      role="row"
                      onClick={() => onProjectView(row.id)}
                    >
                      <span role="cell" className="dash-project-name">
                        <strong>{row.project}</strong>
                        <small>{clientNames.get(row.clientId) ?? 'No client'}</small>
                      </span>
                      <span role="cell" className="dash-money">
                        <b title={money(valueLkr)}>
                          {compactCurrency(valueLkr / rate, row.currency)}
                        </b>
                        {row.currency !== 'LKR' && <small>{compactMoney(valueLkr)}</small>}
                      </span>
                      <span role="cell" className="dash-progress-cell">
                        <span className="dash-progress-text">
                          <b title={money(receivedLkr)}>
                            {compactCurrency(receivedLkr / rate, row.currency)}
                          </b>
                          <small>{share}%</small>
                        </span>
                        <span className="dash-progress" aria-hidden="true">
                          <i style={{ width: `${share}%` }} />
                        </span>
                      </span>
                      <span role="cell" className="dash-money">
                        <b
                          className={toCollectLkr ? 'is-due' : 'is-done'}
                          title={money(toCollectLkr)}
                        >
                          {toCollectLkr
                            ? compactCurrency(toCollectLkr / rate, row.currency)
                            : 'Done'}
                        </b>
                        {row.currency !== 'LKR' && toCollectLkr > 0 && (
                          <small>{compactMoney(toCollectLkr)}</small>
                        )}
                      </span>
                      <span role="cell">
                        <em className={`dash-status ${row.status.toLowerCase()}`}>{row.status}</em>
                      </span>
                    </button>
                  );
                })}
            </div>
          ) : (
            <p className="dash-empty">No active projects for this month.</p>
          )}
        </article>
      </section>
    </div>
  );
}

function projectDraftFromRow(row: LocalRow): ProjectDraft {
  const text = (value: number) => (value ? String(value) : '');
  return {
    project: row.project,
    clientId: row.clientId,
    phase: row.phase ?? '',
    note: row.note,
    currency: row.currency,
    exchangeRate: String(row.exchangeRate || 1),
    value: String(row.value ?? 0),
    discount: text(row.discount),
    advance: text(row.advance),
    advances: entryDraftsFrom(row.advances, row.advance, row.createdAt),
    workDue: text(row.workDue),
    workPaid: text(row.workPaid),
    costs: costDraftsFrom(row.costs, {
      value: row.value ?? 0,
      title: row.project,
      start: row.createdAt,
    }),
    recurring: row.recurring,
    startDate: row.createdAt,
    endDate: row.endDate ?? '',
  };
}

/** Edits a copy of the project; nothing changes until "Save changes". */
function ProjectEditDialog({
  row,
  clients,
  rates,
  suppliers,
  onSave,
  onClose,
}: {
  row: LocalRow;
  clients: LocalClient[];
  rates: Record<string, number>;
  suppliers: ReturnType<typeof knownSuppliers>;
  onSave: (values: ProjectValues) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(() => projectDraftFromRow(row));
  const advanceLkr = localValue(row.advance, row.exchangeRate);
  const received = row.receivedLkr ?? 0;
  return (
    <FormModal
      title="Edit project"
      subtitle={row.phase ? `${row.project} · ${row.phase}` : row.project}
      icon={<Pencil size={18} />}
      className="ps-modal"
      onClose={onClose}
    >
      <ProjectSheet
        mode="edit"
        draft={draft}
        setDraft={setDraft}
        clients={clients}
        currencies={currencies}
        rates={rates}
        defaultStartDate={row.createdAt}
        invoiceReceivedLkr={received > advanceLkr + 0.5 ? received : 0}
        suppliers={suppliers}
        onSubmit={onSave}
        onCancel={onClose}
      />
    </FormModal>
  );
}

function ProjectTable({
  rows,
  totals,
  emptyLabel,
  clients,
  rates,
  suppliers,
  onUpdate,
  onView,
  onInvoice,
  onDelete,
}: {
  rows: LocalRow[];
  totals: ReturnType<typeof summarizeProjectAmounts>;
  emptyLabel: string;
  clients: LocalClient[];
  rates: Record<string, number>;
  suppliers: ReturnType<typeof knownSuppliers>;
  onUpdate: (id: string, patch: Partial<LocalRow>) => void;
  onView: (id: string) => void;
  onInvoice: (row: LocalRow) => void;
  onDelete: (id: string) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = rows.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const editingRow = editingId ? rows.find((row) => row.id === editingId) : undefined;
  if (!rows.length)
    return (
      <div className="local-empty-table">
        <BriefcaseBusiness size={27} />
        <strong>{emptyLabel}</strong>
      </div>
    );
  return (
    <section className="local-project-ledger" aria-label="Project records">
      <div className="local-project-ledger-head" aria-hidden="true">
        <span>#</span>
        <span>Project</span>
        <span>Value</span>
        <span>Received</span>
        <span>To collect</span>
        <span>Status</span>
        <span>Actions</span>
      </div>
      <div className="local-project-records">
        {pageRows.map((row, index) => {
          const value = localValue(row.value, row.exchangeRate);
          const received = row.receivedLkr ?? localValue(row.advance, row.exchangeRate);
          const toCollect = projectToCollect(row);
          const netValueLkr = localValue(projectValueAfterDiscount(row), row.exchangeRate);
          const progress =
            row.status === 'Paid'
              ? 100
              : netValueLkr > 0
                ? Math.min(100, Math.max(0, Math.round((received / netValueLkr) * 100)))
                : 0;
          const client = clients.find((item) => item.id === row.clientId);
          const clientName = client ? clientLabel(client) : '';
          return (
            <article
              className="local-project-record is-clickable"
              key={row.id}
              onClick={(event) => {
                if ((event.target as HTMLElement).closest('button, select, input, a, label'))
                  return;
                onView(row.id);
              }}
            >
              <span className="local-project-number">
                {String(safePage * PAGE_SIZE + index + 1).padStart(2, '0')}
              </span>
              <div className="local-project-main">
                <strong>
                  {row.project}
                  {row.phase && <span className="project-phase-tag">{row.phase}</span>}
                </strong>
                <small className="local-project-meta">
                  <span title="Client">
                    <Building2 size={13} aria-hidden="true" />
                    {clientName || 'No client'}
                  </span>
                  <span title="Started">
                    <CalendarDays size={13} aria-hidden="true" />
                    {shortDate(row.createdAt)}
                  </span>
                  {row.recurring && (
                    <span className="is-recurring" title="Monthly recurring">
                      <Repeat size={13} aria-label="Monthly recurring" />
                    </span>
                  )}
                </small>
                <div
                  className="local-project-progress"
                  aria-label={`Project payment progress ${progress}%`}
                >
                  <span aria-hidden="true">
                    <i style={{ width: `${progress}%` }} />
                  </span>
                  <small>{progress}%</small>
                </div>
              </div>
              <div className="local-project-metrics">
                <div className="local-project-value">
                  <strong>{projectMoney(row.value, row.currency)}</strong>
                  {row.currency !== 'LKR' && <small>{projectMoney(value)}</small>}
                </div>
                <div className="local-project-value income">
                  <strong>{projectMoney(received / (row.exchangeRate || 1), row.currency)}</strong>
                  {row.currency !== 'LKR' && <small>{projectMoney(received)}</small>}
                </div>
                <div className={`local-project-value ${toCollect.lkr > 0 ? 'due' : 'profit'}`}>
                  <strong>
                    {toCollect.lkr > 0 ? projectMoney(toCollect.original, row.currency) : 'Done'}
                  </strong>
                  {row.currency !== 'LKR' && toCollect.lkr > 0 && (
                    <small>{projectMoney(toCollect.lkr)}</small>
                  )}
                </div>
              </div>
              <div className="local-project-status">
                <StatusSelect
                  aria-label="Payment status"
                  className="local-project-status-select"
                  tone={row.status.toLowerCase()}
                  value={row.manualStatus ?? 'automatic'}
                  displayLabel={row.status}
                  onChange={(event) =>
                    onUpdate(row.id, {
                      manualStatus:
                        event.target.value === 'automatic'
                          ? undefined
                          : (event.target.value as ProjectPaymentStatus),
                    })
                  }
                >
                  <option value="automatic">
                    {row.manualStatus ? 'Auto' : `Auto · ${row.status}`}
                  </option>
                  <option>Waiting</option>
                  <option>Partial</option>
                  <option>Paid</option>
                  <option>Overdue</option>
                </StatusSelect>
              </div>
              <div className="local-card-actions">
                <button
                  className="local-row-action neutral"
                  aria-label={`Edit ${row.project}`}
                  title="Edit project"
                  onClick={() => setEditingId(row.id)}
                >
                  <Pencil size={16} />
                  <span>Edit</span>
                </button>
                <button
                  className="local-row-action"
                  aria-label={`Create invoice for ${row.project}`}
                  title="Create invoice"
                  onClick={() => onInvoice(row)}
                >
                  <FilePlus2 size={16} />
                  <span>Invoice</span>
                </button>
                <button
                  className="local-delete"
                  aria-label={`Delete ${row.project}`}
                  onClick={() => onDelete(row.id)}
                >
                  <Trash2 size={16} />
                  <span>Delete</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {editingRow && (
        <ProjectEditDialog
          key={editingRow.id}
          row={editingRow}
          clients={clients}
          rates={rates}
          suppliers={suppliers}
          onSave={(values) => {
            onUpdate(editingRow.id, values);
            setEditingId(null);
          }}
          onClose={() => setEditingId(null)}
        />
      )}
      <Pagination
        page={safePage}
        pageCount={pageCount}
        onPageChange={setPage}
        label="Project pages"
      />
      <footer className="local-project-totals">
        <div>
          <span>Total value before discounts</span>
          <strong>{projectMoney(totals.value)}</strong>
        </div>
        <div className="positive">
          <span>Received</span>
          <strong>{projectMoney(totals.received)}</strong>
        </div>
        <div>
          <span>To collect</span>
          <strong>{projectMoney(totals.toCollect)}</strong>
        </div>
      </footer>
    </section>
  );
}

function ClientForm({
  draft,
  setDraft,
  onSubmit,
}: {
  draft: typeof emptyClient;
  setDraft: React.Dispatch<React.SetStateAction<typeof emptyClient>>;
  onSubmit: (event: React.FormEvent) => void;
}) {
  return (
    <form className="client-sheet" onSubmit={onSubmit}>
      <ClientFields
        values={draft}
        onChange={(field, value) => setDraft({ ...draft, [field]: value })}
        autoFocus
      />
      <footer className="client-sheet-actions">
        <button className="button button-primary" type="submit" disabled={!draft.name.trim()}>
          <Plus size={16} /> Add client
        </button>
      </footer>
    </form>
  );
}

type ClientFieldValues = Pick<
  LocalClient,
  'name' | 'company' | 'email' | 'phone' | 'country' | 'address' | 'followUpDate' | 'notes'
>;

/** The client fields, shared by the add form and the edit sheet so both stay identical. */
function ClientFields({
  values,
  onChange,
  autoFocus = false,
}: {
  values: ClientFieldValues;
  onChange: (field: keyof ClientFieldValues, value: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <div className="client-sheet-fields">
      <div className="client-sheet-group">
        <label>
          <span>Company / business</span>
          <input
            autoFocus={autoFocus}
            autoComplete="organization"
            value={values.company}
            onChange={(event) => onChange('company', event.target.value)}
            placeholder="Company name"
          />
        </label>
        <label>
          <span>Contact name *</span>
          <input
            required
            autoComplete="name"
            value={values.name}
            onChange={(event) => onChange('name', event.target.value)}
            placeholder="Full name"
          />
        </label>
      </div>
      <div className="client-sheet-group">
        <label>
          <span>Email</span>
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            value={values.email}
            onChange={(event) => onChange('email', event.target.value)}
            placeholder="client@example.com"
          />
        </label>
        <label>
          <span>Phone</span>
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={values.phone}
            onChange={(event) => onChange('phone', event.target.value)}
            placeholder="+94 77 000 0000"
          />
        </label>
      </div>
      <div className="client-sheet-group">
        <label>
          <span>Country</span>
          <select
            autoComplete="country-name"
            value={values.country}
            onChange={(event) => onChange('country', event.target.value)}
          >
            {countries.map((country) => (
              <option key={country} value={country}>
                {countryFlags[country]} {country}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Next follow-up</span>
          <input
            type="date"
            value={values.followUpDate ?? ''}
            onChange={(event) => onChange('followUpDate', event.target.value)}
          />
        </label>
      </div>
      <label className="client-sheet-wide">
        <span>Billing address</span>
        <textarea
          rows={2}
          autoComplete="street-address"
          value={values.address ?? ''}
          onChange={(event) => onChange('address', event.target.value)}
          placeholder="Street, city — shown on invoices"
        />
      </label>
      <label className="client-sheet-wide">
        <span>Note</span>
        <textarea
          rows={2}
          value={values.notes ?? ''}
          onChange={(event) => onChange('notes', event.target.value)}
          placeholder="Next step or useful context"
        />
      </label>
    </div>
  );
}

function ClientList({
  clients,
  rows,
  office,
  onAdd,
  onUpdate,
  onRemove,
}: {
  clients: LocalClient[];
  rows: LocalRow[];
  office: OfficeOverview;
  onAdd: () => void;
  onUpdate: (id: string, patch: Partial<LocalClient>) => void;
  onRemove: (id: string) => void;
}) {
  const [editingId, setEditingId] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [page, setPage] = useState(0);
  const [clientQuery, setClientQuery] = useState('');
  const [removingId, setRemovingId] = useState('');
  const [copied, setCopied] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'due' | 'paid' | 'follow' | 'none'>(
    'all',
  );
  const [countryFilter, setCountryFilter] = useState('');
  const [sort, setSort] = useState<{ key: 'name' | 'value' | 'due' | 'follow'; dir: 1 | -1 }>({
    key: 'name',
    dir: 1,
  });
  const todayKey = today();
  const clientStats = new Map(
    clients.map((client) => {
      const clientRows = rows.filter((row) => row.clientId === client.id);
      return [
        client.id,
        {
          projects: clientRows.length,
          value: clientRows.reduce(
            (sum, row) => sum + localValue(projectValueAfterDiscount(row), row.exchangeRate),
            0,
          ),
          toCollect: clientRows.reduce((sum, row) => sum + projectToCollect(row).lkr, 0),
        },
      ];
    }),
  );
  const normalizedQuery = clientQuery.trim().toLowerCase();
  const countries = [
    ...new Set(clients.map((client) => client.country).filter(Boolean)),
  ].toSorted();
  const statsOf = (id: string) => clientStats.get(id) ?? { projects: 0, value: 0, toCollect: 0 };
  const titleOf = (client: LocalClient) => client.company.trim() || client.name;
  const visibleClients = clients
    .filter(
      (client) =>
        !normalizedQuery ||
        [client.company, client.name, client.email, client.phone, client.country]
          .join(' ')
          .toLowerCase()
          .includes(normalizedQuery),
    )
    .filter((client) => !countryFilter || client.country === countryFilter)
    .filter((client) => {
      const stats = statsOf(client.id);
      if (statusFilter === 'due') return stats.toCollect > 0;
      if (statusFilter === 'paid') return stats.projects > 0 && stats.toCollect <= 0;
      if (statusFilter === 'none') return stats.projects === 0;
      if (statusFilter === 'follow') return !!client.followUpDate;
      return true;
    })
    .toSorted((left, right) => {
      const a = statsOf(left.id);
      const b = statsOf(right.id);
      const byName = titleOf(left).localeCompare(titleOf(right));
      if (sort.key === 'value') return (a.value - b.value) * sort.dir || byName;
      if (sort.key === 'due') return (a.toCollect - b.toCollect) * sort.dir || byName;
      if (sort.key === 'follow') {
        // Clients without a follow-up date always go last.
        const left_ = left.followUpDate || '';
        const right_ = right.followUpDate || '';
        if (!left_ || !right_) return (left_ ? -1 : right_ ? 1 : 0) || byName;
        return left_.localeCompare(right_) * sort.dir || byName;
      }
      return byName * sort.dir;
    });
  const filtered = !!(normalizedQuery || countryFilter || statusFilter !== 'all');
  const sortButton = (key: typeof sort.key, label: string) => (
    <button
      type="button"
      className={sort.key === key ? 'active' : ''}
      aria-label={`Sort by ${label.toLowerCase()}`}
      onClick={() => {
        setSort((current) => ({
          key,
          dir:
            current.key === key
              ? current.dir === 1
                ? -1
                : 1
              : key === 'name' || key === 'follow'
                ? 1
                : -1,
        }));
        setPage(0);
      }}
    >
      {label}
      {sort.key === key && sort.dir === -1 ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
    </button>
  );
  const pageCount = Math.max(1, Math.ceil(visibleClients.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageClients = visibleClients.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const totalValue = [...clientStats.values()].reduce((sum, item) => sum + item.value, 0);
  const totalToCollect = [...clientStats.values()].reduce((sum, item) => sum + item.toCollect, 0);
  const followUpsDue = clients.filter(
    (client) => client.followUpDate && client.followUpDate <= todayKey,
  ).length;
  const [workspaceTab, setWorkspaceTab] = useState<'overview' | 'billing' | 'activity'>('overview');
  const selected = clients.find((client) => client.id === selectedId);
  useEffect(() => {
    if (!selectedId) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedId('');
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [selectedId]);
  const selectedRows = rows.filter((row) => row.clientId === selectedId);
  const selectedDocuments = office.documents.filter((item) => item.clientId === selectedId);
  const selectedInvoiceIds = new Set(selectedDocuments.map((item) => item.id));
  const selectedPayments = office.payments.filter(
    (item) => item.invoiceId && selectedInvoiceIds.has(item.invoiceId),
  );
  const selectedBilled = selectedDocuments
    .filter((item) => item.kind === 'Invoice')
    .reduce((sum, item) => sum + localValue(item.amount, item.exchangeRate), 0);
  const selectedReceived =
    selectedPayments
      .filter((item) => item.status === 'Paid')
      .reduce((sum, item) => sum + localValue(item.amount, item.exchangeRate), 0) +
    selectedDocuments
      .filter(
        (document) =>
          document.kind === 'Invoice' &&
          document.status === 'Paid' &&
          !selectedPayments.some((payment) => payment.invoiceId === document.id),
      )
      .reduce((sum, document) => sum + localValue(document.amount, document.exchangeRate), 0);
  if (!clients.length)
    return (
      <section className="local-empty-clients">
        <div>
          <Users size={28} />
        </div>
        <h2>No clients yet</h2>
        <p>Add your first client, then link them to projects.</p>
        <button className="button button-primary" onClick={onAdd}>
          <UserPlus size={16} /> Add first client
        </button>
      </section>
    );
  return (
    <>
      <section className="office-metrics client-metrics" aria-label="Client totals">
        <article className="office-metric">
          <span>Clients</span>
          <strong>{clients.length}</strong>
        </article>
        <article className="office-metric">
          <span>Project value</span>
          <strong title={money(totalValue)}>{compactMoney(totalValue)}</strong>
        </article>
        <article className="office-metric amber">
          <span>To collect</span>
          <strong className="client-due" title={money(totalToCollect)}>
            {compactMoney(totalToCollect)}
          </strong>
        </article>
        <article className="office-metric">
          <span>Follow-ups due</span>
          <strong className={followUpsDue ? 'client-due' : ''}>{followUpsDue}</strong>
        </article>
      </section>
      <section className="client-directory" aria-label="Client list">
        <div className="client-directory-toolbar">
          <div className="client-directory-total">
            <small>{filtered ? 'Showing' : 'Total results'}</small>
            <strong>
              {visibleClients.length} {visibleClients.length === 1 ? 'client' : 'clients'}
              {filtered ? <em> of {clients.length}</em> : null}
            </strong>
          </div>
          <div className="client-directory-filters">
            <label className="client-filter">
              <select
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value as typeof statusFilter);
                  setPage(0);
                }}
                aria-label="Filter by payment status"
              >
                <option value="all">All status</option>
                <option value="due">To collect</option>
                <option value="paid">Paid up</option>
                <option value="follow">Has follow-up</option>
                <option value="none">No projects</option>
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </label>
            {countries.length > 1 && (
              <label className="client-filter">
                <select
                  value={countryFilter}
                  onChange={(event) => {
                    setCountryFilter(event.target.value);
                    setPage(0);
                  }}
                  aria-label="Filter by country"
                >
                  <option value="">All countries</option>
                  {countries.map((country) => (
                    <option key={country} value={country}>
                      {country}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} aria-hidden="true" />
              </label>
            )}
            <label className="client-directory-search">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={clientQuery}
                onChange={(event) => {
                  setClientQuery(event.target.value);
                  setPage(0);
                }}
                placeholder="Search"
                aria-label="Search clients by name, email, phone or country"
              />
            </label>
          </div>
        </div>
        <div className="client-directory-head">
          {sortButton('name', 'Client')}
          <span>Contact</span>
          <span>Projects</span>
          {sortButton('value', 'Project value')}
          {sortButton('due', 'To collect')}
          {sortButton('follow', 'Follow-up')}
          <span>Actions</span>
        </div>
        {pageClients.length ? (
          pageClients.map((client) => {
            const stats = clientStats.get(client.id) ?? { projects: 0, value: 0, toCollect: 0 };
            const title = client.company.trim() || client.name;
            const followUpDue = !!client.followUpDate && client.followUpDate <= todayKey;
            const openClient = () => {
              setSelectedId(client.id);
              setEditingId('');
              setWorkspaceTab('overview');
            };
            return (
              <article className="client-directory-row" key={client.id}>
                <button className="client-directory-main" onClick={openClient}>
                  <span
                    className={`client-directory-avatar tone-${(title.charCodeAt(0) + title.length) % 6}`}
                    aria-hidden="true"
                  >
                    {title.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="client-directory-name">
                    <strong>{title}</strong>
                    <small>
                      {countryFlags[client.country] ?? '🌐'} {client.country || 'Country not set'}
                    </small>
                  </span>
                </button>
                <span className="client-directory-contact" data-label="Contact">
                  <b>{client.company.trim() ? client.name : client.email || '—'}</b>
                  <small>
                    {(client.company.trim() ? client.email : '') || client.phone || 'No email'}
                  </small>
                </span>
                <span className="client-directory-num" data-label="Projects">
                  {stats.projects}
                </span>
                <span className="client-directory-num" data-label="Project value">
                  <b className="client-chip" title={money(stats.value)}>
                    {compactMoney(stats.value)}
                  </b>
                </span>
                <span className="client-directory-num" data-label="To collect">
                  <b
                    className={`client-badge ${stats.toCollect ? 'is-due' : stats.projects ? 'is-paid' : 'is-none'}`}
                    title={money(stats.toCollect)}
                  >
                    {stats.toCollect
                      ? compactMoney(stats.toCollect)
                      : stats.projects
                        ? 'Paid up'
                        : 'No projects'}
                  </b>
                </span>
                <span className="client-directory-follow" data-label="Follow-up">
                  {client.followUpDate ? (
                    <em className={`client-follow ${followUpDue ? 'is-due' : 'is-set'}`}>
                      <i aria-hidden="true" />
                      {followUpDue ? 'Due ' : ''}
                      {shortDate(client.followUpDate, false)}
                    </em>
                  ) : (
                    <small>Not set</small>
                  )}
                </span>
                <span className="client-directory-actions">
                  <button aria-label={`View ${client.name}`} title="View" onClick={openClient}>
                    <Eye size={16} />
                  </button>
                  <button
                    aria-label={`Edit ${client.name}`}
                    title="Edit"
                    onClick={() => {
                      setSelectedId(client.id);
                      setEditingId(client.id);
                      setWorkspaceTab('overview');
                    }}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    className="danger"
                    aria-label={`Remove ${client.name}`}
                    title="Remove"
                    onClick={() => setRemovingId(client.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </span>
              </article>
            );
          })
        ) : (
          <p className="client-directory-empty">
            No clients match these filters.{' '}
            <button
              type="button"
              onClick={() => {
                setClientQuery('');
                setStatusFilter('all');
                setCountryFilter('');
              }}
            >
              Clear filters
            </button>
          </p>
        )}
      </section>
      {(() => {
        const removing = clients.find((client) => client.id === removingId);
        if (!removing) return null;
        const linked = clientStats.get(removing.id)?.projects ?? 0;
        return (
          <ConfirmDialog
            title={`Delete ${removing.company.trim() || removing.name}?`}
            description={
              linked
                ? `This removes the client. Their ${linked} ${linked === 1 ? 'project stays' : 'projects stay'} in Projects but will show “No client”. This can't be undone.`
                : "This removes the client and their contact details. This can't be undone."
            }
            confirmLabel="Delete client"
            onCancel={() => setRemovingId('')}
            onConfirm={() => {
              onRemove(removing.id);
              setRemovingId('');
              if (selectedId === removing.id) setSelectedId('');
            }}
          />
        );
      })()}
      <Pagination
        page={safePage}
        pageCount={pageCount}
        onPageChange={setPage}
        label="Client pages"
      />
      {selected && (
        <div
          className="local-modal-layer"
          role="presentation"
          onMouseDown={() => setSelectedId('')}
        >
          <section
            className="local-modal local-client-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="client-detail-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header className="client-detail-head">
              <div>
                <span
                  className={`client-directory-avatar client-detail-avatar tone-${(titleOf(selected).charCodeAt(0) + titleOf(selected).length) % 6}`}
                  aria-hidden="true"
                >
                  {titleOf(selected).slice(0, 2).toUpperCase()}
                </span>
                <div>
                  <h2 id="client-detail-title">{titleOf(selected)}</h2>
                  <p>
                    {selected.company.trim() ? `${selected.name} · ` : ''}
                    {countryFlags[selected.country] ?? '🌐'} {selected.country || 'Country not set'}
                  </p>
                </div>
              </div>
              <button aria-label="Close client details" onClick={() => setSelectedId('')}>
                <X size={19} />
              </button>
            </header>
            {editingId !== selected.id && (
              <div className="client-quick-actions">
                <a
                  className={selected.email ? '' : 'is-disabled'}
                  href={selected.email ? `mailto:${selected.email}` : undefined}
                  aria-disabled={!selected.email}
                >
                  <Mail size={15} /> Email
                </a>
                <a
                  className={selected.phone ? '' : 'is-disabled'}
                  href={selected.phone ? `tel:${selected.phone.replace(/[^\d+]/g, '')}` : undefined}
                  aria-disabled={!selected.phone}
                >
                  <Phone size={15} /> Call
                </a>
                <a
                  className={selected.phone ? '' : 'is-disabled'}
                  href={
                    selected.phone
                      ? `https://wa.me/${selected.phone.replace(/\D/g, '')}`
                      : undefined
                  }
                  target="_blank"
                  rel="noreferrer"
                  aria-disabled={!selected.phone}
                >
                  <MessageCircle size={15} /> WhatsApp
                </a>
                <button
                  type="button"
                  disabled={!selected.email}
                  onClick={() => {
                    void navigator.clipboard?.writeText(selected.email);
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1500);
                  }}
                >
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  {copied ? 'Copied' : 'Copy email'}
                </button>
              </div>
            )}
            {editingId === selected.id ? (
              <div className="client-sheet">
                <ClientFields
                  values={selected}
                  onChange={(field, value) => onUpdate(selected.id, { [field]: value })}
                />
                <footer className="client-sheet-actions">
                  <small>Changes save as you type.</small>
                  <button
                    className="button button-primary"
                    type="button"
                    disabled={!selected.name.trim()}
                    onClick={() => setEditingId('')}
                  >
                    <Check size={16} /> Done
                  </button>
                </footer>
              </div>
            ) : (
              <div className="local-client-profile">
                {(() => {
                  const stats = statsOf(selected.id);
                  const collected = Math.max(0, stats.value - stats.toCollect);
                  const share = stats.value
                    ? Math.min(100, Math.round((collected / stats.value) * 100))
                    : 0;
                  return (
                    <div className="client-workspace-summary">
                      <span>
                        <small>Project value</small>
                        <strong title={money(stats.value)}>{compactMoney(stats.value)}</strong>
                        <em>
                          {selectedRows.length} project{selectedRows.length === 1 ? '' : 's'}
                        </em>
                      </span>
                      <span>
                        <small>Collected</small>
                        <strong title={money(collected)}>{compactMoney(collected)}</strong>
                        <i className="client-meter" aria-hidden="true">
                          <b style={{ width: `${share}%` }} />
                        </i>
                        <em className={share ? 'client-delta' : ''}>{share}% collected</em>
                      </span>
                      <span>
                        <small>To collect</small>
                        <strong
                          className={stats.toCollect ? 'client-due' : 'client-clear'}
                          title={money(stats.toCollect)}
                        >
                          {compactMoney(stats.toCollect)}
                        </strong>
                        <em>{stats.toCollect ? 'Still open' : 'All paid'}</em>
                      </span>
                      <span>
                        <small>Invoiced</small>
                        <strong title={money(selectedBilled)}>
                          {compactMoney(selectedBilled)}
                        </strong>
                        <em>
                          {selectedDocuments.filter((item) => item.kind === 'Invoice').length}{' '}
                          invoices · {compactMoney(selectedReceived)} paid
                        </em>
                      </span>
                    </div>
                  );
                })()}
                <div className="client-workspace-tabs" role="tablist">
                  {(['overview', 'billing', 'activity'] as const).map((tab) => (
                    <button
                      key={tab}
                      role="tab"
                      aria-selected={workspaceTab === tab}
                      className={workspaceTab === tab ? 'active' : ''}
                      onClick={() => setWorkspaceTab(tab)}
                    >
                      {tab[0].toUpperCase() + tab.slice(1)}
                    </button>
                  ))}
                </div>
                {workspaceTab === 'overview' && (
                  <>
                    <div className="local-client-profile-facts">
                      <span>
                        <small>Contact</small>
                        <strong>{selected.name}</strong>
                      </span>
                      <span>
                        <small>Country</small>
                        <strong>
                          {countryFlags[selected.country] ?? '🌐'} {selected.country || 'Not set'}
                        </strong>
                      </span>
                      <span>
                        <small>Email</small>
                        <strong>{selected.email || 'Not added'}</strong>
                      </span>
                      <span>
                        <small>Phone</small>
                        <strong>{selected.phone || 'Not added'}</strong>
                      </span>
                      <span>
                        <small>Billing address</small>
                        <strong>{selected.address || 'Not added'}</strong>
                      </span>
                      <span>
                        <small>Next follow-up</small>
                        <strong>
                          {selected.followUpDate
                            ? shortDate(selected.followUpDate)
                            : 'Not scheduled'}
                        </strong>
                      </span>
                    </div>
                    {selected.notes ? (
                      <div className="local-client-follow-up-note">
                        <small>Client note</small>
                        <p>{selected.notes}</p>
                      </div>
                    ) : null}
                    <div className="local-client-profile-projects">
                      <div>
                        <strong>Projects</strong>
                        <small>{selectedRows.length} connected</small>
                      </div>
                      {selectedRows.length ? (
                        selectedRows.map((row) => {
                          const value = localValue(
                            projectValueAfterDiscount(row),
                            row.exchangeRate,
                          );
                          const open = projectToCollect(row).lkr;
                          const share = value
                            ? Math.min(100, Math.round(((value - open) / value) * 100))
                            : 0;
                          return (
                            <button key={row.id}>
                              <span>
                                <b>{row.project}</b>
                                <small>
                                  <em
                                    className={`client-project-status is-${row.status.toLowerCase().replace(/\s+/g, '-')}`}
                                  >
                                    {row.status}
                                  </em>
                                  {share}% collected
                                </small>
                                <i className="client-meter" aria-hidden="true">
                                  <b style={{ width: `${share}%` }} />
                                </i>
                              </span>
                              <strong>
                                {compactCurrency(row.value, row.currency)}
                                <small>
                                  {compactMoney(localValue(row.value, row.exchangeRate))}
                                </small>
                              </strong>
                            </button>
                          );
                        })
                      ) : (
                        <p>No projects connected.</p>
                      )}
                    </div>
                  </>
                )}
                {workspaceTab === 'billing' && (
                  <div className="client-workspace-ledger">
                    {selectedDocuments.length ? (
                      selectedDocuments.map((document) => {
                        const received = selectedPayments
                          .filter(
                            (payment) =>
                              payment.invoiceId === document.id && payment.status === 'Paid',
                          )
                          .reduce((sum, payment) => sum + payment.amount, 0);
                        return (
                          <article key={document.id}>
                            <div>
                              <strong>{document.number}</strong>
                              <small>
                                {document.kind} · {shortDate(document.dueDate)}
                              </small>
                            </div>
                            <span>
                              <b>{formatMoney(document.amount, document.currency)}</b>
                              <small>
                                {received > 0
                                  ? `${formatMoney(received, document.currency)} received`
                                  : document.status}
                              </small>
                            </span>
                          </article>
                        );
                      })
                    ) : (
                      <p>No invoices or quotations connected.</p>
                    )}
                  </div>
                )}
                {workspaceTab === 'activity' && (
                  <div className="client-workspace-timeline">
                    {[
                      ...selectedPayments.map((payment) => ({
                        id: payment.id,
                        date: payment.date,
                        title: payment.receiptNumber || 'Payment received',
                        detail: `${formatMoney(payment.amount, payment.currency)}`,
                      })),
                      ...selectedDocuments.map((document) => ({
                        id: document.id,
                        date: document.dueDate,
                        title: `${document.kind} ${document.number}`,
                        detail: document.status,
                      })),
                      ...selectedRows.map((row) => ({
                        id: row.id,
                        date: row.createdAt,
                        title: row.project,
                        detail: 'Project created',
                      })),
                    ]
                      .toSorted((left, right) => right.date.localeCompare(left.date))
                      .map((item) => (
                        <article key={`${item.id}-${item.title}`}>
                          <i />
                          <div>
                            <strong>{item.title}</strong>
                            <small>
                              {item.detail} · {shortDate(item.date)}
                            </small>
                          </div>
                        </article>
                      ))}
                    {!selectedRows.length &&
                    !selectedDocuments.length &&
                    !selectedPayments.length ? (
                      <p>No activity yet.</p>
                    ) : null}
                  </div>
                )}
                <footer className="client-detail-foot">
                  <button
                    type="button"
                    className="button button-outline"
                    onClick={() => setSelectedId('')}
                  >
                    Close
                  </button>
                  <button
                    className="button button-primary"
                    onClick={() => setEditingId(selected.id)}
                  >
                    <Pencil size={16} /> Edit client
                  </button>
                </footer>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
