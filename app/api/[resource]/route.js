import Box from "@/models/Box";
import City from "@/models/City";
import Company from "@/models/Company";
import Country from "@/models/Country";
import Customer from "@/models/Customer";
import Locality from "@/models/Locality";
import Package from "@/models/Package";
import SubLocality from "@/models/SubLocality";
import TransactionType from "@/models/TransactionType";
import connectDB from "@/lib/connectDB";
import { ENTITIES } from "@/lib/entities";

const RESOURCE_MODELS = {
  box: Box,
  city: City,
  company: Company,
  country: Country,
  customers: Customer,
  locality: Locality,
  package: Package,
  sublocality: SubLocality,
  transactionType: TransactionType,
};

const POPULATE_FIELDS = {
  box: { sublocality: "sublocalityName" },
  city: { country: "countryName" },
  locality: { country: "countryName", city: "cityName" },
  package: { company: "companyName" },
  customers: {
    box: "boxNumber",
    cablePackage: "packageName",
    connectionProvider: "companyName",
    internetPackage: "packageName",
    sublocality: "sublocalityName",
  },
  sublocality: {
    city: "cityName",
    country: "countryName",
    locality: "localityName",
  },
};

async function getResource(params) {
  const { resource } = await params;
  const entity = ENTITIES[resource];
  const model = RESOURCE_MODELS[resource];

  return entity && model ? { entity, model, resource } : null;
}

function populateRecords(query, resource) {
  const fields = POPULATE_FIELDS[resource] ?? {};

  for (const [path, select] of Object.entries(fields)) {
    query = query.populate(path, select);
  }

  return query;
}

async function populateRecord(record, resource) {
  const fields = POPULATE_FIELDS[resource] ?? {};
  const populate = Object.entries(fields).map(([path, select]) => ({
    path,
    select,
  }));

  if (populate.length > 0) {
    await record.populate(populate);
  }
}

export async function GET(_request, { params }) {
  const resourceConfig = await getResource(params);

  if (!resourceConfig) {
    return Response.json({ error: "Unknown data collection." }, { status: 404 });
  }

  try {
    await connectDB();
    const records = await populateRecords(
      resourceConfig.model.find({}).sort({ createdAt: -1 }),
      resourceConfig.resource,
    );

    return Response.json({ data: records });
  } catch (error) {
    console.error(`Unable to load ${resourceConfig.resource} records:`, error);
    return Response.json(
      { error: "Unable to load records. Please try again." },
      { status: 500 },
    );
  }
}

export async function POST(request, { params }) {
  const resourceConfig = await getResource(params);

  if (!resourceConfig) {
    return Response.json({ error: "Unknown data collection." }, { status: 404 });
  }

  let submittedData;
  try {
    submittedData = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (!submittedData || typeof submittedData !== "object" || Array.isArray(submittedData)) {
    return Response.json({ error: "Request body must be an object." }, { status: 400 });
  }

  const allowedFields = new Set(
    resourceConfig.entity.fields.map((field) => field.name),
  );
  const data = Object.fromEntries(
    Object.entries(submittedData).filter(([field]) => allowedFields.has(field)),
  );

  try {
    await connectDB();
    const record =
      resourceConfig.resource === "customers"
        ? await resourceConfig.model.createWithNumericId(data)
        : await resourceConfig.model.create(data);
    await populateRecord(record, resourceConfig.resource);

    return Response.json({ data: record }, { status: 201 });
  } catch (error) {
    if (error?.code === 11000) {
      return Response.json(
        { error: "A record with one of these unique values already exists." },
        { status: 409 },
      );
    }

    if (error?.name === "ValidationError" || error?.name === "CastError") {
      return Response.json(
        { error: error.message || "The submitted data is invalid." },
        { status: 400 },
      );
    }

    console.error(`Unable to create ${resourceConfig.resource} record:`, error);
    return Response.json(
      { error: "Unable to save the record. Please try again." },
      { status: 500 },
    );
  }
}
