"use client";

import EntityPage from "@/components/EntityPage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { useState } from "react";
import { USER_ROLES } from "@/lib/userRoles";

const fieldClasses =
  "min-h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100";
const noticeClasses =
  "flex items-center gap-2 rounded-lg border px-3 py-2.5 text-[13px] leading-relaxed";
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

function getLocalDateValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function generateReceiptId() {
  return String(Math.floor(100000000000 + Math.random() * 900000000000));
}

function getServiceLabel(serviceType) {
  return serviceType === "CABLE" ? "Cable" : "Internet";
}

function getPaymentTypeLabel(paymentType) {
  return {
    MONTHLY: "Monthly",
    NEW_AMOUNT: "New Amount",
    RECHARGE: "Recharge",
    CREDIT_APPLIED: "Credit Applied",
  }[paymentType] ?? paymentType;
}

function getPaymentStatus(payment) {
  if (payment.bill?.deletedAt) return "CREDIT_RETURNED";
  if (!payment.bill) return "PAID";
  return (
    Number(payment.bill.amountReceived || 0) +
      Number(payment.bill.creditApplied || 0) >=
    Number(payment.bill.netAmount)
  )
    ? "PAID"
    : "PARTIAL";
}

function getPricing(user, serviceType) {
  const internet = serviceType === "INTERNET";
  const packageInfo = internet ? user.internetPackage : user.cablePackage;
  const packageFee = Number(packageInfo?.salePrice ?? 0);
  const savedAmount = Number(
    internet ? user.internetAmount : user.cableAmount,
  );
  const discount = Number(
    internet ? user.internetDiscount : user.cableDiscount,
  );
  const netAmount =
    savedAmount > 0
      ? savedAmount
      : Math.round(packageFee * (1 - discount / 100) * 100) / 100;

  return { packageFee, netAmount };
}

function getAvailableServices(user) {
  if (user.connectionType === "BOTH") return ["INTERNET", "CABLE"];
  return user.connectionType === "CABLE" ? ["CABLE"] : ["INTERNET"];
}

function StatusBadge({ status }) {
  const styles = {
    ACTIVE: "border-emerald-300 bg-emerald-50 text-emerald-700",
    PAID: "border-emerald-300 bg-emerald-50 text-emerald-700",
    PARTIAL: "border-amber-300 bg-amber-50 text-amber-700",
    INACTIVE: "border-slate-300 bg-slate-50 text-slate-600",
    DISCONNECTED: "border-red-300 bg-red-50 text-red-700",
    DELETED: "border-red-300 bg-red-50 text-red-700",
    CREDIT_RETURNED: "border-emerald-300 bg-emerald-50 text-emerald-700",
    UNPAID: "border-amber-300 bg-amber-50 text-amber-700",
  };
  const label = {
    ACTIVE: "Active",
    INACTIVE: "Inactive",
    DISCONNECTED: "Disconnected",
    PAID: "Paid",
    PARTIAL: "Partial",
    UNPAID: "Unpaid",
    DELETED: "Deleted",
    CREDIT_RETURNED: "Credited Back",
  }[status] ?? status;

  return (
    <span
      className={`inline-flex rounded-full border px-2 py-1 text-[11px] font-semibold ${
        styles[status] ?? "border-slate-300 text-slate-600"
      }`}
    >
      {label}
    </span>
  );
}

