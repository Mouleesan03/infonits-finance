/**
 * A priced item on a project, e.g. "Photo frame print 12x18 · 9 × LKR 500". When a person,
 * printer or company does it for you, the line also says who and what you pay them; the gap
 * is your commission. A line with no supplier and no cost is your own work.
 */
/** Worker: someone from your own team, paid for this job. */
export type SupplierKind = 'Person' | 'Worker' | 'Printer' | 'Company';
export const supplierKinds: SupplierKind[] = ['Person', 'Worker', 'Printer', 'Company'];

/** One dated amount: an advance from the client, or a payment to a worker or supplier. */
export type MoneyEntry = { id: string; date: string; amount: number; note?: string };

const isDay = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** Cleans dated amounts read from storage, oldest first; drops empty ones. */
export function cleanEntries(value: unknown): MoneyEntry[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const entries = value
    .map((raw, index) => {
      const entry = (raw ?? {}) as Partial<MoneyEntry>;
      const amount = Number(entry.amount);
      return {
        id: typeof entry.id === 'string' && entry.id ? entry.id : `entry-${index}`,
        date: isDay(entry.date) ? entry.date : '',
        amount: Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0,
        ...(typeof entry.note === 'string' && entry.note.trim() ? { note: entry.note.trim() } : {}),
      };
    })
    .filter((entry) => entry.amount > 0 && entry.date)
    .toSorted((left, right) => left.date.localeCompare(right.date));
  return entries.length ? entries : undefined;
}

/** Sum of dated amounts. */
export const entriesTotal = (entries: MoneyEntry[] | undefined) =>
  Math.round((entries ?? []).reduce((sum, entry) => sum + entry.amount, 0) * 100) / 100;

export type ProjectCost = {
  id: string;
  /** What was done, e.g. "Business card printing". */
  item: string;
  /** Who does it, e.g. "ABC Printers". */
  supplier: string;
  kind: SupplierKind;
  /** How many, e.g. 3 prints. Missing means 1. Prices below are totals for all of them. */
  qty?: number;
  /** What you pay them, in the project's currency. */
  cost: number;
  /** Paid to them so far, in the project's currency. */
  paid: number;
  /** Optional: what you charge the client for this line, in the project's currency. */
  charged?: number;
  /** Day of the latest payment to them (YYYY-MM-DD), so it lands in the right month. */
  paidOn?: string;
  /** Each payment to them with its day. When present, `paid` is their total. */
  payments?: MoneyEntry[];
};

const money = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number * 100) / 100 : 0;
};

/** Cleans cost lines read from storage; drops lines with neither a name nor an amount. */
export function cleanCosts(value: unknown): ProjectCost[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const lines = value
    .map((raw, index) => {
      const line = (raw ?? {}) as Partial<ProjectCost>;
      const kind = supplierKinds.includes(line.kind as SupplierKind)
        ? (line.kind as SupplierKind)
        : 'Company';
      const cost = money(line.cost);
      const charged = money(line.charged);
      const qty = money(line.qty);
      const payments = cleanEntries(line.payments);
      const paidTotal = payments ? entriesTotal(payments) : money(line.paid);
      const lastPaid = payments?.at(-1)?.date;
      return {
        id: typeof line.id === 'string' && line.id ? line.id : `cost-${index}`,
        item: typeof line.item === 'string' ? line.item.trim() : '',
        supplier: typeof line.supplier === 'string' ? line.supplier.trim() : '',
        kind,
        ...(qty && qty !== 1 ? { qty } : {}),
        cost,
        paid: Math.min(cost, paidTotal),
        ...(charged ? { charged } : {}),
        ...(lastPaid ? { paidOn: lastPaid } : isDay(line.paidOn) ? { paidOn: line.paidOn } : {}),
        ...(payments ? { payments } : {}),
      };
    })
    .filter((line) => line.item || line.supplier || line.cost || line.charged);
  return lines.length ? lines : undefined;
}

/** True when someone else does this line for you, so it has a supplier or a cost. */
export function isOutsideWork(line: Pick<ProjectCost, 'supplier' | 'cost'>) {
  return Boolean(line.supplier) || line.cost > 0;
}

/** The lines someone else does for you. */
export function outsideLines(costs: ProjectCost[] | undefined) {
  return (costs ?? []).filter(isOutsideWork);
}

/** Price of one unit from a line's total, to two decimals. */
export function perUnit(total: number, qty: number | undefined) {
  const count = qty && qty > 0 ? qty : 1;
  return Math.round((total / count) * 100) / 100;
}

/**
 * Invoice rows for the outside work the client pays for: one per line with a client
 * price, showing quantity and the client's unit price. Supplier costs never appear here.
 */
