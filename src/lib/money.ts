// Money helpers. All money in this app is an integer number of cents.
// This is the only file that turns cents into display text (formatCAD).

function assertInt(n: number, name: string) {
  if (!Number.isSafeInteger(n)) {
    throw new Error(`${name} must be a whole number of cents, got ${n}`);
  }
}

/** a ÷ b, rounded down (toward −∞). Exact for any safe integers. */
export function floorDiv(a: number, b: number): number {
  assertInt(a, "a");
  assertInt(b, "b");
  if (b === 0) throw new Error("division by zero");
  const q = Math.trunc(a / b);
  const r = a - q * b;
  return r !== 0 && r < 0 !== b < 0 ? q - 1 : q;
}

/** a ÷ b, rounded up (toward +∞). Exact for any safe integers. */
export function ceilDiv(a: number, b: number): number {
  return -floorDiv(-a, b);
}

function mulDiv(a: number, m: number, d: number, mode: "floor" | "ceil"): number {
  assertInt(a, "a");
  assertInt(m, "m");
  assertInt(d, "d");
  if (d === 0) throw new Error("division by zero");
  // BigInt: whole numbers of any size, so a × m can't overflow.
  const num = BigInt(a) * BigInt(m);
  const den = BigInt(d);
  let q = num / den; // BigInt division truncates toward 0
  const r = num % den;
  if (r !== BigInt(0)) {
    const positive = num < BigInt(0) === den < BigInt(0);
    if (mode === "ceil" && positive) q += BigInt(1);
    if (mode === "floor" && !positive) q -= BigInt(1);
  }
  const result = Number(q);
  assertInt(result, "result");
  return result;
}

/** a × m ÷ d, rounded down. Use for splitting a remainder (fun, extra debt). */
export function mulDivFloor(a: number, m: number, d: number): number {
  return mulDiv(a, m, d, "floor");
}

/** a × m ÷ d, rounded up. Use for anything that funds bills or projects interest. */
export function mulDivCeil(a: number, m: number, d: number): number {
  return mulDiv(a, m, d, "ceil");
}

/**
 * Split `total` cents into `parts` amounts that add up exactly:
 * each part is ceil(total / parts) and the last one takes what's left.
 * e.g. 1000 into 3 → [334, 334, 332].
 */
export function splitEvenly(total: number, parts: number): number[] {
  assertInt(total, "total");
  if (parts <= 0) return [];
  const each = ceilDiv(total, parts);
  const out: number[] = [];
  let left = total;
  for (let i = 0; i < parts; i++) {
    const amount = i === parts - 1 ? left : Math.min(each, Math.max(left, 0));
    out.push(amount);
    left -= amount;
  }
  return out;
}

/** "12.34" → 1234. Parses the text directly, never through a float. */
export function toCents(input: string): number {
  const cleaned = input.trim().replace(/[$,\s]/g, "");
  const match = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) throw new Error(`Not a valid amount: "${input}"`);
  const [, minus, dollars, cents = ""] = match;
  const value = Number(dollars) * 100 + Number(cents.padEnd(2, "0"));
  assertInt(value, "amount");
  return minus ? -value : value;
}

/** 123456 → "$1,234.56". Display only. */
export function formatCAD(cents: number): string {
  assertInt(cents, "cents");
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const rest = (abs % 100).toString().padStart(2, "0");
  return `${sign}$${dollars}.${rest}`;
}

/** 123456 → "1234.56", 70000 → "700", null → "": a form field's starting value. */
export function toDollarInput(cents: number | null): string {
  if (cents === null) return "";
  assertInt(cents, "cents");
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const rest = abs % 100;
  return `${sign}${Math.floor(abs / 100)}${rest ? `.${rest.toString().padStart(2, "0")}` : ""}`;
}
