"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Banknote,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock,
  HandCoins,
  Inbox,
  Landmark,
  Plus,
  Receipt,
  Search,
  ShieldAlert,
  UserCheck,
  UserX,
  Users,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import SidebarProvider from "@/components/SidebarProvider";
import { getNavigationPath } from "@/lib/paths";
const currency = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "PKR",
  maximumFractionDigits: 0,
});
const tabs = [
  { id: "today", label: "Today’s Collection", live: true },
  { id: "operator", label: "By Operator", live: true },
  { id: "area", label: "By Area", live: true },
  { id: "promise", label: "Promise Date", live: false },
  { id: "complaints", label: "Complaints", live: false },
  { id: "inventory", label: "Inventory", live: false },
  { id: "expense", label: "Expense", live: false },
  { id: "sales", label: "Sales", live: false },
  { id: "balance-sheet", label: "Balance Sheet", live: false },
];
const toneStyles = {
  info: { icon: "bg-sky-50 text-sky-600", bar: "bg-sky-600" },
  success: { icon: "bg-emerald-50 text-emerald-600", bar: "bg-emerald-600" },
  danger: { icon: "bg-rose-50 text-rose-600", bar: "bg-rose-600" },
  warning: { icon: "bg-amber-50 text-amber-600", bar: "bg-amber-600" },
  violet: { icon: "bg-violet-50 text-violet-600", bar: "bg-violet-600" },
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
function formatMonth(v) {
  if (!v) return "";
  const [y = 2000, m = 1] = v.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(undefined, {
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
function initials(name = "") {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
async function loadDashboard(date, month) {
  const params = new URLSearchParams({ date, month });
  const response = await fetch(`/api/dashboard?${params}`);
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error || "Unable to load dashboard.");
  return result.data;
}
function groupByBill(payments) {
  const groups = new Map();
  for (const p of payments) {
    if (!p.customer || !p.bill) continue;
    const allocations =
      p.allocations?.length > 0
        ? p.allocations
        : [{ bill: p.bill, amountApplied: p.amountApplied }];
    for (const allocation of allocations) {
      const bill = allocation.bill;
      if (!bill) continue;
      const amountApplied = Number(allocation.amountApplied) || 0;
      const key = String(bill._id);
      const g = groups.get(key) ?? {
        bill,
        customer: p.customer,
        amountReceived: 0,
        amountApplied: 0,
        payments: [],
      };
      g.amountReceived += amountApplied;
      g.amountApplied += amountApplied;
      g.payments.push({
        ...p,
        bill,
        amountReceived: amountApplied,
        amountApplied,
      });
      groups.set(key, g);
    }
  }
  return [...groups.values()].map((g) => ({
    ...g,
    previousDue: Math.max(
      0,
      Number(g.bill.netAmount) -
        Number(g.bill.creditApplied || 0) -
        (Number(g.bill.amountReceived || 0) - g.amountApplied),
    ),
    remarks: [
      ...new Set(g.payments.map((p) => p.remarks).filter(Boolean)),
    ].join(" · "),
    receivedBy: [
      ...new Set(g.payments.map((p) => p.receivedByName).filter(Boolean)),
    ].join(", "),
    receiptId: g.payments[g.payments.length - 1]?.receiptId,
  }));
}
function groupBy(payments, keyOf) {
  const groups = new Map();
  for (const p of payments) {
    const { key, name, role } = keyOf(p);
    const g = groups.get(key) ?? {
      name,
      role,
      received: 0,
      customers: new Set(),
      count: 0,
    };
    g.received += Number(p.amountReceived) || 0;
    g.count += 1;
    if (p.customer?._id) g.customers.add(String(p.customer._id));
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.received - a.received);
}
const groupByOperator = (ps) =>
  groupBy(ps, (p) => {
    const name = p.receivedByName || "Admin";
    const role =
      p.receivedByRole === "RECOVERY_OFFICER" ? "Recovery Officer" : "Admin";
    return { key: `${role}:${name}`, name, role };
  });
const groupByArea = (ps) =>
  groupBy(ps, (p) => {
    const name = p.customer?.sublocality?.sublocalityName || "Unassigned";
    return { key: name, name };
  });
export default function Home() {
  const [date, setDate] = useState(localDateValue);
  const [month, setMonth] = useState(localMonthValue);
  const [activeTab, setActiveTab] = useState("today");
  const [searchQuery, setSearchQuery] = useState("");
  const dashboardQuery = useQuery({
    queryKey: ["dashboard", date, month],
    queryFn: () => loadDashboard(date, month),
  });
  const data = dashboardQuery.data;
  const q = searchQuery.trim().toLowerCase();
  const todayRows = useMemo(() => {
    const rows = groupByBill(data?.dayPayments ?? []);
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.customer.name?.toLowerCase().includes(q) ||
        r.customer.internetId?.toLowerCase().includes(q) ||
        String(r.customer.userNumber ?? "").includes(q) ||
        r.customer.cell1?.includes(q),
    );
  }, [data?.dayPayments, q]);
  const operatorRows = useMemo(
    () =>
      groupByOperator(data?.dayPayments ?? []).filter(
        (r) => !q || r.name.toLowerCase().includes(q),
      ),
    [data?.dayPayments, q],
  );
  const areaRows = useMemo(
    () =>
      groupByArea(data?.dayPayments ?? []).filter(
        (r) => !q || r.name.toLowerCase().includes(q),
      ),
    [data?.dayPayments, q],
  );
  const receivedToday = (data?.dayPayments ?? []).reduce(
    (t, p) => t + (Number(p.amountReceived) || 0),
    0,
  );
  const receiptsToday = data?.dayPayments.length ?? 0;
  const dateLabel = date
    ? new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
        weekday: "long",
        day: "numeric",
        month: "long",
      })
    : "";
  const monthLabel = formatMonth(month);
  const paidPercentage =
    data && data.bills.currentMonthBilled > 0
      ? Math.min(
          100,
          Math.round(
            (data.bills.currentMonthApplied / data.bills.currentMonthBilled) *
              100,
          ),
        )
      : 0;
  const activeShare = data
    ? Math.round((data.customers.active / data.customers.total) * 100)
    : 0;
  function shiftDate(amount) {
    const next = new Date(`${date}T00:00:00`);
    next.setDate(next.getDate() + amount);
    setDate(localDateValue(next));
  }
  const overviewCards = data
    ? [
        {
          title: "Total Users",
          value: data.customers.total.toLocaleString(),
          detail: "All registered accounts",
          tone: "info",
          icon: Users,
        },
        {
          title: "Active",
          value: data.customers.active.toLocaleString(),
          detail: `${activeShare}% of all users online`,
          tone: "success",
          icon: UserCheck,
          percentage: activeShare,
        },
        {
          title: "Inactive / Off",
          value: (
            data.customers.inactive + data.customers.disconnected
          ).toLocaleString(),
          detail: `${data.customers.inactive} inactive · ${data.customers.disconnected} disconnected`,
          tone: "danger",
          icon: UserX,
        },
        {
          title: "Month Receivables",
          value: currency.format(data.bills.currentMonthOutstanding),
          detail: `Unpaid for ${monthLabel}`,
          tone: "warning",
          icon: Clock,
        },
        {
          title: "Opening Balance",
          value: currency.format(data.openingBalance),
          detail: "Ledger starting balance",
          tone: "violet",
          icon: Landmark,
        },
      ]
    : [];
  const billingCards = data
    ? [
        {
          title: "Billed Applied",
          value: currency.format(data.bills.currentMonthApplied),
          detail: `of ${currency.format(data.bills.currentMonthBilled)} billed`,
          tone: "success",
          icon: Receipt,
          percentage: paidPercentage,
        },
        {
          title: "Total Outstanding",
          value: currency.format(data.bills.totalOutstanding),
          detail: "All-time unpaid balance",
          tone: "danger",
          icon: CircleDollarSign,
        },
        {
          title: "Cash Collected",
          value: currency.format(data.receivedThisMonth),
          detail: `Actual receipts in ${monthLabel}`,
          tone: "info",
          icon: Banknote,
        },
        {
          title: "Bad Debts",
          value: currency.format(data.bills.badDebts),
          detail: "Prior month overdue",
          tone: "warning",
          icon: ShieldAlert,
        },
        {
          title: "Customer Advance",
          value: currency.format(data.customers.advance),
          detail: "Available credit pool",
          tone: "violet",
          icon: Wallet,
        },
      ]
    : [];
  const isLive = ["today", "operator", "area"].includes(activeTab);
  return (
    <SidebarProvider activePath={getNavigationPath("dashboard")}>
      <div className="min-h-screen">
        <div className="mx-auto max-w-[1440px] space-y-8  ">
          {/* Header */}
          <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-600 opacity-60" />
                  <span className="relative inline-flex size-2 rounded-full bg-emerald-600" />
                </span>
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                  MaxPay Operations
                </span>
              </div>
              <h1 className="mt-1.5 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                Dashboard
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 shadow-xs">
                <CalendarDays className="size-4 text-slate-500" />
                <span className="sr-only">Dashboard month</span>
                <input
                  aria-label="Dashboard month"
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="bg-transparent text-sm font-semibold text-slate-900 outline-hidden"
                />
              </label>
              <QuickLink href="/users" icon={<Users className="size-4" />}>
                Customers
              </QuickLink>
              <QuickLink
                href="/users-collections"
                icon={<HandCoins className="size-4" />}
              >
                Receive Payment
              </QuickLink>
              <QuickLink
                href="/bills-creator"
                icon={<Plus className="size-4" />}
                primary
              >
                Create Bills
              </QuickLink>
            </div>
          </header>

          {dashboardQuery.error && (
            <div
              role="alert"
              className="flex items-center justify-between rounded-xl border border-slate-200 border-rose-600/30 bg-rose-50 px-4 py-3 text-sm text-rose-600"
            >
              <span>{dashboardQuery.error.message}</span>
              <button
                type="button"
                onClick={() => dashboardQuery.refetch()}
                className="font-semibold underline"
              >
                Retry
              </button>
            </div>
          )}

          {/* Hero: today + month progress */}
          <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <div className="relative overflow-hidden rounded-3xl bg-[radial-gradient(120%_140%_at_0%_0%,#1e3a8a_0%,#0f172a_55%,#0b1120_100%)] p-6 text-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.12)] sm:p-8">
              <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-sky-600/30 blur-3xl" />
              <div className="relative flex h-full flex-col justify-between gap-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-medium text-white/70">
                    Collected · {dateLabel}
                  </p>
                  <DateControl
                    date={date}
                    onChange={setDate}
                    onShift={shiftDate}
                  />
                </div>
                <div>
                  {dashboardQuery.isLoading ? (
                    <div className="h-12 w-64 animate-pulse rounded-lg bg-white/10" />
                  ) : (
                    <p className="text-4xl font-extrabold tracking-tight tabular-nums sm:text-5xl">
                      {currency.format(receivedToday)}
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2 text-xs font-medium">
                    <Pill>{receiptsToday} receipts</Pill>
                    <Pill>{operatorRows.length} operators</Pill>
                    <Pill>{areaRows.length} areas</Pill>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.12)] sm:p-8">
              <div>
                <p className="text-sm font-medium text-slate-500">
                  {monthLabel} recovery
                </p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-4xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                    {paidPercentage}%
                  </span>
                  <span className="text-sm text-slate-500">
                    of bills covered
                  </span>
                </div>
              </div>
              <div className="mt-6 space-y-3">
                <div
                  role="meter"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={paidPercentage}
                  aria-label={`${paidPercentage}% of this month’s bills received or covered by credit`}
                  className="h-3 w-full overflow-hidden rounded-full bg-slate-100"
                >
                  <div
                    className="h-full rounded-full bg-linear-to-r from-sky-600 to-emerald-600 transition-all duration-500"
                    style={{ width: `${paidPercentage}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>
                    Received{" "}
                    <strong className="font-semibold text-slate-900 tabular-nums">
                      {data
                        ? currency.format(data.bills.currentMonthApplied)
                        : "—"}
                    </strong>
                  </span>
                  <span>
                    Billed{" "}
                    <strong className="font-semibold text-slate-900 tabular-nums">
                      {data
                        ? currency.format(data.bills.currentMonthBilled)
                        : "—"}
                    </strong>
                  </span>
                </div>
              </div>
            </div>
          </section>

          <MetricSection
            title="Subscribers & ledger"
            cards={overviewCards}
            isLoading={dashboardQuery.isLoading}
          />
          <MetricSection
            title={`Billing performance · ${monthLabel}`}
            cards={billingCards}
            isLoading={dashboardQuery.isLoading}
          />

          {/* Reports */}
          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.12)]">
            <div className="border-b px-4 pt-4 sm:px-6">
              <div
                role="tablist"
                aria-label="Collection report tabs"
                className="flex gap-1 overflow-x-auto pb-3"
              >
                {tabs.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setActiveTab(tab.id);
                        setSearchQuery("");
                      }}
                      className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${
                        active
                          ? "bg-slate-900 text-white shadow-sm"
                          : tab.live
                            ? "text-slate-900/70 hover:bg-slate-100 hover:text-slate-900"
                            : "text-slate-500/70 hover:bg-slate-100"
                      }`}
                    >
                      {tab.label}
                      {!tab.live && (
                        <span
                          className={`rounded-full px-1.5 py-px text-[10px] font-semibold ${active ? "bg-white/15" : "bg-slate-100"}`}
                        >
                          Soon
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4 p-4 sm:p-6">
              {isLive && (
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <p className="text-sm text-slate-500">
                    Showing{" "}
                    <strong className="font-semibold text-slate-900">
                      {dateLabel}
                    </strong>{" "}
                    ·{" "}
                    <span className="font-semibold text-emerald-600 tabular-nums">
                      {currency.format(receivedToday)}
                    </span>{" "}
                    collected
                  </p>
                  <div className="relative w-full sm:w-72">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={
                        activeTab === "today"
                          ? "Search name, ID or phone…"
                          : "Filter…"
                      }
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-500 focus:border-sky-600 focus:bg-white focus:outline-hidden focus:ring-4 focus:ring-sky-600/15"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        aria-label="Clear search"
                        onClick={() => setSearchQuery("")}
                        className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <X className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {activeTab === "today" && <TodayTable rows={todayRows} />}
              {activeTab === "operator" && (
                <GroupTable
                  rows={operatorRows}
                  total={receivedToday}
                  kind="operator"
                />
              )}
              {activeTab === "area" && (
                <GroupTable rows={areaRows} total={receivedToday} kind="area" />
              )}

              {!isLive && (
                <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-slate-200 border-dashed bg-slate-100/40 px-4 text-center">
                  <div className="grid size-12 place-items-center rounded-2xl bg-white shadow-xs">
                    <Clock className="size-5 text-slate-500" />
                  </div>
                  <p className="mt-4 text-base font-bold text-slate-900">
                    {tabs.find((t) => t.id === activeTab)?.label} report
                  </p>
                  <p className="mt-1 max-w-sm text-sm leading-relaxed text-slate-500">
                    This module is being built. Today’s, Operator and Area
                    reports are live and up to date.
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </SidebarProvider>
  );
}
function Pill({ children }) {
  return (
    <span className="rounded-full bg-white/10 px-2.5 py-1 ring-1 ring-white/15 ring-inset">
      {children}
    </span>
  );
}
function QuickLink({ href, icon, children, primary = false }) {
  return (
    <Link
      href={href}
      className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-all ${
        primary
          ? "bg-sky-600 text-white shadow-sm hover:-translate-y-px hover:shadow-md hover:shadow-sky-600/30"
          : "border border-slate-200 bg-white text-slate-900 shadow-xs hover:bg-slate-100"
      }`}
    >
      {icon}
      {children}
    </Link>
  );
}
function MetricSection({ title, cards, isLoading }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
        {title}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {isLoading
          ? Array.from({ length: 5 }, (_, i) => (
              <div
                key={i}
                className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
              >
                <div className="size-9 rounded-xl bg-slate-100" />
                <div className="mt-4 h-6 w-28 rounded bg-slate-100" />
                <div className="mt-3 h-3 w-32 rounded bg-slate-100" />
              </div>
            ))
          : cards.map((c) => <MetricCard key={c.title} card={c} />)}
      </div>
    </section>
  );
}
function MetricCard({ card }) {
  const tone = toneStyles[card.tone];
  const Icon = card.icon;
  const pct =
    card.percentage != null
      ? Math.max(0, Math.min(100, card.percentage))
      : null;
  return (
    <article className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.12)] transition-all hover:-translate-y-0.5 hover:shadow-lg">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-slate-500">{card.title}</p>
        <span
          className={`grid size-9 shrink-0 place-items-center rounded-xl ${tone.icon}`}
        >
          <Icon className="size-[18px]" />
        </span>
      </div>
      <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums">
        {card.value}
      </p>
      <div className="mt-3">
        {pct != null ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate text-slate-500">{card.detail}</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {pct}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full ${tone.bar} transition-all duration-500`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        ) : (
          <p className="truncate text-xs text-slate-500">{card.detail}</p>
        )}
      </div>
    </article>
  );
}
function DateControl({ date, onChange, onShift }) {
  const isToday = date === localDateValue();
  const btn =
    "grid size-8 place-items-center rounded-lg text-white/80 transition hover:bg-white/15 hover:text-white";
  return (
    <div className="inline-flex items-center gap-0.5 rounded-xl bg-white/10 p-1 ring-1 ring-white/15 ring-inset backdrop-blur">
      <button
        type="button"
        aria-label="Previous collection date"
        onClick={() => onShift(-1)}
        className={btn}
      >
        <ChevronLeft className="size-4" />
      </button>
      <input
        type="date"
        aria-label="Collection report date"
        value={date}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 bg-transparent px-1.5 text-sm font-semibold text-white outline-hidden [color-scheme:dark]"
      />
      <button
        type="button"
        aria-label="Next collection date"
        onClick={() => onShift(1)}
        className={btn}
      >
        <ChevronRight className="size-4" />
      </button>
      {!isToday && (
        <button
          type="button"
          onClick={() => onChange(localDateValue())}
          className="ml-1 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-slate-900 hover:bg-white/90"
        >
          Today
        </button>
      )}
    </div>
  );
}
function ReportTable({ headers, children, empty }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200">
      <table className="w-full min-w-[920px] border-collapse text-left">
        <thead>
          <tr className="border-b bg-slate-100/60">
            {headers.map((h) => (
              <th
                key={h.label}
                className={`whitespace-nowrap px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 ${h.align === "right" ? "text-right" : ""}`}
              >
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-sm text-slate-900/80">
          {empty ? (
            <tr>
              <td colSpan={headers.length} className="px-4 py-16 text-center">
                <Inbox className="mx-auto size-8 text-slate-500/60" />
                <p className="mt-2 text-sm font-medium text-slate-500">
                  Nothing recorded for this date.
                </p>
              </td>
            </tr>
          ) : (
            children
          )}
        </tbody>
      </table>
    </div>
  );
}
const td = "whitespace-nowrap px-4 py-3.5";
function TodayTable({ rows }) {
  const headers = [
    { label: "Customer" },
    { label: "Phone" },
    { label: "Bill period" },
    { label: "Prev. due", align: "right" },
    { label: "Collected", align: "right" },
    { label: "Bill total", align: "right" },
    { label: "Remarks" },
    { label: "Received by" },
    { label: "Receipt", align: "right" },
  ];
  return (
    <ReportTable headers={headers} empty={rows.length === 0}>
      {rows.map((r) => (
        <tr
          key={String(r.bill._id)}
          className="transition-colors hover:bg-slate-100/50"
        >
          <td className={td}>
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sky-50 text-xs font-bold text-sky-600">
                {initials(r.customer.name)}
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">
                  {r.customer.name}
                </p>
                <p className="font-mono text-[11px] text-slate-500">
                  #{r.customer.userNumber ?? "—"} · {r.customer.internetId}
                </p>
              </div>
            </div>
          </td>
          <td className={`${td} text-slate-500 tabular-nums`}>
            {r.customer.cell1 || "—"}
          </td>
          <td className={td}>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium">
              {formatBillMonth(r.bill.month, r.bill.year)}
            </span>
          </td>
          <td className={`${td} text-right text-slate-500 tabular-nums`}>
            {currency.format(r.previousDue)}
          </td>
          <td className={`${td} text-right`}>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-bold text-emerald-600 tabular-nums">
              {currency.format(r.amountReceived)}
            </span>
          </td>
          <td
            className={`${td} text-right font-medium text-slate-900 tabular-nums`}
          >
            {currency.format(r.bill.netAmount)}
          </td>
          <td className="max-w-44 truncate px-4 py-3.5 text-slate-500">
            {r.remarks || "—"}
          </td>
          <td className={td}>{r.receivedBy || "—"}</td>
          <td className={`${td} text-right`}>
            {r.receiptId ? (
              <a
                href={`/receipt/${encodeURIComponent(r.receiptId)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-sky-600 transition hover:border-sky-600/40 hover:bg-sky-50"
              >
                View <ArrowUpRight className="size-3.5" />
              </a>
            ) : (
              <span className="text-slate-500/50">—</span>
            )}
          </td>
        </tr>
      ))}
    </ReportTable>
  );
}
function GroupTable({ rows, total, kind }) {
  const headers = [
    { label: kind === "operator" ? "Operator" : "Area" },
    ...(kind === "operator" ? [{ label: "Role" }] : []),
    { label: "Users", align: "right" },
    { label: "Receipts", align: "right" },
    { label: "Share" },
    { label: "Total collected", align: "right" },
  ];
  return (
    <ReportTable headers={headers} empty={rows.length === 0}>
      {rows.map((r) => {
        const share = total > 0 ? Math.round((r.received / total) * 100) : 0;
        return (
          <tr
            key={`${r.role ?? ""}-${r.name}`}
            className="transition-colors hover:bg-slate-100/50"
          >
            <td className={td}>
              <div className="flex items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-violet-50 text-xs font-bold text-violet-600">
                  {initials(r.name)}
                </span>
                <span className="font-semibold text-slate-900">{r.name}</span>
              </div>
            </td>
            {kind === "operator" && (
              <td className={td}>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${r.role === "Recovery Officer" ? "bg-amber-50 text-amber-600" : "bg-sky-50 text-sky-600"}`}
                >
                  {r.role}
                </span>
              </td>
            )}
            <td className={`${td} text-right tabular-nums`}>
              {r.customers.size}
            </td>
            <td className={`${td} text-right tabular-nums`}>{r.count}</td>
            <td className={`${td} w-56`}>
              <div className="flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-sky-600"
                    style={{ width: `${share}%` }}
                  />
                </div>
                <span className="w-9 text-right text-xs font-semibold tabular-nums">
                  {share}%
                </span>
              </div>
            </td>
            <td
              className={`${td} text-right font-bold text-emerald-600 tabular-nums`}
            >
              {currency.format(r.received)}
            </td>
          </tr>
        );
      })}
    </ReportTable>
  );
}