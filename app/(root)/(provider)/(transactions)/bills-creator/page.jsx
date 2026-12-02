"use client";

import EntityPage from "@/components/EntityPage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

const fieldClasses =
  "min-h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100";
const noticeClasses =
  "flex items-center gap-2 rounded-lg border px-3 py-2.5 text-[13px] leading-relaxed";
const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const currency = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "PKR",
  maximumFractionDigits: 2,
});

async function requestJson(url, options) {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options?.body ? { "Content-Type": "application/json" } : {}),
      ...options?.headers,
    },
  });
  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error || "The request could not be completed.");
  }

  return result.data;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

function getServiceLabel(serviceType) {
  if (serviceType === "ALL") return "Internet + Cable";
  return serviceType === "CABLE" ? "Cable" : "Internet";
}

function BillsCreatorContent() {
  const queryClient = useQueryClient();
  const today = new Date();
  const currentYear = today.getFullYear();
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [year, setYear] = useState(currentYear);
  const [serviceType, setServiceType] = useState("INTERNET");
  const [sublocalityId, setSublocalityId] = useState("");
  const [selectedRunId, setSelectedRunId] = useState("");
  const [message, setMessage] = useState("");

  const runsQuery = useQuery({
    queryKey: ["billing-runs"],
    queryFn: () => requestJson("/api/bills"),
  });
  const sublocalitiesQuery = useQuery({
    queryKey: ["records", "sublocality"],
    queryFn: () => requestJson("/api/sublocality"),
  });
  const generateMutation = useMutation({
    mutationFn: () =>
      requestJson("/api/bills/generate", {
        method: "POST",
        body: JSON.stringify({ month, year, serviceType, sublocalityId }),
      }),
    onSuccess: async (run) => {
      await queryClient.invalidateQueries({ queryKey: ["billing-runs"] });
      setSelectedRunId(run._id);
      setMessage(
        `${run.billCount} bills created for ${monthNames[run.month - 1]} ${run.year}.`,
      );
    },
  });
  const deleteMutation = useMutation({
    mutationFn: (id) =>
      requestJson(`/api/bills/${id}`, { method: "DELETE" }),
    onSuccess: async (run) => {
      await queryClient.invalidateQueries({ queryKey: ["billing-runs"] });
      setMessage(
        `Bill run deleted. ${currency.format(run.returnedCredit)} returned to customer credit.`,
      );
    },
  });

  const runs = runsQuery.data ?? [];
  const selectedRun = runs.find((run) => run._id === selectedRunId);

  function createBills(event) {
    event.preventDefault();
    setMessage("");
    generateMutation.reset();
    generateMutation.mutate();
  }

  function deleteSelectedRun() {
    if (!selectedRun || selectedRun.status === "DELETED") return;
    if (
      !window.confirm(
        "Delete this bill run? Any amounts already received or applied as credit will be returned as customer credit.",
      )
    ) {
      return;
    }

    setMessage("");
    deleteMutation.reset();
    deleteMutation.mutate(selectedRun._id);
  }

  return (
    <EntityPage pageId="billsCreator">
      <div className="grid gap-5">
        <form
          className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[1fr_1fr_1fr_1.2fr_auto_auto] md:items-end md:p-5"
          onSubmit={createBills}
        >
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            Month
            <select
              className={fieldClasses}
              onChange={(event) => setMonth(Number(event.target.value))}
              value={month}
            >
              {monthNames.map((name, index) => (
                <option key={name} value={index + 1}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            Year
            <select
              className={fieldClasses}
              onChange={(event) => setYear(Number(event.target.value))}
              value={year}
            >
              {Array.from({ length: 11 }, (_, index) => currentYear - 5 + index).map(
                (optionYear) => (
                  <option key={optionYear} value={optionYear}>
                    {optionYear}
                  </option>
                ),
              )}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            Bill Type
            <select
              className={fieldClasses}
              onChange={(event) => setServiceType(event.target.value)}
              value={serviceType}
            >
              <option value="INTERNET">Internet</option>
              <option value="CABLE">Cable</option>
              <option value="ALL">Internet + Cable</option>
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            Sublocality
            <select
              className={fieldClasses}
              disabled={sublocalitiesQuery.isLoading || sublocalitiesQuery.isError}
              onChange={(event) => setSublocalityId(event.target.value)}
              value={sublocalityId}
            >
              <option value="">All</option>
              {(sublocalitiesQuery.data ?? []).map((sublocality) => (
                <option key={sublocality._id} value={sublocality._id}>
                  {sublocality.sublocalityName}
                </option>
              ))}
            </select>
          </label>
          <button
            className="min-h-10 rounded-lg bg-sky-600 px-5 text-[13px] font-semibold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={
              generateMutation.isPending ||
              sublocalitiesQuery.isLoading ||
              Boolean(sublocalitiesQuery.error)
            }
            type="submit"
          >
            {generateMutation.isPending ? "Creating…" : "Create"}
          </button>
          <button
            className="min-h-10 rounded-lg bg-red-600 px-5 text-[13px] font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={
              !selectedRun ||
              selectedRun.status === "DELETED" ||
              deleteMutation.isPending
            }
            onClick={deleteSelectedRun}
            type="button"
          >
            {deleteMutation.isPending ? "Deleting…" : "Delete"}
          </button>
        </form>

        {(sublocalitiesQuery.error ||
          runsQuery.error ||
          generateMutation.error ||
          deleteMutation.error) && (
          <p
            className={`${noticeClasses} border-red-200 bg-red-50 text-red-800`}
            role="alert"
          >
            {(
              sublocalitiesQuery.error ??
              runsQuery.error ??
              generateMutation.error ??
              deleteMutation.error
            ).message}
          </p>
        )}
        {message && (
          <p
            className={`${noticeClasses} border-emerald-200 bg-emerald-50 text-emerald-800`}
            role="status"
          >
            {message}
          </p>
        )}

        <section
          aria-label="Bill runs"
          className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4">
            <div>
              <h2 className="m-0 text-base font-semibold text-slate-800">
                Generated Bills
              </h2>
              <p className="mb-0 mt-1 text-xs text-slate-500">
                Active users are billed using their saved service amount or package price less discount.
              </p>
            </div>
            <span className="text-xs text-slate-500">{runs.length} bill runs</span>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-[900px] divide-y divide-slate-200 text-left">
              <thead className="bg-slate-50">
                <tr>
                  {[
                    "Select",
                    "ID",
                    "Month",
                    "Amount",
                    "Users",
                    "Connection Type",
                    "Sublocality",
                    "Status",
                    "Date",
                  ].map((heading) => (
                    <th
                      className="whitespace-nowrap px-4 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500"
                      key={heading}
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {runsQuery.isLoading ? (
                  <tr>
                    <td
                      className="py-12 text-center text-sm text-slate-500"
                      colSpan={9}
                    >
                      Loading bill runs…
                    </td>
                  </tr>
                ) : runs.length === 0 ? (
                  <tr>
                    <td
                      className="py-12 text-center text-sm text-slate-500"
                      colSpan={9}
                    >
                      No bills have been generated yet.
                    </td>
                  </tr>
                ) : (
                  runs.map((run) => (
                    <tr
                      className={`hover:bg-slate-50 ${
                        run.status === "DELETED" ? "text-slate-400" : ""
                      }`}
                      key={run._id}
                    >
                      <td className="px-4 py-3">
                        <input
                          aria-label={`Select bill run ${run._id}`}
                          checked={selectedRunId === run._id}
                          onChange={() => setSelectedRunId(run._id)}
                          type="radio"
                          name="selectedBillRun"
                        />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[13px]">
                        {run._id.slice(-8).toUpperCase()}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[13px] font-semibold">
                        {monthNames[run.month - 1]?.slice(0, 3)} {run.year}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[13px]">
                        <span className="font-semibold">
                          {currency.format(run.totalAmount)}
                        </span>
                        {run.creditApplied > 0 && (
                          <span className="mt-1 block text-[11px] text-slate-500">
                            {currency.format(run.creditApplied)} credit applied
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[13px]">
                        {run.customerCount}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[13px]">
                        {getServiceLabel(run.serviceType)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[13px]">
                        {run.sublocalityName || "All"}
                      </td>
                      <td className="px-4 py-3 text-[12px]">
                        <span
                          className={`rounded-full border px-2 py-1 font-semibold ${
                            run.status === "DELETED"
                              ? "border-red-300 text-red-700"
                              : "border-emerald-300 text-emerald-700"
                          }`}
                        >
                          {run.status === "DELETED" ? "Deleted" : "Created"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[13px]">
                        {formatDate(run.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </EntityPage>
  );
}

export default function BillsCreatorPage() {
  return <BillsCreatorContent />;
}
