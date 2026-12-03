import Bill from "@/models/Bill";
import Customer from "@/models/Customer";
import Payment from "@/models/Payment";
import SubLocality from "@/models/SubLocality";
import TransactionType from "@/models/TransactionType";
import connectDB from "@/lib/connectDB";
import { authOptions } from "@/lib/authOptions";
import { getServerSession } from "next-auth";
import { USER_ROLES } from "@/lib/userRoles";

function getDateRange(value, monthValue) {
  const dateValue = value || new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) return null;

  const start = new Date(`${dateValue}T00:00:00.000Z`);
  if (
    Number.isNaN(start.getTime()) ||
    start.toISOString().slice(0, 10) !== dateValue
  ) {
    return null;
  }

  const selectedMonth = monthValue || dateValue.slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(selectedMonth)) return null;
  const [selectedYear, selectedMonthNumber] = selectedMonth
    .split("-")
    .map(Number);
  if (selectedMonthNumber < 1 || selectedMonthNumber > 12) return null;

  const nextDay = new Date(start);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const monthStart = new Date(
    Date.UTC(selectedYear, selectedMonthNumber - 1, 1),
  );
  const nextMonth = new Date(
    Date.UTC(selectedYear, selectedMonthNumber, 1),
  );
  const previousMonth = selectedMonthNumber === 1 ? 12 : selectedMonthNumber - 1;
  const previousYear =
    selectedMonthNumber === 1 ? selectedYear - 1 : selectedYear;

  return {
    start,
    nextDay,
    monthStart,
    nextMonth,
    month: selectedMonthNumber,
    year: selectedYear,
    previousMonth,
    previousYear,
  };
}

export async function GET(request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }
  if (session.user.role !== USER_ROLES.ADMIN) {
    return Response.json({ error: "Admin access is required." }, { status: 403 });
  }

  const range = getDateRange(
    request.nextUrl.searchParams.get("date"),
    request.nextUrl.searchParams.get("month"),
  );
  if (!range) {
    return Response.json({ error: "Choose a valid dashboard date." }, { status: 400 });
  }

  try {
    await connectDB();
    const [customerStatsResult, billStatsResult, paymentStatsResult, balanceResult, dayPayments] =
      await Promise.all([
        Customer.aggregate([
          { $match: { deletedAt: null } },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              active: {
                $sum: { $cond: [{ $eq: ["$status", "ACTIVE"] }, 1, 0] },
              },
              inactive: {
                $sum: { $cond: [{ $eq: ["$status", "INACTIVE"] }, 1, 0] },
              },
              disconnected: {
                $sum: {
                  $cond: [{ $eq: ["$status", "DISCONNECTED"] }, 1, 0],
                },
              },
              advance: {
                $sum: {
                  $add: [
                    { $ifNull: ["$internetCreditBalance", 0] },
                    { $ifNull: ["$cableCreditBalance", 0] },
                  ],
                },
              },
            },
          },
        ]),
        Bill.aggregate([
          { $match: { deletedAt: null } },
          {
            $addFields: {
              remaining: {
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
          },
          {
            $group: {
              _id: null,
              totalOutstanding: { $sum: "$remaining" },
              currentMonthOutstanding: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ["$year", range.year] },
                        { $eq: ["$month", range.month] },
                      ],
                    },
                    "$remaining",
                    0,
                  ],
                },
              },
              badDebts: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ["$year", range.previousYear] },
                        { $eq: ["$month", range.previousMonth] },
                      ],
                    },
                    "$remaining",
                    0,
                  ],
                },
              },
              currentMonthBilled: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ["$year", range.year] },
                        { $eq: ["$month", range.month] },
                      ],
                    },
                    "$netAmount",
                    0,
                  ],
                },
              },
              currentMonthApplied: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ["$year", range.year] },
                        { $eq: ["$month", range.month] },
                      ],
                    },
                    {
                      $add: [
                        { $ifNull: ["$amountReceived", 0] },
                        { $ifNull: ["$creditApplied", 0] },
                      ],
                    },
                    0,
                  ],
                },
              },
            },
          },
        ]),
        Payment.aggregate([
          {
            $match: {
              receivedAt: { $gte: range.monthStart, $lt: range.nextMonth },
              voidedAt: null,
            },
          },
          {
            $lookup: {
              from: Customer.collection.name,
              localField: "customer",
              foreignField: "_id",
              as: "customer",
            },
          },
          { $unwind: "$customer" },
          { $match: { "customer.deletedAt": null } },
          {
            $group: {
              _id: null,
              receivedThisMonth: { $sum: "$amountReceived" },
            },
          },
        ]),
        TransactionType.aggregate([
          {
            $group: {
              _id: null,
              openingBalance: { $sum: { $ifNull: ["$openingBalance", 0] } },
            },
          },
        ]),
        Payment.find({
          receivedAt: { $gte: range.start, $lt: range.nextDay },
          voidedAt: null,
        })
          .populate({
            path: "customer",
            match: { deletedAt: null },
            select: "userNumber internetId name cell1 sublocality",
            populate: { path: "sublocality", select: "sublocalityName" },
          })
          .populate({
            path: "bill",
            select:
              "userNumber customerName internetId serviceType paymentType month year netAmount amountReceived creditApplied",
          })
          .populate({
            path: "allocations.bill",
            select:
              "userNumber customerName internetId serviceType paymentType month year netAmount amountReceived creditApplied",
          })
          .sort({ receivedAt: 1, createdAt: 1 })
          .lean(),
      ]);

    return Response.json({
      data: {
        date: range.start.toISOString().slice(0, 10),
        month: range.month,
        year: range.year,
        customers: customerStatsResult[0] ?? {
          total: 0,
          active: 0,
          inactive: 0,
          disconnected: 0,
          advance: 0,
        },
        bills: billStatsResult[0] ?? {
          totalOutstanding: 0,
          currentMonthOutstanding: 0,
          badDebts: 0,
          currentMonthBilled: 0,
          currentMonthApplied: 0,
        },
        receivedThisMonth: paymentStatsResult[0]?.receivedThisMonth ?? 0,
        openingBalance: balanceResult[0]?.openingBalance ?? 0,
        dayPayments: dayPayments.filter((payment) => payment.customer),
      },
    });
  } catch (error) {
    console.error("Unable to load dashboard summary:", error);
    return Response.json(
      { error: "Unable to load dashboard data. Please try again." },
      { status: 500 },
    );
  }
}
