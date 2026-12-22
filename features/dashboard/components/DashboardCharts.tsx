"use client";

import {
  ArcElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from "chart.js";
import { Doughnut, Line } from "react-chartjs-2";

ChartJS.register(ArcElement, CategoryScale, Legend, LineElement, LinearScale, PointElement, Tooltip);

export function CategoryDoughnut({
  categories,
}: {
  categories: Array<{ name: string; color: string; total: number }>;
}) {
  if (categories.length === 0) {
    return <p className="text-secondary mb-0">No expense data for this month.</p>;
  }
  return (
    <Doughnut
      data={{
        labels: categories.map((category) => category.name),
        datasets: [{
          data: categories.map((category) => category.total / 100),
          backgroundColor: categories.map((category) => category.color),
          borderWidth: 1,
        }],
      }}
      options={{ maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } }}
    />
  );
}

export function TrendChart({
  rows,
}: {
  rows: Array<{ month: string; income: number; expense: number }>;
}) {
  return (
    <Line
      data={{
        labels: rows.map((row) => row.month),
        datasets: [
          { label: "Income", data: rows.map((row) => row.income / 100), borderColor: "#198754", backgroundColor: "#198754" },
          { label: "Expense", data: rows.map((row) => row.expense / 100), borderColor: "#dc3545", backgroundColor: "#dc3545" },
        ],
      }}
      options={{ maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } }}
    />
  );
}
