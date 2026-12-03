"use client";

import { useQuery } from "@tanstack/react-query";

async function requestJson(url) {
  const response = await fetch(url);
  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error || "The request could not be completed.");
  }

  return result.data;
}

function formatDateTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

export default function DeletedUsersManager() {
  const recordsQuery = useQuery({
    queryKey: ["deleted-users"],
    queryFn: () => requestJson("/api/users/deleted"),
  });
  const records = recordsQuery.data ?? [];

  return (
    <section aria-label="Deleted users" className="grid gap-4">
      {recordsQuery.isError && (
        <p
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-800"
          role="alert"
        >
          {recordsQuery.error.message}
        </p>
      )}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-[900px] divide-y divide-slate-200 text-left">
            <thead className="bg-white">
              <tr>
                {["ID", "INTERNET ID", "NAME", "CONTACT", "DELETED ON"].map(
                  (heading) => (
                    <th
                      className="whitespace-nowrap px-3 py-3 text-[10px] font-bold uppercase tracking-wide text-slate-700"
                      key={heading}
                      scope="col"
                    >
                      {heading}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recordsQuery.isLoading ? (
                <tr>
                  <td
                    className="py-12 text-center text-[13px] text-slate-500"
                    colSpan={5}
                  >
                    Loading deleted users…
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td
                    className="py-12 text-center text-[13px] text-slate-500"
                    colSpan={5}
                  >
                    No deleted users.
                  </td>
                </tr>
              ) : (
                records.map((record) => (
                  <tr
                    className="transition-colors hover:bg-slate-50"
                    key={record._id}
                  >
                    <td className="whitespace-nowrap px-3 py-3 text-[12px] font-semibold text-slate-800">
                      {record.userNumber ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[12px] text-slate-800">
                      {record.internetId || "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[12px] font-semibold text-slate-800">
                      {record.name || "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[12px] text-slate-700">
                      {record.cell1 || "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[12px] text-slate-700">
                      {formatDateTime(record.deletedAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
