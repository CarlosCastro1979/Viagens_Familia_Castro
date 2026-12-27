import type { Currency } from "@/lib/types";
import { CARLOS, JOAO } from "@/lib/household";

const CURRENCY_KEY = "familia_castro_display_currency";
const PERSON_KEY = "familia_castro_bill_person";
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribeDisplayPrefs(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function readDisplayCurrency(): Currency {
  if (typeof window === "undefined") return "EUR";
  const raw = localStorage.getItem(CURRENCY_KEY);
  return raw === "BRL" || raw === "AUD" || raw === "USD" || raw === "EUR" ? raw : "EUR";
}

export function readBillPerson() {
  if (typeof window === "undefined") return CARLOS;
  return localStorage.getItem(PERSON_KEY) === JOAO ? JOAO : CARLOS;
}

export function saveDisplayCurrency(currency: Currency) {
  localStorage.setItem(CURRENCY_KEY, currency);
  emit();
}

export function saveBillPerson(person: string) {
  localStorage.setItem(PERSON_KEY, person);
  emit();
}
