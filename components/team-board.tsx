'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CalendarClock,
  Check,
  CircleCheck,
  IdCard,
  ListTodo,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Power,
  Search,
  Trash2,
  UserRound,
  UsersRound,
} from 'lucide-react';
import { FormModal } from './ui/form-modal';
import { TeamDigitalCard } from './team-digital-card';

export type TeamBoardMember = {
  id: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  employment: string;
  status: 'Active' | 'Inactive';
};
export type TeamBoardTask = {
  id: string;
  title: string;
  date: string;
  type: string;
  completed?: boolean;
  memberId?: string;
};

const employmentTypes = ['Full-time', 'Part-time', 'Freelance'];
// Dark enough for white initials in light and dark mode.
const avatarColors = ['#1766b3', '#0b766c', '#b8431f', '#7447c2', '#a3325f', '#8a5a10', '#565960'];
const avatarColor = (id: string) =>
  avatarColors[[...id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % avatarColors.length];
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || '?';
const whatsappLink = (phone: string) => {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  // Local Sri Lankan numbers (07…) get the country code.
  const full = digits.startsWith('0') ? `94${digits.slice(1)}` : digits;
  return `https://wa.me/${full}`;
};
const shortDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

type Draft = Omit<TeamBoardMember, 'id'> & { id?: string };
const blankDraft: Draft = {
  name: '',
  role: '',
  email: '',
  phone: '',
  employment: 'Full-time',
  status: 'Active',
};

export function TeamBoard({
  items,
  tasks,
  today,
  search,
  setSearch,
  formOpen,
  setFormOpen,
  onChange,
  preview = false,
}: {
  items: TeamBoardMember[];
  tasks: TeamBoardTask[];
  today: string;
  search: string;
  setSearch: (value: string) => void;
  formOpen: boolean;
  setFormOpen: (value: boolean) => void;
  onChange: (items: TeamBoardMember[]) => void;
  preview?: boolean;
}) {
  const [cardMember, setCardMember] = useState<TeamBoardMember | null>(null);
  const [filter, setFilter] = useState<'All' | 'Active' | 'Inactive'>('Active');
  const [editing, setEditing] = useState<Draft | null>(null);

  const openTasks = tasks.filter((task) => task.type === 'Task' && !task.completed);
  const tasksFor = (id: string) =>
    openTasks
      .filter((task) => task.memberId === id)
      .toSorted((a, b) => a.date.localeCompare(b.date));
  const active = items.filter((item) => item.status === 'Active');
  const unassigned = openTasks.filter((task) => !task.memberId).length;
  const overdueAll = openTasks.filter((task) => task.date < today).length;
  const fullTime = active.filter((item) => /full/i.test(item.employment)).length;
  const counts = {
    All: items.length,
    Active: active.length,
    Inactive: items.length - active.length,
  };
  const query = search.trim().toLowerCase();
  const visible = items
    .filter((item) => filter === 'All' || item.status === filter)
    .filter((item) =>
      `${item.name} ${item.role} ${item.email} ${item.phone}`.toLowerCase().includes(query),
    )
    .toSorted((a, b) => {
      if (a.status !== b.status) return a.status === 'Active' ? -1 : 1;
      return tasksFor(b.id).length - tasksFor(a.id).length;
    });
  const busiest = active
    .map((item) => ({ item, count: tasksFor(item.id).length }))
    .toSorted((a, b) => b.count - a.count)[0];

  const draft = editing ?? (formOpen ? blankDraft : null);
  const closeForm = () => {
    setEditing(null);
    setFormOpen(false);
  };
  function save(value: Draft) {
    if (value.id) {
      onChange(
        items.map((item) => (item.id === value.id ? { ...item, ...value, id: item.id } : item)),
      );
    } else {
      onChange([{ ...value, id: crypto.randomUUID() }, ...items]);
    }
    closeForm();
  }

  return (
    <div className="team-board">
      <section className="team-stats" aria-label="Team summary">
        <article>
          <span className="team-stat-icon is-blue">
            <UsersRound size={17} />
          </span>
          <div>
            <small>Active people</small>
            <strong>{active.length}</strong>
            <em>
              {fullTime} full-time · {active.length - fullTime} part-time / contract
            </em>
          </div>
        </article>
        <article>
          <span className="team-stat-icon is-green">
            <ListTodo size={17} />
          </span>
          <div>
            <small>Open tasks</small>
            <strong>{openTasks.length}</strong>
            <em>
              {busiest?.count
                ? `Busiest: ${busiest.item.name.split(' ')[0]} (${busiest.count})`
                : 'Nobody is overloaded'}
            </em>
          </div>
        </article>
        <article className={overdueAll ? 'is-alert' : ''}>
          <span className="team-stat-icon is-red">
            <AlertTriangle size={17} />
          </span>
          <div>
            <small>Overdue</small>
            <strong>{overdueAll}</strong>
            <em>{overdueAll ? 'Follow up today' : 'All on time'}</em>
          </div>
        </article>
        <article className={unassigned ? 'is-warn' : ''}>
          <span className="team-stat-icon is-amber">
            <UserRound size={17} />
          </span>
          <div>
            <small>Unassigned tasks</small>
            <strong>{unassigned}</strong>
            <em>{unassigned ? 'Give them an owner' : 'Every task has an owner'}</em>
          </div>
        </article>
      </section>

      <div className="team-toolbar">
        <label className="office-search">
          <Search size={16} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, role or contact"
            aria-label="Search team"
          />
        </label>
        <div className="office-filter-pills" role="tablist" aria-label="Filter team">
          {(['Active', 'Inactive', 'All'] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={filter === value}
              className={`${value.toLowerCase()} ${filter === value ? 'active' : ''}`}
              onClick={() => setFilter(value)}
            >
              {value} <b>{counts[value]}</b>
            </button>
          ))}
        </div>
      </div>

      {visible.length ? (
        <div className="team-grid">
          {visible.map((member) => {
            const memberTasks = tasksFor(member.id);
            const late = memberTasks.filter((task) => task.date < today).length;
            const next = memberTasks.find((task) => task.date >= today) ?? memberTasks[0];
            const load = Math.min(100, memberTasks.length * 20);
            const loadLabel =
              memberTasks.length === 0
                ? 'Free'
                : memberTasks.length <= 2
                  ? 'Light'
                  : memberTasks.length <= 4
                    ? 'Busy'
                    : 'Overloaded';
            const wa = whatsappLink(member.phone);
            return (
              <article
                key={member.id}
                className={`team-card ${member.status === 'Inactive' ? 'is-inactive' : ''}`}
              >
                <header>
                  <span className="team-avatar" style={{ background: avatarColor(member.id) }}>
                    {initials(member.name)}
                    <i className={member.status === 'Active' ? 'is-on' : ''} />
                  </span>
                  <div>
                    <h3>{member.name}</h3>
                    <p>{member.role}</p>
                  </div>
                  <span
                    className={`team-employment is-${member.employment.toLowerCase().replace(/[^a-z]/g, '')}`}
                  >
                    <Briefcase size={11} /> {member.employment}
                  </span>
                </header>

                <div className="team-load">
                  <div>
                    <span>Workload</span>
                    <b className={`is-${loadLabel.toLowerCase()}`}>{loadLabel}</b>
                  </div>
                  <i>
                    <b style={{ width: `${load}%` }} className={`is-${loadLabel.toLowerCase()}`} />
                  </i>
                  <small>
                    {memberTasks.length} open
                    {late ? <em> · {late} overdue</em> : null}
                  </small>
                </div>

                <div className={`team-next ${next && next.date < today ? 'is-late' : ''}`}>
                  {next ? (
                    <>
                      <CalendarClock size={13} />
                      <span>{next.title}</span>
                      <small>{next.date < today ? 'Late' : shortDate(next.date)}</small>
                    </>
                  ) : (
                    <>
                      <CircleCheck size={13} />
                      <span>No open tasks</span>
                    </>
                  )}
                </div>

                <footer>
                  <div className="team-contact">
                    {member.email ? (
                      <a
                        href={`mailto:${member.email}`}
                        title={member.email}
                        aria-label={`Email ${member.name}`}
                      >
                        <Mail size={15} />
                      </a>
                    ) : null}
                    {member.phone ? (
                      <a
                        href={`tel:${member.phone}`}
                        title={member.phone}
                        aria-label={`Call ${member.name}`}
                      >
                        <Phone size={15} />
                      </a>
                    ) : null}
                    {wa ? (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`WhatsApp ${member.name}`}
                        className="is-wa"
                      >
                        <MessageCircle size={15} />
                      </a>
                    ) : null}
                    {!member.email && !member.phone && <small>No contact yet</small>}
                  </div>
                  <div className="team-actions">
                    <button
                      type="button"
                      className={`team-toggle ${member.status === 'Active' ? 'is-on' : ''}`}
                      aria-label={
                        member.status === 'Active'
                          ? `Set ${member.name} inactive`
                          : `Set ${member.name} active`
                      }
                      title={member.status === 'Active' ? 'Set inactive' : 'Set active'}
                      onClick={() =>
                        onChange(
                          items.map((item) =>
                            item.id === member.id
                              ? {
                                  ...item,
                                  status: item.status === 'Active' ? 'Inactive' : 'Active',
                                }
                              : item,
                          ),
                        )
                      }
                    >
                      <Power size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Digital ID card for ${member.name}`}
                      title="Digital ID card"
                      onClick={() => setCardMember(member)}
                    >
                      <IdCard size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Edit ${member.name}`}
                      onClick={() => setEditing({ ...member })}
                    >
                      <Pencil size={14} />
                    </button>
                  </div>
                </footer>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="team-empty">
          <UsersRound size={26} />
          <strong>{items.length ? 'No one matches' : 'No team members yet'}</strong>
          <p>
            {items.length
              ? 'Try another name or filter.'
              : 'Add people to assign tasks and social posts.'}
          </p>
          {!items.length && (
            <button
              type="button"
              className="button button-primary"
              onClick={() => setFormOpen(true)}
            >
              Add member
            </button>
          )}
        </div>
      )}

      {cardMember && (
        <TeamDigitalCard
          member={cardMember}
          preview={preview}
          onClose={() => setCardMember(null)}
        />
      )}

      {draft && (
        <MemberForm
          key={draft.id ?? 'new'}
          initial={draft}
          onSave={save}
          onDelete={
            draft.id
              ? () => {
                  onChange(items.filter((item) => item.id !== draft.id));
                  closeForm();
                }
              : undefined
          }
          onClose={closeForm}
        />
      )}
    </div>
  );
}

function MemberForm({
  initial,
  onSave,
  onDelete,
  onClose,
}: {
  initial: Draft;
  onSave: (value: Draft) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(initial);
  const [error, setError] = useState('');
  const set = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }));
  return (
    <FormModal
      title={initial.id ? 'Edit team member' : 'Add team member'}
      subtitle="Role, contact and how they work with us."
      icon={<UsersRound size={18} />}
      className="team-form-modal"
      onClose={onClose}
    >
      <form
        className="team-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!draft.name.trim() || !draft.role.trim())
            return setError('Name and role are needed.');
          onSave({ ...draft, name: draft.name.trim(), role: draft.role.trim() });
        }}
      >
        <div className="team-form-preview">
          <span className="team-avatar" style={{ background: avatarColor(draft.id ?? draft.name) }}>
            {initials(draft.name)}
          </span>
          <div>
            <strong>{draft.name || 'New member'}</strong>
            <small>{draft.role || 'Role'}</small>
          </div>
        </div>
        <div className="team-form-grid">
          <label>
            <span>Name *</span>
            <input
              autoFocus
              value={draft.name}
              onChange={(event) => set({ name: event.target.value })}
            />
          </label>
          <label>
            <span>Role *</span>
            <input
              value={draft.role}
              placeholder="e.g. Designer, Developer"
              onChange={(event) => set({ role: event.target.value })}
            />
          </label>
          <label>
            <span>Email</span>
            <input
              type="email"
              value={draft.email}
              onChange={(event) => set({ email: event.target.value })}
            />
          </label>
          <label>
            <span>Phone / WhatsApp</span>
            <input
              type="tel"
              value={draft.phone}
              placeholder="07X XXX XXXX"
              onChange={(event) => set({ phone: event.target.value })}
            />
          </label>
        </div>
        <div className="soc-field">
          <span>Works as</span>
          <div className="team-segment">
            {employmentTypes.map((type) => (
              <button
                key={type}
                type="button"
                aria-pressed={draft.employment === type}
                className={draft.employment === type ? 'active' : ''}
                onClick={() => set({ employment: type })}
              >
                {type}
              </button>
            ))}
          </div>
        </div>
        <div className="soc-field">
          <span>Status</span>
          <div className="team-segment">
            {(['Active', 'Inactive'] as const).map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={draft.status === status}
                className={draft.status === status ? 'active' : ''}
                onClick={() => set({ status })}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
        {error && (
          <p className="quo-error" role="alert">
            {error}
          </p>
        )}
        <footer className="soc-form-foot">
          {onDelete && (
            <button
              type="button"
              className="soc-delete"
              onClick={onDelete}
              aria-label="Remove member"
            >
              <Trash2 size={15} />
            </button>
          )}
          <span className="soc-spacer" />
          <button type="button" className="button button-outline" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary">
            <Check size={15} /> Save
          </button>
        </footer>
      </form>
    </FormModal>
  );
}
