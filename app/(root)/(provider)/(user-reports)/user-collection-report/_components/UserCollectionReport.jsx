"use client";

import { useQuery } from "@tanstack/react-query";
import { Download, Play, Printer } from "lucide-react";
import { useState } from "react";

const fieldClasses =
  "h-10 w-full rounded-md border border-slate-300 bg-white px-2.5 text-[13px] text-slate-800 outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100";
const currency = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "PKR",
  maximumFractionDigits: 2,
});
const amountFormat = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 2,
});
const collectionTypeLabels = {
  MONTHLY: "Monthly",
  NEW_AMOUNT: "New Amount",
  RECHARGE: "Recharge",
  MULTIPLE: "Multiple",
};
const statusLabels = {
  PAID: "Paid",
  PARTIAL: "Partial",
  UNPAID: "Unpaid",
  DELETED: "Deleted",
};

async function requestJson(url) {
  const response = await fetch(url);
  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error || "The request could not be completed.");
  }

  return result.data;
}

function getDefaultDates() {
  const now = new Date();
  const toDate = formatDateInput(now);
  const fromDate = formatDateInput(
    new Date(now.getFullYear(), now.getMonth(), 1),
  );
  return { fromDate, toDate };
}

function formatDateInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(date);
}

function formatMonthYear(month, year) {
  if (!month || !year) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function escapeCsv(value) {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadCsv(rows, fromDate, toDate) {
  const columns = [
    ["Bill#", (row) => row.billNumber],
    ["ID", (row) => row.internetId],
    ["Name", (row) => row.name],
    ["Address", (row) => row.address],
    ["Bill Periods", (row) => row.billPeriods || formatMonthYear(row.month, row.year)],
    ["Amount", (row) => row.amount],
    ["Collection Type", (row) => collectionTypeLabels[row.collectionType]],
    ["Receiving Date", (row) => formatDate(row.receivedAt)],
    ["Status", (row) => statusLabels[row.status] ?? row.status],
    ["Receive By", (row) => row.receivedBy],
  ];
  const content = [
    columns.map(([label]) => escapeCsv(label)).join(","),
    ...rows.map((row) =>
      columns.map(([, value]) => escapeCsv(value(row))).join(","),
    ),
  ].join("\r\n");
  const blob = new Blob(["\uFEFF", content], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `user-collections-${fromDate}-to-${toDate}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export default function UserCollectionReport() {
  const [filters, setFilters] = useState(() => ({
    ...getDefaultDates(),
    reportType: "COLLECTED",
    transactionTypeId: "",
    collectionType: "",
    sublocalityId: "",
    connectionType: "",
    customerId: "",
    sortBy: "billId",
  }));
  const [submittedFilters, setSubmittedFilters] = useState(null);
  const transactionTypesQuery = useQuery({
    queryKey: ["records", "transactionType"],
    queryFn: () => requestJson("/api/transactionType"),
  });
  const sublocalitiesQuery = useQuery({
    queryKey: ["records", "sublocality"],
    queryFn: () => requestJson("/api/sublocality"),
  });
  const usersQuery = useQuery({
    queryKey: ["users"],
    queryFn: () => requestJson("/api/users"),
  });
  const reportQuery = useQuery({
    queryKey: ["user-collection-report", submittedFilters],
    enabled: Boolean(submittedFilters),
    queryFn: () => {
      const params = new URLSearchParams(submittedFilters);
      return requestJson(`/api/reports/user-collections?${params}`);
    },
  });

  const transactionTypes = (transactionTypesQuery.data ?? []).filter(
    (record) => record.status === "ACTIVATED",
  );
  const sublocalities = sublocalitiesQuery.data ?? [];
  const users = usersQuery.data ?? [];
  const report = reportQuery.data;
  const rows = report?.rows ?? [];
  const optionsError =
    transactionTypesQuery.error ??
    sublocalitiesQuery.error ??
    usersQuery.error;

  function updateFilter(event) {
    const { name, value } = event.target;
    setFilters((current) => ({ ...current, [name]: value }));
  }

  function showReport(event) {
    event.preventDefault();
    setSubmittedFilters({ ...filters });
  }

  return (
    <section className="grid gap-4">
      <form
        className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm print:hidden md:p-5"
        onSubmit={showReport}
      >
        <h2 className="m-0 text-sm font-bold text-slate-800">Filters</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            <span>
              From Date <span className="text-red-600">*</span>
            </span>
            <input
              className={fieldClasses}
              max={filters.toDate}
              name="fromDate"
              onChange={updateFilter}
              required
              type="date"
              value={filters.fromDate}
            />
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            <span>
              To Date <span className="text-red-600">*</span>
            </span>
            <input
              className={fieldClasses}
              min={filters.fromDate}
              name="toDate"
              onChange={updateFilter}
              required
              type="date"
              value={filters.toDate}
            />
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            <span>
              Report Type <span className="text-red-600">*</span>
            </span>
            <select
              className={fieldClasses}
              name="reportType"
              onChange={updateFilter}
              required
              value={filters.reportType}
            >
              <option value="COLLECTED">Collected</option>
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            Transaction Type
            <select
              className={fieldClasses}
              name="transactionTypeId"
              onChange={updateFilter}
              value={filters.transactionTypeId}
            >
              <option value="">All</option>
              {transactionTypes.map((record) => (
                <option key={record._id} value={record._id}>
                  {record.title || record.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            Collection Type
            <select
              className={fieldClasses}
              name="collectionType"
              onChange={updateFilter}
              value={filters.collectionType}
            >
              <option value="">All</option>
              {Object.entries(collectionTypeLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            Sublocality
            <select
              className={fieldClasses}
              name="sublocalityId"
              onChange={updateFilter}
              value={filters.sublocalityId}
            >
              <option value="">All</option>
              {sublocalities.map((record) => (
                <option key={record._id} value={record._id}>
                  {record.sublocalityName}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            Connection Type
            <select
              className={fieldClasses}
              name="connectionType"
              onChange={updateFilter}
              value={filters.connectionType}
            >
              <option value="">All</option>
              <option value="BOTH">Both</option>
              <option value="INTERNET">Internet</option>
              <option value="CABLE">Cable</option>
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            Users
            <select
              className={fieldClasses}
              name="customerId"
              onChange={updateFilter}
              value={filters.customerId}
            >
              <option value="">All</option>
              {users.map((record) => (
                <option key={record._id} value={record._id}>
                  {record.userNumber} · {record.name} ({record.internetId})
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            Sort By
            <select
              className={fieldClasses}
              name="sortBy"
              onChange={updateFilter}
              value={filters.sortBy}
            >
              <option value="billId">By Bill ID</option>
              <option value="receivingDate">By Receiving Date</option>
              <option value="userId">By User ID</option>
            </select>
          </label>
          <div className="flex items-end">
            <button
              className="inline-flex h-10 items-center gap-2 rounded-md bg-sky-500 px-4 text-[13px] font-semibold text-white hover:bg-sky-600 disabled:opacity-60"
              disabled={reportQuery.isFetching}
              type="submit"
            >
              <Play aria-hidden="true" size={15} />
              Show
            </button>
          </div>
        </div>
        {optionsError && (
          <p className="m-0 text-xs text-red-700" role="alert">
            Unable to load report filters: {optionsError.message}
          </p>
        )}
      </form>

      {reportQuery.error && (
        <p
          className="m-0 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-800"
          role="alert"
        >
          {reportQuery.error.message}
        </p>
      )}

      <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <p className="m-0 text-sm font-semibold text-slate-700">
            {reportQuery.isFetching
              ? "Loading collection report…"
              : submittedFilters
                ? `${rows.length} collection(s)`
                : "Choose filters and select Show."}
          </p>
          <div className="flex gap-2">
            <button
              className="inline-flex h-9 items-center gap-2 rounded-md bg-sky-500 px-3 text-xs font-semibold text-white hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!rows.length}
              onClick={() => window.print()}
              type="button"
            >
              <Printer aria-hidden="true" size={14} />
              Print
            </button>
            <button
              className="inline-flex h-9 items-center gap-2 rounded-md bg-sky-500 px-3 text-xs font-semibold text-white hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!rows.length}
              onClick={() =>
                downloadCsv(
                  rows,
                  submittedFilters.fromDate,
                  submittedFilters.toDate,
                )
              }
              type="button"
            >
              <Download aria-hidden="true" size={14} />
              Web Excel
            </button>
          </div>
        </div>

        <div className="grid gap-5 rounded-lg bg-slate-100 p-4 sm:grid-cols-2">
          <SummaryValue
            label="Total Connections"
            value={report?.totalConnections ?? "—"}
          />
          <SummaryValue
            label="Total Amount"
            value={
              report ? currency.format(report.totalAmount) : "—"
            }
          />
        </div>

        <div className="overflow-x-auto print:overflow-visible">
          <table className="min-w-[1050px] w-full border-collapse text-left text-xs">
            <thead className="bg-sky-500 text-white">
              <tr>
                {[
                  "Bill#",
                  "ID",
                  "Name",
                  "Address",
                  "Bill Periods",
                  "Amount",
                  "Collection Type",
                  "Receiving Date",
                  "Status",
                  "Receive By",
                ].map((heading) => (
                  <th
                    className="whitespace-nowrap px-2.5 py-2 font-semibold"
                    key={heading}
                    scope="col"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {reportQuery.isFetching ? (
                <tr>
                  <td
                    className="px-3 py-10 text-center text-slate-500"
                    colSpan={10}
                  >
                    Loading collection report…
                  </td>
                </tr>
              ) : !submittedFilters ? (
                <tr>
                  <td
                    className="px-3 py-10 text-center text-slate-500"
                    colSpan={10}
                  >
                    Select a date range and show the report.
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td
                    className="px-3 py-10 text-center text-slate-500"
                    colSpan={10}
                  >
                    No collections match these filters.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr className="hover:bg-slate-50" key={row._id}>
                    <td className="whitespace-nowrap px-2.5 py-2">
                      {row.billNumber ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2">
                      {row.internetId}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2">
                      {row.name}
                    </td>
                    <td className="max-w-56 px-2.5 py-2">{row.address}</td>
                    <td className="whitespace-nowrap px-2.5 py-2">
                      {row.billPeriods || formatMonthYear(row.month, row.year)}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2">
                      {amountFormat.format(row.amount)}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2">
                      {collectionTypeLabels[row.collectionType] ??
                        row.collectionType}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2">
                      {formatDate(row.receivedAt)}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2 capitalize">
                      {statusLabels[row.status] ?? row.status}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2">
                      {row.receivedBy}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {report && rows.length > 0 && (
              <tfoot className="border-t-2 border-slate-200 bg-slate-100 font-bold text-slate-800">
                <tr>
                  <td className="px-2.5 py-2" colSpan={5}>
                    Total
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2">
                    {currency.format(report.totalAmount)}
                  </td>
                  <td colSpan={4} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </section>
  );
}

function SummaryValue({ label, value }) {
  return (
    <div>
      <p className="m-0 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
        {label}
      </p>
      <p className="mb-0 mt-1 text-lg font-bold text-slate-900">{value}</p>
    </div>
  );
}
