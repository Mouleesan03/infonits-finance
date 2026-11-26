type ProjectAmounts = {
  value: number;
  discount?: number;
  exchangeRate: number;
  advance: number;
  workDue: number;
  workPaid: number;
  receivedLkr?: number;
};

export function projectValueAfterDiscount(project: Pick<ProjectAmounts, 'value' | 'discount'>) {
  return Math.max(0, project.value - (project.discount ?? 0));
}

export function projectBalance(project: ProjectAmounts) {
  const rate = project.exchangeRate || 1;
  const receivedLkr = project.receivedLkr ?? project.advance * rate;
  const balanceLkr =
    (projectValueAfterDiscount(project) - project.workDue - project.workPaid) * rate - receivedLkr;
  return { original: balanceLkr / rate, lkr: balanceLkr };
}
