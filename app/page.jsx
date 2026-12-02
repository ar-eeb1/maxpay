"use client";

import Link from "next/link";
import SidebarProvider from "@/components/SidebarProvider";
import { getNavigationPath } from "@/lib/paths";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

const currency = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "PKR",
  maximumFractionDigits: 0,
});

const tabs = [
  { id: "today", label: "Today’s Collection" },
  { id: "operator", label: "Operators Collection" },
  { id: "area", label: "Area Wise Today’s Collection" },
  { id: "promise", label: "Promise Date" },
  { id: "complaints", label: "Complain" },
  { id: "inventory", label: "Inventory" },
  { id: "expense", label: "Expense" },
  { id: "sales", label: "Sales" },
  { id: "balance-sheet", label: "Balance Sheet" },
];

const cardTones = {
  blue: "border-blue-100 bg-blue-50/60 text-blue-700",
  green: "border-emerald-100 bg-emerald-50/60 text-emerald-700",
  red: "border-rose-100 bg-rose-50/60 text-rose-700",
  amber: "border-amber-100 bg-amber-50/60 text-amber-700",
  violet: "border-violet-100 bg-violet-50/60 text-violet-700",
};

function localDateValue(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function localMonthValue(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonth(monthValue) {
  if (!monthValue) return "";
  const [year, month] = monthValue.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatBillMonth(month, year) {
  if (!month || !year) return "—";
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

async function loadDashboard(date, month) {
  const params = new URLSearchParams({ date, month });
  const response = await fetch(`/api/dashboard?${params}`);
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error || "Unable to load dashboard.");
  }
  return result.data;
}

function groupByBill(payments) {
  const groups = new Map();
  for (const payment of payments) {
    if (!payment.customer || !payment.bill) continue;
    const key = String(payment.bill._id);
    const group = groups.get(key) ?? {
      bill: payment.bill,
      customer: payment.customer,
      amountReceived: 0,
      amountApplied: 0,
      payments: [],
    };
    group.amountReceived += Number(payment.amountReceived) || 0;
    group.amountApplied += Number(payment.amountApplied) || 0;
    group.payments.push(payment);
    groups.set(key, group);
  }

  return [...groups.values()].map((group) => ({
    ...group,
    previousDue: Math.max(
      0,
      Number(group.bill.netAmount) -
        Number(group.bill.creditApplied || 0) -
        (Number(group.bill.amountReceived || 0) - group.amountApplied),
    ),
    remarks: [
      ...new Set(group.payments.map((payment) => payment.remarks).filter(Boolean)),
    ].join(" · "),
    receivedBy: [
      ...new Set(group.payments.map((payment) => payment.receivedByName).filter(Boolean)),
    ].join(", "),
    receiptId: group.payments[group.payments.length - 1]?.receiptId,
  }));
}

function groupByOperator(payments) {
  const groups = new Map();
  for (const payment of payments) {
    const name = payment.receivedByName || "Admin";
    const role = payment.receivedByRole === "RECOVERY_OFFICER"
      ? "Recovery Officer"
      : "Admin";
    const key = `${role}:${name}`;
    const group = groups.get(key) ?? {
      name,
      role,
      received: 0,
      customers: new Set(),
      count: 0,
    };
    group.received += Number(payment.amountReceived) || 0;
    group.count += 1;
    if (payment.customer?._id) group.customers.add(String(payment.customer._id));
    groups.set(key, group);
  }
  return [...groups.values()].sort((left, right) => right.received - left.received);
}

function groupByArea(payments) {
  const groups = new Map();
  for (const payment of payments) {
    const name = payment.customer?.sublocality?.sublocalityName || "Unassigned";
    const group = groups.get(name) ?? {
      name,
      received: 0,
      customers: new Set(),
      count: 0,
    };
    group.received += Number(payment.amountReceived) || 0;
    group.count += 1;
    if (payment.customer?._id) group.customers.add(String(payment.customer._id));
    groups.set(name, group);
  }
  return [...groups.values()].sort((left, right) => right.received - left.received);
}

export default function Home() {
  const [date, setDate] = useState(localDateValue);
  const [month, setMonth] = useState(localMonthValue);
  const [activeTab, setActiveTab] = useState("today");
  const dashboardQuery = useQuery({
    queryKey: ["dashboard", date, month],
    queryFn: () => loadDashboard(date, month),
  });
  const data = dashboardQuery.data;
  const todayRows = groupByBill(data?.dayPayments ?? []);
  const operatorRows = groupByOperator(data?.dayPayments ?? []);
  const areaRows = groupByArea(data?.dayPayments ?? []);
  const receivedToday = (data?.dayPayments ?? []).reduce(
    (total, payment) => total + (Number(payment.amountReceived) || 0),
    0,
  );
  const dateLabel = date
    ? new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "";
  const monthLabel = formatMonth(month);
  const paidPercentage =
    data?.bills.currentMonthBilled > 0
      ? Math.min(
          100,
          Math.round(
            (data.bills.currentMonthApplied / data.bills.currentMonthBilled) *
              100,
          ),
        )
      : 0;

  function shiftDate(amount) {
    const next = new Date(`${date}T00:00:00`);
    next.setDate(next.getDate() + amount);
    setDate(localDateValue(next));
  }

  const overviewCards = data
    ? [
        {
          title: "Total",
          value: data.customers.total,
          detail: "All registered users",
          tone: "blue",
          mark: "U",
        },
        {
          title: "Active",
          value: data.customers.active,
          detail: "Active connections",
          tone: "green",
          mark: "✓",
        },
        {
          title: "Not Active",
          value: data.customers.inactive + data.customers.disconnected,
          detail: `${data.customers.inactive} inactive · ${data.customers.disconnected} disconnected`,
          tone: "red",
          mark: "!",
        },
        {
          title: "Receivables",
          value: currency.format(data.bills.currentMonthOutstanding),
          detail: `This month total · ${monthLabel}`,
          tone: "amber",
          mark: "₨",
        },
        {
          title: "Balance",
          value: currency.format(data.openingBalance),
          detail: "Transaction opening balances",
          tone: "violet",
          mark: "↗",
        },
      ]
    : [];

  const billingCards = data
    ? [
        {
          title: "Received",
          value: currency.format(data.bills.currentMonthApplied),
          detail: `${currency.format(data.bills.currentMonthBilled)} billed this month`,
          tone: "green",
          mark: "✓",
          percentage: paidPercentage,
        },
        {
          title: "Total Balance",
          value: currency.format(data.bills.totalOutstanding),
          detail: "Outstanding across all bills",
          tone: "red",
          mark: "−",
        },
        {
          title: "Received This Month",
          value: currency.format(data.receivedThisMonth),
          detail: `Actual receipts in ${monthLabel}`,
          tone: "blue",
          mark: "₨",
        },
        {
          title: "Bad Debts",
          value: currency.format(data.bills.badDebts),
          detail: "Last month’s unpaid bills",
          tone: "amber",
          mark: "!",
        },
        {
          title: "Advance",
          value: currency.format(data.customers.advance),
          detail: "Customer credit available",
          tone: "violet",
          mark: "+",
        },
      ]
    : [];

  return (
    <SidebarProvider activePath={getNavigationPath("dashboard")}>
      <div className="grid gap-5">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-sky-700">
              MaxPay workspace
            </p>
            <h1 className="m-0 text-[28px] font-bold tracking-tight text-slate-900">
              Dashboard
            </h1>
            <p className="mb-0 mt-1.5 text-sm text-slate-500">
              Billing overview and collection activity.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <QuickLink href="/users" label="Customer Profiles" />
            <QuickLink href="/bills-creator" label="Create Bills" primary />
            <QuickLink href="/users-collections" label="Receive Payment" />
          </div>
        </header>

        {dashboardQuery.error && (
          <p
            className="m-0 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            role="alert"
          >
            {dashboardQuery.error.message}
          </p>
        )}

        <DashboardSection
          description="Registered users and their current billing position."
          month={month}
          onMonthChange={setMonth}
          title="Users Overview"
        >
          <MetricGrid
            cards={overviewCards}
            isLoading={dashboardQuery.isLoading}
          />
        </DashboardSection>

        <DashboardSection
          description="Payment totals and outstanding balances."
          monthLabel={monthLabel}
          title="For the Month"
        >
          <MetricGrid
            cards={billingCards}
            isLoading={dashboardQuery.isLoading}
          />
        </DashboardSection>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 bg-slate-50/70 px-4 pt-3">
            <div
              aria-label="Collection report tabs"
              className="flex min-w-max gap-1 overflow-x-auto"
              role="tablist"
            >
              {tabs.map((tab) => (
                <button
                  aria-selected={activeTab === tab.id}
                  className={`min-h-10 rounded-t-lg px-3 text-xs font-semibold transition ${
                    activeTab === tab.id
                      ? "border-b-2 border-sky-600 bg-sky-600 text-white shadow-sm"
                      : "text-slate-600 hover:bg-white hover:text-slate-900"
                  }`}
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  role="tab"
                  type="button"
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="m-0 text-base font-semibold text-slate-900">
                  {tabs.find((tab) => tab.id === activeTab)?.label}
                </h2>
                <p className="mb-0 mt-1 text-xs text-slate-500">
                  View recorded payments by date, operator, or area.
                </p>
              </div>
              <DateControl date={date} onChange={setDate} onShift={shiftDate} />
            </div>

            {activeTab === "today" && (
              <TodayTable
                dateLabel={dateLabel}
                rows={todayRows}
                total={receivedToday}
              />
            )}
            {activeTab === "operator" && (
              <OperatorTable rows={operatorRows} total={receivedToday} />
            )}
            {activeTab === "area" && (
              <AreaTable rows={areaRows} total={receivedToday} />
            )}
            {!["today", "operator", "area"].includes(activeTab) && (
              <div className="grid min-h-40 place-items-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-4 text-center">
                <div>
                  <p className="m-0 text-sm font-semibold text-slate-800">
                    {tabs.find((tab) => tab.id === activeTab)?.label}
                  </p>
                  <p className="mb-0 mt-2 max-w-md text-sm leading-relaxed text-slate-500">
                    This report is not available yet. Today’s, operator, and
                    area-wise collection reports are live.
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </SidebarProvider>
  );
}

function QuickLink({ href, label, primary = false }) {
  return (
    <Link
      className={`inline-flex min-h-9 items-center rounded-lg border px-3.5 text-xs font-semibold no-underline transition ${
        primary
          ? "border-sky-600 bg-sky-600 text-white hover:bg-sky-700"
          : "border-slate-200 bg-white text-slate-700 hover:border-sky-200 hover:bg-sky-50 hover:text-sky-700"
      }`}
      href={href}
    >
      {label}
    </Link>
  );
}

function DashboardSection({
  title,
  description,
  month,
  monthLabel,
  onMonthChange,
  children,
}) {
  return (
    <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="m-0 text-sm font-bold text-slate-800">{title}</h2>
          <p className="mb-0 mt-1 text-xs text-slate-500">
            {description}
            {monthLabel ? ` · ${monthLabel}` : ""}
          </p>
        </div>
        {month && onMonthChange && (
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            Month
            <input
              aria-label="Dashboard month"
              className="min-h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100"
              onChange={(event) => onMonthChange(event.target.value)}
              type="month"
              value={month}
            />
          </label>
        )}
      </div>
      {children}
    </section>
  );
}

function MetricGrid({ cards, isLoading }) {
  if (isLoading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <div
            className="h-28 animate-pulse rounded-lg border border-slate-100 bg-slate-50"
            key={index}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {cards.map((card) => (
        <MetricCard card={card} key={card.title} />
      ))}
    </div>
  );
}

function MetricCard({ card }) {
  const tone = cardTones[card.tone] ?? cardTones.blue;
  const percentage = Math.max(0, Math.min(100, card.percentage ?? 0));

  return (
    <article
      className={`min-h-[112px] rounded-lg border p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.05)] ${tone}`}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="m-0 text-xs font-semibold">{card.title}</p>
        <span className="grid size-7 place-items-center rounded-md bg-white/80 text-[11px] font-bold">
          {card.mark}
        </span>
      </div>
      <p className="mb-0 mt-2 text-[21px] font-bold leading-none tracking-tight text-slate-900">
        {card.value}
      </p>
      <p className="mb-0 mt-1.5 line-clamp-1 text-[10px] leading-relaxed text-slate-500">
        {card.detail}
      </p>
      {card.percentage != null && (
        <div className="mt-2 flex items-center gap-2">
          <div
            aria-label={`${percentage}% of this month’s bills received or covered by credit`}
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-white"
            role="meter"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percentage}
          >
            <div
              className="h-full rounded-full bg-emerald-500 transition-[width]"
              style={{ width: `${percentage}%` }}
            />
          </div>
          <span className="text-[10px] font-bold">{percentage}%</span>
        </div>
      )}
    </article>
  );
}

function DateControl({ date, onChange, onShift }) {
  return (
    <div className="flex items-center gap-1.5">
      <button
        aria-label="Previous collection date"
        className="grid size-8 place-items-center rounded-full bg-sky-600 text-base font-semibold text-white transition hover:bg-sky-700"
        onClick={() => onShift(-1)}
        type="button"
      >
        ‹
      </button>
      <input
        aria-label="Collection report date"
        className="min-h-8 rounded-md border border-slate-200 px-2 text-xs text-slate-700 outline-none focus:border-sky-400"
        onChange={(event) => onChange(event.target.value)}
        type="date"
        value={date}
      />
      <button
        aria-label="Next collection date"
        className="grid size-8 place-items-center rounded-full bg-sky-600 text-base font-semibold text-white transition hover:bg-sky-700"
        onClick={() => onShift(1)}
        type="button"
      >
        ›
      </button>
    </div>
  );
}

function ReportTable({ headers, children, total, summary }) {
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="m-0 text-xs text-slate-500">{summary}</p>
        <p className="m-0 text-xs text-slate-500">
          Total collected:{" "}
          <span className="font-bold text-slate-800">
            {currency.format(total)}
          </span>
        </p>
      </div>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full min-w-[1000px] text-left">
          <thead className="bg-slate-50">
            <tr>
              {headers.map((header) => (
                <th
                  className="whitespace-nowrap px-3 py-2.5 text-[10px] font-bold uppercase tracking-wide text-slate-500"
                  key={header}
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </div>
  );
}

function TodayTable({ dateLabel, rows, total }) {
  const headers = [
    "Customer ID",
    "Internet ID",
    "Name",
    "Contact No",
    "Month/Year",
    "Previous",
    "Current",
    "Total",
    "Comments",
    "Add By",
    "Action",
  ];

  return (
    <ReportTable
      headers={headers}
      summary={`Collection details for ${dateLabel}`}
      total={total}
    >
      {rows.length === 0 ? (
        <tr>
          <td
            className="px-3 py-10 text-center text-sm text-slate-500"
            colSpan={headers.length}
          >
            No payments were received on this date.
          </td>
        </tr>
      ) : (
        rows.map((row) => (
          <tr className="border-t border-slate-100" key={String(row.bill._id)}>
            <td className="whitespace-nowrap px-3 py-2.5 text-xs">
              {row.customer.userNumber ?? "—"}
            </td>
            <td className="whitespace-nowrap px-3 py-2.5 text-xs">
              {row.customer.internetId}
            </td>
            <td className="whitespace-nowrap px-3 py-2.5 text-xs font-medium text-slate-800">
              {row.customer.name}
            </td>
            <td className="whitespace-nowrap px-3 py-2.5 text-xs">
              {row.customer.cell1 || "—"}
            </td>
            <td className="whitespace-nowrap px-3 py-2.5 text-xs">
              {formatBillMonth(row.bill.month, row.bill.year)}
            </td>
            <td className="whitespace-nowrap px-3 py-2.5 text-xs">
              {currency.format(row.previousDue)}
            </td>
            <td className="whitespace-nowrap px-3 py-2.5 text-xs font-semibold text-emerald-700">
              {currency.format(row.amountReceived)}
            </td>
            <td className="whitespace-nowrap px-3 py-2.5 text-xs font-medium">
              {currency.format(row.bill.netAmount)}
            </td>
            <td className="max-w-40 px-3 py-2.5 text-xs text-slate-600">
              {row.remarks || "—"}
            </td>
            <td className="whitespace-nowrap px-3 py-2.5 text-xs">
              {row.receivedBy || "—"}
            </td>
            <td className="whitespace-nowrap px-3 py-2.5 text-xs">
              {row.receiptId ? (
                <Link
                  className="font-semibold text-sky-700 underline-offset-2 hover:underline"
                  href={`/receipt/${encodeURIComponent(row.receiptId)}`}
                  rel="noreferrer"
                  target="_blank"
                >
                  Receipt
                </Link>
              ) : (
                "—"
              )}
            </td>
          </tr>
        ))
      )}
    </ReportTable>
  );
}

function OperatorTable({ rows, total }) {
  return (
    <ReportTable
      headers={["Name", "Role", "Amount", "Users", "Receipts"]}
      summary="Amount received by each operator on the selected date"
      total={total}
    >
      {rows.length === 0 ? (
        <tr>
          <td className="px-3 py-10 text-center text-sm text-slate-500" colSpan={5}>
            No payments were received on this date.
          </td>
        </tr>
      ) : (
        rows.map((row) => (
          <tr className="border-t border-slate-100" key={`${row.role}-${row.name}`}>
            <td className="px-3 py-2.5 text-xs font-medium text-slate-800">{row.name}</td>
            <td className="px-3 py-2.5 text-xs text-slate-600">{row.role}</td>
            <td className="px-3 py-2.5 text-xs font-semibold">{currency.format(row.received)}</td>
            <td className="px-3 py-2.5 text-xs">{row.customers.size}</td>
            <td className="px-3 py-2.5 text-xs">{row.count}</td>
          </tr>
        ))
      )}
    </ReportTable>
  );
}

function AreaTable({ rows, total }) {
  return (
    <ReportTable
      headers={["Sub-locality", "Amount", "Users", "Receipts"]}
      summary="Collections grouped by customer sub-locality"
      total={total}
    >
      {rows.length === 0 ? (
        <tr>
          <td className="px-3 py-10 text-center text-sm text-slate-500" colSpan={4}>
            No payments were received on this date.
          </td>
        </tr>
      ) : (
        rows.map((row) => (
          <tr className="border-t border-slate-100" key={row.name}>
            <td className="px-3 py-2.5 text-xs font-medium text-slate-800">{row.name}</td>
            <td className="px-3 py-2.5 text-xs font-semibold">{currency.format(row.received)}</td>
            <td className="px-3 py-2.5 text-xs">{row.customers.size}</td>
            <td className="px-3 py-2.5 text-xs">{row.count}</td>
          </tr>
        ))
      )}
    </ReportTable>
  );
}
