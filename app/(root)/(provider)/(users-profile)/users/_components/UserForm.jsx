"use client";

import { useState } from "react";
import { ENTITIES } from "@/lib/entities";

const controlClasses =
  "min-h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[13px] font-normal text-slate-800 outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100";
const noticeClasses =
  "flex items-center gap-2 rounded-lg border px-3 py-2.5 text-[13px] leading-relaxed";

function getRelationId(value) {
  if (!value) return "";
  return typeof value === "object" ? String(value._id ?? "") : String(value);
}

function getDefaultValue(field, record) {
  const value = record?.[field.name];

  if (field.type === "relation") {
    return getRelationId(value);
  }
  if (field.type === "date" && value) {
    return new Date(value).toISOString().slice(0, 10);
  }

  return value ?? field.default ?? "";
}

export default function UserForm({
  record,
  relatedRecords,
  relationLoading,
  relationError,
  isSaving,
  saveError,
  onCancel,
  onSubmit,
}) {
  const [connectionType, setConnectionType] = useState(
    record?.connectionType ?? "INTERNET",
  );
  const [selectedRelations, setSelectedRelations] = useState({
    connectionProvider: getRelationId(record?.connectionProvider),
    sublocality: getRelationId(record?.sublocality),
    box: getRelationId(record?.box),
  });
  const fields = ENTITIES.customers.fields;

  function getRelationOptions(field) {
    let options = relatedRecords[field.resource] ?? [];

    if (field.resource === "box" && selectedRelations.sublocality) {
      options = options.filter(
        (option) =>
          getRelationId(option.sublocality) === selectedRelations.sublocality,
      );
    }
    if (field.resource === "package") {
      const requiredType =
        field.name === "internetPackage" ? "INTERNET" : "CABLE";
      options = options.filter((option) => option.type === requiredType);

      if (selectedRelations.connectionProvider) {
        options = options.filter(
          (option) =>
            getRelationId(option.company) === selectedRelations.connectionProvider,
        );
      }
    }

    return options;
  }

  function handleSubmit(event) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    const values = {};

    for (const field of fields) {
      if (field.when && !field.when.includes(connectionType)) {
        if (record && field.type === "relation") values[field.name] = null;
        continue;
      }

      if (field.type === "checkbox") {
        values[field.name] = formData.has(field.name);
        continue;
      }

      const value = formData.get(field.name);
      if (value === null || value === "") continue;
      values[field.name] =
        field.type === "number" ? Number(value) : String(value).trim();
    }

    const password = formData.get("password");
    if (typeof password === "string" && password.length > 0) {
      values.password = password;
    }

    onSubmit(values);
  }

  function renderField(field) {
    if (field.when && !field.when.includes(connectionType)) return null;

    const required =
      field.required ||
      (field.requiredWhen && field.requiredWhen.includes(connectionType));
    const commonProps = {
      id: field.name,
      name: field.name,
      required: Boolean(required),
      defaultValue: getDefaultValue(field, record),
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
          {required && <span className="text-red-600" aria-hidden="true"> *</span>}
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
            onChange={(event) => {
              setSelectedRelations((current) => ({
                ...current,
                [field.name]: event.target.value,
              }));
            }}
          >
            <option value="">Select {field.label.toLowerCase()}</option>
            {getRelationOptions(field).map((option) => (
              <option key={option._id} value={option._id}>
                {option[field.optionLabel] ?? option._id}
              </option>
            ))}
          </select>
        ) : field.type === "checkbox" ? (
          <input
            defaultChecked={Boolean(record ? record[field.name] : field.default)}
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

  return (
    <form
      className="overflow-hidden rounded-xl border border-lg border-blue-900 bg-white p-4 shadow-sm md:p-6"
      key={record?._id ?? "new"}
      onSubmit={handleSubmit}
    >
      <div className="mb-5">
        <h3 className="m-0 font-bold text-3xl capitalize text-slate-800">
          {record ? "EDIT USER" : "ADD NEW USER"}
        </h3>
      </div>
      {relationLoading && (
        <p className="mb-4 text-[13px] text-slate-500">
          Loading related records…
        </p>
      )}
      {relationError && (
        <p className={`${noticeClasses} mb-4 border-red-200 bg-red-50 text-red-800`} role="alert">
          Could not load options for related records: {relationError.message}
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {fields.map(renderField)}
        <label className="grid content-start gap-1.5 text-xs font-semibold text-slate-700">
          <span>Password{record ? " (leave blank to keep current)" : ""}</span>
          <input
            autoComplete="new-password"
            className={controlClasses}
            minLength={8}
            name="password"
            type="password"
          />
        </label>
      </div>
      {saveError && (
        <p className={`${noticeClasses} mt-4 border-red-200 bg-red-50 text-red-800`} role="alert">
          {saveError.message}
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2.5 border-t border-slate-100 pt-4">
        <button
          className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-[13px] font-semibold text-slate-600 transition hover:bg-slate-50"
          onClick={onCancel}
          type="button"
        >
          Cancel
        </button>
        <button
          className="inline-flex min-h-10 items-center justify-center rounded-lg bg-sky-600 px-4 text-[13px] font-semibold text-white transition hover:bg-sky-700 disabled:cursor-wait disabled:opacity-60"
          disabled={isSaving || relationLoading || Boolean(relationError)}
          type="submit"
        >
          {isSaving ? "Saving…" : record ? "Update user" : "Save user"}
        </button>
      </div>
    </form>
  );
}
