const EDITABLE_FIELDS = [
  "name",
  "address",
  "cnic",
  "cell",
  "joiningDate",
  "salary",
  "status",
];

export function getRecoveryOfficerInput(data) {
  const values = Object.fromEntries(
    EDITABLE_FIELDS
      .filter((field) => Object.hasOwn(data, field))
      .map((field) => [field, data[field]]),
  );

  if (Object.hasOwn(data, "operatorId")) {
    if (data.operatorId === "" || data.operatorId == null) {
      values.operatorId = undefined;
    } else {
      const operatorId = Number(data.operatorId);
      if (!Number.isSafeInteger(operatorId) || operatorId < 1) {
        return { error: "ID must be a positive whole number." };
      }
      values.operatorId = operatorId;
    }
  }

  if (typeof data.password === "string" && data.password.length > 0) {
    values.password = data.password;
  }

  return { values };
}

export function stripRecoveryOfficerPassword(values) {
  const result = { ...values };
  delete result.password;
  delete result.passwordHash;
  return result;
}
