'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight, Sun, X } from 'lucide-react';

export type BriefingItem = {
  id: string;
  icon: LucideIcon;
  tone: 'urgent' | 'warning' | 'info';
  title: string;
  detail: string;
  when: string;
  onOpen: () => void;
};

export type BriefingStat = {
  label: string;
  value: string | number;
  tone?: 'urgent' | 'warning' | 'good';
};

const seenKey = 'infonits-briefing-day';

/** True when the briefing has not been shown yet today on this device. */
export function shouldShowBriefing(day: string) {
  try {
    return localStorage.getItem(seenKey) !== day;
  } catch {
    return false;
  }
}

export function markBriefingShown(day: string) {
  try {
    localStorage.setItem(seenKey, day);
  } catch {
    // Storage unavailable: the briefing simply shows again next visit.
  }
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Once-a-day popup with what needs attention, shown on the first visit of the day. */
export function DailyBriefing({
  name,
  dateLabel,
  stats,
  items,
  onClose,
  onOpenAll,
}: {
  name?: string;
  dateLabel: string;
  stats: BriefingStat[];
  items: BriefingItem[];
  onClose: () => void;
  onOpenAll: () => void;
}) {
  const urgent = items.filter((item) => item.tone === 'urgent');
  const later = items.filter((item) => item.tone !== 'urgent');
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="local-modal-layer" />
        <DialogPrimitive.Content className="local-modal ui-form-modal brief-modal">
          <header className="brief-head">
            <div>
              <span className="brief-sun" aria-hidden="true">
                <Sun size={18} />
              </span>
              <div>
                <DialogPrimitive.Title>
                  {greeting()}
                  {name ? `, ${name}` : ''}
                </DialogPrimitive.Title>
                <DialogPrimitive.Description>
                  {dateLabel} ·{' '}
                  {items.length ? `${items.length} things to look at today` : 'All clear today'}
                </DialogPrimitive.Description>
              </div>
            </div>
            <DialogPrimitive.Close asChild>
              <button type="button" aria-label="Close daily briefing">
                <X size={18} />
              </button>
            </DialogPrimitive.Close>
          </header>
          <div className="brief-body">
            <div className="brief-stats">
              {stats.map((stat) => (
                <div key={stat.label} className={stat.tone ? `is-${stat.tone}` : ''}>
                  <strong>{stat.value}</strong>
                  <span>{stat.label}</span>
                </div>
              ))}
            </div>
            {(
              [
                ['Needs action', urgent],
                ['Coming up', later],
              ] as const
            )
              .filter(([, list]) => list.length)
              .map(([label, list]) => (
                <section key={label} className="brief-group">
                  <h3>{label}</h3>
                  <ul>
                    {list.map((item) => {
                      const Icon = item.icon;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            className={`tone-${item.tone}`}
                            onClick={item.onOpen}
                          >
                            <span className="brief-icon" aria-hidden="true">
                              <Icon size={15} />
                            </span>
                            <span className="brief-copy">
                              <strong>{item.title}</strong>
                              <small>{item.detail}</small>
                            </span>
                            <span className="brief-when">{item.when}</span>
                            <ArrowRight size={14} className="brief-go" aria-hidden="true" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
          </div>
          <footer className="brief-foot">
            <small>Shows once a day. Find these any time under the bell.</small>
            <button type="button" className="button button-outline" onClick={onOpenAll}>
              Open all notifications
            </button>
            <button type="button" className="button button-primary" onClick={onClose}>
              Got it
            </button>
          </footer>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
