"use client";

import { useSyncExternalStore } from "react";
import { CardBlock, SelectField } from "@/components/field";
import { Button } from "@/components/ui/button";
import { categoryInfo, CURRENCIES, CURRENCY_SYMBOL } from "@/lib/categories";
import {
  readBillPerson,
  readDisplayCurrency,
  saveBillPerson,
  saveDisplayCurrency,
  subscribeDisplayPrefs,
} from "@/lib/display-prefs";
import { displayedAmount, expenseAmountIn, formatCurrencyAmount, formatDate } from "@/lib/format";
import { CARLOS, JOAO } from "@/lib/household";
import {
  groupBillByCategory,
  shownLineAmount,
  payerTotals,
  personBill,
  personBillText,
  whatsappUrl,
} from "@/lib/settle";
import { useStore } from "@/lib/store";
import type { Currency } from "@/lib/types";

export default function SummaryPage() {
  const { trip, data, showToast } = useStore();
  const currency = useSyncExternalStore(subscribeDisplayPrefs, readDisplayCurrency, () => "EUR" as Currency);
  const person = useSyncExternalStore(subscribeDisplayPrefs, readBillPerson, () => CARLOS);
  const expenses = trip?.expenses ?? [];
  const paid = expenses
    .filter((item) => item.status === "paid")
    .reduce((sum, item) => sum + expenseAmountIn(item, currency, data.rates), 0);
  const forecast = expenses
    .filter((item) => item.status === "forecast")
    .reduce((sum, item) => sum + expenseAmountIn(item, currency, data.rates), 0);
  const total = paid + forecast;
  const percent = total > 0 ? Math.round((paid / total) * 100) : 0;

  const personTotals = payerTotals(expenses, data.rates);
  const payerOrder = [CARLOS, JOAO, ...Object.keys(personTotals).filter((name) => name !== CARLOS && name !== JOAO)];

  const byCategory: Record<string, { paid: number; forecast: number; count: number; items: typeof expenses }> = {};
  expenses.forEach((expense) => {
    if (!byCategory[expense.cat]) {
      byCategory[expense.cat] = { paid: 0, forecast: 0, count: 0, items: [] };
    }
    byCategory[expense.cat][expense.status] += displayedAmount(expenseAmountIn(expense, currency, data.rates));
    byCategory[expense.cat].count += 1;
    byCategory[expense.cat].items.push(expense);
  });
  const sorted = Object.entries(byCategory).sort(
    (a, b) => b[1].paid + b[1].forecast - (a[1].paid + a[1].forecast),
  );
  const lines = trip ? personBill(trip, person, data.rates) : [];
  const billGroups = groupBillByCategory(lines, currency, data.rates);
  const personTotal = lines.reduce((sum, line) => sum + shownLineAmount(line, currency, data.rates), 0);
  const money = (amount: number) => formatCurrencyAmount(amount, currency);

  function shareBill() {
    if (!trip) return;
    window.open(whatsappUrl(personBillText(trip, person, data.rates, currency)), "_blank", "noopener,noreferrer");
  }

  async function copyBill() {
    if (!trip) return;
    await navigator.clipboard.writeText(personBillText(trip, person, data.rates, currency));
    showToast("✓ Conta copiada");
  }

  return (
    <div>
      <div className="mb-3 grid grid-cols-4 gap-1.5">
        {CURRENCIES.map((item) => {
          const active = currency === item.value;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => saveDisplayCurrency(item.value)}
              className={`h-11 rounded-[12px] text-base font-extrabold ${
                active ? "bg-primary text-accent" : "bg-card text-primary shadow-[0_2px_12px_rgba(0,0,0,0.10)]"
              }`}
              aria-pressed={active}
              aria-label={item.label}
            >
              {CURRENCY_SYMBOL[item.value]}
            </button>
          );
        })}
      </div>

      <div className="mb-3 grid grid-cols-2 gap-2.5">
        <div className="rounded-[14px] bg-gradient-to-br from-[#e8f5e9] to-[#c8e6c9] p-3.5 text-center">
          <p className="text-[10px] font-bold tracking-[0.08em] text-[#555] uppercase">Pago</p>
          <p className="mt-1 text-xl font-extrabold text-primary">{money(paid)}</p>
        </div>
        <div className="rounded-[14px] bg-gradient-to-br from-[#fff3e0] to-[#ffe0b2] p-3.5 text-center">
          <p className="text-[10px] font-bold tracking-[0.08em] text-[#555] uppercase">Previsto</p>
          <p className="mt-1 text-xl font-extrabold text-[#e67e22]">{money(forecast)}</p>
        </div>
      </div>

      <CardBlock>
        <SelectField
          value={person}
          onChange={(event) => saveBillPerson(event.target.value)}
          aria-label="Pessoa da conta"
        >
          <option value={CARLOS}>{CARLOS}</option>
          <option value={JOAO}>{JOAO}</option>
        </SelectField>
        <div className="mt-3 space-y-3">
          {billGroups.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">Sem despesas a pagar.</p>
          ) : (
            billGroups.map((group) => (
              <div key={group.id}>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <p className="text-[13px] font-bold text-primary">
                    {group.category.icon} {group.category.name}
                  </p>
                  <p className="text-[12px] font-bold text-[#1565c0]">
                    {formatCurrencyAmount(group.total, currency)}
                  </p>
                </div>
                <div className="space-y-2">
                  {group.items.map((line) => (
                    <div key={line.expense.id} className="border-b border-[#f0f0f0] pb-2 last:border-0">
                      <p className="text-[13px] font-semibold">
                        {group.category.icon} {line.expense.desc}
                      </p>
                      <p className="mt-0.5 text-[12px] text-muted-foreground">
                        {formatDate(line.expense.date)} ·{" "}
                        <span className="font-bold text-[#1a6b4a]">
                          {formatCurrencyAmount(shownLineAmount(line, currency, data.rates), currency)}
                        </span>
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
        <p className="mt-3 text-sm font-extrabold text-primary">
          Total {person}: {formatCurrencyAmount(personTotal, currency)}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button className="h-11" onClick={shareBill}>
            WhatsApp
          </Button>
          <Button variant="secondary" className="h-11" onClick={() => void copyBill()}>
            Copiar conta
          </Button>
        </div>
      </CardBlock>

      {expenses.length > 0 ? (
        <CardBlock title="Quem paga">
          {payerOrder.map((name) => {
            const totals = personTotals[name] ?? { eur: 0, count: 0 };
            const shown = trip
              ? personBill(trip, name, data.rates).reduce(
                  (sum, line) => sum + shownLineAmount(line, currency, data.rates),
                  0,
                )
              : 0;
            return (
              <div
                key={name}
                className="flex items-center justify-between border-b border-[#f0f0f0] py-1.5 last:border-0"
              >
                <span className="text-[13px] font-medium">👤 {name}</span>
                <span className="text-[13px] font-bold text-[#1565c0]">
                  {formatCurrencyAmount(shown, currency)} ({totals.count} desp.)
                </span>
              </div>
            );
          })}
          <p className="mt-2 text-[11px] text-muted-foreground">
            Total das despesas lançadas: {money(total)}
          </p>
        </CardBlock>
      ) : null}

      <CardBlock>
        <div className="mb-1.5 flex justify-between text-[11px] text-muted-foreground">
          <span>Orçamento executado</span>
          <span>{percent}%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded bg-[#e0e0e0]">
          <div
            className="h-full rounded bg-gradient-to-r from-[#2d9e6e] to-[#f0c040] transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>
        <p className="mt-1 text-center text-[11px] text-muted-foreground">
          Pago ÷ (Pago + Previsto)
        </p>
      </CardBlock>

      <CardBlock title="Por Categoria">
        {sorted.length === 0 ? (
          <div className="py-5 text-center text-muted-foreground">
            <div className="mb-2 text-4xl">📊</div>
            <p className="text-sm">Sem despesas ainda</p>
          </div>
        ) : (
          sorted.map(([id, values]) => {
            const cat = categoryInfo(id);
            const catTotal = values.paid + values.forecast;
            const share = total > 0 ? Math.round((catTotal / total) * 100) : 0;
            const items = [...values.items].sort(
              (a, b) => a.date.localeCompare(b.date) || a.desc.localeCompare(b.desc),
            );
            return (
              <div key={id} className="border-b border-[#f0f0f0] py-2 last:border-0">
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex size-9 shrink-0 items-center justify-center rounded-[11px] text-[17px]"
                    style={{ background: cat.color }}
                  >
                    {cat.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold">
                      {cat.icon} {cat.name}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {values.count} lançamento{values.count > 1 ? "s" : ""} · {share}% do total
                    </p>
                    <div className="mt-1 h-1 overflow-hidden rounded bg-[#e0e0e0]">
                      <div
                        className="h-full rounded bg-gradient-to-r from-[#2d9e6e] to-[#f0c040]"
                        style={{ width: `${share}%` }}
                      />
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold text-primary">{money(catTotal)}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {values.paid > 0 ? (
                        <span className="text-[#1a6b4a]">✓{money(values.paid)}</span>
                      ) : null}{" "}
                      {values.forecast > 0 ? (
                        <span className="text-[#e67e22]">⏳{money(values.forecast)}</span>
                      ) : null}
                    </p>
                  </div>
                </div>
                <div className="mt-2 space-y-1.5 pl-1">
                  {items.map((expense) => (
                    <div key={expense.id} className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[12px] font-semibold">
                          {cat.icon} {expense.desc}
                        </p>
                        <p className="text-[11px] text-muted-foreground">{formatDate(expense.date)}</p>
                      </div>
                      <p className="shrink-0 text-[12px] font-bold text-[#1a6b4a]">
                        {money(displayedAmount(expenseAmountIn(expense, currency, data.rates)))}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </CardBlock>
    </div>
  );
}
