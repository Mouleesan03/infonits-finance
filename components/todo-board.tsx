'use client';

import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  CalendarDays,
  Check,
  ChevronDown,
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

type Focus = 'all' | 'overdue' | 'today' | 'week' | 'high';

function inFocus(task: TodoView, focus: Focus, today: string) {
  if (focus === 'overdue') return task.date < today;
  if (focus === 'today') return task.date === today;
  if (focus === 'week') return task.date >= today && task.date <= addDays(today, 7);
  if (focus === 'high') return task.priority === 'High';
  return true;
}

function longDate(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** One line that says what matters now, plus counts that double as filters. */
function TodoFocus({
  tasks,
  today,
  focus,
  onFocus,
}: {
  tasks: TodoView[];
  today: string;
  focus: Focus;
  onFocus: (focus: Focus) => void;
}) {
  const dueToday = tasks.filter((task) => task.date === today);
  const doneToday = dueToday.filter((task) => task.completed).length;
  const open = tasks.filter((task) => !task.completed);
  const count = (key: Focus) => open.filter((task) => inFocus(task, key, today)).length;
  const overdue = count('overdue');
  const leftToday = dueToday.length - doneToday;
  const headline = overdue
    ? `${plural(overdue, 'overdue task')} to clear first`
    : leftToday
      ? `${plural(leftToday, 'task')} left for today`
      : dueToday.length
        ? 'Everything for today is done'
        : open.length
          ? 'Nothing due today. Plan ahead.'
          : 'You are all caught up';
  const stats: { key: Focus; label: string; icon: React.ReactNode; tone?: string }[] = [
    { key: 'overdue', label: 'Overdue', icon: <AlertTriangle size={15} />, tone: 'bad' },
    { key: 'today', label: 'Today', icon: <CalendarCheck size={15} />, tone: 'accent' },
    { key: 'week', label: 'Next 7 days', icon: <CalendarDays size={15} /> },
    { key: 'high', label: 'High priority', icon: <Flag size={15} />, tone: 'warn' },
  ];

  return (
    <section className="todo-focus" aria-label="Task summary">
      <div className="todo-focus-text">
        <span>{longDate(today)}</span>
        <strong className={overdue ? 'is-bad' : ''}>{headline}</strong>
        {dueToday.length > 0 && (
          <div
            className="todo-progress"
            aria-label={`${doneToday} of ${dueToday.length} done today`}
          >
            <i style={{ width: `${(doneToday / dueToday.length) * 100}%` }} />
            <small>
              {doneToday} of {dueToday.length} done today
            </small>
          </div>
        )}
      </div>
      <div className="todo-focus-stats">
        {stats.map((stat) => {
          const value = count(stat.key);
          return (
            <button
              key={stat.key}
              type="button"
              aria-pressed={focus === stat.key}
              className={`todo-stat ${value && stat.tone ? `is-${stat.tone}` : ''} ${
                focus === stat.key ? 'active' : ''
              }`}
              onClick={() => onFocus(focus === stat.key ? 'all' : stat.key)}
            >
              <span aria-hidden="true">{stat.icon}</span>
              <strong>{value}</strong>
              <small>{stat.label}</small>
            </button>
          );
        })}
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
  const picker = useRef<HTMLInputElement>(null);
  const shortcuts = [
    { label: 'Today', value: today },
    { label: 'Tomorrow', value: addDays(today, 1) },
    { label: 'Next week', value: addDays(today, 7) },
  ];
  const custom = !shortcuts.some((shortcut) => shortcut.value === date);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const value = title.trim();
    if (!value) return;
    onAdd({ title: value, date: date || today, priority });
    setTitle('');
    setDate(today);
    setPriority('Medium');
  }

  function openPicker() {
    try {
      picker.current?.showPicker();
    } catch {
      picker.current?.focus();
    }
  }

  return (
    <form className="todo-quick" onSubmit={submit}>
      <span className="todo-quick-icon" aria-hidden="true">
        <Plus size={18} />
      </span>
      <input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="What needs doing? Type and press Enter"
        aria-label="New task"
        maxLength={160}
      />
      <div className="todo-quick-options">
        <div className="todo-quick-dates" role="group" aria-label="Due date">
          {shortcuts.map((shortcut) => (
            <button
              key={shortcut.label}
              type="button"
              aria-pressed={date === shortcut.value}
              className={date === shortcut.value ? 'active' : ''}
              onClick={() => setDate(shortcut.value)}
            >
              {shortcut.label}
            </button>
          ))}
          <button
            type="button"
            className={`todo-quick-pick ${custom ? 'active' : ''}`}
            aria-label="Pick a date"
            title="Pick a date"
            onClick={openPicker}
          >
            <CalendarDays size={14} aria-hidden="true" />
            {custom && date ? dateLabel(date, today) : null}
          </button>
          <input
            ref={picker}
            type="date"
            className="todo-quick-date"
            value={date}
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => setDate(event.target.value || today)}
          />
        </div>
        <button
          type="button"
          className={`todo-quick-priority is-${priority.toLowerCase()}`}
          aria-label={`Priority ${priority}. Click to change`}
          title="Priority: click to change"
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
  onMoveToday,
}: {
  task: TodoView;
  today: string;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMoveToday?: () => void;
}) {
  const late = !task.completed && task.date < today;
  const daysLate = late ? -dayDiff(task.date, today) : 0;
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
        {late && <small>{daysLate === 1 ? '1 day late' : `${daysLate} days late`}</small>}
      </time>
      {task.assignee ? (
        <span
          className="todo-avatar"
          title={task.assignee}
          aria-label={`Assigned to ${task.assignee}`}
        >
          {initials(task.assignee)}
        </span>
      ) : (
        <span className="todo-avatar is-empty" aria-hidden="true" />
      )}
      <span className="todo-row-actions">
        {late && onMoveToday && (
          <button
            type="button"
            className="is-move"
            aria-label={`Move ${task.title} to today`}
            title="Move to today"
            onClick={onMoveToday}
          >
            <CalendarCheck size={14} />
            <span>Today</span>
          </button>
        )}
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
  onReschedule,
}: {
  tasks: TodoView[];
  today: string;
  people: string[];
  onQuickAdd: (task: { title: string; date: string; priority: TodoPriority }) => void;
  onToggle: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  /** Moves the given tasks to a new due date. */
  onReschedule?: (ids: string[], date: string) => void;
}) {
  const [view, setView] = useState<'open' | 'done'>('open');
  const [focus, setFocus] = useState<Focus>('all');
  const [query, setQuery] = useState('');
  const [priority, setPriority] = useState<'All' | TodoPriority>('All');
  const [person, setPerson] = useState('');
  const [collapsed, setCollapsed] = useState<Partial<Record<GroupKey, boolean>>>({});
  const [doneLimit, setDoneLimit] = useState(20);

  const needle = query.trim().toLowerCase();
  const matches = tasks.filter(
    (task) =>
      inFocus(task, focus, today) &&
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
  const filtered = Boolean(needle || priority !== 'All' || person || focus !== 'all');

  const row = (task: TodoView) => (
    <TodoRow
      key={task.id}
      task={task}
      today={today}
      onToggle={() => onToggle(task.id)}
      onEdit={() => onEdit(task.id)}
      onDelete={() => onDelete(task.id)}
      onMoveToday={onReschedule ? () => onReschedule([task.id], today) : undefined}
    />
  );

  return (
    <div className="todo-board">
      <TodoFocus
        tasks={tasks}
        today={today}
        focus={focus}
        onFocus={(next) => {
          setFocus(next);
          setView('open');
        }}
      />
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
                <div className="todo-group-bar">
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
                  {group.key === 'overdue' && onReschedule && (
                    <button
                      type="button"
                      className="todo-group-action"
                      onClick={() =>
                        onReschedule(
                          group.tasks.map((task) => task.id),
                          today,
                        )
                      }
                    >
                      <CalendarCheck size={14} aria-hidden="true" />
                      Move all to today
                    </button>
                  )}
                </div>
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
              {filtered && (
                <button
                  type="button"
                  className="todo-more"
                  onClick={() => {
                    setFocus('all');
                    setQuery('');
                    setPriority('All');
                    setPerson('');
                  }}
                >
                  Clear filters
                </button>
              )}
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
