// Engine warnings in plain words (copy from docs/03 where it gives it).
import { formatDay } from "@/lib/dates-format";
import type { MonthWarning, PaycheckWarning } from "@/lib/engine";
import { formatCAD } from "@/lib/money";

const CHANNEL = { reserve: "bills reserve", fun: "fun", pond: "safety pond", extraDebt: "extra debt", savings: "savings" } as const;

export function describeMonthWarning(w: MonthWarning): string {
  switch (w.kind) {
    case "poolShort":
      return `Your bills pool is ${formatCAD(w.shortCents)} short for this month's early bills.`;
    case "poolBuilding":
      return `Building your bills pool: ${formatCAD(w.toGoCents)} to go`;
  }
}

export function describePaycheckWarning(w: PaycheckWarning): string {
  switch (w.kind) {
    case "catchingUp":
      return `Catching up ${formatCAD(w.cents)} for ${w.billName}`;
    case "essentialsShort":
      return `Essentials short ${formatCAD(w.shortCents)} this week`;
    case "funPaused":
      return `Fun paused: ${formatCAD(w.topUpCents)} goes to the bills pool for ${w.billName} on ${formatDay(w.billDate)}`;
    case "paycheckShortfall":
      return `This paycheck is ${formatCAD(w.shortCents)} short of its bills share${w.carriedTo ? `; the next one on ${formatDay(w.carriedTo)} makes it up` : ""}`;
    case "smallRemainder":
      return "Not much left after bills this time";
    case "overrideCapped":
      return `Your ${CHANNEL[w.channel]} change was capped at ${formatCAD(w.appliedCents)} (you asked for ${formatCAD(w.wantedCents)})`;
  }
}