function UserCollectionsContent() {
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const isCustomer = session?.user?.role === USER_ROLES.CUSTOMER;
  const currentDate = new Date();
  const [searchText, setSearchText] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const activeUserId = isCustomer
    ? session?.user?.customerId ?? ""
    : selectedUserId;
  const [showMore, setShowMore] = useState(false);
  const [dialog, setDialog] = useState("");
  const [selectedBillId, setSelectedBillId] = useState("");
  const [receiptId, setReceiptId] = useState("");
  const [receivedDate, setReceivedDate] = useState("");
  const [receivedAmount, setReceivedAmount] = useState("");
  const [transactionTypeId, setTransactionTypeId] = useState("");
  const [manualForm, setManualForm] = useState(null);
  const [message, setMessage] = useState("");
  const [lastReceiptId, setLastReceiptId] = useState("");

  const searchQuery = useQuery({
    queryKey: ["collection-user-search", submittedSearch],
    queryFn: () =>
      requestJson(
        `/api/collections?search=${encodeURIComponent(submittedSearch)}`,
      ),
    enabled: submittedSearch.length >= 2 && !isCustomer,
  });
  const userQuery = useQuery({
    queryKey: ["collection-user", activeUserId],
    queryFn: () => requestJson(`/api/collections/${activeUserId}`),
    enabled: Boolean(activeUserId),
  });
  const transactionTypesQuery = useQuery({
    queryKey: ["records", "transactionType"],
    queryFn: () => requestJson("/api/transactionType"),
    enabled: Boolean(session && !isCustomer),
  });

  const paymentMutation = useMutation({
    mutationFn: async (receiptWindow) => {
      try {
        const payment = await requestJson(
          `/api/collections/${activeUserId}/payments`,
          {
            method: "POST",
            body: JSON.stringify({
              billId: selectedBillId,
              receiptId,
              receivedDate,
              amountReceived: Number(receivedAmount),
              transactionTypeId,
            }),
          },
        );
        if (receiptWindow && !receiptWindow.closed) {
          receiptWindow.location.href = `/receipt/${encodeURIComponent(payment.receiptId)}`;
        }
        return payment;
      } catch (error) {
        if (receiptWindow && !receiptWindow.closed) receiptWindow.close();
        throw error;
      }
    },
    onSuccess: async (payment) => {
      await queryClient.invalidateQueries({
        queryKey: ["collection-user", activeUserId],
      });
      setDialog("");
      setLastReceiptId(payment.receiptId);
      setMessage(
        payment.creditAdded > 0
          ? `Receipt ${payment.receiptId} recorded. ${currency.format(payment.creditAdded)} is available as ${getServiceLabel(payment.serviceType)} credit.`
          : `Receipt ${payment.receiptId} recorded successfully.`,
      );
    },
  });
  const manualBillMutation = useMutation({
    mutationFn: () =>
      requestJson("/api/bills/manual", {
        method: "POST",
        body: JSON.stringify({
          customerId: activeUserId,
          ...manualForm,
        }),
      }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({
        queryKey: ["collection-user", activeUserId],
      });
      setDialog("");
      setManualForm(null);
      setMessage(
        result.bill.creditApplied > 0
          ? `Bill created. ${currency.format(result.bill.creditApplied)} of existing credit was applied.`
          : "Bill created successfully.",
      );
    },
  });
  const rechargeMutation = useMutation({
    mutationFn: () =>
      requestJson(`/api/collections/${activeUserId}/recharge`, {
        method: "POST",
      }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({
        queryKey: ["collection-user", activeUserId],
      });
      setMessage(
        `Internet recharged through ${formatDate(result.rechargeDate)}. ${currency.format(result.bill.netAmount)} bill created.`,
      );
    },
  });
  const removeRechargeDateMutation = useMutation({
    mutationFn: () =>
      requestJson(`/api/collections/${activeUserId}/recharge-date`, {
        method: "DELETE",
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["collection-user", activeUserId],
      });
      setMessage("Recharge date removed.");
    },
  });

  const searchResults = searchQuery.data ?? [];
  const data = userQuery.data;
  const user = data?.user;
  const bills = data?.bills ?? [];
  const payments = data?.payments ?? [];
  const paidHistory = [
    ...payments.map((payment) => ({
      ...payment,
      recordType: "PAYMENT",
    })),
    ...bills
      .filter((bill) => bill.creditApplied > 0)
      .map((bill) => ({
        _id: `credit-${bill._id}`,
        bill,
        serviceType: bill.serviceType,
        paymentType: "CREDIT_APPLIED",
        amountReceived: bill.creditApplied,
        creditAdded: 0,
        receivedAt: bill.createdAt,
        receivedBy: null,
        remarks: bill.deletedAt
          ? "Returned to account credit after bill deletion"
          : "Applied from account credit",
        recordType: "CREDIT",
      })),
  ].sort(
    (left, right) =>
      new Date(right.receivedAt).getTime() -
      new Date(left.receivedAt).getTime(),
  );
  const transactionTypes = (transactionTypesQuery.data ?? []).filter(
    (transactionType) => transactionType.status === "ACTIVATED",
  );
  const unpaidBills = bills.filter(
    (bill) => !bill.deletedAt && bill.balance > 0,
  );
  const creditBalance =
    Number(user?.internetCreditBalance || 0) +
    Number(user?.cableCreditBalance || 0);
  const latestError =
    searchQuery.error ??
    userQuery.error ??
    transactionTypesQuery.error ??
    paymentMutation.error ??
    manualBillMutation.error ??
    rechargeMutation.error ??
    removeRechargeDateMutation.error;

  function searchUsers(event) {
    event.preventDefault();
    const query = searchText.trim();
    setSubmittedSearch(query);
    setSelectedUserId("");
    setMessage("");
  }

  function selectUser(result) {
    setSelectedUserId(result._id);
    setSearchText(`${result.name} · ${result.internetId}`);
    setSubmittedSearch("");
    setShowMore(false);
    setMessage("");
  }

  function openPaymentDialog(billId = unpaidBills[0]?._id) {
    const bill = unpaidBills.find((entry) => entry._id === billId);
    if (!bill || transactionTypes.length === 0) return;
    setSelectedBillId(billId);
    setReceiptId(generateReceiptId());
    setReceivedDate(getLocalDateValue());
    setReceivedAmount(String(bill.balance));
    setTransactionTypeId(transactionTypes[0]._id);
    setLastReceiptId("");
    paymentMutation.reset();
    setDialog("payment");
    setMessage("");
  }

  function openManualBill() {
    if (!user) return;
    const serviceType = getAvailableServices(user)[0];
    const pricing = getPricing(user, serviceType);
    setManualForm({
      serviceType,
      paymentType: "NEW_AMOUNT",
      packageFee: pricing.packageFee,
      netAmount: pricing.netAmount,
      month: currentDate.getMonth() + 1,
      year: currentDate.getFullYear(),
    });
    manualBillMutation.reset();
    setDialog("manual");
    setShowMore(false);
    setMessage("");
  }

  function openRecharge() {
    setShowMore(false);
    setMessage("");
    rechargeMutation.reset();
    if (
      window.confirm(
        "Recharge Internet for this user? This activates the user, extends the expiry by the saved Internet days, and creates a bill.",
      )
    ) {
      rechargeMutation.mutate();
    }
  }

  function removeRechargeDate() {
    setShowMore(false);
    setMessage("");
    removeRechargeDateMutation.reset();
    if (window.confirm("Remove this user's Internet recharge date?")) {
      removeRechargeDateMutation.mutate();
    }
  }

  function updateManualService(serviceType) {
    const pricing = getPricing(user, serviceType);
    setManualForm((current) => ({
      ...current,
      serviceType,
      packageFee: pricing.packageFee,
      netAmount: pricing.netAmount,
    }));
  }

  const selectedBill = unpaidBills.find(
    (bill) => bill._id === selectedBillId,
  );

  return (
    <EntityPage pageId="usersCollection">
      <div className="grid gap-5">
        <section
          aria-label="User collection details"
          className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-6"
        >
          {!isCustomer && <form
            className="grid items-end gap-3 md:grid-cols-[minmax(240px,1.3fr)_auto_auto_auto]"
            onSubmit={searchUsers}
          >
            <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
              User <span className="text-red-600">*</span>
              <input
                autoComplete="off"
                className={fieldClasses}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search by name, Internet ID, or customer ID"
                value={searchText}
              />
            </label>
            <button
              className="min-h-10 rounded-lg bg-sky-600 px-5 text-[13px] font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
              disabled={searchText.trim().length < 2}
              type="submit"
            >
              Search
            </button>
            <button
              className="min-h-10 rounded-lg bg-sky-600 px-5 text-[13px] font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
              disabled={!activeUserId || userQuery.isFetching}
              onClick={() => userQuery.refetch()}
              type="button"
            >
              {userQuery.isFetching ? "Finding…" : "Find"}
            </button>
            <div className="relative">
              <button
                aria-expanded={showMore}
                className="min-h-10 w-full rounded-lg bg-sky-600 px-5 text-[13px] font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                disabled={!user}
                onClick={() => setShowMore((open) => !open)}
                type="button"
              >
                More⌄
              </button>
              {showMore && user && (
                <div className="absolute right-0 top-full z-20 mt-1 grid w-48 rounded-lg border border-slate-200 bg-white p-1.5 shadow-xl">
                  <button
                    className="rounded-md px-3 py-2 text-left text-[13px] hover:bg-slate-50"
                    onClick={openManualBill}
                    type="button"
                  >
                    New Amount / Add Bill
                  </button>
                  <button
                    className="rounded-md px-3 py-2 text-left text-[13px] hover:bg-slate-50 disabled:opacity-50"
                    disabled={!["INTERNET", "BOTH"].includes(user.connectionType)}
                    onClick={openRecharge}
                    type="button"
                  >
                    Recharge Internet
                  </button>
                  <button
                    className="rounded-md px-3 py-2 text-left text-[13px] hover:bg-slate-50 disabled:opacity-50"
                    disabled={!user.rechargeDate}
                    onClick={removeRechargeDate}
                    type="button"
                  >
                    Remove Recharge Date
                  </button>
                </div>
              )}
            </div>
          </form>}

          {!isCustomer && submittedSearch.length >= 2 && (
            <div className="grid max-h-56 overflow-y-auto rounded-lg border border-slate-200">
              {searchQuery.isLoading ? (
                <p className="m-0 p-3 text-[13px] text-slate-500">
                  Searching users…
                </p>
              ) : searchResults.length === 0 ? (
                <p className="m-0 p-3 text-[13px] text-slate-500">
                  No users found.
                </p>
              ) : (
                searchResults.map((result) => (
                  <button
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2.5 text-left text-[13px] last:border-0 hover:bg-slate-50"
                    key={result._id}
                    onClick={() => selectUser(result)}
                    type="button"
                  >
                    <span className="font-semibold text-slate-800">
                      {result.name}
                    </span>
                    <span className="text-slate-500">
                      ID {result.userNumber ?? "—"} · {result.internetId} ·{" "}
                      {result.address}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}

          {userQuery.isLoading && (
            <p className="m-0 text-[13px] text-slate-500">
              Loading user account…
            </p>
          )}
          {user && (
            <>
              <div className="grid gap-x-6 gap-y-3 border-t border-slate-100 pt-4 text-[13px] sm:grid-cols-2 lg:grid-cols-3">
                <p className="m-0">
                  <span className="font-semibold">Customer ID:</span>{" "}
                  {user.userNumber ?? "—"}
                </p>
                <p className="m-0">
                  <span className="font-semibold">Internet ID:</span>{" "}
                  {user.internetId}
                </p>
                <p className="m-0">
                  <span className="font-semibold">Address:</span>{" "}
                  {user.address || "—"}
                </p>
                <p className="m-0">
                  <span className="font-semibold">Name:</span> {user.name}
                </p>
                <p className="m-0">
                  <span className="font-semibold">Contact:</span>{" "}
                  {[user.cell1, user.cell2].filter(Boolean).join(", ") || "—"}
                </p>
                <p className="m-0">
                  <span className="font-semibold">Remaining Amount:</span>{" "}
                  <span
                    className={
                      user.remainingAmount < 0
                        ? "font-semibold text-emerald-700"
                        : "font-semibold text-slate-800"
                    }
                  >
                    {currency.format(user.remainingAmount)}
                  </span>
                </p>
                <p className="m-0">
                  <span className="font-semibold">Internet Expiry:</span>{" "}
                  {formatDate(user.rechargeDate)}
                </p>
                <p className="m-0">
                  <span className="font-semibold">Connection:</span>{" "}
                  {user.connectionType === "BOTH"
                    ? "Internet + Cable"
                    : getServiceLabel(user.connectionType)}
                </p>
                <p className="m-0">
                  <span className="mr-2 font-semibold">Status:</span>
                  <StatusBadge status={user.status} />
                </p>
                {creditBalance > 0 && (
                  <>
                    {user.internetCreditBalance > 0 && (
                      <p className="m-0 text-emerald-700">
                        <span className="font-semibold">Internet credit:</span>{" "}
                        {currency.format(user.internetCreditBalance)}
                      </p>
                    )}
                    {user.cableCreditBalance > 0 && (
                      <p className="m-0 text-emerald-700">
                        <span className="font-semibold">Cable credit:</span>{" "}
                        {currency.format(user.cableCreditBalance)}
                      </p>
                    )}
                  </>
                )}
              </div>

              {!isCustomer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  className="min-h-10 rounded-lg bg-emerald-600 px-4 text-[13px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  disabled={
                    unpaidBills.length === 0 || transactionTypes.length === 0
                  }
                  onClick={() => openPaymentDialog()}
                  type="button"
                >
                  Receiving
                </button>
                <button
                  className="min-h-10 rounded-lg bg-sky-600 px-4 text-[13px] font-semibold text-white hover:bg-sky-700"
                  onClick={openManualBill}
                  type="button"
                >
                  New Amount
                </button>
                <button
                  className="min-h-10 rounded-lg bg-sky-600 px-4 text-[13px] font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                  disabled={
                    !["INTERNET", "BOTH"].includes(user.connectionType) ||
                    rechargeMutation.isPending
                  }
                  onClick={openRecharge}
                  type="button"
                >
                  {rechargeMutation.isPending ? "Recharging…" : "Recharge"}
                </button>
                <button
                  className="min-h-10 rounded-lg bg-amber-500 px-4 text-[13px] font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                  disabled={
                    !user.rechargeDate || removeRechargeDateMutation.isPending
                  }
                  onClick={removeRechargeDate}
                  type="button"
                >
                  Remove Recharge Date
                </button>
              </div>}
            </>
          )}
        </section>

        {latestError && (
          <p
            className={`${noticeClasses} border-red-200 bg-red-50 text-red-800`}
            role="alert"
          >
            {latestError.message}
          </p>
        )}
        {user &&
          transactionTypesQuery.isSuccess &&
          transactionTypes.length === 0 && (
            <p
              className={`${noticeClasses} border-amber-200 bg-amber-50 text-amber-800`}
              role="status"
            >
              Add or activate a transaction type before recording payments.
            </p>
          )}
        {message && (
          <p
            className={`${noticeClasses} border-emerald-200 bg-emerald-50 text-emerald-800`}
            role="status"
          >
            {message}
            {lastReceiptId && (
              <a
                className="font-semibold underline"
                href={`/receipt/${encodeURIComponent(lastReceiptId)}`}
                rel="noreferrer"
                target="_blank"
              >
                Open receipt
              </a>
            )}
          </p>
        )}

        {user && (
          <>
            <section
              aria-label="Unpaid history"
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="border-b border-slate-200 px-4 py-4">
                <h2 className="m-0 text-base font-semibold text-slate-800">
                  Unpaid History
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-[760px] divide-y divide-slate-200 text-left">
                  <thead className="bg-slate-50">
                    <tr>
                      {[
                        "Month/Year",
                        "Collection Type",
                        "Payment Type",
                        "Net Amount",
                        "Balance",
                        "Status",
                        "Options",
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
                    {userQuery.isLoading ? (
                      <tr>
                        <td
                          className="py-12 text-center text-sm text-slate-500"
                          colSpan={7}
                        >
                          Loading bills…
                        </td>
                      </tr>
                    ) : unpaidBills.length === 0 ? (
                      <tr>
                        <td
                          className="py-12 text-center text-sm text-slate-500"
                          colSpan={7}
                        >
                          No unpaid bills.
                        </td>
                      </tr>
                    ) : (
                      unpaidBills.map((bill) => (
                        <tr className="hover:bg-slate-50" key={bill._id}>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px] font-semibold text-slate-800">
                            {months[bill.month - 1]?.slice(0, 3)} {bill.year}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700">
                            {getServiceLabel(bill.serviceType)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700">
                            {getPaymentTypeLabel(bill.paymentType)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700">
                            {currency.format(bill.netAmount)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px] font-semibold text-slate-800">
                            {currency.format(bill.balance)}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge status={bill.status} />
                          </td>
                          <td className="px-4 py-3">
                            <button
                              className="min-h-8 rounded-md border border-sky-200 px-3 text-xs font-semibold text-sky-700 hover:bg-sky-50 disabled:opacity-50"
                              disabled={transactionTypes.length === 0}
                              onClick={() => openPaymentDialog(bill._id)}
                              type="button"
                            >
                              Receive
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section
              aria-label="Paid history"
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="border-b border-slate-200 px-4 py-4">
                <h2 className="m-0 text-base font-semibold text-slate-800">
                  Paid History
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-[1050px] divide-y divide-slate-200 text-left">
                  <thead className="bg-slate-50">
                    <tr>
                      {[
                        "Receipt ID",
                        "Month/Year",
                        "Collection Type",
                        "Payment Type",
                        "Received Amount",
                        "Received Date",
                        "Status",
                        "Remarks",
                        "Cash Type / Received By",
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
                    {userQuery.isLoading ? (
                      <tr>
                        <td
                          className="py-12 text-center text-sm text-slate-500"
                          colSpan={9}
                        >
                          Loading payment history…
                        </td>
                      </tr>
                    ) : paidHistory.length === 0 ? (
                      <tr>
                        <td
                          className="py-12 text-center text-sm text-slate-500"
                          colSpan={9}
                        >
                          No payment history.
                        </td>
                      </tr>
                    ) : (
                      paidHistory.map((payment) => (
                        <tr className="hover:bg-slate-50" key={payment._id}>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700">
                            {payment.receiptId ??
                              payment.bill?._id?.slice(-8).toUpperCase() ??
                              "—"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700">
                            {payment.bill
                              ? `${months[payment.bill.month - 1]?.slice(0, 3)} ${payment.bill.year}`
                              : "—"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700">
                            {getServiceLabel(payment.serviceType)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700">
                            {getPaymentTypeLabel(payment.paymentType)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px] font-semibold text-slate-800">
                            {currency.format(payment.amountReceived)}
                            {payment.creditAdded > 0 && (
                              <span className="mt-1 block text-[11px] font-normal text-emerald-700">
                                {currency.format(payment.creditAdded)} credit
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700">
                            {formatDate(payment.receivedAt)}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge status={getPaymentStatus(payment)} />
                          </td>
                          <td className="max-w-[200px] px-4 py-3 text-[13px] text-slate-700">
                            {payment.remarks || "—"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700">
                            {payment.recordType === "CREDIT" ? (
                              payment.bill?.deletedAt
                                ? "Account credit returned"
                                : "Account credit"
                            ) : (
                              <div className="grid gap-1">
                                <span>
                                  {payment.transactionTypeName ??
                                    payment.transactionType?.name ??
                                    "Transaction type unavailable"}
                                </span>
                                <span className="text-[11px] text-slate-500">
                                  {payment.transactionChannel ??
                                    payment.transactionType?.transactionType ??
                                    "—"}
                                  {payment.transactionTypeTitle ??
                                  payment.transactionType?.title
                                    ? ` · ${
                                        payment.transactionTypeTitle ??
                                        payment.transactionType.title
                                      }`
                                    : ""}
                                </span>
                                <span className="text-[11px] text-slate-500">
                                  Received by{" "}
                                  {payment.receivedByName ??
                                    payment.receivedBy?.name ??
                                    "Unknown"}
                                </span>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>

      {dialog && user && (
        <div
          className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-900/40 p-4"
          onClick={() => setDialog("")}
        >
          <section
            aria-labelledby="collection-dialog-title"
            aria-modal="true"
            className="my-auto grid w-full max-w-3xl gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div>
              <h2
                className="m-0 text-base font-semibold text-slate-800"
                id="collection-dialog-title"
              >
                {dialog === "payment" ? "Receive Payment" : "Add User Bill"}
              </h2>
              <p className="mb-0 mt-1 text-[13px] text-slate-500">
                {user.name} · ID {user.userNumber ?? "—"} · {user.internetId}
              </p>
            </div>

            {dialog === "payment" ? (
              <form
                className="grid gap-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  paymentMutation.mutate(window.open("", "_blank"));
                }}
              >
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="min-w-[620px] w-full text-left">
                    <thead className="bg-slate-50">
                      <tr>
                        {[
                          "Cust ID",
                          "Name",
                          "Month/Year",
                          "Type",
                          "Net Amount",
                        ].map((heading) => (
                          <th
                            className="whitespace-nowrap px-3 py-2 text-[10px] font-bold uppercase tracking-wide text-slate-500"
                            key={heading}
                          >
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="whitespace-nowrap px-3 py-2 text-[13px]">
                          {user.userNumber ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-[13px]">
                          {user.name}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-[13px]">
                          {selectedBill
                            ? `${months[selectedBill.month - 1]?.slice(0, 3)} ${selectedBill.year}`
                            : "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-[13px]">
                          {selectedBill
                            ? getServiceLabel(selectedBill.serviceType)
                            : "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-[13px] font-semibold">
                          {selectedBill
                            ? currency.format(selectedBill.netAmount)
                            : "—"}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
                    Receipt ID <span className="text-red-600">*</span>
                    <input
                      className={fieldClasses}
                      inputMode="numeric"
                      maxLength={32}
                      onChange={(event) => setReceiptId(event.target.value)}
                      pattern="[0-9]{1,32}"
                      required
                      value={receiptId}
                    />
                  </label>
                  <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
                    Receiving Date <span className="text-red-600">*</span>
                    <input
                      className={fieldClasses}
                      onChange={(event) => setReceivedDate(event.target.value)}
                      required
                      type="date"
                      value={receivedDate}
                    />
                  </label>
                  <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
                    Connection Type <span className="text-red-600">*</span>
                    <select
                      className={fieldClasses}
                      onChange={(event) => {
                        const bill = unpaidBills.find(
                          (entry) => entry._id === event.target.value,
                        );
                        setSelectedBillId(event.target.value);
                        setReceivedAmount(String(bill?.balance ?? ""));
                      }}
                      required
                      value={selectedBillId}
                    >
                      {unpaidBills.map((bill) => (
                        <option key={bill._id} value={bill._id}>
                          {getServiceLabel(bill.serviceType)} ·{" "}
                          {months[bill.month - 1]?.slice(0, 3)} {bill.year}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
                    Receive Amount <span className="text-red-600">*</span>
                    <input
                      className={fieldClasses}
                      min="0.01"
                      onChange={(event) => setReceivedAmount(event.target.value)}
                      required
                      step="0.01"
                      type="number"
                      value={receivedAmount}
                    />
                  </label>
                  <label className="grid gap-1.5 text-xs font-semibold text-slate-700 sm:col-span-2 lg:col-span-1">
                    Cash Type <span className="text-red-600">*</span>
                    <select
                      className={fieldClasses}
                      onChange={(event) =>
                        setTransactionTypeId(event.target.value)
                      }
                      required
                      value={transactionTypeId}
                    >
                      <option value="">Select cash type</option>
                      {transactionTypes.map((transactionType) => (
                        <option
                          key={transactionType._id}
                          value={transactionType._id}
                        >
                          {transactionType.title} · {transactionType.name} ·{" "}
                          {transactionType.transactionType}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <p className="m-0 text-xs leading-relaxed text-slate-500">
                  Any amount above the selected bill balance becomes credit for
                  the same service and is applied to its next bill.
                </p>
                {paymentMutation.error && (
                  <p
                    className={`${noticeClasses} border-red-200 bg-red-50 text-red-800`}
                    role="alert"
                  >
                    {paymentMutation.error.message}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    className="min-h-10 rounded-lg border border-slate-200 px-4 text-[13px] font-semibold text-slate-600 hover:bg-slate-50"
                    onClick={() => setDialog("")}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button
                    className="min-h-10 rounded-lg bg-emerald-600 px-4 text-[13px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    disabled={
                      paymentMutation.isPending ||
                      transactionTypes.length === 0 ||
                      !selectedBill ||
                      unpaidBills.length === 0
                    }
                    type="submit"
                  >
                    {paymentMutation.isPending ? "Saving…" : "Receive"}
                  </button>
                </div>
              </form>
            ) : (
              <form
                className="grid gap-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  manualBillMutation.mutate();
                }}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
                    Collection Type
                    <select
                      className={fieldClasses}
                      onChange={(event) =>
                        updateManualService(event.target.value)
                      }
                      value={manualForm.serviceType}
                    >
                      {getAvailableServices(user).map((service) => (
                        <option key={service} value={service}>
                          {getServiceLabel(service)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
                    Payment Type
                    <select
                      className={fieldClasses}
                      onChange={(event) =>
                        setManualForm((current) => ({
                          ...current,
                          paymentType: event.target.value,
                        }))
                      }
                      value={manualForm.paymentType}
                    >
                      <option value="MONTHLY">Monthly</option>
                      <option value="NEW_AMOUNT">New Amount</option>
                      {manualForm.serviceType === "INTERNET" && (
                        <option value="RECHARGE">Recharge</option>
                      )}
                    </select>
                  </label>
                  <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
                    Package Fee (PKR)
                    <input
                      className={fieldClasses}
                      min="0"
                      onChange={(event) =>
                        setManualForm((current) => ({
                          ...current,
                          packageFee: event.target.value,
                        }))
                      }
                      required
                      step="0.01"
                      type="number"
                      value={manualForm.packageFee}
                    />
                  </label>
                  <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
                    Net Amount (PKR)
                    <input
                      className={fieldClasses}
                      min="0"
                      onChange={(event) =>
                        setManualForm((current) => ({
                          ...current,
                          netAmount: event.target.value,
                        }))
                      }
                      required
                      step="0.01"
                      type="number"
                      value={manualForm.netAmount}
                    />
                  </label>
                  <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
                    Month
                    <select
                      className={fieldClasses}
                      onChange={(event) =>
                        setManualForm((current) => ({
                          ...current,
                          month: Number(event.target.value),
                        }))
                      }
                      value={manualForm.month}
                    >
                      {months.map((name, index) => (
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
                      onChange={(event) =>
                        setManualForm((current) => ({
                          ...current,
                          year: Number(event.target.value),
                        }))
                      }
                      value={manualForm.year}
                    >
                      {Array.from(
                        { length: 11 },
                        (_, index) => currentDate.getFullYear() - 5 + index,
                      ).map((year) => (
                        <option key={year} value={year}>
                          {year}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {manualBillMutation.error && (
                  <p
                    className={`${noticeClasses} border-red-200 bg-red-50 text-red-800`}
                    role="alert"
                  >
                    {manualBillMutation.error.message}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    className="min-h-10 rounded-lg border border-slate-200 px-4 text-[13px] font-semibold text-slate-600 hover:bg-slate-50"
                    onClick={() => setDialog("")}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button
                    className="min-h-10 rounded-lg bg-sky-600 px-4 text-[13px] font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                    disabled={manualBillMutation.isPending}
                    type="submit"
                  >
                    {manualBillMutation.isPending ? "Saving…" : "Add Bill"}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </EntityPage>
  );
}

export default function UserCollectionsPage() {
  return <UserCollectionsContent />;
}
