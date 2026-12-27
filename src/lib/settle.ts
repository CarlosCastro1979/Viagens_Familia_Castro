import { categoryInfo } from "@/lib/categories";
import { displayedAmount, formatCurrencyAmount, formatDate, fromEUR, toBRL, toEUR } from "@/lib/format";
import { CARLOS, JOAO } from "@/lib/household";
import { splitContributions } from "@/lib/split";
import type { Currency, Expense, Rates, Split, Trip } from "@/lib/types";

export { CARLOS, JOAO };

export function personShareAmount(split: Split, person: string, rates: Rates) {
  if (split.shares?.length) {
    const share = split.shares.find((item) => item.person === person);
    if (!share) return { orig: 0, eur: 0 };
    return { orig: share.amount, eur: toEUR(share.amount, split.shareCurrency, rates) };
  }
  if (!split.persons.includes(person)) return { orig: 0, eur: 0 };
  return { orig: split.shareOrig, eur: split.shareEUR };
}

export function personShareBRL(split: Split, person: string, rates: Rates) {
  const share = personShareAmount(split, person, rates);
  if (split.shareCurrency === "BRL" && share.orig) return share.orig;
  return toBRL(share.eur, rates);
}

export type PersonBillLine = {
  expense: Expense;
  shareOrig: number;
  shareCurrency: Currency;
  shareEUR: number;
  shareBRL: number;
};

export function lineAmount(line: PersonBillLine, currency: Currency, rates: Rates) {
  if (currency === line.shareCurrency) return line.shareOrig;
  if (currency === "EUR") return line.shareEUR;
  if (currency === "BRL") return line.shareBRL;
  return fromEUR(line.shareEUR, currency, rates);
}

export function shownLineAmount(line: PersonBillLine, currency: Currency, rates: Rates) {
  return displayedAmount(lineAmount(line, currency, rates));
}

export function personBill(trip: Trip, person: string, rates: Rates): PersonBillLine[] {
  return trip.expenses
    .flatMap((expense) => {
      if (!expense.split) {
        if (person !== CARLOS) return [];
        return [{
          expense,
          shareOrig: expense.amount,
          shareCurrency: expense.currency,
          shareEUR: expense.eur,
          shareBRL: expense.currency === "BRL" ? expense.amount : toBRL(expense.eur, rates),
        }];
      }
      const involved =
        expense.split.persons.includes(person) ||
        expense.split.shares?.some((share) => share.person === person);
      if (!involved) return [];
      const share = personShareAmount(expense.split, person, rates);
      return [{
        expense,
        shareOrig: share.orig,
        shareCurrency: expense.split.shareCurrency,
        shareEUR: share.eur,
        shareBRL: personShareBRL(expense.split, person, rates),
      }];
    })
    .filter((line) => line.shareEUR > 0 || line.shareBRL > 0)
    .sort((a, b) => a.expense.date.localeCompare(b.expense.date) || a.expense.desc.localeCompare(b.expense.desc));
}

export function groupBillByCategory(lines: PersonBillLine[], currency: Currency, rates: Rates) {
  const groups = new Map<string, PersonBillLine[]>();
  for (const line of lines) {
    const key = line.expense.cat || "outros";
    const current = groups.get(key) ?? [];
    current.push(line);
    groups.set(key, current);
  }
  return [...groups.entries()]
    .map(([id, items]) => ({
      id,
      category: categoryInfo(id),
      items,
      total: items.reduce((sum, line) => sum + shownLineAmount(line, currency, rates), 0),
    }))
    .sort((a, b) => b.total - a.total || a.category.name.localeCompare(b.category.name));
}

export function personBillText(trip: Trip, person: string, rates: Rates, currency: Currency) {
  const lines = personBill(trip, person, rates);
  const total = lines.reduce((sum, line) => sum + shownLineAmount(line, currency, rates), 0);
  const body = groupBillByCategory(lines, currency, rates)
    .map((group) => {
      const items = group.items
        .map((line) => {
          const amount = shownLineAmount(line, currency, rates);
          return `${group.category.icon} ${line.expense.desc}\n${formatDate(line.expense.date)} · ${formatCurrencyAmount(amount, currency)}`;
        })
        .join("\n\n");
      return `${group.category.icon} ${group.category.name} · ${formatCurrencyAmount(group.total, currency)}\n\n${items}`;
    })
    .join("\n\n");

  return [
    `Conta ${trip.name} — ${person}`,
    "",
    body || "Sem despesas a pagar.",
    "",
    `Total a pagar: ${formatCurrencyAmount(total, currency)}`,
  ].join("\n");
}

export function whatsappUrl(text: string) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function joaoShareLabel(expense: Expense, rates: Rates) {
  if (!expense.split) return null;
  const involved =
    expense.split.persons.includes(JOAO) ||
    expense.split.shares?.some((share) => share.person === JOAO);
  if (!involved) return null;
  const amount = personShareBRL(expense.split, JOAO, rates);
  if (!amount) return null;
  return formatCurrencyAmount(amount, "BRL");
}

/** What each person pays across every launched expense. Unsplit expenses stay with Carlos. */
export function payerTotals(expenses: Expense[], rates: Rates) {
  const totals: Record<string, { eur: number; count: number }> = {
    [CARLOS]: { eur: 0, count: 0 },
    [JOAO]: { eur: 0, count: 0 },
  };

  for (const expense of expenses) {
    const shares = expense.split
      ? splitContributions(expense.split, rates)
      : [{ person: CARLOS, eur: expense.eur }];
    for (const share of shares) {
      if (!share.eur) continue;
      if (!totals[share.person]) totals[share.person] = { eur: 0, count: 0 };
      totals[share.person].eur += share.eur;
      totals[share.person].count += 1;
    }
  }

  return totals;
}
