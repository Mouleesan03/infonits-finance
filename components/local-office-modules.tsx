'use client';

import {
  QuotationComposer,
  QuotationRow,
  QuotationSheet,
  QuotationStats,
  type QuotationSheetValue,
} from './quotation-studio';
import { TodoBoard } from './todo-board';
import { TeamBoard } from './team-board';
import {
  ReportsBoard,
  type ReportExpected,
  type ReportInvoice,
  type ReportMoney,
  type ReportQuote,
} from './reports-board';
import { SocialBoard, emptySocial, type SocialStore } from './social-board';
import {
  CLIENT_PAYMENT_CATEGORY,
  FinanceBoard,
  OPENING_BALANCE_CATEGORY,
  PROJECT_COST_CATEGORY,
  type FinanceEntry,
  type UpcomingItem,
} from './finance-board';
import { quotationFromDraft, type QuotationDraft } from '@/lib/quotation-draft';
import { createPortal } from 'react-dom';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { formatCompactMoney, formatDate, formatMoney, formatNumber } from '@/lib/format';
import {
  Archive,
  CalendarDays,
  Camera,
  Check,
  CircleDollarSign,
  Copy,
  Eye,
  FileDown,
  FileText,
  Folder,
  ListTodo,
  Mail,
  MoreHorizontal,
  MoreVertical,
  Music2,
  Pencil,
  Plus,
  RefreshCw,
  Repeat2,
  RotateCcw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  ThumbsUp,
  Trash2,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import { InvoiceShareDialog, whatsappNumber } from './invoice-share';
import { invoiceReminderMessage } from '@/lib/invoice-reminder';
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
import {
  outsideLines,
  paidParts,
  supplierMoney,
  type MoneyEntry,
  type ProjectCost,
} from '@/lib/project-costs';
import {
  invoiceFullTotal,
  paidInvoiceFields,
  paidInvoiceNote,
  suggestedPaidDate,
} from '@/lib/paid-invoice';
import { invoiceMoneyByProject, projectReceipts } from '@/lib/project-receipts';
import {
  lineQuantity,
  projectInvoiceRows,
  type InvoiceDraftLine,
  type InvoiceLine,
} from '@/lib/invoice-lines';
import { type CareSite, WebsiteCareBoard } from './website-care-board';
import { CalendarBoard, type CalendarItem, type CalendarKind } from './calendar-board';
import {
  advanceRecurringDate,
  recurringFrequencies,
  type RecurringFrequency,
} from '@/lib/recurring';
import { PAGE_SIZE, Pagination } from './ui/pagination';
import { GoldLoanBoard, type GoldLoanBoardHandle } from './gold-loan-board';
import { PeopleMoneyBoard, type PeopleMoneyBoardHandle } from './people-money-board';
import {
  FinanceAddMenu,
  FinanceOverview,
  FinanceTabs,
  type AddKind,
  type FinanceTab,
} from './finance-overview';
import { type PersonLoan } from '@/lib/person-loans';
import { moneyReminders, type MoneySources } from '@/lib/money-reminders';
import {
  emptyGoldPlan,
  type GoldLoanTicket,
  type GoldPlan,
  type SavingsDeposit,
} from '@/lib/gold-loan';

export type OfficeSection =
  | 'calendar'
  | 'todos'
  | 'invoices'
  | 'quotations'
  | 'payments'
  | 'team'
  | 'posts'
  | 'renewals'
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
  startMonth?: string;
  advances?: MoneyEntry[];
  costs?: ProjectCost[];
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
  /** Invoices saved as already paid: the day the last money came in. */
  paidDate?: string;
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
type Renewal = CareSite;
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
type DraftLine = InvoiceDraftLine;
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
  social: SocialStore;
  goldLoans: GoldLoanTicket[];
  savingsDeposits: SavingsDeposit[];
  goldPlan: GoldPlan;
  personLoans: PersonLoan[];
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
  social: emptySocial,
  goldLoans: [],
  savingsDeposits: [],
  goldPlan: emptyGoldPlan,
  personLoans: [],
};

// All money and date text comes from lib/format so every page matches.
const money = (value: number) => formatMoney(value);
const compactMoney = (value: number) => formatCompactMoney(value);
const lkr = (amount: number, rate: number) => amount * rate;
const clientLabel = (client: ClientRef) => client.company.trim() || client.name;

