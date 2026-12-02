import { ENTITIES } from "@/lib/entities";

export const USER_FIELDS = new Set(
  ENTITIES.customers.fields.map((field) => field.name),
);

export const USER_POPULATE_FIELDS = [
  { path: "box", select: "boxNumber" },
  { path: "cablePackage", select: "packageName" },
  { path: "connectionProvider", select: "companyName" },
  { path: "internetPackage", select: "packageName" },
  { path: "sublocality", select: "sublocalityName" },
];

export function pickUserFields(data) {
  return Object.fromEntries(
    Object.entries(data).filter(([field]) => USER_FIELDS.has(field)),
  );
}

export function populateUsers(query) {
  return USER_POPULATE_FIELDS.reduce(
    (currentQuery, field) =>
      currentQuery.populate(field.path, field.select),
    query,
  );
}

export function populateUser(record) {
  return record.populate(USER_POPULATE_FIELDS);
}