export function chargedInvoiceRows(costs: ProjectCost[] | undefined) {
  return (costs ?? [])
    .filter((line) => (line.charged ?? 0) > 0)
    .map((line) => ({
      id: line.id,
      title: line.item || 'Outside work',
      quantity: line.qty && line.qty > 0 ? line.qty : 1,
      unitPrice: perUnit(line.charged ?? 0, line.qty),
      amount: line.charged ?? 0,
    }));
}

/** Totals for one project's lines, in the project's currency. */
export function costTotals(costs: ProjectCost[] | undefined) {
  let cost = 0;
  let paid = 0;
  let charged = 0;
  let commission = 0;
  for (const line of outsideLines(costs)) {
    cost += line.cost;
    paid += Math.min(line.cost, line.paid);
    if (line.charged) {
      charged += line.charged;
      commission += line.charged - line.cost;
    }
  }
  return { cost, paid, due: Math.max(0, cost - paid), charged, commission };
}

type ProjectLike = {
  id: string;
  project: string;
  phase?: string;
  clientId: string;
  currency: string;
  exchangeRate: number;
  value: number;
  discount?: number;
  createdAt?: string;
  costs?: ProjectCost[];
};

export type SupplierJob = {
  projectId: string;
  project: string;
  clientId: string;
  date: string;
  item: string;
  currency: string;
  /** How many were ordered; 1 when not counted. */
  qty: number;
  /** All in LKR. */
  cost: number;
  paid: number;
  due: number;
  charged?: number;
  commission?: number;
};

export type SupplierSummary = {
  key: string;
  name: string;
  kind: SupplierKind;
  jobs: SupplierJob[];
  /** All in LKR. */
  cost: number;
  paid: number;
  due: number;
  charged: number;
  commission: number;
};

/** Groups every cost line by supplier, in LKR, biggest balance first. */
export function supplierSummaries(projects: ProjectLike[]): SupplierSummary[] {
  const byKey = new Map<string, SupplierSummary>();
  for (const project of projects) {
    const rate = project.exchangeRate || 1;
    for (const line of outsideLines(project.costs)) {
      const name = line.supplier || 'Not named';
      const key = name.toLowerCase();
      const entry =
        byKey.get(key) ??
        ({
          key,
          name,
          kind: line.kind,
          jobs: [],
          cost: 0,
          paid: 0,
          due: 0,
          charged: 0,
          commission: 0,
        } satisfies SupplierSummary);
      const cost = line.cost * rate;
      const paid = Math.min(line.cost, line.paid) * rate;
      const charged = line.charged ? line.charged * rate : undefined;
      entry.jobs.push({
        projectId: project.id,
        project: project.phase ? `${project.project} · ${project.phase}` : project.project,
        clientId: project.clientId,
        date: project.createdAt ?? '',
        item: line.item,
        currency: project.currency,
        qty: line.qty && line.qty > 0 ? line.qty : 1,
        cost,
        paid,
        due: Math.max(0, cost - paid),
        charged,
        commission: charged === undefined ? undefined : charged - cost,
      });
      entry.cost += cost;
      entry.paid += paid;
      entry.due += Math.max(0, cost - paid);
      if (charged !== undefined) {
        entry.charged += charged;
        entry.commission += charged - cost;
      }
      byKey.set(key, entry);
    }
  }
  return [...byKey.values()]
    .map((entry) => ({
      ...entry,
      jobs: entry.jobs.toSorted((a, b) => b.date.localeCompare(a.date)),
    }))
    .toSorted((a, b) => b.due - a.due || b.cost - a.cost || a.name.localeCompare(b.name));
}

export type KnownSupplier = {
  name: string;
  /** The kind last used for them. */
  kind: SupplierKind;
  /** Orders (cost lines) ever given to them. */
  orders: number;
  /** Orders in the given month, and what they cost, in LKR. */
  monthOrders: number;
  monthCost: number;
  /** Still to pay them across all projects, in LKR. */
  due: number;
};

/**
 * Suppliers already used, for picking while typing, with how much work they got.
 * `month` is YYYY-MM; orders count in the month their project starts.
 */
export function knownSuppliers(
  projects: (Pick<ProjectLike, 'costs'> & { createdAt?: string; exchangeRate?: number })[],
  month = '',
): KnownSupplier[] {
  const byKey = new Map<string, KnownSupplier>();
  for (const project of projects) {
    const rate = project.exchangeRate || 1;
    const inMonth = Boolean(month) && project.createdAt?.slice(0, 7) === month;
    for (const line of outsideLines(project.costs)) {
      if (!line.supplier) continue;
      const key = line.supplier.toLowerCase();
      const entry = byKey.get(key) ?? {
        name: line.supplier,
        kind: line.kind,
        orders: 0,
        monthOrders: 0,
        monthCost: 0,
        due: 0,
      };
      entry.kind = line.kind;
      entry.orders += 1;
      entry.due += Math.max(0, line.cost - line.paid) * rate;
      if (inMonth) {
        entry.monthOrders += 1;
        entry.monthCost += line.cost * rate;
      }
      byKey.set(key, entry);
    }
  }
  return [...byKey.values()].toSorted(
    (a, b) => b.monthOrders - a.monthOrders || b.orders - a.orders || a.name.localeCompare(b.name),
  );
}

