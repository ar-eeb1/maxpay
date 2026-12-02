import mongoose from "mongoose";
import Package from "./Package.js";
import Box from "./Box.js";

const percentageValidator = {
  validator: (value) => value == null || (value >= 0 && value <= 100),
  message: "Discount must be between 0 and 100",
};

function isUserNumberConflict(error) {
  return (
    error?.code === 11000 &&
    (error.keyPattern?.userNumber === 1 ||
      error.keyValue?.userNumber != null ||
      error.message?.includes("userNumber_1"))
  );
}

const customerSchema = new mongoose.Schema({
  userNumber: {
    type: Number,
    min: 1,
    unique: true,
    sparse: true,
    validate: {
      validator: (value) => value == null || Number.isInteger(value),
      message: "User number must be an integer.",
    },
  },
  internetId: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },

  sublocality: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "SubLocality",
    required: true,
    index: true,
  },

  name: {
    type: String,
    required: true,
    trim: true
  },

  address: {
    type: String,
    required: true,
    trim: true
  },

  cell1: {
    type: String,
    required: true,
    trim: true
  },

  cell2: {
    type: String,
    trim: true
  },

  cnic: {
    type: String,
    trim: true
  },


  installationAmount: {
    type: Number
    , default: 0
    , min: 0
  },
  otherAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  installationDate: {
    type: Date,
    required: true
  },
  connectionProvider: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Company",
    required: true,
    index: true,
  },
  connectionType: {
    type: String,
    enum: ["INTERNET", "CABLE", "BOTH"],
    required: true,
  },
  box: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Box"
  },

  internetPackage: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Package"
  },
  internetDays: {
    type: Number,
    default: 30,
    min: 1
  },
  internetDiscount: {
    type: Number,
    default: 0,
    min: 0,
    max: 100,
    validate: percentageValidator,
  },
  internetAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  internetCreditBalance: {
    type: Number,
    default: 0,
    min: 0,
  },
  rechargeDate: {
    type: Date
  },

  cablePackage: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Package"
  },
  cableDiscount: {
    type: Number,
    default: 0,
    min: 0,
    max: 100,
    validate: percentageValidator,
  },
  cableAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  cableCreditBalance: {
    type: Number,
    default: 0,
    min: 0,
  },

  status: {
    type: String,
    enum: ["ACTIVE", "INACTIVE", "DISCONNECTED"],
    default: "ACTIVE",
    index: true,
  },
  deletedAt: {
    type: Date,
    default: null,
    index: true,
  },
  notes: { type: String, trim: true },
},
  { timestamps: true }
);

customerSchema.index({ connectionProvider: 1, status: 1 });
customerSchema.index({ sublocality: 1, status: 1 });

customerSchema.pre("validate", async function () {
  if (this.userNumber == null) {
    const highestNumber = await this.constructor
      .findOne({ userNumber: { $type: "number" } })
      .sort({ userNumber: -1 })
      .select("userNumber")
      .lean();
    this.userNumber = (highestNumber?.userNumber ?? 0) + 1;
  }

  if (this.connectionType === "INTERNET") {
    if (!this.internetPackage) {
      throw new Error("Internet package is required for INTERNET connections");
    }
    if (this.cablePackage) {
      throw new Error("Cable package is not allowed for INTERNET connections");
    }
  }

  if (this.connectionType === "CABLE") {
    if (!this.cablePackage) {
      throw new Error("Cable package is required for CABLE connections");
    }
    if (this.internetPackage) {
      throw new Error("Internet package is not allowed for CABLE connections");
    }
  }

  if (this.connectionType === "BOTH") {
    if (!this.internetPackage || !this.cablePackage) {
      throw new Error(
        "Both internet and cable packages are required for BOTH connections"
      );
    }
  }

  if (this.internetPackage) {
    const internetPackage = await Package.findById(this.internetPackage).select(
      "type"
    );
    if (!internetPackage || internetPackage.type !== "INTERNET") {
      throw new Error("internetPackage must reference an INTERNET package");
    }
  }

  if (this.cablePackage) {
    const cablePackage = await Package.findById(this.cablePackage).select(
      "type"
    );
    if (!cablePackage || cablePackage.type !== "CABLE") {
      throw new Error("cablePackage must reference a CABLE package");
    }
  }

  if (this.box) {
    const box = await Box.findById(this.box).select("sublocality");
    if (
      !box ||
      !this.sublocality ||
      box.sublocality.toString() !== this.sublocality.toString()
    ) {
      throw new Error("Box must belong to the customer's sublocality");
    }
  }
});

customerSchema.statics.createWithNumericId = async function (data, options) {
  return this.saveWithNumericId(new this(data), options);
};

customerSchema.statics.saveWithNumericId = async function (user, options) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await user.save(options);
    } catch (error) {
      if (!isUserNumberConflict(error) || attempt === 4) throw error;
      user.userNumber = undefined;
    }
  }
};

const Customer =
  mongoose.models.Customer || mongoose.model("Customer", customerSchema);

export default Customer;
