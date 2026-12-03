'use client';

import { QuotationComposer, QuotationRow, QuotationStats } from './quotation-studio';
import { TodoBoard } from './todo-board';
import { quotationFromDraft, type QuotationDraft } from '@/lib/quotation-draft';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  formatCompactMoney,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
} from '@/lib/format';
import {
  AlertTriangle,
  Archive,
  CalendarDays,
  Camera,
  ChartNoAxesColumnIncreasing,
  Check,
  CheckCircle2,
  CircleDollarSign,
  Copy,
  Download,
  Eye,
  FileDown,
  FileText,
  Folder,
  Globe2,
  ListTodo,
  Mail,
  MoreVertical,
  Music2,
  Pencil,
  PieChart,
  PlugZap,
  Plus,
  Printer,
  RefreshCw,
  Repeat2,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  ThumbsUp,
  Trash2,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import { Input } from './ui/input';
import { Select } from './ui/select';
import { StatusSelect } from './ui/status-select';
import {
  automaticInvoiceStatus,
  invoicePaymentsById,
  invoiceStatuses,
  invoiceStatusOverride,
  invoiceTotal as documentTotal,
  resolveInvoiceStatus,
} from '@/lib/local-invoice-status';
import { PageTitle } from './ui/typography';
import { FormModal } from './ui/form-modal';
import { ConfirmDialog } from './ui/confirm-dialog';
import { DescriptionAssistant } from './ui/description-assistant';
import { formatWorkspaceMonth, workspaceToday as today } from '@/lib/workspace-date';
import { projectValueAfterDiscount } from '@/lib/local-project-finance';
import { type InvoiceLine } from '@/lib/invoice-lines';
import {
  CalendarBoard,
  type CalendarItem,
  type CalendarKind,
  type CalendarSpan,
} from './calendar-board';
import {
  advanceRecurringDate,
  recurringFrequencies,
  type RecurringFrequency,
} from '@/lib/recurring';

export type OfficeSection =
  | 'calendar'
  | 'todos'
  | 'invoices'
  | 'quotations'
  | 'payments'
  | 'team'
  | 'posts'
  | 'renewals'
  | 'documents'
  | 'reports'
  | 'users';

type ClientRef = {
  id: string;
  name: string;
  company: string;
  email?: string;
  phone?: string;
  country?: string;
  address?: string;
};
type ProjectRef = {
  id: string;
  project: string;
  clientId: string;
  value: number;
  currency: string;
  exchangeRate: number;
  note?: string;
  recurring?: boolean;
  discount?: number;
  advance: number;
  workDue: number;
  workPaid: number;
  status: string;
  createdAt?: string;
  endDate?: string;
  completedMonth?: string;
};
type OperatingExpense = {
  id: string;
  description: string;
  category: string;
  amount: number;
  currency: string;
  exchangeRate: number;
  date: string;
};
type DocumentKind = 'Invoice' | 'Quotation';
type SalesDocument = {
  id: string;
  kind: DocumentKind;
  number: string;
  clientId: string;
  projectId: string;
  /** Set when the invoice covers more than one project; amount is their total. */
  items?: InvoiceLine[];
  issueDate: string;
  serviceMonth?: string;
  dueDate: string;
  amount: number;
  currency: string;
  exchangeRate: number;
  status: string;
  statusOverride?: ReturnType<typeof invoiceStatusOverride>;
  taxRate?: number;
  discount?: number;
  advance?: number;
  description?: string;
  notes?: string;
  includeBankDetails?: boolean;
  bankDetails?: string;
  sourceQuotationId?: string;
  /** Quotations: short scope paragraph shown above the line items. */
  summary?: string;
  /** Quotations: what the quote is for, e.g. "E-commerce website". */
  subject?: string;
};
type TrashedSalesDocument = SalesDocument & { deletedAt: string };
type OfficeActivity = {
  id: string;
  action: 'Created' | 'Updated' | 'Deleted' | 'Restored' | 'Converted' | 'Generated';
  entity: 'Invoice' | 'Quotation' | 'Recurring invoice';
  recordId: string;
  label: string;
  occurredAt: string;
};
type Payment = {
  id: string;
  type: 'Income' | 'Expense' | 'Saving' | 'Gold' | 'Loan';
  category: string;
  note: string;
  amount: number;
  currency: string;
  exchangeRate: number;
  date: string;
  status: 'Paid' | 'Pending';
  invoiceId?: string;
  projectId?: string;
  receiptNumber?: string;
};
type TeamMember = {
  id: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  employment: string;
  status: 'Active' | 'Inactive';
};
type PostPlan = {
  id: string;
  clientId: string;
  projectId: string;
  platform: string;
  month: string;
  required: number;
  posted: number;
  memberId: string;
};
type Renewal = {
  id: string;
  website: string;
  username: string;
  websiteUrl: string;
  domainLogin?: string;
  serverLogin?: string;
  domainProvider?: string;
  hostingProvider?: string;
  hostingPlan?: string;
  siteStatus?: 'Unknown' | 'Online' | 'Issue' | 'Offline' | 'Maintenance';
  lastChecked?: string;
  monitorHttpStatus?: number | null;
  monitorResponseMs?: number | null;
  monitorFinalUrl?: string;
  monitorError?: string;
  agentConnected?: boolean;
  agentTokenVersion?: string;
  agentLastSeen?: string;
  agentSiteUrl?: string;
  agentVersion?: string;
  wordpressVersion?: string;
  phpVersion?: string;
  activeTheme?: string;
  pluginUpdates?: number;
  themeUpdates?: number;
  debugEnabled?: boolean;
  httpsEnabled?: boolean;
  notes?: string;
  domainDue: string;
  hostingDue: string;
};
type ServiceLetter = {
  id: string;
  date: string;
  client: string;
  subject: string;
  preparedBy: string;
  body: string;
};
type WorkspaceUser = {
  id: string;
  name: string;
  username: string;
  role: string;
  access: string;
  status: 'Active' | 'Inactive';
};
type DraftLine = {
  id: string;
  projectId: string;
  title?: string;
  description: string;
  amount: string;
};
type CalendarEvent = {
  id: string;
  title: string;
  date: string;
  type: string;
  clientId?: string;
  projectId?: string;
  platform?: string;
  count?: number;
  remarks?: string;
  completed?: boolean;
  priority?: 'Low' | 'Medium' | 'High';
  memberId?: string;
};
type RecurringInvoice = {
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
};
type Store = {
  documents: SalesDocument[];
  trashedDocuments: TrashedSalesDocument[];
  activityLog: OfficeActivity[];
  payments: Payment[];
  team: TeamMember[];
  posts: PostPlan[];
  renewals: Renewal[];
  letters: ServiceLetter[];
  users: WorkspaceUser[];
  events: CalendarEvent[];
  recurringInvoices: RecurringInvoice[];
};

const storeKey = 'infonits-finance-office-v1';
const thisMonth = () => today().slice(0, 7);
const addDays = (date: string, days: number) => {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};
const invoiceDueDate = (item: Pick<SalesDocument, 'issueDate' | 'dueDate'>) =>
  item.dueDate || addDays(item.issueDate, 10);
const paidForInvoice = (invoiceId: string, payments: Payment[]) =>
  payments
    .filter(
      (payment) =>
        payment.invoiceId === invoiceId && payment.type === 'Income' && payment.status === 'Paid',
    )
    .reduce((sum, payment) => sum + payment.amount, 0);
const currencies = ['LKR', 'USD', 'GBP', 'EUR', 'AUD', 'CAD', 'INR', 'AED', 'SGD', 'JPY'];
const emptyStore: Store = {
  documents: [],
  trashedDocuments: [],
  activityLog: [],
  payments: [],
  team: [],
  posts: [],
  renewals: [],
  letters: [],
  users: [
    {
      id: 'local-admin',
      name: 'Admin',
      username: 'admin',
      role: 'Admin',
      access: 'Full control',
      status: 'Active',
    },
  ],
  events: [],
  recurringInvoices: [],
};

// All money and date text comes from lib/format so every page matches.
const money = (value: number) => formatMoney(value);
const compactMoney = (value: number) => formatCompactMoney(value);
const lkr = (amount: number, rate: number) => amount * rate;
const clientLabel = (client: ClientRef) => client.company.trim() || client.name;
const clientColors = [
  '#12b8b0',
  '#ef4444',
  '#1b5694',
  '#f59e0b',
  '#ec4899',
  '#2563eb',
  '#16a34a',
  '#334155',
];
const clientColor = (clientId = '') => {
  const hash = [...clientId].reduce((value, character) => value + character.charCodeAt(0), 0);
  return clientColors[hash % clientColors.length];
};
const socialPlatform = (platform: string) => {
  const normalized = platform.toLowerCase();
  if (normalized === 'facebook') return 'Facebook';
  if (normalized === 'tiktok') return 'TikTok';
  return 'Instagram';
};
const readStoredOffice = (): Store => {
  const saved = localStorage.getItem(storeKey);
  if (!saved) return emptyStore;
  const savedStore = JSON.parse(saved) as Partial<Store>;
  const parsed: Store = {
    ...emptyStore,
    ...savedStore,
    documents: savedStore.documents ?? [],
    trashedDocuments: (savedStore.trashedDocuments ?? []).filter(
      (item) => Date.now() - Date.parse(item.deletedAt) < 30 * 86_400_000,
    ),
    activityLog: savedStore.activityLog ?? [],
    posts: (savedStore.posts ?? []).map((item) => ({
      ...item,
      platform: socialPlatform(item.platform),
    })),
    recurringInvoices: savedStore.recurringInvoices ?? [],
  };
  return {
    ...parsed,
    documents: parsed.documents.map((item) => ({
      ...item,
      dueDate: item.kind === 'Invoice' ? invoiceDueDate(item) : item.dueDate,
    })),
  };
};
const platformIcon = (platform: string) => {
  const iconProps = { size: 16, strokeWidth: 2 };
  switch (socialPlatform(platform)) {
    case 'Instagram':
      return <Camera {...iconProps} />;
    case 'Facebook':
      return <ThumbsUp {...iconProps} />;
    case 'TikTok':
      return <Music2 {...iconProps} />;
    default:
      return <Camera {...iconProps} />;
  }
};
const nextNumber = (kind: DocumentKind, documents: SalesDocument[]) => {
  const sequence = documents
    .filter((item) => item.kind === kind)
    .reduce((highest, item) => Math.max(highest, Number(item.number.split('-').at(-1)) || 0), 0);
  return `${kind === 'Invoice' ? 'INV' : 'QUO'}-${new Date().getFullYear()}-${String(
    sequence + 1,
  ).padStart(3, '0')}`;
};
const escapeHtml = (value: string) =>
  value.replace(/[&<>'"]/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;',
    };
    return entities[character];
  });

export function LocalOfficeModule({
  section,
  clients,
  projects,
  expenses,
  rates,
  invoiceDefaults,
  openFormRequest = null,
  onFormRequestHandled,
}: {
  section: OfficeSection;
  clients: ClientRef[];
  projects: ProjectRef[];
  expenses: OperatingExpense[];
  rates: Record<string, number>;
  invoiceDefaults?: { includeBankDetails: boolean; bankDetails: string; notes: string };
  openFormRequest?: OfficeSection | null;
  onFormRequestHandled?: (request: null) => void;
  preview?: boolean;
}) {
  const [store, setStore] = useState<Store>(emptyStore);
  const [loaded, setLoaded] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [search, setSearch] = useState('');
  const cloudHydrating = useRef(false);

  // Read saved data before the first paint so the "Opening module…" placeholder
  // never flashes when switching pages.
  useLayoutEffect(() => {
    try {
      setStore(readStoredOffice());
    } catch {
      setStore(emptyStore);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!loaded) return;
    setStore((current) => {
      const due = current.recurringInvoices.filter(
        (schedule) =>
          schedule.active &&
          schedule.nextRun <= today() &&
          schedule.lastGenerated !== schedule.nextRun,
      );
      if (!due.length) return current;
      let documents = [...current.documents];
      const generatedActivity: OfficeActivity[] = [];
      const recurringInvoices = current.recurringInvoices.map((schedule) => {
        if (!due.some((item) => item.id === schedule.id)) return schedule;
        const runDate = schedule.nextRun;
        documents = [
          {
            id: crypto.randomUUID(),
            kind: 'Invoice',
            number: nextNumber('Invoice', documents),
            clientId: schedule.clientId,
            projectId: schedule.projectId,
            issueDate: runDate,
            dueDate: addDays(runDate, 10),
            amount: schedule.amount,
            currency: schedule.currency,
            exchangeRate: schedule.exchangeRate,
            status: 'Pending',
            description: schedule.description,
            notes: invoiceDefaults?.notes ?? '',
            includeBankDetails: invoiceDefaults?.includeBankDetails ?? false,
            bankDetails: invoiceDefaults?.includeBankDetails
              ? (invoiceDefaults.bankDetails ?? '')
              : '',
          },
          ...documents,
        ];
        generatedActivity.push({
          id: crypto.randomUUID(),
          action: 'Generated',
          entity: 'Recurring invoice',
          recordId: schedule.id,
          label: schedule.description || 'Scheduled invoice',
          occurredAt: new Date().toISOString(),
        });
        let nextRun = advanceRecurringDate(runDate, schedule.frequency);
        while (nextRun <= today()) nextRun = advanceRecurringDate(nextRun, schedule.frequency);
        return { ...schedule, lastGenerated: runDate, nextRun };
      });
      return {
        ...current,
        documents,
        recurringInvoices,
        activityLog: [...generatedActivity, ...current.activityLog].slice(0, 200),
      };
    });
  }, [
    invoiceDefaults?.bankDetails,
    invoiceDefaults?.includeBankDetails,
    invoiceDefaults?.notes,
    loaded,
  ]);

  useEffect(() => {
    if (loaded) {
      if (cloudHydrating.current) cloudHydrating.current = false;
      else {
        localStorage.setItem(storeKey, JSON.stringify(store));
        window.dispatchEvent(new Event('infonits:local-change'));
      }
    }
  }, [loaded, store]);

  useEffect(() => {
    const hydrateFromCloud = () => {
      try {
        cloudHydrating.current = true;
        setStore(readStoredOffice());
      } catch {
        cloudHydrating.current = false;
      }
    };
    const hydrateFromStorage = (event: StorageEvent) => {
      if (event.key === storeKey && event.newValue !== null) hydrateFromCloud();
    };
    window.addEventListener('infonits:cloud-update', hydrateFromCloud);
    window.addEventListener('storage', hydrateFromStorage);
    return () => {
      window.removeEventListener('infonits:cloud-update', hydrateFromCloud);
      window.removeEventListener('storage', hydrateFromStorage);
    };
  }, []);

  useEffect(() => {
    setFormOpen(false);
    setSearch('');
  }, [section]);

  useEffect(() => {
    if (loaded && openFormRequest === section) {
      setFormOpen(true);
      onFormRequestHandled?.(null);
    }
  }, [loaded, onFormRequestHandled, openFormRequest, section]);

  function update<K extends keyof Store>(key: K, value: Store[K]) {
    setStore((current) => ({ ...current, [key]: value }));
  }

  if (!loaded) return <div className="office-loading">Opening module…</div>;

  if (section === 'invoices' || section === 'quotations') {
    const kind: DocumentKind = section === 'invoices' ? 'Invoice' : 'Quotation';
    return (
      <SalesDocuments
        kind={kind}
        items={store.documents.filter((item) => item.kind === kind)}
        allItems={store.documents}
        clients={clients}
        projects={projects}
        rates={rates}
        invoiceDefaults={invoiceDefaults}
        payments={store.payments}
        recurringInvoices={store.recurringInvoices}
        trashedItems={store.trashedDocuments.filter((item) => item.kind === kind)}
        search={search}
        setSearch={setSearch}
        formOpen={formOpen}
        setFormOpen={setFormOpen}
        onChange={(items) =>
          update('documents', [...store.documents.filter((item) => item.kind !== kind), ...items])
        }
        onAllItemsChange={(items) => update('documents', items)}
        onTrashChange={(items) =>
          update('trashedDocuments', [
            ...store.trashedDocuments.filter((item) => item.kind !== kind),
            ...items,
          ])
        }
        onActivity={(activity) =>
          update('activityLog', [activity, ...store.activityLog].slice(0, 200))
        }
        onPaymentsChange={(items) => update('payments', items)}
        onRecurringChange={(items) => update('recurringInvoices', items)}
      />
    );
  }
  if (section === 'payments')
    return (
      <PaymentsModule
        items={store.payments}
        documents={store.documents}
        projects={projects}
        operatingExpenses={expenses}
        rates={rates}
        formOpen={formOpen}
        setFormOpen={setFormOpen}
        onChange={(items) => update('payments', items)}
        onDocumentsChange={(items) => update('documents', items)}
      />
    );
  if (section === 'team')
    return (
      <TeamModule
        items={store.team}
        tasks={store.events}
        search={search}
        setSearch={setSearch}
        formOpen={formOpen}
        setFormOpen={setFormOpen}
        onChange={(items) => update('team', items)}
      />
    );
  if (section === 'posts')
    return (
      <PostsModule
        items={store.posts}
        events={store.events}
        renewals={store.renewals}
        clients={clients}
        projects={projects}
        team={store.team}
        formOpen={formOpen}
        setFormOpen={setFormOpen}
        onChange={(items) => update('posts', items)}
        onEventsChange={(items) => update('events', items)}
      />
    );
  if (section === 'renewals')
    return (
      <RenewalsModule
        items={store.renewals}
        formOpen={formOpen}
        setFormOpen={setFormOpen}
        onChange={(items) => update('renewals', items)}
      />
    );
  if (section === 'documents')
    return (
      <LettersModule
        items={store.letters}
        formOpen={formOpen}
        setFormOpen={setFormOpen}
        onChange={(items) => update('letters', items)}
      />
    );
  if (section === 'users')
    return (
      <UsersModule
        items={store.users}
        formOpen={formOpen}
        setFormOpen={setFormOpen}
        onChange={(items) => update('users', items)}
      />
    );
  if (section === 'todos')
    return (
      <TodoModule
        items={store.events}
        team={store.team}
        clients={clients}
        projects={projects}
        formOpen={formOpen}
        setFormOpen={setFormOpen}
        onChange={(items) => update('events', items)}
      />
    );
  if (section === 'calendar')
    return (
      <CalendarModule
        items={store.events}
        documents={store.documents}
        renewals={store.renewals}
        payments={store.payments}
        projects={projects}
        clients={clients}
        formOpen={formOpen}
        setFormOpen={setFormOpen}
        onChange={(items) => update('events', items)}
      />
    );
  return (
    <ReportsModule
      documents={store.documents}
      payments={store.payments}
      operatingExpenses={expenses}
      posts={store.posts}
      projects={projects}
      clients={clients}
      recurringInvoices={store.recurringInvoices}
      activityLog={store.activityLog}
    />
  );
}

function ModuleHeader({
  eyebrow,
  title,
  subtitle,
  action,
  onAction,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  action?: string;
  onAction?: () => void;
  children?: React.ReactNode;
}) {
  return (
    <>
      <section className="local-titlebar office-titlebar">
        <div>
          <span className="local-eyebrow">{eyebrow}</span>
          <PageTitle>{title}</PageTitle>
          <p>{subtitle}</p>
        </div>
        <div className="local-actions">
          {children}
          {action && onAction && (
            <button className="button button-primary" onClick={onAction}>
              <Plus size={16} /> {action}
            </button>
          )}
        </div>
      </section>
    </>
  );
}

function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <label className="office-search">
      <Search size={17} />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
    </label>
  );
}

function Empty({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="office-empty">
      <span>{icon}</span>
      <strong>{title}</strong>
      <p>{text}</p>
    </div>
  );
}

function PaginationControls({
  page,
  pageCount,
  onPageChange,
}: {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
}) {
  if (pageCount <= 1) return null;
  return (
    <nav className="local-invoice-pagination standalone" aria-label="List pagination">
      <button
        type="button"
        disabled={page === 0}
        onClick={() => onPageChange(Math.max(0, page - 1))}
      >
        Previous
      </button>
      <span>
        Page {page + 1} of {pageCount}
      </span>
      <button
        type="button"
        disabled={page >= pageCount - 1}
        onClick={() => onPageChange(Math.min(pageCount - 1, page + 1))}
      >
        Next
      </button>
    </nav>
  );
}

