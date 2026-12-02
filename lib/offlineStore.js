const DATABASE_VERSION = 1;
const STORE_NAMES = {
  customers: "customers",
  bills: "bills",
  transactionTypes: "transactionTypes",
  payments: "payments",
  metadata: "metadata",
};

function getDatabaseName(accountId) {
  const safeAccountId = String(accountId ?? "").replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeAccountId) throw new Error("An authenticated account is required.");
  return `maxpay-offline-${safeAccountId}`;
}

function openDatabase(accountId) {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("Offline storage is not available in this browser."));
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(getDatabaseName(accountId), DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAMES.customers)) {
        database.createObjectStore(STORE_NAMES.customers, { keyPath: "_id" });
      }
      if (!database.objectStoreNames.contains(STORE_NAMES.bills)) {
        const store = database.createObjectStore(STORE_NAMES.bills, {
          keyPath: "_id",
        });
        store.createIndex("customer", "customer", { unique: false });
      }
      if (!database.objectStoreNames.contains(STORE_NAMES.transactionTypes)) {
        database.createObjectStore(STORE_NAMES.transactionTypes, {
          keyPath: "_id",
        });
      }
      if (!database.objectStoreNames.contains(STORE_NAMES.payments)) {
        database.createObjectStore(STORE_NAMES.payments, {
          keyPath: "clientPaymentId",
        });
      }
      if (!database.objectStoreNames.contains(STORE_NAMES.metadata)) {
        database.createObjectStore(STORE_NAMES.metadata, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(new Error("Offline storage is busy in another app window."));
  });
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore(accountId, storeNames, mode, operation) {
  const database = await openDatabase(accountId);
  try {
    const transaction = database.transaction(storeNames, mode);
    const completion = new Promise((resolve, reject) => {
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
      try {
        const result = await operation(transaction);
        await completion;
        return result;
      } catch (error) {
        try {
          transaction.abort();
        } catch {
          // The transaction may already have completed or aborted.
        }
        await completion.catch(() => {});
        throw error;
      }
  } finally {
    database.close();
  }
}

export async function saveSnapshotPage(accountId, snapshot, replace = false) {
  const stores = [
    STORE_NAMES.customers,
    STORE_NAMES.bills,
    STORE_NAMES.transactionTypes,
    STORE_NAMES.metadata,
  ];
  await withStore(accountId, stores, "readwrite", (transaction) => {
    const customers = transaction.objectStore(STORE_NAMES.customers);
    const bills = transaction.objectStore(STORE_NAMES.bills);
    const transactionTypes = transaction.objectStore(
      STORE_NAMES.transactionTypes,
    );
    if (replace) {
      customers.clear();
      bills.clear();
      transactionTypes.clear();
    }
    for (const customer of snapshot.customers) customers.put(customer);
    for (const bill of snapshot.bills) bills.put(bill);
    for (const type of snapshot.transactionTypes) transactionTypes.put(type);
    transaction.objectStore(STORE_NAMES.metadata).put({
      key: "lastSnapshotAt",
      value: snapshot.syncedAt,
    });
  });
}

export async function saveCachedCustomers(accountId, customers) {
  await withStore(
    accountId,
    [STORE_NAMES.customers],
    "readwrite",
    (transaction) => {
      const store = transaction.objectStore(STORE_NAMES.customers);
      for (const customer of customers) store.put(customer);
    },
  );
}

export async function saveCachedTransactionTypes(accountId, transactionTypes) {
  await withStore(
    accountId,
    [STORE_NAMES.transactionTypes],
    "readwrite",
    (transaction) => {
      const store = transaction.objectStore(STORE_NAMES.transactionTypes);
      for (const type of transactionTypes) store.put(type);
    },
  );
}

export async function saveCachedCustomer(accountId, customerData) {
  const stores = [
    STORE_NAMES.customers,
    STORE_NAMES.bills,
    STORE_NAMES.transactionTypes,
  ];
  await withStore(accountId, stores, "readwrite", (transaction) => {
    transaction
      .objectStore(STORE_NAMES.customers)
      .put(customerData.user);
    const bills = transaction.objectStore(STORE_NAMES.bills);
    const request = bills
      .index("customer")
      .getAllKeys(IDBKeyRange.only(customerData.user._id));
    request.onsuccess = () => {
      for (const key of request.result) bills.delete(key);
      for (const bill of customerData.bills) bills.put(bill);
    };
    for (const type of customerData.transactionTypes ?? []) {
      transaction.objectStore(STORE_NAMES.transactionTypes).put(type);
    }
  });
}

export async function searchCachedCustomers(accountId, search) {
  return withStore(
    accountId,
    [STORE_NAMES.customers],
    "readonly",
    async (transaction) => {
      const customers = await requestResult(
        transaction.objectStore(STORE_NAMES.customers).getAll(),
      );
      const normalized = search.trim().toLocaleLowerCase();
      return customers
        .filter((customer) =>
          [
            customer.name,
            customer.internetId,
            customer.address,
            customer.userNumber,
          ].some((value) =>
            String(value ?? "").toLocaleLowerCase().includes(normalized),
          ),
        )
        .sort((left, right) => (left.userNumber ?? 0) - (right.userNumber ?? 0))
        .slice(0, 30);
    },
  );
}

export async function getCachedCustomerData(accountId, customerId) {
  const stores = [STORE_NAMES.customers, STORE_NAMES.bills, STORE_NAMES.payments];
  return withStore(accountId, stores, "readonly", async (transaction) => {
    const customer = await requestResult(
      transaction.objectStore(STORE_NAMES.customers).get(customerId),
    );
    if (!customer) return null;

    const bills = await requestResult(
      transaction
        .objectStore(STORE_NAMES.bills)
        .index("customer")
        .getAll(customerId),
    );
    const queuedPayments = await requestResult(
      transaction.objectStore(STORE_NAMES.payments).getAll(),
    );
    const customerPayments = queuedPayments
      .filter(
        (payment) =>
          payment.customerId === customerId &&
          ["queued", "syncing", "review", "error"].includes(payment.status),
      )
      .map((payment) => ({
        ...payment,
        recordType: "OFFLINE_QUEUED",
        serviceType: payment.serviceType,
        paymentType: payment.paymentType,
        amountReceived: payment.amountReceived,
        receivedAt: payment.receivedAt,
        receivedByName: payment.receivedByName,
        remarks: payment.remarks || "Saved on this device; waiting to sync",
      }));

    const pendingByBill = new Map();
    for (const payment of customerPayments) {
      const current = pendingByBill.get(payment.billId) ?? 0;
      pendingByBill.set(payment.billId, current + payment.amountReceived);
    }
    const updatedBills = bills.map((bill) => {
      const pending = pendingByBill.get(bill._id) ?? 0;
      return {
        ...bill,
        balance: Math.max(0, Number(bill.balance) - pending),
      };
    });

    return {
      user: {
        ...customer,
        remainingAmount: updatedBills.reduce(
          (total, bill) => total + Math.max(0, bill.balance),
          0,
        ),
      },
      bills: updatedBills,
      payments: customerPayments,
    };
  });
}

export async function getCachedTransactionTypes(accountId) {
  return withStore(
    accountId,
    [STORE_NAMES.transactionTypes],
    "readonly",
    (transaction) =>
      requestResult(
        transaction.objectStore(STORE_NAMES.transactionTypes).getAll(),
      ),
  );
}

export async function getOfflineMetadata(accountId, key) {
  return withStore(accountId, [STORE_NAMES.metadata], "readonly", async (tx) => {
    const record = await requestResult(
      tx.objectStore(STORE_NAMES.metadata).get(key),
    );
    return record?.value ?? null;
  });
}

export async function createOfflinePayment(accountId, payment) {
  return withStore(
    accountId,
    [STORE_NAMES.payments, STORE_NAMES.metadata],
    "readwrite",
    async (transaction) => {
      const metadata = transaction.objectStore(STORE_NAMES.metadata);
      let deviceId = await requestResult(metadata.get("deviceId"));
      if (!deviceId?.value) {
        const values = new Uint32Array(2);
        crypto.getRandomValues(values);
        deviceId = {
          key: "deviceId",
          value: `${String(values[0] % 100000).padStart(5, "0")}${String(
            values[1] % 100000,
          ).padStart(5, "0")}`,
        };
        metadata.put(deviceId);
      }

      const counterRecord = await requestResult(metadata.get("paymentCounter"));
      const counter = Number(counterRecord?.value ?? 0) + 1;
      metadata.put({ key: "paymentCounter", value: counter });
      const clientPaymentId = crypto.randomUUID();
      const receiptId =
        payment.receiptId ||
        [
          String(Date.now()),
          deviceId.value,
          String(counter).padStart(6, "0").slice(-6),
        ].join("");
      const queuedPayment = {
        ...payment,
        clientPaymentId,
        receiptId,
        status: navigator.onLine ? "syncing" : "queued",
        createdAt: new Date().toISOString(),
      };
      transaction
        .objectStore(STORE_NAMES.payments)
        .add(queuedPayment);
      return queuedPayment;
    },
  );
}

export async function getOfflinePayments(accountId, statuses) {
  return withStore(
    accountId,
    [STORE_NAMES.payments],
    "readonly",
    async (transaction) => {
      const payments = await requestResult(
        transaction.objectStore(STORE_NAMES.payments).getAll(),
      );
      return statuses
        ? payments.filter((payment) => statuses.includes(payment.status))
        : payments.sort((left, right) =>
            right.createdAt.localeCompare(left.createdAt),
          );
    },
  );
}

export async function updateOfflinePayment(accountId, clientPaymentId, updates) {
  return withStore(
    accountId,
    [STORE_NAMES.payments],
    "readwrite",
    async (transaction) => {
      const store = transaction.objectStore(STORE_NAMES.payments);
      const current = await requestResult(store.get(clientPaymentId));
      if (!current) return null;
      const updated = { ...current, ...updates };
      store.put(updated);
      return updated;
    },
  );
}
