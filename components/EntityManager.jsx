"use client";

import { useMutation, useQuery, useQueries, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ENTITIES, getEntityListField } from "@/lib/entities";

const controlClasses =
  "min-h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[13px] font-normal text-slate-800 outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100";
const noticeClasses =
  "flex items-center gap-2 rounded-lg border px-3 py-2.5 text-[13px] leading-relaxed";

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

function getRelationId(value) {
  if (!value) return "";
  return typeof value === "object" ? String(value._id ?? "") : String(value);
}

export default function EntityManager({ resourceKey }) {
  const entity = ENTITIES[resourceKey];
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [connectionType, setConnectionType] = useState("INTERNET");
  const [selectedRelations, setSelectedRelations] = useState({});
  const [successMessage, setSuccessMessage] = useState("");

  const relationResources = useMemo(
    () =>
      [...new Set(
        entity.fields
          .filter((field) => field.type === "relation")
          .map((field) => field.resource),
      )],
    [entity],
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
    queryKey: ["records", resourceKey],
    queryFn: () => requestJson(`/api/${resourceKey}`),
  });

  const createMutation = useMutation({
    mutationFn: (record) =>
      requestJson(`/api/${resourceKey}`, {
        method: "POST",
        body: JSON.stringify(record),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["records", resourceKey] });
      setFormOpen(false);
      setSelectedRelations({});
      setConnectionType("INTERNET");
      setSuccessMessage(`${entity.singular} saved successfully.`);
    },
  });

  function handleSubmit(event) {
    event.preventDefault();
    setSuccessMessage("");

    const formData = new FormData(event.currentTarget);
    const values = {};

    for (const field of entity.fields) {
      if (field.when && !field.when.includes(connectionType)) continue;

      if (field.type === "checkbox") {
        values[field.name] = formData.has(field.name);
        continue;
      }

      const value = formData.get(field.name);
      if (value === null || value === "") continue;
      values[field.name] =
        field.type === "number" ? Number(value) : String(value).trim();
    }

    createMutation.mutate(values);
  }

  function updateRelation(fieldName, value) {
    setSelectedRelations((current) => {
      const next = { ...current, [fieldName]: value };

      if (fieldName === "country") {
        next.city = "";
        next.locality = "";
        next.sublocality = "";
      } else if (fieldName === "city") {
        next.locality = "";
        next.sublocality = "";
      } else if (fieldName === "locality") {
        next.sublocality = "";
      }

      return next;
    });
  }

  function getRelationOptions(field) {
    let options = relatedRecords[field.resource] ?? [];

    if (field.resource === "city" && selectedRelations.country) {
      options = options.filter(
        (record) => getRelationId(record.country) === selectedRelations.country,
      );
    }
    if (field.resource === "locality" && selectedRelations.city) {
      options = options.filter(
        (record) => getRelationId(record.city) === selectedRelations.city,
      );
    }
    if (field.resource === "sublocality" && selectedRelations.locality) {
      options = options.filter(
        (record) =>
          getRelationId(record.locality) === selectedRelations.locality,
      );
    }
    if (field.resource === "box" && selectedRelations.sublocality) {
      options = options.filter(
        (record) =>
          getRelationId(record.sublocality) === selectedRelations.sublocality,
      );
    }
    if (field.resource === "package") {
      const requiredType =
        field.name === "internetPackage" ? "INTERNET" : "CABLE";
      options = options.filter((record) => record.type === requiredType);

      if (selectedRelations.connectionProvider) {
        options = options.filter(
          (record) =>
            getRelationId(record.company) === selectedRelations.connectionProvider,
        );
      }
    }

    return options;
  }

  function renderField(field) {
    if (field.when && !field.when.includes(connectionType)) return null;

    const isRequired =
      field.required ||
      (field.requiredWhen && field.requiredWhen.includes(connectionType));
    const commonProps = {
      id: field.name,
      name: field.name,
      required: Boolean(isRequired),
      defaultValue: field.default ?? "",
    };

    return (
      <label
        className={
          field.type === "checkbox"
            ? "flex min-h-10 items-center gap-2.5 text-xs font-semibold text-slate-700"
            : "grid content-start gap-1.5 text-xs font-semibold text-slate-700"
        }
        key={field.name}
      >
        <span className="leading-snug">
          {field.label}
          {isRequired && <span className="text-red-600" aria-hidden="true"> *</span>}
        </span>
        {field.type === "textarea" ? (
          <textarea {...commonProps} className={`${controlClasses} min-h-20 resize-y`} rows={3} />
        ) : field.type === "select" ? (
          <select
            {...commonProps}
            className={controlClasses}
            onChange={(event) => {
              if (field.name === "connectionType") {
                setConnectionType(event.target.value);
              }
            }}
          >
            <option value="">Select {field.label.toLowerCase()}</option>
            {field.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        ) : field.type === "relation" ? (
          <select
            {...commonProps}
            className={controlClasses}
            onChange={(event) => updateRelation(field.name, event.target.value)}
          >
            <option value="">Select {field.label.toLowerCase()}</option>
            {getRelationOptions(field).map((record) => (
              <option key={record._id} value={record._id}>
                {record[field.optionLabel] ?? record._id}
              </option>
            ))}
          </select>
        ) : field.type === "checkbox" ? (
          <input
            defaultChecked={Boolean(field.default)}
            id={field.name}
            name={field.name}
            className="size-4 accent-sky-600"
            type="checkbox"
          />
        ) : (
          <input
            {...commonProps}
            className={controlClasses}
            max={field.max}
            min={field.min}
            step={field.step}
            type={field.type}
          />
        )}
      </label>
    );
  }

  function renderValue(record, name) {
    const field = getEntityListField(entity, name);
    let value = record[name];

    if (value && typeof value === "object" && !Array.isArray(value)) {
      value = field?.optionLabel ? value[field.optionLabel] : value._id;
    }
    if (typeof value === "boolean") {
      return value ? "Active" : "Inactive";
    }
    if ((field?.type === "date" || name === "createdAt") && value) {
      value = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
        new Date(value),
      );
    }

    return value == null || value === "" ? "—" : String(value);
  }

  if (!entity) return null;

  const relationLoading = relationQueries.some((query) => query.isLoading);
  const relationError = relationQueries.find((query) => query.isError);
  const records = recordsQuery.data ?? [];
  const listFields = entity.listFields.map((name) => ({
    name,
    ...getEntityListField(entity, name),
  }));

  return (
    <section aria-label={`${entity.title} records`} className="grid gap-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="m-0 text-lg font-bold text-slate-800">{entity.title}</h2>
          <p className="mt-1.5 text-[13px] text-slate-500">
            {recordsQuery.isLoading
              ? "Loading records…"
              : recordsQuery.isError
                ? "Records unavailable"
                : `${records.length} ${records.length === 1 ? "record" : "records"}`}
          </p>
        </div>
        <button
          className="inline-flex min-h-10 items-center justify-center rounded-lg bg-sky-600 px-4 text-[13px] font-semibold text-white transition hover:bg-sky-700"
          onClick={() => {
            setSuccessMessage("");
            createMutation.reset();
            setSelectedRelations({});
            setConnectionType("INTERNET");
            setFormOpen((isOpen) => !isOpen);
          }}
          type="button"
        >
          {formOpen ? "Cancel" : `Add ${entity.singular}`}
        </button>
      </div>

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

      {formOpen && (
        <form
          className="overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-6"
          onSubmit={handleSubmit}
        >
          <div className="mb-5">
            <h3 className="m-0 text-base font-semibold text-slate-800">
              New {entity.singular}
            </h3>
            <p className="mt-1.5 text-[13px] text-slate-500">
              Enter the details below to add it to your workspace.
            </p>
          </div>
          {relationLoading && (
            <p className="mt-1.5 text-[13px] text-slate-500">
              Loading related records…
            </p>
          )}
          {relationError && (
            <p className={`${noticeClasses} border-red-200 bg-red-50 text-red-800`} role="alert">
              Could not load options for related records: {relationError.error.message}
            </p>
          )}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {entity.fields.map(renderField)}
          </div>
          {createMutation.isError && (
            <p className={`${noticeClasses} mt-4 border-red-200 bg-red-50 text-red-800`} role="alert">
              {createMutation.error.message}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-[13px] font-semibold text-slate-600 transition hover:bg-slate-50"
              onClick={() => setFormOpen(false)}
              type="button"
            >
              Cancel
            </button>
            <button
              className="inline-flex min-h-10 items-center justify-center rounded-lg bg-sky-600 px-4 text-[13px] font-semibold text-white transition hover:bg-sky-700 disabled:cursor-wait disabled:opacity-60"
              disabled={createMutation.isPending || Boolean(relationError)}
              type="submit"
            >
              {createMutation.isPending ? "Saving…" : `Save ${entity.singular}`}
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        {recordsQuery.isLoading ? (
          <p className="grid min-h-[190px] place-items-center text-[13px] text-slate-500">
            Loading records…
          </p>
        ) : recordsQuery.isError ? (
          <p className="grid min-h-[190px] place-items-center text-[13px] text-slate-500">
            Records could not be loaded.
          </p>
        ) : records.length === 0 ? (
          <div className="grid min-h-[190px] content-center justify-items-center gap-2 text-[13px] text-slate-500">
            <span className="grid size-[38px] place-items-center rounded-full bg-sky-50 text-2xl font-normal text-sky-600">
              +
            </span>
            <p className="m-0 font-semibold text-slate-700">
              No {entity.title.toLowerCase()} added yet.
            </p>
            <span>Add your first {entity.singular} to see it here.</span>
          </div>
        ) : (
          <table className="min-w-full divide-y divide-slate-100 text-left">
            <thead className="bg-slate-50">
              <tr>
                {listFields.map((field) => (
                  <th
                    className="whitespace-nowrap px-4 py-3.5 text-[11px] font-bold uppercase tracking-wide text-slate-500"
                    key={field.name}
                    scope="col"
                  >
                    {field.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.map((record) => (
                <tr className="transition-colors hover:bg-slate-50" key={record._id}>
                  {listFields.map((field) => (
                    <td
                      className="whitespace-nowrap px-4 py-3.5 text-[13px] text-slate-700"
                      key={field.name}
                    >
                      {renderValue(record, field.name)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
