"use client";

import EntityPage from "@/components/EntityPage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

const noticeClasses =
  "flex items-center gap-2 rounded-lg border px-3 py-2.5 text-[13px] leading-relaxed";
const selectClasses =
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

function getId(value) {
  if (!value) return "";
  return typeof value === "object" ? String(value._id ?? "") : String(value);
}

function getSublocalityLabel(sublocality) {
  const locality = sublocality.locality?.localityName;
  const city = sublocality.city?.cityName;
  return [sublocality.sublocalityName, locality, city].filter(Boolean).join(" · ");
}

function AreaAllocationManager() {
  const queryClient = useQueryClient();
  const [selectedOfficerId, setSelectedOfficerId] = useState("");
  const [selectedSublocalityIds, setSelectedSublocalityIds] = useState([]);
  const [successMessage, setSuccessMessage] = useState("");

  const officersQuery = useQuery({
    queryKey: ["recovery-officers"],
    queryFn: () => requestJson("/api/recovery-officers"),
  });
  const sublocalitiesQuery = useQuery({
    queryKey: ["records", "sublocality"],
    queryFn: () => requestJson("/api/sublocality"),
  });
  const allocationsQuery = useQuery({
    queryKey: ["area-allocations"],
    queryFn: () => requestJson("/api/area-allocations"),
  });
  const saveMutation = useMutation({
    mutationFn: (data) =>
      requestJson("/api/area-allocations", {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["area-allocations"] });
      setSuccessMessage("Area allocation saved successfully.");
    },
  });

  const officers = officersQuery.data ?? [];
  const sublocalities = sublocalitiesQuery.data ?? [];
  const allocations = allocationsQuery.data ?? [];
  const selectedOfficer = officers.find(
    (officer) => String(officer._id) === selectedOfficerId,
  );
  const assignedToOtherOfficer = new Map();

  for (const allocation of allocations) {
    const ownerId = getId(allocation.officer);
    if (ownerId === selectedOfficerId) continue;

    for (const sublocality of allocation.sublocalities ?? []) {
      assignedToOtherOfficer.set(getId(sublocality), allocation.officer);
    }
  }

  function handleOfficerChange(event) {
    const officerId = event.target.value;
    setSelectedOfficerId(officerId);
    setSuccessMessage("");
    const allocation = allocations.find(
      (entry) => getId(entry.officer) === officerId,
    );
    setSelectedSublocalityIds(
      allocation?.sublocalities.map(getId) ?? [],
    );
  }

  function toggleSublocality(id) {
    setSelectedSublocalityIds((current) =>
      current.includes(id)
        ? current.filter((entry) => entry !== id)
        : [...current, id],
    );
    setSuccessMessage("");
  }

  function handleSubmit(event) {
    event.preventDefault();
    setSuccessMessage("");
    saveMutation.reset();
    saveMutation.mutate({
      officerId: selectedOfficerId,
      sublocalityIds: selectedSublocalityIds,
    });
  }

  const loadError =
    officersQuery.error ?? sublocalitiesQuery.error ?? allocationsQuery.error;
  const isLoading =
    officersQuery.isLoading ||
    sublocalitiesQuery.isLoading ||
    allocationsQuery.isLoading;

  return (
    <section aria-label="Area allocation" className="grid gap-5">
      {loadError && (
        <p className={`${noticeClasses} border-red-200 bg-red-50 text-red-800`} role="alert">
          {loadError.message}
          <button
            className="ml-auto text-xs font-semibold underline"
            onClick={() => {
              officersQuery.refetch();
              sublocalitiesQuery.refetch();
              allocationsQuery.refetch();
            }}
            type="button"
          >
            Retry
          </button>
        </p>
      )}

      <form
        className="grid gap-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-6"
        onSubmit={handleSubmit}
      >
        <div>
          <h2 className="m-0 text-base font-semibold text-slate-800">
            Allocate Sublocalities
          </h2>
          <p className="mb-0 mt-1 text-[13px] text-slate-500">
            Each sublocality can be assigned to one recovery officer.
          </p>
        </div>

        <label className="grid max-w-xl gap-1.5 text-xs font-semibold text-slate-700">
          Recovery Officer
          <select
            className={selectClasses}
            disabled={isLoading || Boolean(loadError)}
            onChange={handleOfficerChange}
            required
            value={selectedOfficerId}
          >
            <option value="">Select recovery officer</option>
            {officers.map((officer) => (
              <option
                disabled={
                  officer.status !== "ACTIVATED" &&
                  String(officer._id) !== selectedOfficerId
                }
                key={officer._id}
                value={officer._id}
              >
                {officer.name}
                {officer.operatorId ? ` (ID ${officer.operatorId})` : ""}
                {officer.status !== "ACTIVATED" ? " · Deactivated" : ""}
              </option>
            ))}
          </select>
        </label>

        {selectedOfficerId && (
          <fieldset
            className="m-0 grid gap-3 border-0 p-0"
            disabled={isLoading || Boolean(loadError)}
          >
            <legend className="mb-2 text-xs font-semibold text-slate-700">
              Sublocalities
              {selectedSublocalityIds.length > 0
                ? ` (${selectedSublocalityIds.length} selected)`
                : ""}
            </legend>
            {sublocalities.length === 0 ? (
              <p className="text-[13px] text-slate-500">
                Add sublocalities before creating an allocation.
              </p>
            ) : (
              <div className="grid max-h-[360px] grid-cols-1 gap-2 overflow-y-auto rounded-lg border border-slate-200 p-3 sm:grid-cols-2">
                {sublocalities.map((sublocality) => {
                  const id = String(sublocality._id);
                  const isSelected = selectedSublocalityIds.includes(id);
                  const otherOfficer = assignedToOtherOfficer.get(id);
                  const isUnavailable = Boolean(otherOfficer);
                  const isInactive = sublocality.isActive === false;

                  return (
                    <label
                      className={`flex min-h-11 items-center gap-3 rounded-md border px-3 py-2 text-[13px] ${
                        isUnavailable
                          ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-400"
                          : "border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                      key={id}
                    >
                      <input
                        checked={isSelected}
                        disabled={
                          isUnavailable ||
                          (isInactive && !isSelected) ||
                          (selectedOfficer?.status !== "ACTIVATED" && !isSelected)
                        }
                        onChange={() => toggleSublocality(id)}
                        type="checkbox"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {getSublocalityLabel(sublocality)}
                        </span>
                        {isUnavailable && (
                          <span className="mt-0.5 block text-[11px]">
                            Assigned to {otherOfficer?.name ?? "another officer"}
                          </span>
                        )}
                        {isInactive && !isUnavailable && (
                          <span className="mt-0.5 block text-[11px] text-slate-400">
                            Inactive
                          </span>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>
        )}

        {saveMutation.isError && (
          <p className={`${noticeClasses} border-red-200 bg-red-50 text-red-800`} role="alert">
            {saveMutation.error.message}
          </p>
        )}
        {successMessage && (
          <p className={`${noticeClasses} border-emerald-200 bg-emerald-50 text-emerald-800`} role="status">
            {successMessage}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {selectedOfficerId && selectedSublocalityIds.length > 0 && (
            <button
              className="min-h-10 rounded-lg border border-slate-200 bg-white px-4 text-[13px] font-semibold text-slate-600 hover:bg-slate-50"
              onClick={() => {
                setSelectedSublocalityIds([]);
                setSuccessMessage("");
              }}
              type="button"
            >
              Clear selection
            </button>
          )}
          <button
            className="min-h-10 rounded-lg bg-sky-600 px-4 text-[13px] font-semibold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={
              !selectedOfficerId ||
              isLoading ||
              Boolean(loadError) ||
              saveMutation.isPending
            }
            type="submit"
          >
            {saveMutation.isPending ? "Saving…" : "Save Allocation"}
          </button>
        </div>
      </form>

      <section
        aria-label="Current allocations"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="border-b border-slate-200 px-4 py-4">
          <h2 className="m-0 text-base font-semibold text-slate-800">
            Current Allocations
          </h2>
        </div>
        {allocationsQuery.isLoading ? (
          <p className="p-6 text-center text-[13px] text-slate-500">
            Loading allocations…
          </p>
        ) : allocations.length === 0 ? (
          <p className="p-6 text-center text-[13px] text-slate-500">
            No sublocalities have been allocated yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {allocations.map((allocation) => (
              <article
                className="grid gap-2 px-4 py-4 sm:grid-cols-[minmax(160px,0.7fr)_minmax(0,2fr)] sm:gap-6"
                key={allocation._id}
              >
                <div>
                  <p className="m-0 text-[13px] font-semibold text-slate-800">
                    {allocation.officer?.name ?? "Unknown officer"}
                  </p>
                  <p className="mb-0 mt-1 text-xs text-slate-500">
                    {allocation.officer?.operatorId
                      ? `ID ${allocation.officer.operatorId}`
                      : "No operator ID"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(allocation.sublocalities ?? []).map((sublocality) => (
                    <span
                      className="rounded-full bg-sky-50 px-3 py-1 text-xs font-medium text-sky-700"
                      key={sublocality._id}
                    >
                      {getSublocalityLabel(sublocality)}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}

export default function AreaAllocationPage() {
  return (
    <EntityPage pageId="areaAllocation">
      <AreaAllocationManager />
    </EntityPage>
  );
}
