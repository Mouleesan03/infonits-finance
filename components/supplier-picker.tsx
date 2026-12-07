'use client';

import { useId, useRef, useState } from 'react';
import { Building2, Check, HardHat, Plus, Printer, UserRound } from 'lucide-react';
import { formatCompactMoney } from '@/lib/format';
import type { KnownSupplier, SupplierKind } from '@/lib/project-costs';

const kindIcon: Record<SupplierKind, typeof Printer> = {
  Person: UserRound,
  Worker: HardHat,
  Printer,
  Company: Building2,
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** What one supplier got this month and what is still owed to them. */
export function supplierStats(supplier: KnownSupplier) {
  return [
    supplier.monthOrders
      ? `${plural(supplier.monthOrders, 'order')} this month · ${formatCompactMoney(supplier.monthCost)}`
      : `${plural(supplier.orders, 'order')} so far`,
    supplier.due > 0 ? `${formatCompactMoney(supplier.due)} to pay` : 'Nothing to pay',
  ].join(' · ');
}

/**
 * Picks a printer, person or company used before, or takes a new name. The list shows how
 * many orders each one got this month and what you still owe them.
 */
export function SupplierPicker({
  value,
  suppliers,
  placeholder,
  onChange,
}: {
  value: string;
  suppliers: KnownSupplier[];
  placeholder?: string;
  /** The typed or picked name, with the supplier's kind when it is one already used. */
  onChange: (name: string, kind?: SupplierKind) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const needle = value.trim().toLowerCase();
  const exact = suppliers.find((item) => item.name.toLowerCase() === needle);
  const matches = suppliers.filter((item) => !needle || item.name.toLowerCase().includes(needle));
  const options = [
    ...matches.slice(0, 8),
    ...(needle && !exact ? [{ name: value.trim(), isNew: true as const }] : []),
  ];
  const pick = (index: number) => {
    const option = options[index];
    if (!option) return;
    if ('isNew' in option) onChange(option.name);
    else onChange(option.name, option.kind);
    setOpen(false);
  };

  return (
    <div className="sp-picker">
      <input
        ref={input}
        role="combobox"
        aria-expanded={open && options.length > 0}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        aria-label="Who does it"
        autoComplete="off"
        value={value}
        placeholder={
          placeholder ??
          (suppliers.length ? 'Pick or type a name' : 'Name of person, printer or company')
        }
        onFocus={() => {
          setActive(0);
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          const name = event.target.value;
          const known = suppliers.find(
            (item) => item.name.toLowerCase() === name.trim().toLowerCase(),
          );
          onChange(name, known?.kind);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
            setActive((index) => Math.min(options.length - 1, index + 1));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActive((index) => Math.max(0, index - 1));
          } else if (event.key === 'Enter' && open && options.length) {
            event.preventDefault();
            pick(active);
          } else if (event.key === 'Escape' && open) {
            event.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {open && options.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="sp-list">
          {options.map((option, index) => {
            const isNew = 'isNew' in option;
            const Icon = isNew ? Plus : kindIcon[option.kind];
            const selected = !isNew && option.name.toLowerCase() === needle;
            return (
              <li
                key={isNew ? 'new' : option.name}
                id={`${id}-${index}`}
                role="option"
                aria-selected={index === active}
                className={index === active ? 'is-active' : ''}
                // Keep focus in the field so the pick lands before blur closes the list.
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => pick(index)}
              >
                <span className={`sp-icon${isNew ? ' is-new' : ''}`}>
                  <Icon size={14} aria-hidden="true" />
                </span>
                <span className="sp-text">
                  <b>{isNew ? `Add "${option.name}"` : option.name}</b>
                  <small>
                    {isNew ? 'New supplier' : `${option.kind} · ${supplierStats(option)}`}
                  </small>
                </span>
                {selected && <Check size={14} className="sp-check" aria-hidden="true" />}
              </li>
            );
          })}
        </ul>
      )}
      {exact && !open && <small className="sp-stats">{supplierStats(exact)}</small>}
    </div>
  );
}
