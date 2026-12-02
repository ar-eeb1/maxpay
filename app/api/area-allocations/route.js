import AreaAllocation from "@/models/AreaAllocation";
import RecoveryOfficer from "@/models/RecoveryOfficer";
import SubLocality from "@/models/SubLocality";
import connectDB from "@/lib/connectDB";

function populateAllocation(query) {
  return query
    .populate("officer", "name operatorId status")
    .populate({
      path: "sublocalities",
      select: "sublocalityName isActive locality",
      populate: {
        path: "locality",
        select: "localityName city",
        populate: { path: "city", select: "cityName" },
      },
    });
}

export async function GET() {
  try {
    await connectDB();
    const allocations = await populateAllocation(
      AreaAllocation.find({}).sort({ updatedAt: -1 }),
    );

    return Response.json({ data: allocations });
  } catch (error) {
    console.error("Unable to load area allocations:", error);
    return Response.json(
      { error: "Unable to load area allocations. Please try again." },
      { status: 500 },
    );
  }
}

export async function PUT(request) {
  let submittedData;
  try {
    submittedData = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const { officerId: submittedOfficerId, sublocalityIds } = submittedData ?? {};
  if (
    typeof submittedOfficerId !== "string" ||
    !/^[\da-f]{24}$/i.test(submittedOfficerId) ||
    !Array.isArray(sublocalityIds) ||
    sublocalityIds.some(
      (id) => typeof id !== "string" || !/^[\da-f]{24}$/i.test(id),
    )
  ) {
    return Response.json(
      { error: "A valid officer and list of sublocalities are required." },
      { status: 400 },
    );
  }

  const officerId = submittedOfficerId.toLowerCase();
  const uniqueSublocalityIds = [
    ...new Set(sublocalityIds.map((id) => id.toLowerCase())),
  ];

  try {
    await connectDB();
    const officer = await RecoveryOfficer.findById(officerId).select("status");
    if (!officer) {
      return Response.json({ error: "Recovery officer not found." }, { status: 404 });
    }
    const currentAllocation = await AreaAllocation.findOne({
      officer: officerId,
    }).select("sublocalities");
    const currentSublocalities = new Set(
      (currentAllocation?.sublocalities ?? []).map(String),
    );
    if (
      officer.status !== "ACTIVATED" &&
      uniqueSublocalityIds.some((id) => !currentSublocalities.has(id))
    ) {
      return Response.json(
        { error: "Only activated recovery officers can receive new allocations." },
        { status: 400 },
      );
    }

    if (uniqueSublocalityIds.length === 0) {
      if (currentAllocation) await currentAllocation.deleteOne();
      return Response.json({ data: null });
    }
    const validActiveSublocalities = await SubLocality.find({
      _id: { $in: uniqueSublocalityIds },
      isActive: true,
    }).select("_id");
    const validIds = new Set(validActiveSublocalities.map((record) => String(record._id)));
    const invalidIds = uniqueSublocalityIds.filter(
      (id) => !validIds.has(id) && !currentSublocalities.has(id),
    );
    if (invalidIds.length > 0) {
      return Response.json(
        { error: "One or more selected sublocalities are unavailable." },
        { status: 400 },
      );
    }

    const conflicts = await AreaAllocation.find({
      officer: { $ne: officerId },
      sublocalities: { $in: uniqueSublocalityIds },
    })
      .populate("officer", "name operatorId")
      .populate("sublocalities", "sublocalityName");
    if (conflicts.length > 0) {
      const conflictingNames = conflicts.flatMap((allocation) =>
        allocation.sublocalities
          .filter((sublocality) =>
            uniqueSublocalityIds.includes(String(sublocality._id)),
          )
          .map((sublocality) => sublocality.sublocalityName),
      );
      return Response.json(
        {
          error: `Already assigned to another officer: ${[...new Set(conflictingNames)].join(", ")}.`,
        },
        { status: 409 },
      );
    }

    const allocation = await AreaAllocation.findOneAndUpdate(
      { officer: officerId },
      { $set: { sublocalities: uniqueSublocalityIds } },
      { new: true, upsert: true, runValidators: true },
    );
    await allocation.populate([
      { path: "officer", select: "name operatorId status" },
      {
        path: "sublocalities",
        select: "sublocalityName isActive locality",
        populate: {
          path: "locality",
          select: "localityName city",
          populate: { path: "city", select: "cityName" },
        },
      },
    ]);

    return Response.json({ data: allocation });
  } catch (error) {
    if (error?.code === 11000) {
      return Response.json(
        { error: "One or more sublocalities were allocated to another officer at the same time." },
        { status: 409 },
      );
    }
    if (error?.name === "ValidationError" || error?.name === "CastError") {
      return Response.json(
        { error: error.message || "The submitted allocation is invalid." },
        { status: 400 },
      );
    }

    console.error("Unable to save area allocation:", error);
    return Response.json(
      { error: "Unable to save the area allocation. Please try again." },
      { status: 500 },
    );
  }
}
