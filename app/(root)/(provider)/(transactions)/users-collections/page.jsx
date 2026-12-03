"use client";

import EntityPage from "@/components/EntityPage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Capacitor } from "@capacitor/core";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import {
  BadgeCheck,
  CalendarDays,
  CreditCard,
  MapPin,
  Phone,
  UserRound,
  Wallet,
  Wifi,
} from "lucide-react";
import { USER_ROLES } from "@/lib/userRoles";
import {
  createReceiptPng,
  downloadReceiptPng,
  receiptDataUrlToBlob,
  shareReceiptPng,
} from "@/lib/receiptImage";
import { generateReceiptId } from "@/lib/receiptId";
import {
  allocateAmountAcrossBills,
  sortBillsOldestFirst,
} from "@/lib/paymentAllocation";
import {
  createOfflinePayment,
  getCachedCustomerData,
  getCachedTransactionTypes,
  getOfflineMetadata,
  getOfflinePayments,
  saveCachedCustomer,
  saveCachedCustomers,
  saveSnapshotPage,
  saveCachedTransactionTypes,
  searchCachedCustomers,
  updateOfflinePayment,
} from "@/lib/offlineStore";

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
    const error = new Error(
      result.error || "The request could not be completed.",
    );
    error.status = response.status;
    throw error;
  }

  return result.data;
}

function subscribeToConnection(callback) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getConnectionStatus() {
  return navigator.onLine;
}

function getServerConnectionStatus() {
  return true;
}

function subscribeToNativePlatform() {
  return () => {};
}

function getNativePlatform() {
  return Capacitor.isNativePlatform();
}

function getServerNativePlatform() {
  return false;
}

function isNetworkFailure(error) {
  return !navigator.onLine || error instanceof TypeError;
}

async function syncQueuedPayments(accountId, queryClient) {
  if (!navigator.onLine) return { synced: 0, review: 0, failed: 0 };
  const pendingPayments = await getOfflinePayments(accountId, [
    "queued",
    "syncing",
    "review",
    "error",
  ]);
  let synced = 0;
  let review = 0;
  let failed = 0;
  for (const payment of pendingPayments) {
    await updateOfflinePayment(accountId, payment.clientPaymentId, {
      status: "syncing",
      syncError: "",
    });
    try {
      const result = await requestJson(
        `/api/collections/${payment.customerId}/payments`,
        {
          method: "POST",
          body: JSON.stringify({
            offlinePayment: true,
            clientPaymentId: payment.clientPaymentId,
            expectedBalance: payment.expectedBalance,
            expectedOutstanding: payment.expectedOutstanding,
            allocateAcrossBills: payment.allocateAcrossBills,
            billId: payment.billId,
            receiptId: payment.receiptId,
            receivedAt: payment.receivedAt,
            receivedDate: payment.receivedDate,
            amountReceived: payment.amountReceived,
            transactionTypeId: payment.transactionTypeId,
            transactionTypeName: payment.transactionTypeName,
            transactionTypeTitle: payment.transactionTypeTitle,
            transactionChannel: payment.transactionChannel,
            remarks: payment.remarks,
          }),
        },
      );
      await updateOfflinePayment(accountId, payment.clientPaymentId, {
        status: result.status === "REVIEW_REQUIRED" ? "review" : "synced",
        reviewId: result.reviewId ?? null,
        reviewReason: result.reviewReason ?? "",
        serverPayment: result.payment ?? null,
        syncedAt: new Date().toISOString(),
      });
      if (result.status === "REVIEW_REQUIRED") review += 1;
      else synced += 1;
    } catch (error) {
      await updateOfflinePayment(accountId, payment.clientPaymentId, {
        status: isNetworkFailure(error) ? "queued" : "error",
        syncError: error.message,
      });
      failed += 1;
      if (isNetworkFailure(error)) break;
    }
  }
  await queryClient.invalidateQueries({ queryKey: ["offline-payments", accountId] });
  await queryClient.invalidateQueries({
    queryKey: ["collection-user"],
  });
  return { synced, review, failed };
}

async function downloadOfflineSnapshot(accountId) {
  if (!accountId) {
    throw new Error("Sign in before downloading collection data.");
  }
  if (!navigator.onLine) {
    throw new Error("Connect to the internet to sync collection data.");
  }

  const snapshot = {
    customers: [],
    bills: [],
    transactionTypes: [],
    syncedAt: new Date().toISOString(),
  };
  let cursor = "";
  do {
    const page = await requestJson(
      `/api/offline-snapshot${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`,
    );
    snapshot.customers.push(...page.customers);
    snapshot.bills.push(...page.bills);
    snapshot.transactionTypes.push(...page.transactionTypes);
    cursor = page.nextCursor ?? "";
  } while (cursor);

  await saveSnapshotPage(accountId, snapshot, true);
  return snapshot;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

function getLocalDateTimeValue(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 19);
}

function readBlobAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () =>
      reject(new Error("Unable to prepare the receipt PNG."));
    reader.readAsDataURL(blob);
  });
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function writeOfflineReceipt(receiptWindow, payment, imageDataUrl) {
  const receiptId = escapeHtml(payment.receiptId);
  const customerName = escapeHtml(payment.customerName);
  const amount = escapeHtml(currency.format(payment.amountReceived));
  const message = escapeHtml(
    `MaxPay payment receipt ${payment.receiptId} for ${payment.customerName} · ${currency.format(payment.amountReceived)}`,
  );
  const imageError = imageDataUrl
    ? ""
    : "<p role=\"alert\">The payment was saved, but its PNG could not be generated.</p>";
  const allocationRows = (payment.allocations ?? [])
    .map((allocation) => {
      const month = allocation.billMonth ?? allocation.bill?.month;
      const year = allocation.billYear ?? allocation.bill?.year;
      const serviceType = allocation.serviceType ?? allocation.bill?.serviceType;
      if (!month || !year || !allocation.amountApplied) return "";
      const label = `${months[month - 1]?.slice(0, 3)} ${year} · ${getServiceLabel(serviceType)} · ${currency.format(allocation.amountApplied)}`;
      return `<li>${escapeHtml(label)}</li>`;
    })
    .filter(Boolean)
    .join("");
  const allocationList = allocationRows ? `<ul>${allocationRows}</ul>` : "";
  const image = imageDataUrl
    ? `<img id="receipt-image" src="${imageDataUrl}" alt="MaxPay payment receipt ${receiptId}">`
    : "";
  const actions = imageDataUrl
    ? `<a href="${imageDataUrl}" download="MaxPay-receipt-${receiptId}.png">Download PNG</a><button id="share-receipt" type="button">Share PNG</button>`
    : "";
  receiptWindow.document.open();
  receiptWindow.document.write(
    `<!doctype html><html><head><title>MaxPay receipt ${receiptId}</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{font:15px system-ui,sans-serif;color:#0f172a;margin:24px auto;max-width:760px;padding:20px}main{display:grid;gap:16px}img{display:block;width:100%;height:auto;border:1px solid #e2e8f0;border-radius:12px}nav{display:flex;flex-wrap:wrap;gap:10px}a,button{display:inline-flex;align-items:center;justify-content:center;min-height:44px;border:0;border-radius:8px;background:#0284c7;color:white;padding:0 16px;font:600 14px system-ui;text-decoration:none}button{cursor:pointer}p{color:#64748b}@media print{nav{display:none}}</style></head><body data-receipt-id="${receiptId}" data-customer-name="${customerName}" data-amount="${amount}" data-share-message="${message}"><main><h1>Payment receipt</h1><p>Receipt ${receiptId} for ${customerName} · ${amount}</p>${allocationList}${image}${imageError}<nav>${actions}</nav><p id="share-status" aria-live="polite">Choose Share PNG and select WhatsApp, or download the image to attach it manually.</p></main><script>const image=document.getElementById("receipt-image");const button=document.getElementById("share-receipt");if(button){button.addEventListener("click",async()=>{const {receiptId,customerName,amount,shareMessage}=document.body.dataset;const imageDataUrl=image.src;if(window.Capacitor?.isNativePlatform?.()&&window.opener){window.opener.postMessage({type:"maxpay:share-receipt-png",imageDataUrl,receiptId,customerName,amountReceived:amount},location.origin);return;}try{const blob=await(await fetch(imageDataUrl)).blob();const file=new File([blob],"MaxPay-receipt-"+receiptId+".png",{type:"image/png"});if(navigator.share&&navigator.canShare?.({files:[file]})){await navigator.share({title:"MaxPay payment receipt",text:shareMessage,files:[file]});return;}document.getElementById("share-status").textContent="Image sharing is not available here. Download the PNG and attach it in WhatsApp.";}catch(error){if(error.name!=="AbortError")document.getElementById("share-status").textContent="Unable to share the PNG. Download it and attach it in WhatsApp.";}});}</script></body></html>`,
  );
  receiptWindow.document.close();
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

function getPaymentAllocationBills(payment) {
  const allocations = payment.allocations ?? [];
  const bills = allocations
    .map((allocation) =>
      allocation.bill?.month ? allocation.bill : allocation,
    )
    .filter((bill) => bill.month || bill.billMonth);
  return bills.length > 0 ? bills : payment.bill ? [payment.bill] : [];
}

function getPaymentPeriodsLabel(payment) {
  return [
    ...new Set(
      getPaymentAllocationBills(payment).map((bill) => {
        const month = bill.month ?? bill.billMonth;
        const year = bill.year ?? bill.billYear;
        return `${months[month - 1]?.slice(0, 3)} ${year}`;
      }),
    ),
  ].join(", ") || "—";
}

function getPaymentServicesLabel(payment) {
  return [
    ...new Set(
      getPaymentAllocationBills(payment)
        .map((bill) => bill.serviceType)
        .filter(Boolean)
        .map(getServiceLabel),
    ),
  ].join(" + ") || getServiceLabel(payment.serviceType);
}

function getPaymentStatus(payment) {
  if (payment.voidedAt) return "VOIDED";
  if (payment.recordType === "OFFLINE_QUEUED") {
    return {
      queued: "OFFLINE_QUEUED",
      syncing: "OFFLINE_QUEUED",
      review: "OFFLINE_REVIEW",
      error: "OFFLINE_ERROR",
    }[payment.status] ?? "OFFLINE_QUEUED";
  }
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
    VOIDED: "border-red-300 bg-red-50 text-red-700",
    UNPAID: "border-amber-300 bg-amber-50 text-amber-700",
    OFFLINE_QUEUED: "border-sky-300 bg-sky-50 text-sky-700",
    OFFLINE_REVIEW: "border-amber-300 bg-amber-50 text-amber-800",
    OFFLINE_ERROR: "border-red-300 bg-red-50 text-red-700",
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
    VOIDED: "Marked Unpaid",
    OFFLINE_QUEUED: "Waiting to Sync",
    OFFLINE_REVIEW: "Admin Review",
    OFFLINE_ERROR: "Sync Needs Attention",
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

function CustomerInfo({ icon: Icon, label, children, valueClassName = "" }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-700">
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="m-0 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          {label}
        </p>
        <div
          className={`truncate text-[13px] font-semibold text-slate-800 ${valueClassName}`}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function UserCollectionsContent() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const isCustomer = session?.user?.role === USER_ROLES.CUSTOMER;
  const isAdmin = session?.user?.role === USER_ROLES.ADMIN;
  const accountId = session?.user?.id ?? "";
  const isNativeApp = useSyncExternalStore(
    subscribeToNativePlatform,
    getNativePlatform,
    getServerNativePlatform,
  );
  const isOnline = useSyncExternalStore(
    subscribeToConnection,
    getConnectionStatus,
    getServerConnectionStatus,
  );
  const currentDate = new Date();
  const [searchText, setSearchText] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const activeUserId = isCustomer
    ? session?.user?.customerId ?? ""
    : selectedUserId;
  const [showMore, setShowMore] = useState(false);
  const [dialog, setDialog] = useState("");
  const [receiptId, setReceiptId] = useState("");
  const [receivedAtLocal, setReceivedAtLocal] = useState("");
  const [receivedAmount, setReceivedAmount] = useState("");
  const [transactionTypeId, setTransactionTypeId] = useState("");
  const [manualForm, setManualForm] = useState(null);
  const [message, setMessage] = useState("");
  const [lastReceiptId, setLastReceiptId] = useState("");
  const [lastReceiptSynced, setLastReceiptSynced] = useState(false);
  const [receiptPreview, setReceiptPreview] = useState(null);
  const [receiptAction, setReceiptAction] = useState("");
  const [receiptActionMessage, setReceiptActionMessage] = useState("");

  useEffect(() => {
    async function handleReceiptShare(event) {
      if (
        event.origin !== window.location.origin ||
        event.data?.type !== "maxpay:share-receipt-png" ||
        !Capacitor.isNativePlatform() ||
        typeof event.data.imageDataUrl !== "string"
      ) {
        return;
      }

      try {
        await shareReceiptPng(receiptDataUrlToBlob(event.data.imageDataUrl), {
          receiptId: event.data.receiptId,
          customerName: event.data.customerName,
        });
      } catch (error) {
        console.error("Unable to share payment receipt PNG:", error);
        setMessage("Unable to open the share menu. Please try downloading the PNG.");
      }
    }

    window.addEventListener("message", handleReceiptShare);
    return () => window.removeEventListener("message", handleReceiptShare);
  }, []);

  useEffect(() => {
    function handleAppBack(event) {
      if (receiptPreview) {
        event.preventDefault();
        setReceiptPreview(null);
      } else if (dialog) {
        event.preventDefault();
        setDialog("");
      } else if (showMore) {
        event.preventDefault();
        setShowMore(false);
      }
    }

    window.addEventListener("maxpay:back", handleAppBack);
    return () => window.removeEventListener("maxpay:back", handleAppBack);
  }, [dialog, receiptPreview, showMore]);

  const searchQuery = useQuery({
    queryKey: ["collection-user-search", accountId, submittedSearch],
    queryFn: async () => {
      if (!isOnline) {
        return accountId
          ? searchCachedCustomers(accountId, submittedSearch)
          : [];
      }
      try {
        const results = await requestJson(
          `/api/collections?search=${encodeURIComponent(submittedSearch)}`,
        );
        if (accountId) {
          await saveCachedCustomers(accountId, results);
        }
        return results;
      } catch (error) {
        if (!isNetworkFailure(error) || !accountId) throw error;
        return searchCachedCustomers(accountId, submittedSearch);
      }
    },
    enabled: submittedSearch.length >= 2 && !isCustomer,
    networkMode: "always",
  });
  const userQuery = useQuery({
    queryKey: ["collection-user", accountId, activeUserId],
    queryFn: async () => {
      if (!isOnline) {
        const cached = await getCachedCustomerData(accountId, activeUserId);
        if (!cached) throw new Error("No saved data for this customer. Connect and download collection data first.");
        return cached;
      }
      try {
        const result = await requestJson(`/api/collections/${activeUserId}`);
        if (accountId) await saveCachedCustomer(accountId, result);
        return result;
      } catch (error) {
        if (!isNetworkFailure(error) || !accountId) throw error;
        const cached = await getCachedCustomerData(accountId, activeUserId);
        if (!cached) throw error;
        return cached;
      }
    },
    enabled: Boolean(activeUserId),
    networkMode: "always",
  });
  const transactionTypesQuery = useQuery({
    queryKey: ["records", "transactionType", accountId],
    queryFn: async () => {
      if (!isOnline) return getCachedTransactionTypes(accountId);
      try {
        const types = await requestJson("/api/transactionType");
        if (accountId) await saveCachedTransactionTypes(accountId, types);
        return types;
      } catch (error) {
        if (!isNetworkFailure(error) || !accountId) throw error;
        return getCachedTransactionTypes(accountId);
      }
    },
    enabled: Boolean(session && !isCustomer),
    networkMode: "always",
  });

  const snapshotMetadataQuery = useQuery({
    queryKey: ["offline-snapshot-at", accountId],
    queryFn: () => getOfflineMetadata(accountId, "lastSnapshotAt"),
    enabled: Boolean(accountId && !isCustomer),
  });
  const offlinePaymentsQuery = useQuery({
    queryKey: ["offline-payments", accountId],
    queryFn: () => getOfflinePayments(accountId),
    enabled: Boolean(accountId && !isCustomer),
    networkMode: "always",
  });
  const downloadSnapshotMutation = useMutation({
    mutationFn: () => downloadOfflineSnapshot(accountId),
    onSuccess: async (snapshot) => {
      await queryClient.invalidateQueries({
        queryKey: ["offline-snapshot-at", accountId],
      });
      await queryClient.invalidateQueries({
        queryKey: ["collection-user-search", accountId],
      });
      await queryClient.invalidateQueries({
        queryKey: ["offline-payments", accountId],
      });
      setMessage(
        `Offline data saved: ${snapshot.customers.length} customers and ${snapshot.bills.length} outstanding bills.`,
      );
    },
  });
  const markUnpaidMutation = useMutation({
    mutationFn: (paymentId) =>
      requestJson(
        `/api/collections/${activeUserId}/payments/${paymentId}`,
        { method: "DELETE" },
      ),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({
        queryKey: ["collection-user", accountId, activeUserId],
      });
      setMessage(
        `Receipt ${result.payment.receiptId} marked unpaid. ${currency.format(result.balance)} is now due.`,
      );
    },
  });
  const nativeSyncMutation = useMutation({
    mutationFn: async () => {
      if (!accountId) throw new Error("Sign in before syncing collection data.");
      if (!navigator.onLine) {
        throw new Error("Connect to the internet before syncing collection data.");
      }

      const receipts = await syncQueuedPayments(accountId, queryClient);
      const snapshot = await downloadOfflineSnapshot(accountId);
      return { receipts, snapshot };
    },
    onSuccess: async ({ receipts, snapshot }) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["offline-snapshot-at", accountId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["collection-user-search", accountId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["records", "transactionType", accountId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["offline-payments", accountId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["collection-user", accountId],
        }),
      ]);
      setMessage(
        `Sync complete: ${receipts.synced} receipt(s) uploaded, ${receipts.review} awaiting Admin review, ${receipts.failed} need attention. Refreshed ${snapshot.customers.length} customers and ${snapshot.bills.length} outstanding bills.`,
      );
    },
  });

  const paymentMutation = useMutation({
    mutationFn: async ({ receiptWindow, receivedAt }) => {
      if (!accountId || !user || !selectedBill || !selectedTransactionType) {
        throw new Error("Select a saved customer, unpaid bill, and cash type.");
      }
      const allocationPlan = allocateAmountAcrossBills(
        unpaidBills,
        Number(receivedAmount),
      );
      let queuedPayment;
      try {
        queuedPayment = await createOfflinePayment(accountId, {
        receiptId,
        allocateAcrossBills: true,
        allocations: allocationPlan.allocations.map((allocation) => ({
          billId: allocation.billId,
          amountApplied: allocation.amountApplied,
          billMonth: allocation.bill.month,
          billYear: allocation.bill.year,
          serviceType: allocation.bill.serviceType,
        })),
        expectedOutstanding: outstandingTotal,
        customerId: activeUserId,
        customerName: user.name,
        customerNumber: user.userNumber,
        customerInternetId: user.internetId,
        customerCell: user.cell1,
        billId: selectedBill._id,
        billMonth: selectedBill.month,
        billYear: selectedBill.year,
        billNetAmount: selectedBill.netAmount,
        expectedBalance: outstandingTotal,
        serviceType: selectedBill.serviceType,
        paymentType: selectedBill.paymentType,
        transactionTypeId: selectedTransactionType._id,
        transactionTypeName: selectedTransactionType.name,
        transactionTypeTitle: selectedTransactionType.title,
        transactionChannel: selectedTransactionType.transactionType,
        amountReceived: Number(receivedAmount),
        receivedAt,
        remarks: "",
          receivedByName: session?.user?.name ?? "Recovery Officer",
        });
      } catch (error) {
        if (receiptWindow && !receiptWindow.closed) receiptWindow.close();
        throw error;
      }
      let receiptImageError = false;
      let receiptImageDataUrl = "";
      if (receiptWindow && !receiptWindow.closed) {
        try {
          const receiptImage = await createReceiptPng(queuedPayment);
          receiptImageDataUrl = await readBlobAsDataUrl(receiptImage);
          writeOfflineReceipt(
            receiptWindow,
            queuedPayment,
            receiptImageDataUrl,
          );
        } catch (error) {
          console.error("Unable to generate payment receipt PNG:", error);
          receiptImageError = true;
          writeOfflineReceipt(receiptWindow, queuedPayment, "");
        }
      } else if (isNativeApp) {
        try {
          const receiptImage = await createReceiptPng(queuedPayment);
          receiptImageDataUrl = await readBlobAsDataUrl(receiptImage);
        } catch (error) {
          console.error("Unable to generate payment receipt PNG:", error);
          receiptImageError = true;
        }
      }

      if (navigator.onLine) {
        await syncQueuedPayments(accountId, queryClient);
      }
      const savedPayments = await getOfflinePayments(accountId);
      const savedPayment = savedPayments.find(
        (payment) => payment.clientPaymentId === queuedPayment.clientPaymentId,
      );
      return savedPayment
        ? { ...savedPayment, receiptImageError, receiptImageDataUrl }
        : savedPayment;
    },
    onSuccess: async (payment) => {
      await queryClient.invalidateQueries({
        queryKey: ["collection-user", accountId, activeUserId],
      });
      await queryClient.invalidateQueries({
        queryKey: ["offline-payments", accountId],
      });
      setDialog("");
      setLastReceiptId(payment.receiptId);
      setLastReceiptSynced(payment.status === "synced");
      if (isNativeApp && payment.receiptImageDataUrl) {
        setReceiptPreview({
          payment,
          imageDataUrl: payment.receiptImageDataUrl,
        });
        setReceiptActionMessage("");
      }
      if (payment.status === "review") {
        setMessage(
          `Receipt ${payment.receiptId} is saved and waiting for Admin review after sync.`,
        );
      } else if (payment.status === "synced") {
        const amount = payment.serverPayment?.amountReceived ?? payment.amountReceived;
        setMessage(
          `Receipt ${payment.receiptId} synced successfully for ${currency.format(amount)}.`,
        );
      } else {
        setMessage(
          `Receipt ${payment.receiptId} saved on this device. It will sync when internet returns.`,
        );
      }
      if (payment.receiptImageError) {
        setMessage(
          (current) => `${current} The PNG receipt could not be generated.`,
        );
      }
    },
  });
  const syncOfflineMutation = useMutation({
    mutationFn: () => syncQueuedPayments(accountId, queryClient),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({
        queryKey: ["offline-payments", accountId],
      });
      setMessage(
        `${result.synced} receipt(s) synced, ${result.review} need Admin review, and ${result.failed} need attention.`,
      );
    },
  });
  useEffect(() => {
    if (!isOnline || !accountId || isCustomer) return;
    syncQueuedPayments(accountId, queryClient).catch((error) => {
      console.error("Unable to synchronize offline payments:", error);
    });
  }, [accountId, isCustomer, isOnline, queryClient]);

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
        queryKey: ["collection-user", accountId, activeUserId],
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
        queryKey: ["collection-user", accountId, activeUserId],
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
        queryKey: ["collection-user", accountId, activeUserId],
      });
      setMessage("Recharge date removed.");
    },
  });
  const deleteUnpaidBillMutation = useMutation({
    mutationFn: (billId) =>
      requestJson(`/api/collections/${activeUserId}/bills/${billId}`, {
        method: "DELETE",
      }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({
        queryKey: ["collection-user", accountId, activeUserId],
      });
      setMessage(
        `Unpaid bill removed. ${currency.format(result.returnedCredit)} returned to customer credit.`,
      );
    },
  });

  const searchResults = searchQuery.data ?? [];
  const offlinePayments = offlinePaymentsQuery.data ?? [];
  const outstandingOfflinePayments = offlinePayments.filter((payment) =>
    ["queued", "syncing", "review", "error"].includes(payment.status),
  );
  const snapshotSavedAt = snapshotMetadataQuery.data;
  const data = userQuery.data;
  const user = data?.user;
  const bills = data?.bills ?? [];
  const payments = data?.payments ?? [];
  const paidHistory = [
    ...payments.map((payment) => ({
      ...payment,
      recordType: payment.recordType ?? "PAYMENT",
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
  const selectedTransactionType = transactionTypes.find(
    (type) => type._id === transactionTypeId,
  );
  const unpaidBills = bills.filter(
    (bill) => !bill.deletedAt && bill.balance > 0,
  );
  const oldestFirstUnpaidBills = sortBillsOldestFirst(unpaidBills);
  const billHistory = sortBillsOldestFirst(
    bills.filter((bill) => !bill.deletedAt),
  );
  const outstandingTotal = oldestFirstUnpaidBills.reduce(
    (total, bill) => total + Number(bill.balance || 0),
    0,
  );
  const paymentAllocationPreview = allocateAmountAcrossBills(
    oldestFirstUnpaidBills,
    Number(receivedAmount),
  );
  const creditBalance =
    Number(user?.internetCreditBalance || 0) +
    Number(user?.cableCreditBalance || 0);
  const latestError =
    searchQuery.error ??
    userQuery.error ??
    transactionTypesQuery.error ??
    paymentMutation.error ??
    downloadSnapshotMutation.error ??
    syncOfflineMutation.error ??
    nativeSyncMutation.error ??
    manualBillMutation.error ??
    rechargeMutation.error ??
    removeRechargeDateMutation.error ??
    deleteUnpaidBillMutation.error ??
    markUnpaidMutation.error;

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

  function openPaymentDialog() {
    const bill = oldestFirstUnpaidBills[0];
    if (!bill || transactionTypes.length === 0) return;
    setReceiptId(generateReceiptId());
    setReceivedAtLocal(getLocalDateTimeValue());
    setReceivedAmount(String(outstandingTotal));
    setTransactionTypeId(transactionTypes[0]._id);
    setLastReceiptId("");
    setLastReceiptSynced(false);
    paymentMutation.reset();
    setDialog("payment");
    setMessage("");
  }

  async function downloadReceiptPreview() {
    if (!receiptPreview) return;
    setReceiptAction("download");
    setReceiptActionMessage("");
    try {
      const location = await downloadReceiptPng(
        receiptDataUrlToBlob(receiptPreview.imageDataUrl),
        receiptPreview.payment.receiptId,
      );
      setReceiptActionMessage(
        location
          ? `Receipt PNG saved to ${location}.`
          : "Receipt PNG downloaded.",
      );
    } catch (error) {
      console.error("Unable to save payment receipt PNG:", error);
      setReceiptActionMessage(
        error.message || "Unable to save the receipt PNG.",
      );
    } finally {
      setReceiptAction("");
    }
  }

  async function shareReceiptPreview() {
    if (!receiptPreview) return;
    setReceiptAction("share");
    setReceiptActionMessage("");
    try {
      const image = receiptDataUrlToBlob(receiptPreview.imageDataUrl);
      const shared = await shareReceiptPng(image, receiptPreview.payment);
      if (shared) {
        setReceiptActionMessage(
          "Choose WhatsApp and the recipient in the Android share menu.",
        );
      } else {
        const location = await downloadReceiptPng(
          image,
          receiptPreview.payment.receiptId,
        );
        setReceiptActionMessage(
          location
            ? `Sharing is unavailable. Receipt PNG saved to ${location}.`
            : "Sharing is unavailable. Receipt PNG downloaded.",
        );
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        console.error("Unable to share payment receipt PNG:", error);
        setReceiptActionMessage(
          error.message || "Unable to share the receipt PNG.",
        );
      }
    } finally {
      setReceiptAction("");
    }
  }

  function openManualBill() {
    if (!user || !isOnline) return;
    const serviceType = getAvailableServices(user)[0];
    const pricing = getPricing(user, serviceType);
    setManualForm({
      serviceType,
      paymentType: serviceType === "INTERNET" ? "RECHARGE" : "MONTHLY",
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
    if (!isOnline) return;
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
    if (!isOnline) return;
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
      paymentType: serviceType === "INTERNET" ? "RECHARGE" : "MONTHLY",
      packageFee: pricing.packageFee,
      netAmount: pricing.netAmount,
    }));
  }

  function softDeleteUnpaidBill(bill) {
    if (!isOnline || !isAdmin) return;
    if (
      !window.confirm(
        `Soft-delete this unpaid bill? Any amount already paid or applied as credit (${currency.format(
          Number(bill.amountReceived || 0) + Number(bill.creditApplied || 0),
        )}) will be returned to customer credit.`,
      )
    ) {
      return;
    }

    deleteUnpaidBillMutation.reset();
    deleteUnpaidBillMutation.mutate(bill._id);
  }

  function markPaymentUnpaid(payment) {
    if (!isOnline || !isAdmin) return;
    const restoredAmount = Number(payment.amountApplied || 0);
    const withdrawnCredit = Number(payment.creditAdded || 0);
    const effects = [];
    if (restoredAmount > 0) {
      effects.push(
        `${currency.format(restoredAmount)} will be added back to the unpaid bill`,
      );
    }
    if (withdrawnCredit > 0) {
      effects.push(
        `${currency.format(withdrawnCredit)} credit will be withdrawn if it is still available`,
      );
    }
    const details =
      effects.length > 0 ? ` ${effects.join(" and ")}.` : "";
    if (
      !window.confirm(
        `Mark receipt ${payment.receiptId} as unpaid?${details}`,
      )
    ) {
      return;
    }

    markUnpaidMutation.reset();
    markUnpaidMutation.mutate(payment._id);
  }

  const selectedBill = oldestFirstUnpaidBills[0];

  return (
    <EntityPage pageId="usersCollection">
      <div className="grid gap-5">
        {!isCustomer && session?.user && (
          <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[1fr_auto] md:items-center">
            <div className="flex items-start gap-3">
              <span
                className={`mt-1 size-2.5 shrink-0 rounded-full ${
                  isOnline ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              <div>
                <h2 className="m-0 text-sm font-bold text-slate-900">
                  {isOnline ? "Offline collections ready" : "You are offline"}
                </h2>
                <p className="mb-0 mt-1 text-xs leading-relaxed text-slate-500">
                  {snapshotSavedAt
                    ? `Cached collection data on ${formatDate(snapshotSavedAt)}. `
                    : "Download customers, outstanding bills, and cash types before going offline. "}
                  {outstandingOfflinePayments.length > 0
                    ? `${outstandingOfflinePayments.length} saved receipt(s) need attention or synchronization.`
                    : "Offline receipts are saved on this device and will sync when connected."}
                </p>
                {outstandingOfflinePayments.length > 0 && (
                  <ul className="mb-0 mt-2 grid gap-1 pl-4 text-xs text-slate-600">
                    {outstandingOfflinePayments.slice(0, 4).map((payment) => (
                      <li key={payment.clientPaymentId}>
                        Receipt {payment.receiptId} ·{" "}
                        {currency.format(payment.amountReceived)} ·{" "}
                        {payment.status === "review"
                          ? "Admin review required"
                          : payment.status === "error"
                            ? payment.syncError || "Sync needs attention"
                            : payment.status === "syncing"
                              ? "Syncing"
                              : "Waiting to sync"}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 md:justify-end">
              {isNativeApp ? (
                <button
                  aria-label={
                    nativeSyncMutation.isPending
                      ? "Syncing collection data"
                      : "Sync collection data"
                  }
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-sky-600 px-4 text-sm font-semibold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={
                    !isOnline ||
                    !accountId ||
                    nativeSyncMutation.isPending ||
                    snapshotMetadataQuery.isLoading
                  }
                  onClick={() => nativeSyncMutation.mutate()}
                  title={
                    isOnline
                      ? "Upload queued receipts and refresh offline data"
                      : "Connect to the internet to sync"
                  }
                  type="button"
                >
                  <svg
                    aria-hidden="true"
                    className={`size-4 ${nativeSyncMutation.isPending ? "animate-spin" : ""}`}
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <path
                      d="M20 7v5h-5M4 17v-5h5m10-1a7 7 0 0 0-12-4L4 9m16 6-3 2a7 7 0 0 1-12-4"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                  {nativeSyncMutation.isPending ? "Syncing…" : "Sync"}
                </button>
              ) : (
                <>
                  <button
                    className="min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={
                      !isOnline ||
                      downloadSnapshotMutation.isPending ||
                      snapshotMetadataQuery.isLoading
                    }
                    onClick={() => downloadSnapshotMutation.mutate()}
                    type="button"
                  >
                    {downloadSnapshotMutation.isPending
                      ? "Downloading data…"
                      : snapshotSavedAt
                        ? "Refresh offline data"
                        : "Download for offline"}
                  </button>
                  <button
                    className="min-h-10 rounded-lg bg-sky-600 px-3 text-xs font-semibold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={
                      !isOnline ||
                      outstandingOfflinePayments.length === 0 ||
                      syncOfflineMutation.isPending
                    }
                    onClick={() => syncOfflineMutation.mutate()}
                    type="button"
                  >
                    {syncOfflineMutation.isPending
                      ? "Syncing…"
                      : `Sync receipts${outstandingOfflinePayments.length ? ` (${outstandingOfflinePayments.length})` : ""}`}
                  </button>
                </>
              )}
              {session.user.role === USER_ROLES.ADMIN &&
                outstandingOfflinePayments.some(
                  (payment) => payment.status === "review",
                ) && (
                  <a
                    className="inline-flex min-h-10 items-center rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-900 no-underline hover:bg-amber-100"
                    href="/offline-payment-reviews"
                  >
                    Review conflicts
                  </a>
                )}
            </div>
            {downloadSnapshotMutation.isPending && (
              <p
                className="m-0 text-xs text-slate-500 md:col-span-2"
                role="status"
              >
                Downloading collection data in batches. Keep this page open
                until it finishes.
              </p>
            )}
          </section>
        )}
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
                    disabled={!isOnline}
                    onClick={openManualBill}
                    type="button"
                  >
                    New Amount / Add Bill
                  </button>
                  <button
                    className="rounded-md px-3 py-2 text-left text-[13px] hover:bg-slate-50 disabled:opacity-50"
                    disabled={!isOnline || !["INTERNET", "BOTH"].includes(user.connectionType)}
                    onClick={openRecharge}
                    type="button"
                  >
                    Recharge Internet
                  </button>
                  <button
                    className="rounded-md px-3 py-2 text-left text-[13px] hover:bg-slate-50 disabled:opacity-50"
                    disabled={!isOnline || !user.rechargeDate}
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
              <div className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-3">
                <CustomerInfo icon={CreditCard} label="Customer ID">
                  {user.userNumber ?? "—"}
                </CustomerInfo>
                <CustomerInfo icon={UserRound} label="Name">
                  {user.name}
                </CustomerInfo>
                <CustomerInfo icon={Wifi} label="Internet ID">
                  {user.internetId || "—"}
                </CustomerInfo>
                <CustomerInfo icon={Phone} label="Contact">
                  {[user.cell1, user.cell2].filter(Boolean).join(", ") || "—"}
                </CustomerInfo>
                <CustomerInfo icon={MapPin} label="Address">
                  {user.address || "—"}
                </CustomerInfo>
                <CustomerInfo
                  icon={Wallet}
                  label="Remaining Amount"
                  valueClassName={
                    user.remainingAmount < 0 ? "text-emerald-700" : ""
                  }
                >
                  {currency.format(user.remainingAmount)}
                </CustomerInfo>
                <CustomerInfo icon={CalendarDays} label="Expiry Date">
                  {formatDate(user.rechargeDate)}
                </CustomerInfo>
                <CustomerInfo icon={Wifi} label="Connection">
                  {user.connectionType === "BOTH"
                    ? "Internet + Cable"
                    : getServiceLabel(user.connectionType)}
                </CustomerInfo>
                <CustomerInfo icon={BadgeCheck} label="Status">
                  <StatusBadge status={user.status} />
                </CustomerInfo>
                {creditBalance > 0 && (
                  <>
                    {user.internetCreditBalance > 0 && (
                      <CustomerInfo icon={Wallet} label="Internet credit">
                        {currency.format(user.internetCreditBalance)}
                      </CustomerInfo>
                    )}
                    {user.cableCreditBalance > 0 && (
                      <CustomerInfo icon={Wallet} label="Cable credit">
                        {currency.format(user.cableCreditBalance)}
                      </CustomerInfo>
                    )}
                  </>
                )}
              </div>
            </>
          )}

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
            {lastReceiptId && lastReceiptSynced && isOnline && (
              isNativeApp ? (
                <button
                  className="font-semibold underline"
                  onClick={() =>
                    router.push(
                      `/receipt/${encodeURIComponent(lastReceiptId)}`,
                    )
                  }
                  type="button"
                >
                  Open receipt
                </button>
              ) : (
                <a
                  className="font-semibold underline"
                  href={`/receipt/${encodeURIComponent(lastReceiptId)}`}
                  rel="noreferrer"
                  target="_blank"
                >
                  Open receipt
                </a>
              )
            )}
          </p>
        )}

        {user && (
            <section
              aria-label="Bill history"
              className="overflow-hidden border-t border-slate-200 pt-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-1 pb-3">
                <h2 className="m-0 text-sm font-bold text-slate-900">
                  Bill History
                </h2>
                <p className="m-0 text-sm font-bold text-slate-800">
                  Total balance: {currency.format(outstandingTotal)}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-[920px] divide-y divide-slate-200 text-left">
                  <thead className="bg-slate-50">
                    <tr>
                      {[
                        "Month/Year",
                        "Service",
                        "Bill Type",
                        "Bill Amount",
                        "Paid",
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
                          colSpan={8}
                        >
                          Loading bills…
                        </td>
                      </tr>
                    ) : billHistory.length === 0 ? (
                      <tr>
                        <td
                          className="py-12 text-center text-sm text-slate-500"
                          colSpan={8}
                        >
                          No bill history.
                        </td>
                      </tr>
                    ) : (
                      billHistory.map((bill) => (
                        <tr
                          className="odd:bg-slate-50/70 hover:bg-sky-50/60"
                          key={bill._id}
                        >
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
                          <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700">
                            {currency.format(
                              Math.max(
                                0,
                                Number(bill.netAmount || 0) -
                                  Number(bill.balance || 0),
                              ),
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px] font-semibold text-slate-800">
                            {currency.format(bill.balance)}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge status={bill.status} />
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-2">
                              {bill.balance > 0 && (
                                <button
                                  className="min-h-8 rounded-md border border-sky-200 px-3 text-xs font-semibold text-sky-700 hover:bg-sky-50 disabled:opacity-50"
                                  disabled={transactionTypes.length === 0}
                                  onClick={openPaymentDialog}
                                  type="button"
                                >
                                  Receive
                                </button>
                              )}
                              {isAdmin && bill.balance > 0 && (
                                <button
                                  className="min-h-8 rounded-md border border-red-200 px-3 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                                  disabled={
                                    !isOnline ||
                                    deleteUnpaidBillMutation.isPending
                                  }
                                  onClick={() => softDeleteUnpaidBill(bill)}
                                  type="button"
                                >
                                  {deleteUnpaidBillMutation.isPending
                                    ? "Removing…"
                                    : "Delete"}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {!isCustomer && (
                <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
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
                    className="min-h-10 rounded-lg bg-sky-600 px-4 text-[13px] font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                    disabled={!isOnline}
                    onClick={openManualBill}
                    type="button"
                  >
                    New Amount
                  </button>
                  <button
                    className="min-h-10 rounded-lg bg-sky-600 px-4 text-[13px] font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                    disabled={
                      !isOnline ||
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
                      !isOnline ||
                      !user.rechargeDate ||
                      removeRechargeDateMutation.isPending
                    }
                    onClick={removeRechargeDate}
                    type="button"
                  >
                    Remove Recharge Date
                  </button>
                </div>
              )}
            </section>
          )}
        </section>
        {user && (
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
                <table className="min-w-[1200px] divide-y divide-slate-200 text-left">
                  <thead className="bg-slate-50">
                    <tr>
                      {[
                        "Receipt ID",
                        "Bill Periods",
                        "Services Applied",
                        "Payment Type",
                        "Received Amount",
                        "Received Date",
                        "Status",
                        "Remarks",
                        "Cash Type / Received By",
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
                          colSpan={10}
                        >
                          Loading payment history…
                        </td>
                      </tr>
                    ) : paidHistory.length === 0 ? (
                      <tr>
                        <td
                          className="py-12 text-center text-sm text-slate-500"
                          colSpan={10}
                        >
                          No payment history.
                        </td>
                      </tr>
                    ) : (
                      paidHistory.map((payment) => (
                        <tr className="hover:bg-slate-50" key={payment._id ?? payment.clientPaymentId}>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700">
                            {payment.receiptId ??
                              payment.bill?._id?.slice(-8).toUpperCase() ??
                              "—"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700">
                            {getPaymentPeriodsLabel(payment)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700">
                            {getPaymentServicesLabel(payment)}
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
                            {formatDateTime(payment.receivedAt)}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge status={getPaymentStatus(payment)} />
                          </td>
                          <td className="max-w-[200px] px-4 py-3 text-[13px] text-slate-700">
                            {payment.voidedAt
                              ? `Marked unpaid by ${payment.voidedByName || "Admin"} on ${formatDateTime(payment.voidedAt)}`
                              : payment.remarks || "—"}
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
                          <td className="px-4 py-3">
                            {isAdmin &&
                              payment.recordType !== "CREDIT" &&
                              payment._id &&
                              !payment.voidedAt &&
                              !payment.bill?.deletedAt && (
                                <button
                                  className="min-h-8 whitespace-nowrap rounded-md border border-amber-200 px-3 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                                  disabled={
                                    !isOnline || markUnpaidMutation.isPending
                                  }
                                  onClick={() => markPaymentUnpaid(payment)}
                                  title="Reverse this payment and restore the unpaid balance"
                                  type="button"
                                >
                                  Mark unpaid
                                </button>
                              )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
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
                  const receivedAt = new Date();
                  setReceivedAtLocal(getLocalDateTimeValue(receivedAt));
                  paymentMutation.mutate({
                    receiptWindow: isNativeApp
                      ? null
                      : window.open("", "_blank"),
                    receivedAt: receivedAt.toISOString(),
                  });
                }}
              >
                <section
                  aria-label="Payment allocation preview"
                  className="grid gap-3 rounded-lg border border-slate-200 p-3"
                >
                  <div className="flex flex-wrap justify-between gap-2 text-sm">
                    <span className="font-semibold text-slate-700">
                      Total outstanding
                    </span>
                    <span className="font-bold text-slate-900">
                      {currency.format(outstandingTotal)}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-[560px] w-full text-left">
                      <thead className="bg-slate-50">
                        <tr>
                          {[
                            "Bill period",
                            "Service",
                            "Balance",
                            "Applied",
                            "After payment",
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
                        {paymentAllocationPreview.allocations.map(
                          (allocation) => (
                            <tr key={allocation.billId}>
                              <td className="whitespace-nowrap px-3 py-2 text-[13px]">
                                {months[allocation.bill.month - 1]?.slice(0, 3)}{" "}
                                {allocation.bill.year}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-[13px]">
                                {getServiceLabel(allocation.bill.serviceType)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-[13px]">
                                {currency.format(allocation.bill.balance)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-[13px] font-semibold">
                                {currency.format(allocation.amountApplied)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-[13px]">
                                {currency.format(
                                  Math.max(
                                    0,
                                    Number(allocation.bill.balance) -
                                      allocation.amountApplied,
                                  ),
                                )}
                              </td>
                            </tr>
                          ),
                        )}
                        {paymentAllocationPreview.allocations.length === 0 && (
                          <tr>
                            <td
                              className="px-3 py-4 text-center text-xs text-slate-500"
                              colSpan={5}
                            >
                              Enter an amount to preview its oldest-first
                              allocation.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  {paymentAllocationPreview.creditAdded > 0 && (
                    <p className="m-0 text-xs text-amber-800">
                      Extra credit:{" "}
                      {currency.format(paymentAllocationPreview.creditAdded)}
                    </p>
                  )}
                  <p className="m-0 text-xs text-slate-500">
                    Payment is applied to the oldest outstanding bills first,
                    across Internet and Cable.
                  </p>
                </section>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
                    Receipt ID <span className="text-red-600">*</span>
                    <input
                      className={fieldClasses}
                      inputMode="text"
                      maxLength={32}
                      onChange={(event) =>
                        setReceiptId(event.target.value.toUpperCase())
                      }
                      pattern="([0-9]{1,32}|[0-9A-HJKMNP-TV-Z]{10})"
                      required
                      value={receiptId}
                    />
                  </label>
                  <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
                    Receiving Date &amp; Time (automatic)
                    <input
                      className={fieldClasses}
                      disabled
                      step="1"
                      type="datetime-local"
                      value={receivedAtLocal}
                    />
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
                    {paymentMutation.isPending
                      ? "Saving…"
                      : "Receive"}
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
      {receiptPreview && (
        <div
          className="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-slate-950/60 p-4"
          onClick={() => setReceiptPreview(null)}
        >
          <section
            aria-labelledby="receipt-preview-title"
            aria-modal="true"
            className="my-auto grid w-full max-w-xl gap-4 rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  className="m-0 text-lg font-bold text-slate-900"
                  id="receipt-preview-title"
                >
                  Receipt PNG ready
                </h2>
                <p className="mb-0 mt-1 text-sm text-slate-500">
                  Receipt {receiptPreview.payment.receiptId}
                </p>
              </div>
              <button
                aria-label="Close receipt preview"
                className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
                onClick={() => setReceiptPreview(null)}
                type="button"
              >
                ×
              </button>
            </div>
            <Image
              alt={`Payment receipt ${receiptPreview.payment.receiptId}`}
              className="max-h-[55vh] w-full rounded-lg border border-slate-200 object-contain"
              height={1276}
              unoptimized
              src={receiptPreview.imageDataUrl}
              width={1000}
            />
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                className="min-h-11 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                disabled={Boolean(receiptAction)}
                onClick={downloadReceiptPreview}
                type="button"
              >
                {receiptAction === "download" ? "Saving PNG…" : "Download PNG"}
              </button>
              <button
                className="min-h-11 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                disabled={Boolean(receiptAction)}
                onClick={shareReceiptPreview}
                type="button"
              >
                {receiptAction === "share" ? "Opening share menu…" : "Share PNG"}
              </button>
            </div>
            <p className="m-0 text-xs leading-relaxed text-slate-500">
              Choose WhatsApp in the share menu, then select the recipient.
            </p>
            {receiptActionMessage && (
              <p
                className="m-0 text-sm text-slate-600"
                role="status"
              >
                {receiptActionMessage}
              </p>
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