/** A "more" button that opens a short list of row actions, kept on screen beside the button. */
function RowMoreMenu({
  label,
  actions,
}: {
  label: string;
  actions: {
    key: string;
    label: string;
    icon: React.ReactNode;
    danger?: boolean;
    run: () => void;
  }[];
}) {
  const [place, setPlace] = useState<{ top: number; right: number } | null>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!place) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== 'Escape') return;
      if (event.target instanceof Node && menu.current?.contains(event.target)) return;
      setPlace(null);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [place]);
  return (
    <>
      <button
        type="button"
        className="row-more-button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={Boolean(place)}
        title="More actions"
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          if (place) return setPlace(null);
          const box = event.currentTarget.getBoundingClientRect();
          const height = actions.length * 36 + 12;
          const below = box.bottom + 6 + height <= window.innerHeight;
          setPlace({
            top: below ? box.bottom + 6 : Math.max(8, box.top - 6 - height),
            right: Math.max(8, window.innerWidth - box.right),
          });
        }}
      >
        <MoreHorizontal size={16} />
      </button>
      {place &&
        createPortal(
          <div
            ref={menu}
            className="row-more-menu"
            role="menu"
            style={{ top: place.top, right: place.right }}
          >
            {actions.map((action) => (
              <button
                key={action.key}
                type="button"
                role="menuitem"
                className={action.danger ? 'is-danger' : undefined}
                onClick={() => {
                  setPlace(null);
                  action.run();
                }}
              >
                {action.icon}
                {action.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

/** Checkable list of a client's open projects, so one invoice can bill several of them. */
function InvoiceProjectPicker({
  projects,
  clientId,
  picked,
  onToggle,
}: {
  projects: ProjectRef[];
  clientId: string;
  picked: string[];
  onToggle: (projectId: string) => void;
}) {
  const chosen = new Set(picked.filter(Boolean));
  const currency = projects.find((item) => chosen.has(item.id))?.currency;
  const list = projects.filter(
    (item) =>
      chosen.has(item.id) || (item.clientId === clientId && clientId && item.status !== 'Paid'),
  );
  return (
    <div className="wide inv-project-picker">
      <div className="inv-project-picker-head">
        <span>Projects to bill</span>
        {chosen.size ? <small>{chosen.size} selected</small> : null}
      </div>
      {!clientId ? (
        <p className="inv-project-empty">Choose a client to see their open projects.</p>
      ) : list.length === 0 ? (
        <p className="inv-project-empty">
          This client has no open projects. Enter the amount below instead.
        </p>
      ) : (
        <div className="inv-project-list">
          {list.map((item) => {
            const on = chosen.has(item.id);
            const otherCurrency = !on && currency !== undefined && item.currency !== currency;
            const net = projectValueAfterDiscount(item);
            const left = Math.max(0, net - (item.recurring ? 0 : item.advance));
            return (
              <label
                key={item.id}
                className={`inv-project-option${on ? ' is-on' : ''}`}
                title={otherCurrency ? `Billed in ${item.currency}, not ${currency}` : undefined}
              >
                <input
                  type="checkbox"
                  checked={on}
                  disabled={otherCurrency}
                  onChange={() => onToggle(item.id)}
                />
                <span className="inv-project-name">
                  <strong>{item.project}</strong>
                  <small>
                    {item.status}
                    {item.recurring ? ' · Monthly' : ''}
                    {otherCurrency ? ` · ${item.currency} — separate invoice` : ''}
                  </small>
                </span>
                <span className="inv-project-money">
                  <strong>{formatMoney(left, item.currency)}</strong>
                  {left !== net ? <small>of {formatMoney(net, item.currency)}</small> : null}
                </span>
              </label>
            );
          })}
        </div>
      )}
      {chosen.size ? (
        <small className="inv-project-hint">
          Each project adds its own lines. Discount and advance are the totals of the picked
          projects.
        </small>
      ) : null}
    </div>
  );
}
const clientColors = ['#1766b3', '#0b766c', '#b8431f', '#7447c2', '#a3325f', '#8a5a10', '#565960'];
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
    goldLoans: (savedStore.goldLoans ?? []).map((ticket) => ({
      ...ticket,
      payments: ticket.payments ?? [],
    })),
    savingsDeposits: savedStore.savingsDeposits ?? [],
    goldPlan: { ...emptyGoldPlan, ...savedStore.goldPlan },
    personLoans: (savedStore.personLoans ?? []).map((item) => ({
      ...item,
      repayments: item.repayments ?? [],
    })),
    social: {
      posts: savedStore.social?.posts ?? [],
      accounts: savedStore.social?.accounts?.length
        ? savedStore.social.accounts
        : emptySocial.accounts,
    },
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
export function LocalOfficeModule({
  section,
  clients,
  projects,
  expenses,
  billsDue = [],
  monthlyBills = 0,
  rates,
  invoiceDefaults,
  openFormRequest = null,
  onFormRequestHandled,
  preview = false,
}: {
  section: OfficeSection;
  clients: ClientRef[];
  projects: ProjectRef[];
  expenses: OperatingExpense[];
  billsDue?: UpcomingItem[];
  monthlyBills?: number;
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
        clients={clients}
        billsDue={billsDue}
        monthlyBills={monthlyBills}
        rates={rates}
        formOpen={formOpen}
        setFormOpen={setFormOpen}
        onChange={(items) => update('payments', items)}
        onDocumentsChange={(items) => update('documents', items)}
        goldLoans={store.goldLoans}
        savingsDeposits={store.savingsDeposits}
        goldPlan={store.goldPlan}
        onGoldLoansChange={(items) => update('goldLoans', items)}
        onSavingsDepositsChange={(items) => update('savingsDeposits', items)}
        onGoldPlanChange={(value) => update('goldPlan', value)}
        personLoans={store.personLoans}
        onPersonLoansChange={(items) => update('personLoans', items)}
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
        preview={preview}
      />
    );
  if (section === 'posts')
    return (
      <SocialModule
        social={store.social}
        team={store.team}
        formOpen={formOpen}
        setFormOpen={setFormOpen}
        onChange={(value) => update('social', value)}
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
        moneySources={{
          goldLoans: store.goldLoans,
          savingsDeposits: store.savingsDeposits,
          personLoans: store.personLoans,
        }}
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
      projects={projects}
      clients={clients}
      recurringInvoices={store.recurringInvoices}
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

function PaginationControls(props: {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
}) {
  return <Pagination {...props} label="List pages" />;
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
      quantity: '',
      unitPrice: '',
      currency: 'LKR',
      status: kind === 'Invoice' ? 'Pending' : 'Draft',
      paid: false,
      paidDate: issueDate,
      taxRate: '0',
      discount: '0',
      advance: '0',
      description: '',
      notes: kind === 'Invoice' ? (invoiceDefaults?.notes ?? defaultInvoiceNote) : '',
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
  const [shareTarget, setShareTarget] = useState<SalesDocument | null>(null);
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
      quantity: firstLine?.quantity ? String(firstLine.quantity) : '',
      unitPrice: firstLine?.quantity ? String(firstLine.unitPrice ?? '') : '',
      currency: item.currency,
      status: item.status,
      paid: item.status === 'Paid' || item.statusOverride === 'Paid',
      // A paid invoice without a date already counts on its issue date; others start at today.
      paidDate:
        item.paidDate ||
        (item.status === 'Paid' || item.statusOverride === 'Paid' ? item.issueDate : today()),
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
        quantity: line.quantity ? String(line.quantity) : '',
        unitPrice: line.quantity ? String(line.unitPrice ?? '') : '',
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
      extraLines: current.extraLines.flatMap((line) => {
        if (line.id !== id) return [line];
        const next = withLineAmount({ ...line, ...patch });
        if (patch.projectId !== undefined) {
          const project = projects.find((item) => item.id === patch.projectId);
          // Printing and other priced work comes in as its own rows with quantity and unit price.
          if (project?.costs?.some((cost) => (cost.charged ?? 0) > 0)) {
            const [first, ...rest] = projectInvoiceRows(project);
            return [{ ...first, id: line.id }, ...rest];
          }
          if (project) {
            next.description = project.note ?? next.description;
            next.amount = String(Math.max(0, project.value - (project.discount ?? 0)));
            next.quantity = '';
            next.unitPrice = '';
          }
        }
        return [next];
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
    setDraft((current) => {
      if (!project) return { ...current, projectId };
      const [first, ...rest] = projectInvoiceRows(project);
      return {
        ...current,
        projectId,
        clientId: project.clientId || current.clientId,
        amount: first.amount,
        quantity: first.quantity ?? '',
        unitPrice: first.unitPrice ?? '',
        lineTitle: first.title ?? '',
        currency: project.currency,
        description: first.description,
        discount: String(project.discount ?? 0),
        advance: String(project.recurring ? 0 : (project.advance ?? 0)),
        // Rows from the project picked before make way for this project's rows.
        extraLines: [
          ...current.extraLines.filter(
            (line) => line.projectId !== projectId && line.projectId !== current.projectId,
          ),
          ...rest,
        ],
      };
    });
  }

  /**
   * Adds or removes a project's lines, so one invoice can bill several projects of the
   * same client. The first project fills line 1; discount and advance are their totals.
   */
  function toggleProject(projectId: string) {
    const project = projects.find((item) => item.id === projectId);
    if (!project) return;
    setDraft((current) => {
      const picked = new Set(
        [current.projectId, ...current.extraLines.map((line) => line.projectId)].filter(Boolean),
      );
      let next = current;
      if (picked.has(projectId)) {
        picked.delete(projectId);
        const extras = current.extraLines.filter((line) => line.projectId !== projectId);
        if (current.projectId === projectId) {
          // Line 1 goes with it; the next line, if any, moves up.
          const [promoted, ...rest] = extras;
          next = {
            ...current,
            projectId: promoted?.projectId ?? '',
            amount: promoted?.amount ?? '',
            quantity: promoted?.quantity ?? '',
            unitPrice: promoted?.unitPrice ?? '',
            lineTitle: promoted?.title ?? '',
            description: promoted?.description ?? '',
            extraLines: rest,
          };
        } else next = { ...current, extraLines: extras };
      } else {
        picked.add(projectId);
        const [first, ...rest] = projectInvoiceRows(project);
        next = current.projectId
          ? { ...current, extraLines: [...current.extraLines, first, ...rest] }
          : {
              ...current,
              projectId,
              clientId: project.clientId || current.clientId,
              currency: project.currency,
              amount: first.amount,
              quantity: first.quantity ?? '',
              unitPrice: first.unitPrice ?? '',
              lineTitle: first.title ?? '',
              description: first.description,
              extraLines: [...current.extraLines, ...rest],
            };
      }
      const chosen = projects.filter((item) => picked.has(item.id));
      const total = (pick: (item: (typeof projects)[number]) => number) =>
        String(Math.round(chosen.reduce((sum, item) => sum + pick(item), 0) * 100) / 100);
      return {
        ...next,
        discount: total((item) => item.discount ?? 0),
        advance: total((item) => (item.recurring ? 0 : (item.advance ?? 0))),
      };
    });
  }

  useEffect(() => {
    if (kind !== 'Invoice') return;
    try {
      const saved = localStorage.getItem('infonits-invoice-draft');
      if (!saved) return;
      const { paid, ...seed } = JSON.parse(saved) as Partial<typeof draft>;
      setDraft((current) => ({ ...current, ...seed, status: 'Pending', paid: paid === true }));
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
  const canMarkPaid = kind === 'Invoice' && !(paidByInvoice.get(editingId) ?? 0);
  const draftTotals = {
    amount:
      (Number(draft.amount) || 0) +
      draft.extraLines.reduce((sum, line) => sum + (Number(line.amount) || 0), 0),
    taxRate: Number(draft.taxRate) || 0,
    discount: Number(draft.discount) || 0,
    advance: Number(draft.advance) || 0,
  };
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
  // Show the status the list shows, not the one saved on the record.
  const previewItem = preview
    ? (normalizedItems.find((item) => item.id === preview.id) ?? preview)
    : null;
  const visible = normalizedItems.filter(
    (item) =>
      (statusFilter === 'All' || item.status === statusFilter) &&
      `${item.number} ${names.get(item.clientId) ?? ''} ${projectNames.get(item.projectId) ?? ''}`
        .toLowerCase()
        .includes(documentSearch),
  );
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = visible.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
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
  /** Payment terms and bank details ask for money, so a paid invoice starts without them. */
  function markDraftPaid(paid: boolean) {
    setDraft((current) => {
      const project = projects.find((item) => item.id === current.projectId);
      const terms = invoiceDefaults?.notes ?? defaultInvoiceNote;
      const notes = current.notes.trim();
      return {
        ...current,
        paid,
        paidDate:
          paid && !editingId && project && !project.recurring
            ? suggestedPaidDate(project, today())
            : current.paidDate,
        notes: paid
          ? notes === terms.trim() || notes === defaultInvoiceNote
            ? paidInvoiceNote
            : current.notes
          : notes === paidInvoiceNote
            ? terms
            : current.notes,
        includeBankDetails: paid ? false : current.includeBankDetails,
      };
    });
  }

  function resetDocumentForm(open: boolean) {
    setDraft(newDocumentDraft());
    setEditingId('');
    setFormOpen(open);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const firstCount = lineQuantity(draft.quantity, draft.unitPrice);
    const firstAmount = firstCount ? firstCount.amount : Number(draft.amount);
    const extraLines = draft.extraLines
      .map((line) => {
        const count = lineQuantity(line.quantity, line.unitPrice);
        return { ...line, count, value: count ? count.amount : Number(line.amount) };
      })
      .filter((line) => line.projectId || line.value > 0);
    if (canMarkPaid && draft.paid && !draft.paidDate) return;
    if (extraLines.some((line) => !Number.isFinite(line.value) || line.value <= 0)) return;
    const amount = firstAmount + extraLines.reduce((sum, line) => sum + line.value, 0);
    if (!draft.clientId || !draft.issueDate || !Number.isFinite(firstAmount) || firstAmount <= 0)
      return;
    const unitFields = (count: ReturnType<typeof lineQuantity>) =>
      count ? { quantity: count.quantity, unitPrice: count.unitPrice } : {};
    const lineItems: InvoiceLine[] | undefined =
      extraLines.length || draft.lineTitle.trim() || firstCount || kind === 'Quotation'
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
              ...unitFields(firstCount),
            },
            ...extraLines.map((line) => ({
              id: line.id,
              projectId: line.projectId,
              title:
                line.title?.trim() || projectNames.get(line.projectId) || 'Additional services',
              description: line.description.trim(),
              amount: line.value,
              ...unitFields(line.count),
            })),
          ]
        : undefined;
    const existing = items.find((item) => item.id === editingId);
    const baseDocument: SalesDocument = {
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
    // Recorded payments decide the status on their own, so they are left alone.
    const nextDocument = canMarkPaid
      ? paidInvoiceFields(baseDocument, draft.paid, draft.paidDate)
      : baseDocument;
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
    // A paid invoice is made to be sent, so show it ready to download or share.
    if (canMarkPaid && draft.paid) setPreview(nextDocument);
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

  function quotationSheetInitial(): QuotationSheetValue {
    const existing = items.find((item) => item.id === editingId);
    if (!existing) {
      const issueDate = today();
      return {
        clientId: '',
        projectId: '',
        issueDate,
        dueDate: addDays(issueDate, 30),
        currency: 'LKR',
        status: 'Draft',
        subject: '',
        summary: '',
        items: [{ id: 'line-1', title: '', description: '', amount: '' }],
        discount: '',
        taxRate: '',
        notes: '50% advance to start, balance on delivery.',
      };
    }
    const lines = existing.items?.length
      ? existing.items
      : [
          {
            id: 'line-1',
            projectId: existing.projectId,
            title:
              existing.subject || projectNames.get(existing.projectId) || 'Professional services',
            description: existing.description ?? '',
            amount: existing.amount,
          },
        ];
    return {
      clientId: existing.clientId,
      projectId: existing.projectId,
      issueDate: existing.issueDate,
      dueDate: existing.dueDate,
      currency: existing.currency,
      status: existing.status,
      subject: existing.subject ?? '',
      summary: existing.summary ?? '',
      items: lines.map((line, index) => ({
        id: index === 0 ? 'line-1' : line.id,
        title: line.title ?? '',
        description: line.description ?? '',
        amount: String(line.amount),
      })),
      discount: existing.discount ? String(existing.discount) : '',
      taxRate: existing.taxRate ? String(existing.taxRate) : '',
      notes: existing.notes ?? '',
    };
  }

  function saveQuotationSheet(value: QuotationSheetValue, options: { preview: boolean }) {
    const existing = items.find((item) => item.id === editingId);
    const lines = value.items.map((line, index) => ({
      id: index === 0 ? 'line-1' : line.id,
      projectId: index === 0 ? value.projectId : '',
      title: line.title.trim(),
      description: line.description.trim(),
      amount: Math.round(Number(line.amount) * 100) / 100,
    }));
    const amount = Math.round(lines.reduce((sum, line) => sum + line.amount, 0) * 100) / 100;
    const document: SalesDocument = {
      ...existing,
      id: existing?.id ?? crypto.randomUUID(),
      kind: 'Quotation',
      number: existing?.number ?? nextNumber('Quotation', allItems),
      clientId: value.clientId,
      projectId: value.projectId,
      items: lines,
      issueDate: value.issueDate || today(),
      dueDate: value.dueDate,
      amount,
      currency: value.currency,
      exchangeRate:
        existing && existing.currency === value.currency
          ? existing.exchangeRate
          : value.currency === 'LKR'
            ? 1
            : (rates[value.currency] ?? 1),
      status: value.status,
      taxRate: Math.min(100, Math.max(0, Number(value.taxRate) || 0)),
      discount: Math.min(amount, Math.max(0, Number(value.discount) || 0)),
      advance: 0,
      description: lines[0]?.description ?? '',
      notes: value.notes.trim(),
      includeBankDetails: false,
      bankDetails: '',
      subject: value.subject.trim() || undefined,
      summary: value.summary.trim() || undefined,
    };
    onChange(
      existing
        ? items.map((item) => (item.id === existing.id ? document : item))
        : [document, ...items],
    );
    onActivity({
      id: crypto.randomUUID(),
      action: existing ? 'Updated' : 'Created',
      entity: 'Quotation',
      recordId: document.id,
      label: document.number,
      occurredAt: new Date().toISOString(),
    });
    resetDocumentForm(false);
    if (options.preview) setPreview(document);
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
    return invoiceReminderMessage({
      name: client?.name || client?.company,
      number: item.number,
      currency: item.currency,
      balance,
      dueDate: item.dueDate,
      today: today(),
    });
  }

  /** The ready-to-send note that goes with a shared invoice or quotation. */
  function shareMessage(item: SalesDocument) {
    const client = clientDetails.get(item.clientId);
    const hello = `Hello ${client?.name || client?.company || 'there'},`;
    const total = `${item.currency} ${formatNumber(printedTotal(item))}`;
    if (item.kind === 'Quotation')
      return `${hello}\n\nPlease find attached our quotation ${item.number} for ${total}${
        item.dueDate ? `, valid until ${formatDate(item.dueDate)}` : ''
      }.\n\nLet us know if you have any questions or would like to go ahead.\n\nThank you,\nInfonits`;
    const balance = Math.max(0, documentTotal(item) - paidForInvoice(item.id, payments));
    const due =
      item.status === 'Paid' || balance === 0
        ? ' This invoice is fully paid. Thank you!'
        : ` The amount due is ${item.currency} ${formatNumber(balance)}${
            item.dueDate ? `, payable by ${formatDate(item.dueDate)}` : ''
          }.`;
    return `${hello}\n\nPlease find attached invoice ${item.number} for ${total}.${due}\n\nThank you for your business,\nInfonits`;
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
        <span className="phone-more">
          <RowMoreMenu
            label={`More ${kind.toLowerCase()} options`}
            actions={[
              ...(kind === 'Invoice'
                ? [
                    {
                      key: 'recurring',
                      label: recurringOpen ? 'Hide recurring' : 'Recurring invoices',
                      icon: <Repeat2 size={16} />,
                      run: () => setRecurringOpen((open) => !open),
                    },
                  ]
                : [
                    {
                      key: 'ai',
                      label: 'Write with AI',
                      icon: <Sparkles size={16} />,
                      run: () => setComposerOpen(true),
                    },
                  ]),
              {
                key: 'trash',
                label: trashedItems.length ? `Trash (${trashedItems.length})` : 'Trash',
                icon: <Archive size={16} />,
                run: () => setTrashOpen(true),
              },
            ]}
          />
        </span>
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
      {formOpen && kind === 'Quotation' && (
        <QuotationSheet
          key={editingId || 'new'}
          initial={quotationSheetInitial()}
          editing={Boolean(editingId)}
          number={
            items.find((item) => item.id === editingId)?.number ?? nextNumber('Quotation', allItems)
          }
          clients={clients.map((client) => ({ id: client.id, label: clientLabel(client) }))}
          projects={projects.map((project) => ({
            id: project.id,
            label: project.project,
            clientId: project.clientId,
          }))}
          currencies={currencies}
          onSave={saveQuotationSheet}
          onClose={() => resetDocumentForm(false)}
          onUseAi={() => {
            resetDocumentForm(false);
            setComposerOpen(true);
          }}
        />
      )}
      {formOpen && kind === 'Invoice' && (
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
                <label className="form-feature-field wide">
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
                <InvoiceProjectPicker
                  projects={projects}
                  clientId={draft.clientId}
                  picked={[draft.projectId, ...draft.extraLines.map((line) => line.projectId)]}
                  onToggle={toggleProject}
                />
                <div className="wide inv-date-row">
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
                  <label>
                    <span>Due date</span>
                    <input
                      type="date"
                      value={draft.dueDate}
                      readOnly={kind === 'Invoice'}
                      onChange={(event) => setDraft({ ...draft, dueDate: event.target.value })}
                    />
                    {kind === 'Invoice' ? <small>Issue date + 10 days</small> : null}
                  </label>
                  {kind === 'Invoice' && (
                    <label>
                      <span>Service month</span>
                      <input
                        type="month"
                        value={draft.serviceMonth}
                        onInput={(event) =>
                          setDraft({ ...draft, serviceMonth: event.currentTarget.value })
                        }
                      />
                      <small>Optional · month the work covers</small>
                    </label>
                  )}
                </div>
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
                    readOnly={Boolean(lineQuantity(draft.quantity, draft.unitPrice))}
                    onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
                  />
                </label>
                <div className="inv-unit-fields">
                  <label>
                    <span>Qty</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="—"
                      value={draft.quantity}
                      onChange={(e) =>
                        setDraft(withLineAmount({ ...draft, quantity: e.target.value }))
                      }
                    />
                  </label>
                  <label>
                    <span>Unit price</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="—"
                      value={draft.unitPrice}
                      onChange={(e) =>
                        setDraft(withLineAmount({ ...draft, unitPrice: e.target.value }))
                      }
                    />
                  </label>
                  <small>Optional. Fill both for items like prints or T-shirts.</small>
                </div>
                <label className="wide">
                  <span>{`${kind} description`}</span>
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
                            placeholder={projectNames.get(line.projectId) ?? 'Additional services'}
                          />
                        </label>
                        <label className="inv-line-qty">
                          <span>Qty</span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder="—"
                            value={line.quantity ?? ''}
                            onChange={(event) =>
                              updateInvoiceLine(line.id, { quantity: event.target.value })
                            }
                          />
                        </label>
                        <label className="inv-line-qty">
                          <span>Unit price</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder="—"
                            value={line.unitPrice ?? ''}
                            onChange={(event) =>
                              updateInvoiceLine(line.id, { unitPrice: event.target.value })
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
                            readOnly={Boolean(lineQuantity(line.quantity, line.unitPrice))}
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
                        <Plus size={15} /> Add another project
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
            {canMarkPaid && (
              <div className={`invoice-paid-choice${draft.paid ? ' is-paid' : ''}`}>
                <label className="invoice-paid-toggle">
                  <input
                    type="checkbox"
                    checked={draft.paid}
                    onChange={(event) => markDraftPaid(event.target.checked)}
                  />
                  <span>
                    <strong>Already paid in full</strong>
                    <small>Makes a paid invoice to send to the client</small>
                  </span>
                </label>
                {draft.paid && (
                  <>
                    <label>
                      <span>Payment received on</span>
                      <input
                        type="date"
                        required
                        value={draft.paidDate}
                        onInput={(event) =>
                          setDraft({ ...draft, paidDate: event.currentTarget.value })
                        }
                      />
                    </label>
                    <p>
                      {draftTotals.advance > 0 && (
                        <>
                          Advance{' '}
                          <strong>{formatMoney(draftTotals.advance, draft.currency)}</strong> +
                          balance{' '}
                          <strong>{formatMoney(documentTotal(draftTotals), draft.currency)}</strong>{' '}
                          ={' '}
                        </>
                      )}
                      Total paid{' '}
                      <strong>{formatMoney(invoiceFullTotal(draftTotals), draft.currency)}</strong>
                    </p>
                  </>
                )}
              </div>
            )}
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
                    <span>Notes</span>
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
                        aria-label={`Share ${item.number}`}
                        title="Share by WhatsApp or email"
                        onClick={() => setShareTarget(item)}
                      >
                        <Share2 size={15} />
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
                        {item.status === 'Paid' && item.paidDate ? (
                          <small className="is-paid-on">Paid {formatDate(item.paidDate)}</small>
                        ) : null}
                      </span>
                    </td>
                    <td data-label="Status">{statusSelectFor(item)}</td>
                    <td data-label="Total">
                      <strong>{formatMoney(printedTotal(item), item.currency)}</strong>
                      {item.currency !== 'LKR' && (
                        <small>{money(lkr(printedTotal(item), item.exchangeRate))}</small>
                      )}
                    </td>
                    <td className="office-row-actions" data-label="Actions">
                      <div className="row-action-group">
                        <button
                          aria-label={`Preview ${item.number}`}
                          title="Preview"
                          onClick={() => setPreview(item)}
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          aria-label={`Edit ${item.number}`}
                          title="Edit"
                          onClick={() => editDocument(item)}
                        >
                          <Pencil size={15} />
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
                        <RowMoreMenu
                          label={`More actions for ${item.number}`}
                          actions={[
                            {
                              key: 'share',
                              label: 'Share',
                              icon: <Share2 size={15} />,
                              run: () => setShareTarget(item),
                            },
                            ...(kind === 'Invoice' && item.status !== 'Paid'
                              ? [
                                  {
                                    key: 'reminder',
                                    label: 'Payment reminder',
                                    icon: <Mail size={15} />,
                                    run: () => {
                                      setReminderCopied(false);
                                      setReminderTone('friendly');
                                      setReminderText(paymentReminder(item));
                                      setReminderError('');
                                      setReminderTarget(item);
                                    },
                                  },
                                ]
                              : []),
                            ...(kind === 'Invoice'
                              ? [
                                  {
                                    key: 'pdf',
                                    label: 'Download PDF',
                                    icon: <FileDown size={15} />,
                                    run: () =>
                                      void downloadInvoicePdf(
                                        item,
                                        clientDetails.get(item.clientId),
                                        projectNames.get(item.projectId) ?? 'Professional services',
                                      ),
                                  },
                                ]
                              : []),
                            {
                              key: 'trash',
                              label: 'Move to trash',
                              icon: <Trash2 size={15} />,
                              danger: true,
                              run: () => moveToTrash(item),
                            },
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          page={safePage}
          pageCount={pageCount}
          onPageChange={setPage}
          label="Document pages"
        />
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
      {previewItem && (
        <InvoicePreview
          item={previewItem}
          client={clientDetails.get(previewItem.clientId)}
          project={projectNames.get(previewItem.projectId) ?? 'Professional services'}
          onClose={() => setPreview(null)}
          onEdit={() => {
            const item = previewItem;
            setPreview(null);
            editDocument(item);
          }}
          onShare={() => {
            const item = previewItem;
            setPreview(null);
            setShareTarget(item);
          }}
        />
      )}
      {shareTarget && (
        <InvoiceShareDialog
          title={shareTarget.kind}
          number={shareTarget.number}
          contact={clientDetails.get(shareTarget.clientId)}
          subject={`${shareTarget.kind} ${shareTarget.number} from Infonits`}
          message={shareMessage(shareTarget)}
          fileName={invoiceFileName(shareTarget, clientDetails.get(shareTarget.clientId))}
          makePdf={async () => {
            const pdf = await createInvoicePdf(
              shareTarget,
              clientDetails.get(shareTarget.clientId),
              projectNames.get(shareTarget.projectId) ?? 'Professional services',
            );
            return pdf.output('blob');
          }}
          onClose={() => setShareTarget(null)}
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
                {clientDetails.get(reminderTarget.clientId)?.email ? (
                  <a
                    className="button button-outline"
                    href={`mailto:${clientDetails.get(reminderTarget.clientId)!.email}?subject=${encodeURIComponent(`Payment reminder: invoice ${reminderTarget.number}`)}&body=${encodeURIComponent(reminderText || paymentReminder(reminderTarget))}`}
                  >
                    <Mail size={16} /> Email
                  </a>
                ) : null}
                {(() => {
                  const client = clientDetails.get(reminderTarget.clientId);
                  const phone = whatsappNumber(client?.phone, client?.country);
                  return (
                    <a
                      className="button button-primary"
                      href={`https://wa.me/${phone}?text=${encodeURIComponent(reminderText || paymentReminder(reminderTarget))}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={phone ? undefined : 'No phone saved: WhatsApp lets you pick the chat'}
                    >
                      <Send size={16} /> Send on WhatsApp
                    </a>
                  );
                })()}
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
  return item.status === 'Paid' ? 'Total paid' : 'Amount due';
}

const isPaidInvoice = (item: SalesDocument) => item.kind === 'Invoice' && item.status === 'Paid';

/** The big figure: a paid invoice shows all the money received, advance included. */
function printedTotal(item: SalesDocument) {
  return isPaidInvoice(item) ? invoiceFullTotal(item) : documentTotal(item);
}

const defaultInvoiceNote = 'Payment is due within 10 days of the invoice date.';

/** Wording that differs between an invoice and a quotation on the paper and PDF. */
function documentWords(item: SalesDocument) {
  const quote = item.kind === 'Quotation';
  const paid = isPaidInvoice(item);
  const notes = paid && item.notes === defaultInvoiceNote ? '' : item.notes;
  return {
    title: quote ? 'Quotation' : 'Invoice',
    dueLabel: quote ? 'Valid until' : paid && item.paidDate ? 'Paid on' : 'Due date',
    dueDate: paid && item.paidDate ? item.paidDate : item.dueDate,
    partyLabel: quote ? 'Prepared for' : 'Billed to',
    noteLabel: quote ? 'Terms' : 'Payment note',
    note:
      notes ||
      (quote
        ? `This quotation is valid until ${formatDate(item.dueDate)}. Work starts once it is accepted.`
        : paid
          ? paidInvoiceNote
          : defaultInvoiceNote),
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
  orange: '#f1623d',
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

/** Keeps a row's amount equal to quantity × unit price while both are filled in. */
function withLineAmount<T extends { amount: string; quantity?: string; unitPrice?: string }>(
  line: T,
): T {
  const count = lineQuantity(line.quantity, line.unitPrice);
  return count ? { ...line, amount: String(count.amount) } : line;
}

type PrintedLine = {
  title: string;
  description: string;
  amount: number;
  quantity?: number;
  unitPrice?: number;
};

/** The rows an invoice prints: one per project or item, or a single row for older invoices. */
function invoiceLines(item: SalesDocument, project: string): PrintedLine[] {
  if (item.items?.length)
    return item.items.map((line) => ({
      title: line.title || project,
      description: line.description,
      amount: line.amount,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
    }));
  return [{ title: project, description: item.description ?? '', amount: item.amount }];
}

/** Whether any row has a quantity, so the Qty and Unit price columns are shown. */
const hasQuantities = (lines: PrintedLine[]) => lines.some((line) => line.quantity);
const quantityText = (value: number) =>
  Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0$/, '');

function invoiceStatusColors(status: string) {
  const key = status.toLowerCase();
  if (key === 'paid' || key === 'accepted' || key === 'approved')
    return { bg: '#e8f6ef', ink: '#126245' };
  if (key === 'overdue' || key === 'rejected' || key === 'declined')
    return { bg: '#fdecec', ink: '#b4231f' };
  if (key === 'partial' || key === 'sent') return { bg: '#eaf1fb', ink: '#1d4ed8' };
  if (key === 'draft' || key === 'expired' || key === 'cancelled')
    return { bg: '#f1f3f6', ink: '#55657a' };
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
  if (isPaidInvoice(item)) {
    if (advance) {
      rows.push(['Advance paid', invoiceCurrency(item, advance)]);
      const balance = documentTotal(item);
      if (balance) rows.push(['Balance paid', invoiceCurrency(item, balance)]);
    }
    rows.push(['Balance due', invoiceCurrency(item, 0)]);
  } else if (advance) {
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
  const total = printedTotal(item);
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
    [words.dueLabel, formatDate(words.dueDate), 134],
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
  // Wrap each block in the font it prints in, or long names run past the margin.
  font(10.5, ink, true);
  const toName: string[] = pdf.splitTextToSize(
    client?.company?.trim() || invoiceClientName(client),
    56,
  );
  const projectName: string[] = pdf.splitTextToSize(words.projectValue(lines.length, project), 50);
  font(8.5, muted);
  const toLines = invoiceRecipientLines(client).flatMap(
    (text) => pdf.splitTextToSize(text, 56) as string[],
  );
  const projectLines = item.serviceMonth
    ? (pdf.splitTextToSize(
        `Service period: ${formatWorkspaceMonth(item.serviceMonth)}`,
        50,
      ) as string[])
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
  if (projectLines.length)
    pdf.text(projectLines, columns[2], projectTop, { lineHeightFactor: 1.45 });
  y = Math.max(
    y + 22,
    toTop + toLines.length * 4.4 + 4,
    projectTop + projectLines.length * 4.4 + 4,
  );
  if (item.kind === 'Quotation' && item.summary?.trim()) {
    font(9, ink);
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
  const withUnits = hasQuantities(lines);
  // Room for large amounts: unit prices end well before the amount column starts.
  const qtyX = 120;
  const unitX = 152;
  const textWidth = withUnits ? 78 : 112;
  label('#', left, y);
  label('Description', left + 9, y);
  if (withUnits) {
    label('Qty', qtyX, y, 'right');
    label('Unit price', unitX, y, 'right');
  }
  label('Amount', amountX, y, 'right');
  rule(y + 3, ink);
  y += 9;
  lines.forEach((line, index) => {
    font(10, ink, true);
    const titleLines: string[] = pdf.splitTextToSize(line.title, textWidth);
    font(8.5, muted);
    const descriptionLines: string[] = line.description
      ? pdf.splitTextToSize(line.description, textWidth)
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
    if (withUnits && line.quantity) {
      mono(9, ink);
      pdf.text(quantityText(line.quantity), qtyX, y, { align: 'right' });
      pdf.text(invoiceCurrency(item, line.unitPrice ?? 0), unitX, y, { align: 'right' });
    }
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
  pdf.roundedRect(totalsLeft - 4, totalTop, right - totalsLeft + 4, 13, 2.5, 2.5, 'F');
  pdf.setFillColor(orange);
  pdf.roundedRect(totalsLeft - 4, totalTop + 3.5, 1.4, 6, 0.7, 0.7, 'F');
  mono(7, '#c9d6e5', true);
  spaced(invoiceAmountLabel(item).toUpperCase(), totalsLeft, totalTop + 7.9, 0.4, 'left');
  mono(12.5, '#ffffff', true);
  pdf.text(invoiceCurrency(item, total), right - 4, totalTop + 8.6, { align: 'right' });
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
    mono(8, ink);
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
  pdf.save(invoiceFileName(item, client));
}

/** "Harbour Health - INV-2026-003.pdf": client first, then the document number. */
export function invoiceFileName(item: Pick<SalesDocument, 'number'>, client?: ClientRef) {
  const name = (client?.company?.trim() || client?.name?.trim() || '')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return name ? `${name} - ${item.number}.pdf` : `${item.number}.pdf`;
}

function InvoicePreview({
  item,
  client,
  project,
  onClose,
  onEdit,
  onShare,
}: {
  item: SalesDocument;
  client?: ClientRef;
  project: string;
  onClose: () => void;
  onShare?: () => void;
  onEdit?: () => void;
}) {
  const total = printedTotal(item);
  const lines = invoiceLines(item, project);
  const withUnits = hasQuantities(lines);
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
              <b>{formatDate(words.dueDate)}</b>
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
          <table className={withUnits ? 'inv-items has-units' : 'inv-items'}>
            <thead>
              <tr>
                <th>#</th>
                <th>Description</th>
                {withUnits && (
                  <>
                    <th>Qty</th>
                    <th>Unit price</th>
                  </>
                )}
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
                  {withUnits && (
                    <>
                      <td className="inv-unit">
                        {line.quantity ? quantityText(line.quantity) : ''}
                      </td>
                      <td className="inv-unit">
                        {line.quantity ? invoiceCurrency(item, line.unitPrice ?? 0) : ''}
                      </td>
                    </>
                  )}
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
          {onShare && (
            <button className="button button-outline" onClick={onShare}>
              <Share2 size={15} /> Share
            </button>
          )}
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
  clients,
  billsDue,
  monthlyBills,
  rates,
  formOpen,
  setFormOpen,
  onChange,
  onDocumentsChange,
  goldLoans,
  savingsDeposits,
  goldPlan,
  onGoldLoansChange,
  onSavingsDepositsChange,
  onGoldPlanChange,
  personLoans,
  onPersonLoansChange,
}: {
  items: Payment[];
  documents: SalesDocument[];
  projects: ProjectRef[];
  operatingExpenses: OperatingExpense[];
  clients: ClientRef[];
  billsDue: UpcomingItem[];
  monthlyBills: number;
  rates: Record<string, number>;
  formOpen: boolean;
  setFormOpen: (v: boolean) => void;
  onChange: (v: Payment[]) => void;
  onDocumentsChange: (v: SalesDocument[]) => void;
  goldLoans: GoldLoanTicket[];
  savingsDeposits: SavingsDeposit[];
  goldPlan: GoldPlan;
  onGoldLoansChange: (v: GoldLoanTicket[]) => void;
  onSavingsDepositsChange: (v: SavingsDeposit[]) => void;
  onGoldPlanChange: (v: GoldPlan) => void;
  personLoans: PersonLoan[];
  onPersonLoansChange: (v: PersonLoan[]) => void;
}) {
  const [tab, setTab] = useState<FinanceTab>('overview');
  const goldBoard = useRef<GoldLoanBoardHandle>(null);
  const peopleBoard = useRef<PeopleMoneyBoardHandle>(null);
  function pickAdd(kind: AddKind) {
    if (kind === 'transaction') {
      setTab('cash');
      setFormOpen(true);
    } else if (kind === 'person') {
      setTab('people');
      peopleBoard.current?.add();
    } else {
      setTab('loans');
      if (kind === 'ticket') goldBoard.current?.addTicket();
      else goldBoard.current?.addDeposit();
    }
  }
  const [draft, setDraft] = useState({
    type: 'Income' as Payment['type'],
    category: 'Project',
    note: '',
    amount: '',
    currency: 'LKR',
    date: today(),
    status: 'Paid' as Payment['status'],
  });
  // An invoice marked Paid by hand keeps its saved status, so read the status the page shows.
  const invoices = useMemo(
    () =>
      documents.map((item) =>
        item.kind === 'Invoice'
          ? { ...item, status: resolveInvoiceStatus(item, today(), paidForInvoice(item.id, items)) }
          : item,
      ),
    [documents, items],
  );
  const automaticRows = useMemo<Payment[]>(
    () => [
      ...invoices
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
          // What the client paid on this invoice: after discount and any advance taken off.
          amount: documentTotal(item),
          currency: item.currency,
          exchangeRate: item.exchangeRate,
          date: item.paidDate || item.issueDate,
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
      // Only work cost already paid is money out; what is still owed shows under "To pay".
      // Each supplier line is its own entry, dated the day it was paid.
      ...supplierMoney(projects, today()).flatMap((line) =>
        paidParts(line).map((part) => ({
          id: `work-${part.id}`,
          type: 'Expense' as const,
          // Paying for a project's work comes out of the project value, so it is a project
          // cost, not a running expense.
          category: PROJECT_COST_CATEGORY,
          note:
            line.kind === 'Team'
              ? line.project
              : `${line.supplier} · ${line.item} · ${line.project}`,
          // Work cost is stored in the project's own currency.
          amount: part.amount,
          currency: line.currency,
          exchangeRate: line.exchangeRate,
          date: part.date,
          status: 'Paid' as const,
        })),
      ),
      // Client money recorded on projects (advances, or the whole value once marked Paid).
      ...(() => {
        const invoiceMoney = invoiceMoneyByProject(invoices, items);
        return projects.flatMap((project) =>
          projectReceipts(project, invoiceMoney.get(project.id), today()).map((receipt) => ({
            id: `project-${receipt.id}`,
            type: 'Income' as const,
            category: CLIENT_PAYMENT_CATEGORY,
            note: `${project.project} · ${receipt.note}`,
            amount: receipt.amount,
            currency: project.currency,
            exchangeRate: project.exchangeRate,
            date: receipt.date,
            status: 'Paid' as const,
          })),
        );
      })(),
    ],
    [invoices, items, operatingExpenses, projects],
  );
  const ledgerRows = useMemo(
    () =>
      [
        ...items.map((item) => ({ ...item, manual: true })),
        ...automaticRows.map((item) => ({ ...item, manual: false })),
      ].toSorted((left, right) => right.date.localeCompare(left.date)),
    [automaticRows, items],
  );
  const clientNames = new Map(clients.map((client) => [client.id, clientLabel(client)]));
  const financeEntries: FinanceEntry[] = ledgerRows.map((item) => ({
    id: item.id,
    type: item.type,
    category: item.category,
    note: item.note,
    amount: item.amount,
    currency: item.currency,
    value: lkr(item.amount, item.exchangeRate),
    date: item.date,
    status: item.status,
    source: item.manual
      ? 'manual'
      : item.id.startsWith('invoice-')
        ? 'invoice'
        : item.id.startsWith('work-')
          ? 'work'
          : item.id.startsWith('project-')
            ? 'project'
            : 'expense',
  }));
  const toCollect: UpcomingItem[] = [
    ...invoices
      .filter((item) => item.kind === 'Invoice' && item.status !== 'Paid')
      .map((item) => ({
        id: `collect-${item.id}`,
        label: clientNames.get(item.clientId) ?? item.number,
        detail: item.number,
        value: lkr(
          Math.max(0, documentTotal(item) - paidForInvoice(item.id, items)),
          item.exchangeRate,
        ),
        date: item.dueDate,
      }))
      .filter((item) => item.value > 0),
    ...items
      .filter((item) => item.type === 'Income' && item.status === 'Pending')
      .map((item) => ({
        id: `collect-${item.id}`,
        label: item.note,
        detail: item.category,
        value: lkr(item.amount, item.exchangeRate),
        date: item.date,
      })),
  ];
  const toPay: UpcomingItem[] = [
    ...billsDue,
    ...supplierMoney(projects, today())
      .filter((line) => line.due > 0)
      .map((line) => ({
        id: `pay-work-${line.id}`,
        label: line.kind === 'Team' ? line.project : line.supplier,
        detail:
          line.kind === 'Team'
            ? 'Team or freelancer still to pay'
            : `${line.item} · ${line.project}`,
        value: lkr(line.due, line.exchangeRate),
      })),
    ...items
      .filter((item) => item.type === 'Expense' && item.status === 'Pending')
      .map((item) => ({
        id: `pay-${item.id}`,
        label: item.note,
        detail: item.category,
        value: lkr(item.amount, item.exchangeRate),
        date: item.date,
      })),
  ];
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
        subtitle="What you have, what you owe and what needs doing, in one place."
      >
        <FinanceAddMenu onPick={pickAdd} />
      </ModuleHeader>
      <FinanceTabs tab={tab} onTab={setTab} />
      <div hidden={tab !== 'overview'}>
        <FinanceOverview
          entries={financeEntries}
          toCollect={toCollect}
          toPay={toPay}
          tickets={goldLoans}
          deposits={savingsDeposits}
          plan={goldPlan}
          personLoans={personLoans}
          today={today()}
          onOpen={setTab}
        />
      </div>
      <div hidden={tab !== 'cash'}>
        <FinanceBoard
          entries={financeEntries}
          today={today()}
          toCollect={toCollect}
          toPay={toPay}
          monthlyBills={monthlyBills}
          onAdd={() => setFormOpen(true)}
          onDelete={(id) => changePayments(items.filter((item) => item.id !== id))}
          onSetOpening={(value) =>
            changePayments([
              {
                id: 'opening-balance',
                type: 'Income',
                category: OPENING_BALANCE_CATEGORY,
                note: 'Starting bank and cash balance',
                amount: value,
                currency: 'LKR',
                exchangeRate: 1,
                date: items.find((item) => item.id === 'opening-balance')?.date ?? today(),
                status: 'Paid',
              },
              ...items.filter((item) => item.id !== 'opening-balance'),
            ])
          }
        />
      </div>
      <div hidden={tab !== 'loans'}>
        <GoldLoanBoard
          ref={goldBoard}
          tickets={goldLoans}
          deposits={savingsDeposits}
          plan={goldPlan}
          today={today()}
          onTicketsChange={onGoldLoansChange}
          onDepositsChange={onSavingsDepositsChange}
          onPlanChange={onGoldPlanChange}
        />
      </div>
      <div hidden={tab !== 'people'}>
        <PeopleMoneyBoard
          ref={peopleBoard}
          items={personLoans}
          today={today()}
          onChange={onPersonLoansChange}
        />
      </div>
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
  preview,
}: {
  items: TeamMember[];
  tasks: CalendarEvent[];
  search: string;
  setSearch: (v: string) => void;
  formOpen: boolean;
  setFormOpen: (v: boolean) => void;
  onChange: (v: TeamMember[]) => void;
  preview?: boolean;
}) {
  return (
    <>
      <ModuleHeader
        eyebrow="PEOPLE"
        title="Team"
        subtitle="Who is on the team, how busy they are and how to reach them."
        action="Add member"
        onAction={() => setFormOpen(true)}
      />
      <TeamBoard
        items={items}
        tasks={tasks}
        today={today()}
        search={search}
        setSearch={setSearch}
        formOpen={formOpen}
        setFormOpen={setFormOpen}
        onChange={onChange}
        preview={preview}
      />
    </>
  );
}

function SocialModule({
  social,
  team,
  formOpen,
  setFormOpen,
  onChange,
}: {
  social: SocialStore;
  team: TeamMember[];
  formOpen: boolean;
  setFormOpen: (v: boolean) => void;
  onChange: (v: SocialStore) => void;
}) {
  return (
    <>
      <ModuleHeader
        eyebrow="MARKETING"
        title="Social media"
        subtitle="Plan, write and track posts for our own pages."
        action="New post"
        onAction={() => setFormOpen(true)}
      />
      <SocialBoard
        social={social}
        team={team.filter((member) => member.status === 'Active')}
        today={today()}
        adding={formOpen}
        onAddClose={() => setFormOpen(false)}
        onChange={onChange}
      />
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
  return (
    <>
      <ModuleHeader
        eyebrow="ADMIN"
        title="Website care"
        subtitle="Uptime, plugin updates, SSL, domain and hosting renewals for every client site."
        action="Add website"
        onAction={() => setFormOpen(true)}
      />
      <WebsiteCareBoard
        items={items}
        formOpen={formOpen}
        setFormOpen={setFormOpen}
        onChange={onChange}
      />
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
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = items.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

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
        onReschedule={(ids, date) =>
          onChange(items.map((item) => (ids.includes(item.id) ? { ...item, date } : item)))
        }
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

const projectBarColors = ['#1766b3', '#0b766c', '#7447c2', '#b8431f', '#a3325f', '#8a5a10'];

function CalendarModule({
  items,
  documents,
  renewals,
  payments,
  projects,
  clients,
  moneySources,
  formOpen,
  setFormOpen,
  onChange,
}: {
  items: CalendarEvent[];
  moneySources: MoneySources;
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
  // Show the visible grid (with spill-over days) so chips near the edges stay correct.
  const gridStart = addDays(`${month}-01`, -7);
  const gridEnd = addDays(`${month}-01`, 42);
  const inGrid = (date?: string) => Boolean(date && date >= gridStart && date <= gridEnd);
  const inMonth = (date?: string) => Boolean(date && date.startsWith(month));

  const calendarItems: CalendarItem[] = [];
  projects.forEach((project, index) => {
    const start = project.createdAt?.slice(0, 10);
    const color = projectBarColors[index % projectBarColors.length];
    const subtitle = clientName.get(project.clientId) ?? '';
    const hasEnd = Boolean(project.endDate && (!start || project.endDate >= start));
    if (start && inGrid(start))
      calendarItems.push({
        id: `project-start-${project.id}`,
        date: start,
        kind: 'project',
        tone: 'start',
        title: `Start · ${project.project}`,
        label: project.project,
        subtitle: [subtitle, hasEnd ? `Deadline ${formatDate(project.endDate!)}` : '']
          .filter(Boolean)
          .join(' · '),
        color,
      });
    if (hasEnd && inGrid(project.endDate) && project.status !== 'Paid')
      calendarItems.push({
        id: `project-end-${project.id}`,
        date: project.endDate!,
        kind: 'project',
        tone: 'end',
        title: `Deadline · ${project.project}`,
        label: project.project,
        subtitle: [subtitle, start ? `Started ${formatDate(start)}` : '']
          .filter(Boolean)
          .join(' · '),
        color,
      });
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
      // Numbers share a long prefix (INV-2026-…), so the cell shows the client instead.
      label: clientName.get(document.clientId) || document.number,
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
  // Gold loan and deposit maturity, pay-back and monthly interest dates, apart from money received.
  for (const item of moneyReminders(moneySources, now)) {
    if (!inGrid(item.date)) continue;
    calendarItems.push({
      id: `money-${item.id}`,
      date: item.date,
      kind: 'money',
      tone: item.overdue ? 'overdue' : 'due',
      title: item.title,
      label: item.short,
      subtitle: item.detail,
      amount: formatCompactMoney(item.amount),
    });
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
  projects,
  clients,
  recurringInvoices,
}: {
  documents: SalesDocument[];
  payments: Payment[];
  operatingExpenses: OperatingExpense[];
  projects: ProjectRef[];
  clients: ClientRef[];
  recurringInvoices: RecurringInvoice[];
}) {
  const now = today();
  const projectClient = new Map(projects.map((project) => [project.id, project.clientId]));
  const documentClient = new Map(documents.map((item) => [item.id, item.clientId]));
  const money: ReportMoney[] = [
    ...payments
      .filter(
        (payment) =>
          payment.status === 'Paid' && (payment.type === 'Income' || payment.type === 'Expense'),
      )
      .filter((payment) => payment.category !== OPENING_BALANCE_CATEGORY)
      .map((payment) => ({
        date: payment.date,
        type: payment.type === 'Income' ? ('in' as const) : ('out' as const),
        amount: lkr(payment.amount, payment.exchangeRate),
        category: payment.category || (payment.type === 'Income' ? 'Income' : 'Other'),
        clientId:
          (payment.invoiceId && documentClient.get(payment.invoiceId)) ||
          (payment.projectId && projectClient.get(payment.projectId)) ||
          undefined,
      })),
    ...operatingExpenses.map((item) => ({
      date: item.date,
      type: 'out' as const,
      amount: lkr(item.amount, item.exchangeRate),
      category: item.category || 'Running costs',
    })),
    // Work paid out counts in the month it was paid (or the project's start for older records).
    ...supplierMoney(projects, now).flatMap((line) =>
      paidParts(line).map((part) => ({
        date: part.date,
        type: 'out' as const,
        amount: lkr(part.amount, line.exchangeRate),
        category: line.kind === 'Team' ? 'Team & freelancers' : 'Suppliers',
        clientId: line.clientId,
      })),
    ),
  ];
  const invoices: ReportInvoice[] = documents
    .filter((item) => item.kind === 'Invoice')
    .map((item) => ({
      id: item.id,
      number: item.number,
      clientId: item.clientId,
      issueDate: item.issueDate,
      dueDate: invoiceDueDate(item),
      total: lkr(documentTotal(item), item.exchangeRate),
      // An invoice marked Paid without payments recorded counts as fully paid.
      paid: lkr(
        resolveInvoiceStatus(item, now, paidForInvoice(item.id, payments)) === 'Paid'
          ? Math.max(documentTotal(item), paidForInvoice(item.id, payments))
          : paidForInvoice(item.id, payments),
        item.exchangeRate,
      ),
    }));
  const quotes: ReportQuote[] = documents
    .filter((item) => item.kind === 'Quotation')
    .map((item) => ({
      clientId: item.clientId,
      issueDate: item.issueDate,
      status: item.status,
      total: lkr(item.amount, item.exchangeRate),
    }));
  const horizon = addDays(now, 92);
  const expected: ReportExpected[] = [
    ...invoices
      .filter((item) => item.total - item.paid > 0.5)
      .map((item) => ({
        date: item.dueDate,
        amount: item.total - item.paid,
        source: 'invoice' as const,
      })),
    ...recurringInvoices
      .filter((item) => item.active)
      .flatMap((item) => {
        const runs: ReportExpected[] = [];
        let date = item.nextRun;
        for (let guard = 0; date <= horizon && guard < 30; guard += 1) {
          runs.push({ date, amount: lkr(item.amount, item.exchangeRate), source: 'recurring' });
          date = advanceRecurringDate(date, item.frequency);
        }
        return runs;
      }),
  ];
  return (
    <>
      <ModuleHeader
        eyebrow="INSIGHTS"
        title="Reports"
        subtitle="How the business is doing: money, clients and what is still to come."
      />
      <ReportsBoard
        today={now}
        money={money}
        invoices={invoices}
        quotes={quotes}
        projects={projects.map((project) => ({
          clientId: project.clientId,
          value: lkr(projectValueAfterDiscount(project), project.exchangeRate),
          cost: lkr(project.workDue + project.workPaid, project.exchangeRate),
        }))}
        clients={clients.map((client) => ({ id: client.id, label: clientLabel(client) }))}
        expected={expected}
        commission={projects.flatMap((project) =>
          outsideLines(project.costs)
            .filter((line) => line.charged)
            .map((line) => ({
              date: project.createdAt?.slice(0, 10) || now,
              supplier: line.supplier || 'Not named',
              kind: line.kind,
              charged: lkr(line.charged ?? 0, project.exchangeRate),
              cost: lkr(line.cost, project.exchangeRate),
            })),
        )}
      />
    </>
  );
}
