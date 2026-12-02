const RECEIPT_ID_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function generateReceiptId() {
  const randomBytes = new Uint8Array(10);
  crypto.getRandomValues(randomBytes);

  return Array.from(randomBytes, (byte) => RECEIPT_ID_ALPHABET[byte & 31]).join(
    "",
  );
}

export function isValidReceiptId(receiptId) {
  return (
    typeof receiptId === "string" &&
    (/^\d{1,32}$/.test(receiptId) || /^[0-9A-HJKMNP-TV-Z]{10}$/.test(receiptId))
  );
}
