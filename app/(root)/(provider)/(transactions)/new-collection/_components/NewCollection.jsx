"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { generateReceiptId } from "@/lib/receiptId";
import {
  allocateAmountAcrossBills,
  sortBillsOldestFirst,
} from "@/lib/paymentAllocation";

const fieldClasses =
  "min-h-10 w-full rounded-md border border-sky-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100";
const currency = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "PKR",
  maximumFractionDigits: 2,
});
const months = [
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
const paymentTypeLabels = {
  MONTHLY: "Monthly",
  NEW_AMOUNT: "New Amount",
  RECHARGE: "Recharge",
};
const billStatusLabels = {
  PAID: "Paid",
  PARTIAL: "Partial",
  UNPAID: "Unpaid",
  DELETED: "Deleted",
};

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

function getLocalDateTimeValue(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 19);
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(date);
}

function getId(value) {
  return String(typeof value === "object" ? value?._id ?? "" : value ?? "");
}

function getBillTypeLabel(type) {
  return paymentTypeLabels[type] ?? type ?? "—";
}

function getBillServiceLabel(type) {
  return type === "CABLE" ? "Cable" : "Internet";
}

function getInitials(name) {
  return String(name ?? "?").trim().charAt(0).toUpperCase() || "?";
}

export default function NewCollection() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({
    areaId: "",
    status: "ALL",
    boxId: "",
    connectionType: "",
  });
  const [searchText, setSearchText] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [receivedAmount, setReceivedAmount] = useState(null);
  const [transactionTypeId, setTransactionTypeId] = useState("");
  const [receiptId, setReceiptId] = useState("");
  const [receivedAtLocal, setReceivedAtLocal] = useState("");
  const [paymentMessage, setPaymentMessage] = useState("");
  const [lastReceiptId, setLastReceiptId] = useState("");
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    function updateOnlineStatus() {
      setIsOnline(navigator.onLine);
    }

    updateOnlineStatus();
    window.addEventListener("online", updateOnlineStatus);
    window.addEventListener("offline", updateOnlineStatus);
    return () => {
      window.removeEventListener("online", updateOnlineStatus);
      window.removeEventListener("offline", updateOnlineStatus);
    };
  }, []);

  const areasQuery = useQuery({
    queryKey: ["records", "sublocality"],
    queryFn: () => requestJson("/api/sublocality"),
  });
  const boxesQuery = useQuery({
    queryKey: ["records", "box"],
    queryFn: () => requestJson("/api/box"),
  });
  const transactionTypesQuery = useQuery({
    queryKey: ["records", "transactionType"],
    queryFn: () => requestJson("/api/transactionType"),
  });
  const usersQuery = useQuery({
    queryKey: ["new-collection-users", filters, submittedSearch],
    queryFn: () => {
      const params = new URLSearchParams({ browse: "true" });
      Object.entries(filters).forEach(([key, value]) => {
        if (value && value !== "ALL") params.set(key, value);
      });
      if (submittedSearch) params.set("search", submittedSearch);
      return requestJson(`/api/collections?${params}`);
    },
  });
  const userQuery = useQuery({
    queryKey: ["new-collection-user", selectedUserId],
    queryFn: () => requestJson(`/api/collections/${selectedUserId}`),
    enabled: Boolean(selectedUserId),
  });
  const transactionTypes = (transactionTypesQuery.data ?? []).filter(
    (type) => type.status === "ACTIVATED",
  );
  const areas = areasQuery.data ?? [];
  const boxes = (boxesQuery.data ?? []).filter(
    (box) =>
      !filters.areaId || getId(box.sublocality) === filters.areaId,
  );
  const users = usersQuery.data ?? [];
  const userData = userQuery.data;
  const user = userData?.user;
  const bills = sortBillsOldestFirst(
    (userData?.bills ?? []).filter((bill) => !bill.deletedAt),
  );
  const dueBills = sortBillsOldestFirst(
    bills.filter((bill) => bill.balance > 0),
  );
  const totalOutstanding = dueBills.reduce(
    (total, bill) => total + Number(bill.balance || 0),
    0,
  );
  const selectedBill = dueBills[0];
  const amountValue =
    receivedAmount === null
      ? String(totalOutstanding || "")
      : receivedAmount;
  const paymentAllocationPreview = allocateAmountAcrossBills(
    dueBills,
    Number(amountValue),
  );
  const selectedTransactionType =
    transactionTypes.find((type) => type._id === transactionTypeId) ??
    transactionTypes[0];
  const unpaidCount = users.filter(
    (record) => record.collectionStatus === "UNPAID",
  ).length;
  const paidCount = users.filter(
    (record) => record.collectionStatus === "PAID",
  ).length;

  const paymentMutation = useMutation({
    mutationFn: ({ customerId, billId, amount, cashTypeId, id, receivedAt }) =>
      requestJson(`/api/collections/${customerId}/payments`, {
        method: "POST",
        body: JSON.stringify({
          billId,
          transactionTypeId: cashTypeId,
          receiptId: id,
          receivedAt,
          allocateAcrossBills: true,
          amountReceived: Number(amount),
          remarks: "",
        }),
      }),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["new-collection-users"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["new-collection-user", selectedUserId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["collection-user"],
        }),
      ]);
      setLastReceiptId(result.payment.receiptId);
      setPaymentMessage("Payment received successfully.");
      setReceivedAmount(null);
      setReceiptId(generateReceiptId());
    },
  });

  function updateFilter(event) {
    const { name, value } = event.target;
    setFilters((current) => ({
      ...current,
      [name]: value,
      ...(name === "areaId" ? { boxId: "" } : {}),
    }));
  }

  function selectUser(record) {
    setSelectedUserId(record._id);
    setReceivedAmount(null);
    setTransactionTypeId("");
    setReceiptId(generateReceiptId());
    setReceivedAtLocal(getLocalDateTimeValue());
    setPaymentMessage("");
    setLastReceiptId("");
    paymentMutation.reset();
  }

  function closeUser() {
    setSelectedUserId("");
    setPaymentMessage("");
    setLastReceiptId("");
    paymentMutation.reset();
  }

  function collectPayment(event) {
    event.preventDefault();
    if (!user || !selectedBill || !selectedTransactionType || !isOnline) return;
    const amount = Number(amountValue);
    if (!Number.isFinite(amount) || amount <= 0) return;
    const receivedAt = new Date();
    setReceivedAtLocal(getLocalDateTimeValue(receivedAt));
    paymentMutation.mutate({
      customerId: user._id,
      billId: selectedBill._id,
      amount,
      cashTypeId: selectedTransactionType._id,
      id: receiptId,
      receivedAt: receivedAt.toISOString(),
    });
  }

  const lastRecharge = (userData?.payments ?? []).find(
    (payment) => payment.paymentType === "RECHARGE" && !payment.voidedAt,
  );
  const latestError =
    usersQuery.error ??
    areasQuery.error ??
    boxesQuery.error ??
    transactionTypesQuery.error;

  return (
    <section className="grid gap-4">
      <section
        aria-label="Collection filters"
        className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4"
      >
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setSubmittedSearch(searchText.trim());
          }}
        >
          <label className="sr-only" htmlFor="collection-user-search">
            Search users
          </label>
          <input
            className={fieldClasses}
            id="collection-user-search"
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Search name, User ID, or address"
            value={searchText}
          />
          <button
            aria-label="Search users"
            className="grid size-10 shrink-0 place-items-center rounded-md bg-sky-600 text-white hover:bg-sky-700"
            type="submit"
          >
            <Search aria-hidden="true" size={18} />
          </button>
        </form>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <label className="sr-only" htmlFor="collection-area">
            Area
          </label>
          <select
            className={fieldClasses}
            id="collection-area"
            name="areaId"
            onChange={updateFilter}
            value={filters.areaId}
          >
            <option value="">All Areas</option>
            {areas.map((area) => (
              <option key={area._id} value={area._id}>
                {area.sublocalityName}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="collection-status">
            Collection status
          </label>
          <select
            className={fieldClasses}
            id="collection-status"
            name="status"
            onChange={updateFilter}
            value={filters.status}
          >
            <option value="ALL">All</option>
            <option value="UNPAID">Unpaid</option>
            <option value="PAID">Paid</option>
          </select>

          <label className="sr-only" htmlFor="collection-type">
            Connection type
          </label>
          <select
            className={fieldClasses}
            id="collection-type"
            name="connectionType"
            onChange={updateFilter}
            value={filters.connectionType}
          >
            <option value="">Type</option>
            <option value="INTERNET">Internet</option>
            <option value="CABLE">Cable</option>
            <option value="BOTH">Both</option>
          </select>

          <label className="sr-only" htmlFor="collection-box">
            Box
          </label>
          <select
            className={fieldClasses}
            id="collection-box"
            name="boxId"
            onChange={updateFilter}
            value={filters.boxId}
          >
            <option value="">All Boxes</option>
            {boxes.map((box) => (
              <option key={box._id} value={box._id}>
                {box.boxNumber}
              </option>
            ))}
          </select>
        </div>
        {latestError && (
          <p
            className="m-0 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            role="alert"
          >
            {latestError.message}
          </p>
        )}
      </section>

      <section aria-label="Users" className="grid gap-1">
        {usersQuery.isLoading ? (
          <p className="rounded-lg bg-white p-5 text-center text-sm text-slate-500">
            Loading users…
          </p>
        ) : users.length === 0 ? (
          <p className="rounded-lg bg-white p-5 text-center text-sm text-slate-500">
            No users match these filters.
          </p>
        ) : (
          users.map((record) => (
            <button
              className="grid min-w-0 grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3 rounded-lg bg-white px-3 py-3 text-left transition hover:bg-sky-50 sm:gap-4 sm:px-4"
              key={record._id}
              onClick={() => selectUser(record)}
              type="button"
            >
              <span className="grid size-11 place-items-center rounded-full bg-sky-600 text-lg font-semibold text-white">
                {getInitials(record.name)}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-bold uppercase text-slate-800">
                  {record.name}
                </span>
                <span className="mt-1 block truncate text-sm text-slate-700">
                  {record.internetId}
                </span>
                <span className="mt-0.5 block truncate text-xs text-slate-500">
                  {record.address}
                </span>
                <span className="mt-1 block truncate text-xs font-semibold text-slate-700">
                  {record.dueSummary ||
                    "No unpaid bills"}
                </span>
              </span>
              <span className="grid justify-items-end gap-2 text-right">
                <span
                  className={`text-sm font-semibold ${
                    record.collectionStatus === "UNPAID"
                      ? "text-red-600"
                      : "text-emerald-700"
                  }`}
                >
                  {currency.format(record.dueAmount)}
                </span>
                <span className="text-xs text-slate-600">
                  {formatDate(record.rechargeDate)}
                </span>
                <span className="text-[11px] text-slate-400">
                  {record.box?.boxNumber
                    ? `Box ${record.box.boxNumber}`
                    : "—"}
                </span>
              </span>
            </button>
          ))
        )}
      </section>

      <footer className="sticky bottom-0 z-10 grid grid-cols-3 rounded-lg bg-sky-600 px-2 py-3 text-center text-xs font-semibold text-white shadow-lg sm:text-sm">
        <span>Total: {users.length}</span>
        <span>Unpaid: {unpaidCount}</span>
        <span>Paid: {paidCount}</span>
      </footer>

      {selectedUserId && (
        <div
          className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/60 p-2 sm:p-4"
          onClick={closeUser}
        >
          <section
            aria-label="User collection details"
            aria-modal="true"
            className="my-auto grid max-h-[94dvh] w-full max-w-xl grid-rows-[auto_auto_minmax(0,1fr)_auto] overflow-hidden bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <header className="grid grid-cols-[54px_minmax(0,1fr)_76px] items-center bg-sky-600 text-white">
              <button
                aria-label="Close user details"
                className="grid h-14 place-items-center border-r border-white/60 text-2xl hover:bg-sky-700"
                onClick={closeUser}
                type="button"
              >
                <X aria-hidden="true" size={22} />
              </button>
              <h2 className="m-0 truncate px-2 text-center text-base font-semibold uppercase">
                {userQuery.isLoading ? "Loading…" : user?.name ?? "User"}
              </h2>
              <button
                className="h-14 border-l border-white/60 text-sm font-bold hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={
                  !dueBills.length ||
                  !selectedTransactionType ||
                  paymentMutation.isPending ||
                  !isOnline
                }
                form="new-collection-payment"
                type="submit"
              >
                {paymentMutation.isPending ? "…" : "PAY"}
              </button>
            </header>

            {user && (
              <div className="grid gap-1 bg-sky-600 px-4 pb-4 text-sm text-white sm:px-5">
                <p className="m-0">
                  Address: <span className="ml-2">{user.address || "—"}</span>
                </p>
                <p className="m-0">
                  UserID: <span className="ml-2">{user.internetId || "—"}</span>
                </p>
                <p className="m-0">
                  Box#: <span className="ml-2">{user.box?.boxNumber || "—"}</span>
                </p>
                <p className="m-0">
                  Recharge:{" "}
                  <span className="ml-2">
                    {formatDate(lastRecharge?.receivedAt)}
                  </span>
                </p>
                <p className="m-0">
                  Expiry:{" "}
                  <span className="ml-2">{formatDate(user.rechargeDate)}</span>
                </p>
              </div>
            )}

            <div className="min-h-0 overflow-y-auto">
              {userQuery.isError && (
                <p
                  className="m-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
                  role="alert"
                >
                  {userQuery.error.message}
                </p>
              )}
              {userQuery.isLoading ? (
                <p className="p-5 text-center text-sm text-slate-500">
                  Loading collection history…
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap justify-between gap-2 bg-slate-50 px-3 py-2 text-sm">
                    <span className="font-semibold text-slate-700">
                      Total outstanding
                    </span>
                    <span className="font-bold text-slate-900">
                      {currency.format(totalOutstanding)}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-[540px] w-full border-collapse text-center text-xs">
                      <thead>
                        <tr className="border-b border-slate-300 text-slate-700">
                          {[
                            "Month/Year",
                            "PayType",
                            "Service",
                            "Amount",
                            "Paid",
                            "Status",
                            "Balance",
                          ].map((heading) => (
                            <th className="px-2 py-3 font-medium" key={heading}>
                              {heading}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {bills.map((bill) => (
                          <tr
                            className="border-b border-slate-100"
                            key={bill._id}
                          >
                            <td className="whitespace-nowrap px-2 py-2.5">
                              {months[bill.month - 1]?.slice(0, 3)} {bill.year}
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5">
                              {getBillTypeLabel(bill.paymentType)}
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5">
                              {getBillServiceLabel(bill.serviceType)}
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5">
                              {currency.format(bill.netAmount)}
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5">
                              {currency.format(
                                Math.max(
                                  0,
                                  Number(bill.netAmount || 0) -
                                    Number(bill.balance || 0),
                                ),
                              )}
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5 lowercase">
                              {billStatusLabels[bill.status] ?? bill.status}
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5">
                              {currency.format(bill.balance)}
                            </td>
                          </tr>
                        ))}
                        {bills.length === 0 && (
                          <tr>
                            <td
                              className="px-3 py-8 text-slate-500"
                              colSpan={7}
                            >
                              No bill history.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <form
                    className="grid gap-2 border-t border-slate-200 p-3 sm:grid-cols-2 sm:p-4"
                    id="new-collection-payment"
                    onSubmit={collectPayment}
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <div className="grid min-h-11 place-items-center rounded border border-sky-500 px-2 text-center text-xs">
                        Total due: {currency.format(totalOutstanding)}
                      </div>
                      <div className="grid min-h-11 place-items-center rounded border border-sky-500 px-2 text-center text-xs">
                        {selectedBill?.userNumber ?? user?.userNumber ?? "—"}
                      </div>
                    </div>
                    <input
                      aria-label="Receiving date and time"
                      className={`${fieldClasses} min-h-11 text-center text-xs`}
                      disabled
                      type="datetime-local"
                      value={receivedAtLocal}
                    />
                    <select
                      aria-label="Cash type"
                      className={`${fieldClasses} min-h-11 text-center text-xs`}
                      onChange={(event) =>
                        setTransactionTypeId(event.target.value)
                      }
                      value={selectedTransactionType?._id ?? ""}
                    >
                      {transactionTypes.length === 0 && (
                        <option value="">No active cash types</option>
                      )}
                      {transactionTypes.map((type) => (
                        <option key={type._id} value={type._id}>
                          {type.title || type.name}
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label="Amount received"
                      className={`${fieldClasses} min-h-11 text-center text-xs`}
                      min="0.01"
                      onChange={(event) =>
                        setReceivedAmount(event.target.value)
                      }
                      required
                      step="0.01"
                      type="number"
                      value={amountValue}
                    />
                    <div className="grid gap-1 rounded bg-slate-50 p-2 text-xs sm:col-span-2">
                      <p className="m-0 font-semibold text-slate-700">
                        Oldest-first allocation
                      </p>
                      {paymentAllocationPreview.allocations.length > 0 ? (
                        paymentAllocationPreview.allocations.map(
                          (allocation) => (
                            <p
                              className="m-0 flex flex-wrap justify-between gap-2 text-slate-600"
                              key={allocation.billId}
                            >
                              <span>
                                {months[allocation.bill.month - 1]?.slice(
                                  0,
                                  3,
                                )}{" "}
                                {allocation.bill.year} ·{" "}
                                {getBillServiceLabel(
                                  allocation.bill.serviceType,
                                )}
                              </span>
                              <span>
                                {currency.format(allocation.amountApplied)}{" "}
                                applied ·{" "}
                                {currency.format(
                                  Math.max(
                                    0,
                                    Number(allocation.bill.balance) -
                                      allocation.amountApplied,
                                  ),
                                )}{" "}
                                left
                              </span>
                            </p>
                          ),
                        )
                      ) : (
                        <p className="m-0 text-slate-500">
                          Enter an amount to preview the allocation.
                        </p>
                      )}
                      {paymentAllocationPreview.creditAdded > 0 && (
                        <p className="m-0 text-amber-800">
                          Extra credit:{" "}
                          {currency.format(paymentAllocationPreview.creditAdded)}
                        </p>
                      )}
                    </div>
                    {!isOnline && (
                      <p className="m-0 text-xs text-amber-800 sm:col-span-2">
                        Connect to the internet to record a payment.
                      </p>
                    )}
                    {paymentMutation.error && (
                      <p
                        className="m-0 text-xs text-red-700 sm:col-span-2"
                        role="alert"
                      >
                        {paymentMutation.error.message}
                      </p>
                    )}
                    {paymentMessage && (
                      <p
                        className="m-0 text-xs text-emerald-700 sm:col-span-2"
                        role="status"
                      >
                        {paymentMessage}{" "}
                        <a
                          className="font-semibold underline"
                          href={`/receipt/${encodeURIComponent(lastReceiptId)}`}
                          rel="noreferrer"
                          target="_blank"
                        >
                          View receipt
                        </a>
                      </p>
                    )}
                  </form>
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
