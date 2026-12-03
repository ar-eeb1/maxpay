import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

const currency = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "PKR",
  maximumFractionDigits: 2,
});

function getReceiptValue(payment, key, fallbackKey) {
  return payment[key] ?? payment[fallbackKey] ?? "—";
}

export function getReceiptBalance(payment) {
  const savedBalance =
    payment.balanceAfter ?? payment.serverPayment?.balanceAfter;
  if (savedBalance != null && Number.isFinite(Number(savedBalance))) {
    return Math.max(0, Number(savedBalance));
  }

  const expectedBalance = Number(payment.expectedBalance);
  if (
    payment.expectedBalance != null &&
    Number.isFinite(expectedBalance) &&
    Number.isFinite(Number(payment.amountReceived))
  ) {
    return Math.max(
      0,
      expectedBalance -
        Math.min(expectedBalance, Number(payment.amountReceived)),
    );
  }

  const bill = payment.bill;
  const netAmount = Number(bill?.netAmount);
  if (!bill || !Number.isFinite(netAmount)) return null;

  return Math.max(
    0,
    netAmount -
      Number(bill.amountReceived || 0) -
      Number(bill.creditApplied || 0),
  );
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

async function blobToBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

function getReceiptFileName(receiptId) {
  const safeReceiptId = String(receiptId ?? "receipt")
    .replace(/[^a-z0-9]/gi, "")
    .toUpperCase();
  return `MaxPay-receipt-${safeReceiptId || "receipt"}.png`;
}

export async function createReceiptPng(payment) {
  const billMonth = getReceiptValue(payment, "billMonth", "month");
  const billYear = getReceiptValue(payment, "billYear", "year");
  const allocationBills = (payment.allocations ?? [])
    .map((allocation) => allocation.bill ?? allocation)
    .filter((bill) => bill.serviceType || bill.month || bill.billMonth);
  const allocationServices = [
    ...new Set(
      allocationBills.map((bill) =>
        bill.serviceType === "CABLE" ? "Cable" : "Internet",
      ),
    ),
  ];
  const allocationPeriods = [
    ...new Set(
      allocationBills.map((bill) => {
        const month = bill.month ?? bill.billMonth;
        const year = bill.year ?? bill.billYear;
        return Number.isInteger(Number(month)) && Number.isInteger(Number(year))
          ? `${new Intl.DateTimeFormat(undefined, {
              month: "short",
              timeZone: "UTC",
            }).format(new Date(Date.UTC(Number(year), Number(month) - 1, 1)))} ${year}`
          : "";
      }),
    ),
  ].filter(Boolean);
  const serviceType =
    allocationServices.join(" + ") ||
    (payment.serviceType ?? payment.bill?.serviceType);
  const customerName = payment.customerName ?? payment.customer?.name;
  const customerNumber =
    payment.customerNumber ?? payment.customer?.userNumber;
  const internetId = payment.customerInternetId ?? payment.customer?.internetId;
  const transactionType =
    payment.transactionTypeTitle ?? payment.transactionTypeName;
  const receivedDate =
    payment.receivedAt ?? payment.receivedDate ?? payment.createdAt;
  const remainingBalance = getReceiptBalance(payment);
  const rows = [
    ["Customer", customerName],
    ["Customer ID", customerNumber],
    ["Internet ID", internetId],
    ["Service", serviceType === "CABLE" ? "Cable" : "Internet"],
    [
      "Bill period",
      allocationPeriods.length > 0
        ? allocationPeriods.join(", ")
        : Number.isInteger(Number(billMonth)) &&
            Number.isInteger(Number(billYear))
        ? `${new Intl.DateTimeFormat(undefined, {
            month: "long",
            timeZone: "UTC",
          }).format(new Date(Date.UTC(Number(billYear), Number(billMonth) - 1, 1)))} ${billYear}`
        : "—",
    ],
    ["Cash type", transactionType],
    ["Received on", formatReceiptDate(receivedDate)],
    [
      "Balance remaining",
      remainingBalance === null ? "—" : currency.format(remainingBalance),
    ],
    ["Received by", payment.receivedByName],
  ];
  if (payment.voidedAt) {
    rows.unshift(["Payment status", "VOIDED - MARKED UNPAID"]);
  }
  const rowHeight = 82;
  const canvas = document.createElement("canvas");
  canvas.width = 1000;
  canvas.height = 620 + rows.length * rowHeight;

  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to create the receipt image.");

  context.fillStyle = "#f1f5f9";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#ffffff";
  context.fillRect(42, 42, 916, canvas.height - 84);

  context.fillStyle = "#0284c7";
  context.font = "800 24px Arial, sans-serif";
  context.fillText("MAXPAY", 92, 112);
  context.fillStyle = "#0f172a";
  context.font = "700 40px Arial, sans-serif";
  context.fillText("Payment Receipt", 92, 166);

  context.fillStyle = "#64748b";
  context.font = "16px Arial, sans-serif";
  context.textAlign = "right";
  context.fillText("RECEIPT ID", 908, 106);
  context.fillStyle = "#0f172a";
  context.font = "700 22px Arial, sans-serif";
  context.fillText(String(payment.receiptId ?? "—"), 908, 140);
  context.textAlign = "left";

  let rowTop = 218;
  for (const [label, rawValue] of rows) {
    const value = rawValue == null || rawValue === "" ? "—" : String(rawValue);
    context.fillStyle = "#64748b";
    context.font = "600 14px Arial, sans-serif";
    context.fillText(label.toUpperCase(), 92, rowTop + 20);
    context.fillStyle = "#0f172a";
    context.font = "600 22px Arial, sans-serif";
    context.fillText(value, 92, rowTop + 54, 816);
    context.strokeStyle = "#e2e8f0";
    context.beginPath();
    context.moveTo(92, rowTop + rowHeight);
    context.lineTo(908, rowTop + rowHeight);
    context.stroke();
    rowTop += rowHeight;
  }

  const amountTop = rowTop + 28;
  context.fillStyle = "#f0f9ff";
  context.fillRect(80, amountTop, 840, 112);
  context.fillStyle = "#0369a1";
  context.font = "700 15px Arial, sans-serif";
  context.fillText("AMOUNT RECEIVED", 112, amountTop + 38);
  context.fillStyle = "#0c4a6e";
  context.font = "700 38px Arial, sans-serif";
  context.fillText(
    currency.format(Number(payment.amountReceived) || 0),
    112,
    amountTop + 84,
  );

  context.fillStyle = "#64748b";
  context.font = "16px Arial, sans-serif";
  context.textAlign = "center";
  context.fillText("Thank you for your payment.", 500, amountTop + 164);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Unable to create the receipt PNG."));
        return;
      }
      resolve(blob);
    }, "image/png");
  });
}