/**
 * Adds team members as workers that can be picked for a job, after the suppliers
 * already used. A team member already used keeps their figures.
 */
export function withTeamWorkers(suppliers: KnownSupplier[], names: string[]): KnownSupplier[] {
  const known = new Set(suppliers.map((supplier) => supplier.name.toLowerCase()));
  const extra = [...new Set(names.map((name) => name.trim()).filter(Boolean))]
    .filter((name) => !known.has(name.toLowerCase()))
    .map((name) => ({
      name,
      kind: 'Worker' as const,
      orders: 0,
      monthOrders: 0,
      monthCost: 0,
      due: 0,
    }));
  return [...suppliers, ...extra];
}

/** One supplier's orders grouped by month (YYYY-MM), newest first, in LKR. */
export function supplierMonths(jobs: SupplierJob[]) {
  const byMonth = new Map<
    string,
    { month: string; orders: number; qty: number; cost: number; paid: number; due: number }
  >();
  for (const job of jobs) {
    const month = job.date.slice(0, 7) || 'Undated';
    const entry = byMonth.get(month) ?? { month, orders: 0, qty: 0, cost: 0, paid: 0, due: 0 };
    entry.orders += 1;
    entry.qty += job.qty;
    entry.cost += job.cost;
    entry.paid += job.paid;
    entry.due += job.due;
    byMonth.set(month, entry);
  }
  return [...byMonth.values()].toSorted((a, b) => b.month.localeCompare(a.month));
}

/**
 * Money going out to suppliers, one entry per cost line. Projects with no lines but a
 * work cost typed as a single figure count as one entry for "Team or freelancer".
 * Amounts stay in the project's currency; multiply by exchangeRate for LKR.
 */
export type SupplierMoney = {
  id: string;
  projectId: string;
  project: string;
  clientId: string;
  supplier: string;
  kind: SupplierKind | 'Team';
  item: string;
  currency: string;
  exchangeRate: number;
  paid: number;
  due: number;
  charged?: number;
  /** When the paid part went out: the line's payment day, else the project's start. */
  paidOn: string;
  /** Each payment with its day, when they were recorded one by one. */
  payments?: MoneyEntry[];
};

/** The paid part of a supplier line split by the day each payment went out. */
export function paidParts(
  line: SupplierMoney,
): Array<{ id: string; date: string; amount: number }> {
  if (line.payments?.length)
    return line.payments.map((entry) => ({
      id: `${line.id}-${entry.id}`,
      date: entry.date,
      amount: entry.amount,
    }));
  return line.paid > 0 ? [{ id: line.id, date: line.paidOn, amount: line.paid }] : [];
}

type WorkLike = Pick<
  ProjectLike,
  'id' | 'project' | 'clientId' | 'currency' | 'exchangeRate' | 'createdAt' | 'costs'
> & {
  workDue: number;
  workPaid: number;
};

export function supplierMoney(projects: WorkLike[], today: string): SupplierMoney[] {
  return projects.flatMap((project): SupplierMoney[] => {
    const start = project.createdAt?.slice(0, 10) || today;
    const base = {
      projectId: project.id,
      project: project.project,
      clientId: project.clientId,
      currency: project.currency,
      exchangeRate: project.exchangeRate || 1,
    };
    const outside = outsideLines(project.costs);
    if (outside.length)
      return outside.map((line) => ({
        ...base,
        id: `${project.id}-${line.id}`,
        supplier: line.supplier || 'Not named',
        kind: line.kind,
        item: line.item,
        paid: Math.min(line.cost, line.paid),
        due: Math.max(0, line.cost - line.paid),
        charged: line.charged,
        paidOn: line.paidOn || start,
        ...(line.payments?.length ? { payments: line.payments } : {}),
      }));
    if (!(project.workPaid > 0) && !(project.workDue > 0)) return [];
    return [
      {
        ...base,
        id: `${project.id}-work`,
        supplier: 'Team or freelancer',
        kind: 'Team' as const,
        item: 'Project work',
        paid: Math.max(0, project.workPaid || 0),
        due: Math.max(0, project.workDue || 0),
        paidOn: start,
      },
    ];
  });
}
