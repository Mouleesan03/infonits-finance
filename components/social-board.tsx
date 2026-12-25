'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CircleCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  Flame,
  Lightbulb,
  Link2,
  Pencil,
  Plus,
  Sparkles,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { FormModal } from './ui/form-modal';

export const socialPlatforms = ['Instagram', 'Facebook', 'LinkedIn', 'TikTok', 'YouTube'] as const;
export type SocialPlatform = (typeof socialPlatforms)[number];
export const socialStatuses = ['Idea', 'Drafting', 'Ready', 'Scheduled', 'Posted'] as const;
export type SocialStatus = (typeof socialStatuses)[number];
export const socialFormats = ['Post', 'Carousel', 'Reel', 'Story', 'Video', 'Article'] as const;
export const socialPillars = [
  'Work showcase',
  'Tips & how-to',
  'Client results',
  'Behind the scenes',
  'Team & culture',
  'Offer & promotion',
] as const;

export type SocialPost = {
  id: string;
  title: string;
  caption?: string;
  platforms: SocialPlatform[];
  format: string;
  pillar: string;
  status: SocialStatus;
  /** Empty for ideas that have no date yet. */
  date: string;
  time?: string;
  memberId?: string;
  link?: string;
  postedAt?: string;
};

export type SocialAccount = {
  platform: SocialPlatform;
  handle: string;
  goalPerWeek: number;
  followers: Record<string, number>;
};

export type SocialStore = { posts: SocialPost[]; accounts: SocialAccount[] };

export const emptySocial: SocialStore = {
  posts: [],
  accounts: [
    { platform: 'Instagram', handle: '@infonits', goalPerWeek: 3, followers: {} },
    { platform: 'Facebook', handle: 'Infonits', goalPerWeek: 3, followers: {} },
    { platform: 'LinkedIn', handle: 'Infonits', goalPerWeek: 2, followers: {} },
  ],
};

const platformColors: Record<SocialPlatform, string> = {
  Instagram: '#e1306c',
  Facebook: '#1877f2',
  LinkedIn: '#0a66c2',
  TikTok: '#111827',
  YouTube: '#ff0000',
};
const platformShort: Record<SocialPlatform, string> = {
  Instagram: 'IG',
  Facebook: 'FB',
  LinkedIn: 'IN',
  TikTok: 'TT',
  YouTube: 'YT',
};
const captionLimits: Record<SocialPlatform, number> = {
  Instagram: 2200,
  Facebook: 63206,
  LinkedIn: 3000,
  TikTok: 2200,
  YouTube: 5000,
};
const bestTimes: Record<SocialPlatform, string> = {
  Instagram: 'Tue–Fri, 11:00–13:00 or 19:00–21:00',
  Facebook: 'Mon–Thu, 09:00–12:00',
  LinkedIn: 'Tue–Thu, 08:00–10:00',
  TikTok: 'Tue–Thu, 18:00–22:00',
  YouTube: 'Thu–Sat, 15:00–18:00',
};
const pillarColors = [
  'var(--c-data-1)',
  'var(--c-data-2)',
  'var(--c-data-3)',
  'var(--c-data-4)',
  'var(--c-data-5)',
  'var(--c-none)',
];
const pillarTargets: Record<string, number> = {
  'Work showcase': 30,
  'Tips & how-to': 25,
  'Client results': 15,
  'Behind the scenes': 10,
  'Team & culture': 10,
  'Offer & promotion': 10,
};

const ideaStarters = [
  'Before / after of a recent website',
  '3 signs your business needs a new website',
  'Day in the life of our design team',
  'Client review video or quote card',
  'How we build an app in 6 weeks',
  'Free tip: speed up your website',
];

function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
function weekStart(date: string) {
  const value = new Date(`${date}T00:00:00Z`);
  const offset = (value.getUTCDay() + 6) % 7; // Monday first
  return addDays(date, -offset);
}
function dayLabel(date: string) {
  const value = new Date(`${date}T00:00:00Z`);
  return {
    weekday: value.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }),
    day: value.getUTCDate(),
    month: value.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }),
  };
}
function previousMonth(month: string) {
  const [year, value] = month.split('-').map(Number);
  return new Date(Date.UTC(year, value - 2, 1)).toISOString().slice(0, 7);
}
function compact(value: number) {
  return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(
    value,
  );
}

