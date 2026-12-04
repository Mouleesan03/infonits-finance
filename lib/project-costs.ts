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
  /** What you pay them, in the project's currency. */
  cost: number;
  /** Paid to them so far, in the project's currency. */
  paid: number;
  /** Optional: what you charge the client for this line, in the project's currency. */
  charged?: number;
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
      return {
        id: typeof line.id === 'string' && line.id ? line.id : `cost-${index}`,
        item: typeof line.item === 'string' ? line.item.trim() : '',
        supplier: typeof line.supplier === 'string' ? line.supplier.trim() : '',
        kind,
        cost,
        paid: Math.min(cost, money(line.paid)),
        ...(charged ? { charged } : {}),
      };
    })
    .filter((line) => line.item || line.supplier || line.cost);
  return lines.length ? lines : undefined;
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
  discount: number;
  createdAt: string;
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
        date: project.createdAt,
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
