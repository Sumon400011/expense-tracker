export type TelegramSavedItem = {
  amount: number;
  type: "income" | "expense";
  categoryName: string;
  txnDate: string;
  note: string;
};

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function formatAmount(paisa: number) {
  const amount = (paisa / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `৳${amount}`;
}

function formatDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${parsed.getUTCDate()} ${months[parsed.getUTCMonth()]} ${parsed.getUTCFullYear()}`;
}

export function formatSavedTransactions(
  items: TelegramSavedItem[],
  today: string,
) {
  const lines = [`✅ Saved ${items.length} transaction${items.length === 1 ? "" : "s"}`];

  let expenseTotal = 0;
  let incomeTotal = 0;

  for (const item of items) {
    if (item.type === "expense") expenseTotal += item.amount;
    if (item.type === "income") incomeTotal += item.amount;

    const icon = item.type === "expense" ? "💸" : "💰";
    const typeLabel = item.type === "expense" ? "Expense" : "Income";
    const dateLabel = item.txnDate !== today
      ? ` • ${formatDate(item.txnDate)}`
      : "";
    const note = item.note.trim() || "No note";

    lines.push(
      `${icon} <b>${escapeHtml(formatAmount(item.amount))}</b> — ${escapeHtml(item.categoryName)}${dateLabel}`,
      `   ${typeLabel} • ${escapeHtml(note)}`,
    );
  }

  if (items.length > 1) {
    lines.push("");
    lines.push(`Expenses: <b>${formatAmount(expenseTotal)}</b>`);
    lines.push(`Income: <b>${formatAmount(incomeTotal)}</b>`);
  }

  return lines.join("\n");
}