export function receiptDataUrlToBlob(dataUrl) {
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) throw new Error("The receipt image is not a valid PNG.");

  const binary = atob(match[1]);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: "image/png" });
}

export async function downloadReceiptPng(blob, receiptId) {
  const fileName = getReceiptFileName(receiptId);
  if (Capacitor.isNativePlatform()) {
    const permissions = await Filesystem.checkPermissions();
    const granted =
      permissions.publicStorage === "granted"
        ? permissions
        : await Filesystem.requestPermissions();
    if (granted.publicStorage !== "granted") {
      throw new Error("Storage permission is required to save the receipt PNG.");
    }

    await Filesystem.writeFile({
      path: `MaxPay/${fileName}`,
      data: await blobToBase64(blob),
      directory: Directory.Documents,
      recursive: true,
    });
    return "Documents/MaxPay";
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return null;
}

export async function shareReceiptPng(blob, payment) {
  const fileName = getReceiptFileName(payment.receiptId);
  const customerName = payment.customerName ?? payment.customer?.name;
  const text = `MaxPay payment receipt ${payment.receiptId ?? ""}${
    customerName ? ` for ${customerName}` : ""
  }`;

  if (Capacitor.isNativePlatform()) {
    const { uri } = await Filesystem.writeFile({
      path: `${fileName.replace(/\.png$/, "")}-${Date.now()}.png`,
      data: await blobToBase64(blob),
      directory: Directory.Cache,
    });
    await Share.share({
      title: "MaxPay payment receipt",
      text,
      files: [uri],
      dialogTitle: "Share receipt PNG",
    });
    return true;
  }

  const file = new File([blob], fileName, { type: "image/png" });
  if (
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  ) {
    await navigator.share({
      title: "MaxPay payment receipt",
      text,
      files: [file],
    });
    return true;
  }
  return false;
}
