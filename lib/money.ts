export const MAX_PAISA = 99_999_999_999;

export function parseMoneyInput(value: string | number): number {
  const text = typeof value === "number" ? String(value) : value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) {
    throw new Error("Enter a positive amount with no more than 2 decimal places.");
  }
  const [whole, fraction = ""] = text.split(".");
  const paisa = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(paisa) || paisa <= 0) {
    throw new Error("Amount must be greater than zero.");
  }
  if (paisa > MAX_PAISA) throw new Error("Amount is over the allowed limit.");
  return paisa;
}

export function formatPaisa(paisa: number) {
  if (!Number.isSafeInteger(paisa)) throw new Error("Invalid paisa value.");
  const amount = new Intl.NumberFormat("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(paisa / 100);
  return `৳${amount}`;
}

export function parseOpeningBalanceInput(value: string | number): number {
  const text = typeof value === "number" ? String(value) : value.trim();
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(text)) {
    throw new Error("Enter an amount with no more than 2 decimal places.");
  }
  const negative = text.startsWith("-");
  const unsigned = negative ? text.slice(1) : text;
  const [whole, fraction = ""] = unsigned.split(".");
  const paisa = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(paisa) || paisa > MAX_PAISA) {
    throw new Error("Opening balance is over the allowed limit.");
  }
  return negative ? -paisa : paisa;
}

export function calculateRunningBalance(
  openingBalancePaisa: number,
  incomePaisa: number,
  expensePaisa: number,
) {
  return openingBalancePaisa + incomePaisa - expensePaisa;
}
