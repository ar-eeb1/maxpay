export const NAVIGATION_PATHS = {
  dashboard: "/",
  company: "/company",
  country: "/country",
  city: "/city",
  locality: "/locality",
  sublocality: "/sublocality",
  package: "/package",
  box: "/box",
  customers: "/users",
  billsCreator: "/bills-creator",
  usersCollection: "/users-collections",
  transactionType: "/transaction-type",
  offlinePaymentReviews: "/offline-payment-reviews",
  recoveryOfficer: "/recovery-officer",
  areaAllocation: "/area-allocation",
};

export const NAVIGATION = [
  { type: "link", id: "dashboard", label: "Dashboard", icon: "dashboard" },
  { type: "link", id: "company", label: "Company Profile", icon: "company" },
  {
    type: "section",
    id: "area",
    label: "Area",
    icon: "area",
    items: [
      { id: "country", label: "Country" },
      { id: "city", label: "City" },
      { id: "locality", label: "Locality" },
      { id: "sublocality", label: "Sublocality" },
    ],
  },
  {
    type: "section",
    id: "users",
    label: "Users Profile",
    icon: "users",
    items: [
      { id: "package", label: "Package" },
      { id: "box", label: "Box/Media" },
      { id: "customers", label: "Users Details" },
    ],
  },
  {
    type: "section",
    id: "recovery",
    label: "Recovery Officer",
    icon: "users",
    items: [
      { id: "recoveryOfficer", label: "Recovery Officers" },
      { id: "areaAllocation", label: "Area Allocation" },
    ],
  },
   {
    type: "section",
    id: "transactions",
    label: "Transactions",
    icon: "money",
    items: [
      { id: "billsCreator", label: "Bills Creator" },
      { id: "usersCollection", label: "Users Collection" },
      { id: "transactionType", label: "Transaction Type" },
      { id: "offlinePaymentReviews", label: "Offline Payment Reviews" },
      { id: "baddeptCollection", label: "Bad Dept Collection" },
    ],
  },
];

export function getNavigationPath(id) {
  return NAVIGATION_PATHS[id] ?? NAVIGATION_PATHS.dashboard;
}

export function getNavigationPage(view) {
  const id = NAVIGATION_PATHS[view] ? view : "dashboard";

  if (id === "dashboard") {
    return { id, label: "Dashboard" };
  }

  for (const item of NAVIGATION) {
    if (item.id === id) {
      return { id, label: item.label };
    }

    if (item.type === "section") {
      const child = item.items.find((entry) => entry.id === id);
      if (child) {
        return { id, label: child.label, parent: item.label };
      }
    }
  }

  return { id: "dashboard", label: "Dashboard" };
}
