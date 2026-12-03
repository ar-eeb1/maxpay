"use client";

import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { createPortal } from "react-dom";
import { useMemo, useState } from "react";
import { ENTITIES } from "@/lib/entities";
import UserForm from "./UserForm";

const noticeClasses =
  "flex items-center gap-2 rounded-lg border px-3 py-2.5 text-[13px] leading-relaxed";
const inputClasses =
  "h-9 rounded-md border border-slate-300 bg-white px-2.5 text-[13px] text-slate-800 outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100";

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

function formatInstallationDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  const day = new Intl.DateTimeFormat("en-GB", { day: "2-digit" }).format(date);
  const month = new Intl.DateTimeFormat("en-GB", { month: "short" }).format(date);
  const year = new Intl.DateTimeFormat("en-GB", { year: "numeric" }).format(date);

  return `${day}/${month}/${year}`;
}

function formatDeletedAt(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "an unknown date"
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

function formatAmount(value) {
  if (value == null || value === "") return "—";
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(
    Number(value),
  );
}

function getConnectionLabel(type) {
  if (type === "BOTH") return "Internet + Cable";
  return type === "CABLE" ? "Cable" : "Internet";
}

function getAmountLabel(record) {
  if (record.connectionType === "CABLE") {
    return `Cable ${formatAmount(record.cableAmount)}`;
  }
  if (record.connectionType === "BOTH") {
    return `Internet ${formatAmount(record.internetAmount)} / Cable ${formatAmount(record.cableAmount)}`;
  }
  return `Internet ${formatAmount(record.internetAmount)}`;
}

export default function UsersDetailsManager() {
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [connectionFilter, setConnectionFilter] = useState("ALL");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(0);
  const [actionMenu, setActionMenu] = useState(null);
  const [successMessage, setSuccessMessage] = useState("");

  const relationResources = useMemo(
    () =>
      [...new Set(
        ENTITIES.customers.fields
          .filter((field) => field.type === "relation")
          .map((field) => field.resource),
      )],
    [],
  );
  const relationQueries = useQueries({
    queries: relationResources.map((resource) => ({
      queryKey: ["records", resource],
      queryFn: () => requestJson(`/api/${resource}`),
    })),
  });
  const relatedRecords = Object.fromEntries(
    relationResources.map((resource, index) => [
      resource,
      relationQueries[index].data ?? [],
    ]),
  );
  const recordsQuery = useQuery({
    queryKey: ["users"],
    queryFn: () => requestJson("/api/users"),
  });

  const saveMutation = useMutation({
    mutationFn: ({ record, id }) =>
      requestJson(id ? `/api/users/${id}` : "/api/users", {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify(record),
      }),
    onSuccess: async (_result, variables) => {
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      setFormOpen(false);
      setEditingRecord(null);
      setSuccessMessage(
        variables.id ? "User updated successfully." : "User saved successfully.",
      );
    },
  });
  const deactivateMutation = useMutation({
    mutationFn: (id) =>
      requestJson(`/api/users/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "INACTIVE" }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      setSuccessMessage("User deactivated successfully.");
    },
  });
  const deleteMutation = useMutation({
    mutationFn: (id) =>
      requestJson(`/api/users/${id}`, {
        method: "DELETE",
      }),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["users"] }),
        queryClient.invalidateQueries({ queryKey: ["deleted-users"] }),
      ]);
      setSuccessMessage(
        `User deleted on ${formatDeletedAt(result.deletedAt)}. View it under Logs > Deleted Users.`,
      );
    },
  });

  const records = recordsQuery.data ?? [];
  const normalizedSearch = searchText.trim().toLowerCase();
  const filteredRecords = records.filter((record) => {
    const matchesSearch =
      !normalizedSearch ||
      [
        record.internetId,
        record.name,
        record.address,
        record.cell1,
        record.cell2,
        record.connectionType,
        record.status,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(normalizedSearch));
    const matchesStatus = statusFilter === "ALL" || record.status === statusFilter;
    const matchesConnection =
      connectionFilter === "ALL" || record.connectionType === connectionFilter;

    return matchesSearch && matchesStatus && matchesConnection;
  });
  const pageCount = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const visiblePage = Math.min(currentPage, pageCount - 1);
  const visibleRecords = filteredRecords.slice(
    visiblePage * pageSize,
    (visiblePage + 1) * pageSize,
  );
  const relationLoading = relationQueries.some((query) => query.isLoading);
  const relationError = relationQueries.find((query) => query.isError);
  const firstRecord =
    filteredRecords.length === 0 ? 0 : visiblePage * pageSize + 1;
  const lastRecord = Math.min((visiblePage + 1) * pageSize, filteredRecords.length);

  function openCreateForm() {
    setSuccessMessage("");
    saveMutation.reset();
    setEditingRecord(null);
    setFormOpen((isOpen) => !isOpen);
  }

  function openEditForm(record) {
    setActionMenu(null);
    setSuccessMessage("");
    saveMutation.reset();
    setEditingRecord(record);
    setFormOpen(true);
  }

  function showActionMenu(event, record) {
    if (actionMenu?.record._id === record._id) {
      setActionMenu(null);
      return;
    }

    const bounds = event.currentTarget.getBoundingClientRect();
    setActionMenu({
      record,
      top: Math.max(8, Math.min(bounds.bottom + 4, window.innerHeight - 150)),
      left: Math.max(8, Math.min(bounds.right - 152, window.innerWidth - 160)),
    });
  }

  return (
    <section aria-label="Users Details records" className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-sky-500 px-3.5 text-[13px] font-semibold text-white transition hover:bg-sky-600 disabled:cursor-wait disabled:opacity-60"
          disabled={relationLoading || Boolean(relationError)}
          onClick={openCreateForm}
          type="button"
        >
          <span aria-hidden="true" className="text-base leading-none">+</span>
          {formOpen && !editingRecord ? "Cancel" : "Add"}
        </button>
        <button
          aria-expanded={filtersOpen}
          className={`inline-flex min-h-9 items-center gap-2 rounded-lg border px-3.5 text-[13px] font-semibold transition ${
            filtersOpen
              ? "border-sky-200 bg-sky-50 text-sky-700"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
          onClick={() => setFiltersOpen((isOpen) => !isOpen)}
          type="button"
        >
          <span aria-hidden="true">⌄</span>
          Filters
        </button>
        <span className="ml-auto text-[13px] text-slate-500">
          {recordsQuery.isLoading
            ? "Loading users…"
            : recordsQuery.isError
              ? "Users unavailable"
              : `${filteredRecords.length} of ${records.length} users`}
        </span>
      </div>

      {filtersOpen && (
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            Status
            <select
              className={inputClasses}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setCurrentPage(0);
              }}
              value={statusFilter}
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="DISCONNECTED">Disconnected</option>
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            Connection type
            <select
              className={inputClasses}
              onChange={(event) => {
                setConnectionFilter(event.target.value);
                setCurrentPage(0);
              }}
              value={connectionFilter}
            >
              <option value="ALL">All connection types</option>
              <option value="INTERNET">Internet</option>
              <option value="CABLE">Cable</option>
              <option value="BOTH">Internet + Cable</option>
            </select>
          </label>
        </div>
      )}

      {formOpen && (
        <UserForm
          key={editingRecord?._id ?? "new"}
          isSaving={saveMutation.isPending}
          onCancel={() => {
            setFormOpen(false);
            setEditingRecord(null);
          }}
          onSubmit={(record) =>
            saveMutation.mutate({ record, id: editingRecord?._id })
          }
          record={editingRecord}
          relatedRecords={relatedRecords}
          relationError={relationError?.error}
          relationLoading={relationLoading}
          saveError={saveMutation.error}
        />
      )}

      {successMessage && (
        <p className={`${noticeClasses} border-emerald-200 bg-emerald-50 text-emerald-800`} role="status">
          {successMessage}
        </p>
      )}
      {recordsQuery.isError && (
        <p className={`${noticeClasses} border-red-200 bg-red-50 text-red-800`} role="alert">
          {recordsQuery.error.message}
          <button
            className="ml-auto border-0 bg-transparent text-xs font-semibold text-red-800 underline"
            onClick={() => recordsQuery.refetch()}
            type="button"
          >
            Retry
          </button>
        </p>
      )}
      {(deactivateMutation.isError || deleteMutation.isError) && (
        <p className={`${noticeClasses} border-red-200 bg-red-50 text-red-800`} role="alert">
          {(deactivateMutation.error ?? deleteMutation.error).message}
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
          <label className="flex items-center gap-2 text-[13px] text-slate-700">
            Show
            <select
              aria-label="Users per page"
              className={inputClasses}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setCurrentPage(0);
              }}
              value={pageSize}
            >
              {[10, 25, 50, 100].map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
            entries per page
          </label>
          <label className="flex items-center gap-2 text-[13px] text-slate-700">
            Search:
            <input
              className={`${inputClasses} w-[min(240px,55vw)]`}
              onChange={(event) => {
                setSearchText(event.target.value);
                setCurrentPage(0);
              }}
              type="search"
              value={searchText}
            />
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-[1080px] divide-y divide-slate-200 text-left">
            <thead className="bg-white">
              <tr>
                {["ID", "INTERNET ID", "NAME", "ADDRESS", "CONTACT", "TYPE", "INSTALL DATE", "CABLE / INTERNET", "STATUS", "OPTIONS"].map((heading) => (
                  <th
                    className="whitespace-nowrap px-3 py-3 text-[10px] font-bold uppercase tracking-wide text-slate-700"
                    key={heading}
                    scope="col"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recordsQuery.isLoading ? (
                <tr>
                  <td className="py-12 text-center text-[13px] text-slate-500" colSpan={10}>
                    Loading users…
                  </td>
                </tr>
              ) : recordsQuery.isError ? (
                <tr>
                  <td className="py-12 text-center text-[13px] text-slate-500" colSpan={10}>
                    Users could not be loaded.
                  </td>
                </tr>
              ) : visibleRecords.length === 0 ? (
                <tr>
                  <td className="py-12 text-center text-[13px] text-slate-500" colSpan={10}>
                    {records.length === 0
                      ? "No users have been added yet."
                      : "No users match these filters."}
                  </td>
                </tr>
              ) : (
                visibleRecords.map((record) => (
                  <tr className="transition-colors hover:bg-slate-50" key={record._id}>
                    <td className="whitespace-nowrap px-3 py-3 text-[12px] font-semibold text-slate-800" title={record._id}>
                      {record.userNumber ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[12px] text-slate-800">
                      {record.internetId || "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[12px] font-semibold text-slate-800">
                      {record.name || "—"}
                    </td>
                    <td className="max-w-[200px] px-3 py-3 text-[12px] text-slate-700">
                      {record.address || "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[12px] text-slate-700">
                      {[record.cell1, record.cell2].filter(Boolean).join(" / ") || "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[12px] text-slate-700">
                      {getConnectionLabel(record.connectionType)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[12px] text-slate-700">
                      {formatInstallationDate(record.installationDate)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[12px] text-slate-700">
                      {getAmountLabel(record)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[12px]">
                      <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        record.status === "ACTIVE"
                          ? "border-emerald-300 text-emerald-700"
                          : record.status === "DISCONNECTED"
                            ? "border-red-300 text-red-700"
                            : "border-slate-300 text-slate-600"
                      }`}>
                        {record.status === "ACTIVE"
                          ? "Active"
                          : record.status === "DISCONNECTED"
                            ? "Disconnected"
                            : "Inactive"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-[12px]">
                      <button
                        aria-label={`Actions for ${record.name}`}
                        className="grid size-7 place-items-center rounded-md border border-slate-300 bg-white text-base leading-none text-slate-700 hover:bg-slate-50"
                        onClick={(event) => showActionMenu(event, record)}
                        type="button"
                      >
                        ⋮
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-[12px] text-slate-600">
          <span>
            Showing {firstRecord} to {lastRecord} of {filteredRecords.length} entries
          </span>
          <div className="flex items-center gap-1">
            <button
              className="rounded px-2 py-1 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
              disabled={visiblePage === 0}
              onClick={() => setCurrentPage(visiblePage - 1)}
              type="button"
            >
              Previous
            </button>
            <span className="rounded border border-sky-200 bg-sky-50 px-2.5 py-1 font-semibold text-sky-700">
              {visiblePage + 1}
            </span>
            <span className="px-1">of {pageCount}</span>
            <button
              className="rounded px-2 py-1 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
              disabled={visiblePage >= pageCount - 1}
              onClick={() => setCurrentPage(visiblePage + 1)}
              type="button"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {actionMenu && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-50" onClick={() => setActionMenu(null)}>
          <div
            className="fixed w-40 rounded-lg border border-slate-200 bg-white p-1.5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
            style={{ left: actionMenu.left, top: actionMenu.top }}
          >
            <button
              className="flex w-full items-center rounded-md px-2.5 py-2 text-left text-[13px] text-slate-700 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-50"
              disabled={relationLoading || Boolean(relationError)}
              onClick={() => openEditForm(actionMenu.record)}
              type="button"
            >
              Edit
            </button>
            <button
              className="flex w-full items-center rounded-md px-2.5 py-2 text-left text-[13px] text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={actionMenu.record.status !== "ACTIVE" || deactivateMutation.isPending}
              onClick={() => {
                deactivateMutation.reset();
                setActionMenu(null);
                deactivateMutation.mutate(actionMenu.record._id);
              }}
              type="button"
            >
              Deactivate
            </button>
            <button
              className="flex w-full items-center rounded-md px-2.5 py-2 text-left text-[13px] text-red-700 hover:bg-red-50"
              onClick={() => {
                const record = actionMenu.record;
                setActionMenu(null);
                if (window.confirm(`Delete user ${record.name || record.internetId}? They will no longer appear in Active or Inactive users.`)) {
                  deleteMutation.reset();
                  deleteMutation.mutate(record._id);
                }
              }}
              type="button"
            >
              Delete
            </button>
          </div>
        </div>,
        document.body,
      )}
    </section>
  );
}