function MonthCalendar({
  month,
  events,
  onDateClick,
  onEventClick,
  compact = false,
}: {
  month: string;
  events: CalendarEvent[];
  onDateClick: (date: string) => void;
  onEventClick?: (event: CalendarEvent) => void;
  compact?: boolean;
}) {
  const [year, monthNumber] = month.split('-').map(Number);
  const firstWeekday = new Date(year, monthNumber - 1, 1).getDay();
  const daysInMonth = new Date(year, monthNumber, 0).getDate();
  const cells = Array.from({ length: firstWeekday + daysInMonth }, (_, index) =>
    index < firstWeekday ? null : index - firstWeekday + 1,
  );
  const eventsByDate = new Map<string, CalendarEvent[]>();
  events.forEach((event) => {
    const current = eventsByDate.get(event.date) ?? [];
    current.push(event);
    eventsByDate.set(event.date, current);
  });
  return (
    <div className={`office-month-grid ${compact ? 'compact' : ''}`}>
      <div className="office-post-weekdays" aria-hidden="true">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="office-post-days">
        {cells.map((day, index) => {
          if (!day) return <span className="is-blank" key={`blank-${index}`} />;
          const date = `${month}-${String(day).padStart(2, '0')}`;
          const dayEvents = eventsByDate.get(date) ?? [];
          return (
            <div key={date} className={`office-calendar-day ${date === today() ? 'is-today' : ''}`}>
              <button
                type="button"
                className="office-calendar-date-hit"
                onClick={() => onDateClick(date)}
                aria-label={`Add event on ${date}`}
              >
                <b>{day}</b>
              </button>
              {dayEvents.slice(0, compact ? 3 : 2).map((event) => (
                <button
                  type="button"
                  key={event.id}
                  title={`View ${event.title}`}
                  aria-label={`View ${event.title}`}
                  className={`office-calendar-event ${event.type.toLowerCase()}`}
                  style={
                    event.type === 'Post' && event.clientId
                      ? { backgroundColor: clientColor(event.clientId), color: '#fff' }
                      : undefined
                  }
                  onClick={() => onEventClick?.(event)}
                >
                  {compact ? '' : event.title}
                </button>
              ))}
              {dayEvents.length > (compact ? 3 : 2) && (
                <small>+{dayEvents.length - (compact ? 3 : 2)} more</small>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CalendarEventModal({
  initialDate,
  initialEvent,
  dateEvents = [],
  readOnly = false,
  postMode = false,
  clients = [],
  projects = [],
  onClose,
  onSave,
  onDelete,
  onSelectEvent,
}: {
  initialDate: string;
  initialEvent?: CalendarEvent;
  dateEvents?: CalendarEvent[];
  readOnly?: boolean;
  postMode?: boolean;
  clients?: ClientRef[];
  projects?: ProjectRef[];
  onClose: () => void;
  onSave: (event: Omit<CalendarEvent, 'id'>) => void;
  onDelete?: () => void;
  onSelectEvent?: (event: CalendarEvent) => void;
}) {
  const [draft, setDraft] = useState({
    title: initialEvent?.title ?? '',
    date: initialEvent?.date ?? initialDate,
    type: initialEvent?.type ?? (postMode ? 'Post' : 'Task'),
    clientId: initialEvent?.clientId ?? '',
    projectId: initialEvent?.projectId ?? '',
    platform: initialEvent?.platform ?? 'Instagram',
    count: String(initialEvent?.count ?? 1),
    remarks: initialEvent?.remarks ?? '',
  });
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (readOnly) return;
    if (!draft.title.trim()) return;
    onSave({
      title: draft.title.trim(),
      date: draft.date,
      type: postMode ? 'Post' : draft.type,
      clientId: draft.clientId || undefined,
      projectId: draft.projectId || undefined,
      platform: postMode ? draft.platform : undefined,
      count: postMode ? Math.max(1, Number(draft.count) || 1) : undefined,
      remarks: draft.remarks.trim() || undefined,
    });
  };
  return (
    <FormModal
      title={initialEvent?.id ? 'Event details' : postMode ? 'Add posted update' : 'Add event'}
      subtitle={
        readOnly
          ? 'This item is managed from its original invoice or renewal record.'
          : postMode
            ? 'Record content for the selected date.'
            : 'Add a reminder to your calendar.'
      }
      icon={<CalendarDays size={19} />}
      className="office-event-modal"
      onClose={onClose}
    >
      <form className="office-event-form" onSubmit={submit}>
        <label className="wide">
          <span>{postMode ? 'Update title' : 'Event'} *</span>
          <input
            autoFocus
            disabled={readOnly}
            required
            placeholder={postMode ? 'e.g. Published campaign reel' : 'e.g. Client review meeting'}
            value={draft.title}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          />
        </label>
        <label>
          <span>Date</span>
          <input
            type="date"
            disabled={readOnly}
            value={draft.date}
            onChange={(event) => setDraft({ ...draft, date: event.target.value })}
          />
        </label>
        {postMode ? (
          <>
            <label>
              <span>Client</span>
              <select
                disabled={readOnly}
                value={draft.clientId}
                onChange={(event) => setDraft({ ...draft, clientId: event.target.value })}
              >
                <option value="">Select client</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {clientLabel(client)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Project</span>
              <select
                disabled={readOnly}
                value={draft.projectId}
                onChange={(event) => setDraft({ ...draft, projectId: event.target.value })}
              >
                <option value="">Select project</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.project}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Platform</span>
              <select
                disabled={readOnly}
                value={draft.platform}
                onChange={(event) => setDraft({ ...draft, platform: event.target.value })}
              >
                <option>Instagram</option>
                <option>Facebook</option>
                <option>TikTok</option>
                <option>Other</option>
              </select>
            </label>
            <label>
              <span>Post count</span>
              <input
                disabled={readOnly}
                type="number"
                min="1"
                value={draft.count}
                onChange={(event) => setDraft({ ...draft, count: event.target.value })}
              />
            </label>
          </>
        ) : (
          <label>
            <span>Type</span>
            <select
              disabled={readOnly}
              value={draft.type}
              onChange={(event) => setDraft({ ...draft, type: event.target.value })}
            >
              <option>Task</option>
              <option>Meeting</option>
              <option>Reminder</option>
              <option>Holiday</option>
              <option>Post</option>
            </select>
          </label>
        )}
        <label className="wide">
          <span>Notes</span>
          <textarea
            disabled={readOnly}
            rows={3}
            value={draft.remarks}
            onChange={(event) => setDraft({ ...draft, remarks: event.target.value })}
            placeholder="Optional details"
          />
        </label>
        {dateEvents.length > 0 && (
          <section className="office-event-day-list" aria-label={`Events on ${draft.date}`}>
            <div>
              <strong>Events on {formatDate(draft.date)}</strong>
              <small>{dateEvents.length} scheduled</small>
            </div>
            <div>
              {dateEvents.map((event) => (
                <button
                  type="button"
                  key={event.id}
                  className={event.id === initialEvent?.id ? 'active' : ''}
                  onClick={() => onSelectEvent?.(event)}
                >
                  <span className={event.type.toLowerCase()} />
                  <b>{event.title}</b>
                  <small>{event.type}</small>
                </button>
              ))}
            </div>
          </section>
        )}
        <footer>
          {onDelete && !readOnly && (
            <button className="button office-danger-button" type="button" onClick={onDelete}>
              <Trash2 size={16} /> Delete
            </button>
          )}
          <button className="button button-outline" type="button" onClick={onClose}>
            Cancel
          </button>
          {!readOnly && (
            <button className="button button-primary" type="submit">
              <Check size={16} /> {initialEvent ? 'Save changes' : 'Save'}
            </button>
          )}
        </footer>
      </form>
    </FormModal>
  );
}

function SalesDocuments({
  kind,
  items,
  allItems,
  clients,
  projects,
  rates,
  invoiceDefaults,
  payments,
  recurringInvoices,
  trashedItems,
  search,
  setSearch,
  formOpen,
  setFormOpen,
  onChange,
  onAllItemsChange,
  onTrashChange,
  onActivity,
  onPaymentsChange,
  onRecurringChange,
}: {
  kind: DocumentKind;
  items: SalesDocument[];
  allItems: SalesDocument[];
  clients: ClientRef[];
  projects: ProjectRef[];
  rates: Record<string, number>;
  invoiceDefaults?: { includeBankDetails: boolean; bankDetails: string; notes: string };
  payments: Payment[];
  recurringInvoices: RecurringInvoice[];
  trashedItems: TrashedSalesDocument[];
  search: string;
  setSearch: (value: string) => void;
  formOpen: boolean;
  setFormOpen: (value: boolean) => void;
  onChange: (items: SalesDocument[]) => void;
  onAllItemsChange: (items: SalesDocument[]) => void;
  onTrashChange: (items: TrashedSalesDocument[]) => void;
  onActivity: (activity: OfficeActivity) => void;
  onPaymentsChange: (items: Payment[]) => void;
  onRecurringChange: (items: RecurringInvoice[]) => void;
}) {
  function newDocumentDraft() {
    const issueDate = today();
    return {
      clientId: '',
      projectId: '',
      issueDate,
      serviceMonth: '',
      dueDate: addDays(issueDate, kind === 'Quotation' ? 30 : 10),
      amount: '',
      currency: 'LKR',
      status: kind === 'Invoice' ? 'Pending' : 'Draft',
      taxRate: '0',
      discount: '0',
      advance: '0',
      description: '',
      notes:
        kind === 'Invoice'
          ? (invoiceDefaults?.notes ?? 'Payment is due within 10 days of the invoice date.')
          : '',
      includeBankDetails: kind === 'Invoice' && (invoiceDefaults?.includeBankDetails ?? false),
      bankDetails: kind === 'Invoice' ? (invoiceDefaults?.bankDetails ?? '') : '',
      extraLines: [] as DraftLine[],
      subject: '',
      summary: '',
      lineTitle: '',
    };
  }

  const [draft, setDraft] = useState(newDocumentDraft);
  const [preview, setPreview] = useState<SalesDocument | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [paymentTarget, setPaymentTarget] = useState<SalesDocument | null>(null);
  const [reminderTarget, setReminderTarget] = useState<SalesDocument | null>(null);
  const [reminderCopied, setReminderCopied] = useState(false);
  const [reminderTone, setReminderTone] = useState<'friendly' | 'firm' | 'final'>('friendly');
  const [reminderText, setReminderText] = useState('');
  const [reminderBusy, setReminderBusy] = useState(false);
  const [reminderError, setReminderError] = useState('');
  const [paymentDraft, setPaymentDraft] = useState({ amount: '', date: today(), note: '' });
  const [recurringOpen, setRecurringOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [recurringDraft, setRecurringDraft] = useState({
    clientId: '',
    projectId: '',
    amount: '',
    currency: 'LKR',
    frequency: 'Monthly' as RecurringInvoice['frequency'],
    nextRun: today(),
    description: '',
  });
  const names = new Map(clients.map((client) => [client.id, clientLabel(client)]));
  const clientDetails = new Map(clients.map((client) => [client.id, client]));
  const projectNames = new Map(projects.map((project) => [project.id, project.project]));

  function draftFromDocument(item: SalesDocument) {
    const [firstLine, ...otherLines] = item.items?.length ? item.items : [];
    return {
      clientId: item.clientId,
      projectId: item.projectId,
      issueDate: item.issueDate,
      serviceMonth: item.serviceMonth ?? '',
      dueDate: item.dueDate,
      amount: String(firstLine ? firstLine.amount : item.amount),
      currency: item.currency,
      status: item.status,
      taxRate: String(item.taxRate ?? 0),
      discount: String(item.discount ?? 0),
      advance: String(item.advance ?? 0),
      description: firstLine ? firstLine.description : (item.description ?? ''),
      notes: item.notes ?? '',
      includeBankDetails: item.includeBankDetails ?? false,
      bankDetails: item.bankDetails ?? '',
      extraLines: otherLines.map((line) => ({
        id: line.id,
        projectId: line.projectId,
        title: line.title && line.title !== projectNames.get(line.projectId) ? line.title : '',
        description: line.description,
        amount: String(line.amount),
      })),
      subject: item.subject ?? '',
      summary: item.summary ?? '',
      lineTitle:
        firstLine?.title && firstLine.title !== projectNames.get(item.projectId)
          ? firstLine.title
          : '',
    };
  }

  function addInvoiceLine(projectId = '') {
    const project = projects.find((item) => item.id === projectId);
    setDraft((current) => ({
      ...current,
      extraLines: [
        ...current.extraLines,
        {
          id: crypto.randomUUID(),
          projectId,
          title: '',
          description: project?.note ?? '',
          amount: project ? String(Math.max(0, project.value - (project.discount ?? 0))) : '',
        },
      ],
    }));
  }
  function updateInvoiceLine(id: string, patch: Partial<DraftLine>) {
    setDraft((current) => ({
      ...current,
      extraLines: current.extraLines.map((line) => {
        if (line.id !== id) return line;
        const next = { ...line, ...patch };
        if (patch.projectId !== undefined) {
          const project = projects.find((item) => item.id === patch.projectId);
          if (project) {
            next.description = project.note ?? next.description;
            next.amount = String(Math.max(0, project.value - (project.discount ?? 0)));
          }
        }
        return next;
      }),
    }));
  }
  function removeInvoiceLine(id: string) {
    setDraft((current) => ({
      ...current,
      extraLines: current.extraLines.filter((line) => line.id !== id),
    }));
  }

  function applyProject(projectId: string) {
    const project = projects.find((item) => item.id === projectId);
    setDraft((current) =>
      project
        ? {
            ...current,
            projectId,
            clientId: project.clientId || current.clientId,
            amount: String(project.value),
            currency: project.currency,
            description: project.note ?? '',
            discount: String(project.discount ?? 0),
            advance: String(project.recurring ? 0 : (project.advance ?? 0)),
          }
        : { ...current, projectId },
    );
  }

  useEffect(() => {
    if (kind !== 'Invoice') return;
    try {
      const saved = localStorage.getItem('infonits-invoice-draft');
      if (!saved) return;
      const seed = JSON.parse(saved) as Partial<typeof draft>;
      setDraft((current) => ({ ...current, ...seed, status: 'Pending' }));
      localStorage.removeItem('infonits-invoice-draft');
      setFormOpen(true);
    } catch {
      localStorage.removeItem('infonits-invoice-draft');
    }
  }, [kind, setFormOpen]);
  useEffect(() => setStatusFilter('All'), [kind]);
  useEffect(() => {
    const editId = localStorage.getItem('infonits-invoice-edit-id');
    const viewId = localStorage.getItem('infonits-invoice-view-id');
    const editItem = items.find((item) => item.id === editId);
    const viewItem = items.find((item) => item.id === viewId);
    if (editItem) {
      setDraft(draftFromDocument(editItem));
      setEditingId(editItem.id);
      setFormOpen(true);
    }
    if (viewItem) setPreview(viewItem);
    localStorage.removeItem('infonits-invoice-edit-id');
    localStorage.removeItem('infonits-invoice-view-id');
  }, [items, setFormOpen]);
  const paidByInvoice = invoicePaymentsById(payments);
  const documentSearch = search.trim().toLowerCase();
  const invoiceDate = today();
  const normalizedItems = items.map((item) =>
    item.kind === 'Invoice'
      ? {
          ...item,
          status: resolveInvoiceStatus(item, invoiceDate, paidByInvoice.get(item.id) ?? 0),
        }
      : item,
  );
  const visible = normalizedItems.filter(
    (item) =>
      (statusFilter === 'All' || item.status === statusFilter) &&
      `${item.number} ${names.get(item.clientId) ?? ''} ${projectNames.get(item.projectId) ?? ''}`
        .toLowerCase()
        .includes(documentSearch),
  );
  const pageCount = Math.max(1, Math.ceil(visible.length / 10));
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = visible.slice(safePage * 10, safePage * 10 + 10);
  const invoiceSummary = normalizedItems.reduce(
    (summary, item) => {
      const total = documentTotal(item);
      const value = lkr(total, item.exchangeRate);
      const received = lkr(Math.min(total, paidByInvoice.get(item.id) ?? 0), item.exchangeRate);
      return {
        billed: summary.billed + value,
        paid: summary.paid + (received || (item.status === 'Paid' ? value : 0)),
        pending:
          summary.pending +
          (item.status === 'Pending' || item.status === 'Sent' || item.status === 'Partial'
            ? Math.max(0, value - received)
            : 0),
        overdue: summary.overdue + (item.status === 'Overdue' ? Math.max(0, value - received) : 0),
      };
    },
    { billed: 0, paid: 0, pending: 0, overdue: 0 },
  );
  const statusCounts = normalizedItems.reduce(
    (counts, item) => ({ ...counts, [item.status]: (counts[item.status] ?? 0) + 1 }),
    {} as Record<string, number>,
  );
  const invoiceCountLabel = (count: number) => `${count} ${count === 1 ? 'invoice' : 'invoices'}`;
  function resetDocumentForm(open: boolean) {
    setDraft(newDocumentDraft());
    setEditingId('');
    setFormOpen(open);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const firstAmount = Number(draft.amount);
    const extraLines = draft.extraLines
      .map((line) => ({ ...line, value: Number(line.amount) }))
      .filter((line) => line.projectId || line.value > 0);
    if (extraLines.some((line) => !Number.isFinite(line.value) || line.value <= 0)) return;
    const amount = firstAmount + extraLines.reduce((sum, line) => sum + line.value, 0);
    if (!draft.clientId || !draft.issueDate || !Number.isFinite(firstAmount) || firstAmount <= 0)
      return;
    const lineItems: InvoiceLine[] | undefined =
      extraLines.length || draft.lineTitle.trim() || kind === 'Quotation'
        ? [
            {
              id: 'line-1',
              projectId: draft.projectId,
              title:
                draft.lineTitle.trim() ||
                projectNames.get(draft.projectId) ||
                'Professional services',
              description: draft.description.trim(),
              amount: firstAmount,
            },
            ...extraLines.map((line) => ({
              id: line.id,
              projectId: line.projectId,
              title:
                line.title?.trim() || projectNames.get(line.projectId) || 'Additional services',
              description: line.description.trim(),
              amount: line.value,
            })),
          ]
        : undefined;
    const existing = items.find((item) => item.id === editingId);
    const nextDocument: SalesDocument = {
      ...existing,
      id: existing?.id ?? crypto.randomUUID(),
      kind,
      number: existing?.number ?? nextNumber(kind, allItems),
      clientId: draft.clientId,
      projectId: draft.projectId,
      items: lineItems,
      issueDate: draft.issueDate,
      serviceMonth:
        kind === 'Invoice' && /^\d{4}-(0[1-9]|1[0-2])$/.test(draft.serviceMonth)
          ? draft.serviceMonth
          : undefined,
      dueDate:
        kind !== 'Invoice' || existing?.issueDate === draft.issueDate
          ? draft.dueDate
          : addDays(draft.issueDate, 10),
      amount,
      currency: draft.currency,
      exchangeRate: draft.currency === 'LKR' ? 1 : (rates[draft.currency] ?? 1),
      status: kind === 'Invoice' && existing ? existing.status : draft.status,
      taxRate: Number(draft.taxRate) || 0,
      discount: Number(draft.discount) || 0,
      advance: Number(draft.advance) || 0,
      description: draft.description.trim(),
      notes: draft.notes.trim(),
      includeBankDetails: draft.includeBankDetails,
      bankDetails: draft.includeBankDetails ? draft.bankDetails.trim() : '',
      subject: kind === 'Quotation' ? draft.subject.trim() || undefined : existing?.subject,
      summary: kind === 'Quotation' ? draft.summary.trim() || undefined : existing?.summary,
    };
    onChange(
      existing
        ? items.map((item) => (item.id === existing.id ? nextDocument : item))
        : [nextDocument, ...items],
    );
    onActivity({
      id: crypto.randomUUID(),
      action: existing ? 'Updated' : 'Created',
      entity: kind,
      recordId: nextDocument.id,
      label: nextDocument.number,
      occurredAt: new Date().toISOString(),
    });
    resetDocumentForm(false);
  }

  function moveToTrash(item: SalesDocument) {
    onChange(items.filter((document) => document.id !== item.id));
    onTrashChange([{ ...item, deletedAt: new Date().toISOString() }, ...trashedItems]);
    onActivity({
      id: crypto.randomUUID(),
      action: 'Deleted',
      entity: item.kind,
      recordId: item.id,
      label: item.number,
      occurredAt: new Date().toISOString(),
    });
  }

  function restoreDocument(item: TrashedSalesDocument) {
    const document: Partial<TrashedSalesDocument> = { ...item };
    delete document.deletedAt;
    onAllItemsChange([document as SalesDocument, ...allItems]);
    onTrashChange(trashedItems.filter((trashed) => trashed.id !== item.id));
    onActivity({
      id: crypto.randomUUID(),
      action: 'Restored',
      entity: item.kind,
      recordId: item.id,
      label: item.number,
      occurredAt: new Date().toISOString(),
    });
  }

  function createFromAiDraft(
    aiDraft: QuotationDraft,
    options: { clientId: string; currency: string },
  ) {
    const fields = quotationFromDraft(aiDraft, { issueDate: today() });
    const document: SalesDocument = {
      id: crypto.randomUUID(),
      kind: 'Quotation',
      number: nextNumber('Quotation', allItems),
      clientId: options.clientId,
      projectId: '',
      items: fields.items,
      issueDate: fields.issueDate,
      dueDate: fields.dueDate,
      amount: fields.amount,
      currency: options.currency,
      exchangeRate: options.currency === 'LKR' ? 1 : (rates[options.currency] ?? 1),
      status: 'Draft',
      taxRate: fields.taxRate,
      discount: fields.discount,
      advance: 0,
      description: fields.description,
      notes: fields.notes,
      includeBankDetails: false,
      bankDetails: '',
      subject: fields.subject || undefined,
      summary: fields.summary || undefined,
    };
    onChange([document, ...items]);
    onActivity({
      id: crypto.randomUUID(),
      action: 'Created',
      entity: 'Quotation',
      recordId: document.id,
      label: document.number,
      occurredAt: new Date().toISOString(),
    });
    setComposerOpen(false);
    setPreview(document);
  }

  function convertQuotation(item: SalesDocument) {
    if (kind !== 'Quotation' || allItems.some((document) => document.sourceQuotationId === item.id))
      return;
    const invoice: SalesDocument = {
      ...item,
      id: crypto.randomUUID(),
      kind: 'Invoice',
      number: nextNumber('Invoice', allItems),
      issueDate: today(),
      dueDate: addDays(today(), 10),
      status: 'Pending',
      notes: invoiceDefaults?.notes ?? '',
      includeBankDetails: invoiceDefaults?.includeBankDetails ?? false,
      bankDetails: invoiceDefaults?.includeBankDetails ? (invoiceDefaults.bankDetails ?? '') : '',
      sourceQuotationId: item.id,
    };
    onAllItemsChange([
      invoice,
      ...allItems.map((document) =>
        document.id === item.id ? { ...document, status: 'Accepted' } : document,
      ),
    ]);
    onActivity({
      id: crypto.randomUUID(),
      action: 'Converted',
      entity: 'Quotation',
      recordId: item.id,
      label: `${item.number} → ${invoice.number}`,
      occurredAt: new Date().toISOString(),
    });
  }

  function editDocument(item: SalesDocument) {
    setDraft(draftFromDocument(item));
    setEditingId(item.id);
    setFormOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function recordInvoicePayment(event: React.FormEvent) {
    event.preventDefault();
    if (!paymentTarget) return;
    const amount = Number(paymentDraft.amount);
    const total = documentTotal(paymentTarget);
    const alreadyPaid = paidForInvoice(paymentTarget.id, payments);
    const remaining = Math.max(0, total - alreadyPaid);
    if (!Number.isFinite(amount) || amount <= 0 || amount > remaining) return;
    const receiptNumber = `REC-${new Date().getFullYear()}-${String(
      payments.filter((item) => item.receiptNumber).length + 1,
    ).padStart(3, '0')}`;
    const nextPayments: Payment[] = [
      {
        id: crypto.randomUUID(),
        type: 'Income',
        category: 'Invoice payment',
        note: paymentDraft.note.trim() || `${paymentTarget.number} payment`,
        amount,
        currency: paymentTarget.currency,
        exchangeRate: paymentTarget.exchangeRate,
        date: paymentDraft.date,
        status: 'Paid',
        invoiceId: paymentTarget.id,
        projectId: paymentTarget.projectId,
        receiptNumber,
      },
      ...payments,
    ];
    onPaymentsChange(nextPayments);
    const nextPaid = alreadyPaid + amount;
    onChange(
      items.map((item) =>
        item.id === paymentTarget.id
          ? { ...item, status: nextPaid >= total ? 'Paid' : 'Partial' }
          : item,
      ),
    );
    setPaymentTarget(null);
    setPaymentDraft({ amount: '', date: today(), note: '' });
  }

  function paymentReminder(item: SalesDocument) {
    const client = clientDetails.get(item.clientId);
    const balance = Math.max(0, documentTotal(item) - paidForInvoice(item.id, payments));
    return `Hello ${client?.name || client?.company || 'there'}, this is a friendly reminder that invoice ${item.number} has a balance of ${item.currency} ${formatNumber(balance)} due on ${formatDate(item.dueDate)}. Please let us know once payment has been arranged. Thank you, Infonits.`;
  }

  async function copyReminder(item: SalesDocument) {
    await navigator.clipboard.writeText(reminderText || paymentReminder(item));
    setReminderCopied(true);
    window.setTimeout(() => setReminderCopied(false), 1800);
  }

  async function generatePaymentReminder(item: SalesDocument) {
    const client = clientDetails.get(item.clientId);
    const balance = Math.max(0, documentTotal(item) - paidForInvoice(item.id, payments));
    setReminderBusy(true);
    setReminderError('');
    try {
      const response = await fetch('/api/ai/payment-reminder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tone: reminderTone,
          client: { name: client?.name ?? '', company: client?.company ?? '' },
          invoice: {
            number: item.number,
            currency: item.currency,
            balance,
            dueDate: item.dueDate,
          },
        }),
      });
      const data = (await response.json()) as { message?: string; error?: string };
      if (!response.ok || !data.message) throw new Error(data.error || 'AI reminder unavailable.');
      setReminderText(data.message);
    } catch (caught) {
      setReminderError(caught instanceof Error ? caught.message : 'AI reminder unavailable.');
    } finally {
      setReminderBusy(false);
    }
  }
  function saveRecurringInvoice(event: React.FormEvent) {
    event.preventDefault();
    const amount = Number(recurringDraft.amount);
    if (!recurringDraft.clientId || !Number.isFinite(amount) || amount <= 0) return;
    onRecurringChange([
      {
        id: crypto.randomUUID(),
        clientId: recurringDraft.clientId,
        projectId: recurringDraft.projectId,
        amount,
        currency: recurringDraft.currency,
        exchangeRate: recurringDraft.currency === 'LKR' ? 1 : (rates[recurringDraft.currency] ?? 1),
        frequency: recurringDraft.frequency,
        nextRun: recurringDraft.nextRun,
        description: recurringDraft.description.trim(),
        active: true,
      },
      ...recurringInvoices,
    ]);
    setRecurringDraft({
      clientId: '',
      projectId: '',
      amount: '',
      currency: 'LKR',
      frequency: 'Monthly',
      nextRun: today(),
      description: '',
    });
  }
  function statusSelectFor(item: SalesDocument) {
    return (
      <StatusSelect
        className={`office-status ${item.status.toLowerCase()}`}
        aria-label={`Status for ${item.number}`}
        value={kind === 'Invoice' ? (item.statusOverride ?? automaticInvoiceStatus) : item.status}
        displayLabel={item.status}
        onChange={(e) => {
          const value = e.target.value;
          onChange(
            items.map((x) => {
              if (x.id !== item.id) return x;
              return kind === 'Invoice'
                ? { ...x, statusOverride: invoiceStatusOverride(value) }
                : { ...x, status: value };
            }),
          );
          onActivity({
            id: crypto.randomUUID(),
            action: 'Updated',
            entity: item.kind,
            recordId: item.id,
            label: `${item.number} · ${value === automaticInvoiceStatus ? 'Automatic status' : value}`,
            occurredAt: new Date().toISOString(),
          });
        }}
      >
        {kind === 'Invoice' && (
          <option value={automaticInvoiceStatus}>
            {item.statusOverride ? 'Auto' : `Auto · ${item.status}`}
          </option>
        )}
        {(kind === 'Invoice' ? invoiceStatuses : ['Draft', 'Sent', 'Accepted', 'Declined']).map(
          (s) => (
            <option key={s}>{s}</option>
          ),
        )}
      </StatusSelect>
    );
  }

  return (
    <>
      <ModuleHeader
        eyebrow="SALES"
        title={`${kind}s`}
        subtitle={`Create and track client ${kind.toLowerCase()}s in one clear list.`}
        action={`New ${kind.toLowerCase()}`}
        onAction={() => resetDocumentForm(true)}
      >
        {kind === 'Quotation' && (
          <button
            className="button quo-ai-button"
            type="button"
            onClick={() => setComposerOpen(true)}
          >
            <Sparkles size={16} /> Write with AI
          </button>
        )}
        <button className="button button-outline" type="button" onClick={() => setTrashOpen(true)}>
          <Archive size={16} /> Trash {trashedItems.length ? `(${trashedItems.length})` : ''}
        </button>
        {kind === 'Invoice' && (
          <button
            className="button button-outline"
            type="button"
            onClick={() => setRecurringOpen((open) => !open)}
          >
            <Repeat2 size={16} /> Recurring
          </button>
        )}
      </ModuleHeader>
      {kind === 'Quotation' && composerOpen && (
        <QuotationComposer
          clients={clients.map((client) => ({ id: client.id, label: clientLabel(client) }))}
          currencies={currencies}
          recentWork={items.slice(0, 12).map((item) => ({
            title: item.subject || item.items?.[0]?.title || item.description || item.number,
            amount: item.amount,
            currency: item.currency,
          }))}
          onCreate={createFromAiDraft}
          onClose={() => setComposerOpen(false)}
        />
      )}
      {kind === 'Invoice' && recurringOpen && (
        <section className="recurring-invoice-panel">
          <header>
            <div>
              <h2>Recurring invoices</h2>
              <p>Create the next invoice automatically on its scheduled date.</p>
            </div>
            <span>{recurringInvoices.filter((item) => item.active).length} active</span>
          </header>
          <form className="recurring-invoice-form" onSubmit={saveRecurringInvoice}>
            <label>
              <span>Client *</span>
              <select
                required
                value={recurringDraft.clientId}
                onChange={(event) =>
                  setRecurringDraft({ ...recurringDraft, clientId: event.target.value })
                }
              >
                <option value="">Choose client</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {clientLabel(client)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Project</span>
              <select
                value={recurringDraft.projectId}
                onChange={(event) =>
                  setRecurringDraft({ ...recurringDraft, projectId: event.target.value })
                }
              >
                <option value="">No project</option>
                {projects
                  .filter(
                    (project) =>
                      !recurringDraft.clientId || project.clientId === recurringDraft.clientId,
                  )
                  .map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.project}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              <span>Amount *</span>
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={recurringDraft.amount}
                onChange={(event) =>
                  setRecurringDraft({ ...recurringDraft, amount: event.target.value })
                }
              />
            </label>
            <label>
              <span>Currency</span>
              <select
                value={recurringDraft.currency}
                onChange={(event) =>
                  setRecurringDraft({ ...recurringDraft, currency: event.target.value })
                }
              >
                {currencies.map((currency) => (
                  <option key={currency}>{currency}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Frequency</span>
              <select
                value={recurringDraft.frequency}
                onChange={(event) =>
                  setRecurringDraft({
                    ...recurringDraft,
                    frequency: event.target.value as RecurringInvoice['frequency'],
                  })
                }
              >
                {recurringFrequencies.map((frequency) => (
                  <option key={frequency}>{frequency}</option>
                ))}
              </select>
            </label>
            {recurringDraft.frequency === 'Twice a month' && (
              <p className="recurring-hint wide">
                An invoice for this amount is created on the chosen date and again 15 days later,
                every month. Enter the amount for one half (for example half of the monthly
                maintenance fee).
              </p>
            )}
            <label>
              <span>Next invoice</span>
              <input
                required
                type="date"
                value={recurringDraft.nextRun}
                onChange={(event) =>
                  setRecurringDraft({ ...recurringDraft, nextRun: event.target.value })
                }
              />
            </label>
            <label className="wide">
              <span>Description</span>
              <input
                value={recurringDraft.description}
                onChange={(event) =>
                  setRecurringDraft({ ...recurringDraft, description: event.target.value })
                }
                placeholder="Monthly support, hosting or retainer"
              />
              <DescriptionAssistant
                value={recurringDraft.description}
                context="recurring invoice description"
                onChange={(description) => setRecurringDraft({ ...recurringDraft, description })}
              />
            </label>
            <button className="button button-primary" type="submit">
              <Plus size={16} /> Add schedule
            </button>
          </form>
          {recurringInvoices.length > 0 && (
            <div className="recurring-invoice-list">
              {recurringInvoices.map((schedule) => (
                <article key={schedule.id}>
                  <span className={schedule.active ? 'active' : ''}>
                    <Repeat2 size={16} />
                  </span>
                  <div>
                    <strong>{names.get(schedule.clientId) ?? 'Unknown client'}</strong>
                    <small>
                      {schedule.description ||
                        projectNames.get(schedule.projectId) ||
                        'Recurring invoice'}{' '}
                      · {schedule.frequency} · next {formatDate(schedule.nextRun)}
                    </small>
                  </div>
                  <b>{formatMoney(schedule.amount, schedule.currency)}</b>
                  <button
                    type="button"
                    className="button button-outline"
                    onClick={() =>
                      onRecurringChange(
                        recurringInvoices.map((item) =>
                          item.id === schedule.id ? { ...item, active: !item.active } : item,
                        ),
                      )
                    }
                  >
                    {schedule.active ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    type="button"
                    className="local-delete"
                    aria-label="Delete recurring invoice"
                    onClick={() =>
                      onRecurringChange(recurringInvoices.filter((item) => item.id !== schedule.id))
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
      {kind === 'Invoice' && (
        <>
          <section className="invoice-kpis" aria-label="Invoice totals">
            <article className="amber">
              <div className="invoice-kpi-copy">
                <span>Total billed</span>
                <strong title={money(invoiceSummary.billed)}>
                  {compactMoney(invoiceSummary.billed)}
                </strong>
                <small>{invoiceCountLabel(normalizedItems.length)}</small>
              </div>
              <button
                className="invoice-kpi-hit"
                aria-label="Show all billed invoices"
                onClick={() => setStatusFilter('All')}
              />
            </article>
            <article className="green">
              <div className="invoice-kpi-copy">
                <span>Paid</span>
                <strong title={money(invoiceSummary.paid)}>
                  {compactMoney(invoiceSummary.paid)}
                </strong>
                <small>{invoiceCountLabel(statusCounts.Paid ?? 0)}</small>
              </div>
              <button
                className="invoice-kpi-hit"
                aria-label="Show paid invoices"
                onClick={() => setStatusFilter('Paid')}
              />
            </article>
            <article className="red">
              <div className="invoice-kpi-copy">
                <span>Pending</span>
                <strong title={money(invoiceSummary.pending)}>
                  {compactMoney(invoiceSummary.pending)}
                </strong>
                <small>
                  {invoiceCountLabel((statusCounts.Pending ?? 0) + (statusCounts.Sent ?? 0))}
                </small>
              </div>
              <button
                className="invoice-kpi-hit"
                aria-label="Show pending invoices"
                onClick={() => setStatusFilter('Pending')}
              />
            </article>
            <article className="purple">
              <div className="invoice-kpi-copy">
                <span>Overdue</span>
                <strong title={money(invoiceSummary.overdue)}>
                  {compactMoney(invoiceSummary.overdue)}
                </strong>
                <small>{invoiceCountLabel(statusCounts.Overdue ?? 0)}</small>
              </div>
              <button
                className="invoice-kpi-hit"
                aria-label="Show overdue invoices"
                onClick={() => setStatusFilter('Overdue')}
              />
            </article>
          </section>
        </>
      )}
      {formOpen && (
        <FormModal
          title={`${editingId ? 'Edit' : 'New'} ${kind.toLowerCase()}`}
          subtitle={`Enter the ${kind.toLowerCase()} details and save when ready.`}
          icon={<FileText size={19} />}
          className="sales-document-form-modal"
          onClose={() => resetDocumentForm(false)}
        >
          <form className="office-form office-form-modern sales-document-form" onSubmit={submit}>
            <fieldset className="form-section">
              <legend>
                <span>1</span> Essentials
              </legend>
              <div className="form-section-grid">
                <label className="form-feature-field">
                  <span>Client *</span>
                  <select
                    required
                    value={draft.clientId}
                    onChange={(e) => setDraft({ ...draft, clientId: e.target.value })}
                  >
                    <option value="">Choose client</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {clientLabel(c)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Project</span>
                  <select value={draft.projectId} onChange={(e) => applyProject(e.target.value)}>
                    <option value="">No project</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.project}
                      </option>
                    ))}
                  </select>
                  {draft.projectId ? (
                    <small>
                      Amount, description, discount and advance filled from the project.
                    </small>
                  ) : null}
                </label>
                <label>
                  <span>Issue date</span>
                  <input
                    type="date"
                    required
                    value={draft.issueDate}
                    onInput={(e) =>
                      setDraft({
                        ...draft,
                        issueDate: e.currentTarget.value,
                        dueDate: e.currentTarget.value ? addDays(e.currentTarget.value, 10) : '',
                      })
                    }
                  />
                </label>
                {kind === 'Invoice' && (
                  <label>
                    <span>Service month (optional)</span>
                    <input
                      type="month"
                      value={draft.serviceMonth}
                      onInput={(event) =>
                        setDraft({ ...draft, serviceMonth: event.currentTarget.value })
                      }
                    />
                    <small>
                      Choose the month the work covers, such as a previous month of maintenance.
                    </small>
                  </label>
                )}
                <label>
                  <span>Due date</span>
                  <input
                    type="date"
                    value={draft.dueDate}
                    readOnly={kind === 'Invoice'}
                    onChange={(event) => setDraft({ ...draft, dueDate: event.target.value })}
                  />
                  {kind === 'Invoice' ? (
                    <small>Automatically set to 10 days after issue.</small>
                  ) : null}
                </label>
              </div>
            </fieldset>
            <fieldset className="form-section">
              <legend>
                <span>2</span> Amount &amp; description
              </legend>
              <div className="form-section-grid">
                <label>
                  <span>Currency</span>
                  <select
                    value={draft.currency}
                    onChange={(e) => setDraft({ ...draft, currency: e.target.value })}
                  >
                    {currencies.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                {kind === 'Quotation' && (
                  <>
                    <label className="wide">
                      <span>Subject</span>
                      <input
                        value={draft.subject}
                        onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                        placeholder="e.g. Company website redesign"
                      />
                    </label>
                    <label className="wide">
                      <span>Scope (optional)</span>
                      <textarea
                        rows={2}
                        value={draft.summary}
                        onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                        placeholder="A short paragraph the client reads above the items"
                      />
                    </label>
                    <label>
                      <span>First item</span>
                      <input
                        value={draft.lineTitle}
                        onChange={(e) => setDraft({ ...draft, lineTitle: e.target.value })}
                        placeholder={projectNames.get(draft.projectId) ?? 'Professional services'}
                      />
                    </label>
                  </>
                )}
                <label>
                  <span>
                    {draft.extraLines.length
                      ? `Amount · ${draft.lineTitle.trim() || projectNames.get(draft.projectId) || 'first line'} *`
                      : 'Amount *'}
                  </span>
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={draft.amount}
                    onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
                  />
                </label>
                <label className="wide">
                  <span>
                    {kind === 'Quotation' ? 'First item description' : `${kind} description`}
                  </span>
                  <textarea
                    rows={3}
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                    placeholder="Describe the services, deliverables or items included"
                  />
                  <DescriptionAssistant
                    value={draft.description}
                    context={`${kind.toLowerCase()} line-item description`}
                    onChange={(description) => setDraft({ ...draft, description })}
                  />
                </label>
                {
                  <div className="wide inv-lines-editor">
                    {draft.extraLines.map((line, index) => (
                      <div className="inv-line-row" key={line.id}>
                        <span className="inv-line-number">{index + 2}</span>
                        <label>
                          <span>Project</span>
                          <select
                            value={line.projectId}
                            onChange={(event) =>
                              updateInvoiceLine(line.id, { projectId: event.target.value })
                            }
                          >
                            <option value="">Other work</option>
                            {projects
                              .filter(
                                (project) =>
                                  !draft.clientId ||
                                  !project.clientId ||
                                  project.clientId === draft.clientId,
                              )
                              .map((project) => (
                                <option key={project.id} value={project.id}>
                                  {project.project}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label className="inv-line-title">
                          <span>Item title</span>
                          <input
                            value={line.title ?? ''}
                            onChange={(event) =>
                              updateInvoiceLine(line.id, { title: event.target.value })
                            }
                            placeholder={
                              projectNames.get(line.projectId) ??
                              (kind === 'Quotation'
                                ? 'e.g. Mobile app design'
                                : 'Additional services')
                            }
                          />
                        </label>
                        <label>
                          <span>Amount</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={line.amount}
                            onChange={(event) =>
                              updateInvoiceLine(line.id, { amount: event.target.value })
                            }
                          />
                        </label>
                        <button
                          type="button"
                          className="inv-line-remove"
                          aria-label={`Remove line ${index + 2}`}
                          onClick={() => removeInvoiceLine(line.id)}
                        >
                          <X size={15} />
                        </button>
                        <label className="inv-line-description">
                          <span>Description</span>
                          <input
                            value={line.description}
                            onChange={(event) =>
                              updateInvoiceLine(line.id, { description: event.target.value })
                            }
                            placeholder="What this line covers"
                          />
                        </label>
                      </div>
                    ))}
                    <div className="inv-lines-foot">
                      <button
                        type="button"
                        className="button button-outline inv-line-add"
                        onClick={() => addInvoiceLine()}
                      >
                        <Plus size={15} />{' '}
                        {kind === 'Quotation' ? 'Add another item' : 'Add another project'}
                      </button>
                      {draft.extraLines.length > 0 && (
                        <p>
                          Subtotal ·{' '}
                          <strong>
                            {formatMoney(
                              (Number(draft.amount) || 0) +
                                draft.extraLines.reduce(
                                  (sum, line) => sum + (Number(line.amount) || 0),
                                  0,
                                ),
                              draft.currency,
                            )}
                          </strong>{' '}
                          across {draft.extraLines.length + 1} lines
                        </p>
                      )}
                    </div>
                  </div>
                }
              </div>
            </fieldset>
            {
              <details className="form-optional-fields">
                <summary>
                  <span>Optional details</span>
                  <small>
                    {kind === 'Invoice'
                      ? 'Tax, discount, advance, notes and bank information'
                      : 'Tax, discount and terms'}
                  </small>
                </summary>
                <div className="form-section-grid">
                  <label>
                    <span>Tax %</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={draft.taxRate}
                      onChange={(e) => setDraft({ ...draft, taxRate: e.target.value })}
                    />
                  </label>
                  <label>
                    <span>Discount</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={draft.discount}
                      onChange={(e) => setDraft({ ...draft, discount: e.target.value })}
                    />
                  </label>
                  {kind === 'Invoice' && (
                    <label>
                      <span>Advance paid</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={draft.advance}
                        onChange={(e) => setDraft({ ...draft, advance: e.target.value })}
                      />
                    </label>
                  )}
                  <label className="wide">
                    <span>{kind === 'Quotation' ? 'Terms' : 'Notes'}</span>
                    <textarea
                      rows={2}
                      value={draft.notes}
                      onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                    />
                  </label>
                  {kind === 'Invoice' && (
                    <label className="wide invoice-bank-toggle">
                      <input
                        type="checkbox"
                        checked={draft.includeBankDetails}
                        onChange={(e) =>
                          setDraft({ ...draft, includeBankDetails: e.target.checked })
                        }
                      />
                      <span>Include bank details on this invoice</span>
                    </label>
                  )}
                  {kind === 'Invoice' && draft.includeBankDetails && (
                    <label className="wide">
                      <span>Bank details</span>
                      <textarea
                        required
                        rows={3}
                        value={draft.bankDetails}
                        onChange={(e) => setDraft({ ...draft, bankDetails: e.target.value })}
                        placeholder={'Bank name\nAccount name\nAccount number / SWIFT'}
                      />
                    </label>
                  )}
                </div>
              </details>
            }
            <button className="button button-primary" type="submit">
              <Check size={16} />
              {editingId ? 'Update' : 'Save'} {kind.toLowerCase()}
            </button>
          </form>
        </FormModal>
      )}
      {kind === 'Quotation' && items.length > 0 && (
        <QuotationStats
          today={today()}
          items={items.map((item) => ({
            status: item.status,
            dueDate: item.dueDate,
            value: lkr(documentTotal(item), item.exchangeRate),
          }))}
        />
      )}
      <section className={`office-panel sales-document-panel is-${kind.toLowerCase()}`}>
        <div className="office-toolbar">
          <SearchBox
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(0);
            }}
            placeholder="Search number, client or project"
          />
          <button
            className="invoice-filter-button"
            aria-label={`${filtersOpen ? 'Hide' : 'Show'} ${kind.toLowerCase()} filters`}
            aria-expanded={filtersOpen}
            title="Filters"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <SlidersHorizontal size={17} />
          </button>
          <div className={`invoice-filter-chips ${filtersOpen ? 'is-open' : ''}`}>
            {(kind === 'Invoice'
              ? ['All', 'Paid', 'Partial', 'Sent', 'Pending', 'Overdue']
              : ['All', 'Draft', 'Sent', 'Accepted', 'Declined']
            ).map((status) => (
              <button
                key={status}
                className={`${status.toLowerCase()} ${statusFilter === status ? 'active' : ''}`}
                aria-pressed={statusFilter === status}
                onClick={() => {
                  setStatusFilter(status);
                  setPage(0);
                }}
              >
                {status}
              </button>
            ))}
          </div>
          <span>
            {visible.length} {kind.toLowerCase()}
            {visible.length === 1 ? '' : 's'}
          </span>
        </div>
        {!visible.length ? (
          <>
            <Empty
              icon={<FileText size={25} />}
              title={
                items.length
                  ? `No matching ${kind.toLowerCase()}s`
                  : `No ${kind.toLowerCase()}s yet`
              }
              text={
                items.length
                  ? 'Try another search or clear the filters.'
                  : `Create your first ${kind.toLowerCase()} to get started.`
              }
            />
            {items.length > 0 && (
              <div className="finance-empty-actions">
                <button
                  className="button button-outline"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('All');
                    setPage(0);
                  }}
                >
                  Clear filters
                </button>
              </div>
            )}
          </>
        ) : kind === 'Quotation' ? (
          <div className="quo-list">
            {pageItems.map((item) => {
              const converted = allItems.some((document) => document.sourceQuotationId === item.id);
              const total = documentTotal(item);
              return (
                <QuotationRow
                  key={item.id}
                  number={item.number}
                  subject={
                    item.subject ||
                    item.items?.[0]?.title ||
                    projectNames.get(item.projectId) ||
                    item.description ||
                    'Quotation'
                  }
                  client={names.get(item.clientId) ?? 'Unknown client'}
                  issueDate={item.issueDate}
                  dueDate={item.dueDate}
                  status={item.status}
                  total={total}
                  currency={item.currency}
                  lkrTotal={item.currency !== 'LKR' ? lkr(total, item.exchangeRate) : undefined}
                  lineCount={item.items?.length || 1}
                  converted={converted}
                  today={today()}
                  onOpen={() => setPreview(item)}
                  statusControl={statusSelectFor(item)}
                  actions={
                    <>
                      <button
                        aria-label={`Edit ${item.number}`}
                        title="Edit"
                        onClick={() => editDocument(item)}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        aria-label={`Download ${item.number} PDF`}
                        title="Download PDF"
                        onClick={() =>
                          void downloadInvoicePdf(
                            item,
                            clientDetails.get(item.clientId),
                            projectNames.get(item.projectId) ?? 'Professional services',
                          )
                        }
                      >
                        <FileDown size={15} />
                      </button>
                      <button
                        aria-label={`Convert ${item.number} to invoice`}
                        title={converted ? 'Already converted' : 'Convert to invoice'}
                        disabled={converted}
                        onClick={() => convertQuotation(item)}
                      >
                        <RefreshCw size={15} />
                      </button>
                      <button
                        className="local-delete"
                        aria-label={`Delete ${item.number}`}
                        title="Move to trash"
                        onClick={() => moveToTrash(item)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </>
                  }
                />
              );
            })}
          </div>
        ) : (
          <div className="office-table-wrap">
            <table className="office-table">
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Client</th>
                  <th>Date</th>
                  <th>Due</th>
                  <th>Status</th>
                  <th>Total</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((item) => (
                  <tr className="sales-document-row" key={item.id}>
                    <td data-label="Number">
                      <span className="office-document-number-icon">
                        <FileText size={19} />
                      </span>
                      <span className="office-document-number-copy">
                        <strong>{item.number}</strong>
                        <small>{projectNames.get(item.projectId) ?? item.kind}</small>
                      </span>
                      <MoreVertical className="office-document-more" size={18} />
                    </td>
                    <td data-label="Client">{names.get(item.clientId) ?? 'Unknown client'}</td>
                    <td data-label="Date">
                      <CalendarDays className="office-document-date-icon" size={15} />
                      <span>
                        {formatDate(item.issueDate)}
                        {item.serviceMonth && (
                          <small>Service period · {formatWorkspaceMonth(item.serviceMonth)}</small>
                        )}
                      </span>
                    </td>
                    <td data-label="Due">
                      <CalendarDays className="office-document-date-icon" size={15} />
                      <span>
                        {formatDate(item.dueDate)}
                        {kind === 'Invoice' && item.status !== 'Paid' && item.dueDate ? (
                          <small className={item.dueDate < today() ? 'is-late' : ''}>
                            {dueInLabel(item.dueDate)}
                          </small>
                        ) : null}
                      </span>
                    </td>
                    <td data-label="Status">{statusSelectFor(item)}</td>
                    <td data-label="Total">
                      <strong>{formatMoney(documentTotal(item), item.currency)}</strong>
                      {item.currency !== 'LKR' && (
                        <small>{money(lkr(documentTotal(item), item.exchangeRate))}</small>
                      )}
                    </td>
                    <td className="office-row-actions" data-label="Actions">
                      <button
                        aria-label={`Edit ${item.number}`}
                        title="Edit"
                        onClick={() => editDocument(item)}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        aria-label={`Preview ${item.number}`}
                        title="Preview"
                        onClick={() => setPreview(item)}
                      >
                        <Eye size={15} />
                      </button>
                      {kind === 'Invoice' && (
                        <button
                          aria-label={`Record payment for ${item.number}`}
                          title="Record payment"
                          onClick={() => {
                            const remaining = Math.max(
                              0,
                              documentTotal(item) - paidForInvoice(item.id, payments),
                            );
                            setPaymentTarget(item);
                            setPaymentDraft({
                              amount: String(remaining || ''),
                              date: today(),
                              note: '',
                            });
                          }}
                        >
                          <CircleDollarSign size={15} />
                        </button>
                      )}
                      {kind === 'Invoice' && item.status !== 'Paid' && (
                        <button
                          aria-label={`Prepare payment reminder for ${item.number}`}
                          title="Payment reminder"
                          onClick={() => {
                            setReminderCopied(false);
                            setReminderTone('friendly');
                            setReminderText(paymentReminder(item));
                            setReminderError('');
                            setReminderTarget(item);
                          }}
                        >
                          <Mail size={15} />
                        </button>
                      )}
                      {kind === 'Invoice' && (
                        <button
                          aria-label={`Download ${item.number} PDF`}
                          title="Download PDF"
                          onClick={() =>
                            void downloadInvoicePdf(
                              item,
                              clientDetails.get(item.clientId),
                              projectNames.get(item.projectId) ?? 'Professional services',
                            )
                          }
                        >
                          <FileDown size={15} />
                        </button>
                      )}
                      <button
                        className="local-delete"
                        aria-label={`Delete ${item.number}`}
                        title="Move to trash"
                        onClick={() => moveToTrash(item)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
      {trashOpen && (
        <div
          className="local-modal-layer"
          role="presentation"
          onMouseDown={() => setTrashOpen(false)}
        >
          <section
            className="local-modal sales-trash-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sales-trash-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <span className="local-modal-icon">
                  <Archive size={19} />
                </span>
                <div>
                  <h2 id="sales-trash-title">{kind} trash</h2>
                  <p>Deleted records can be restored for 30 days.</p>
                </div>
              </div>
              <button aria-label="Close trash" onClick={() => setTrashOpen(false)}>
                <X size={19} />
              </button>
            </header>
            {trashedItems.length ? (
              <div className="sales-trash-list">
                {trashedItems.map((item) => (
                  <article key={item.id}>
                    <span>
                      <strong>{item.number}</strong>
                      <small>
                        {names.get(item.clientId) ?? 'Unknown client'} · deleted{' '}
                        {formatDate(item.deletedAt)}
                      </small>
                    </span>
                    <b>{formatMoney(documentTotal(item), item.currency)}</b>
                    <button
                      type="button"
                      className="button button-outline"
                      onClick={() => restoreDocument(item)}
                    >
                      <RotateCcw size={15} /> Restore
                    </button>
                  </article>
                ))}
              </div>
            ) : (
              <Empty
                icon={<Archive size={25} />}
                title="Trash is empty"
                text={`Deleted ${kind.toLowerCase()}s will appear here for 30 days.`}
              />
            )}
          </section>
        </div>
      )}
      {preview && (
        <InvoicePreview
          item={preview}
          client={clientDetails.get(preview.clientId)}
          project={projectNames.get(preview.projectId) ?? 'Professional services'}
          onClose={() => setPreview(null)}
          onEdit={() => {
            const item = preview;
            setPreview(null);
            editDocument(item);
          }}
        />
      )}
      {paymentTarget && (
        <div
          className="local-modal-layer"
          role="presentation"
          onMouseDown={() => setPaymentTarget(null)}
        >
          <section
            className="local-modal invoice-payment-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="invoice-payment-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <span className="local-modal-icon">
                  <CircleDollarSign size={19} />
                </span>
                <div>
                  <h2 id="invoice-payment-title">Record payment</h2>
                  <p>
                    {paymentTarget.number} · {names.get(paymentTarget.clientId) ?? 'Unknown client'}
                  </p>
                </div>
              </div>
              <button aria-label="Close payment form" onClick={() => setPaymentTarget(null)}>
                <X size={19} />
              </button>
            </header>
            <form className="invoice-payment-form" onSubmit={recordInvoicePayment}>
              <div className="invoice-payment-balance">
                <span>Remaining balance</span>
                <strong>
                  {formatMoney(
                    Math.max(
                      0,
                      documentTotal(paymentTarget) - paidForInvoice(paymentTarget.id, payments),
                    ),
                    paymentTarget.currency,
                  )}
                </strong>
              </div>
              <label>
                <span>Amount received *</span>
                <input
                  autoFocus
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  max={Math.max(
                    0,
                    documentTotal(paymentTarget) - paidForInvoice(paymentTarget.id, payments),
                  )}
                  value={paymentDraft.amount}
                  onChange={(event) =>
                    setPaymentDraft({ ...paymentDraft, amount: event.target.value })
                  }
                />
              </label>
              <label>
                <span>Payment date</span>
                <input
                  type="date"
                  value={paymentDraft.date}
                  onChange={(event) =>
                    setPaymentDraft({ ...paymentDraft, date: event.target.value })
                  }
                />
              </label>
              <label className="wide">
                <span>Reference / note</span>
                <input
                  value={paymentDraft.note}
                  onChange={(event) =>
                    setPaymentDraft({ ...paymentDraft, note: event.target.value })
                  }
                  placeholder="Bank transfer reference"
                />
              </label>
              <footer>
                <button
                  type="button"
                  className="button button-outline"
                  onClick={() => setPaymentTarget(null)}
                >
                  Cancel
                </button>
                <button className="button button-primary" type="submit">
                  <Check size={16} /> Save payment
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
      {reminderTarget && (
        <div
          className="local-modal-layer"
          role="presentation"
          onMouseDown={() => setReminderTarget(null)}
        >
          <section
            className="local-modal payment-reminder-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-reminder-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <span className="local-modal-icon">
                  <Mail size={19} />
                </span>
                <div>
                  <h2 id="payment-reminder-title">Payment reminder</h2>
                  <p>
                    {reminderTarget.number} ·{' '}
                    {names.get(reminderTarget.clientId) ?? 'Unknown client'}
                  </p>
                </div>
              </div>
              <button aria-label="Close reminder" onClick={() => setReminderTarget(null)}>
                <X size={19} />
              </button>
            </header>
            <div className="payment-reminder-body">
              <div className="payment-reminder-ai">
                <label>
                  <span>Message tone</span>
                  <select
                    value={reminderTone}
                    onChange={(event) =>
                      setReminderTone(event.target.value as 'friendly' | 'firm' | 'final')
                    }
                  >
                    <option value="friendly">Friendly</option>
                    <option value="firm">Firm</option>
                    <option value="final">Final notice</option>
                  </select>
                </label>
                <button
                  type="button"
                  className="button button-outline"
                  disabled={reminderBusy}
                  onClick={() => void generatePaymentReminder(reminderTarget)}
                >
                  {reminderBusy ? <RefreshCw className="spin" size={15} /> : <Sparkles size={15} />}
                  {reminderBusy ? 'Writing…' : 'Rewrite with AI'}
                </button>
              </div>
              <label>
                <span>Ready-to-send message</span>
                <textarea
                  rows={7}
                  value={reminderText || paymentReminder(reminderTarget)}
                  onChange={(event) => setReminderText(event.target.value)}
                />
              </label>
              {reminderError ? <p className="payment-reminder-error">{reminderError}</p> : null}
              <footer>
                <button
                  type="button"
                  className="button button-outline"
                  onClick={() => void copyReminder(reminderTarget)}
                >
                  <Copy size={16} /> {reminderCopied ? 'Copied' : 'Copy message'}
                </button>
                {clientDetails.get(reminderTarget.clientId)?.phone ? (
                  <button
                    type="button"
                    className="button button-primary"
                    onClick={() => {
                      const phone = clientDetails
                        .get(reminderTarget.clientId)!
                        .phone!.replace(/\D/g, '');
                      window.open(
                        `https://wa.me/${phone}?text=${encodeURIComponent(reminderText || paymentReminder(reminderTarget))}`,
                        '_blank',
                        'noopener,noreferrer',
                      );
                    }}
                  >
                    <Send size={16} /> Open WhatsApp
                  </button>
                ) : null}
              </footer>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

async function imageDataUrl(path: string) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('Logo unavailable');
  const blob = await response.blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** "Due today", "Due in 4 days" or "8 days late", counted in whole calendar days. */
function dueInLabel(dueDate: string) {
  const days = Math.round(
    (Date.parse(`${dueDate}T00:00:00Z`) - Date.parse(`${today()}T00:00:00Z`)) / 86_400_000,
  );
  if (days === 0) return 'Due today';
  if (days > 0) return `Due in ${days} ${days === 1 ? 'day' : 'days'}`;
  return `${-days} ${days === -1 ? 'day' : 'days'} late`;
}

function invoiceClientName(client: ClientRef | undefined) {
  return client?.name?.trim() || 'Client';
}

function invoiceCurrency(item: SalesDocument, value: number) {
  return formatMoney(value, item.currency);
}

function invoiceAmountLabel(item: SalesDocument) {
  if (item.kind === 'Quotation') return 'Quoted total';
  return item.status === 'Paid' ? 'Amount paid' : 'Amount due';
}

/** Wording that differs between an invoice and a quotation on the paper and PDF. */
function documentWords(item: SalesDocument) {
  const quote = item.kind === 'Quotation';
  return {
    title: quote ? 'Quotation' : 'Invoice',
    dueLabel: quote ? 'Valid until' : 'Due date',
    partyLabel: quote ? 'Prepared for' : 'Billed to',
    noteLabel: quote ? 'Terms' : 'Payment note',
    note:
      item.notes ||
      (quote
        ? `This quotation is valid until ${formatDate(item.dueDate)}. Work starts once it is accepted.`
        : 'Payment is due within 10 days of the invoice date.'),
    referenceLabel: quote ? 'Quotation reference' : 'Payment reference',
    thanks: quote ? 'We look forward to working with you.' : 'Thank you for your business.',
    projectLabel: (count: number) => (!quote && count > 1 ? 'Projects' : 'Project'),
    projectValue: (count: number, project: string) =>
      quote ? item.subject?.trim() || project : count > 1 ? `${count} projects` : project,
  };
}

/** One palette for the invoice, shared by the on-screen preview and the PDF. */
const invoiceTheme = {
  ink: '#0d2237',
  muted: '#55657a',
  line: '#e3e8ef',
  accent: '#082d53',
  accentSoft: '#f2f6fa',
  dots: '#d9e3ee',
  orange: '#ff6036',
  orangeInk: '#c2410c',
  paper: '#ffffff',
};

/** Geist and Geist Mono for the PDF, so the download matches the preview. Loaded once. */
type InvoiceFonts = { regular: string; bold: string; mono: string; monoBold: string };
let invoiceFontCache: Promise<InvoiceFonts | null> | null = null;
async function fontFileBase64(path: string) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Font ${path} returned ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}
function loadInvoiceFonts() {
  invoiceFontCache ??= Promise.all([
    fontFileBase64('/fonts/Geist-Regular.ttf'),
    fontFileBase64('/fonts/Geist-SemiBold.ttf'),
    fontFileBase64('/fonts/GeistMono-Regular.ttf'),
    fontFileBase64('/fonts/GeistMono-SemiBold.ttf'),
  ])
    .then(([regular, bold, mono, monoBold]) => ({ regular, bold, mono, monoBold }))
    .catch(() => {
      invoiceFontCache = null; // try again next time
      return null;
    });
  return invoiceFontCache;
}

/** The rows an invoice prints: one per project, or a single row for older invoices. */
function invoiceLines(item: SalesDocument, project: string) {
  if (item.items && item.items.length > 1)
    return item.items.map((line) => ({
      title: line.title || project,
      description: line.description,
      amount: line.amount,
    }));
  return [{ title: project, description: item.description ?? '', amount: item.amount }];
}

function invoiceStatusColors(status: string) {
  const key = status.toLowerCase();
  if (key === 'paid') return { bg: '#e8f6ef', ink: '#126245' };
  if (key === 'overdue') return { bg: '#fdecec', ink: '#b4231f' };
  if (key === 'partial') return { bg: '#f2f6fa', ink: '#082d53' };
  return { bg: '#fff4e2', ink: '#8a5300' };
}

function invoiceRecipientLines(client: ClientRef | undefined) {
  return [
    client?.company?.trim() ? client.name : '',
    client?.address ?? '',
    client?.country ?? '',
    client?.email ?? '',
  ].filter(Boolean) as string[];
}

function invoiceSummary(item: SalesDocument): Array<[string, string]> {
  const discount = item.discount ?? 0;
  const taxRate = item.taxRate ?? 0;
  const tax = item.amount * (taxRate / 100);
  const advance = item.advance ?? 0;
  const rows: Array<[string, string]> = [['Subtotal', invoiceCurrency(item, item.amount)]];
  if (discount) rows.push(['Discount', `- ${invoiceCurrency(item, discount)}`]);
  if (taxRate) rows.push([`Tax (${taxRate}%)`, invoiceCurrency(item, tax)]);
  if (advance) {
    rows.push(['Invoice total', invoiceCurrency(item, item.amount + tax - discount)]);
    rows.push(['Advance paid', `- ${invoiceCurrency(item, advance)}`]);
  }
  return rows;
}

export async function createInvoicePdf(
  item: SalesDocument,
  client: ClientRef | undefined,
  project: string,
) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const { ink, muted, line, accent, accentSoft } = invoiceTheme;
  const left = 18;
  const right = 192;
  const width = right - left;
  const pageBottom = 262;
  const total = documentTotal(item);
  const summary = invoiceSummary(item);
  const statusColors = invoiceStatusColors(item.status);
  const { dots, orange, orangeInk } = invoiceTheme;
  let family = 'helvetica';
  let monoFamily = 'courier';
  const fonts = await loadInvoiceFonts();
  if (fonts) {
    pdf.addFileToVFS('Geist-Regular.ttf', fonts.regular);
    pdf.addFont('Geist-Regular.ttf', 'Geist', 'normal');
    pdf.addFileToVFS('Geist-SemiBold.ttf', fonts.bold);
    pdf.addFont('Geist-SemiBold.ttf', 'Geist', 'bold');
    pdf.addFileToVFS('GeistMono-Regular.ttf', fonts.mono);
    pdf.addFont('GeistMono-Regular.ttf', 'GeistMono', 'normal');
    pdf.addFileToVFS('GeistMono-SemiBold.ttf', fonts.monoBold);
    pdf.addFont('GeistMono-SemiBold.ttf', 'GeistMono', 'bold');
    family = 'Geist';
    monoFamily = 'GeistMono';
  }
  const lines = invoiceLines(item, project);
  const words = documentWords(item);

  function font(size: number, color = ink, bold = false) {
    pdf.setFont(family, bold ? 'bold' : 'normal');
    pdf.setFontSize(size);
    pdf.setTextColor(color);
  }
  /** Numbers, dates and codes in Geist Mono for a crisp, technical feel. */
  function mono(size: number, color = ink, bold = false) {
    pdf.setFont(monoFamily, bold ? 'bold' : 'normal');
    pdf.setFontSize(size);
    pdf.setTextColor(color);
  }
  /** Spaced-out caps label. jsPDF ignores charSpace when right-aligning, so measure it here. */
  function spaced(text: string, x: number, y: number, spacing: number, align: 'left' | 'right') {
    const width = pdf.getTextWidth(text) + spacing * (text.length - 1);
    pdf.text(text, align === 'right' ? x - width : x, y, { charSpace: spacing });
  }
  function label(text: string, x: number, y: number, align: 'left' | 'right' = 'left') {
    mono(6.6, muted, true);
    spaced(text.toUpperCase(), x, y, 0.4, align);
  }
  function rule(y: number, color = line) {
    pdf.setDrawColor(color);
    pdf.setLineWidth(0.25);
    pdf.line(left, y, right, y);
  }

  /** Navy bar with an orange segment, echoing the orange dot in the logo. */
  function brandBar(y: number) {
    pdf.setFillColor(accent);
    pdf.rect(0, y, 210, 2.5, 'F');
    pdf.setFillColor(orange);
    pdf.rect(left, y, 16, 2.5, 'F');
  }
  // Header: brand bar, logo, invoice number
  brandBar(0);
  try {
    const logo = await imageDataUrl('/infonits-logo.png');
    const { width: w, height: h } = pdf.getImageProperties(logo);
    pdf.addImage(logo, 'PNG', left, 15, 46, (46 * h) / w);
  } catch {
    font(22, ink, true);
    pdf.text('infonits', left, 24);
  }
  mono(7.5, orangeInk, true);
  spaced(words.title.toUpperCase(), right, 18, 1.2, 'right');
  mono(15, ink, true);
  pdf.text(item.number, right, 26, { align: 'right' });

  // Summary band: amount, dates, status
  const bandTop = 36;
  pdf.setFillColor(accentSoft);
  pdf.roundedRect(left, bandTop, width, 25, 3, 3, 'F');
  // fine dot texture across the band
  pdf.setFillColor(dots);
  for (let dx = left + 3; dx < right - 1; dx += 3.4) {
    for (let dy = bandTop + 2.6; dy < bandTop + 24; dy += 3.4) pdf.circle(dx, dy, 0.28, 'F');
  }
  pdf.setFillColor(orange);
  pdf.roundedRect(left, bandTop + 5, 1.6, 15, 0.8, 0.8, 'F');
  label(invoiceAmountLabel(item), left + 6, bandTop + 8);
  mono(16, ink, true);
  pdf.text(invoiceCurrency(item, total), left + 6, bandTop + 17.5);
  const facts: Array<[string, string, number]> = [
    ['Issue date', formatDate(item.issueDate), 98],
    [words.dueLabel, formatDate(item.dueDate), 134],
  ];
  facts.forEach(([title, value, x]) => {
    label(title, x, bandTop + 8);
    mono(9.5, ink, true);
    pdf.text(value, x, bandTop + 15.5);
  });
  label('Status', right - 6, bandTop + 8, 'right');
  font(8, statusColors.ink, true);
  const pill = item.status;
  const pillWidth = pdf.getTextWidth(pill) + 8;
  pdf.setFillColor(statusColors.bg);
  pdf.roundedRect(right - 6 - pillWidth, bandTop + 11, pillWidth, 6.5, 3.25, 3.25, 'F');
  pdf.text(pill, right - 6 - pillWidth / 2, bandTop + 15.4, { align: 'center' });

  // Parties
  let y = bandTop + 36;
  const columns = [left, 78, 140];
  label('From', columns[0], y);
  label(words.partyLabel, columns[1], y);
  label(words.projectLabel(lines.length), columns[2], y);
  const fromLines = ['Jaffna, Sri Lanka', 'hello@infonits.io'];
  const toName: string[] = pdf.splitTextToSize(
    client?.company?.trim() || invoiceClientName(client),
    56,
  );
  const toLines = invoiceRecipientLines(client).flatMap(
    (text) => pdf.splitTextToSize(text, 56) as string[],
  );
  const projectName: string[] = pdf.splitTextToSize(words.projectValue(lines.length, project), 52);
  const projectLines = item.serviceMonth
    ? [`Service period: ${formatWorkspaceMonth(item.serviceMonth)}`]
    : [];
  font(10.5, ink, true);
  pdf.text('Infonits (Pvt) Ltd', columns[0], y + 6.5);
  pdf.text(toName, columns[1], y + 6.5, { lineHeightFactor: 1.2 });
  pdf.text(projectName, columns[2], y + 6.5, { lineHeightFactor: 1.2 });
  font(8.5, muted);
  pdf.text(fromLines, columns[0], y + 12, { lineHeightFactor: 1.45 });
  const toTop = y + 6.5 + toName.length * 4.6 + 1;
  if (toLines.length) pdf.text(toLines, columns[1], toTop, { lineHeightFactor: 1.45 });
  const projectTop = y + 6.5 + projectName.length * 4.6 + 1;
  if (projectLines.length) pdf.text(projectLines, columns[2], projectTop);
  y = Math.max(y + 22, toTop + toLines.length * 4.4 + 4, projectTop + 8);
  if (item.kind === 'Quotation' && item.summary?.trim()) {
    const scopeLines: string[] = pdf.splitTextToSize(item.summary.trim(), width - 12);
    const boxHeight = scopeLines.length * 4.5 + 13;
    pdf.setFillColor('#f7f9fc');
    pdf.roundedRect(left, y - 4, width, boxHeight, 2.5, 2.5, 'F');
    label('Scope', left + 6, y + 2.5);
    font(9, ink);
    pdf.text(scopeLines, left + 6, y + 8.5, { lineHeightFactor: 1.45 });
    y += boxHeight + 6;
  }

  function nextPage() {
    pdf.addPage();
    brandBar(0);
    font(9, ink, true);
    pdf.text(`${words.title} ${item.number}`, left, 15);
    font(8, muted);
    pdf.text('Continued', right, 15, { align: 'right' });
    rule(19);
    y = 28;
  }

  // Line items: numbered rows, mono amounts, a soft band on every other row
  const amountX = right;
  label('#', left, y);
  label('Description', left + 9, y);
  label('Amount', amountX, y, 'right');
  rule(y + 3, ink);
  y += 9;
  lines.forEach((line, index) => {
    const titleLines: string[] = pdf.splitTextToSize(line.title, 112);
    const descriptionLines: string[] = line.description
      ? pdf.splitTextToSize(line.description, 112)
      : [];
    const rowHeight = titleLines.length * 4.6 + descriptionLines.length * 4.1 + 5;
    if (y + rowHeight > pageBottom) nextPage();
    if (index % 2 === 1) {
      pdf.setFillColor('#f7f9fc');
      pdf.rect(left - 2, y - 5, width + 4, rowHeight + 1, 'F');
    }
    mono(8, muted, true);
    pdf.text(String(index + 1).padStart(2, '0'), left, y);
    mono(9.5, ink, true);
    pdf.text(invoiceCurrency(item, line.amount), amountX, y, { align: 'right' });
    font(10, ink, true);
    let rowY = y;
    for (const text of titleLines) {
      pdf.text(text, left + 9, rowY);
      rowY += 4.6;
    }
    font(8.5, muted);
    for (const text of descriptionLines) {
      pdf.text(text, left + 9, rowY);
      rowY += 4.1;
    }
    y = rowY + 3;
    if (index < lines.length - 1) rule(y - 2);
  });
  rule(y);
  y += 10;

  // Totals (right) and payment details (left) side by side
  const totalsHeight = summary.length * 7 + 20;
  if (y + totalsHeight > pageBottom) nextPage();
  const blockTop = y;
  const totalsLeft = 120;
  summary.forEach(([title, value], index) => {
    const rowY = blockTop + index * 7;
    font(9, muted);
    pdf.text(title, totalsLeft, rowY);
    mono(9, ink, true);
    pdf.text(value, right, rowY, { align: 'right' });
  });
  const totalTop = blockTop + summary.length * 7 - 3;
  pdf.setFillColor(accent);
  pdf.roundedRect(totalsLeft - 4, totalTop, right - totalsLeft + 6, 13, 2.5, 2.5, 'F');
  pdf.setFillColor(orange);
  pdf.roundedRect(totalsLeft - 4, totalTop + 3.5, 1.4, 6, 0.7, 0.7, 'F');
  mono(7, '#c9d6e5', true);
  spaced(invoiceAmountLabel(item).toUpperCase(), totalsLeft, totalTop + 7.9, 0.4, 'left');
  mono(12.5, '#ffffff', true);
  pdf.text(invoiceCurrency(item, total), right - 2, totalTop + 8.6, { align: 'right' });
  if (item.currency !== 'LKR') {
    mono(7.5, muted);
    pdf.text(`≈ ${money(lkr(total, item.exchangeRate))}`, right, totalTop + 18, {
      align: 'right',
    });
  }

  y = blockTop;
  label(words.noteLabel, left, y);
  y += 5.5;
  font(8.5, muted);
  for (const text of pdf.splitTextToSize(words.note, 88) as string[]) {
    pdf.text(text, left, y);
    y += 4.2;
  }
  y += 4;
  label(words.referenceLabel, left, y);
  y += 5.5;
  mono(9.5, ink, true);
  pdf.text(item.number, left, y);
  y = Math.max(y + 8, totalTop + 20);
  if (item.includeBankDetails && item.bankDetails) {
    const bankLines: string[] = pdf.splitTextToSize(item.bankDetails, width - 12);
    const boxHeight = bankLines.length * 4.4 + 14;
    if (y + boxHeight > pageBottom) nextPage();
    pdf.setFillColor('#f7f8fb');
    pdf.roundedRect(left, y, width, boxHeight, 2.5, 2.5, 'F');
    label('Bank details', left + 6, y + 7);
    mono(8, ink);
    pdf.text(bankLines, left + 6, y + 12.5, { lineHeightFactor: 1.5 });
  }

  // Footer on every page
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    rule(276);
    font(9, ink, true);
    pdf.text(words.thanks, left, 282);
    mono(7.5, muted);
    pdf.text('hello@infonits.io  ·  infonits.io', right, 282, { align: 'right' });
    if (pages > 1) pdf.text(`${page} / ${pages}`, right, 287, { align: 'right' });
    brandBar(294.5);
  }
  return pdf;
}

async function downloadInvoicePdf(
  item: SalesDocument,
  client: ClientRef | undefined,
  project: string,
) {
  const pdf = await createInvoicePdf(item, client, project);
  pdf.save(`${item.number}.pdf`);
}

function InvoicePreview({
  item,
  client,
  project,
  onClose,
  onEdit,
}: {
  item: SalesDocument;
  client?: ClientRef;
  project: string;
  onClose: () => void;
  onEdit?: () => void;
}) {
  const total = documentTotal(item);
  const lines = invoiceLines(item, project);
  const words = documentWords(item);
  return (
    <div className="local-modal-layer" role="presentation" onMouseDown={onClose}>
      <section
        className="local-modal invoice-preview-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="invoice-preview-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <span className="local-modal-icon">
              <FileText size={19} />
            </span>
            <div>
              <h2 id="invoice-preview-title">{words.title} preview</h2>
              <p>Review the document before downloading.</p>
            </div>
          </div>
          <button aria-label={`Close ${words.title.toLowerCase()} preview`} onClick={onClose}>
            <X size={19} />
          </button>
        </header>
        <div className="inv-sheet">
          <div className="inv-head">
            <img src="/infonits-logo.png" alt="Infonits" />
            <div>
              <span>{words.title}</span>
              <strong>{item.number}</strong>
            </div>
          </div>
          <div className="inv-band">
            <div className="inv-band-amount">
              <span>{invoiceAmountLabel(item)}</span>
              <strong>{invoiceCurrency(item, total)}</strong>
            </div>
            <div>
              <span>Issue date</span>
              <b>{formatDate(item.issueDate)}</b>
            </div>
            <div>
              <span>{words.dueLabel}</span>
              <b>{formatDate(item.dueDate)}</b>
            </div>
            <div className="inv-band-status">
              <span>Status</span>
              <em
                style={{
                  background: invoiceStatusColors(item.status).bg,
                  color: invoiceStatusColors(item.status).ink,
                }}
              >
                {item.status}
              </em>
            </div>
          </div>
          <div className="inv-parties">
            <div>
              <span>From</span>
              <strong>Infonits (Pvt) Ltd</strong>
              <p>Jaffna, Sri Lanka</p>
              <p>hello@infonits.io</p>
            </div>
            <div>
              <span>{words.partyLabel}</span>
              <strong>{client?.company?.trim() || invoiceClientName(client)}</strong>
              {invoiceRecipientLines(client).map((text) => (
                <p key={text}>{text}</p>
              ))}
            </div>
            <div>
              <span>{words.projectLabel(lines.length)}</span>
              <strong>{words.projectValue(lines.length, project)}</strong>
              {item.serviceMonth ? (
                <p>Service period: {formatWorkspaceMonth(item.serviceMonth)}</p>
              ) : null}
            </div>
          </div>
          {item.kind === 'Quotation' && item.summary?.trim() ? (
            <div className="inv-scope">
              <span>Scope</span>
              <p>{item.summary}</p>
            </div>
          ) : null}
          <table className="inv-items">
            <thead>
              <tr>
                <th>#</th>
                <th>Description</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => (
                <tr key={`${line.title}-${index}`}>
                  <td className="inv-index">{String(index + 1).padStart(2, '0')}</td>
                  <td>
                    <strong>{line.title}</strong>
                    {line.description ? <small>{line.description}</small> : null}
                  </td>
                  <td>
                    <b>{invoiceCurrency(item, line.amount)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="inv-bottom">
            <div className="inv-payment">
              <span>{words.noteLabel}</span>
              <p>{words.note}</p>
              <span>{words.referenceLabel}</span>
              <b>{item.number}</b>
            </div>
            <dl className="inv-totals">
              {invoiceSummary(item).map(([title, value]) => (
                <div key={title}>
                  <dt>{title}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
              <div className="inv-total">
                <dt>{invoiceAmountLabel(item)}</dt>
                <dd>{invoiceCurrency(item, total)}</dd>
              </div>
              {item.currency !== 'LKR' && (
                <p>LKR equivalent {money(lkr(total, item.exchangeRate))}</p>
              )}
            </dl>
          </div>
          {item.includeBankDetails && item.bankDetails ? (
            <div className="inv-bank">
              <span>Bank details</span>
              <p>{item.bankDetails}</p>
            </div>
          ) : null}
          <div className="inv-foot">
            <strong>{words.thanks}</strong>
            <span>hello@infonits.io · www.infonits.io</span>
          </div>
        </div>
        <footer className="invoice-preview-actions">
          {onEdit && (
            <button className="button button-outline" onClick={onEdit}>
              <Pencil size={15} /> Edit
            </button>
          )}
          <button className="button button-outline" onClick={onClose}>
            Close
          </button>
          <button
            className="button button-primary"
            onClick={() => void downloadInvoicePdf(item, client, project)}
          >
            <FileDown size={16} />
            Download PDF
          </button>
        </footer>
      </section>
    </div>
  );
}

function PaymentsModule({
  items,
  documents,
  projects,
  operatingExpenses,
  rates,
  formOpen,
  setFormOpen,
  onChange,
  onDocumentsChange,
}: {
  items: Payment[];
  documents: SalesDocument[];
  projects: ProjectRef[];
  operatingExpenses: OperatingExpense[];
  rates: Record<string, number>;
  formOpen: boolean;
  setFormOpen: (v: boolean) => void;
  onChange: (v: Payment[]) => void;
  onDocumentsChange: (v: SalesDocument[]) => void;
}) {
  const [page, setPage] = useState(0);
  const [draft, setDraft] = useState({
    type: 'Income' as Payment['type'],
    category: 'Project',
    note: '',
    amount: '',
    currency: 'LKR',
    date: today(),
    status: 'Paid' as Payment['status'],
  });
  const automaticRows = useMemo<Payment[]>(
    () => [
      ...documents
        .filter(
          (item) =>
            item.kind === 'Invoice' &&
            item.status === 'Paid' &&
            !items.some((payment) => payment.invoiceId === item.id),
        )
        .map((item) => ({
          id: `invoice-${item.id}`,
          type: 'Income' as const,
          category: 'Paid invoice',
          note: item.number,
          amount: item.amount,
          currency: item.currency,
          exchangeRate: item.exchangeRate,
          date: item.issueDate,
          status: 'Paid' as const,
        })),
      ...operatingExpenses.map((item) => ({
        id: `expense-${item.id}`,
        type: 'Expense' as const,
        category: item.category,
        note: item.description,
        amount: item.amount,
        currency: item.currency,
        exchangeRate: item.exchangeRate,
        date: item.date,
        status: 'Paid' as const,
      })),
      ...projects
        .filter((project) => project.workDue + project.workPaid > 0)
        .map((project) => ({
          id: `work-${project.id}`,
          type: 'Expense' as const,
          category: 'Project work',
          note: project.project,
          // Work cost is stored in the project's own currency.
          amount: project.workDue + project.workPaid,
          currency: project.currency,
          exchangeRate: project.exchangeRate || 1,
          date: today(),
          status: 'Paid' as const,
        })),
    ],
    [documents, items, operatingExpenses, projects],
  );
  const ledgerRows = useMemo(
    () =>
      [
        ...items.map((item) => ({ ...item, manual: true })),
        ...automaticRows.map((item) => ({ ...item, manual: false })),
      ].toSorted((left, right) => right.date.localeCompare(left.date)),
    [automaticRows, items],
  );
  const pageCount = Math.max(1, Math.ceil(ledgerRows.length / 10));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = ledgerRows.slice(safePage * 10, safePage * 10 + 10);
  const totals = useMemo(
    () =>
      ledgerRows.reduce(
        (sum, item) => {
          const value = lkr(item.amount, item.exchangeRate);
          if (item.status === 'Pending') return { ...sum, pending: sum.pending + value };
          if (item.type === 'Income') return { ...sum, income: sum.income + value };
          if (item.type === 'Expense') return { ...sum, expense: sum.expense + value };
          if (item.type === 'Loan') return { ...sum, loan: sum.loan + value };
          return { ...sum, assets: sum.assets + value };
        },
        { income: 0, expense: 0, assets: 0, loan: 0, pending: 0 },
      ),
    [ledgerRows],
  );
  const cashTotal = totals.income + totals.expense;
  const incomeShare = cashTotal ? Math.round((totals.income / cashTotal) * 100) : 0;
  const expenseShare = cashTotal ? 100 - incomeShare : 0;
  function changePayments(nextPayments: Payment[]) {
    onChange(nextPayments);
    const previousPaid = invoicePaymentsById(items);
    const nextPaid = invoicePaymentsById(nextPayments);
    onDocumentsChange(
      documents.map((document) => {
        if (document.kind !== 'Invoice') return document;
        const paid = nextPaid.get(document.id) ?? 0;
        if (paid === (previousPaid.get(document.id) ?? 0)) return document;
        const total = documentTotal(document);
        const due = invoiceDueDate(document) < today();
        return {
          ...document,
          status: paid >= total ? 'Paid' : paid > 0 ? 'Partial' : due ? 'Overdue' : 'Pending',
        };
      }),
    );
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const amount = Number(draft.amount);
    if (!draft.note.trim() || amount <= 0) return;
    changePayments([
      {
        id: crypto.randomUUID(),
        ...draft,
        note: draft.note.trim(),
        amount,
        exchangeRate: draft.currency === 'LKR' ? 1 : (rates[draft.currency] ?? 1),
      },
      ...items,
    ]);
    setDraft({
      type: 'Income',
      category: 'Project',
      note: '',
      amount: '',
      currency: 'LKR',
      date: today(),
      status: 'Paid',
    });
    setFormOpen(false);
  }
  return (
    <>
      <ModuleHeader
        eyebrow="FINANCE"
        title="Finance tracker"
        subtitle="Paid invoices, operating expenses and additional cash records in one connected ledger."
        action="Add transaction"
        onAction={() => setFormOpen(!formOpen)}
      />
      <section className="office-metrics">
        <Metric label="Total income" value={totals.income} tone="green" />
        <Metric label="Total outcome" value={totals.expense} tone="red" />
        <Metric label="Savings & gold" value={totals.assets} tone="blue" />
        <Metric label="Pending" value={totals.pending} tone="amber" />
      </section>
      <section className="finance-tracker-report" aria-label="Income and outcome report">
        <header>
          <div>
            <strong>Cash flow report</strong>
            <small>Live from paid invoices, projects and expenses</small>
          </div>
          <b className={totals.income - totals.expense >= 0 ? 'positive' : 'negative'}>
            {money(totals.income - totals.expense)} net
          </b>
        </header>
        <div className="finance-tracker-chart">
          <div>
            <span>Income</span>
            <i>
              <b style={{ width: `${incomeShare}%` }} />
            </i>
            <strong>{incomeShare}%</strong>
          </div>
          <div>
            <span>Outcome</span>
            <i>
              <b style={{ width: `${expenseShare}%` }} />
            </i>
            <strong>{expenseShare}%</strong>
          </div>
        </div>
        <div className="finance-tracker-sources">
          <span>
            <small>Paid invoices</small>
            <strong>
              {automaticRows.filter((item) => item.category === 'Paid invoice').length}
            </strong>
          </span>
          <span>
            <small>Automatic expenses</small>
            <strong>{automaticRows.filter((item) => item.type === 'Expense').length}</strong>
          </span>
          <span>
            <small>Additional records</small>
            <strong>{items.length}</strong>
          </span>
        </div>
      </section>
      {formOpen && (
        <FormModal
          title="Add finance record"
          subtitle="Record income, expenses, savings, gold or loans."
          icon={<CircleDollarSign size={19} />}
          onClose={() => setFormOpen(false)}
        >
          <form className="office-form" onSubmit={submit}>
            <label>
              <span>Type</span>
              <select
                value={draft.type}
                onChange={(e) => setDraft({ ...draft, type: e.target.value as Payment['type'] })}
              >
                {['Income', 'Expense', 'Saving', 'Gold', 'Loan'].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Category</span>
              <input
                value={draft.category}
                onChange={(e) => setDraft({ ...draft, category: e.target.value })}
              />
            </label>
            <label className="wide">
              <span>Note *</span>
              <input
                required
                value={draft.note}
                onChange={(e) => setDraft({ ...draft, note: e.target.value })}
              />
            </label>
            <label>
              <span>Currency</span>
              <select
                value={draft.currency}
                onChange={(e) => setDraft({ ...draft, currency: e.target.value })}
              >
                {currencies.map((c) => (
                  <option key={c}>{c}</option>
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
                onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
              />
            </label>
            <label>
              <span>Date</span>
              <input
                type="date"
                value={draft.date}
                onChange={(e) => setDraft({ ...draft, date: e.target.value })}
              />
            </label>
            <label>
              <span>Status</span>
              <StatusSelect
                tone={draft.status.toLowerCase()}
                value={draft.status}
                onChange={(e) =>
                  setDraft({ ...draft, status: e.target.value as Payment['status'] })
                }
              >
                <option>Paid</option>
                <option>Pending</option>
              </StatusSelect>
            </label>
            <button className="button button-primary" type="submit">
              <Check size={16} />
              Save record
            </button>
          </form>
        </FormModal>
      )}
      <section className="office-panel finance-ledger-panel">
        {!ledgerRows.length ? (
          <Empty
            icon={<CircleDollarSign size={25} />}
            title="No payment records"
            text="Add income, expense or asset records here."
          />
        ) : (
          <div className="office-table-wrap">
            <table className="office-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Category</th>
                  <th>Note</th>
                  <th>Status</th>
                  <th>Amount</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {pageRows.map((item) => (
                  <tr className="finance-ledger-row" key={item.id}>
                    <td data-label="Date">{formatDate(item.date)}</td>
                    <td data-label="Type">
                      <span className={`office-pill ${item.type.toLowerCase()}`}>{item.type}</span>
                    </td>
                    <td data-label="Category">
                      {item.category}
                      <small>
                        {item.receiptNumber ?? (item.manual ? 'Additional record' : 'Automatic')}
                      </small>
                    </td>
                    <td data-label="Note">{item.note}</td>
                    <td data-label="Status">
                      {item.manual ? (
                        <button
                          className={`office-status-button ${item.status.toLowerCase()}`}
                          onClick={() =>
                            changePayments(
                              items.map((x) =>
                                x.id === item.id
                                  ? { ...x, status: x.status === 'Paid' ? 'Pending' : 'Paid' }
                                  : x,
                              ),
                            )
                          }
                        >
                          {item.status}
                        </button>
                      ) : (
                        <span className="office-status-button paid">Paid</span>
                      )}
                    </td>
                    <td
                      data-label="Amount"
                      className={item.type === 'Income' ? 'office-positive' : 'office-negative'}
                    >
                      <strong>
                        {item.type === 'Income'
                          ? `+${money(lkr(item.amount, item.exchangeRate))}`
                          : money(-lkr(item.amount, item.exchangeRate))}
                      </strong>
                      <small>{formatMoney(item.amount, item.currency)}</small>
                    </td>
                    <td data-label="Actions" className="office-row-actions">
                      {item.manual && (
                        <button
                          className="local-delete"
                          aria-label="Delete record"
                          onClick={() => changePayments(items.filter((x) => x.id !== item.id))}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <PaginationControls page={safePage} pageCount={pageCount} onPageChange={setPage} />
          </div>
        )}
      </section>
    </>
  );
}

function TeamModule({
  items,
  tasks,
  search,
  setSearch,
  formOpen,
  setFormOpen,
  onChange,
}: {
  items: TeamMember[];
  tasks: CalendarEvent[];
  search: string;
  setSearch: (v: string) => void;
  formOpen: boolean;
  setFormOpen: (v: boolean) => void;
  onChange: (v: TeamMember[]) => void;
}) {
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState('');
  const [editingId, setEditingId] = useState('');
  const [draft, setDraft] = useState({
    name: '',
    role: '',
    email: '',
    phone: '',
    employment: 'Full-time',
  });
  const visible = items.filter((x) =>
    `${x.name} ${x.role}`.toLowerCase().includes(search.toLowerCase()),
  );
  const pageCount = Math.max(1, Math.ceil(visible.length / 10));
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = visible.slice(safePage * 10, safePage * 10 + 10);
  const selected = items.find((item) => item.id === selectedId);
  const openTasks = tasks.filter((task) => task.type === 'Task' && !task.completed);
  const taskCount = (memberId: string) =>
    openTasks.filter((task) => task.memberId === memberId).length;
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim() || !draft.role.trim()) return;
    onChange([{ id: crypto.randomUUID(), ...draft, status: 'Active' }, ...items]);
    setDraft({ name: '', role: '', email: '', phone: '', employment: 'Full-time' });
    setFormOpen(false);
  }
  return (
    <>
      <ModuleHeader
        eyebrow="PEOPLE"
        title="Team"
        subtitle="Keep roles, contacts and availability easy to scan."
        action="Add member"
        onAction={() => setFormOpen(!formOpen)}
      />
      {formOpen && (
        <FormModal
          title="Add team member"
          subtitle="Add contact, role and employment details."
          icon={<UsersRound size={19} />}
          onClose={() => setFormOpen(false)}
        >
          <form className="office-form" onSubmit={submit}>
            {(['name', 'role', 'email', 'phone'] as const).map((k) => (
              <label key={k}>
                <span>
                  {k[0].toUpperCase() + k.slice(1)}
                  {k === 'name' || k === 'role' ? ' *' : ''}
                </span>
                <input
                  required={k === 'name' || k === 'role'}
                  type={k === 'email' ? 'email' : 'text'}
                  value={draft[k]}
                  onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
                />
              </label>
            ))}
            <label>
              <span>Employment</span>
              <select
                value={draft.employment}
                onChange={(e) => setDraft({ ...draft, employment: e.target.value })}
              >
                <option>Full-time</option>
                <option>Part-time</option>
                <option>Freelance</option>
              </select>
            </label>
            <button className="button button-primary" type="submit">
              <Check size={16} />
              Save member
            </button>
          </form>
        </FormModal>
      )}
      {items.length ? (
        <section className="team-workload" aria-label="Team workload">
          <header>
            <div>
              <strong>Current workload</strong>
              <small>Open tasks assigned to each active team member</small>
            </div>
            <span>{openTasks.filter((task) => !task.memberId).length} unassigned</span>
          </header>
          <div>
            {items
              .filter((item) => item.status === 'Active')
              .map((item) => {
                const count = taskCount(item.id);
                const capacity = Math.min(100, count * 20);
                return (
                  <article key={item.id}>
                    <span className="office-avatar">{item.name.slice(0, 2).toUpperCase()}</span>
                    <div>
                      <strong>{item.name}</strong>
                      <small>
                        {count ? `${count} open task${count === 1 ? '' : 's'}` : 'Available'}
                      </small>
                      <i>
                        <b style={{ width: `${capacity}%` }} />
                      </i>
                    </div>
                  </article>
                );
              })}
          </div>
        </section>
      ) : null}
      <section className="office-panel office-team-panel">
        <div className="office-toolbar">
          <SearchBox
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(0);
            }}
            placeholder="Search team"
          />
          <span>{items.filter((x) => x.status === 'Active').length} active</span>
        </div>
        {!visible.length ? (
          <Empty
            icon={<UsersRound size={25} />}
            title="No team members"
            text="Add people to assign project and post work."
          />
        ) : (
          <div className="office-card-grid">
            {pageItems.map((item) => (
              <article className="office-person" key={item.id}>
                <span className="office-avatar">{item.name.slice(0, 2).toUpperCase()}</span>
                <div>
                  <h3>{item.name}</h3>
                  <p>
                    {item.role} · {item.employment}
                  </p>
                  <small>{item.email || item.phone || 'No contact added'}</small>
                </div>
                <button
                  className={`office-status-button ${item.status.toLowerCase()}`}
                  onClick={() =>
                    onChange(
                      items.map((x) =>
                        x.id === item.id
                          ? { ...x, status: x.status === 'Active' ? 'Inactive' : 'Active' }
                          : x,
                      ),
                    )
                  }
                >
                  {item.status}
                </button>
                <div className="office-person-actions">
                  <button
                    className="local-row-action neutral"
                    aria-label={`View ${item.name}`}
                    onClick={() => {
                      setSelectedId(item.id);
                      setEditingId('');
                    }}
                  >
                    <Eye size={15} />
                  </button>
                  <button
                    className="local-row-action neutral"
                    aria-label={`Edit ${item.name}`}
                    onClick={() => {
                      setSelectedId(item.id);
                      setEditingId(item.id);
                    }}
                  >
                    <Pencil size={15} />
                  </button>
                </div>
                <button
                  className="local-delete"
                  aria-label={`Delete ${item.name}`}
                  onClick={() => onChange(items.filter((x) => x.id !== item.id))}
                >
                  <Trash2 size={15} />
                </button>
              </article>
            ))}
          </div>
        )}
        <PaginationControls page={safePage} pageCount={pageCount} onPageChange={setPage} />
      </section>
      {selected && (
        <div
          className="local-modal-layer"
          role="presentation"
          onMouseDown={() => setSelectedId('')}
        >
          <section
            className="local-modal office-person-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="team-member-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <span className="local-modal-icon">
                  <UserRound size={19} />
                </span>
                <div>
                  <h2 id="team-member-title">{selected.name}</h2>
                  <p>Team member profile and contact details</p>
                </div>
              </div>
              <button aria-label="Close team member" onClick={() => setSelectedId('')}>
                <X size={19} />
              </button>
            </header>
            {editingId === selected.id ? (
              <form
                className="office-form team-member-editor"
                onSubmit={(event) => {
                  event.preventDefault();
                  setEditingId('');
                }}
              >
                {(['name', 'role', 'email', 'phone'] as const).map((field) => (
                  <label key={field}>
                    <span>{field[0].toUpperCase() + field.slice(1)}</span>
                    <input
                      type={field === 'email' ? 'email' : 'text'}
                      value={selected[field]}
                      onChange={(event) =>
                        onChange(
                          items.map((item) =>
                            item.id === selected.id
                              ? { ...item, [field]: event.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </label>
                ))}
                <label>
                  <span>Employment</span>
                  <select
                    value={selected.employment}
                    onChange={(event) =>
                      onChange(
                        items.map((item) =>
                          item.id === selected.id
                            ? { ...item, employment: event.target.value }
                            : item,
                        ),
                      )
                    }
                  >
                    <option>Full-time</option>
                    <option>Part-time</option>
                    <option>Freelance</option>
                  </select>
                </label>
                <label>
                  <span>Status</span>
                  <StatusSelect
                    tone={selected.status.toLowerCase()}
                    value={selected.status}
                    onChange={(event) =>
                      onChange(
                        items.map((item) =>
                          item.id === selected.id
                            ? { ...item, status: event.target.value as TeamMember['status'] }
                            : item,
                        ),
                      )
                    }
                  >
                    <option>Active</option>
                    <option>Inactive</option>
                  </StatusSelect>
                </label>
                <button className="button button-primary" type="submit">
                  <Check size={16} /> Save changes
                </button>
              </form>
            ) : (
              <div className="office-person-details">
                <span className="office-avatar large">
                  {selected.name.slice(0, 2).toUpperCase()}
                </span>
                <div>
                  <small>Role</small>
                  <strong>{selected.role}</strong>
                </div>
                <div>
                  <small>Employment</small>
                  <strong>{selected.employment}</strong>
                </div>
                <div>
                  <small>Email</small>
                  <strong>{selected.email || 'Not added'}</strong>
                </div>
                <div>
                  <small>Phone</small>
                  <strong>{selected.phone || 'Not added'}</strong>
                </div>
                <div>
                  <small>Status</small>
                  <strong>{selected.status}</strong>
                </div>
                <button className="button button-primary" onClick={() => setEditingId(selected.id)}>
                  <Pencil size={16} /> Edit member
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

function PostsModule({
  items,
  events,
  renewals,
  clients,
  projects,
  team,
  formOpen,
  setFormOpen,
  onChange,
  onEventsChange,
}: {
  items: PostPlan[];
  events: CalendarEvent[];
  renewals: Renewal[];
  clients: ClientRef[];
  projects: ProjectRef[];
  team: TeamMember[];
  formOpen: boolean;
  setFormOpen: (v: boolean) => void;
  onChange: (v: PostPlan[]) => void;
  onEventsChange: (v: CalendarEvent[]) => void;
}) {
  const [planPage, setPlanPage] = useState(0);
  const [recordPage, setRecordPage] = useState(0);
  const [draft, setDraft] = useState({
    clientId: '',
    projectId: '',
    platform: 'Instagram',
    month: thisMonth(),
    required: '12',
    memberId: '',
  });
  const [calendarMonth, setCalendarMonth] = useState(thisMonth());
  const [eventDate, setEventDate] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [quickPostPlan, setQuickPostPlan] = useState<PostPlan | null>(null);
  const names = new Map(clients.map((client) => [client.id, clientLabel(client)]));
  const projectNames = new Map(projects.map((project) => [project.id, project.project]));
  const monthPlans = items.filter((item) => item.month === calendarMonth);
  const postEvents = events.filter(
    (event) => event.type === 'Post' && event.date.startsWith(calendarMonth),
  );
  const postCalendarEvents: CalendarEvent[] = [
    ...events,
    ...renewals
      .flatMap((renewal) => [
        {
          id: `post-domain-${renewal.id}`,
          title: `${renewal.website} domain`,
          date: renewal.domainDue,
          type: 'Renewal',
        },
        {
          id: `post-hosting-${renewal.id}`,
          title: `${renewal.website} hosting`,
          date: renewal.hostingDue,
          type: 'Renewal',
        },
      ])
      .filter((event) => event.date),
  ].filter((event) => event.date.startsWith(calendarMonth));
  const required = monthPlans.reduce((sum, item) => sum + item.required, 0);
  const recordedPosts = postEvents.reduce((sum, event) => sum + (event.count ?? 1), 0);
  const legacyPosted = monthPlans.reduce((sum, item) => sum + item.posted, 0);
  const posted = Math.max(recordedPosts, legacyPosted);
  const remaining = Math.max(0, required - posted);
  const [, selectedMonth] = calendarMonth.split('-').map(Number);
  const selectedYear = Number(calendarMonth.slice(0, 4));
  const selectedDays = new Date(selectedYear, selectedMonth, 0).getDate();
  const elapsedRatio =
    calendarMonth < thisMonth()
      ? 1
      : calendarMonth > thisMonth()
        ? 0
        : Math.min(1, new Date().getDate() / selectedDays);
  const expected = monthPlans.reduce(
    (sum, item) => sum + Math.floor(item.required * elapsedRatio),
    0,
  );
  const missed = Math.max(0, expected - posted);
  const activeProjects = projects.length;
  const planPageCount = Math.max(1, Math.ceil(items.length / 10));
  const safePlanPage = Math.min(planPage, planPageCount - 1);
  const pagePlans = items.slice(safePlanPage * 10, safePlanPage * 10 + 10);
  const recordPageCount = Math.max(1, Math.ceil(postEvents.length / 10));
  const safeRecordPage = Math.min(recordPage, recordPageCount - 1);
  const pagePostEvents = postEvents.slice(safeRecordPage * 10, safeRecordPage * 10 + 10);
  const eventDraft =
    selectedEvent ??
    (quickPostPlan && eventDate
      ? {
          id: '',
          title: '',
          date: eventDate,
          type: 'Post',
          clientId: quickPostPlan.clientId,
          projectId: quickPostPlan.projectId,
          platform: quickPostPlan.platform,
          count: 1,
        }
      : undefined);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const planRequired = Number(draft.required);
    if (!draft.clientId || planRequired <= 0) return;
    onChange([{ id: crypto.randomUUID(), ...draft, required: planRequired, posted: 0 }, ...items]);
    setCalendarMonth(draft.month);
    setFormOpen(false);
  }

  const defaultUpdateDate = calendarMonth === thisMonth() ? today() : `${calendarMonth}-01`;

  return (
    <>
      <ModuleHeader
        eyebrow="DELIVERY"
        title="Post tracker"
        subtitle="Plan monthly content, assign work and record every posted update."
        action="Add post plan"
        onAction={() => setFormOpen(!formOpen)}
      >
        <input
          className="office-month"
          type="month"
          value={calendarMonth}
          onChange={(event) => {
            setCalendarMonth(event.target.value);
            setRecordPage(0);
          }}
          aria-label="Post tracker month"
        />
        <button
          className="button button-outline"
          onClick={() => {
            setSelectedEvent(null);
            setQuickPostPlan(null);
            setEventDate(defaultUpdateDate);
          }}
        >
          <Plus size={16} /> Add posted update
        </button>
      </ModuleHeader>

      <section className="office-post-summary" aria-label="Post tracker totals">
        <article className="blue">
          <span>
            <Folder size={20} />
          </span>
          <div>
            <small>Active projects</small>
            <strong>{activeProjects}</strong>
          </div>
        </article>
        <article className="purple">
          <span>
            <Send size={20} />
          </span>
          <div>
            <small>Posted this month</small>
            <strong>{posted}</strong>
          </div>
        </article>
        <article className="orange">
          <span>
            <FileText size={20} />
          </span>
          <div>
            <small>Remaining posts</small>
            <strong>{remaining}</strong>
          </div>
        </article>
        <article className="red">
          <span>
            <AlertTriangle size={20} />
          </span>
          <div>
            <small>Missed posts</small>
            <strong>{missed}</strong>
          </div>
        </article>
      </section>

      {formOpen && (
        <FormModal
          title="Add post plan"
          subtitle="Set a client, channel, owner and monthly target."
          icon={<Send size={19} />}
          onClose={() => setFormOpen(false)}
        >
          <form className="office-form office-plan-form" onSubmit={submit}>
            <label>
              <span>Client *</span>
              <select
                required
                value={draft.clientId}
                onChange={(event) => setDraft({ ...draft, clientId: event.target.value })}
              >
                <option value="">Choose client</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {clientLabel(client)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Project</span>
              <select
                value={draft.projectId}
                onChange={(event) => setDraft({ ...draft, projectId: event.target.value })}
              >
                <option value="">No project</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.project}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Platform</span>
              <select
                value={draft.platform}
                onChange={(event) => setDraft({ ...draft, platform: event.target.value })}
              >
                <option>Instagram</option>
                <option>Facebook</option>
                <option>TikTok</option>
              </select>
            </label>
            <label>
              <span>Month</span>
              <input
                type="month"
                value={draft.month}
                onChange={(event) => setDraft({ ...draft, month: event.target.value })}
              />
            </label>
            <label>
              <span>Required posts</span>
              <input
                type="number"
                min="1"
                value={draft.required}
                onChange={(event) => setDraft({ ...draft, required: event.target.value })}
              />
            </label>
            <label>
              <span>Assign to</span>
              <select
                value={draft.memberId}
                onChange={(event) => setDraft({ ...draft, memberId: event.target.value })}
              >
                <option value="">Unassigned</option>
                {team.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </label>
            <button className="button button-primary" type="submit">
              <Check size={16} /> Save plan
            </button>
          </form>
        </FormModal>
      )}

      <section className="office-post-workspace">
        <article className="office-post-projects">
          <header>
            <div>
              <h2>Projects</h2>
              <p>Client plans, channel and monthly progress</p>
            </div>
          </header>
          {!items.length ? (
            <Empty
              icon={<Folder size={24} />}
              title="No post plans"
              text="Add a monthly target for a client project."
            />
          ) : (
            <div className="office-table-wrap">
              <table className="office-table office-post-project-table">
                <thead>
                  <tr>
                    <th>Client / project</th>
                    <th>Platform</th>
                    <th>Team</th>
                    <th>Posts</th>
                    <th>Update</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {pagePlans.map((item) => {
                    const tracked = item.month === calendarMonth;
                    const eventCount = postEvents
                      .filter(
                        (event) =>
                          event.clientId === item.clientId &&
                          (!event.projectId || event.projectId === item.projectId),
                      )
                      .reduce((sum, event) => sum + (event.count ?? 1), 0);
                    const postedCount = Math.max(item.posted, eventCount);
                    return (
                      <tr key={item.id}>
                        <td data-label="Client">
                          <strong className="office-post-client-name">
                            <i style={{ backgroundColor: clientColor(item.clientId) }} />
                            <span>{names.get(item.clientId) || 'Unknown'}</span>
                          </strong>
                          <small>{projectNames.get(item.projectId) || 'No project'}</small>
                        </td>
                        <td data-label="Platform">
                          <span
                            className={`office-platform-badge ${socialPlatform(item.platform).toLowerCase()}`}
                            aria-label={socialPlatform(item.platform)}
                            title={socialPlatform(item.platform)}
                          >
                            {platformIcon(item.platform)}
                            <span>{socialPlatform(item.platform)}</span>
                          </span>
                        </td>
                        <td data-label="Team">
                          <Select
                            className="office-inline-select"
                            value={item.memberId}
                            onChange={(event) =>
                              onChange(
                                items.map((plan) =>
                                  plan.id === item.id
                                    ? { ...plan, memberId: event.target.value }
                                    : plan,
                                ),
                              )
                            }
                          >
                            <option value="">Not assigned</option>
                            {team.map((member) => (
                              <option key={member.id} value={member.id}>
                                {member.name}
                              </option>
                            ))}
                          </Select>
                        </td>
                        <td data-label="Posts" className="office-post-progress">
                          {tracked ? (
                            <>
                              <strong>
                                {postedCount}/{item.required}
                              </strong>
                              <small>{Math.max(0, item.required - postedCount)} left</small>
                            </>
                          ) : (
                            <small>Not tracked</small>
                          )}
                        </td>
                        <td data-label="Update">
                          <button
                            type="button"
                            className="office-post-update"
                            onClick={() => {
                              setSelectedEvent(null);
                              setQuickPostPlan(item);
                              setEventDate(defaultUpdateDate);
                            }}
                          >
                            <Plus size={14} /> Add update
                          </button>
                        </td>
                        <td className="office-row-actions">
                          <button
                            className="local-delete"
                            aria-label="Delete post plan"
                            onClick={() => onChange(items.filter((plan) => plan.id !== item.id))}
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <PaginationControls
                page={safePlanPage}
                pageCount={planPageCount}
                onPageChange={setPlanPage}
              />
            </div>
          )}
        </article>

        <article className="office-post-calendar compact" aria-label="Post calendar">
          <header>
            <div>
              <CalendarDays size={20} />
              <span>
                <strong>Post calendar</strong>
                <small>Posted updates and events</small>
              </span>
            </div>
          </header>
          <MonthCalendar
            month={calendarMonth}
            events={postCalendarEvents}
            onDateClick={(date) => {
              setSelectedEvent(null);
              setQuickPostPlan(null);
              setEventDate(date);
            }}
            onEventClick={(event) => {
              setSelectedEvent(event);
              setQuickPostPlan(null);
              setEventDate(event.date);
            }}
            compact
          />
        </article>
      </section>

      <section className="office-post-records">
        <header>
          <div>
            <h2>Posted records</h2>
            <p>
              {postEvents.length
                ? `${postEvents.length} updates this month`
                : 'No posted records for this month'}
            </p>
          </div>
        </header>
        <div className="office-table-wrap">
          <table className="office-table">
            <thead>
              <tr>
                <th>No.</th>
                <th>Date</th>
                <th>Client</th>
                <th>Project</th>
                <th>Platform</th>
                <th>Count</th>
                <th>Remarks</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {!postEvents.length ? (
                <tr>
                  <td colSpan={8} className="office-table-empty">
                    Click a calendar date to add the first posted update.
                  </td>
                </tr>
              ) : (
                pagePostEvents.map((event, index) => (
                  <tr key={event.id}>
                    <td>{String(safeRecordPage * 10 + index + 1).padStart(2, '0')}</td>
                    <td>{formatDate(event.date)}</td>
                    <td>
                      <strong>{names.get(event.clientId || '') || '—'}</strong>
                    </td>
                    <td>{projectNames.get(event.projectId || '') || '—'}</td>
                    <td>{event.platform || '—'}</td>
                    <td>{event.count ?? 1}</td>
                    <td>{event.remarks || event.title}</td>
                    <td>
                      <button
                        className="local-delete"
                        aria-label={`Delete ${event.title}`}
                        onClick={() =>
                          onEventsChange(events.filter((item) => item.id !== event.id))
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          <PaginationControls
            page={safeRecordPage}
            pageCount={recordPageCount}
            onPageChange={setRecordPage}
          />
        </div>
      </section>

      {eventDate && (
        <CalendarEventModal
          key={`${selectedEvent?.id ?? quickPostPlan?.id ?? 'new'}-${eventDate}`}
          initialDate={eventDate}
          initialEvent={eventDraft}
          dateEvents={postCalendarEvents.filter((event) => event.date === eventDate)}
          readOnly={Boolean(
            selectedEvent && !events.some((event) => event.id === selectedEvent.id),
          )}
          postMode
          clients={clients}
          projects={projects}
          onSelectEvent={(event) => setSelectedEvent(event)}
          onClose={() => {
            setEventDate(null);
            setSelectedEvent(null);
            setQuickPostPlan(null);
          }}
          onSave={(event) => {
            onEventsChange(
              selectedEvent
                ? events.map((item) =>
                    item.id === selectedEvent.id ? { id: item.id, ...event } : item,
                  )
                : [...events, { id: crypto.randomUUID(), ...event }],
            );
            setEventDate(null);
            setSelectedEvent(null);
            setQuickPostPlan(null);
          }}
          onDelete={
            selectedEvent && events.some((event) => event.id === selectedEvent.id)
              ? () => {
                  onEventsChange(events.filter((event) => event.id !== selectedEvent.id));
                  setEventDate(null);
                  setSelectedEvent(null);
                  setQuickPostPlan(null);
                }
              : undefined
          }
        />
      )}
    </>
  );
}

function RenewalsModule({
  items,
  formOpen,
  setFormOpen,
  onChange,
}: {
  items: Renewal[];
  formOpen: boolean;
  setFormOpen: (v: boolean) => void;
  onChange: (v: Renewal[]) => void;
}) {
  const [page, setPage] = useState(0);
  const [checkingId, setCheckingId] = useState('');
  const [monitorMessage, setMonitorMessage] = useState('');
  const [pairing, setPairing] = useState<{
    website: string;
    appUrl: string;
    siteId: string;
    token: string;
    setupCode: string;
    pluginUrl: string;
  } | null>(null);
  const [draft, setDraft] = useState({
    website: '',
    username: '',
    websiteUrl: '',
    domainLogin: '',
    serverLogin: '',
    domainProvider: '',
    hostingProvider: '',
    hostingPlan: '',
    siteStatus: 'Unknown' as NonNullable<Renewal['siteStatus']>,
    lastChecked: '',
    notes: '',
    domainDue: '',
    hostingDue: '',
  });
  const [editingId, setEditingId] = useState('');
  const soon = items.filter((x) =>
    [x.domainDue, x.hostingDue].some(
      (d) =>
        d &&
        new Date(d).getTime() - Date.now() < 31 * 86400000 &&
        new Date(d).getTime() >= Date.now(),
    ),
  ).length;
  const online = items.filter((item) => item.siteStatus === 'Online').length;
  const needsAttention = items.filter(
    (item) => item.siteStatus === 'Issue' || item.siteStatus === 'Offline',
  ).length;
  const connectedAgents = items.filter((item) => item.agentConnected).length;
  const pageCount = Math.max(1, Math.ceil(items.length / 10));
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = items.slice(safePage * 10, safePage * 10 + 10);
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.website.trim()) return;
    const next = { id: editingId || crypto.randomUUID(), ...draft, website: draft.website.trim() };
    onChange(
      editingId ? items.map((item) => (item.id === editingId ? next : item)) : [next, ...items],
    );
    setDraft({
      website: '',
      username: '',
      websiteUrl: '',
      domainLogin: '',
      serverLogin: '',
      domainProvider: '',
      hostingProvider: '',
      hostingPlan: '',
      siteStatus: 'Unknown',
      lastChecked: '',
      notes: '',
      domainDue: '',
      hostingDue: '',
    });
    setEditingId('');
    setFormOpen(false);
  }
  function editRenewal(item: Renewal) {
    setDraft({
      website: item.website,
      username: item.username,
      websiteUrl: item.websiteUrl,
      domainLogin: item.domainLogin ?? '',
      serverLogin: item.serverLogin ?? '',
      domainProvider: item.domainProvider ?? '',
      hostingProvider: item.hostingProvider ?? '',
      hostingPlan: item.hostingPlan ?? '',
      siteStatus: item.siteStatus ?? 'Unknown',
      lastChecked: item.lastChecked ?? '',
      notes: item.notes ?? '',
      domainDue: item.domainDue,
      hostingDue: item.hostingDue,
    });
    setEditingId(item.id);
    setFormOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function checkNow(item: Renewal) {
    if (!item.websiteUrl) {
      setMonitorMessage('Add the website URL before checking.');
      return;
    }
    setCheckingId(item.id);
    setMonitorMessage('');
    try {
      const response = await fetch('/api/website-care/check', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ siteId: item.id }),
      });
      const result = (await response.json()) as {
        error?: string;
        check?: {
          status: NonNullable<Renewal['siteStatus']>;
          checkedAt: string;
          httpStatus: number | null;
          responseMs: number | null;
          finalUrl: string;
          error: string;
        };
      };
      if (!response.ok || !result.check) throw new Error(result.error || 'Website check failed.');
      const check = result.check;
      onChange(
        items.map((current) =>
          current.id === item.id
            ? {
                ...current,
                siteStatus: check.status,
                lastChecked: check.checkedAt,
                monitorHttpStatus: check.httpStatus,
                monitorResponseMs: check.responseMs,
                monitorFinalUrl: check.finalUrl,
                monitorError: check.error,
              }
            : current,
        ),
      );
      setMonitorMessage(
        `${item.website}: ${check.status}${check.httpStatus ? ` · HTTP ${check.httpStatus}` : ''}`,
      );
    } catch (error) {
      setMonitorMessage(error instanceof Error ? error.message : 'Website check failed.');
    } finally {
      setCheckingId('');
    }
  }
  async function connectAgent(item: Renewal) {
    setMonitorMessage('');
    try {
      const response = await fetch('/api/website-care/pair', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ siteId: item.id }),
      });
      const result = (await response.json()) as {
        error?: string;
        appUrl?: string;
        siteId?: string;
        tokenVersion?: string;
        token?: string;
        setupCode?: string;
        pluginUrl?: string;
      };
      if (
        !response.ok ||
        !result.appUrl ||
        !result.siteId ||
        !result.tokenVersion ||
        !result.token ||
        !result.setupCode ||
        !result.pluginUrl
      ) {
        throw new Error(result.error || 'Unable to connect the agent.');
      }
      onChange(
        items.map((current) =>
          current.id === item.id ? { ...current, agentTokenVersion: result.tokenVersion } : current,
        ),
      );
      setPairing({
        website: item.website,
        appUrl: result.appUrl,
        siteId: result.siteId,
        token: result.token,
        setupCode: result.setupCode,
        pluginUrl: result.pluginUrl,
      });
    } catch (error) {
      setMonitorMessage(error instanceof Error ? error.message : 'Unable to connect the agent.');
    }
  }
  async function copyPairingValue(value: string) {
    await navigator.clipboard.writeText(value);
    setMonitorMessage('Copied to clipboard.');
  }
  const readableTime = (value?: string) => (value ? formatDateTime(value) : 'Not checked yet');
  return (
    <>
      <ModuleHeader
        eyebrow="ADMIN"
        title="Website care"
        subtitle="Track WordPress sites, current health, domain and hosting renewals in one place."
        action="Add website"
        onAction={() => setFormOpen(!formOpen)}
      >
        <span className="office-due-chip">{soon} due soon</span>
      </ModuleHeader>
      <section className="website-care-kpis" aria-label="Website care overview">
        <article>
          <Globe2 size={19} />
          <span>Total websites</span>
          <strong>{items.length}</strong>
        </article>
        <article className="online">
          <CheckCircle2 size={19} />
          <span>Online</span>
          <strong>{online}</strong>
        </article>
        <article className="attention">
          <AlertTriangle size={19} />
          <span>Need attention</span>
          <strong>{needsAttention}</strong>
        </article>
        <article className="agents">
          <PlugZap size={19} />
          <span>Agents connected</span>
          <strong>{connectedAgents}</strong>
        </article>
        <article className="renewal">
          <CalendarDays size={19} />
          <span>Due within 30 days</span>
          <strong>{soon}</strong>
        </article>
      </section>
      {monitorMessage ? (
        <p className="website-care-message" role="status">
          {monitorMessage}
        </p>
      ) : null}
      {pairing ? (
        <FormModal
          title={`Connect ${pairing.website}`}
          subtitle="Install the read-only agent, then paste these three connection values in WordPress."
          icon={<PlugZap size={19} />}
          className="website-agent-modal"
          onClose={() => setPairing(null)}
        >
          <div className="website-agent-setup">
            <ol>
              <li>
                <strong>Install the plugin</strong>
                <span>WordPress → Plugins → Add New → Upload Plugin.</span>
                <a className="button" href={pairing.pluginUrl} download>
                  <Download size={16} /> Download read-only plugin
                </a>
              </li>
              <li>
                <strong>Open the connection page</strong>
                <span>WordPress → Settings → Infonits Site Agent.</span>
              </li>
              <li>
                <strong>Paste one connection code</strong>
                <span>Click “Connect &amp; send test” in WordPress.</span>
              </li>
            </ol>
            <label className="website-agent-copy website-agent-copy-primary">
              <span>Connection code — recommended</span>
              <span>
                <input readOnly value={pairing.setupCode} type="password" />
                <button
                  className="button button-primary"
                  type="button"
                  aria-label="Copy connection code"
                  onClick={() => void copyPairingValue(pairing.setupCode)}
                >
                  <Copy size={15} /> Copy
                </button>
              </span>
            </label>
            <details className="website-agent-advanced">
              <summary>Advanced: copy values separately</summary>
              <div>
                {[
                  ['Website Care URL', pairing.appUrl],
                  ['Site ID', pairing.siteId],
                  ['Agent token', pairing.token],
                ].map(([label, value]) => (
                  <label className="website-agent-copy" key={label}>
                    <span>{label}</span>
                    <span>
                      <input
                        readOnly
                        value={value}
                        type={label === 'Agent token' ? 'password' : 'text'}
                      />
                      <button
                        className="button"
                        type="button"
                        aria-label={`Copy ${label}`}
                        onClick={() => void copyPairingValue(value)}
                      >
                        <Copy size={15} />
                      </button>
                    </span>
                  </label>
                ))}
              </div>
            </details>
            <div className="website-agent-privacy">
              <ShieldCheck size={18} />
              <p>
                Reports versions, update counts, HTTPS and debug state only. It cannot edit posts,
                users, plugins or settings. Reopening this window keeps the same connection token.
              </p>
            </div>
          </div>
        </FormModal>
      ) : null}
      {formOpen && (
        <FormModal
          title={`${editingId ? 'Edit' : 'Add'} website`}
          subtitle="Save website care and renewal details. Passwords are never stored here."
          icon={<Globe2 size={19} />}
          onClose={() => setFormOpen(false)}
        >
          <form className="office-form" onSubmit={submit}>
            <label>
              <span>Website *</span>
              <input
                required
                value={draft.website}
                onChange={(e) => setDraft({ ...draft, website: e.target.value })}
              />
            </label>
            <label>
              <span>Username</span>
              <input
                value={draft.username}
                onChange={(e) => setDraft({ ...draft, username: e.target.value })}
              />
            </label>
            <label className="wide">
              <span>Website URL</span>
              <input
                type="url"
                value={draft.websiteUrl}
                onChange={(e) => setDraft({ ...draft, websiteUrl: e.target.value })}
              />
            </label>
            <label>
              <span>Domain login ID</span>
              <input
                autoComplete="off"
                placeholder="Username or account email"
                value={draft.domainLogin}
                onChange={(e) => setDraft({ ...draft, domainLogin: e.target.value })}
              />
            </label>
            <label>
              <span>Server login ID</span>
              <input
                autoComplete="off"
                placeholder="Username only — no password"
                value={draft.serverLogin}
                onChange={(e) => setDraft({ ...draft, serverLogin: e.target.value })}
              />
            </label>
            <label>
              <span>Current status</span>
              <select
                value={draft.siteStatus}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    siteStatus: event.target.value as NonNullable<Renewal['siteStatus']>,
                  })
                }
              >
                <option>Unknown</option>
                <option>Online</option>
                <option>Issue</option>
                <option>Offline</option>
                <option>Maintenance</option>
              </select>
            </label>
            <label>
              <span>Last checked</span>
              <input
                type="datetime-local"
                value={draft.lastChecked}
                onChange={(event) => setDraft({ ...draft, lastChecked: event.target.value })}
              />
            </label>
            <label>
              <span>Domain provider</span>
              <input
                placeholder="Cloudflare, Namecheap…"
                value={draft.domainProvider}
                onChange={(event) => setDraft({ ...draft, domainProvider: event.target.value })}
              />
            </label>
            <label>
              <span>Hosting provider</span>
              <input
                placeholder="Hostinger, cPanel…"
                value={draft.hostingProvider}
                onChange={(event) => setDraft({ ...draft, hostingProvider: event.target.value })}
              />
            </label>
            <label className="wide">
              <span>Hosting plan / server</span>
              <input
                placeholder="Plan, server region or account reference"
                value={draft.hostingPlan}
                onChange={(event) => setDraft({ ...draft, hostingPlan: event.target.value })}
              />
            </label>
            <label>
              <span>Domain renewal</span>
              <input
                type="date"
                value={draft.domainDue}
                onChange={(e) => setDraft({ ...draft, domainDue: e.target.value })}
              />
            </label>
            <label>
              <span>Hosting renewal</span>
              <input
                type="date"
                value={draft.hostingDue}
                onChange={(e) => setDraft({ ...draft, hostingDue: e.target.value })}
              />
            </label>
            <label className="wide">
              <span>Care notes</span>
              <textarea
                rows={3}
                placeholder="WordPress version, plugins, backup notes or known issues"
                value={draft.notes}
                onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
              />
            </label>
            <button className="button button-primary" type="submit">
              <Check size={16} />
              {editingId ? 'Update' : 'Save'} website
            </button>
          </form>
        </FormModal>
      )}
      <section className="office-panel office-renewal-panel">
        {!items.length ? (
          <Empty
            icon={<Globe2 size={25} />}
            title="No websites saved"
            text="Add a WordPress site to track health, domain and hosting details."
          />
        ) : (
          <div className="office-table-wrap">
            <table className="office-table">
              <thead>
                <tr>
                  <th>Website</th>
                  <th>Availability</th>
                  <th>WordPress</th>
                  <th>Providers</th>
                  <th>Domain</th>
                  <th>Hosting</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {pageItems.map((item) => (
                  <tr key={item.id}>
                    <td data-label="Website">
                      <strong>{item.website}</strong>
                      {item.websiteUrl ? (
                        <a
                          className="office-link office-renewal-url"
                          href={item.websiteUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {item.websiteUrl}
                        </a>
                      ) : null}
                      {item.notes ? <small>{item.notes}</small> : null}
                    </td>
                    <td data-label="Availability">
                      <span
                        className={`office-site-status ${(item.siteStatus ?? 'Unknown').toLowerCase()}`}
                      >
                        <i /> {item.siteStatus ?? 'Unknown'}
                      </span>
                      <small>{readableTime(item.lastChecked)}</small>
                      {item.monitorHttpStatus || item.monitorResponseMs ? (
                        <small>
                          {item.monitorHttpStatus ? `HTTP ${item.monitorHttpStatus}` : ''}
                          {item.monitorHttpStatus && item.monitorResponseMs ? ' · ' : ''}
                          {item.monitorResponseMs ? `${item.monitorResponseMs} ms` : ''}
                        </small>
                      ) : null}
                      {item.monitorError ? (
                        <small className="website-monitor-error">{item.monitorError}</small>
                      ) : null}
                    </td>
                    <td data-label="WordPress">
                      <span
                        className={`website-agent-state ${item.agentConnected ? 'connected' : ''}`}
                      >
                        <PlugZap size={13} /> {item.agentConnected ? 'Connected' : 'Not connected'}
                      </span>
                      {item.wordpressVersion ? (
                        <small>
                          WP {item.wordpressVersion} · PHP {item.phpVersion || '—'}
                        </small>
                      ) : null}
                      {item.agentConnected ? (
                        <small>
                          {(item.pluginUpdates ?? 0) + (item.themeUpdates ?? 0)} updates ·{' '}
                          {item.httpsEnabled ? 'HTTPS' : 'No HTTPS'}
                        </small>
                      ) : (
                        <small>Install the read-only agent</small>
                      )}
                      {item.agentLastSeen ? (
                        <small>Seen {readableTime(item.agentLastSeen)}</small>
                      ) : null}
                    </td>
                    <td data-label="Providers">
                      <strong>{item.hostingProvider || item.domainProvider || '—'}</strong>
                      {(item.hostingPlan || item.domainProvider || item.username) && (
                        <small>
                          {[item.domainProvider, item.hostingPlan, item.username]
                            .filter(Boolean)
                            .join(' · ')}
                        </small>
                      )}
                      {(item.domainLogin || item.serverLogin) && (
                        <small>
                          {item.domainLogin ? `Domain: ${item.domainLogin}` : ''}
                          {item.domainLogin && item.serverLogin ? ' · ' : ''}
                          {item.serverLogin ? `Server: ${item.serverLogin}` : ''}
                        </small>
                      )}
                    </td>
                    <td data-label="Domain expiry">
                      <strong>{formatDate(item.domainDue) || '—'}</strong>
                      <small>{item.domainProvider || 'Provider not set'}</small>
                    </td>
                    <td data-label="Hosting expiry">
                      <strong>{formatDate(item.hostingDue) || '—'}</strong>
                      <small>{item.hostingProvider || 'Provider not set'}</small>
                    </td>
                    <td className="office-row-actions" data-label="Actions">
                      <button
                        aria-label={`Check ${item.website} now`}
                        title="Run external check"
                        disabled={checkingId === item.id}
                        onClick={() => void checkNow(item)}
                      >
                        <RefreshCw
                          className={checkingId === item.id ? 'spin' : undefined}
                          size={15}
                        />
                      </button>
                      <button
                        aria-label={`Connect WordPress agent for ${item.website}`}
                        title="Connect read-only agent"
                        onClick={() => void connectAgent(item)}
                      >
                        <PlugZap size={15} />
                      </button>
                      <button
                        aria-label={`Edit ${item.website}`}
                        title="Edit website"
                        onClick={() => editRenewal(item)}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        className="local-delete"
                        aria-label={`Delete ${item.website}`}
                        onClick={() => onChange(items.filter((x) => x.id !== item.id))}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <PaginationControls page={safePage} pageCount={pageCount} onPageChange={setPage} />
          </div>
        )}
      </section>
    </>
  );
}

function LettersModule({
  items,
  formOpen,
  setFormOpen,
  onChange,
}: {
  items: ServiceLetter[];
  formOpen: boolean;
  setFormOpen: (v: boolean) => void;
  onChange: (v: ServiceLetter[]) => void;
}) {
  const [page, setPage] = useState(0);
  const [editingId, setEditingId] = useState('');
  const [preview, setPreview] = useState<ServiceLetter | null>(null);
  const [draft, setDraft] = useState({
    date: today(),
    client: '',
    subject: '',
    preparedBy: '',
    body: '',
  });
  const pageCount = Math.max(1, Math.ceil(items.length / 10));
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = items.slice(safePage * 10, safePage * 10 + 10);
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.client.trim() || !draft.subject.trim()) return;
    onChange(
      editingId
        ? items.map((item) => (item.id === editingId ? { id: item.id, ...draft } : item))
        : [{ id: crypto.randomUUID(), ...draft }, ...items],
    );
    setEditingId('');
    setDraft({ date: today(), client: '', subject: '', preparedBy: '', body: '' });
    setFormOpen(false);
  }
  function editLetter(item: ServiceLetter) {
    setEditingId(item.id);
    setDraft({
      date: item.date,
      client: item.client,
      subject: item.subject,
      preparedBy: item.preparedBy,
      body: item.body,
    });
    setFormOpen(true);
  }
  async function downloadLetter(item: ServiceLetter) {
    const { jsPDF } = await import('jspdf');
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    pdf.setFillColor(15, 37, 68);
    pdf.rect(0, 0, 210, 43, 'F');
    pdf.setFillColor(38, 126, 230);
    pdf.rect(0, 0, 210, 4, 'F');
    try {
      const logo = await imageDataUrl('/infonits-white-logo.png');
      pdf.addImage(logo, 'PNG', 16, 13, 58, 11.6);
    } catch {
      pdf.setTextColor(255, 255, 255);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(24);
      pdf.text('infonits', 16, 24);
    }
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(17);
    pdf.text('SERVICE LETTER', 194, 22, { align: 'right' });
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(177, 201, 228);
    pdf.text(item.date, 194, 30, { align: 'right' });

    pdf.setTextColor(87, 106, 129);
    pdf.setFontSize(8);
    pdf.text('PREPARED FOR', 16, 58);
    pdf.setTextColor(21, 42, 68);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(13);
    pdf.text(item.client, 16, 67, { maxWidth: 178 });
    pdf.setFillColor(241, 246, 252);
    pdf.roundedRect(16, 79, 178, 26, 3, 3, 'F');
    pdf.setTextColor(78, 98, 122);
    pdf.setFontSize(7);
    pdf.text('SUBJECT', 22, 89);
    pdf.setTextColor(21, 42, 68);
    pdf.setFontSize(12);
    pdf.text(item.subject, 22, 98, { maxWidth: 166 });

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.setTextColor(48, 65, 87);
    const body = pdf.splitTextToSize(item.body || 'No additional details provided.', 174);
    pdf.text(body, 18, 123, { lineHeightFactor: 1.6 });

    pdf.setDrawColor(219, 228, 238);
    pdf.line(16, 251, 88, 251);
    pdf.setTextColor(91, 108, 130);
    pdf.setFontSize(7);
    pdf.text('PREPARED BY', 16, 259);
    pdf.setTextColor(21, 42, 68);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.text(item.preparedBy || 'Infonits (Pvt) Ltd', 16, 267);
    pdf.setDrawColor(222, 229, 238);
    pdf.line(16, 278, 194, 278);
    pdf.setTextColor(97, 112, 132);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7);
    pdf.text('INFONITS (PVT) LTD', 16, 286);
    pdf.text('hello@infonits.io  |  www.infonits.io', 194, 286, { align: 'right' });
    const filename = `${item.subject.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'service-letter'}.pdf`;
    pdf.save(filename);
  }
  function printLetter(item: ServiceLetter) {
    const popup = window.open('', '_blank', 'width=800,height=900');
    if (!popup) return;
    popup.document.write(
      `<html><head><title>${escapeHtml(item.subject)}</title><style>@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif;line-height:1.7;color:#30445e}.brand{height:150px;display:flex;align-items:center;justify-content:space-between;padding:36px 54px;border-top:8px solid #267ee6;background:linear-gradient(120deg,#0f2544,#144d84);color:#fff}.brand img{width:190px}.brand div{text-align:right}.brand strong,.brand small{display:block}.brand strong{font-size:18px;letter-spacing:.08em}.brand small{margin-top:5px;color:#b9d3ed}.content{padding:48px 54px}.label{margin:0;color:#71849b;font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}.client{margin:2px 0 24px;color:#152f4d;font-size:20px}.subject{padding:17px 20px;border-radius:10px;background:#eff5fb}.subject h2{margin:2px 0 0;color:#183656;font-size:18px}.body{min-height:420px;padding:30px 2px}.footer{display:flex;justify-content:space-between;align-items:end;padding-top:18px;border-top:1px solid #dfe7ef}.footer strong{display:block;color:#223b57}.footer small{color:#7a8ba0}</style></head><body><header class="brand"><img src="/infonits-white-logo.png" alt="Infonits"><div><strong>SERVICE LETTER</strong><small>${escapeHtml(item.date)}</small></div></header><main class="content"><p class="label">Prepared for</p><h1 class="client">${escapeHtml(item.client)}</h1><section class="subject"><p class="label">Subject</p><h2>${escapeHtml(item.subject)}</h2></section><div class="body">${escapeHtml(item.body).replaceAll('\n', '<br>')}</div><footer class="footer"><div><p class="label">Prepared by</p><strong>${escapeHtml(item.preparedBy || 'Infonits (Pvt) Ltd')}</strong></div><small>hello@infonits.io · www.infonits.io</small></footer></main></body></html>`,
    );
    popup.document.close();
    popup.print();
  }
  return (
    <>
      <ModuleHeader
        eyebrow="ADMIN"
        title="Documents"
        subtitle="Create and print simple service letters from one place."
        action="New service letter"
        onAction={() => {
          setEditingId('');
          setDraft({ date: today(), client: '', subject: '', preparedBy: '', body: '' });
          setFormOpen(!formOpen);
        }}
      />
      {formOpen && (
        <FormModal
          title={editingId ? 'Edit service letter' : 'New service letter'}
          subtitle="Prepare a client-ready document."
          icon={<FileText size={19} />}
          onClose={() => setFormOpen(false)}
        >
          <form className="office-form letter-form" onSubmit={submit}>
            <label>
              <span>Date</span>
              <input
                type="date"
                value={draft.date}
                onChange={(e) => setDraft({ ...draft, date: e.target.value })}
              />
            </label>
            <label>
              <span>Client *</span>
              <input
                required
                value={draft.client}
                onChange={(e) => setDraft({ ...draft, client: e.target.value })}
              />
            </label>
            <label className="wide">
              <span>Subject *</span>
              <input
                required
                value={draft.subject}
                onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
              />
            </label>
            <label className="wide">
              <span>Letter</span>
              <textarea
                rows={5}
                value={draft.body}
                onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              />
              <DescriptionAssistant
                value={draft.body}
                context="professional service letter body"
                targetWords={80}
                onChange={(body) => setDraft({ ...draft, body })}
              />
            </label>
            <label>
              <span>Prepared by</span>
              <input
                value={draft.preparedBy}
                onChange={(e) => setDraft({ ...draft, preparedBy: e.target.value })}
              />
            </label>
            <button className="button button-primary" type="submit">
              <Check size={16} />
              {editingId ? 'Update letter' : 'Save letter'}
            </button>
          </form>
        </FormModal>
      )}
      <section className="office-panel office-letter-panel">
        {!items.length ? (
          <Empty
            icon={<FileText size={25} />}
            title="No documents"
            text="Create your first service letter."
          />
        ) : (
          <div className="office-table-wrap">
            <table className="office-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Client</th>
                  <th>Subject</th>
                  <th>Prepared by</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {pageItems.map((item) => (
                  <tr key={item.id}>
                    <td data-label="Date">{formatDate(item.date)}</td>
                    <td data-label="Client">{item.client}</td>
                    <td data-label="Subject">
                      <strong>{item.subject}</strong>
                    </td>
                    <td data-label="Prepared by">{item.preparedBy || '—'}</td>
                    <td className="office-row-actions" data-label="Actions">
                      <button
                        aria-label="View letter"
                        title="View"
                        onClick={() => setPreview(item)}
                      >
                        <Eye size={16} />
                      </button>
                      <button
                        aria-label="Edit letter"
                        title="Edit"
                        onClick={() => editLetter(item)}
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        aria-label="Download letter PDF"
                        title="Download A4 PDF"
                        onClick={() => void downloadLetter(item)}
                      >
                        <FileDown size={16} />
                      </button>
                      <button aria-label="Print letter" onClick={() => printLetter(item)}>
                        <Printer size={16} />
                      </button>
                      <button
                        className="local-delete"
                        aria-label="Delete letter"
                        onClick={() => onChange(items.filter((x) => x.id !== item.id))}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <PaginationControls page={safePage} pageCount={pageCount} onPageChange={setPage} />
          </div>
        )}
      </section>
      {preview && (
        <div className="local-modal-layer" role="presentation" onMouseDown={() => setPreview(null)}>
          <section
            className="local-modal letter-preview-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="letter-preview-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <span className="local-modal-icon">
                  <FileText size={19} />
                </span>
                <div>
                  <h2 id="letter-preview-title">{preview.subject}</h2>
                  <p>
                    {preview.client} · {formatDate(preview.date)}
                  </p>
                </div>
              </div>
              <button aria-label="Close letter preview" onClick={() => setPreview(null)}>
                <X size={19} />
              </button>
            </header>
            <article className="letter-preview-paper">
              <header className="letter-preview-brand">
                <span className="letter-preview-logo" aria-label="Infonits" />
                <div>
                  <strong>SERVICE LETTER</strong>
                  <small>{formatDate(preview.date)}</small>
                </div>
              </header>
              <section className="letter-preview-recipient">
                <p>Prepared for</p>
                <h3>{preview.client}</h3>
              </section>
              <section className="letter-preview-subject">
                <span>Subject</span>
                <h4>{preview.subject}</h4>
              </section>
              <div className="letter-preview-body">
                {preview.body || 'No letter content provided.'}
              </div>
              <footer>
                <div>
                  <span>Prepared by</span>
                  <strong>{preview.preparedBy || 'Infonits (Pvt) Ltd'}</strong>
                </div>
                <small>hello@infonits.io · www.infonits.io</small>
              </footer>
            </article>
            <footer className="letter-preview-actions">
              <button className="button button-outline" onClick={() => printLetter(preview)}>
                <Printer size={16} /> Print
              </button>
              <button
                className="button button-primary"
                onClick={() => void downloadLetter(preview)}
              >
                <FileDown size={16} /> Download PDF
              </button>
            </footer>
          </section>
        </div>
      )}
    </>
  );
}

function UsersModule({
  items,
  formOpen,
  setFormOpen,
  onChange,
}: {
  items: WorkspaceUser[];
  formOpen: boolean;
  setFormOpen: (v: boolean) => void;
  onChange: (v: WorkspaceUser[]) => void;
}) {
  const [page, setPage] = useState(0);
  const [removing, setRemoving] = useState<WorkspaceUser | null>(null);
  const [draft, setDraft] = useState({
    name: '',
    username: '',
    role: 'Project manager',
    access: 'Projects, clients and sales',
  });
  const pageCount = Math.max(1, Math.ceil(items.length / 10));
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = items.slice(safePage * 10, safePage * 10 + 10);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim() || !draft.username.trim()) return;
    onChange([...items, { id: crypto.randomUUID(), ...draft, status: 'Active' }]);
    setFormOpen(false);
  }
  return (
    <>
      <ModuleHeader
        eyebrow="ACCESS"
        title="Users & roles"
        subtitle="Manage your sign-in and plan workspace access."
        action="Add user"
        onAction={() => setFormOpen(!formOpen)}
      />
      {formOpen && (
        <FormModal
          title="Add user"
          subtitle="Create a workspace user and assign their access."
          icon={<UserRound size={19} />}
          onClose={() => setFormOpen(false)}
        >
          <form className="office-form" onSubmit={submit}>
            <label>
              <span>Name *</span>
              <input
                required
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </label>
            <label>
              <span>Username *</span>
              <input
                required
                value={draft.username}
                onChange={(e) => setDraft({ ...draft, username: e.target.value })}
              />
            </label>
            <label>
              <span>Role</span>
              <select
                value={draft.role}
                onChange={(e) => setDraft({ ...draft, role: e.target.value })}
              >
                <option>Admin</option>
                <option>Project manager</option>
                <option>Designer</option>
                <option>Developer</option>
                <option>Finance</option>
              </select>
            </label>
            <label className="wide">
              <span>Access</span>
              <input
                value={draft.access}
                onChange={(e) => setDraft({ ...draft, access: e.target.value })}
              />
            </label>
            <button className="button button-primary" type="submit">
              <Check size={16} />
              Save user
            </button>
          </form>
        </FormModal>
      )}
      <section className="office-panel">
        <div className="office-card-grid">
          {pageItems.map((item) => (
            <article className="office-person" key={item.id}>
              <span className="office-avatar">
                <UserRound size={18} />
              </span>
              <div>
                <h3>{item.name}</h3>
                <p>
                  @{item.username} · {item.role}
                </p>
                <small>{item.access}</small>
              </div>
              <button
                className={`office-status-button ${item.status.toLowerCase()}`}
                onClick={() =>
                  onChange(
                    items.map((x) =>
                      x.id === item.id
                        ? { ...x, status: x.status === 'Active' ? 'Inactive' : 'Active' }
                        : x,
                    ),
                  )
                }
              >
                {item.status}
              </button>
              {item.id !== 'local-admin' && (
                <button
                  className="local-delete"
                  aria-label={`Delete ${item.name}`}
                  onClick={() => setRemoving(item)}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </article>
          ))}
        </div>
        <PaginationControls page={safePage} pageCount={pageCount} onPageChange={setPage} />
        <p className="office-security-note">
          <ShieldCheck size={16} /> Sign-in and PINs are handled by Supabase. This list plans who
          does what; it does not create sign-in accounts.
        </p>
      </section>
      {removing && (
        <ConfirmDialog
          title={`Remove ${removing.name}?`}
          description="They will be taken off this team list. Their sign-in account is not changed."
          confirmLabel="Remove"
          onConfirm={() => {
            onChange(items.filter((x) => x.id !== removing.id));
            setRemoving(null);
          }}
          onCancel={() => setRemoving(null)}
        />
      )}
    </>
  );
}

function TodoModule({
  items,
  team,
  clients,
  projects,
  formOpen,
  setFormOpen,
  onChange,
}: {
  items: CalendarEvent[];
  team: TeamMember[];
  clients: ClientRef[];
  projects: ProjectRef[];
  formOpen: boolean;
  setFormOpen: (value: boolean) => void;
  onChange: (items: CalendarEvent[]) => void;
}) {
  const tasks = items
    .filter((item) => item.type === 'Task')
    .toSorted(
      (a, b) =>
        Number(Boolean(a.completed)) - Number(Boolean(b.completed)) || a.date.localeCompare(b.date),
    );
  const [editingId, setEditingId] = useState('');
  const [draft, setDraft] = useState({
    title: '',
    date: today(),
    priority: 'Medium' as NonNullable<CalendarEvent['priority']>,
    remarks: '',
    clientId: '',
    projectId: '',
    memberId: '',
  });
  const clientNames = new Map(clients.map((client) => [client.id, client.company || client.name]));
  const projectNames = new Map(projects.map((project) => [project.id, project.project]));
  const memberNames = new Map(team.map((member) => [member.id, member.name]));

  function resetDraft() {
    setEditingId('');
    setDraft({
      title: '',
      date: today(),
      priority: 'Medium',
      remarks: '',
      clientId: '',
      projectId: '',
      memberId: '',
    });
  }

  function closeForm() {
    setFormOpen(false);
    resetDraft();
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const title = draft.title.trim();
    if (!title) return;
    const existing = items.find((item) => item.id === editingId);
    const nextTask: CalendarEvent = {
      id: editingId || crypto.randomUUID(),
      title,
      date: draft.date,
      type: 'Task',
      priority: draft.priority,
      remarks: draft.remarks.trim() || undefined,
      clientId: draft.clientId || undefined,
      projectId: draft.projectId || undefined,
      memberId: draft.memberId || undefined,
      completed: existing?.completed ?? false,
    };
    onChange(
      editingId
        ? items.map((item) => (item.id === editingId ? nextTask : item))
        : [nextTask, ...items],
    );
    closeForm();
  }

  function editTask(task: CalendarEvent) {
    setEditingId(task.id);
    setDraft({
      title: task.title,
      date: task.date,
      priority: task.priority ?? 'Medium',
      remarks: task.remarks ?? '',
      clientId: task.clientId ?? '',
      projectId: task.projectId ?? '',
      memberId: task.memberId ?? '',
    });
    setFormOpen(true);
  }

  return (
    <>
      <ModuleHeader
        eyebrow="WORK"
        title="To-do"
        subtitle="Capture tasks fast, see what is due, and tick them off. Due dates show on the calendar."
        action="Add task"
        onAction={() => {
          resetDraft();
          setFormOpen(true);
        }}
      />

      <TodoBoard
        today={today()}
        people={team.filter((member) => member.status === 'Active').map((member) => member.name)}
        tasks={tasks.map((task) => ({
          id: task.id,
          title: task.title,
          date: task.date,
          priority: task.priority ?? 'Medium',
          completed: Boolean(task.completed),
          assignee: memberNames.get(task.memberId ?? ''),
          project: projectNames.get(task.projectId ?? ''),
          client: clientNames.get(task.clientId ?? ''),
          remarks: task.remarks,
        }))}
        onQuickAdd={(task) =>
          onChange([
            {
              id: crypto.randomUUID(),
              title: task.title,
              date: task.date,
              type: 'Task',
              priority: task.priority,
              completed: false,
            },
            ...items,
          ])
        }
        onToggle={(id) =>
          onChange(
            items.map((item) => (item.id === id ? { ...item, completed: !item.completed } : item)),
          )
        }
        onEdit={(id) => {
          const task = tasks.find((item) => item.id === id);
          if (task) editTask(task);
        }}
        onDelete={(id) => onChange(items.filter((item) => item.id !== id))}
      />

      {formOpen ? (
        <FormModal
          title={editingId ? 'Edit task' : 'Add task'}
          subtitle="Keep it short. You can add more detail only when needed."
          icon={<ListTodo size={19} />}
          className="todo-form-modal"
          onClose={closeForm}
        >
          <form className="office-form office-form-modern todo-form" onSubmit={submit}>
            <label className="wide form-feature-field">
              <span>What needs to be done? *</span>
              <input
                autoFocus
                required
                value={draft.title}
                onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                placeholder="e.g. Send final proposal"
              />
            </label>
            <label>
              <span>Due date</span>
              <input
                type="date"
                value={draft.date}
                onChange={(event) => setDraft({ ...draft, date: event.target.value })}
              />
            </label>
            <label>
              <span>Priority</span>
              <select
                value={draft.priority}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    priority: event.target.value as NonNullable<CalendarEvent['priority']>,
                  })
                }
              >
                <option>Low</option>
                <option>Medium</option>
                <option>High</option>
              </select>
            </label>
            <label className="wide">
              <span>Assign to</span>
              <select
                value={draft.memberId}
                onChange={(event) => setDraft({ ...draft, memberId: event.target.value })}
              >
                <option value="">Unassigned</option>
                {team
                  .filter((member) => member.status === 'Active')
                  .map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name} · {member.role}
                    </option>
                  ))}
              </select>
            </label>
            <details className="form-optional-fields wide">
              <summary>+ Link client, project or notes</summary>
              <div className="form-section-grid">
                <label>
                  <span>Client</span>
                  <select
                    value={draft.clientId}
                    onChange={(event) => {
                      const clientId = event.target.value;
                      const projectMatchesClient = projects.some(
                        (project) =>
                          project.id === draft.projectId && project.clientId === clientId,
                      );
                      setDraft({
                        ...draft,
                        clientId,
                        projectId: projectMatchesClient ? draft.projectId : '',
                      });
                    }}
                  >
                    <option value="">No client</option>
                    {clients.map((client) => (
                      <option key={client.id} value={client.id}>
                        {client.company || client.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Project</span>
                  <select
                    value={draft.projectId}
                    onChange={(event) => {
                      const projectId = event.target.value;
                      const project = projects.find((item) => item.id === projectId);
                      setDraft({
                        ...draft,
                        projectId,
                        clientId: project?.clientId || draft.clientId,
                      });
                    }}
                  >
                    <option value="">No project</option>
                    {projects
                      .filter((project) => !draft.clientId || project.clientId === draft.clientId)
                      .map((project) => (
                        <option key={project.id} value={project.id}>
                          {project.project}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="wide">
                  <span>Notes</span>
                  <textarea
                    rows={3}
                    value={draft.remarks}
                    onChange={(event) => setDraft({ ...draft, remarks: event.target.value })}
                    placeholder="Optional context, link or reminder"
                  />
                </label>
              </div>
            </details>
            <button className="button button-primary" type="submit">
              <Check size={16} /> {editingId ? 'Update task' : 'Add task'}
            </button>
          </form>
        </FormModal>
      ) : null}
    </>
  );
}

const projectBarColors = ['#1b5694', '#0f766e', '#7c3aed', '#c2410c', '#be185d', '#4d7c0f'];

function CalendarModule({
  items,
  documents,
  renewals,
  payments,
  projects,
  clients,
  formOpen,
  setFormOpen,
  onChange,
}: {
  items: CalendarEvent[];
  documents: SalesDocument[];
  renewals: Renewal[];
  payments: Payment[];
  projects: ProjectRef[];
  clients: ClientRef[];
  formOpen: boolean;
  setFormOpen: (v: boolean) => void;
  onChange: (v: CalendarEvent[]) => void;
}) {
  const [month, setMonth] = useState(thisMonth());
  const [selected, setSelected] = useState(today());
  const [hidden, setHidden] = useState<Set<CalendarKind>>(() => new Set());
  const [eventDate, setEventDate] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const clientName = new Map(clients.map((client) => [client.id, clientLabel(client)]));
  const projectById = new Map(projects.map((project) => [project.id, project]));
  const documentById = new Map(documents.map((document) => [document.id, document]));
  const paidByInvoice = invoicePaymentsById(payments);
  const now = today();
  // Show the visible grid (with spill-over days) so bars and chips near the edges stay correct.
  const gridStart = addDays(`${month}-01`, -7);
  const gridEnd = addDays(`${month}-01`, 42);
  const inGrid = (date?: string) => Boolean(date && date >= gridStart && date <= gridEnd);
  const inMonth = (date?: string) => Boolean(date && date.startsWith(month));

  const spans: CalendarSpan[] = [];
  const calendarItems: CalendarItem[] = [];
  projects.forEach((project, index) => {
    const start = project.createdAt?.slice(0, 10);
    if (!start) return;
    const color = projectBarColors[index % projectBarColors.length];
    const subtitle = clientName.get(project.clientId) ?? '';
    if (project.endDate && project.endDate >= start) {
      if (start <= gridEnd && project.endDate >= gridStart)
        spans.push({
          id: `project-${project.id}`,
          title: project.project,
          subtitle: [subtitle, `${formatDate(start)} → ${formatDate(project.endDate)}`]
            .filter(Boolean)
            .join(' · '),
          start,
          end: project.endDate,
          color,
          ref: project,
        });
      if (inGrid(project.endDate) && project.status !== 'Paid')
        calendarItems.push({
          id: `project-end-${project.id}`,
          date: project.endDate,
          kind: 'project',
          tone: 'end',
          title: `Deadline · ${project.project}`,
          subtitle,
          color,
        });
    } else if (inGrid(start)) {
      calendarItems.push({
        id: `project-start-${project.id}`,
        date: start,
        kind: 'project',
        tone: 'start',
        title: `Start · ${project.project}`,
        subtitle,
        color,
      });
    }
  });
  for (const payment of payments) {
    if (payment.type !== 'Income' || payment.status !== 'Paid' || !inGrid(payment.date)) continue;
    const invoice = payment.invoiceId ? documentById.get(payment.invoiceId) : undefined;
    const project = projectById.get(payment.projectId ?? invoice?.projectId ?? '');
    calendarItems.push({
      id: `payment-${payment.id}`,
      date: payment.date,
      kind: 'payment',
      tone: 'paid',
      title: `Received${invoice ? ` · ${invoice.number}` : ''}`,
      subtitle: [clientName.get(invoice?.clientId ?? project?.clientId ?? ''), project?.project]
        .filter(Boolean)
        .join(' · '),
      amount: formatCompactMoney(payment.amount, payment.currency),
    });
  }
  for (const document of documents) {
    if (!inGrid(document.dueDate)) continue;
    const status =
      document.kind === 'Invoice'
        ? resolveInvoiceStatus(document, now, paidByInvoice.get(document.id) ?? 0)
        : document.status;
    calendarItems.push({
      id: `doc-${document.id}`,
      date: document.dueDate,
      kind: 'invoice',
      tone: status === 'Paid' ? 'paid' : status === 'Overdue' ? 'overdue' : 'due',
      title: `${document.number}${status === 'Paid' ? ' paid' : ' due'}`,
      subtitle: [document.kind, clientName.get(document.clientId), status]
        .filter(Boolean)
        .join(' · '),
      amount: formatCompactMoney(documentTotal(document), document.currency),
      ref: {
        id: `doc-${document.id}`,
        title: `${document.number} due`,
        date: document.dueDate,
        type: document.kind,
      },
    });
  }
  for (const renewal of renewals) {
    for (const [key, label, date] of [
      ['domain', 'domain', renewal.domainDue],
      ['hosting', 'hosting', renewal.hostingDue],
    ] as const) {
      if (!inGrid(date)) continue;
      calendarItems.push({
        id: `${key}-${renewal.id}`,
        date,
        kind: 'renewal',
        tone: date < now ? 'overdue' : 'due',
        title: `${renewal.website} ${label}`,
        subtitle: 'Renewal',
        ref: {
          id: `${key}-${renewal.id}`,
          title: `${renewal.website} ${label}`,
          date,
          type: 'Renewal',
        },
      });
    }
  }
  for (const event of items) {
    if (!inGrid(event.date)) continue;
    calendarItems.push({
      id: event.id,
      date: event.date,
      kind: event.type === 'Post' ? 'post' : 'event',
      tone: event.completed ? 'done' : undefined,
      title: event.title,
      subtitle: [
        event.type === 'Post' ? event.platform : event.type,
        clientName.get(event.clientId ?? ''),
      ]
        .filter(Boolean)
        .join(' · '),
      color: event.type === 'Post' && event.clientId ? clientColor(event.clientId) : undefined,
      ref: event,
    });
  }

  const monthPayments = payments.filter(
    (payment) => payment.type === 'Income' && payment.status === 'Paid' && inMonth(payment.date),
  );
  const receivedLkr = monthPayments.reduce(
    (sum, payment) => sum + lkr(payment.amount, payment.exchangeRate),
    0,
  );
  const dueInvoices = documents.filter((document) => {
    if (document.kind !== 'Invoice' || !inMonth(document.dueDate)) return false;
    return resolveInvoiceStatus(document, now, paidByInvoice.get(document.id) ?? 0) !== 'Paid';
  });
  const dueLkr = dueInvoices.reduce(
    (sum, document) =>
      sum +
      lkr(
        Math.max(0, documentTotal(document) - (paidByInvoice.get(document.id) ?? 0)),
        document.exchangeRate,
      ),
    0,
  );
  const overdue = dueInvoices.filter(
    (document) =>
      resolveInvoiceStatus(document, now, paidByInvoice.get(document.id) ?? 0) === 'Overdue',
  ).length;
  const starting = projects.filter((project) => inMonth(project.createdAt)).length;
  const deadlines = projects.filter((project) => inMonth(project.endDate)).length;
  const summary: Array<{ label: string; value: string; tone?: 'good' | 'warn' | 'bad' }> = [
    {
      label: `Received · ${monthPayments.length} ${monthPayments.length === 1 ? 'payment' : 'payments'}`,
      value: money(receivedLkr),
      tone: 'good',
    },
    {
      label: `To collect · ${dueInvoices.length} ${dueInvoices.length === 1 ? 'invoice' : 'invoices'}`,
      value: money(dueLkr),
      tone: dueLkr > 0 ? 'warn' : undefined,
    },
    ...(overdue
      ? [{ label: 'Overdue invoices', value: String(overdue), tone: 'bad' as const }]
      : []),
    { label: 'Projects starting', value: String(starting) },
    { label: 'Deadlines', value: String(deadlines) },
  ];

  useEffect(() => {
    if (formOpen && !eventDate) setEventDate(selected);
  }, [eventDate, formOpen, selected]);

  const dayEvents = (date: string) =>
    calendarItems
      .filter(
        (item) =>
          item.date === date && item.ref && typeof item.ref === 'object' && 'type' in item.ref,
      )
      .map((item) => item.ref as CalendarEvent);

  return (
    <>
      <ModuleHeader
        eyebrow="SCHEDULE"
        title="Calendar"
        subtitle="Projects, payments, invoices, renewals and events in one monthly view."
        action="Add event"
        onAction={() => {
          setSelectedEvent(null);
          setEventDate(selected);
          setFormOpen(true);
        }}
      />
      <CalendarBoard
        month={month}
        today={now}
        items={calendarItems}
        spans={spans}
        hidden={hidden}
        selected={selected}
        summary={summary}
        onMonthChange={(next) => {
          setMonth(next);
          setSelected(next === now.slice(0, 7) ? now : `${next}-01`);
        }}
        onToggleKind={(kind) =>
          setHidden((current) => {
            const next = new Set(current);
            if (next.has(kind)) next.delete(kind);
            else next.add(kind);
            return next;
          })
        }
        onSelect={(date) => {
          setSelected(date);
          if (!date.startsWith(month)) setMonth(date.slice(0, 7));
        }}
        onAdd={(date) => {
          setSelected(date);
          setSelectedEvent(null);
          setEventDate(date);
          setFormOpen(true);
        }}
        onItemClick={(item) => {
          setSelected(item.date);
          const event =
            item.ref && typeof item.ref === 'object' && 'type' in item.ref
              ? (item.ref as CalendarEvent)
              : null;
          if (!event) return;
          setSelectedEvent(event);
          setEventDate(item.date);
          setFormOpen(true);
        }}
      />
      {formOpen && eventDate && (
        <CalendarEventModal
          key={`${selectedEvent?.id ?? 'new'}-${eventDate}`}
          initialDate={eventDate}
          initialEvent={selectedEvent ?? undefined}
          dateEvents={dayEvents(eventDate)}
          readOnly={Boolean(selectedEvent && !items.some((event) => event.id === selectedEvent.id))}
          onSelectEvent={(event) => setSelectedEvent(event)}
          onClose={() => {
            setFormOpen(false);
            setEventDate(null);
            setSelectedEvent(null);
          }}
          onSave={(event) => {
            onChange(
              selectedEvent
                ? items.map((item) =>
                    item.id === selectedEvent.id ? { id: item.id, ...event } : item,
                  )
                : [...items, { id: crypto.randomUUID(), ...event }],
            );
            setFormOpen(false);
            setEventDate(null);
            setSelectedEvent(null);
          }}
          onDelete={
            selectedEvent && items.some((event) => event.id === selectedEvent.id)
              ? () => {
                  onChange(items.filter((event) => event.id !== selectedEvent.id));
                  setFormOpen(false);
                  setEventDate(null);
                  setSelectedEvent(null);
                }
              : undefined
          }
        />
      )}
    </>
  );
}

function ReportsModule({
  documents,
  payments,
  operatingExpenses,
  posts,
  projects,
  clients,
  recurringInvoices,
  activityLog,
}: {
  documents: SalesDocument[];
  payments: Payment[];
  operatingExpenses: OperatingExpense[];
  posts: PostPlan[];
  projects: ProjectRef[];
  clients: ClientRef[];
  recurringInvoices: RecurringInvoice[];
  activityLog: OfficeActivity[];
}) {
  const paidInvoices = payments
    .filter((x) => x.type === 'Income' && x.status === 'Paid' && x.invoiceId)
    .reduce((s, x) => s + lkr(x.amount, x.exchangeRate), 0);
  const income = payments
    .filter((x) => x.type === 'Income' && x.status === 'Paid' && !x.invoiceId)
    .reduce((s, x) => s + lkr(x.amount, x.exchangeRate), 0);
  const manualExpenses = payments
    .filter((x) => x.type === 'Expense' && x.status === 'Paid')
    .reduce((s, x) => s + lkr(x.amount, x.exchangeRate), 0);
  const projectValue = projects.reduce(
    (s, x) => s + lkr(projectValueAfterDiscount(x), x.exchangeRate),
    0,
  );
  const projectCost = projects.reduce((s, x) => s + lkr(x.workDue + x.workPaid, x.exchangeRate), 0);
  const operatingExpenseTotal = operatingExpenses.reduce(
    (sum, item) => sum + lkr(item.amount, item.exchangeRate),
    0,
  );
  const expenses = manualExpenses + operatingExpenseTotal + projectCost;
  const required = posts.reduce((s, x) => s + x.required, 0);
  const posted = posts.reduce((s, x) => s + x.posted, 0);
  const monthStarts = Array.from({ length: 3 }, (_, index) => {
    const value = new Date(`${thisMonth()}-01T00:00:00Z`);
    value.setUTCMonth(value.getUTCMonth() + index);
    return value.toISOString().slice(0, 7);
  });
  const forecast = monthStarts.map((month) => {
    const invoiceIncome = documents
      .filter(
        (item) =>
          item.kind === 'Invoice' && item.status !== 'Paid' && item.dueDate.startsWith(month),
      )
      .reduce(
        (sum, item) =>
          sum +
          lkr(
            Math.max(0, documentTotal(item) - paidForInvoice(item.id, payments)),
            item.exchangeRate,
          ),
        0,
      );
    const recurringIncome = recurringInvoices
      .filter((item) => item.active && item.nextRun.startsWith(month))
      .reduce((sum, item) => sum + lkr(item.amount, item.exchangeRate), 0);
    return { month, income: invoiceIncome + recurringIncome };
  });
  const clientProfitability = clients
    .map((client) => {
      const clientProjects = projects.filter((project) => project.clientId === client.id);
      const value = clientProjects.reduce(
        (sum, project) => sum + lkr(projectValueAfterDiscount(project), project.exchangeRate),
        0,
      );
      const cost = clientProjects.reduce(
        (sum, project) => sum + lkr(project.workDue + project.workPaid, project.exchangeRate),
        0,
      );
      const received = payments
        .filter(
          (payment) =>
            payment.status === 'Paid' &&
            payment.invoiceId &&
            clientProjects.some((project) => project.id === payment.projectId),
        )
        .reduce((sum, payment) => sum + lkr(payment.amount, payment.exchangeRate), 0);
      return { id: client.id, label: clientLabel(client), value, received, profit: value - cost };
    })
    .filter((item) => item.value > 0)
    .toSorted((left, right) => right.profit - left.profit)
    .slice(0, 5);
  const cashTrend = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(`${thisMonth()}-01T00:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() - (5 - index));
    const month = date.toISOString().slice(0, 7);
    const monthPayments = payments.filter(
      (payment) => payment.status === 'Paid' && payment.date.startsWith(month),
    );
    return {
      month,
      label: date.toLocaleDateString('en', { month: 'short', timeZone: 'UTC' }),
      income: monthPayments
        .filter((payment) => payment.type === 'Income')
        .reduce((sum, payment) => sum + lkr(payment.amount, payment.exchangeRate), 0),
      expenses:
        monthPayments
          .filter((payment) => payment.type === 'Expense')
          .reduce((sum, payment) => sum + lkr(payment.amount, payment.exchangeRate), 0) +
        operatingExpenses
          .filter((item) => item.date.startsWith(month))
          .reduce((sum, item) => sum + lkr(item.amount, item.exchangeRate), 0) +
        (month === thisMonth() ? projectCost : 0),
    };
  });
  const cashTrendMax = Math.max(1, ...cashTrend.flatMap((item) => [item.income, item.expenses]));
  const paidCash = paidInvoices + income;
  const cashMixTotal = Math.max(1, paidCash + expenses);
  const paidCashShare = Math.round((paidCash / cashMixTotal) * 100);
  function download() {
    const rows = [
      ['Metric', 'Value'],
      ['Paid invoice income', paidInvoices],
      ['Other paid income', income],
      ['Paid expenses', expenses],
      ['Project value', projectValue],
      ['Project profit', projectValue - projectCost],
      ['Clients', clients.length],
      ['Required posts', required],
      ['Posted posts', posted],
    ];
    const csv = rows.map((r) => r.map((x) => `"${x}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `infonits-report-${today()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <>
      <ModuleHeader
        eyebrow="INSIGHTS"
        title="Reports"
        subtitle="A simple live summary built from this browser workspace."
      >
        <button className="button button-outline" onClick={download}>
          <Download size={16} />
          Download CSV
        </button>
        <button className="button button-primary" onClick={() => window.print()}>
          <Printer size={16} />
          Print report
        </button>
      </ModuleHeader>
      <section className="office-metrics">
        <Metric label="Paid income" value={paidInvoices + income} tone="green" />
        <Metric label="Paid expenses" value={expenses} tone="red" />
        <Metric label="Net balance" value={paidInvoices + income - expenses} tone="blue" />
        <Metric label="Project profit" value={projectValue - projectCost} tone="amber" />
      </section>
      <section className="office-report-visuals" aria-label="Financial charts">
        <article className="report-chart-card">
          <header>
            <span className="report-chart-icon">
              <ChartNoAxesColumnIncreasing size={19} />
            </span>
            <div>
              <h2>Six-month cash movement</h2>
              <p>Paid income and expenses by month</p>
            </div>
            <div className="report-chart-legend" aria-label="Chart legend">
              <span className="income">Income</span>
              <span className="expense">Expenses</span>
            </div>
          </header>
          <div className="report-bar-chart">
            {cashTrend.map((item) => (
              <div className="report-bar-group" key={item.month}>
                <div className="report-bars">
                  <i
                    className="income"
                    style={{
                      height: `${Math.max(item.income ? 8 : 2, (item.income / cashTrendMax) * 100)}%`,
                    }}
                    title={`${item.label} income: ${money(item.income)}`}
                  />
                  <i
                    className="expense"
                    style={{
                      height: `${Math.max(item.expenses ? 8 : 2, (item.expenses / cashTrendMax) * 100)}%`,
                    }}
                    title={`${item.label} expenses: ${money(item.expenses)}`}
                  />
                </div>
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </article>
        <article className="report-chart-card report-donut-card">
          <header>
            <span className="report-chart-icon violet">
              <PieChart size={19} />
            </span>
            <div>
              <h2>Cash mix</h2>
              <p>Paid inflow compared with outflow</p>
            </div>
          </header>
          <div className="report-donut-body">
            <div
              className="report-donut"
              style={{
                background: `conic-gradient(#2377de 0 ${paidCashShare}%, #f07c67 ${paidCashShare}% 100%)`,
              }}
              role="img"
              aria-label={`${paidCashShare}% income and ${100 - paidCashShare}% expenses`}
            >
              <span>
                <strong>{paidCashShare}%</strong>
                <small>income</small>
              </span>
            </div>
            <div className="report-donut-values">
              <div>
                <span>
                  <i className="income" /> Paid income
                </span>
                <strong>{compactMoney(paidCash)}</strong>
              </div>
              <div>
                <span>
                  <i className="expense" /> Paid expenses
                </span>
                <strong>{compactMoney(expenses)}</strong>
              </div>
            </div>
          </div>
        </article>
      </section>
      <section className="office-report-grid">
        <ReportCard
          title="Sales summary"
          lines={[
            [
              `Paid · ${documents.filter((x) => x.kind === 'Invoice').length} invoices`,
              paidInvoices,
            ],
            [
              `${documents.filter((x) => x.kind === 'Quotation').length} quotations`,
              documents
                .filter((x) => x.kind === 'Quotation')
                .reduce((s, x) => s + lkr(x.amount, x.exchangeRate), 0),
            ],
            [`Project value · ${clients.length} clients`, projectValue],
          ]}
        />
        <ReportCard
          title="Project summary"
          lines={[
            [`${projects.length} projects`, projectValue],
            ['Work cost', projectCost],
            ['Estimated profit', projectValue - projectCost],
          ]}
        />
        <ReportCard
          title="Post tracker"
          lines={[
            [`${posts.length} client plans`, required, 'count'],
            ['Posted', posted, 'count'],
            ['Remaining', Math.max(0, required - posted), 'count'],
          ]}
        />
        <article className="office-report-card report-forecast-card">
          <h2>90-day cash forecast</h2>
          <p className="report-card-intro">
            Expected from open invoices and active recurring schedules.
          </p>
          {forecast.map((item) => (
            <div key={item.month}>
              <span>{formatWorkspaceMonth(item.month)}</span>
              <strong>{money(item.income)}</strong>
            </div>
          ))}
        </article>
        <article className="office-report-card report-client-card">
          <h2>Client profitability</h2>
          <p className="report-card-intro">
            Project value after recorded work costs, with cash received.
          </p>
          {clientProfitability.length ? (
            clientProfitability.map((item) => (
              <div key={item.id}>
                <span>
                  <b>{item.label}</b>
                  <small>{money(item.received)} received</small>
                </span>
                <strong>{money(item.profit)}</strong>
              </div>
            ))
          ) : (
            <p>No project value recorded yet.</p>
          )}
        </article>
        <article className="office-report-card report-activity-card">
          <h2>Sales audit activity</h2>
          <p className="report-card-intro">Recent invoice, quotation and automation changes.</p>
          {activityLog.length ? (
            activityLog.slice(0, 6).map((item) => (
              <div key={item.id}>
                <span>
                  <b>
                    {item.action} · {item.entity}
                  </b>
                  <small>{formatDateTime(item.occurredAt)}</small>
                </span>
                <strong>{item.label}</strong>
              </div>
            ))
          ) : (
            <p>New sales changes will be recorded here.</p>
          )}
        </article>
      </section>
    </>
  );
}

function Metric({
  label,
  value,
  tone = '',
  raw = false,
}: {
  label: string;
  value: number;
  tone?: string;
  raw?: boolean;
}) {
  return (
    <article className={`office-metric ${tone}`}>
      <span>{label}</span>
      <strong title={raw ? formatNumber(value) : money(value)}>
        {raw ? formatNumber(value) : compactMoney(value)}
      </strong>
    </article>
  );
}
function ReportCard({
  title,
  lines,
}: {
  title: string;
  lines: Array<[label: string, value: number, kind?: 'money' | 'count']>;
}) {
  return (
    <article className="office-report-card">
      <h2>{title}</h2>
      {lines.map(([label, value, kind = 'money']) => (
        <div key={label}>
          <span>{label}</span>
          <strong>{kind === 'count' ? formatNumber(value) : money(value)}</strong>
        </div>
      ))}
    </article>
  );
}
