import { formatEUR, formatOriginal, toEUR } from "@/lib/format";
import type { Currency, Rates, Split } from "@/lib/types";

export type ShareDraft = { person: string; amount: number };

export function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function seedEqualAmounts(total: number, people: string[]) {
  const amounts: Record<string, string> = {};
  if (people.length === 0) return amounts;
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / people.length);
  people.forEach((person, index) => {
    const share = index === people.length - 1 ? cents - base * (people.length - 1) : base;
    amounts[person] = (share / 100).toFixed(2);
  });
  return amounts;
}

export function sharesTotal(people: string[], amounts: Record<string, string>) {
  return roundMoney(
    people.reduce((sum, person) => sum + (Number(amounts[person]) || 0), 0),
  );
}

export function equalSplit(
  people: string[],
  total: number,
  currency: Currency,
  rates: Rates,
): Split {
  const shareOrig = total / people.length;
  return {
    persons: people,
    shareOrig,
    shareCurrency: currency,
    shareEUR: toEUR(shareOrig, currency, rates),
  };
}

export function manualSplit(
  people: string[],
  amounts: Record<string, string>,
  currency: Currency,
  rates: Rates,
): Split {
  const shares: ShareDraft[] = people.map((person) => ({
    person,
    amount: roundMoney(Number(amounts[person]) || 0),
  }));
  const shareOrig = shares[0]?.amount ?? 0;
  return {
    persons: people,
    shares,
    shareOrig,
    shareCurrency: currency,
    shareEUR: toEUR(shareOrig, currency, rates),
  };
}

export function splitFromForm(input: {
  enabled: boolean;
  manual: boolean;
  people: string[];
  total: number;
  amounts: Record<string, string>;
  currency: Currency;
  rates: Rates;
}): Split | null {
  if (!input.enabled || input.people.length === 0) return null;
  if (input.manual) {
    return manualSplit(input.people, input.amounts, input.currency, input.rates);
  }
  return equalSplit(input.people, input.total, input.currency, input.rates);
}

export function isManualSplit(split: Split | null | undefined) {
  return Boolean(split?.shares?.length);
}

/** What each person owes. Equal splits keep the stored euro share. */
export function splitContributions(split: Split, rates: Rates) {
  if (split.shares?.length) {
    return split.shares.map((share) => ({
      person: share.person,
      eur: toEUR(share.amount, split.shareCurrency, rates),
    }));
  }
  return split.persons.map((person) => ({
    person,
    eur: split.shareEUR,
  }));
}

export function splitSummary(split: Split) {
  if (split.shares?.length) {
    return split.shares
      .map((share) => `${share.person} ${formatOriginal(share.amount, split.shareCurrency)}`)
      .join(" · ");
  }
  return `Tua parte: ${formatOriginal(split.shareOrig, split.shareCurrency)} = ${formatEUR(split.shareEUR)} · ${split.persons.join(", ")}`;
}
