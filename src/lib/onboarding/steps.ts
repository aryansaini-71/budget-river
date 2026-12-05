// Onboarding steps 3–7 (docs/02). Steps 1–2 (statement upload) arrive in M4.
// profiles.onboarding_step = the next step to do; 8 = finished (first river).
export const STEPS = {
  income: { number: 3, title: "Income", path: "/onboarding/income", next: "/onboarding/expenses", back: null },
  expenses: { number: 4, title: "Fixed expenses", path: "/onboarding/expenses", next: "/onboarding/accounts", back: "/onboarding/income" },
  accounts: { number: 5, title: "Accounts & cards", path: "/onboarding/accounts", next: "/onboarding/debts", back: "/onboarding/expenses" },
  debts: { number: 6, title: "Debts", path: "/onboarding/debts", next: "/onboarding/start", back: "/onboarding/accounts" },
  start: { number: 7, title: "Starting balance", path: "/onboarding/start", next: "/river", back: "/onboarding/debts" },
} as const;

export type StepSlug = keyof typeof STEPS;
export const FINISHED_STEP = 8;

/** Where to resume: the first step not done yet, or the river when finished. */
export function resumePath(onboardingStep: number): string {
  const step = Object.values(STEPS).find((s) => s.number >= onboardingStep);
  return onboardingStep >= FINISHED_STEP || !step ? "/river" : step.path;
}
