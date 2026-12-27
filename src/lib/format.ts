import { CURRENCY_SYMBOL } from "@/lib/categories";
import type { Currency, Rates } from "@/lib/types";

export function toEUR(amount: number, currency: Currency, rates: Rates) {
  return currency === "EUR" ? amount : amount * (rates[currency] || 1);
}

export function formatEUR(value: number) {
  return `€ ${value
    .toFixed(2)
    .replace(".", ",")
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

export function formatOriginal(amount: number, currency: Currency) {
  return `${CURRENCY_SYMBOL[currency]} ${amount.toFixed(2).replace(".", ",")}`;
}

export function toBRL(eur: number, rates: Rates) {
  const rate = rates.BRL || 0.16;
  return rate ? eur / rate : 0;
}

export function fromEUR(eur: number, currency: Currency, rates: Rates) {
  if (currency === "EUR") return eur;
  const rate = rates[currency] || (currency === "BRL" ? 0.16 : currency === "AUD" ? 0.6 : 0.92);
  return rate ? eur / rate : 0;
}

export function formatCurrencyAmount(amount: number, currency: Currency) {
  return `${CURRENCY_SYMBOL[currency]} ${amount
    .toFixed(2)
    .replace(".", ",")
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

export function formatMoney(eur: number, currency: Currency, rates: Rates) {
  return formatCurrencyAmount(fromEUR(eur, currency, rates), currency);
}

export function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Same cents the screen shows, so category lines add up to the printed total. */
export function displayedAmount(value: number) {
  return Number(value.toFixed(2));
}

export function expenseAmountIn(
  expense: { amount: number; currency: Currency; eur: number },
  currency: Currency,
  rates: Rates,
) {
  if (expense.currency === currency) return expense.amount;
  if (currency === "EUR") return expense.eur;
  return fromEUR(expense.eur, currency, rates);
}

export function formatBRL(value: number) {
  return `R$ ${value
    .toFixed(2)
    .replace(".", ",")
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

export function formatDate(value: string) {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

export function tripDateRange(start: string, end: string) {
  if (start && end) return `${formatDate(start)} → ${formatDate(end)}`;
  if (start) return `${formatDate(start)} →`;
  return "Sem datas";
}

export function todayISO() {
  return new Date().toISOString().slice(0, 10);
}
