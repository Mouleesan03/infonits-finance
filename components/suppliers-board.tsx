'use client';

import { useMemo, useState } from 'react';
import {
  Building2,
  ChevronDown,
  HandCoins,
  Printer,
  Search,
  Truck,
  UserRound,
  Wallet,
} from 'lucide-react';
import { formatCompactMoney, formatDate, formatMoney } from '@/lib/format';
import {
  supplierKinds,
  supplierSummaries,
  type ProjectCost,
  type SupplierKind,
} from '@/lib/project-costs';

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

const kindLabels = { All: 'All', Person: 'People', Printer: 'Printers', Company: 'Companies' };

const kindIcon: Record<SupplierKind, typeof Printer> = {
  Person: UserRound,
  Printer,
  Company: Building2,
};

/** Everyone you pay for outside work, what you owe them and the commission you make. */
export function SuppliersBoard({
  projects,
  clients,
  onOpenProject,
}: {
  projects: ProjectLike[];
  clients: { id: string; name: string; company: string }[];
  onOpenProject: (id: string) => void;
}) {
  const [kind, setKind] = useState<'All' | SupplierKind>('All');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const all = useMemo(() => supplierSummaries(projects), [projects]);
  const clientName = (id: string) => {
    const client = clients.find((item) => item.id === id);
    return client ? client.company.trim() || client.name : '';
  };

  const needle = query.trim().toLowerCase();
  const shown = all.filter(
    (supplier) =>
      (kind === 'All' || supplier.kind === kind) &&
      (!needle ||
        supplier.name.toLowerCase().includes(needle) ||
        supplier.jobs.some(
          (job) =>
            job.project.toLowerCase().includes(needle) || job.item.toLowerCase().includes(needle),
        )),
  );
  const totals = all.reduce(
    (sum, supplier) => ({
      cost: sum.cost + supplier.cost,
      due: sum.due + supplier.due,
      commission: sum.commission + supplier.commission,
      charged: sum.charged + supplier.charged,
    }),
    { cost: 0, due: 0, commission: 0, charged: 0 },
  );
  const owing = all.filter((supplier) => supplier.due > 0).length;
  const jobCount = all.reduce((sum, supplier) => sum + supplier.jobs.length, 0);

  return (
    <div className="sup-board">
      <header className="sup-head">
        <div>
          <span>WORK</span>
          <h1>Suppliers &amp; commission</h1>
          <p>
            Printers, people and companies you pay for outside work. Add them on a project under
            &quot;Outside work &amp; commission&quot;.
          </p>
        </div>
      </header>

      <section className="sup-kpis" aria-label="Supplier totals">
        <article>
          <span className="sup-kpi-icon">
            <HandCoins size={17} />
          </span>
          <small>Commission earned</small>
          <strong className={totals.commission < 0 ? 'is-bad' : 'is-good'}>
            {formatCompactMoney(totals.commission)}
          </strong>
          <p>
            {totals.charged > 0
              ? `${Math.round((totals.commission / totals.charged) * 100)}% of ${formatCompactMoney(totals.charged)} charged`
              : 'Add "Client pays" on a line to see it'}
          </p>
        </article>
        <article>
          <span className="sup-kpi-icon is-warn">
            <Wallet size={17} />
          </span>
          <small>Still to pay suppliers</small>
          <strong className={totals.due > 0 ? 'is-warn' : ''}>
            {formatCompactMoney(totals.due)}
          </strong>
          <p>{owing ? `${owing} supplier${owing === 1 ? '' : 's'} waiting` : 'Everyone is paid'}</p>
        </article>
        <article>
          <span className="sup-kpi-icon is-muted">
            <Truck size={17} />
          </span>
          <small>Outside work cost</small>
          <strong>{formatCompactMoney(totals.cost)}</strong>
          <p>
            {all.length} supplier{all.length === 1 ? '' : 's'} · {jobCount} job
            {jobCount === 1 ? '' : 's'}
          </p>
        </article>
      </section>

      <section className="sup-panel">
        <div className="sup-toolbar">
          <div className="sup-kinds" role="group" aria-label="Filter by type">
            {(['All', ...supplierKinds] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={kind === option}
                className={kind === option ? 'active' : ''}
                onClick={() => setKind(option)}
              >
                {kindLabels[option]}
              </button>
            ))}
          </div>
          <label className="sup-search">
            <Search size={15} aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search suppliers or jobs"
              aria-label="Search suppliers or jobs"
            />
          </label>
        </div>

        {shown.length === 0 ? (
          <div className="sup-empty">
            <span aria-hidden="true">
              <Truck size={22} />
            </span>
            <strong>{all.length ? 'No suppliers match' : 'No outside work yet'}</strong>
            <p>
              {all.length
                ? 'Clear the search or filter to see everyone.'
                : 'Open a project, and under "Outside work & commission" add who does the printing or other work, what the client pays and what you pay them.'}
            </p>
          </div>
        ) : (
          <ul className="sup-list">
            {shown.map((supplier) => {
              const Icon = kindIcon[supplier.kind];
              const expanded = open === supplier.key;
              return (
                <li key={supplier.key} className={expanded ? 'is-open' : ''}>
                  <button
                    type="button"
                    className="sup-row"
                    aria-expanded={expanded}
                    onClick={() => setOpen(expanded ? null : supplier.key)}
                  >
                    <span className={`sup-avatar is-${supplier.kind.toLowerCase()}`}>
                      <Icon size={17} aria-hidden="true" />
                    </span>
                    <span className="sup-name">
                      <b>{supplier.name}</b>
                      <small>
                        {supplier.kind} · {supplier.jobs.length} job
                        {supplier.jobs.length === 1 ? '' : 's'}
                      </small>
                    </span>
                    <span className="sup-figure">
                      <small>Cost</small>
                      <b title={formatMoney(supplier.cost)}>{formatCompactMoney(supplier.cost)}</b>
                    </span>
                    <span className="sup-figure">
                      <small>To pay</small>
                      <b
                        className={supplier.due > 0 ? 'is-warn' : 'is-muted'}
                        title={formatMoney(supplier.due)}
                      >
                        {supplier.due > 0 ? formatCompactMoney(supplier.due) : 'Paid'}
                      </b>
                    </span>
                    <span className="sup-figure">
                      <small>Commission</small>
                      <b
                        className={
                          supplier.charged
                            ? supplier.commission < 0
                              ? 'is-bad'
                              : 'is-good'
                            : 'is-muted'
                        }
                        title={supplier.charged ? formatMoney(supplier.commission) : undefined}
                      >
                        {supplier.charged ? formatCompactMoney(supplier.commission) : '—'}
                      </b>
                    </span>
                    <ChevronDown size={16} className="sup-chevron" aria-hidden="true" />
                  </button>
                  {expanded && (
                    <div className="sup-jobs">
                      <table>
                        <thead>
                          <tr>
                            <th>Job</th>
                            <th>Client pays</th>
                            <th>You pay</th>
                            <th>Commission</th>
                            <th>To pay</th>
                          </tr>
                        </thead>
                        <tbody>
                          {supplier.jobs.map((job, index) => (
                            <tr key={`${job.projectId}-${index}`}>
                              <td>
                                <button type="button" onClick={() => onOpenProject(job.projectId)}>
                                  <b>{job.item}</b>
                                  <small>
                                    {[job.project, clientName(job.clientId), formatDate(job.date)]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </small>
                                </button>
                              </td>
                              <td data-label="Client pays">
                                {job.charged === undefined ? '—' : formatMoney(job.charged)}
                              </td>
                              <td data-label="You pay">{formatMoney(job.cost)}</td>
                              <td
                                data-label="Commission"
                                className={
                                  job.commission === undefined
                                    ? ''
                                    : job.commission < 0
                                      ? 'is-bad'
                                      : 'is-good'
                                }
                              >
                                {job.commission === undefined ? '—' : formatMoney(job.commission)}
                              </td>
                              <td data-label="To pay" className={job.due > 0 ? 'is-warn' : ''}>
                                {job.due > 0 ? formatMoney(job.due) : 'Paid'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
