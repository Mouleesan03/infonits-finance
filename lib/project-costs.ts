/**
 * Outside work on a project: printing, design, hosting or any job a person, printer or
 * company does for you. Each line says who does it, what you charge the client for it
 * (optional) and what you pay them. The gap is your commission on that line.
 */
export type SupplierKind = 'Person' | 'Printer' | 'Company';
export const supplierKinds: SupplierKind[] = ['Person', 'Printer', 'Company'];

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
      return {
        id: typeof line.id === 'string' && line.id ? line.id : `cost-${index}`,
        item: typeof line.item === 'string' ? line.item.trim() : '',
        supplier: typeof line.supplier === 'string' ? line.supplier.trim() : '',
        kind,
        ...(qty && qty !== 1 ? { qty } : {}),
        cost,
        paid: Math.min(cost, money(line.paid)),
        ...(charged ? { charged } : {}),
        ...(typeof line.paidOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(line.paidOn)
          ? { paidOn: line.paidOn }
          : {}),
      };
    })
    .filter((line) => line.item || line.supplier || line.cost);
  return lines.length ? lines : undefined;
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
  for (const line of costs ?? []) {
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
    for (const line of project.costs ?? []) {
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

/** Names already used, for suggestions while typing, with the kind last used for each. */
export function knownSuppliers(projects: Pick<ProjectLike, 'costs'>[]) {
  const names = new Map<string, { name: string; kind: SupplierKind }>();
  for (const project of projects)
    for (const line of project.costs ?? [])
      if (line.supplier)
        names.set(line.supplier.toLowerCase(), { name: line.supplier, kind: line.kind });
  return [...names.values()].toSorted((a, b) => a.name.localeCompare(b.name));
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
};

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
    if (project.costs?.length)
      return project.costs.map((line) => ({
        ...base,
        id: `${project.id}-${line.id}`,
        supplier: line.supplier || 'Not named',
        kind: line.kind,
        item: line.item,
        paid: Math.min(line.cost, line.paid),
        due: Math.max(0, line.cost - line.paid),
        charged: line.charged,
        paidOn: line.paidOn || start,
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
