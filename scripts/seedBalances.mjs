import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;

loadEnvConfig(process.cwd());

const [
  { default: mongoose },
  { default: connectDB },
  { default: Bill },
  { default: Customer },
  { default: Package },
  { default: SubLocality },
] = await Promise.all([
  import("mongoose"),
  import("../lib/connectDB.js"),
  import("../models/Bill.js"),
  import("../models/Customer.js"),
  import("../models/Package.js"),
  import("../models/SubLocality.js"),
]);

void Package;
void SubLocality;

const RAW_BALANCES = `
1	maxls84th	MAXNET USER	LS-8 4th , BLOCK 15A	Sep-2026 ,Oct2026 ,Nov2026	3000	0	3000
2	maxls19	SALMAN	LS-19 , BLOCK 15A	Nov-2026	300	0	300
3	max23s	YOUNIS HAIR SALOON	R-23 Shop , BLOCK 15A	Nov-2026	200	0	200
4	max301st	HUMAYUN	R-30 1st , BLOCK 15A	Oct-2026 ,Nov2026	2800	0	2800
5	max372ndb	NOMAN	R-37 2nd Back , BLOCK 15A	Nov-2026	100	0	100
6	max372nd	AZEEM	R-37 2nd Front , BLOCK 15A	Nov-2026	1300	0	1300
7	max431st	MUBASHIR	R-43 1st , BLOCK 15A	Nov-2026	1200	0	1200
8	max512nd	SHAHMEER	R-51 2nd , BLOCK 15A	Nov-2026	1200	0	1200
9	max581st	Mustafa	R-58 1st , BLOCK 15A	Sep-2026 ,Oct2026 ,Nov2026	3300	0	3300
10	max58g	FEROZ	R-58 Ground , BLOCK 15A	Oct-2026 ,Nov2026	2400	0	2400
11	max641st	SALMAN	R-64 1st , BLOCK 15A	Nov-2026	1000	0	1000
12	max691st	ANAS	R-69 1st , BLOCK 15A	Nov-2026	300	0	300
13	max74	SHOAIB	R-74 Ground , BLOCK 15A	Nov-2026	1000	0	1000
14	max75	ZAHID	R-75 1st , BLOCK 15A	Nov-2026	1300	0	1300
15	max89	AZMAT	R-89 1st , BLOCK 15A	Nov-2026	200	0	200
16	max1012nd	BASIT	R-101 2nd Front , BLOCK 15A	Oct-2026 ,Nov2026	3600	0	3600
17	max101g	AMIR	R-101 Ground , BLOCK 15A	Jun-2026 ,Jul2026 ,Aug2026 ,Sep2026 ,Oct2026 ,Nov2026	6600	0	6600
18	max104g	FURQAN	R-104 Ground , BLOCK 15A	Oct-2026 ,Nov2026	2200	0	2200
19	max111	OWAIS	R-111 Ground , BLOCK 15A	Nov-2026	1100	0	1100
20	max133	FAYYAZ	R-133 Ground , BLOCK 15A	Oct-2026 ,Nov2026	1700	0	1700
21	max134g	AYUB	R-134 BLOCK 15 G , BLOCK 15A	Nov-2026	400	0	400
22	max1352nd	AMIR	R-135 2nd , BLOCK 15A	Nov-2026	1500	0	1500
23	max1353rd	SALEEM	R-135 3rd , BLOCK 15A	Nov-2026	400	0	400
24	max1423rd	MAXNET USER	R-142 3rd , BLOCK 15A	Jul-2026 ,Aug2026 ,Sep2026 ,Oct2026 ,Nov2026	5800	0	5800
25	max152	DANISH	R-152 3rd , BLOCK 15A	Nov-2026	1100	0	1100
26	max153	SAMAD	R-153 Ground , BLOCK 15A	Nov-2026	1300	0	1300
27	max168g	MAXNET USER	R-168 Ground , BLOCK 15A	Oct-2026 ,Nov2026	2000	0	2000
28	max172	TARIQ	R-172 1st , BLOCK 15A	Nov-2026	2500	0	2500
29	max1761st	NADEEM	R-176 1st , BLOCK 15A	Oct-2026 ,Nov2026	1700	0	1700
30	max1941st	MAXNET USER	R-194 , BLOCK 15A	Nov-2026	200	0	200
31	max1973rd	MAXNET USER	R-197 3rd , BLOCK 15A	Nov-2026	1500	0	1500
32	max198	NABEEL	R-198 2nd , BLOCK 15A	Aug-2026 ,Sep2026 ,Oct2026 ,Nov2026	4400	0	4400
33	max220	MAXNET USER	R-220 3rd , BLOCK 15A	Oct-2026 ,Nov2026	2400	0	2400
34	max227	KHALID	R-227 2nd , BLOCK 15A	Nov-2026	1100	0	1100
35	max260g	ZAFAR	R-260 Ground , BLOCK 15A	Nov-2026	300	0	300
36	max2651st	SHAHBAZ	R-265 1st Back , BLOCK 15A	Oct-2026 ,Nov2026	2400	0	2400
37	max2822nd	MAXNET USER	R-282 2nd , BLOCK 15A	Oct-2026 ,Nov2026	1700	0	1700
38	max305	PARVAIZ	R-305 2nd , BLOCK 15A	Aug-2026 ,Sep2026 ,Oct2026 ,Nov2026	4000	0	4000
39	max3083rd	SHEHROZE	R-308 3rd , BLOCK 15A	Nov-2026	1200	0	1200
40	max309	MAXNET USER	R-309 1st , BLOCK 15A	Nov-2026	1200	0	1200
41	max3282nd	MAXNET USER	R-328 2nd , BLOCK 15A	Nov-2026	1000	0	1000
42	max3442nd	MUDASSIR	R-344 2nd , BLOCK 15A	Nov-2026	1200	0	1200
43	max3443rd	ANAS	R-344 3rd , BLOCK 15A	Aug-2026 ,Sep2026 ,Oct2026 ,Nov2026	4000	0	4000
44	max3512nd	MAXNET USER	R-351 2nd , BLOCK 15A	Sep-2026 ,Oct2026 ,Nov2026	3100	0	3100
45	max352g	MAXNET USER	R-352 Ground , BLOCK 15A	Nov-2026	200	0	200
46	max365s	DILSHAD	R-365 Shop , BLOCK 15A	Nov-2026	400	0	400
47	max3722nd	AMIR	R-372 2nd , BLOCK 15A	Oct-2026 ,Nov2026	2600	0	2600
48	max3732nd	MOIZ	R-373 2nd , BLOCK 15A	Nov-2026	1200	0	1200
49	max405	MAXNET USER	R-405 , BLOCK 15A	Oct-2026 ,Nov2026	2400	0	2400
50	max409	MAXNET USER	R-409 1st , BLOCK 15A	Nov-2026	1200	0	1200
51	max4211st	MAXNET USER	R-421 1ST , BLOCK 15A	Nov-2026	1200	0	1200
52	max4212nd	MAXNET USER	R-421 2nd , BLOCK 15A	Dec-2025 ,Jan2026 ,Feb2026 ,Mar2026 ,Apr2026 ,May2026 ,Jun2026 ,Jul2026 ,Aug2026 ,Sep2026 ,Oct2026 ,Nov2026	9100	0	9100
53	max422	ARIF	R-422 1st , BLOCK 15A	Nov-2026	1100	0	1100
54	max4262nd	USAMA	R-426 2nd , BLOCK 15A	Nov-2026	1400	0	1400
55	max4263rd	FAHAD	R-426 3rd , BLOCK 15A	Jul-2026 ,Aug2026 ,Sep2026 ,Oct2026 ,Nov2026	5000	0	5000
56	max13691st	ROHAIL	R-1369 1st , BLOCK 15A	Sep-2026 ,Oct2026 ,Nov2026	3000	0	3000
57	max1369g	ZAID	R-1369 Ground , BLOCK 15A	Oct-2026 ,Nov2026	2000	0	2000
`.trim();

