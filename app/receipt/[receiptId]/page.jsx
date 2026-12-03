"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import {
  createReceiptPng,
  downloadReceiptPng,
  getReceiptBalance,
  shareReceiptPng,
} from "@/lib/receiptImage";

const currency = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "PKR",
  maximumFractionDigits: 2,
});

async function loadReceipt(receiptId) {
  const response = await fetch(`/api/receipts/${encodeURIComponent(receiptId)}`);
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error || "Unable to load the receipt.");
  }
  return result.data;
}

function formatReceiptDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

function getPaymentAllocations(payment) {
  if (payment?.allocations?.length) {
    return payment.allocations.filter((allocation) => allocation.bill);
  }
  return payment?.bill
    ? [{ bill: payment.bill, amountApplied: payment.amountApplied }]
    : [];
}

function getBillPeriod(bill) {
  if (!bill) return "—";
  return new Date(
    Date.UTC(bill.year, bill.month - 1, 1),
  ).toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default function ReceiptPage() {
  const { receiptId } = useParams();
  const router = useRouter();
  const [recipient, setRecipient] = useState(null);
  const [shareMessage, setShareMessage] = useState("");
  const [isSharing, setIsSharing] = useState(false);
  const receiptQuery = useQuery({
    queryKey: ["receipt", receiptId],
    queryFn: () => loadReceipt(receiptId),
    enabled: typeof receiptId === "string",
  });
  const payment = receiptQuery.data;
  const customer = payment?.customer;
  const bill = payment?.bill;
  const allocations = getPaymentAllocations(payment);
  const allocationServices = [
    ...new Set(
      allocations.map((allocation) =>
        allocation.bill.serviceType === "CABLE" ? "Cable" : "Internet",
      ),
    ),
  ];
  const allocationPeriods = [
    ...new Set(allocations.map((allocation) => getBillPeriod(allocation.bill))),
  ];
  const remainingBalance = payment ? getReceiptBalance(payment) : null;
  const phone = recipient ?? customer?.cell1 ?? "";
  const whatsappNumber = phone.replace(/\D/g, "");
  const message = payment
    ? [
        "MaxPay payment receipt",
        `Receipt: ${payment.receiptId}`,
        `Customer: ${customer.name} (ID ${customer.userNumber ?? "—"})`,
        `Service: ${allocationServices.join(" + ") || (bill.serviceType === "CABLE" ? "Cable" : "Internet")}`,
        `Bill: ${allocationPeriods.join(", ") || getBillPeriod(bill)}`,
        ...allocations.map(
          (allocation) =>
            `Applied: ${getBillPeriod(allocation.bill)} ${allocation.bill.serviceType === "CABLE" ? "Cable" : "Internet"} ${currency.format(allocation.amountApplied)}`,
        ),
        `Cash type: ${payment.transactionTypeTitle || payment.transactionTypeName}`,
        `Amount received: ${currency.format(payment.amountReceived)}`,
        `Balance remaining: ${remainingBalance === null ? "—" : currency.format(remainingBalance)}`,
        ...(payment.voidedAt ? ["Status: VOIDED - MARKED UNPAID"] : []),
        `Received on: ${formatReceiptDate(payment.receivedAt)}`,
      ].join("\n")
    : "";
  const whatsappUrl =
    whatsappNumber && message
      ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`
      : "";

  async function downloadPng() {
    try {
      const image = await createReceiptPng(payment);
      const location = await downloadReceiptPng(image, payment.receiptId);
      setShareMessage(
        location ? `Receipt PNG saved to ${location}.` : "Receipt PNG downloaded.",
      );
    } catch (error) {
      setShareMessage(error.message || "Unable to generate the receipt PNG.");
    }
  }

  async function sharePng() {
    setIsSharing(true);
    setShareMessage("");
    try {
      const image = await createReceiptPng(payment);
      const shared = await shareReceiptPng(image, payment);
      if (shared) {
        setShareMessage("Choose WhatsApp or another app in the share menu.");
      } else {
        const location = await downloadReceiptPng(image, payment.receiptId);
        setShareMessage(
          location
            ? `Receipt PNG saved to ${location}.`
            : "Receipt PNG downloaded. Attach it in WhatsApp to send the image.",
        );
      }
    } catch (error) {
      setShareMessage(error.message || "Unable to share the receipt PNG.");
    } finally {
      setIsSharing(false);
    }
  }

  if (receiptQuery.isLoading) {
    return <main className="p-6 text-sm text-slate-500">Loading receipt…</main>;
  }
  if (receiptQuery.error) {
    return (
      <main className="mx-auto mt-10 max-w-xl rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
        {receiptQuery.error.message}
      </main>
    );
  }

  return (
    <main className="mx-auto grid max-w-3xl gap-5 p-4 py-8 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <button
          className="min-h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          onClick={() => {
            if (window.history.length > 1) {
              router.back();
            } else {
              router.replace("/users-collections");
            }
          }}
          type="button"
        >
          Back
        </button>
        <div className="flex flex-wrap justify-end gap-2">
        <button
          className="min-h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          onClick={() => window.print()}
          type="button"
        >
          Print receipt
        </button>
        <button
          className="min-h-10 rounded-lg border border-sky-200 bg-sky-50 px-4 text-sm font-semibold text-sky-700 hover:bg-sky-100"
          disabled={Boolean(payment.voidedAt)}
          onClick={downloadPng}
          type="button"
        >
          {payment.voidedAt ? "PNG unavailable" : "Download PNG"}
        </button>
        <button
          className="min-h-10 rounded-lg bg-sky-600 px-4 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
          disabled={isSharing || Boolean(payment.voidedAt)}
          onClick={sharePng}
          type="button"
        >
          {isSharing ? "Preparing PNG…" : "Share PNG"}
        </button>
        </div>
      </div>

      <article className="grid gap-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm print:border-0 print:p-0 print:shadow-none sm:p-9">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-dashed border-slate-300 pb-5">
          <div>
            <p className="m-0 text-xs font-bold uppercase tracking-[0.16em] text-sky-700">
              MaxPay
            </p>
            <h1 className="mb-0 mt-2 text-2xl font-bold text-slate-900">
              {payment.voidedAt ? "Payment Receipt (Voided)" : "Payment Receipt"}
            </h1>
          </div>
          <div className="text-right">
            <p className="m-0 text-xs text-slate-500">Receipt ID</p>
            <p className="mb-0 mt-1 text-lg font-bold text-slate-900">
              {payment.receiptId}
            </p>
          </div>
        </header>

        {payment.voidedAt && (
          <p
            className="m-0 rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800"
            role="status"
          >
            This payment was marked unpaid by {payment.voidedByName || "Admin"}{" "}
            on {formatReceiptDate(payment.voidedAt)}. This receipt is no longer
            valid as proof of payment.
          </p>
        )}

        <section className="grid gap-3 text-sm sm:grid-cols-2">
          <ReceiptField label="Customer" value={customer.name} />
          <ReceiptField
            label="Customer ID"
            value={customer.userNumber ?? "—"}
          />
          <ReceiptField label="Internet ID" value={customer.internetId} />
          <ReceiptField
            label="Contact"
            value={[customer.cell1, customer.cell2].filter(Boolean).join(" / ") || "—"}
          />
          <ReceiptField label="Address" value={customer.address || "—"} />
          <ReceiptField
            label="Service"
            value={
              allocationServices.join(" + ") ||
              (bill.serviceType === "CABLE" ? "Cable" : "Internet")
            }
          />
          <ReceiptField
            label="Bill period"
            value={allocationPeriods.join(", ") || getBillPeriod(bill)}
          />
          <ReceiptField label="Received date & time" value={formatReceiptDate(payment.receivedAt)} />
          <ReceiptField label="Cash type" value={`${payment.transactionTypeTitle || payment.transactionTypeName} · ${payment.transactionChannel}`} />
          <ReceiptField label="Received by" value={payment.receivedByName || "—"} />
        </section>

        {allocations.length > 1 && (
          <section className="grid gap-2">
            <h2 className="m-0 text-sm font-bold text-slate-800">
              Applied to bills
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[400px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                    <th className="px-2 py-2 font-semibold">Bill period</th>
                    <th className="px-2 py-2 font-semibold">Service</th>
                    <th className="px-2 py-2 text-right font-semibold">
                      Amount applied
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {allocations.map((allocation) => (
                    <tr
                      className="border-b border-slate-100"
                      key={allocation.bill._id}
                    >
                      <td className="px-2 py-2">
                        {getBillPeriod(allocation.bill)}
                      </td>
                      <td className="px-2 py-2">
                        {allocation.bill.serviceType === "CABLE"
                          ? "Cable"
                          : "Internet"}
                      </td>
                      <td className="px-2 py-2 text-right font-semibold">
                        {currency.format(allocation.amountApplied)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section className="grid gap-3 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <ReceiptField
            label="Amount received"
            value={currency.format(payment.amountReceived)}
            strong
          />
          <ReceiptField
            label={allocations.length > 1 ? "Applied to bills" : "Applied to bill"}
            value={currency.format(payment.amountApplied)}
          />
          <ReceiptField
            label="Added as credit"
            value={currency.format(payment.creditAdded || 0)}
          />
          <ReceiptField
            label="Balance remaining"
            value={
              remainingBalance === null
                ? "—"
                : currency.format(remainingBalance)
            }
            strong
          />
        </section>

        {payment.remarks && (
          <ReceiptField label="Remarks" value={payment.remarks} />
        )}
        <footer className="border-t border-dashed border-slate-300 pt-4 text-center text-xs text-slate-500">
          Thank you for your payment.
        </footer>
      </article>

      <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 print:hidden sm:grid-cols-[1fr_auto] sm:items-end">
        <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
          WhatsApp recipient
          <input
            autoComplete="tel"
            className="min-h-10 rounded-md border border-slate-200 px-3 text-sm font-normal outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100"
            onChange={(event) => setRecipient(event.target.value)}
            placeholder="Enter phone number"
            type="tel"
            value={phone}
          />
        </label>
        <button
          className="min-h-10 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          disabled={isSharing}
          onClick={sharePng}
          type="button"
        >
          Share PNG
        </button>
        {whatsappUrl && (
          <a
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-emerald-200 bg-white px-4 text-sm font-semibold text-emerald-700 hover:bg-emerald-50"
            href={whatsappUrl}
            rel="noreferrer"
            target="_blank"
          >
            Open WhatsApp
          </a>
        )}
        <p className="m-0 text-xs leading-relaxed text-slate-500 sm:col-span-2">
          Share PNG opens the device share menu; choose WhatsApp and the
          recipient to send the image. Open WhatsApp only prepares receipt
          text; it does not attach the PNG.
        </p>
        {shareMessage && (
          <p
            className="m-0 text-xs leading-relaxed text-slate-600 sm:col-span-2"
            role="status"
          >
            {shareMessage}
          </p>
        )}
      </section>
    </main>
  );
}

function ReceiptField({ label, value, strong = false }) {
  return (
    <div>
      <p className="m-0 text-[11px] font-medium uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p
        className={`mb-0 mt-1 break-words text-slate-900 ${
          strong ? "text-base font-bold" : "text-sm font-medium"
        }`}
      >
        {value}
      </p>
    </div>
  );
}
