type ProjectAmounts = {
  value: number;
  discount?: number;
  exchangeRate: number;
  advance: number;
  workDue: number;
  workPaid: number;
  receivedLkr?: number;
};

export type ProjectPaymentStatus = 'Waiting' | 'Partial' | 'Paid' | 'Overdue';

export function resolveProjectPaymentStatus(
  saved: ProjectPaymentStatus,
  manual: ProjectPaymentStatus | undefined,
  receivedLkr: number,
  valueLkr: number,
): ProjectPaymentStatus {
  if (manual) return manual;
  if (receivedLkr >= valueLkr && valueLkr > 0) return 'Paid';
  return receivedLkr > 0 ? 'Partial' : saved;
}

export function projectValueAfterDiscount(project: Pick<ProjectAmounts, 'value' | 'discount'>) {
  return Math.max(0, project.value - (project.discount ?? 0));
}

export function projectCompletionMonth(
  project: {
    recurring: boolean;
    status: ProjectPaymentStatus;
    startMonth: string;
    completedMonth?: string;
  },
  lastReceiptMonth?: string,
) {
  if (project.recurring || project.status !== 'Paid') return undefined;
  return (
    project.completedMonth ??
    (lastReceiptMonth && lastReceiptMonth > project.startMonth
      ? lastReceiptMonth
      : project.startMonth)
  );
}

export function projectBalance(project: ProjectAmounts) {
  const rate = project.exchangeRate || 1;
  const receivedLkr = project.receivedLkr ?? project.advance * rate;
  const balanceLkr =
    (projectValueAfterDiscount(project) - project.workDue - project.workPaid) * rate - receivedLkr;
  return { original: balanceLkr / rate, lkr: balanceLkr };
}

/** What the client still owes: value after discount minus what has been received. */
export function projectToCollect(project: ProjectAmounts) {
  const rate = project.exchangeRate || 1;
  const receivedLkr = project.receivedLkr ?? project.advance * rate;
  const toCollectLkr = Math.max(0, projectValueAfterDiscount(project) * rate - receivedLkr);
  return { original: toCollectLkr / rate, lkr: toCollectLkr };
}

export function summarizeProjectAmounts(projects: readonly ProjectAmounts[]) {
  const totals = {
    value: 0,
    valueAfterDiscount: 0,
    received: 0,
    work: 0,
    balance: 0,
    toCollect: 0,
  };
  for (const project of projects) {
    const rate = project.exchangeRate || 1;
    totals.value += project.value * rate;
    totals.valueAfterDiscount += projectValueAfterDiscount(project) * rate;
    totals.received += project.receivedLkr ?? project.advance * rate;
    totals.work += (project.workDue + project.workPaid) * rate;
    totals.balance += projectBalance(project).lkr;
    totals.toCollect += projectToCollect(project).lkr;
  }
  return totals;
}
