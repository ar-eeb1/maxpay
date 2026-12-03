"use client";

import EntityPage from "@/components/EntityPage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

const currency = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "PKR",
  maximumFractionDigits: 2,
});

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

function billPeriod(bill) {
  if (!bill) return "Bill unavailable";
  return new Date(Date.UTC(bill.year, bill.month - 1, 1)).toLocaleDateString(
    undefined,
    { month: "long", year: "numeric", timeZone: "UTC" },
  );
}

export default function OfflinePaymentReviewsPage() {
  const queryClient = useQueryClient();
  const [receiptIds, setReceiptIds] = useState({});
  const [notice, setNotice] = useState("");
  const reviewsQuery = useQuery({
    queryKey: ["offline-payment-reviews"],
    queryFn: () => requestJson("/api/offline-payment-reviews"),
  });
  const resolveMutation = useMutation({
    mutationFn: ({ review, resolution }) =>
      requestJson("/api/offline-payment-reviews", {
        method: "PATCH",
        body: JSON.stringify({
          reviewId: review._id,
          resolution,
          receiptId: receiptIds[review._id] || review.receiptId,
        }),
      }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({
        queryKey: ["offline-payment-reviews"],
      });
      setNotice(
        `Offline receipt ${result.receiptId} resolved. Applied ${currency.format(result.amountApplied)} to the bill and recorded ${currency.format(result.creditAdded)} as customer credit.`,
      );
    },
  });
  const reviews = reviewsQuery.data ?? [];
  const total = reviews.reduce(
    (sum, review) => sum + Number(review.amountReceived || 0),
    0,
  );

  return (
    <EntityPage pageId="offlinePaymentReviews">
      <div className="grid gap-4">
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <div>
            <h2 className="m-0 text-sm font-bold text-amber-950">
              Offline payments need review
            </h2>
            <p className="mb-0 mt-1 text-xs leading-relaxed text-amber-900">
              A bill balance or transaction type changed before the officer’s
              device synchronized. These payments are not in the ledger yet.
            </p>
          </div>
          <div className="rounded-lg bg-white/80 px-3 py-2 text-right">
            <p className="m-0 text-[10px] font-semibold uppercase text-amber-800">
              Open receipts
            </p>
            <p className="mb-0 mt-0.5 text-lg font-bold text-amber-950">
              {reviews.length}
            </p>
          </div>
        </section>

        {notice && (
          <p
            className="m-0 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
            role="status"
          >
            {notice}
          </p>
        )}
        {reviewsQuery.error && (
          <p
            className="m-0 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            role="alert"
          >
            {reviewsQuery.error.message}
          </p>
        )}
        {resolveMutation.error && (
          <p
            className="m-0 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            role="alert"
          >
            {resolveMutation.error.message}
          </p>
        )}
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>{reviews.length} open receipt(s)</span>
          <span>Total pending: {currency.format(total)}</span>
        </div>

        {reviewsQuery.isLoading ? (
          <p className="m-0 text-sm text-slate-500">Loading offline receipts…</p>
        ) : reviews.length === 0 ? (
          <section className="grid min-h-44 place-items-center rounded-xl border border-dashed border-slate-300 bg-white p-5 text-center">
            <div>
              <p className="m-0 text-sm font-semibold text-slate-800">
                No offline payments need review
              </p>
              <p className="mb-0 mt-1 text-xs text-slate-500">
                Payments that sync against unchanged bills are posted
                automatically.
              </p>
            </div>
          </section>
        ) : (
          <div className="grid gap-3">
            {reviews.map((review) => {
              const balance = Number(review.actualBalance || 0);
              const isPending = resolveMutation.isPending;
              return (
                <article
                  className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-5"
                  key={review._id}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="m-0 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Receipt {review.receiptId}
                      </p>
                      <h3 className="mb-0 mt-1 text-base font-bold text-slate-900">
                        {review.customer?.name ?? "Customer unavailable"}
                      </h3>
                      <p className="mb-0 mt-1 text-xs text-slate-500">
                        Customer ID {review.customer?.userNumber ?? "—"} ·{" "}
                        {review.customer?.internetId ?? "—"} ·{" "}
                        {review.customer?.cell1 ?? "No phone"}
                      </p>
                    </div>
                    <p className="m-0 rounded-lg bg-emerald-50 px-3 py-2 text-base font-bold text-emerald-800">
                      {currency.format(review.amountReceived)}
                    </p>
                  </div>

                  <div className="grid gap-3 rounded-lg bg-slate-50 p-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                    <ReviewField
                      label={review.allocationMode ? "Oldest bill period" : "Bill period"}
                      value={billPeriod(review.bill)}
                    />
                    <ReviewField
                      label="Service"
                      value={
                        review.allocationMode
                          ? "All services"
                          : review.serviceType === "CABLE"
                            ? "Cable"
                            : "Internet"
                      }
                    />
                    <ReviewField
                      label={
                        review.allocationMode
                          ? "Expected total balance"
                          : "Expected balance"
                      }
                      value={currency.format(review.expectedBalance)}
                    />
                    <ReviewField
                      label={
                        review.allocationMode
                          ? "Current total balance"
                          : "Current balance"
                      }
                      value={currency.format(balance)}
                    />
                    <ReviewField
                      label="Collected by"
                      value={review.receivedByName || "—"}
                    />
                    <ReviewField
                      label="Cash type"
                      value={review.transactionTypeTitle || review.transactionTypeName}
                    />
                    <ReviewField
                      label="Collected at"
                      value={new Date(review.receivedAt).toLocaleString()}
                    />
                    <ReviewField label="Remarks" value={review.remarks || "—"} />
                  </div>

                  <p className="m-0 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-950">
                    {review.reviewReason}
                  </p>

                  <label className="grid max-w-sm gap-1.5 text-xs font-semibold text-slate-700">
                    Receipt ID
                    <input
                      className="min-h-10 rounded-lg border border-slate-200 px-3 text-sm font-normal outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100"
                      inputMode="text"
                      maxLength={32}
                      onChange={(event) =>
                        setReceiptIds((current) => ({
                          ...current,
                          [review._id]: event.target.value.toUpperCase(),
                        }))
                      }
                      pattern="([0-9]{1,32}|[0-9A-HJKMNP-TV-Z]{10})"
                      value={receiptIds[review._id] ?? review.receiptId}
                    />
                  </label>

                  <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                    <button
                      className="min-h-10 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      disabled={isPending}
                      onClick={() =>
                        resolveMutation.mutate({
                          review,
                          resolution: "CREDITED_TO_ACCOUNT",
                        })
                      }
                      type="button"
                    >
                      Credit full amount
                    </button>
                    <button
                      className="min-h-10 rounded-lg bg-sky-600 px-4 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                      disabled={
                        isPending ||
                        !review.bill ||
                        (!review.allocationMode && review.bill.deletedAt)
                      }
                      onClick={() =>
                        resolveMutation.mutate({
                          review,
                          resolution: "APPLIED_TO_BILL",
                        })
                      }
                      type="button"
                    >
                      {review.allocationMode
                        ? "Apply oldest-first"
                        : "Apply to bill"}
                      {balance > 0
                        ? ` · ${currency.format(Math.min(balance, review.amountReceived))}`
                        : " · no balance"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </EntityPage>
  );
}

function ReviewField({ label, value }) {
  return (
    <div>
      <p className="m-0 text-[10px] font-medium uppercase text-slate-500">
        {label}
      </p>
      <p className="mb-0 mt-1 break-words text-xs font-semibold text-slate-800">
        {value}
      </p>
    </div>
  );
}
