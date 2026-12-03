export function generateReceiptId() {
  const date = new Date();

  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = String(date.getFullYear()).slice(-2);

  const randomBytes = new Uint8Array(6);
  crypto.getRandomValues(randomBytes);

  const randomNumber = Array.from(
    randomBytes,
    (byte) => String(byte % 10)
  ).join("");

  return `${day}${month}${year}${randomNumber}`;
}

export function isValidReceiptId(receiptId) {
  return typeof receiptId === "string" && /^\d{12}$/.test(receiptId);
}