const MONTH_MAP = {
  Jan: 1,
  Feb: 2,
  Mar: 3,
  Apr: 4,
  May: 5,
  Jun: 6,
  Jul: 7,
  Aug: 8,
  Sep: 9,
  Oct: 10,
  Nov: 11,
  Dec: 12,
};

function parseMonthsList(text) {
  return text
    .split(",")
    .map((token) => token.trim())
    .filter(Boolean)
    .map((token) => {
      const match = /^([A-Za-z]{3})-?(\d{4})$/.exec(token);
      if (!match) throw new Error(`Invalid month/year token: ${token}`);
      const month = MONTH_MAP[match[1]];
      const year = Number(match[2]);
      if (!month) throw new Error(`Unknown month name: ${match[1]}`);
      return { month, year };
    })
    .sort((a, b) => a.year - b.year || a.month - b.month);
}

const isDryRun = process.argv.includes("--dry-run");

try {
  await connectDB();

  const rows = RAW_BALANCES.split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const cols = line.split("\t").map((part) => part.trim());
      if (cols.length < 8) {
        throw new Error(`Expected 8 columns, got ${cols.length}: ${line}`);
      }
      const [index, internetId, name, _address, monthsText, prevAmt, currAmt, totalAmt] = cols;
      const total = Number(totalAmt);
      if (!Number.isFinite(total) || total <= 0) {
        throw new Error(`Invalid total amount for ${internetId}: ${totalAmt}`);
      }
      if (Number(prevAmt) !== total || Number(currAmt) !== 0) {
        throw new Error(`Unexpected Previous/Current mismatch for ${internetId}`);
      }
      return {
        index: Number(index),
        internetId,
        name,
        periods: parseMonthsList(monthsText),
        total,
      };
    });

  const customers = await Customer.find({
    internetId: { $in: rows.map((row) => row.internetId) },
    deletedAt: null,
  })
    .populate("internetPackage", "salePrice")
    .populate("sublocality", "sublocalityName")
    .lean();

  const customerMap = new Map(
    customers.map((customer) => [customer.internetId, customer]),
  );

  const missingIds = rows
    .filter((row) => !customerMap.has(row.internetId))
    .map((row) => row.internetId);
  if (missingIds.length > 0) {
    throw new Error(`Missing customers in DB: ${missingIds.join(", ")}`);
  }

  const billsToCreate = [];
  for (const row of rows) {
    const customer = customerMap.get(row.internetId);
    const monthlyFee = Number(customer.internetAmount) || 0;
    const packageFee = Number(customer.internetPackage?.salePrice ?? monthlyFee);
    let remainingToAllocate = row.total;

    const reversedPeriods = [...row.periods].reverse();
    const allocatedPerPeriod = [];

    for (let idx = 0; idx < reversedPeriods.length; idx += 1) {
      const period = reversedPeriods[idx];
      const isOldest = idx === reversedPeriods.length - 1;
      const amount = isOldest
        ? remainingToAllocate
        : Math.min(remainingToAllocate, monthlyFee);
      remainingToAllocate -= amount;
      if (amount > 0) {
        allocatedPerPeriod.push({
          ...period,
          netAmount: amount,
        });
      }
    }

    allocatedPerPeriod.reverse();

    for (const item of allocatedPerPeriod) {
      billsToCreate.push({
        customer: customer._id,
        userNumber: customer.userNumber ?? null,
        customerName: customer.name,
        internetId: customer.internetId,
        sublocality: customer.sublocality._id,
        sublocalityName: customer.sublocality.sublocalityName,
        serviceType: "INTERNET",
        paymentType: "MONTHLY",
        month: item.month,
        year: item.year,
        packageFee,
        netAmount: item.netAmount,
        amountReceived: 0,
        creditApplied: 0,
      });
    }
  }

  const grandTotal = billsToCreate.reduce((sum, bill) => sum + bill.netAmount, 0);

  if (isDryRun) {
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          customersMatched: rows.length,
          billsToCreate: billsToCreate.length,
          grandTotal,
          samplePartialSplits: billsToCreate.filter((b) =>
            ["maxls19", "max133", "max1423rd", "max4212nd"].includes(b.internetId),
          ),
        },
        null,
        2,
      ),
    );
  } else {
    let insertedCount = 0;
    let skippedCount = 0;
    for (const billData of billsToCreate) {
      const existing = await Bill.findOne({
        customer: billData.customer,
        serviceType: billData.serviceType,
        year: billData.year,
        month: billData.month,
        paymentType: "MONTHLY",
        deletedAt: null,
      }).lean();

      if (existing) {
        skippedCount += 1;
        continue;
      }

      await Bill.create(billData);
      insertedCount += 1;
    }

    const totalOutstandingAgg = await Bill.aggregate([
      { $match: { deletedAt: null } },
      {
        $group: {
          _id: null,
          totalOutstanding: {
            $sum: {
              $max: [
                0,
                {
                  $subtract: [
                    "$netAmount",
                    {
                      $add: [
                        { $ifNull: ["$amountReceived", 0] },
                        { $ifNull: ["$creditApplied", 0] },
                      ],
                    },
                  ],
                },
              ],
            },
          },
          billCount: { $sum: 1 },
        },
      },
    ]);

    console.log(
      JSON.stringify(
        {
          customersProcessed: rows.length,
          billsPlanned: billsToCreate.length,
          insertedCount,
          skippedCount,
          plannedTotal: grandTotal,
          dbSummary: totalOutstandingAgg[0] ?? { totalOutstanding: 0, billCount: 0 },
        },
        null,
        2,
      ),
    );
  }
} catch (error) {
  console.error("Unable to seed balances:", error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