function PlatformDots({ platforms }: { platforms: SocialPlatform[] }) {
  return (
    <span className="soc-dots">
      {platforms.map((platform) => (
        <i
          key={platform}
          title={platform}
          style={{ background: platformColors[platform] }}
          aria-label={platform}
        >
          {platformShort[platform]}
        </i>
      ))}
    </span>
  );
}

type Member = { id: string; name: string };

export function SocialBoard({
  social,
  team,
  today,
  onChange,
  adding,
  onAddClose,
}: {
  social: SocialStore;
  team: Member[];
  today: string;
  onChange: (social: SocialStore) => void;
  /** True while the page's "New post" button has the editor open. */
  adding: boolean;
  onAddClose: () => void;
}) {
  const [week, setWeek] = useState(() => weekStart(today));
  const [editing, setEditing] = useState<SocialPost | null>(null);
  const [ideaText, setIdeaText] = useState('');
  const [followerEdit, setFollowerEdit] = useState<SocialPlatform | null>(null);
  const [followerDraft, setFollowerDraft] = useState('');
  const [dragId, setDragId] = useState('');
  const [dropDate, setDropDate] = useState('');

  const posts = social.posts;
  const month = today.slice(0, 7);
  const days = Array.from({ length: 7 }, (_, index) => addDays(week, index));
  const thisWeek = weekStart(today);
  const weekEnd = addDays(thisWeek, 6);

  const newPost = (date = '', status: SocialStatus = date ? 'Drafting' : 'Idea'): SocialPost => ({
    id: crypto.randomUUID(),
    title: '',
    caption: '',
    platforms: ['Instagram', 'Facebook'],
    format: 'Post',
    pillar: 'Work showcase',
    status,
    date,
    time: '',
    memberId: '',
    link: '',
  });

  function save(post: SocialPost) {
    const exists = posts.some((item) => item.id === post.id);
    const next = {
      ...post,
      postedAt: post.status === 'Posted' ? (post.postedAt ?? post.date ?? today) : undefined,
    };
    onChange({
      ...social,
      posts: exists ? posts.map((item) => (item.id === post.id ? next : item)) : [next, ...posts],
    });
    setEditing(null);
    onAddClose();
  }
  function remove(id: string) {
    onChange({ ...social, posts: posts.filter((item) => item.id !== id) });
    setEditing(null);
  }
  function moveTo(date: string) {
    const post = posts.find((item) => item.id === dragId);
    setDragId('');
    setDropDate('');
    if (!post || post.date === date) return;
    // An idea dropped on a day becomes a draft for that day.
    const status = post.status === 'Idea' ? 'Drafting' : post.status;
    onChange({
      ...social,
      posts: posts.map((item) => (item.id === post.id ? { ...item, date, status } : item)),
    });
  }
  function advance(post: SocialPost) {
    const index = socialStatuses.indexOf(post.status);
    const status = socialStatuses[Math.min(socialStatuses.length - 1, index + 1)];
    save({ ...post, status, date: post.date || today });
  }

  const ideas = posts.filter((post) => post.status === 'Idea' || !post.date);
  const scheduled = posts.filter((post) => post.date && post.status !== 'Idea');
  const monthPosts = scheduled.filter((post) => post.date.slice(0, 7) === month);
  const postedThisMonth = monthPosts.filter((post) => post.status === 'Posted');
  const overdue = scheduled.filter((post) => post.date < today && post.status !== 'Posted');
  const counts = socialStatuses.map((status) => ({
    status,
    count: posts.filter(
      (post) => post.status === status && (status !== 'Posted' || post.date.slice(0, 7) === month),
    ).length,
  }));

  // Weeks in a row where every account met its posting goal.
  const streak = (() => {
    let count = 0;
    let cursor = addDays(thisWeek, -7);
    for (let guard = 0; guard < 52; guard += 1) {
      const end = addDays(cursor, 6);
      const met = social.accounts.every((account) => {
        const done = scheduled.filter(
          (post) =>
            post.status === 'Posted' &&
            post.platforms.includes(account.platform) &&
            post.date >= cursor &&
            post.date <= end,
        ).length;
        return done >= account.goalPerWeek;
      });
      if (!met) break;
      count += 1;
      cursor = addDays(cursor, -7);
    }
    return count;
  })();

  const mix = (() => {
    const total = monthPosts.length;
    return socialPillars.map((pillar, index) => {
      const count = monthPosts.filter((post) => post.pillar === pillar).length;
      return {
        pillar,
        count,
        share: total ? Math.round((count / total) * 100) : 0,
        target: pillarTargets[pillar] ?? 0,
        color: pillarColors[index % pillarColors.length],
      };
    });
  })();
  const missingPillar = mix.find((item) => item.target >= 15 && item.share < item.target / 2);

  function addIdea(event: React.FormEvent) {
    event.preventDefault();
    const title = ideaText.trim();
    if (!title) return;
    onChange({ ...social, posts: [{ ...newPost('', 'Idea'), title }, ...posts] });
    setIdeaText('');
  }

  function saveFollowers(platform: SocialPlatform) {
    const value = Number(followerDraft);
    if (!Number.isFinite(value) || value < 0) return;
    onChange({
      ...social,
      accounts: social.accounts.map((account) =>
        account.platform === platform
          ? { ...account, followers: { ...account.followers, [month]: Math.round(value) } }
          : account,
      ),
    });
    setFollowerEdit(null);
  }

  return (
    <div className="soc-board">
      <section className="soc-accounts" aria-label="Our accounts">
        {social.accounts.map((account) => {
          const done = scheduled.filter(
            (post) =>
              post.status === 'Posted' &&
              post.platforms.includes(account.platform) &&
              post.date >= thisWeek &&
              post.date <= weekEnd,
          ).length;
          const planned = scheduled.filter(
            (post) =>
              post.status !== 'Posted' &&
              post.platforms.includes(account.platform) &&
              post.date >= today &&
              post.date <= weekEnd,
          ).length;
          const now = account.followers[month];
          const before = account.followers[previousMonth(month)];
          const growth = now !== undefined && before ? now - before : null;
          const progress = Math.min(100, (done / Math.max(1, account.goalPerWeek)) * 100);
          return (
            <article
              key={account.platform}
              className="soc-account"
              style={{ '--soc-brand': platformColors[account.platform] } as React.CSSProperties}
            >
              <header>
                <span className="soc-account-badge">{platformShort[account.platform]}</span>
                <div>
                  <strong>{account.platform}</strong>
                  <small>{account.handle}</small>
                </div>
              </header>
              <div className="soc-account-goal">
                <div>
                  <span>This week</span>
                  <b>
                    {done}/{account.goalPerWeek} posted
                  </b>
                </div>
                <i>
                  <b style={{ width: `${progress}%` }} />
                </i>
                <small>
                  {done >= account.goalPerWeek
                    ? 'Goal reached'
                    : planned
                      ? `${planned} more planned`
                      : `${account.goalPerWeek - done} to plan`}
                </small>
              </div>
              {followerEdit === account.platform ? (
                <form
                  className="soc-follower-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    saveFollowers(account.platform);
                  }}
                >
                  <input
                    autoFocus
                    type="number"
                    min="0"
                    value={followerDraft}
                    aria-label={`${account.platform} followers`}
                    onChange={(event) => setFollowerDraft(event.target.value)}
                  />
                  <button type="submit" aria-label="Save followers">
                    <Check size={14} />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  className="soc-followers"
                  onClick={() => {
                    setFollowerDraft(now !== undefined ? String(now) : '');
                    setFollowerEdit(account.platform);
                  }}
                  title="Update this month's follower count"
                >
                  <Users size={13} />
                  <b>{now !== undefined ? compact(now) : '—'}</b>
                  {growth !== null ? (
                    <em className={growth >= 0 ? 'is-up' : 'is-down'}>
                      {growth >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                      {growth >= 0 ? '+' : ''}
                      {compact(growth)}
                    </em>
                  ) : (
                    <em>{now === undefined ? 'Add followers' : 'this month'}</em>
                  )}
                </button>
              )}
            </article>
          );
        })}
        <article className="soc-streak">
          <Flame size={20} />
          <strong>{streak}</strong>
          <span>week streak</span>
          <small>Every account hit its weekly goal</small>
        </article>
      </section>

      <div className="soc-pipeline" aria-label="Content pipeline">
        {counts.map(({ status, count }) => (
          <span key={status} className={`is-${status.toLowerCase()}`}>
            <b>{count}</b>
            {status === 'Posted' ? 'Posted this month' : status}
          </span>
        ))}
        {overdue.length > 0 && (
          <span className="is-overdue">
            <b>{overdue.length}</b>
            Past date, not posted
          </span>
        )}
      </div>

      <div className="soc-layout">
        <section className="soc-card soc-week">
          <header>
            <div>
              <h2>Content calendar</h2>
              <p>
                {dayLabel(days[0]).day} {dayLabel(days[0]).month} – {dayLabel(days[6]).day}{' '}
                {dayLabel(days[6]).month}
              </p>
            </div>
            <div className="soc-week-nav">
              <button
                type="button"
                aria-label="Previous week"
                onClick={() => setWeek(addDays(week, -7))}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className={week === thisWeek ? 'active' : ''}
                onClick={() => setWeek(thisWeek)}
              >
                This week
              </button>
              <button
                type="button"
                aria-label="Next week"
                onClick={() => setWeek(addDays(week, 7))}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </header>
          <div className="soc-days">
            {days.map((date) => {
              const label = dayLabel(date);
              const dayPosts = scheduled
                .filter((post) => post.date === date)
                .toSorted((a, b) => (a.time || '99').localeCompare(b.time || '99'));
              return (
                <div
                  key={date}
                  className={`soc-day ${date === today ? 'is-today' : ''} ${date < today ? 'is-past' : ''} ${dropDate === date ? 'is-drop' : ''}`}
                  onDragOver={(event) => {
                    if (!dragId) return;
                    event.preventDefault();
                    if (dropDate !== date) setDropDate(date);
                  }}
                  onDragLeave={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node)) setDropDate('');
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    moveTo(date);
                  }}
                >
                  <div className="soc-day-head">
                    <span>{date === today ? 'Today' : label.weekday}</span>
                    <b>{label.day}</b>
                  </div>
                  <div className="soc-day-posts">
                    {dayPosts.map((post) => {
                      const late = post.date < today && post.status !== 'Posted';
                      return (
                        <button
                          key={post.id}
                          type="button"
                          draggable
                          title={`${post.title || 'Untitled post'} · drag to move`}
                          className={`soc-post is-${post.status.toLowerCase()} ${late ? 'is-late' : ''} ${dragId === post.id ? 'is-dragging' : ''}`}
                          onDragStart={(event) => {
                            event.dataTransfer.effectAllowed = 'move';
                            setDragId(post.id);
                          }}
                          onDragEnd={() => {
                            setDragId('');
                            setDropDate('');
                          }}
                          onClick={() => setEditing(post)}
                        >
                          <span className="soc-post-top">
                            <PlatformDots platforms={post.platforms} />
                            {post.time && <small>{post.time}</small>}
                          </span>
                          <strong>{post.title || 'Untitled post'}</strong>
                          <span className="soc-post-meta">
                            <em className="soc-status">
                              {post.status === 'Posted' ? (
                                <CircleCheck size={11} />
                              ) : late ? (
                                <AlertTriangle size={11} />
                              ) : (
                                <i />
                              )}
                              {late ? 'Late' : post.status}
                            </em>
                            <small>{post.format}</small>
                          </span>
                        </button>
                      );
                    })}
                    {dayPosts.length === 0 && dropDate !== date && (
                      <span className="soc-day-empty">{date < today ? '' : 'Free'}</span>
                    )}
                    <button
                      type="button"
                      className="soc-day-add"
                      aria-label={`Add post on ${label.day} ${label.month}`}
                      onClick={() => setEditing(newPost(date))}
                    >
                      <Plus size={13} /> <span>Add</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="soc-week-tip">Tip: drag a post or an idea onto a day to move it.</p>
        </section>

        <aside className="soc-side">
          <section className="soc-card soc-ideas">
            <header>
              <div>
                <h2>
                  <Lightbulb size={15} /> Idea bank
                </h2>
                <p>{ideas.length} saved for later</p>
              </div>
            </header>
            <form className="soc-idea-form" onSubmit={addIdea}>
              <input
                value={ideaText}
                onChange={(event) => setIdeaText(event.target.value)}
                placeholder="Write an idea and press Enter"
                aria-label="New idea"
              />
            </form>
            {ideas.length ? (
              <ul>
                {ideas.slice(0, 8).map((idea) => (
                  <li key={idea.id}>
                    <button
                      type="button"
                      className="soc-idea"
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = 'move';
                        setDragId(idea.id);
                      }}
                      onDragEnd={() => {
                        setDragId('');
                        setDropDate('');
                      }}
                      onClick={() => setEditing(idea)}
                    >
                      <span>{idea.title || 'Untitled idea'}</span>
                      <small>{idea.pillar}</small>
                    </button>
                    <button
                      type="button"
                      className="soc-idea-plan"
                      title="Plan it for a day"
                      onClick={() => setEditing({ ...idea, status: 'Drafting', date: today })}
                    >
                      <CalendarDays size={13} /> Plan
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="soc-starters">
                <small>Need a start? Tap one:</small>
                {ideaStarters.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...social,
                        posts: [{ ...newPost('', 'Idea'), title: starter }, ...posts],
                      })
                    }
                  >
                    <Plus size={12} /> {starter}
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="soc-card soc-mix">
            <header>
              <div>
                <h2>
                  <Target size={15} /> Content mix
                </h2>
                <p>This month vs. a healthy balance</p>
              </div>
            </header>
            <ul>
              {mix.map((item) => (
                <li key={item.pillar}>
                  <div>
                    <span>{item.pillar}</span>
                    <small>
                      {item.count} · {item.share}% <em>aim {item.target}%</em>
                    </small>
                  </div>
                  <i>
                    <b style={{ width: `${item.share}%`, background: item.color }} />
                    <u style={{ left: `${item.target}%` }} />
                  </i>
                </li>
              ))}
            </ul>
            {missingPillar && monthPosts.length > 0 && (
              <p className="soc-hint">
                <Sparkles size={13} />
                <span>
                  Add more <b>{missingPillar.pillar.toLowerCase()}</b> posts to keep the feed
                  balanced.
                </span>
              </p>
            )}
            {postedThisMonth.length === 0 && (
              <p className="soc-hint">
                <Sparkles size={13} />
                <span>Nothing posted yet this month. Plan two posts for this week.</span>
              </p>
            )}
          </section>
        </aside>
      </div>

      {(editing || adding) && (
        <PostEditor
          key={editing?.id ?? 'new'}
          post={editing ?? newPost(today)}
          team={team}
          onSave={save}
          onDelete={
            editing && posts.some((item) => item.id === editing.id)
              ? () => remove(editing.id)
              : undefined
          }
          onAdvance={
            editing && posts.some((item) => item.id === editing.id)
              ? () => advance(editing)
              : undefined
          }
          onClose={() => {
            setEditing(null);
            onAddClose();
          }}
        />
      )}
    </div>
  );
}

function PostEditor({
  post,
  team,
  onSave,
  onDelete,
  onAdvance,
  onClose,
}: {
  post: SocialPost;
  team: Member[];
  onSave: (post: SocialPost) => void;
  onDelete?: () => void;
  onAdvance?: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<SocialPost>(post);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const set = (patch: Partial<SocialPost>) => setDraft((current) => ({ ...current, ...patch }));
  const length = (draft.caption ?? '').length;
  const tightest = draft.platforms.reduce(
    (limit, platform) => Math.min(limit, captionLimits[platform]),
    Infinity,
  );
  const exists = Boolean(onDelete);
  const nextStatus = socialStatuses[socialStatuses.indexOf(post.status) + 1];

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!draft.title.trim()) return setError('Give the post a short title.');
    if (!draft.platforms.length) return setError('Choose at least one platform.');
    if (draft.status !== 'Idea' && !draft.date)
      return setError('Pick a date, or keep it as an idea.');
    onSave({ ...draft, title: draft.title.trim(), caption: draft.caption?.trim() });
  }

  return (
    <FormModal
      title={exists ? 'Edit post' : draft.status === 'Idea' ? 'New idea' : 'Plan a post'}
      subtitle="Write once, publish to every page you choose."
      icon={<Pencil size={18} />}
      className="soc-editor"
      onClose={onClose}
    >
      <form className="soc-form" onSubmit={submit} noValidate>
        <label>
          <span>Title</span>
          <input
            autoFocus
            value={draft.title}
            maxLength={120}
            onChange={(event) => set({ title: event.target.value })}
            placeholder="e.g. Before / after: Harbour Health website"
          />
        </label>
        <div className="soc-field">
          <span>Platforms</span>
          <div className="soc-platform-pick">
            {socialPlatforms.map((platform) => {
              const on = draft.platforms.includes(platform);
              return (
                <button
                  key={platform}
                  type="button"
                  aria-pressed={on}
                  className={on ? 'active' : ''}
                  style={{ '--soc-brand': platformColors[platform] } as React.CSSProperties}
                  onClick={() =>
                    set({
                      platforms: on
                        ? draft.platforms.filter((item) => item !== platform)
                        : [...draft.platforms, platform],
                    })
                  }
                >
                  <i>{platformShort[platform]}</i>
                  {platform}
                </button>
              );
            })}
          </div>
        </div>
        <div className="soc-grid">
          <label>
            <span>Format</span>
            <select value={draft.format} onChange={(event) => set({ format: event.target.value })}>
              {socialFormats.map((format) => (
                <option key={format}>{format}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Content type</span>
            <select value={draft.pillar} onChange={(event) => set({ pillar: event.target.value })}>
              {socialPillars.map((pillar) => (
                <option key={pillar}>{pillar}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Status</span>
            <select
              value={draft.status}
              onChange={(event) => set({ status: event.target.value as SocialStatus })}
            >
              {socialStatuses.map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Owner</span>
            <select
              value={draft.memberId ?? ''}
              onChange={(event) => set({ memberId: event.target.value })}
            >
              <option value="">Unassigned</option>
              {team.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Date</span>
            <input
              type="date"
              value={draft.date}
              onChange={(event) => set({ date: event.target.value })}
            />
          </label>
          <label>
            <span>Time</span>
            <input
              type="time"
              value={draft.time ?? ''}
              onChange={(event) => set({ time: event.target.value })}
            />
          </label>
        </div>
        {draft.platforms[0] && (
          <p className="soc-best-time">
            <Clock3 size={13} /> Good time for {draft.platforms[0]}: {bestTimes[draft.platforms[0]]}
          </p>
        )}
        <label>
          <span className="soc-caption-label">
            Caption
            <small className={length > tightest ? 'is-over' : ''}>
              {length}
              {Number.isFinite(tightest) ? ` / ${tightest.toLocaleString()}` : ''}
            </small>
          </span>
          <textarea
            rows={6}
            value={draft.caption ?? ''}
            onChange={(event) => set({ caption: event.target.value })}
            placeholder={
              'Hook in the first line.\nValue or story.\nCall to action, e.g. "DM us to start your website".\n#hashtags'
            }
          />
        </label>
        <label>
          <span>Design or post link (optional)</span>
          <div className="soc-link">
            <Link2 size={14} />
            <input
              type="url"
              value={draft.link ?? ''}
              onChange={(event) => set({ link: event.target.value })}
              placeholder="Canva, Drive or the live post"
            />
          </div>
        </label>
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
              aria-label="Delete post"
            >
              <Trash2 size={15} />
            </button>
          )}
          <button
            type="button"
            className="button button-outline"
            disabled={!draft.caption}
            onClick={() => {
              void navigator.clipboard?.writeText(draft.caption ?? '');
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            <Copy size={14} /> {copied ? 'Copied' : 'Copy caption'}
          </button>
          <span className="soc-spacer" />
          {onAdvance && nextStatus && (
            <button type="button" className="button button-outline" onClick={onAdvance}>
              Mark {nextStatus.toLowerCase()}
            </button>
          )}
          <button type="submit" className="button button-primary">
            <Check size={15} /> Save
          </button>
        </footer>
      </form>
    </FormModal>
  );
}
