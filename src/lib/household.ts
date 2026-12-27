import { equalSplit } from "@/lib/split";
import type { AppData, Rates, Split, Trip } from "@/lib/types";

export const CARLOS = "Carlos";
export const JOAO = "João";
export const HOUSEHOLD = [CARLOS, JOAO];

const REMOVED = new Set(["Mulher", "Marta"]);

function sameList(a: string[], b: string[]) {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

export function householdPersons(persons: string[] | undefined) {
  const kept = (persons ?? []).filter((person) => !REMOVED.has(person));
  const next = [...HOUSEHOLD];
  for (const person of kept) {
    if (!next.includes(person)) next.push(person);
  }
  return next;
}

export function stripPersonFromSplit(split: Split | null, person: string, rates: Rates): Split | null {
  if (!split) return null;
  const persons = split.persons.filter((name) => name !== person);
  const shares = split.shares?.filter((share) => share.person !== person);
  const removed =
    persons.length !== split.persons.length ||
    (split.shares?.length ?? 0) !== (shares?.length ?? 0);
  if (!removed) return split;
  if (shares?.length) {
    return {
      ...split,
      persons: persons.length ? persons : shares.map((share) => share.person),
      shares,
    };
  }
  if (persons.length === 0) return null;
  const totalOrig = split.shareOrig * split.persons.length;
  return equalSplit(persons, totalOrig, split.shareCurrency, rates);
}

export function stripRemovedFromSplit(split: Split | null, rates: Rates): Split | null {
  let next = split;
  for (const person of REMOVED) next = stripPersonFromSplit(next, person, rates);
  return next;
}

export function withHousehold(data: AppData): { data: AppData; changed: boolean } {
  let changed = false;
  const trips = data.trips.map((trip) => {
    const persons = householdPersons(trip.persons);
    let tripChanged = !sameList(persons, trip.persons ?? []);
    const expenses = trip.expenses.map((expense) => {
      const split = stripRemovedFromSplit(expense.split, data.rates);
      if (split === expense.split) return expense;
      tripChanged = true;
      return { ...expense, split };
    });
    if (!tripChanged) return trip;
    changed = true;
    return { ...trip, persons, expenses } satisfies Trip;
  });
  return { data: changed ? { ...data, trips } : data, changed };
}
