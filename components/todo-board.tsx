'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  ChevronDown,
  CircleDot,
  Flag,
  FolderKanban,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserRound,
} from 'lucide-react';

export type TodoPriority = 'Low' | 'Medium' | 'High';

export type TodoView = {
  id: string;
  title: string;
  date: string;
  priority: TodoPriority;
  completed: boolean;
  assignee?: string;
  project?: string;
  client?: string;
  remarks?: string;
};

type GroupKey = 'overdue' | 'today' | 'tomorrow' | 'week' | 'later';

const groupTitles: Record<GroupKey, string> = {
  overdue: 'Overdue',
  today: 'Today',
  tomorrow: 'Tomorrow',
  week: 'Next 7 days',
  later: 'Later',
};

const priorityRank: Record<TodoPriority, number> = { High: 0, Medium: 1, Low: 2 };

export function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function dayDiff(date: string, today: string) {
  return Math.round(
    (new Date(`${date}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) /
      86_400_000,
  );
}

function groupOf(date: string, today: string): GroupKey {
  const diff = dayDiff(date, today);
  if (diff < 0) return 'overdue';
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  if (diff <= 7) return 'week';
  return 'later';
}

function dateLabel(date: string, today: string) {
  const diff = dayDiff(date, today);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  const value = new Date(`${date}T00:00:00Z`);
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  return value.toLocaleDateString('en-GB', {
    weekday: Math.abs(diff) <= 7 ? 'short' : undefined,
    day: 'numeric',
    month: 'short',
    year: sameYear ? undefined : 'numeric',
    timeZone: 'UTC',
  });
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

/** Today's focus ring plus the counts that need attention. */
function TodoFocus({ tasks, today }: { tasks: TodoView[]; today: string }) {
  const dueToday = tasks.filter((task) => task.date === today);
  const doneToday = dueToday.filter((task) => task.completed).length;
  const open = tasks.filter((task) => !task.completed);
  const overdue = open.filter((task) => task.date < today).length;
  const high = open.filter((task) => task.priority === 'High').length;
  const week = open.filter((task) => task.date >= today && task.date <= addDays(today, 7)).length;
  const progress = dueToday.length ? doneToday / dueToday.length : 0;
  const circumference = 2 * Math.PI * 26;
  const message = !dueToday.length
    ? 'Nothing is due today.'
    : doneToday === dueToday.length
      ? 'Everything for today is done.'
      : `${dueToday.length - doneToday} left for today.`;

  return (
    <section className="todo-focus" aria-label="Task summary">
      <div className="todo-focus-main">
        <svg viewBox="0 0 64 64" className="todo-ring" aria-hidden="true">
          <circle cx="32" cy="32" r="26" className="todo-ring-track" />
          <circle
            cx="32"
            cy="32"
            r="26"
            className="todo-ring-value"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - progress)}
          />
        </svg>
        <div>
          <span>Today</span>
          <strong>
            {doneToday}
            <small> / {dueToday.length}</small>
          </strong>
          <p>{message}</p>
        </div>
      </div>
      <div className={`todo-focus-stat ${overdue ? 'is-bad' : ''}`}>
        <AlertTriangle size={16} aria-hidden="true" />
        <strong>{overdue}</strong>
        <span>Overdue</span>
      </div>
      <div className="todo-focus-stat">
        <CalendarDays size={16} aria-hidden="true" />
        <strong>{week}</strong>
        <span>Next 7 days</span>
      </div>
      <div className={`todo-focus-stat ${high ? 'is-warn' : ''}`}>
        <Flag size={16} aria-hidden="true" />
        <strong>{high}</strong>
        <span>High priority</span>
      </div>
      <div className="todo-focus-stat">
        <CircleDot size={16} aria-hidden="true" />
        <strong>{open.length}</strong>
        <span>Open in total</span>
      </div>
    </section>
  );
}

/** Type and press Enter; date and priority are one click away. */
function QuickAdd({
  today,
  onAdd,
}: {
  today: string;
  onAdd: (task: { title: string; date: string; priority: TodoPriority }) => void;
}) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(today);
  const [priority, setPriority] = useState<TodoPriority>('Medium');
  const shortcuts = [
    { label: 'Today', value: today },
    { label: 'Tomorrow', value: addDays(today, 1) },
    { label: 'Next week', value: addDays(today, 7) },
  ];

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const value = title.trim();
    if (!value) return;
    onAdd({ title: value, date: date || today, priority });
    setTitle('');
    setPriority('Medium');
  }

  return (
    <form className="todo-quick" onSubmit={submit}>
      <span className="todo-quick-icon" aria-hidden="true">
        <Plus size={18} />
      </span>
      <input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Add a task and press Enter"
        aria-label="New task"
        maxLength={160}
      />
      <div className="todo-quick-options">
        {shortcuts.map((shortcut) => (
          <button
            key={shortcut.label}
            type="button"
            className={date === shortcut.value ? 'active' : ''}
            onClick={() => setDate(shortcut.value)}
          >
            {shortcut.label}
          </button>
        ))}
        <input
          type="date"
          value={date}
          aria-label="Due date"
          onChange={(event) => setDate(event.target.value)}
        />
        <button
          type="button"
          className={`todo-quick-priority is-${priority.toLowerCase()}`}
          aria-label={`Priority ${priority}. Click to change`}
          title="Priority"
          onClick={() =>
            setPriority(priority === 'Medium' ? 'High' : priority === 'High' ? 'Low' : 'Medium')
          }
        >
          <Flag size={14} /> {priority}
        </button>
        <button type="submit" className="button button-primary" disabled={!title.trim()}>
          Add
        </button>
      </div>
    </form>
  );
}

function TodoRow({
  task,
  today,
  onToggle,
  onEdit,
  onDelete,
}: {
  task: TodoView;
  today: string;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const late = !task.completed && task.date < today;
  return (
    <li className={`todo-row is-${task.priority.toLowerCase()} ${task.completed ? 'is-done' : ''}`}>
      <button
        type="button"
        className="todo-check"
        aria-label={task.completed ? `Mark ${task.title} open` : `Complete ${task.title}`}
        aria-pressed={task.completed}
        onClick={onToggle}
      >
        <Check size={14} />
      </button>
      <button type="button" className="todo-row-body" onClick={onEdit}>
        <strong>{task.title}</strong>
        {(task.project || task.client || task.remarks) && (
          <span className="todo-row-meta">
            {task.project && (
              <span>
                <FolderKanban size={12} aria-hidden="true" /> {task.project}
              </span>
            )}
            {task.client && !task.project && (
              <span>
                <UserRound size={12} aria-hidden="true" /> {task.client}
              </span>
            )}
            {task.remarks && <em>{task.remarks}</em>}
          </span>
        )}
      </button>
      {task.priority !== 'Medium' && (
        <span className={`todo-flag is-${task.priority.toLowerCase()}`}>
          <Flag size={12} aria-hidden="true" /> {task.priority}
        </span>
      )}
      <time dateTime={task.date} className={late ? 'is-late' : ''}>
        {dateLabel(task.date, today)}
      </time>
      <span
        className={`todo-avatar ${task.assignee ? '' : 'is-empty'}`}
        title={task.assignee ?? 'Unassigned'}
        aria-label={task.assignee ? `Assigned to ${task.assignee}` : 'Unassigned'}
      >
        {task.assignee ? initials(task.assignee) : <UserRound size={13} />}
      </span>
      <span className="todo-row-actions">
        <button type="button" aria-label={`Edit ${task.title}`} title="Edit" onClick={onEdit}>
          <Pencil size={14} />
        </button>
        <button
          type="button"
          className="is-delete"
          aria-label={`Delete ${task.title}`}
          title="Delete"
          onClick={onDelete}
        >
          <Trash2 size={14} />
        </button>
      </span>
    </li>
  );
}

export function TodoBoard({
  tasks,
  today,
  people,
  onQuickAdd,
  onToggle,
  onEdit,
  onDelete,
}: {
  tasks: TodoView[];
  today: string;
  people: string[];
  onQuickAdd: (task: { title: string; date: string; priority: TodoPriority }) => void;
  onToggle: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [view, setView] = useState<'open' | 'done'>('open');
  const [query, setQuery] = useState('');
  const [priority, setPriority] = useState<'All' | TodoPriority>('All');
  const [person, setPerson] = useState('');
  const [collapsed, setCollapsed] = useState<Partial<Record<GroupKey, boolean>>>({});
  const [doneLimit, setDoneLimit] = useState(20);

  const needle = query.trim().toLowerCase();
  const matches = tasks.filter(
    (task) =>
      (priority === 'All' || task.priority === priority) &&
      (!person || (person === '__none' ? !task.assignee : task.assignee === person)) &&
      (!needle ||
        [task.title, task.project, task.client, task.remarks, task.assignee]
          .filter(Boolean)
          .some((value) => value!.toLowerCase().includes(needle))),
  );
  const open = matches.filter((task) => !task.completed);
  const done = matches
    .filter((task) => task.completed)
    .toSorted((a, b) => b.date.localeCompare(a.date));
  const groups = (Object.keys(groupTitles) as GroupKey[])
    .map((key) => ({
      key,
      tasks: open
        .filter((task) => groupOf(task.date, today) === key)
        .toSorted(
          (a, b) =>
            a.date.localeCompare(b.date) ||
            priorityRank[a.priority] - priorityRank[b.priority] ||
            a.title.localeCompare(b.title),
        ),
    }))
    .filter((group) => group.tasks.length);
  const filtered = Boolean(needle || priority !== 'All' || person);

  const row = (task: TodoView) => (
    <TodoRow
      key={task.id}
      task={task}
      today={today}
      onToggle={() => onToggle(task.id)}
      onEdit={() => onEdit(task.id)}
      onDelete={() => onDelete(task.id)}
    />
  );

  return (
    <div className="todo-board">
      <TodoFocus tasks={tasks} today={today} />
      <QuickAdd today={today} onAdd={onQuickAdd} />

      <section className="todo-panel">
        <div className="todo-toolbar">
          <div className="todo-tabs" role="tablist" aria-label="Task view">
            <button
              type="button"
              role="tab"
              aria-selected={view === 'open'}
              className={view === 'open' ? 'active' : ''}
              onClick={() => setView('open')}
            >
              To do <b>{open.length}</b>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'done'}
              className={view === 'done' ? 'active' : ''}
              onClick={() => setView('done')}
            >
              Completed <b>{done.length}</b>
            </button>
          </div>
          <label className="todo-search">
            <Search size={15} aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search tasks"
              aria-label="Search tasks"
            />
          </label>
          <div className="todo-priority-filter" aria-label="Filter by priority">
            {(['All', 'High', 'Medium', 'Low'] as const).map((option) => (
              <button
                key={option}
                type="button"
                className={`${priority === option ? 'active' : ''} is-${option.toLowerCase()}`}
                onClick={() => setPriority(option)}
              >
                {option !== 'All' && <i aria-hidden="true" />}
                {option}
              </button>
            ))}
          </div>
          {people.length > 0 && (
            <select
              className="todo-person"
              value={person}
              aria-label="Filter by person"
              onChange={(event) => setPerson(event.target.value)}
            >
              <option value="">Everyone</option>
              {people.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
              <option value="__none">Unassigned</option>
            </select>
          )}
        </div>

        {view === 'open' ? (
          groups.length ? (
            groups.map((group) => (
              <div key={group.key} className={`todo-group is-${group.key}`}>
                <button
                  type="button"
                  className="todo-group-head"
                  aria-expanded={!collapsed[group.key]}
                  onClick={() =>
                    setCollapsed((current) => ({ ...current, [group.key]: !current[group.key] }))
                  }
                >
                  <ChevronDown size={15} aria-hidden="true" />
                  <span>{groupTitles[group.key]}</span>
                  <b>{group.tasks.length}</b>
                </button>
                {!collapsed[group.key] && <ul>{group.tasks.map(row)}</ul>}
              </div>
            ))
          ) : (
            <div className="todo-empty">
              <span aria-hidden="true">
                <Check size={22} />
              </span>
              <strong>{filtered ? 'No tasks match these filters' : 'You are all caught up'}</strong>
              <p>
                {filtered
                  ? 'Clear the search or filters to see everything.'
                  : 'Add a task above. It shows on the calendar on its due date.'}
              </p>
            </div>
          )
        ) : done.length ? (
          <div className="todo-group is-done">
            <ul>{done.slice(0, doneLimit).map(row)}</ul>
            {done.length > doneLimit && (
              <button
                type="button"
                className="todo-more"
                onClick={() => setDoneLimit((limit) => limit + 20)}
              >
                Show more ({done.length - doneLimit} left)
              </button>
            )}
          </div>
        ) : (
          <div className="todo-empty">
            <span aria-hidden="true">
              <Check size={22} />
            </span>
            <strong>No completed tasks yet</strong>
            <p>Tick a task when it is done and it moves here.</p>
          </div>
        )}
      </section>
    </div>
  );
}
