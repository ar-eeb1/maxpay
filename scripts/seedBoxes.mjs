import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;

loadEnvConfig(process.cwd());

const [
  { default: mongoose },
  { default: connectDB },
  { default: Box },
  { default: SubLocality },
] = await Promise.all([
  import("mongoose"),
  import("../lib/connectDB.js"),
  import("../models/Box.js"),
  import("../models/SubLocality.js"),
]);

const RAW_BOXES = [
  { legacyId: 22, boxNumber: "1_11", sublocalityName: "Block 15" },
  { legacyId: 42, boxNumber: "12_33", sublocalityName: "Block 15" },
  { legacyId: 43, boxNumber: "34_44", sublocalityName: "Block 15" },
  { legacyId: 44, boxNumber: "45_54", sublocalityName: "Block 15" },
  { legacyId: 45, boxNumber: "55_74", sublocalityName: "Block 15" },
  { legacyId: 46, boxNumber: "75_94", sublocalityName: "Block 15" },
  { legacyId: 47, boxNumber: "95_114", sublocalityName: "Block 15" },
  { legacyId: 48, boxNumber: "115_124", sublocalityName: "Block 15" },
  { legacyId: 49, boxNumber: "125_134", sublocalityName: "Block 15" },
  { legacyId: 50, boxNumber: "135_154", sublocalityName: "Block 15" },
  { legacyId: 51, boxNumber: "155_174", sublocalityName: "Block 15" },
  { legacyId: 52, boxNumber: "175_194", sublocalityName: "Block 15" },
  { legacyId: 53, boxNumber: "195_204", sublocalityName: "Block 15" },
  { legacyId: 54, boxNumber: "205_214", sublocalityName: "Block 15" },
  { legacyId: 55, boxNumber: "215_234", sublocalityName: "Block 15" },
  { legacyId: 56, boxNumber: "235_254", sublocalityName: "Block 15" },
  { legacyId: 57, boxNumber: "255_274", sublocalityName: "Block 15" },
  { legacyId: 58, boxNumber: "275_284", sublocalityName: "Block 15" },
  { legacyId: 59, boxNumber: "285_294+1361_1370", sublocalityName: "Block 15" },
  { legacyId: 60, boxNumber: "295_314", sublocalityName: "Block 15" },
  { legacyId: 61, boxNumber: "315_334", sublocalityName: "Block 15" },
  { legacyId: 62, boxNumber: "335_354", sublocalityName: "Block 15" },
  { legacyId: 63, boxNumber: "355_364", sublocalityName: "Block 15" },
  { legacyId: 64, boxNumber: "365_374", sublocalityName: "Block 15" },
  { legacyId: 65, boxNumber: "375_394", sublocalityName: "Block 15" },
  { legacyId: 66, boxNumber: "395_414", sublocalityName: "Block 15" },
  { legacyId: 67, boxNumber: "415_434", sublocalityName: "Block 15" },
  { legacyId: 68, boxNumber: "435_444", sublocalityName: "Block 15" },
  { legacyId: 69, boxNumber: "LS/15", sublocalityName: "Block 15" },
  { legacyId: 73, boxNumber: "14", sublocalityName: "Block 14" },
  { legacyId: 79, boxNumber: "LS/9", sublocalityName: "Block 9" },
  { legacyId: 86, boxNumber: "0", sublocalityName: "Block 15" },
  { legacyId: 87, boxNumber: "9", sublocalityName: "Block 9" },
  { legacyId: 93, boxNumber: "rogers", sublocalityName: "Block 15" },
  { legacyId: 98, boxNumber: "ALL", sublocalityName: "Block 15" },
  { legacyId: 100, boxNumber: "Mikro", sublocalityName: "Block 15" },
];

try {
  await connectDB();
  await Box.init();

  const sublocalities = await SubLocality.find({
    sublocalityName: { $in: ["Block 15", "Block 14", "Block 9"] },
  })
    .select("_id sublocalityName")
    .lean();

  const sublocalityMap = new Map(
    sublocalities.map((sub) => [sub.sublocalityName, sub._id]),
  );

  for (const requiredName of ["Block 15", "Block 14", "Block 9"]) {
    if (!sublocalityMap.has(requiredName)) {
      throw new Error(`Missing required sublocality: ${requiredName}`);
    }
  }

  let insertedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  for (const entry of RAW_BOXES) {
    const sublocalityId = sublocalityMap.get(entry.sublocalityName);
    const description = `Legacy ID: ${entry.legacyId}`;

    if (entry.boxNumber === "1_11") {
      const existingVariant = await Box.findOne({
        sublocality: sublocalityId,
        boxNumber: { $in: ["1-11", "1_11"] },
      });

      if (existingVariant) {
        if (!existingVariant.description) {
          existingVariant.description = description;
          await existingVariant.save();
          updatedCount += 1;
        } else {
          skippedCount += 1;
        }
        continue;
      }
    }

    const existing = await Box.findOne({
      sublocality: sublocalityId,
      boxNumber: entry.boxNumber,
    });

    if (existing) {
      if (!existing.description) {
        existing.description = description;
        await existing.save();
        updatedCount += 1;
      } else {
        skippedCount += 1;
      }
      continue;
    }

    await Box.create({
      sublocality: sublocalityId,
      boxNumber: entry.boxNumber,
      description,
    });
    insertedCount += 1;
  }

  const totalCount = await Box.countDocuments({});
  console.log(
    JSON.stringify(
      { insertedCount, updatedCount, skippedCount, totalCount },
      null,
      2,
    ),
  );
} catch (error) {
  console.error("Unable to seed boxes:", error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
