"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatEUR, formatOriginal, toEUR } from "@/lib/format";
import { roundMoney, sharesTotal } from "@/lib/split";
import type { Currency, Rates } from "@/lib/types";

export function SplitEditor({
  people,
  selected,
  onTogglePerson,
  total,
  currency,
  rates,
  manual,
  onManual,
  amounts,
  onAmount,
  newPerson,
  onNewPerson,
  onAddPerson,
  splitOn,
  onToggleSplit,
}: {
  people: string[];
  selected: Record<string, boolean>;
  onTogglePerson: (person: string) => void;
  total: number;
  currency: Currency;
  rates: Rates;
  manual: boolean;
  onManual: (manual: boolean) => void;
  amounts: Record<string, string>;
  onAmount: (person: string, value: string) => void;
  newPerson: string;
  onNewPerson: (value: string) => void;
  onAddPerson: () => void;
  splitOn: boolean;
  onToggleSplit: () => void;
}) {
  const activePeople = people.filter((person) => selected[person] !== false);
  const sum = sharesTotal(activePeople, amounts);
  const gap = roundMoney(total - sum);

  return (
    <div>
      <p className="mb-2.5 text-[13px] text-muted-foreground">
        Partes iguais por defeito. Ajusta à mão quando as partes são diferentes.
      </p>
      <div className="mb-3 flex items-center gap-2.5">
        <div className="flex-1 text-sm font-semibold">Dividir esta despesa?</div>
        <button
          type="button"
          onClick={onToggleSplit}
          className="relative h-[26px] w-12 shrink-0 rounded-[13px]"
          aria-label="Dividir esta despesa"
          aria-pressed={splitOn}
          style={{ background: splitOn ? "#2d9e6e" : "#ddd" }}
        >
          <span
            className="absolute top-0.5 size-[22px] rounded-full bg-white shadow"
            style={{ left: splitOn ? 24 : 2 }}
          />
        </button>
      </div>

      {splitOn ? (
        <div>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onManual(false)}
              className={`h-9 rounded-lg text-xs font-semibold ${
                manual ? "bg-white text-muted-foreground ring-1 ring-[#e0e0e0]" : "bg-primary text-white"
              }`}
            >
              Partes iguais
            </button>
            <button
              type="button"
              onClick={() => onManual(true)}
              className={`h-9 rounded-lg text-xs font-semibold ${
                manual ? "bg-primary text-white" : "bg-white text-muted-foreground ring-1 ring-[#e0e0e0]"
              }`}
            >
              Ajustar à mão
            </button>
          </div>
          <p className="mb-2 text-[11px] font-bold tracking-[0.07em] text-muted-foreground uppercase">
            Pessoas que participam
          </p>
          {people.length === 0 ? (
            <p className="py-2 text-[13px] text-muted-foreground">
              Adiciona pessoas para dividir
            </p>
          ) : (
            <div>
              {people.map((person) => {
                const on = selected[person] !== false;
                return (
                  <div
                    key={person}
                    className="flex items-center gap-2 border-b border-[#f5f5f5] py-1.5 last:border-0"
                  >
                    <button
                      type="button"
                      onClick={() => onTogglePerson(person)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span
                        className={`flex size-[22px] shrink-0 items-center justify-center rounded-md border-2 text-xs text-white ${
                          on ? "border-[#2d9e6e] bg-[#2d9e6e]" : "border-[#e0e0e0]"
                        }`}
                      >
                        {on ? "✓" : ""}
                      </span>
                      <span className="truncate text-sm font-medium">{person}</span>
                    </button>
                    {manual && on ? (
                      <Input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        aria-label={`Parte de ${person}`}
                        value={amounts[person] ?? ""}
                        onChange={(event) => onAmount(person, event.target.value)}
                        placeholder="0.00"
                        className="h-9 w-24 bg-white text-right text-sm"
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
          <div className="mt-2.5 flex gap-2">
            <Input
              value={newPerson}
              onChange={(event) => onNewPerson(event.target.value)}
              placeholder="Adicionar pessoa..."
              className="h-10 flex-1 bg-[#fafafa]"
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  onAddPerson();
                }
              }}
            />
            <Button className="h-10 w-11 text-xl" onClick={onAddPerson}>
              +
            </Button>
          </div>
          {activePeople.length > 0 && total > 0 && !manual ? (
            <div className="mt-2.5 rounded-lg bg-[#e3f2fd] px-2.5 py-2 text-xs text-[#1565c0]">
              <strong>
                Divisão igual entre {activePeople.length} pessoa
                {activePeople.length > 1 ? "s" : ""}:
              </strong>
              <br />
              {activePeople.map((person) => {
                const share = total / activePeople.length;
                return (
                  <span key={person}>
                    👤 {person}:{" "}
                    <strong>
                      {formatOriginal(share, currency)} ({formatEUR(toEUR(share, currency, rates))})
                    </strong>
                    <br />
                  </span>
                );
              })}
            </div>
          ) : null}
          {manual && activePeople.length > 0 ? (
            <p
              className={`mt-2.5 rounded-lg px-2.5 py-2 text-xs ${
                gap === 0 ? "bg-[#e8f5e9] text-[#1a6b4a]" : "bg-[#fff3e0] text-[#e67e22]"
              }`}
            >
              Soma {formatOriginal(sum, currency)}
              {gap === 0
                ? " · as partes fecham o total."
                : gap > 0
                  ? ` · falta ${formatOriginal(gap, currency)}.`
                  : ` · passa o total em ${formatOriginal(-gap, currency)}.`}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
