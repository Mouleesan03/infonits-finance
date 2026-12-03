'use client';

import {
  Fragment,
  lazy,
  startTransition,
  Suspense,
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
  Archive,
  BriefcaseBusiness,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Check,
  CircleDollarSign,
  Clock3,
  CreditCard,
  DatabaseBackup,
  Eye,
  FileCheck2,
  FilePlus2,
  FileText,
  Globe2,
  Download,
  LayoutDashboard,
  ListTodo,
  RadioTower,
  LogOut,
  Menu,
  MessagesSquare,
  Pencil,
  PieChart,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Repeat2,
  Settings2,
  ShieldCheck,
  Trash2,
  UserPlus,
  UserCircle2,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import type { OfficeSection } from './local-office-modules';
import { lastCloudSyncKey, LocalCloudSync } from './local-cloud-sync';
import { browserClient } from '@/lib/supabase/browser';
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
import { FormModal } from './ui/form-modal';
import { DescriptionAssistant } from './ui/description-assistant';
import { formatWorkspaceMonth, workspaceToday as today } from '@/lib/workspace-date';
import {
  formatCompactMoney,
  formatCompactNumber,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  formatShortDate,
} from '@/lib/format';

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
};
type LocalExpense = {
  id: string;
  description: string;
  category: string;
  amount: number;
  currency: string;
  exchangeRate: number;
  date: string;
};
type FxRate = { date: string; base: string; quote: string; rate: number };
type OfficeOverview = {
  documents: Array<{
    id: string;
    kind: 'Invoice' | 'Quotation';
    number: string;
    projectId: string;
    clientId?: string;
    issueDate?: string;
    serviceMonth?: string;
    dueDate: string;
    status: string;
    statusOverride?: ReturnType<typeof invoiceStatusOverride>;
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
    frequency: 'Monthly' | 'Quarterly' | 'Yearly';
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
  'team',
  'posts',
  'payments',
  'expenses',
  'reports',
  'renewals',
  'documents',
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
const emptyProject = {
  project: '',
  clientId: '',
  value: '',
  discount: '',
  advance: '',
  currency: 'LKR',
  note: '',
  recurring: false,
};
const projectTemplates = [
  {
    id: 'website',
    label: 'New website',
    project: 'Website Design & Development',
    note: 'Discovery, UI design, responsive WordPress development, testing and launch support.',
    recurring: false,
  },
  {
    id: 'maintenance',
    label: 'Website care',
    project: 'Website Maintenance & Support',
    note: 'Monthly WordPress updates, backups, uptime checks, security review and content support.',
    recurring: true,
  },
  {
    id: 'social',
    label: 'Social media',
    project: 'Social Media Marketing',
    note: 'Monthly content planning, design, publishing coordination and performance reporting.',
    recurring: true,
  },
] as const;
const emptyExpense = {
  description: '',
  category: 'Office',
  amount: '',
  currency: 'LKR',
  date: today(),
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
};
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
  kind: 'invoice' | 'renewal' | 'event' | 'task' | 'client';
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
  const [projectDraft, setProjectDraft] = useState(emptyProject);
  const [clientDraft, setClientDraft] = useState(emptyClient);
  const [expenseDraft, setExpenseDraft] = useState(emptyExpense);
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
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [officeFormRequest, setOfficeFormRequest] = useState<OfficeSection | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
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
  const [profileOpen, setProfileOpen] = useState(false);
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
        expenses: parsed?.expenses ?? [],
        fxRates: parsed?.fxRates ?? { LKR: 1 },
        fxDate: parsed?.fxDate ?? '',
        preferences: { ...defaultPreferences, ...parsed?.preferences },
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
      const next = new Date(`${runDate}T00:00:00Z`);
      if (schedule.frequency === 'Yearly') next.setUTCFullYear(next.getUTCFullYear() + 1);
      else next.setUTCMonth(next.getUTCMonth() + (schedule.frequency === 'Quarterly' ? 3 : 1));
      let nextRun = next.toISOString().slice(0, 10);
      while (nextRun <= today()) {
        const later = new Date(`${nextRun}T00:00:00Z`);
        if (schedule.frequency === 'Yearly') later.setUTCFullYear(later.getUTCFullYear() + 1);
        else later.setUTCMonth(later.getUTCMonth() + (schedule.frequency === 'Quarterly' ? 3 : 1));
        nextRun = later.toISOString().slice(0, 10);
      }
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
      if (invoice.kind !== 'Invoice' || !invoice.projectId) continue;
      const linked = linkedPayments.get(invoice.id) ?? [];
      const invoiceMonth = (invoice.issueDate || invoice.dueDate).slice(0, 7);
      const received = linked.length
        ? linked.reduce((sum, payment) => sum + localValue(payment.amount, payment.exchangeRate), 0)
        : invoice.status === 'Paid'
          ? localValue(invoiceTotal(invoice), invoice.exchangeRate)
          : 0;
      if (!received) continue;
      const receipts = values.get(invoice.projectId) ?? {
        total: 0,
        lastReceiptMonth: '',
        byServiceMonth: new Map<string, number>(),
      };
      receipts.total += received;
      const latestDate = linked.reduce(
        (latest, payment) => (payment.date > latest ? payment.date : latest),
        '',
      );
      const receiptMonth = latestDate.slice(0, 7) || invoiceMonth;
      if (receiptMonth > receipts.lastReceiptMonth) receipts.lastReceiptMonth = receiptMonth;
      const serviceMonth = invoice.serviceMonth || invoiceMonth;
      receipts.byServiceMonth.set(
        serviceMonth,
        (receipts.byServiceMonth.get(serviceMonth) ?? 0) + received,
      );
      values.set(invoice.projectId, receipts);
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
        const receivedLkr = Math.max(recordedReceived, invoiceReceived ?? 0);
        const manualStatus =
          row.recurring && row.manualStatusMonth && row.manualStatusMonth !== month
            ? undefined
            : row.manualStatus;
        const status = resolveProjectPaymentStatus(row.status, manualStatus, receivedLkr, value);
        return {
          ...row,
          manualStatus,
          receivedLkr,
          status,
          completedMonth: projectCompletionMonth({ ...row, status }, receipts?.lastReceiptMonth),
        };
      }),
    [month, paidInvoiceTotals, rows],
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
          [row.project, projectClientNames.get(row.clientId), row.status, row.currency]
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

  const activeProjectTotals = useMemo(
    () => summarizeProjectAmounts(activeProjects),
    [activeProjects],
  );
  const totals = useMemo(() => {
    const projects = summarizeProjectAmounts(monthRows);
    const expenseTotal = expenses
      .filter((expense) => expense.date.slice(0, 7) === month)
      .reduce((sum, expense) => sum + localValue(expense.amount, expense.exchangeRate), 0);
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
    return sortNotifications([...invoiceItems, ...renewalItems, ...eventItems]).slice(0, 20);
  }, [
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
    if (next === 'projects' && section !== 'projects') {
      setProjectTab('active');
      setProjectQuery('');
    }
    // A transition keeps the current page on screen until the next page's code is
    // ready, instead of flashing the "Opening module…" placeholder.
    startTransition(() => setSection(next));
    setMenuOpen(false);
    setNotificationsOpen(false);
    setProfileOpen(false);
  }

  function rateFor(currency: string) {
    return currency === 'LKR' ? 1 : (fxRates[currency] ?? 1);
  }

  function addProject(event: React.FormEvent) {
    event.preventDefault();
    const project = projectDraft.project.trim();
    const value = Number(projectDraft.value);
    const discount = Number(projectDraft.discount || 0);
    const advance = Number(projectDraft.advance || 0);
    if (
      !project ||
      !Number.isFinite(value) ||
      value < 0 ||
      !Number.isFinite(discount) ||
      discount < 0 ||
      !Number.isFinite(advance) ||
      advance < 0
    )
      return;
    setRows((current) => [
      {
        id: crypto.randomUUID(),
        project,
        clientId: projectDraft.clientId,
        value,
        currency: projectDraft.currency,
        exchangeRate: rateFor(projectDraft.currency),
        note: projectDraft.note.trim(),
        discount,
        advance,
        workDue: 0,
        workPaid: 0,
        status: 'Waiting',
        createdAt: today(),
        startMonth: month,
        recurring: projectDraft.recurring,
      },
      ...current,
    ]);
    setProjectDraft(emptyProject);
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

  function addClient(event: React.FormEvent) {
    event.preventDefault();
    const name = clientDraft.name.trim();
    if (!name) return;
    setClients((current) => [...current, { id: crypto.randomUUID(), ...clientDraft, name }]);
    setClientDraft(emptyClient);
    setClientFormOpen(false);
  }

  function addExpense(event: React.FormEvent) {
    event.preventDefault();
    const description = expenseDraft.description.trim();
    const amount = Number(expenseDraft.amount);
    if (!description || !Number.isFinite(amount) || amount < 0) return;
    setExpenses((current) => [
      {
        id: crypto.randomUUID(),
        description,
        category: expenseDraft.category,
        amount,
        currency: expenseDraft.currency,
        exchangeRate: rateFor(expenseDraft.currency),
        date: expenseDraft.date,
      },
      ...current,
    ]);
    setExpenseDraft(emptyExpense);
    setExpenseFormOpen(false);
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

  function createInvoice(row: LocalRow) {
    localStorage.setItem(
      'infonits-invoice-draft',
      JSON.stringify({
        clientId: row.clientId,
        projectId: row.id,
        amount: String(row.value),
        currency: row.currency,
        description: row.note,
        discount: String(row.discount),
        advance: String(row.recurring ? 0 : row.advance),
        serviceMonth: row.recurring ? month : '',
        notes: preferences.showPaymentTerms ? preferences.paymentTerms : '',
        includeBankDetails: preferences.invoiceBankDefault,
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

  async function logOut() {
    const { error } = await browserClient().auth.signOut({ scope: 'local' });
    if (error) {
      window.alert('Unable to log out right now. Please try again.');
      return;
    }
    window.location.assign('/login');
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
    <div className="local-app finance-workspace">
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
            className="local-sidebar-close"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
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
              <b>{notifications.length}</b>
            </button>
            <button
              className={section === 'calendar' ? 'active' : ''}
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
              className={section === 'leads' ? 'active' : ''}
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
              className={section === 'quotations' ? 'active' : ''}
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
              className={section === 'team' ? 'active' : ''}
              onClick={() => changeSection('team')}
            >
              <UsersRound size={19} />
              <span>Team</span>
            </button>
            <button
              className={section === 'posts' ? 'active' : ''}
              onClick={() => changeSection('posts')}
            >
              <MessagesSquare size={19} />
              <span>Post tracker</span>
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
              <b>{expenses.length}</b>
            </button>
            <button
              className={section === 'reports' ? 'active' : ''}
              onClick={() => changeSection('reports')}
            >
              <PieChart size={19} />
              <span>Reports</span>
            </button>
          </SidebarGroup>
          <SidebarGroup label="Admin">
            <button
              className={section === 'renewals' ? 'active' : ''}
              onClick={() => changeSection('renewals')}
            >
              <Globe2 size={19} />
              <span>Website care</span>
            </button>
            <button
              className={section === 'documents' ? 'active' : ''}
              onClick={() => changeSection('documents')}
            >
              <FileText size={19} />
              <span>Documents</span>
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
          <span>Infonits Finance</span>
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
            <div className="local-profile-wrap">
              <button
                type="button"
                className="local-profile-button"
                aria-label="Open profile settings"
                aria-expanded={profileOpen}
                onClick={() => setProfileOpen((open) => !open)}
              >
                <UserCircle2 size={19} />
              </button>
              {profileOpen && (
                <section className="local-profile-menu" aria-label="Profile menu">
                  <strong>{preferences.businessName || 'Workspace'}</strong>
                  <small>Workspace administrator</small>
                  <button type="button" onClick={() => changeSection('settings')}>
                    <Settings2 size={15} /> Profile & settings
                  </button>
                  <button type="button" className="logout" onClick={() => void logOut()}>
                    <LogOut size={15} /> Log out
                  </button>
                </section>
              )}
            </div>
          </div>
        </header>

        <main className="local-main">
          <Suspense fallback={<WorkspaceModuleLoading />}>
            {section === 'dashboard' && (
              <Dashboard
                totals={totals}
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
              />
            )}

            {section === 'attention' && (
              <AttentionCenter
                office={officeOverview}
                clients={clients}
                preferences={preferences}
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
                    className="local-project-modal"
                    onClose={() => setProjectFormOpen(false)}
                  >
                    <ProjectForm
                      draft={projectDraft}
                      setDraft={setProjectDraft}
                      clients={clients}
                      rates={fxRates}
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
                    onInvoice={createInvoice}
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
                  subtitle="Track operating costs separately from project work costs."
                >
                  <button
                    className="button button-primary"
                    onClick={() => setExpenseFormOpen(true)}
                  >
                    <Plus size={16} /> Add expense
                  </button>
                </PageHeading>
                {expenseFormOpen && (
                  <FormModal
                    title="Add expense"
                    subtitle="Record an operating cost in its original currency."
                    icon={<ReceiptText size={19} />}
                    onClose={() => setExpenseFormOpen(false)}
                  >
                    <ExpenseForm
                      draft={expenseDraft}
                      setDraft={setExpenseDraft}
                      rates={fxRates}
                      onSubmit={addExpense}
                    />
                  </FormModal>
                )}
                <ExpenseList
                  expenses={expenses}
                  rates={fxRates}
                  onAdd={() => setExpenseFormOpen(true)}
                  onUpdate={(id, patch) =>
                    setExpenses((current) =>
                      current.map((expense) =>
                        expense.id === id ? { ...expense, ...patch } : expense,
                      ),
                    )
                  }
                  onDelete={(id) =>
                    setExpenses((current) => current.filter((expense) => expense.id !== id))
                  }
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
              'settings',
            ].includes(section) && (
              <LocalOfficeModule
                section={section as OfficeSection}
                clients={clients}
                projects={effectiveRows}
                expenses={expenses}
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
            className={section === 'projects' ? 'active' : ''}
            onClick={() => changeSection('projects')}
          >
            <BriefcaseBusiness size={20} />
            <span>Projects</span>
          </button>
          <button className="add" aria-label="Quick add" onClick={() => setQuickAddOpen(true)}>
            <Plus size={24} />
          </button>
          <button
            className={section === 'invoices' ? 'active' : ''}
            onClick={() => changeSection('invoices')}
          >
            <FileText size={20} />
            <span>Invoices</span>
          </button>
          <button
            className={menuOpen ? 'active' : ''}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <Menu size={20} />
            <span>More</span>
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
        />
      ) : null}
    </div>
  );
}

function SidebarGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="local-nav-group is-open">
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
  const update = <K extends keyof WorkspacePreferences>(key: K, value: WorkspacePreferences[K]) =>
    onChange((current) => ({ ...current, [key]: value }));
  return (
    <>
      <PageHeading
        eyebrow="WORKSPACE"
        title="Settings"
        subtitle="Control business identity, document defaults, automation and workspace access."
      />
      <section className="settings-shell">
        <aside className="settings-section-nav" aria-label="Settings sections">
          <span>SETTINGS</span>
          <a className="active" href="#settings-overview">
            <LayoutDashboard size={16} /> Overview
          </a>
          <a href="#settings-profile">
            <UserCircle2 size={16} /> Business profile
          </a>
          <a href="#settings-documents">
            <CreditCard size={16} /> Invoice defaults
          </a>
          <a href="#settings-reminders">
            <Bell size={16} /> Reminders
          </a>
          <a href="#settings-access">
            <ShieldCheck size={16} /> Access & security
          </a>
          <small>Changes are saved automatically on this device.</small>
        </aside>
        <div className="settings-content">
          <section
            className="settings-control-center"
            id="settings-overview"
            aria-label="Workspace settings overview"
          >
            <div className="settings-control-copy">
              <span className="settings-control-icon">
                <Settings2 size={22} />
              </span>
              <div>
                <strong>Workspace control centre</strong>
                <p>Changes save automatically on this device.</p>
              </div>
            </div>
            <div className="settings-control-stats">
              <span>
                <b>{clients.length}</b> clients
              </span>
              <span>
                <b>{projects.length}</b> projects
              </span>
              <span>
                <b>{expenses.length}</b> expenses
              </span>
              <span className="is-secure">
                <ShieldCheck size={14} /> Local preview
              </span>
            </div>
          </section>
          <section className="workspace-settings-grid">
            <div className="workspace-settings-column">
              <article className="workspace-settings-card profile" id="settings-profile">
                <header>
                  <span className="workspace-settings-card-icon">
                    <UserCircle2 size={19} />
                  </span>
                  <div>
                    <h2>Business profile</h2>
                    <p>Used across your workspace documents.</p>
                  </div>
                </header>
                <label>
                  <span>Business name</span>
                  <input
                    value={preferences.businessName}
                    onChange={(e) => update('businessName', e.target.value)}
                  />
                </label>
              </article>
            </div>
            <div className="workspace-settings-column">
              <article className="workspace-settings-card documents" id="settings-documents">
                <header>
                  <span className="workspace-settings-card-icon">
                    <CreditCard size={19} />
                  </span>
                  <div>
                    <h2>Invoice defaults</h2>
                    <p>New invoices start with these choices. You can override each invoice.</p>
                  </div>
                </header>
                <label className="settings-switch">
                  <input
                    type="checkbox"
                    checked={preferences.invoiceBankDefault}
                    onChange={(e) => update('invoiceBankDefault', e.target.checked)}
                  />
                  <span>Show bank details by default</span>
                </label>
                {preferences.invoiceBankDefault && (
                  <label>
                    <span>Bank details</span>
                    <textarea
                      rows={4}
                      value={preferences.bankDetails}
                      onChange={(e) => update('bankDetails', e.target.value)}
                      placeholder={'Bank name\nAccount name\nAccount number / SWIFT'}
                    />
                  </label>
                )}
                <label className="settings-switch">
                  <input
                    type="checkbox"
                    checked={preferences.showPaymentTerms}
                    onChange={(e) => update('showPaymentTerms', e.target.checked)}
                  />
                  <span>Show payment terms by default</span>
                </label>
                {preferences.showPaymentTerms && (
                  <label>
                    <span>Payment terms</span>
                    <textarea
                      rows={3}
                      value={preferences.paymentTerms}
                      onChange={(e) => update('paymentTerms', e.target.value)}
                    />
                  </label>
                )}
              </article>
              <article className="workspace-settings-card reminders" id="settings-reminders">
                <header>
                  <span className="workspace-settings-card-icon">
                    <Bell size={19} />
                  </span>
                  <div>
                    <h2>Reminders</h2>
                    <p>Choose when items appear in the bell and Attention center.</p>
                  </div>
                </header>
                <label className="settings-switch">
                  <input
                    type="checkbox"
                    checked={preferences.notificationsEnabled}
                    onChange={(event) => update('notificationsEnabled', event.target.checked)}
                  />
                  <span>Enable workspace reminders</span>
                </label>
                {preferences.notificationsEnabled && (
                  <div className="settings-two-column">
                    <label>
                      <span>Invoice notice</span>
                      <select
                        value={preferences.invoiceReminderDays}
                        disabled={!preferences.notificationsEnabled}
                        onChange={(event) =>
                          update('invoiceReminderDays', Number(event.target.value))
                        }
                      >
                        <option value={3}>3 days before</option>
                        <option value={7}>7 days before</option>
                        <option value={14}>14 days before</option>
                      </select>
                    </label>
                    <label>
                      <span>Renewal notice</span>
                      <select
                        value={preferences.renewalReminderDays}
                        disabled={!preferences.notificationsEnabled}
                        onChange={(event) =>
                          update('renewalReminderDays', Number(event.target.value))
                        }
                      >
                        <option value={14}>14 days before</option>
                        <option value={30}>30 days before</option>
                        <option value={60}>60 days before</option>
                      </select>
                    </label>
                  </div>
                )}
                {preferences.notificationsEnabled && (
                  <label>
                    <span>Calendar notice</span>
                    <select
                      value={preferences.eventReminderDays}
                      disabled={!preferences.notificationsEnabled}
                      onChange={(event) => update('eventReminderDays', Number(event.target.value))}
                    >
                      <option value={1}>1 day before</option>
                      <option value={3}>3 days before</option>
                      <option value={7}>7 days before</option>
                    </select>
                  </label>
                )}
              </article>
            </div>
          </section>
          <section
            className="settings-users-embed"
            id="settings-access"
            aria-label="Users and roles settings"
          >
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
          </section>
        </div>
      </section>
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
}: {
  row: LocalRow;
  rates: Record<string, number>;
  client?: LocalClient;
  invoices: OfficeOverview['documents'];
  payments: OfficeOverview['payments'];
  tasks: OfficeOverview['events'];
  onClose: () => void;
  onInvoice: (row: LocalRow) => void;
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
    kind: 'project' | 'invoice' | 'payment' | 'task';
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
      detail: invoice.dueDate ? `Due ${shortDate(invoice.dueDate)}` : 'No due date',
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
  } as const;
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
            <h2 id="project-detail-title">{row.project}</h2>
            <p>
              {[client ? clientLabel(client) : 'No client assigned', shortDate(row.createdAt)].join(
                ' · ',
              )}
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
            <small>{collectedShare}% collected</small>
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
          {!projectPayments.length && received > 0 ? (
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
          <button type="button" className="button button-primary" onClick={() => onInvoice(row)}>
            <FilePlus2 size={16} /> Create invoice
          </button>
        </footer>
      </section>
    </div>
  );
}

function AttentionCenter({
  office,
  clients,
  preferences,
  onSection,
}: {
  office: OfficeOverview;
  clients: LocalClient[];
  preferences: WorkspacePreferences;
  onSection: (section: Section) => void;
}) {
  const [filter, setFilter] = useState<'All' | 'Urgent' | 'Upcoming'>('All');
  const [page, setPage] = useState(0);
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
  const clientNames = new Map(clients.map((client) => [client.id, clientLabel(client)]));
  const invoicePaid = (invoiceId: string) =>
    office.payments
      .filter(
        (payment) =>
          payment.invoiceId === invoiceId && payment.type === 'Income' && payment.status === 'Paid',
      )
      .reduce((sum, payment) => sum + localValue(payment.amount, payment.exchangeRate), 0);
  const items = [
    ...office.documents
      .filter((item) => {
        if (!preferences.notificationsEnabled || item.kind !== 'Invoice' || item.status === 'Paid')
          return false;
        const due = item.dueDate ? new Date(`${item.dueDate}T00:00:00`).getTime() : now;
        return due - now <= preferences.invoiceReminderDays * day;
      })
      .map((item) => {
        const due = item.dueDate ? new Date(`${item.dueDate}T00:00:00`).getTime() : now;
        const balance = Math.max(
          0,
          localValue(item.amount, item.exchangeRate) - invoicePaid(item.id),
        );
        const urgent = due < now;
        return {
          id: `invoice-${item.id}`,
          title: urgent ? `${item.number} is overdue` : `${item.number} needs payment`,
          detail: `${clientNames.get(item.clientId ?? '') ?? 'Unknown client'} · ${compactMoney(balance)} balance`,
          date: due,
          dateLabel: urgent
            ? `${Math.ceil((now - due) / day)} days overdue`
            : `Due ${shortDate(item.dueDate)}`,
          priority: urgent ? ('Urgent' as const) : ('Upcoming' as const),
          section: 'invoices' as Section,
        };
      }),
    ...office.payments
      .filter((payment) => payment.status === 'Pending')
      .map((payment) => ({
        id: `payment-${payment.id}`,
        title: payment.note || 'Pending finance record',
        detail: `${payment.category} · ${formatMoney(payment.amount, payment.currency)}`,
        date: payment.date ? new Date(`${payment.date}T00:00:00`).getTime() : now,
        dateLabel: `Scheduled ${shortDate(payment.date)}`,
        priority: 'Upcoming' as const,
        section: 'payments' as Section,
      })),
    ...office.recurringInvoices
      .filter((schedule) => {
        if (!schedule.active || !schedule.nextRun) return false;
        const due = new Date(`${schedule.nextRun}T00:00:00`).getTime();
        return due - now <= 7 * day;
      })
      .map((schedule) => {
        const due = new Date(`${schedule.nextRun}T00:00:00`).getTime();
        const overdue = due < now;
        return {
          id: `recurring-${schedule.id}`,
          title: schedule.description || 'Recurring invoice ready',
          detail: `${clientNames.get(schedule.clientId) ?? 'Unknown client'} · ${formatMoney(schedule.amount, schedule.currency)}`,
          date: due,
          dateLabel: overdue ? 'Generation overdue' : `Runs ${shortDate(schedule.nextRun)}`,
          priority: overdue ? ('Urgent' as const) : ('Upcoming' as const),
          section: 'invoices' as Section,
        };
      }),
    ...office.renewals
      .filter((renewal) => renewal.siteStatus === 'Offline' || renewal.siteStatus === 'Issue')
      .map((renewal) => ({
        id: `website-health-${renewal.id}`,
        title: `${renewal.website} needs attention`,
        detail: renewal.monitorError || `Website status: ${renewal.siteStatus}`,
        date: now,
        dateLabel: renewal.siteStatus,
        priority: 'Urgent' as const,
        section: 'renewals' as Section,
      })),
    ...office.renewals.flatMap((renewal) =>
      [
        { label: 'Domain', date: renewal.domainDue },
        { label: 'Hosting', date: renewal.hostingDue },
      ]
        .filter(
          ({ date }) =>
            date &&
            preferences.notificationsEnabled &&
            new Date(`${date}T00:00:00`).getTime() - now <= preferences.renewalReminderDays * day,
        )
        .map(({ label, date }) => {
          const due = new Date(`${date}T00:00:00`).getTime();
          const urgent = due < now;
          return {
            id: `renewal-${renewal.id}-${label}`,
            title: `${renewal.website} ${label.toLowerCase()} renewal`,
            detail: urgent
              ? 'Renewal is overdue'
              : `Renew within ${preferences.renewalReminderDays} days`,
            date: due,
            dateLabel: urgent
              ? `${Math.ceil((now - due) / day)} days overdue`
              : `Due ${shortDate(date)}`,
            priority: urgent ? ('Urgent' as const) : ('Upcoming' as const),
            section: 'renewals' as Section,
          };
        }),
    ),
    ...office.events
      .filter((event) => {
        const time = new Date(`${event.date}T00:00:00`).getTime();
        return (
          preferences.notificationsEnabled &&
          time >= now &&
          time - now <= preferences.eventReminderDays * day
        );
      })
      .map((event) => ({
        id: `event-${event.id}`,
        title: event.title,
        detail: `${event.type} this week`,
        date: new Date(`${event.date}T00:00:00`).getTime(),
        dateLabel: shortDate(event.date),
        priority: 'Upcoming' as const,
        section: 'calendar' as Section,
      })),
  ].toSorted((left, right) => left.date - right.date);
  const visible = items.filter((item) => filter === 'All' || item.priority === filter);
  const pageCount = Math.max(1, Math.ceil(visible.length / 10));
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = visible.slice(safePage * 10, safePage * 10 + 10);
  const urgentCount = items.filter((item) => item.priority === 'Urgent').length;
  const websiteIssues = office.renewals.filter(
    (renewal) => renewal.siteStatus === 'Offline' || renewal.siteStatus === 'Issue',
  ).length;
  const activeAutomations = office.recurringInvoices.filter((item) => item.active).length;
  const lastCloudSyncTime = lastCloudSync ? Date.parse(lastCloudSync) : 0;
  const cloudBackupHealthy = lastCloudSyncTime > 0 && lastCloudSyncTime >= now - day;
  return (
    <>
      <PageHeading
        eyebrow="PRIORITIES"
        title="Attention center"
        subtitle="Everything overdue, pending or coming up across your workspace."
      />
      <section className="attention-summary">
        <article className="urgent">
          <AlertTriangle size={19} />
          <span>
            <small>Urgent</small>
            <strong>{urgentCount}</strong>
          </span>
        </article>
        <article>
          <Clock3 size={19} />
          <span>
            <small>Upcoming</small>
            <strong>{items.length - urgentCount}</strong>
          </span>
        </article>
        <article>
          <ShieldCheck size={19} />
          <span>
            <small>Total attention</small>
            <strong>{items.length}</strong>
          </span>
        </article>
      </section>
      <section className="operations-health" aria-label="Workspace protection and automation">
        <button
          className={cloudBackupHealthy ? 'healthy' : 'warning'}
          onClick={() => window.dispatchEvent(new Event('infonits:sync-now'))}
        >
          <DatabaseBackup size={20} />
          <span>
            <small>Cloud backup</small>
            <strong>{cloudBackupHealthy ? 'Protected' : 'Check backup'}</strong>
            <em>
              {lastCloudSyncTime
                ? `Last saved ${formatDateTime(lastCloudSync)}`
                : 'Click to sync now'}
            </em>
          </span>
        </button>
        <button
          className={websiteIssues ? 'warning' : 'healthy'}
          onClick={() => onSection('renewals')}
        >
          <Globe2 size={20} />
          <span>
            <small>Website health</small>
            <strong>
              {websiteIssues ? `${websiteIssues} need attention` : 'All checked sites healthy'}
            </strong>
            <em>{office.renewals.length} websites tracked</em>
          </span>
        </button>
        <button className="automation" onClick={() => onSection('invoices')}>
          <Repeat2 size={20} />
          <span>
            <small>Invoice automation</small>
            <strong>{activeAutomations} active schedules</strong>
            <em>Next invoices appear automatically</em>
          </span>
        </button>
        <button className="trash" onClick={() => onSection('invoices')}>
          <Archive size={20} />
          <span>
            <small>Recoverable trash</small>
            <strong>{office.trashedDocuments.length} records</strong>
            <em>Available to restore for 30 days</em>
          </span>
        </button>
      </section>
      <section className="attention-center-card">
        <header>
          <div>
            <strong>Priority queue</strong>
            <small>Ordered by due date</small>
          </div>
          <div>
            {(['All', 'Urgent', 'Upcoming'] as const).map((item) => (
              <button
                key={item}
                className={filter === item ? 'active' : ''}
                onClick={() => {
                  setFilter(item);
                  setPage(0);
                }}
              >
                {item}
              </button>
            ))}
          </div>
        </header>
        {visible.length ? (
          <div className="attention-center-list">
            {pageItems.map((item) => (
              <button key={item.id} onClick={() => onSection(item.section)}>
                <i className={item.priority.toLowerCase()} />
                <div>
                  <strong>{item.title}</strong>
                  <small>{item.detail}</small>
                </div>
                <span>
                  {item.dateLabel}
                  <ArrowUpRight size={14} />
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="attention-center-empty">
            <ShieldCheck size={25} />
            <strong>Nothing needs attention</strong>
            <p>Your filtered queue is clear.</p>
          </div>
        )}
        {pageCount > 1 ? (
          <div className="local-invoice-pagination">
            <button disabled={safePage === 0} onClick={() => setPage((value) => value - 1)}>
              Previous
            </button>
            <span>
              {safePage + 1} / {pageCount}
            </span>
            <button
              disabled={safePage + 1 >= pageCount}
              onClick={() => setPage((value) => value + 1)}
            >
              Next
            </button>
          </div>
        ) : null}
      </section>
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
}: {
  totals: {
    otherIncome: number;
    work: number;
    expenses: number;
    net: number;
  };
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
      <section className="dash-attention" aria-labelledby="dash-attention-title">
        <header>
          <h2 id="dash-attention-title">Needs attention</h2>
          <span className={attentionCount ? 'is-busy' : 'is-clear'}>
            {attentionCount ? `${attentionCount} to check` : 'All clear'}
          </span>
        </header>
        <div className="dash-attention-list">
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
          <div className="dash-kpi">
            <span>Costs</span>
            <strong title={money(totalOutcome)}>{compactMoney(totalOutcome)}</strong>
            <small>
              Work {compactNumber(totals.work)} · Expenses {compactNumber(totals.expenses)}
            </small>
          </div>
          <div className={`dash-kpi dash-kpi-result ${totals.net < 0 ? 'is-loss' : 'is-gain'}`}>
            <span>{totals.net < 0 ? 'Estimated loss' : 'Estimated profit'}</span>
            <strong title={money(totals.net)}>
              {totals.net < 0 ? <ArrowDownRight size={20} /> : <ArrowUpRight size={20} />}
              {compactMoney(totals.net)}
            </strong>
            <small>Value after discounts − costs</small>
          </div>
        </div>
      </section>
      <section className="dash-row dash-row-main">
        <article className="dash-panel dash-collect">
          <header className="dash-panel-head">
            <div>
              <h2>Money to collect</h2>
              <p>Unpaid invoice balances</p>
            </div>
            <button className="dash-link" onClick={() => onSection('invoices')}>
              Invoices <ArrowUpRight size={14} />
            </button>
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
              {collectList.slice(0, 3).map(({ item, balance, overdue }) => (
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
            <button className="dash-link" onClick={() => onSection('projects')}>
              View all <ArrowUpRight size={14} />
            </button>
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
              {activeProjects.slice(0, 5).map((row) => {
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
                        {toCollectLkr ? compactCurrency(toCollectLkr / rate, row.currency) : 'Done'}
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

function ProjectForm({
  draft,
  setDraft,
  clients,
  rates,
  onSubmit,
  onCancel,
}: {
  draft: typeof emptyProject;
  setDraft: React.Dispatch<React.SetStateAction<typeof emptyProject>>;
  clients: LocalClient[];
  rates: Record<string, number>;
  onSubmit: (event: React.FormEvent) => void;
  onCancel: () => void;
}) {
  const rate = draft.currency === 'LKR' ? 1 : (rates[draft.currency] ?? 1);
  const projectValue = Number(draft.value || 0) * rate;
  const discountValue = Number(draft.discount || 0) * rate;
  const advanceValue = Number(draft.advance || 0) * rate;
  return (
    <form className="local-entry-form modal-project-form" onSubmit={onSubmit}>
      <div className="project-template-picker" aria-label="Project templates">
        <span>Start with a template</span>
        <div>
          {projectTemplates.map((template) => (
            <button
              type="button"
              key={template.id}
              onClick={() =>
                setDraft((current) => ({
                  ...current,
                  project: template.project,
                  note: template.note,
                  recurring: template.recurring,
                }))
              }
            >
              {template.id === 'website' ? (
                <Globe2 size={15} />
              ) : template.id === 'maintenance' ? (
                <RefreshCw size={15} />
              ) : (
                <MessagesSquare size={15} />
              )}
              {template.label}
            </button>
          ))}
        </div>
      </div>
      <fieldset className="form-section">
        <legend>
          <span>1</span> Project details
        </legend>
        <div className="form-section-grid">
          <label>
            <span>Project name *</span>
            <input
              autoFocus
              required
              value={draft.project}
              onChange={(event) => setDraft({ ...draft, project: event.target.value })}
              placeholder="Website redesign"
            />
          </label>
          <label>
            <span>Client</span>
            <select
              value={draft.clientId}
              onChange={(event) => setDraft({ ...draft, clientId: event.target.value })}
            >
              <option value="">No client</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {clientLabel(client)}
                </option>
              ))}
            </select>
          </label>
          <label className="wide">
            <span>Project description</span>
            <textarea
              rows={3}
              value={draft.note}
              onChange={(event) => setDraft({ ...draft, note: event.target.value })}
              placeholder="Scope, deliverables and important project details"
            />
            <DescriptionAssistant
              value={draft.note}
              context="project description for an invoice"
              onChange={(note) => setDraft({ ...draft, note })}
            />
          </label>
        </div>
      </fieldset>
      <fieldset className="form-section">
        <legend>
          <span>2</span> Finance &amp; schedule
        </legend>
        <div className="form-section-grid">
          <label>
            <span>Currency *</span>
            <select
              value={draft.currency}
              onChange={(event) => setDraft({ ...draft, currency: event.target.value })}
            >
              {currencies.map((currency) => (
                <option key={currency}>{currency}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Project amount *</span>
            <input
              required
              type="number"
              min="0"
              step="0.01"
              value={draft.value}
              onChange={(event) => setDraft({ ...draft, value: event.target.value })}
              placeholder="0.00"
            />
          </label>
          <label>
            <span>Project discount</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={draft.discount}
              onChange={(event) => setDraft({ ...draft, discount: event.target.value })}
              placeholder="0.00"
            />
          </label>
          <label className="form-feature-field">
            <span>Advance payment</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={draft.advance}
              onChange={(event) => setDraft({ ...draft, advance: event.target.value })}
              placeholder="0.00"
            />
          </label>
          <div className="local-rate-preview compact">
            <small>Converted project value</small>
            <strong>{money(projectValue)}</strong>
            <span>
              Discount {money(discountValue)} · Advance {money(advanceValue)} · 1 {draft.currency} ={' '}
              {rate.toFixed(4)} LKR
            </span>
          </div>
          <label className="settings-switch project-recurring-switch wide">
            <input
              type="checkbox"
              checked={draft.recurring}
              onChange={(event) => setDraft({ ...draft, recurring: event.target.checked })}
            />
            <span>Repeat this project every month</span>
          </label>
          <p className="project-carry-note wide">
            Incomplete projects automatically remain visible in the next month.
          </p>
        </div>
      </fieldset>
      <div className="local-modal-actions">
        <button className="button button-outline" type="button" onClick={onCancel}>
          Cancel
        </button>
        <button className="button button-primary" type="submit">
          <Plus size={16} /> Add project
        </button>
      </div>
    </form>
  );
}

function ProjectTable({
  rows,
  totals,
  emptyLabel,
  clients,
  rates,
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
  onUpdate: (id: string, patch: Partial<LocalRow>) => void;
  onView: (id: string) => void;
  onInvoice: (row: LocalRow) => void;
  onDelete: (id: string) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(rows.length / 10));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = rows.slice(safePage * 10, safePage * 10 + 10);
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
        <span>Work cost</span>
        <span>To collect</span>
        <span>Status</span>
        <span>Actions</span>
      </div>
      <div className="local-project-records">
        {pageRows.map((row, index) => {
          const value = localValue(row.value, row.exchangeRate);
          const workCost = row.workDue + row.workPaid;
          const received = row.receivedLkr ?? localValue(row.advance, row.exchangeRate);
          const workCostLkr = localValue(workCost, row.exchangeRate);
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
          const isEditing = editingId === row.id;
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
                {String(safePage * 10 + index + 1).padStart(2, '0')}
              </span>
              <div className="local-project-main">
                <strong>{row.project}</strong>
                <small>
                  {clientName || 'No client'} · {shortDate(row.createdAt)}
                  {row.recurring ? ' · Monthly recurring' : ''}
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
                <div className="local-project-value outcome">
                  <strong>{projectMoney(workCost, row.currency)}</strong>
                  {row.currency !== 'LKR' && <small>{projectMoney(workCostLkr)}</small>}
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
                  className={`local-row-action neutral ${isEditing ? 'active' : ''}`}
                  aria-label={`${isEditing ? 'Close editor for' : 'Edit'} ${row.project}`}
                  title={isEditing ? 'Close editor' : 'Edit project'}
                  onClick={() => setEditingId(isEditing ? null : row.id)}
                >
                  {isEditing ? <X size={16} /> : <Pencil size={16} />}
                  <span>{isEditing ? 'Close' : 'Edit'}</span>
                </button>
                <button
                  className="local-row-action neutral"
                  aria-label={`View ${row.project} details`}
                  title="Project details"
                  onClick={() => onView(row.id)}
                >
                  <Eye size={16} />
                  <span>View</span>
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
              {isEditing && (
                <div
                  className="local-modal-layer"
                  role="presentation"
                  onMouseDown={() => setEditingId(null)}
                >
                  <section
                    className="local-modal local-project-edit-modal"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby={`edit-project-${row.id}`}
                    onMouseDown={(event) => event.stopPropagation()}
                  >
                    <header>
                      <div>
                        <span className="local-modal-icon">
                          <Pencil size={18} />
                        </span>
                        <div>
                          <h2 id={`edit-project-${row.id}`}>Edit project</h2>
                          <p>Update project details, recurrence and financial progress.</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label="Close project editor"
                        onClick={() => setEditingId(null)}
                      >
                        <X size={19} />
                      </button>
                    </header>
                    <div className="local-project-editor">
                      <fieldset className="form-section">
                        <legend>
                          <span>1</span> Project details
                        </legend>
                        <div className="form-section-grid">
                          <label>
                            <span>Project name</span>
                            <input
                              aria-label="Project name"
                              value={row.project}
                              onChange={(event) =>
                                onUpdate(row.id, { project: event.target.value })
                              }
                            />
                          </label>
                          <label>
                            <span>Client</span>
                            <select
                              aria-label="Client"
                              value={row.clientId}
                              onChange={(event) =>
                                onUpdate(row.id, { clientId: event.target.value })
                              }
                            >
                              <option value="">No client</option>
                              {clients.map((client) => (
                                <option key={client.id} value={client.id}>
                                  {clientLabel(client)}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="wide">
                            <span>Description</span>
                            <textarea
                              aria-label="Project description"
                              rows={3}
                              value={row.note}
                              onChange={(event) => onUpdate(row.id, { note: event.target.value })}
                              placeholder="Scope, deliverables and project details"
                            />
                            <DescriptionAssistant
                              value={row.note}
                              context="project description for an invoice"
                              onChange={(note) => onUpdate(row.id, { note })}
                            />
                          </label>
                        </div>
                      </fieldset>
                      <fieldset className="form-section">
                        <legend>
                          <span>2</span> Project finance
                        </legend>
                        <div className="form-section-grid project-finance-grid">
                          <label className="local-project-editor-amount">
                            <span>Project amount</span>
                            <div>
                              <select
                                aria-label="Currency"
                                value={row.currency}
                                onChange={(event) =>
                                  onUpdate(row.id, {
                                    currency: event.target.value,
                                    exchangeRate:
                                      event.target.value === 'LKR'
                                        ? 1
                                        : (rates[event.target.value] ?? row.exchangeRate),
                                  })
                                }
                              >
                                {currencies.map((currency) => (
                                  <option key={currency}>{currency}</option>
                                ))}
                              </select>
                              <input
                                aria-label="Project amount"
                                type="number"
                                min="0"
                                step="0.01"
                                value={row.value || ''}
                                onChange={(event) =>
                                  onUpdate(row.id, { value: Number(event.target.value) })
                                }
                              />
                            </div>
                          </label>
                          <label>
                            <span>Rate to LKR</span>
                            <input
                              aria-label="Exchange rate to LKR"
                              type="number"
                              min="0"
                              step="0.0001"
                              value={row.exchangeRate}
                              onChange={(event) =>
                                onUpdate(row.id, { exchangeRate: Number(event.target.value) })
                              }
                            />
                          </label>
                          {(
                            [
                              ['discount', 'Project discount'],
                              ['advance', 'Advance received'],
                              ['workDue', 'Work cost to pay'],
                              ['workPaid', 'Work cost paid'],
                            ] as const
                          ).map(([field, label]) => (
                            <label key={field}>
                              <span>{label}</span>
                              <input
                                aria-label={label}
                                type="number"
                                min="0"
                                step="0.01"
                                value={row[field] || ''}
                                placeholder="0.00"
                                onChange={(event) =>
                                  onUpdate(row.id, { [field]: Number(event.target.value) })
                                }
                              />
                            </label>
                          ))}
                          <label className="settings-switch project-recurring-switch wide">
                            <input
                              type="checkbox"
                              checked={row.recurring}
                              onChange={(event) =>
                                onUpdate(row.id, { recurring: event.target.checked })
                              }
                            />
                            <span>Repeat this project every month</span>
                          </label>
                        </div>
                      </fieldset>
                      <div className="local-project-edit-summary" aria-label="Amount to collect">
                        <span>To collect</span>
                        <strong>{compactCurrency(toCollect.original, row.currency)}</strong>
                        <small>{money(toCollect.lkr)}</small>
                      </div>
                      <div className="local-modal-actions">
                        <button
                          className="button button-outline"
                          type="button"
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </button>
                        <button
                          className="button button-primary"
                          type="button"
                          onClick={() => setEditingId(null)}
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  </section>
                </div>
              )}
            </article>
          );
        })}
      </div>
      {pageCount > 1 ? (
        <div className="local-invoice-pagination">
          <button disabled={safePage === 0} onClick={() => setPage((value) => value - 1)}>
            Previous
          </button>
          <span>
            {safePage + 1} / {pageCount}
          </span>
          <button
            disabled={safePage + 1 >= pageCount}
            onClick={() => setPage((value) => value + 1)}
          >
            Next
          </button>
        </div>
      ) : null}
      <footer className="local-project-totals">
        <div>
          <span>Total value before discounts</span>
          <strong>{projectMoney(totals.value)}</strong>
        </div>
        <div className="positive">
          <span>Received</span>
          <strong>{projectMoney(totals.received)}</strong>
        </div>
        <div className="negative">
          <span>Work cost</span>
          <strong>{projectMoney(totals.work)}</strong>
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
  const visibleClients = clients
    .filter(
      (client) =>
        !normalizedQuery ||
        [client.company, client.name, client.email, client.phone, client.country]
          .join(' ')
          .toLowerCase()
          .includes(normalizedQuery),
    )
    .toSorted((left, right) =>
      (left.company.trim() || left.name).localeCompare(right.company.trim() || right.name),
    );
  const pageCount = Math.max(1, Math.ceil(visibleClients.length / 10));
  const safePage = Math.min(page, pageCount - 1);
  const pageClients = visibleClients.slice(safePage * 10, safePage * 10 + 10);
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
          <label className="client-directory-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={clientQuery}
              onChange={(event) => {
                setClientQuery(event.target.value);
                setPage(0);
              }}
              placeholder="Search name, email, phone or country"
              aria-label="Search clients"
            />
          </label>
          <span>
            {visibleClients.length} {visibleClients.length === 1 ? 'client' : 'clients'}
          </span>
        </div>
        <div className="client-directory-head" aria-hidden="true">
          <span>Client</span>
          <span>Contact</span>
          <span>Projects</span>
          <span>Project value</span>
          <span>To collect</span>
          <span>Follow-up</span>
          <span />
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
                  <span className="client-directory-avatar" aria-hidden="true">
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
                  <b title={money(stats.value)}>{compactMoney(stats.value)}</b>
                </span>
                <span className="client-directory-num" data-label="To collect">
                  <b
                    className={stats.toCollect ? 'client-due' : 'client-clear'}
                    title={money(stats.toCollect)}
                  >
                    {stats.toCollect
                      ? compactMoney(stats.toCollect)
                      : stats.projects
                        ? 'Paid'
                        : '—'}
                  </b>
                </span>
                <span className="client-directory-follow" data-label="Follow-up">
                  {client.followUpDate ? (
                    <em className={followUpDue ? 'due' : ''}>
                      <Clock3 size={12} /> {shortDate(client.followUpDate, false)}
                    </em>
                  ) : (
                    <small>—</small>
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
          <p className="client-directory-empty">No clients match “{clientQuery}”.</p>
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
      {pageCount > 1 ? (
        <div className="local-invoice-pagination standalone">
          <button disabled={safePage === 0} onClick={() => setPage((value) => value - 1)}>
            Previous
          </button>
          <span>
            {safePage + 1} / {pageCount}
          </span>
          <button
            disabled={safePage + 1 >= pageCount}
            onClick={() => setPage((value) => value + 1)}
          >
            Next
          </button>
        </div>
      ) : null}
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
            <header>
              <div>
                <span className="local-modal-icon">
                  <Users size={19} />
                </span>
                <div>
                  <h2 id="client-detail-title">{selected.company || selected.name}</h2>
                  <p>{selected.name} · Company workspace</p>
                </div>
              </div>
              <button aria-label="Close client details" onClick={() => setSelectedId('')}>
                <X size={19} />
              </button>
            </header>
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
                <div className="client-workspace-summary">
                  <span>
                    <small>Projects</small>
                    <strong>{selectedRows.length}</strong>
                  </span>
                  <span>
                    <small>Invoices</small>
                    <strong>
                      {selectedDocuments.filter((item) => item.kind === 'Invoice').length}
                    </strong>
                  </span>
                  <span>
                    <small>Billed</small>
                    <strong>{compactMoney(selectedBilled)}</strong>
                  </span>
                  <span>
                    <small>Received</small>
                    <strong>{compactMoney(selectedReceived)}</strong>
                  </span>
                </div>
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
                        selectedRows.map((row) => (
                          <button key={row.id}>
                            <span>
                              <b>{row.project}</b>
                              <small>{row.status}</small>
                            </span>
                            <strong>
                              {compactCurrency(row.value, row.currency)}
                              <small>{compactMoney(localValue(row.value, row.exchangeRate))}</small>
                            </strong>
                          </button>
                        ))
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
                <button className="button button-primary" onClick={() => setEditingId(selected.id)}>
                  <Pencil size={16} /> Edit client
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

function ExpenseForm({
  draft,
  setDraft,
  rates,
  onSubmit,
}: {
  draft: typeof emptyExpense;
  setDraft: React.Dispatch<React.SetStateAction<typeof emptyExpense>>;
  rates: Record<string, number>;
  onSubmit: (event: React.FormEvent) => void;
}) {
  const rate = draft.currency === 'LKR' ? 1 : (rates[draft.currency] ?? 1);
  return (
    <form className="local-entry-form expense-form" onSubmit={onSubmit}>
      <fieldset className="form-section expense-details-section">
        <legend>
          <span>
            <ReceiptText size={13} />
          </span>
          Expense details
        </legend>
        <div className="form-section-grid">
          <label>
            <span>Description *</span>
            <input
              autoFocus
              required
              value={draft.description}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })}
              placeholder="Software subscription"
            />
            <DescriptionAssistant
              value={draft.description}
              context="expense description for finance records"
              targetWords={18}
              onChange={(description) => setDraft({ ...draft, description })}
            />
          </label>
          <label>
            <span>Category</span>
            <select
              value={draft.category}
              onChange={(event) => setDraft({ ...draft, category: event.target.value })}
            >
              <option>Office</option>
              <option>Software</option>
              <option>Marketing</option>
              <option>Travel</option>
              <option>Utilities</option>
              <option>Other</option>
            </select>
          </label>
          <label>
            <span>Currency</span>
            <select
              value={draft.currency}
              onChange={(event) => setDraft({ ...draft, currency: event.target.value })}
            >
              {currencies.map((currency) => (
                <option key={currency}>{currency}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Amount *</span>
            <input
              required
              type="number"
              min="0"
              step="0.01"
              value={draft.amount}
              onChange={(event) => setDraft({ ...draft, amount: event.target.value })}
              placeholder="0.00"
            />
          </label>
          <label>
            <span>Date</span>
            <input
              type="date"
              value={draft.date}
              onChange={(event) => setDraft({ ...draft, date: event.target.value })}
            />
          </label>
          <div className="local-rate-preview compact">
            <small>Converted value</small>
            <strong>{money(Number(draft.amount || 0) * rate)}</strong>
            <span>
              1 {draft.currency} = {rate.toFixed(4)} LKR
            </span>
          </div>
        </div>
      </fieldset>
      <button className="button button-primary" type="submit">
        <Plus size={16} /> Save expense
      </button>
    </form>
  );
}

function ExpenseList({
  expenses,
  rates,
  onAdd,
  onUpdate,
  onDelete,
}: {
  expenses: LocalExpense[];
  rates: Record<string, number>;
  onAdd: () => void;
  onUpdate: (id: string, patch: Partial<LocalExpense>) => void;
  onDelete: (id: string) => void;
}) {
  const [editingId, setEditingId] = useState('');
  const [page, setPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(expenses.length / 10));
  const safePage = Math.min(page, pageCount - 1);
  const pageExpenses = expenses.slice(safePage * 10, safePage * 10 + 10);
  if (!expenses.length)
    return (
      <section className="local-empty-clients">
        <div className="expense">
          <ReceiptText size={28} />
        </div>
        <h2>No expenses yet</h2>
        <p>Add rent, software, marketing and other operating costs.</p>
        <button className="button button-primary" onClick={onAdd}>
          <Plus size={16} /> Add first expense
        </button>
      </section>
    );
  const total = expenses.reduce((sum, item) => sum + localValue(item.amount, item.exchangeRate), 0);
  return (
    <section className="local-expense-list">
      <div className="local-expense-total">
        <span>Total operating expenses</span>
        <strong title={money(-total)}>{compactMoney(-total)}</strong>
      </div>
      {pageExpenses.map((expense) => (
        <article className={editingId === expense.id ? 'is-editing' : ''} key={expense.id}>
          <span className="local-expense-icon">
            <ReceiptText size={17} />
          </span>
          <div>
            <strong>{expense.description}</strong>
            <small>
              {expense.category} · {shortDate(expense.date)}
            </small>
          </div>
          <div className="local-expense-amount">
            <span>{formatMoney(expense.amount, expense.currency)}</span>
            <strong title={money(localValue(expense.amount, expense.exchangeRate))}>
              {compactMoney(-localValue(expense.amount, expense.exchangeRate))}
            </strong>
          </div>
          <button
            className="local-row-action neutral"
            aria-label={`Edit ${expense.description}`}
            title="Edit expense"
            onClick={() => setEditingId(editingId === expense.id ? '' : expense.id)}
          >
            {editingId === expense.id ? <X size={15} /> : <Pencil size={15} />}
          </button>
          <button
            className="local-delete"
            aria-label={`Delete ${expense.description}`}
            onClick={() => onDelete(expense.id)}
          >
            <Trash2 size={15} />
          </button>
          {editingId === expense.id && (
            <FormModal
              title="Edit expense"
              subtitle="Update the cost, currency, category or transaction date."
              icon={<Pencil size={18} />}
              onClose={() => setEditingId('')}
            >
              <div className="local-expense-editor modal-editor">
                <label>
                  <span>Description</span>
                  <input
                    value={expense.description}
                    onChange={(event) => onUpdate(expense.id, { description: event.target.value })}
                  />
                </label>
                <label>
                  <span>Category</span>
                  <input
                    value={expense.category}
                    onChange={(event) => onUpdate(expense.id, { category: event.target.value })}
                  />
                </label>
                <label>
                  <span>Amount</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={expense.amount}
                    onChange={(event) =>
                      onUpdate(expense.id, { amount: Number(event.target.value) || 0 })
                    }
                  />
                </label>
                <label>
                  <span>Currency</span>
                  <select
                    value={expense.currency}
                    onChange={(event) =>
                      onUpdate(expense.id, {
                        currency: event.target.value,
                        exchangeRate:
                          event.target.value === 'LKR' ? 1 : (rates[event.target.value] ?? 1),
                      })
                    }
                  >
                    {currencies.map((currency) => (
                      <option key={currency}>{currency}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Date</span>
                  <input
                    type="date"
                    value={expense.date}
                    onChange={(event) => onUpdate(expense.id, { date: event.target.value })}
                  />
                </label>
                <button
                  className="button button-primary"
                  type="button"
                  onClick={() => setEditingId('')}
                >
                  Done
                </button>
              </div>
            </FormModal>
          )}
        </article>
      ))}
      {pageCount > 1 ? (
        <div className="local-invoice-pagination standalone">
          <button disabled={safePage === 0} onClick={() => setPage((value) => value - 1)}>
            Previous
          </button>
          <span>
            {safePage + 1} / {pageCount}
          </span>
          <button
            disabled={safePage + 1 >= pageCount}
            onClick={() => setPage((value) => value + 1)}
          >
            Next
          </button>
        </div>
      ) : null}
    </section>
  );
}
