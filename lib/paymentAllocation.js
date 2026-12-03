function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function getBillOutstandingBalance(bill) {
  const savedBalance = Number(bill.balance);
  if (Number.isFinite(savedBalance)) return Math.max(0, roundMoney(savedBalance));

  return Math.max(
    0,
    roundMoney(
      Number(bill.netAmount || 0) -
        Number(bill.amountReceived || 0) -
        Number(bill.creditApplied || 0),
    ),
  );
}

export function sortBillsOldestFirst(bills) {
  return [...bills].sort((left, right) => {
    const periodOrder =
      Number(left.year) - Number(right.year) ||
      Number(left.month) - Number(right.month);
    if (periodOrder) return periodOrder;

    const createdOrder =
      new Date(left.createdAt || 0).getTime() -
      new Date(right.createdAt || 0).getTime();
    if (createdOrder) return createdOrder;

    const serviceOrder =
      (left.serviceType === "INTERNET" ? 0 : 1) -
      (right.serviceType === "INTERNET" ? 0 : 1);
    if (serviceOrder) return serviceOrder;

    return String(left.paymentType || "").localeCompare(
      String(right.paymentType || ""),
    );
  });
}

export function allocateAmountAcrossBills(bills, amount) {
  let unallocated = Math.max(0, roundMoney(Number(amount) || 0));
  const allocations = [];

  for (const bill of sortBillsOldestFirst(bills)) {
    const balance = getBillOutstandingBalance(bill);
    if (balance <= 0 || unallocated <= 0) continue;

    const amountApplied = roundMoney(Math.min(balance, unallocated));
    allocations.push({
      bill,
      billId: String(bill._id ?? ""),
      amountApplied,
    });
    unallocated = roundMoney(unallocated - amountApplied);
  }

  const amountApplied = roundMoney(
    allocations.reduce((total, allocation) => total + allocation.amountApplied, 0),
  );
  return {
    allocations,
    amountApplied,
    creditAdded: unallocated,
  };
}
