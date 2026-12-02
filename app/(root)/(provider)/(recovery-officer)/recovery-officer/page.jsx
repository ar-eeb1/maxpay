"use client";

import EntityPage from "@/components/EntityPage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createPortal } from "react-dom";
import { useState } from "react";

const noticeClasses =
  "flex items-center gap-2 rounded-lg border px-3 py-2.5 text-[13px] leading-relaxed";
const fieldClasses =
  "min-h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100";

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
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

function RecoveryOfficerManager() {
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editingOfficer, setEditingOfficer] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [actionMenu, setActionMenu] = useState(null);
  const [successMessage, setSuccessMessage] = useState("");

  const recordsQuery = useQuery({
    queryKey: ["recovery-officers"],
    queryFn: () => requestJson("/api/recovery-officers"),
  });
  const saveMutation = useMutation({
    mutationFn: ({ id, record }) =>
      requestJson(
        id ? `/api/recovery-officers/${id}` : "/api/recovery-officers",
        {
          method: id ? "PATCH" : "POST",
          body: JSON.stringify(record),
        },
      ),
    onSuccess: async (_result, variables) => {
      await queryClient.invalidateQueries({ queryKey: ["recovery-officers"] });
      setFormOpen(false);
      setEditingOfficer(null);
      setSuccessMessage(
        variables.id
          ? "Recovery officer updated successfully."
          : "Recovery officer added successfully.",
      );
    },
  });
  const statusMutation = useMutation({
    mutationFn: ({ id, status }) =>
      requestJson(`/api/recovery-officers/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["recovery-officers"] });
      setSuccessMessage("Recovery officer status updated.");
    },
  });
  const deleteMutation = useMutation({
    mutationFn: (id) =>
      requestJson(`/api/recovery-officers/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["recovery-officers"] });
      setSuccessMessage("Recovery officer deleted.");
    },
  });

  const records = recordsQuery.data ?? [];
  const search = searchText.trim().toLowerCase();
  const filteredRecords = records.filter((record) => {
    const matchesSearch =
      !search ||
      [record.name, record.operatorId, record.cnic, record.cell]
        .filter((value) => value != null && value !== "")
        .some((value) => String(value).toLowerCase().includes(search));
    const matchesStatus =
      statusFilter === "ALL" || record.status === statusFilter;
    return matchesSearch && matchesStatus;
  });
  const activeCount = records.filter(
    (record) => record.status === "ACTIVATED",
  ).length;

  function openCreateForm() {
    setSuccessMessage("");
    saveMutation.reset();
    setEditingOfficer(null);
    setFormOpen((isOpen) => !isOpen);
  }

  function openEditForm(officer) {
    setActionMenu(null);
    setSuccessMessage("");
    saveMutation.reset();
    setEditingOfficer(officer);
    setFormOpen(true);
  }

  function submitForm(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const record = {
      name: String(formData.get("name") ?? "").trim(),
      address: String(formData.get("address") ?? "").trim(),
      cnic: String(formData.get("cnic") ?? "").trim(),
      cell: String(formData.get("cell") ?? "").trim(),
      joiningDate: formData.get("joiningDate"),
      salary: Number(formData.get("salary")),
      status: formData.get("status"),
    };
    const operatorId = formData.get("operatorId");
    const password = formData.get("password");

    record.operatorId =
      operatorId === "" ? null : Number(operatorId);
    if (typeof password === "string" && password.length > 0) {
      record.password = password;
    }

    saveMutation.mutate({ id: editingOfficer?._id, record });
  }

  function showActionMenu(event, officer) {
    if (actionMenu?.officer._id === officer._id) {
      setActionMenu(null);
      return;
    }

    const bounds = event.currentTarget.getBoundingClientRect();
    setActionMenu({
      officer,
      top: Math.max(8, Math.min(bounds.bottom + 4, window.innerHeight - 132)),
      left: Math.max(8, Math.min(bounds.right - 152, window.innerWidth - 160)),
    });
  }

  return (
    <section aria-label="Recovery officers" className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-sky-600 px-4 text-[13px] font-semibold text-white transition hover:bg-sky-700"
          onClick={openCreateForm}
          type="button"
        >
          <span aria-hidden="true" className="text-base leading-none">+</span>
          {formOpen && !editingOfficer ? "Cancel" : "Add Operator"}
        </button>
        <label className="ml-auto flex items-center gap-2 text-[13px] text-slate-600">
          Status
          <select
            className={fieldClasses}
            onChange={(event) => setStatusFilter(event.target.value)}
            value={statusFilter}
          >
            <option value="ALL">All</option>
            <option value="ACTIVATED">Activated</option>
            <option value="DEACTIVATED">Deactivated</option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="m-0 text-xs text-slate-500">Total operators</p>
          <p className="mb-0 mt-2 text-2xl font-bold text-slate-800">{records.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="m-0 text-xs text-slate-500">Activated</p>
          <p className="mb-0 mt-2 text-2xl font-bold text-emerald-700">{activeCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 max-sm:col-span-2 sm:col-span-1">
          <p className="m-0 text-xs text-slate-500">Deactivated</p>
          <p className="mb-0 mt-2 text-2xl font-bold text-slate-700">{records.length - activeCount}</p>
        </div>
      </div>

      {formOpen && (
        <form
          className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-6"
          key={editingOfficer?._id ?? "new"}
          onSubmit={submitForm}
        >
          <div>
            <h2 className="m-0 text-base font-semibold text-slate-800">
              {editingOfficer ? "Edit Operator" : "Add Operator"}
            </h2>
            <p className="mb-0 mt-1 text-[13px] text-slate-500">
              Enter the operator’s profile and employment details.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
              Name <span className="text-red-600">*</span>
              <input className={fieldClasses} name="name" required defaultValue={editingOfficer?.name ?? ""} />
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
              ID <span className="font-normal text-slate-400">(numeric, optional)</span>
              <input
                className={fieldClasses}
                min="1"
                name="operatorId"
                step="1"
                type="number"
                defaultValue={editingOfficer?.operatorId ?? ""}
              />
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
              Password <span className="font-normal text-slate-400">(optional)</span>
              <input
                autoComplete="new-password"
                className={fieldClasses}
                name="password"
                placeholder={editingOfficer ? "Leave blank to keep current password" : ""}
                type="password"
              />
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-slate-700 sm:col-span-2 lg:col-span-3">
              Address <span className="text-red-600">*</span>
              <input className={fieldClasses} name="address" required defaultValue={editingOfficer?.address ?? ""} />
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
              CNIC <span className="text-red-600">*</span>
              <input className={fieldClasses} name="cnic" required defaultValue={editingOfficer?.cnic ?? ""} />
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
              Cell <span className="text-red-600">*</span>
              <input className={fieldClasses} name="cell" required type="tel" defaultValue={editingOfficer?.cell ?? ""} />
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
              Joining Date <span className="text-red-600">*</span>
              <input
                className={fieldClasses}
                name="joiningDate"
                required
                type="date"
                defaultValue={editingOfficer?.joiningDate ? new Date(editingOfficer.joiningDate).toISOString().slice(0, 10) : ""}
              />
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
              Salary <span className="text-red-600">*</span>
              <input
                className={fieldClasses}
                min="0"
                name="salary"
                required
                step="any"
                type="number"
                defaultValue={editingOfficer?.salary ?? ""}
              />
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
              Status <span className="text-red-600">*</span>
              <select
                className={fieldClasses}
                name="status"
                required
                defaultValue={editingOfficer?.status ?? "ACTIVATED"}
              >
                <option value="ACTIVATED">Activated</option>
                <option value="DEACTIVATED">Deactivated</option>
              </select>
            </label>
          </div>
          {saveMutation.isError && (
            <p className={`${noticeClasses} border-red-200 bg-red-50 text-red-800`} role="alert">
              {saveMutation.error.message}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              className="min-h-10 rounded-lg border border-slate-200 bg-white px-4 text-[13px] font-semibold text-slate-600 hover:bg-slate-50"
              onClick={() => {
                setFormOpen(false);
                setEditingOfficer(null);
              }}
              type="button"
            >
              Cancel
            </button>
            <button
              className="min-h-10 rounded-lg bg-sky-600 px-4 text-[13px] font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
              disabled={saveMutation.isPending}
              type="submit"
            >
              {saveMutation.isPending ? "Saving…" : editingOfficer ? "Update Operator" : "Save Operator"}
            </button>
          </div>
        </form>
      )}

      {successMessage && (
        <p className={`${noticeClasses} border-emerald-200 bg-emerald-50 text-emerald-800`} role="status">
          {successMessage}
        </p>
      )}
      {recordsQuery.isError && (
        <p className={`${noticeClasses} border-red-200 bg-red-50 text-red-800`} role="alert">
          {recordsQuery.error.message}
          <button className="ml-auto text-xs underline" onClick={() => recordsQuery.refetch()} type="button">
            Retry
          </button>
        </p>
      )}
      {(statusMutation.isError || deleteMutation.isError) && (
        <p className={`${noticeClasses} border-red-200 bg-red-50 text-red-800`} role="alert">
          {(statusMutation.error ?? deleteMutation.error).message}
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
          <p className="m-0 text-[13px] text-slate-500">
            {filteredRecords.length} {filteredRecords.length === 1 ? "operator" : "operators"}
          </p>
          <input
            aria-label="Search operators"
            className={`${fieldClasses} w-[min(260px,100%)]`}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Search operators"
            type="search"
            value={searchText}
          />
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-[900px] divide-y divide-slate-200 text-left">
            <thead className="bg-slate-50">
              <tr>
                {["ID", "Name", "Address", "CNIC", "Cell", "Joining Date", "Salary", "Status", "Options"].map((heading) => (
                  <th className="whitespace-nowrap px-4 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500" key={heading}>
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recordsQuery.isLoading ? (
                <tr><td className="py-12 text-center text-sm text-slate-500" colSpan={9}>Loading operators…</td></tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td className="py-12 text-center text-sm text-slate-500" colSpan={9}>
                    {records.length === 0 ? "No operators have been added yet." : "No operators match the search."}
                  </td>
                </tr>
              ) : (
                filteredRecords.map((officer) => (
                  <tr className="hover:bg-slate-50" key={officer._id}>
                    <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700">{officer.operatorId ?? "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-[13px] font-semibold text-slate-800">{officer.name}</td>
                    <td className="max-w-[220px] px-4 py-3 text-[13px] text-slate-700">{officer.address}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700">{officer.cnic}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700">{officer.cell}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700">{formatDate(officer.joiningDate)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700">{new Intl.NumberFormat().format(officer.salary)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-[12px]">
                      <span className={`rounded-full border px-2 py-1 font-semibold ${
                        officer.status === "ACTIVATED"
                          ? "border-emerald-300 text-emerald-700"
                          : "border-slate-300 text-slate-600"
                      }`}>
                        {officer.status === "ACTIVATED" ? "Activated" : "Deactivated"}
                      </span>
                    </td>
                    <td className="px-4 py-2">
                      <button
                        aria-label={`Actions for ${officer.name}`}
                        className="grid size-8 place-items-center rounded-md border border-slate-200 text-base text-slate-700 hover:bg-slate-50"
                        onClick={(event) => showActionMenu(event, officer)}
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
      </div>

      {actionMenu && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-50" onClick={() => setActionMenu(null)}>
          <div
            className="fixed w-44 rounded-lg border border-slate-200 bg-white p-1.5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
            style={{ left: actionMenu.left, top: actionMenu.top }}
          >
            <button
              className="flex w-full rounded-md px-2.5 py-2 text-left text-[13px] text-slate-700 hover:bg-slate-50"
              onClick={() => openEditForm(actionMenu.officer)}
              type="button"
            >
              Edit
            </button>
            <button
              className="flex w-full rounded-md px-2.5 py-2 text-left text-[13px] text-slate-700 hover:bg-slate-50"
              onClick={() => {
                const officer = actionMenu.officer;
                const status = officer.status === "ACTIVATED" ? "DEACTIVATED" : "ACTIVATED";
                setActionMenu(null);
                setSuccessMessage("");
                statusMutation.reset();
                statusMutation.mutate({ id: officer._id, status });
              }}
              type="button"
            >
              {actionMenu.officer.status === "ACTIVATED" ? "Deactivate" : "Activate"}
            </button>
            <button
              className="flex w-full rounded-md px-2.5 py-2 text-left text-[13px] text-red-700 hover:bg-red-50"
              onClick={() => {
                const officer = actionMenu.officer;
                setActionMenu(null);
                if (window.confirm(`Delete recovery officer ${officer.name}?`)) {
                  deleteMutation.reset();
                  deleteMutation.mutate(officer._id);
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

export default function RecoveryOfficerPage() {
  return (
    <EntityPage pageId="recoveryOfficer">
      <RecoveryOfficerManager />
    </EntityPage>
  );
}
