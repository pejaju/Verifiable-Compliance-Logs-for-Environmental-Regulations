import { describe, it, expect, beforeEach } from "vitest";
import { buffCV, stringUtf8CV, uintCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_DATA_HASH = 101;
const ERR_INVALID_REPORT_TYPE = 102;
const ERR_INVALID_PERIOD = 103;
const ERR_INVALID_METRICS = 104;
const ERR_LOG_ALREADY_EXISTS = 106;
const ERR_LOG_NOT_FOUND = 107;
const ERR_INVALID_COMPANY_ID = 108;
const ERR_INVALID_EMISSION_LEVEL = 110;
const ERR_INVALID_WASTE_AMOUNT = 111;
const ERR_MAX_LOGS_EXCEEDED = 114;
const ERR_INVALID_UPDATE_PARAM = 113;
const ERR_AUTHORITY_NOT_VERIFIED = 109;
const ERR_INVALID_LOCATION = 118;
const ERR_INVALID_CURRENCY = 119;
const ERR_INVALID_COMPLIANCE_STANDARD = 120;

interface Log {
  companyId: number;
  dataHash: Uint8Array;
  reportType: string;
  periodStart: number;
  periodEnd: number;
  metrics: string;
  timestamp: number;
  submitter: string;
  status: boolean;
  emissionLevel: number;
  wasteAmount: number;
  location: string;
  currency: string;
  complianceStandard: string;
}

interface LogUpdate {
  updateMetrics: string;
  updateEmissionLevel: number;
  updateWasteAmount: number;
  updateTimestamp: number;
  updater: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class ComplianceLogMock {
  state: {
    nextLogId: number;
    maxLogs: number;
    submissionFee: number;
    authorityContract: string | null;
    logs: Map<number, Log>;
    logUpdates: Map<number, LogUpdate>;
    logsByHash: Map<string, number>;
  } = {
    nextLogId: 0,
    maxLogs: 10000,
    submissionFee: 500,
    authorityContract: null,
    logs: new Map(),
    logUpdates: new Map(),
    logsByHash: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  authorities: Set<string> = new Set(["ST1TEST"]);
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextLogId: 0,
      maxLogs: 10000,
      submissionFee: 500,
      authorityContract: null,
      logs: new Map(),
      logUpdates: new Map(),
      logsByHash: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.authorities = new Set(["ST1TEST"]);
    this.stxTransfers = [];
  }

  isVerifiedAuthority(principal: string): Result<boolean> {
    return { ok: true, value: this.authorities.has(principal) };
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setSubmissionFee(newFee: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.submissionFee = newFee;
    return { ok: true, value: true };
  }

  submitLog(
    companyId: number,
    dataHash: Uint8Array,
    reportType: string,
    periodStart: number,
    periodEnd: number,
    metrics: string,
    emissionLevel: number,
    wasteAmount: number,
    location: string,
    currency: string,
    complianceStandard: string
  ): Result<number> {
    if (this.state.nextLogId >= this.state.maxLogs) return { ok: false, value: ERR_MAX_LOGS_EXCEEDED };
    if (companyId <= 0) return { ok: false, value: ERR_INVALID_COMPANY_ID };
    if (dataHash.length !== 32) return { ok: false, value: ERR_INVALID_DATA_HASH };
    if (!reportType || reportType.length > 50) return { ok: false, value: ERR_INVALID_REPORT_TYPE };
    if (periodStart <= 0 || periodEnd <= periodStart) return { ok: false, value: ERR_INVALID_PERIOD };
    if (metrics.length > 200) return { ok: false, value: ERR_INVALID_METRICS };
    if (emissionLevel < 0) return { ok: false, value: ERR_INVALID_EMISSION_LEVEL };
    if (wasteAmount < 0) return { ok: false, value: ERR_INVALID_WASTE_AMOUNT };
    if (!location || location.length > 100) return { ok: false, value: ERR_INVALID_LOCATION };
    if (!["STX", "USD", "BTC"].includes(currency)) return { ok: false, value: ERR_INVALID_CURRENCY };
    if (!["ISO14001", "EUETS", "RE100"].includes(complianceStandard)) return { ok: false, value: ERR_INVALID_COMPLIANCE_STANDARD };
    const hashKey = dataHash.toString();
    if (this.state.logsByHash.has(hashKey)) return { ok: false, value: ERR_LOG_ALREADY_EXISTS };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };
    this.stxTransfers.push({ amount: this.state.submissionFee, from: this.caller, to: this.state.authorityContract });
    const id = this.state.nextLogId;
    const log: Log = {
      companyId,
      dataHash,
      reportType,
      periodStart,
      periodEnd,
      metrics,
      timestamp: this.blockHeight,
      submitter: this.caller,
      status: false,
      emissionLevel,
      wasteAmount,
      location,
      currency,
      complianceStandard,
    };
    this.state.logs.set(id, log);
    this.state.logsByHash.set(hashKey, id);
    this.state.nextLogId++;
    return { ok: true, value: id };
  }

  getLog(id: number): Log | null {
    return this.state.logs.get(id) || null;
  }

  updateLog(id: number, updateMetrics: string, updateEmissionLevel: number, updateWasteAmount: number): Result<boolean> {
    const log = this.state.logs.get(id);
    if (!log) return { ok: false, value: false };
    if (log.submitter !== this.caller) return { ok: false, value: false };
    if (updateMetrics.length > 200) return { ok: false, value: false };
    if (updateEmissionLevel < 0) return { ok: false, value: false };
    if (updateWasteAmount < 0) return { ok: false, value: false };
    const updated: Log = {
      ...log,
      metrics: updateMetrics,
      emissionLevel: updateEmissionLevel,
      wasteAmount: updateWasteAmount,
      timestamp: this.blockHeight,
    };
    this.state.logs.set(id, updated);
    this.state.logUpdates.set(id, {
      updateMetrics,
      updateEmissionLevel,
      updateWasteAmount,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  getLogCount(): Result<number> {
    return { ok: true, value: this.state.nextLogId };
  }

  checkLogExistence(dataHash: Uint8Array): Result<boolean> {
    return { ok: true, value: this.state.logsByHash.has(dataHash.toString()) };
  }
}

describe("ComplianceLog", () => {
  let contract: ComplianceLogMock;

  beforeEach(() => {
    contract = new ComplianceLogMock();
    contract.reset();
  });

  it("submits a log successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(1);
    const result = contract.submitLog(
      1,
      dataHash,
      "Emissions",
      100,
      200,
      "CO2:100",
      100,
      50,
      "FactoryA",
      "STX",
      "ISO14001"
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);
    const log = contract.getLog(0);
    expect(log?.companyId).toBe(1);
    expect(log?.reportType).toBe("Emissions");
    expect(log?.periodStart).toBe(100);
    expect(log?.periodEnd).toBe(200);
    expect(log?.metrics).toBe("CO2:100");
    expect(log?.emissionLevel).toBe(100);
    expect(log?.wasteAmount).toBe(50);
    expect(log?.location).toBe("FactoryA");
    expect(log?.currency).toBe("STX");
    expect(log?.complianceStandard).toBe("ISO14001");
    expect(contract.stxTransfers).toEqual([{ amount: 500, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects duplicate log hashes", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(1);
    contract.submitLog(
      1,
      dataHash,
      "Emissions",
      100,
      200,
      "CO2:100",
      100,
      50,
      "FactoryA",
      "STX",
      "ISO14001"
    );
    const result = contract.submitLog(
      2,
      dataHash,
      "Waste",
      200,
      300,
      "Plastic:50",
      50,
      25,
      "PlantB",
      "USD",
      "EUETS"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_LOG_ALREADY_EXISTS);
  });

  it("rejects invalid company id", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(1);
    const result = contract.submitLog(
      0,
      dataHash,
      "Emissions",
      100,
      200,
      "CO2:100",
      100,
      50,
      "FactoryA",
      "STX",
      "ISO14001"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_COMPANY_ID);
  });

  it("rejects submission without authority contract", () => {
    const dataHash = new Uint8Array(32).fill(1);
    const result = contract.submitLog(
      1,
      dataHash,
      "Emissions",
      100,
      200,
      "CO2:100",
      100,
      50,
      "FactoryA",
      "STX",
      "ISO14001"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_VERIFIED);
  });

  it("rejects invalid data hash", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(31).fill(1);
    const result = contract.submitLog(
      1,
      dataHash,
      "Emissions",
      100,
      200,
      "CO2:100",
      100,
      50,
      "FactoryA",
      "STX",
      "ISO14001"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_DATA_HASH);
  });

  it("rejects invalid report type", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(1);
    const longType = "A".repeat(51);
    const result = contract.submitLog(
      1,
      dataHash,
      longType,
      100,
      200,
      "CO2:100",
      100,
      50,
      "FactoryA",
      "STX",
      "ISO14001"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_REPORT_TYPE);
  });

  it("updates a log successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(1);
    contract.submitLog(
      1,
      dataHash,
      "Emissions",
      100,
      200,
      "CO2:100",
      100,
      50,
      "FactoryA",
      "STX",
      "ISO14001"
    );
    const result = contract.updateLog(0, "CO2:150", 150, 75);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const log = contract.getLog(0);
    expect(log?.metrics).toBe("CO2:150");
    expect(log?.emissionLevel).toBe(150);
    expect(log?.wasteAmount).toBe(75);
    const update = contract.state.logUpdates.get(0);
    expect(update?.updateMetrics).toBe("CO2:150");
    expect(update?.updateEmissionLevel).toBe(150);
    expect(update?.updateWasteAmount).toBe(75);
    expect(update?.updater).toBe("ST1TEST");
  });

  it("rejects update for non-existent log", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.updateLog(99, "CO2:150", 150, 75);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update by non-submitter", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(1);
    contract.submitLog(
      1,
      dataHash,
      "Emissions",
      100,
      200,
      "CO2:100",
      100,
      50,
      "FactoryA",
      "STX",
      "ISO14001"
    );
    contract.caller = "ST3FAKE";
    const result = contract.updateLog(0, "CO2:150", 150, 75);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets submission fee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setSubmissionFee(1000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.submissionFee).toBe(1000);
    const dataHash = new Uint8Array(32).fill(1);
    contract.submitLog(
      1,
      dataHash,
      "Emissions",
      100,
      200,
      "CO2:100",
      100,
      50,
      "FactoryA",
      "STX",
      "ISO14001"
    );
    expect(contract.stxTransfers).toEqual([{ amount: 1000, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects submission fee change without authority contract", () => {
    const result = contract.setSubmissionFee(1000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct log count", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash1 = new Uint8Array(32).fill(1);
    const dataHash2 = new Uint8Array(32).fill(2);
    contract.submitLog(
      1,
      dataHash1,
      "Emissions",
      100,
      200,
      "CO2:100",
      100,
      50,
      "FactoryA",
      "STX",
      "ISO14001"
    );
    contract.submitLog(
      2,
      dataHash2,
      "Waste",
      200,
      300,
      "Plastic:50",
      50,
      25,
      "PlantB",
      "USD",
      "EUETS"
    );
    const result = contract.getLogCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks log existence correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(1);
    contract.submitLog(
      1,
      dataHash,
      "Emissions",
      100,
      200,
      "CO2:100",
      100,
      50,
      "FactoryA",
      "STX",
      "ISO14001"
    );
    const result = contract.checkLogExistence(dataHash);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const otherHash = new Uint8Array(32).fill(3);
    const result2 = contract.checkLogExistence(otherHash);
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("rejects log submission with max logs exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxLogs = 1;
    const dataHash1 = new Uint8Array(32).fill(1);
    contract.submitLog(
      1,
      dataHash1,
      "Emissions",
      100,
      200,
      "CO2:100",
      100,
      50,
      "FactoryA",
      "STX",
      "ISO14001"
    );
    const dataHash2 = new Uint8Array(32).fill(2);
    const result = contract.submitLog(
      2,
      dataHash2,
      "Waste",
      200,
      300,
      "Plastic:50",
      50,
      25,
      "PlantB",
      "USD",
      "EUETS"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_LOGS_EXCEEDED);
  });

  it("sets authority contract successfully", () => {
    const result = contract.setAuthorityContract("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2TEST");
  });

  it("rejects invalid authority contract", () => {
    const result = contract.setAuthorityContract("SP000000000000000000002Q6VF78");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });
});