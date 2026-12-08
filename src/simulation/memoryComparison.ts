import {
  SECDED_CODEWORD_BITS,
  SECDED_DATA_POSITIONS,
  SECDED_PARITY_POSITIONS,
} from "./secded";
import type { SecdedStatus } from "./secded";
import { createMemoryBank, injectMemoryBitFault, readMemoryByte } from "./memory";
import { nextRandom, normalizeSeed } from "./random";
import { RAM_SIZE } from "./types";

const UINT32_MAX = 0xffff_ffff;

export type MemoryFault = {
  codewordBit: number;
  executionStep: number;
};

export type MemoryFaultScenario = {
  kind: "seeded" | "targeted";
  address: number;
  dataValue: number;
  seed: number;
  faults: MemoryFault[];
};

export type SeededMemoryScenario = MemoryFaultScenario & { kind: "seeded" };

export type UnprotectedMemoryResult = {
  mode: "unprotected";
  value: number;
  outcome: "intact" | "silent-corruption";
  appliedDataBits: number[];
};

export type ProtectedMemoryOutcome =
  | "intact"
  | "corrected"
  | "detected"
  | "miscorrected"
  | "undetected-corruption";

export type ProtectedMemoryResult = {
  mode: "protected";
  value: number | null;
  outcome: ProtectedMemoryOutcome;
  decoderStatus: SecdedStatus;
  syndrome: number;
  correctedBit: number | null;
  receivedCodeword: number[];
};

export type MemoryComparisonResult = {
  scenario: MemoryFaultScenario;
  expectedValue: number;
  unprotected: UnprotectedMemoryResult;
  protected: ProtectedMemoryResult;
};

export function createSeededMemoryScenario(
  dataValue: number,
  seed: number,
  faultCount: number,
  address = 10,
): SeededMemoryScenario {
  validateScenarioValues(dataValue, seed, faultCount, address);

  const availableBits = Array.from({ length: SECDED_CODEWORD_BITS }, (_, bit) => bit);
  let randomState = normalizeSeed(seed);
  for (let index = availableBits.length - 1; index > 0; index -= 1) {
    const [random, nextState] = nextRandom(randomState);
    randomState = nextState;
    const swapIndex = Math.floor(random * (index + 1));
    [availableBits[index], availableBits[swapIndex]] = [availableBits[swapIndex], availableBits[index]];
  }

  return {
    kind: "seeded",
    address,
    dataValue,
    seed,
    faults: availableBits.slice(0, faultCount).map((codewordBit, index) => ({
      codewordBit,
      executionStep: index + 1,
    })),
  };
}

export function compareMemoryModes(scenario: MemoryFaultScenario): MemoryComparisonResult {
  validateScenario(scenario);

  let protectedMemory = createMemoryBank("protected", { [scenario.address]: scenario.dataValue });
  let unprotectedMemory = createMemoryBank("unprotected", { [scenario.address]: scenario.dataValue });
  const appliedDataBits: number[] = [];

  for (const fault of scenario.faults) {
    protectedMemory = injectMemoryBitFault(protectedMemory, scenario.address, fault.codewordBit);
    const dataBit = SECDED_DATA_POSITIONS.findIndex((position) => position === fault.codewordBit + 1);
    if (dataBit !== -1) {
      unprotectedMemory = injectMemoryBitFault(unprotectedMemory, scenario.address, dataBit);
      appliedDataBits.push(dataBit);
    }
  }

  const protectedRead = readMemoryByte(protectedMemory, scenario.address);
  const unprotectedRead = readMemoryByte(unprotectedMemory, scenario.address);
  const protectedOutcome = getProtectedOutcome(
    scenario.dataValue,
    protectedRead.status,
    protectedRead.value,
  );
  const receivedCodeword = protectedMemory.cells[scenario.address];
  const resultScenario: MemoryFaultScenario = {
    ...scenario,
    faults: scenario.faults.map((fault) => ({ ...fault })),
  };

  return {
    scenario: resultScenario,
    expectedValue: scenario.dataValue,
    unprotected: {
      mode: "unprotected",
      value: unprotectedRead.value,
      outcome: unprotectedRead.value === scenario.dataValue ? "intact" : "silent-corruption",
      appliedDataBits,
    },
    protected: {
      mode: "protected",
      value: protectedOutcome === "detected" ? null : protectedRead.value,
      outcome: protectedOutcome,
      decoderStatus: protectedRead.status,
      syndrome: protectedRead.syndrome,
      correctedBit: protectedRead.correctedBit,
      receivedCodeword,
    },
  };
}

export function isParityCodewordBit(bit: number): boolean {
  if (!Number.isInteger(bit) || bit < 0 || bit >= SECDED_CODEWORD_BITS) {
    throw new RangeError(`Codeword bit index must be from 0 to ${SECDED_CODEWORD_BITS - 1}.`);
  }
  return [
    ...SECDED_PARITY_POSITIONS,
    SECDED_CODEWORD_BITS,
  ].some((position) => position === bit + 1);
}

function getProtectedOutcome(
  expectedValue: number,
  decoderStatus: SecdedStatus,
  decodedValue: number | null,
): ProtectedMemoryOutcome {
  if (decoderStatus === "detected") return "detected";
  if (decodedValue === expectedValue) {
    return decoderStatus === "corrected" ? "corrected" : "intact";
  }
  return decoderStatus === "corrected" ? "miscorrected" : "undetected-corruption";
}

function validateScenario(scenario: MemoryFaultScenario): void {
  validateScenarioValues(
    scenario.dataValue,
    scenario.seed,
    scenario.faults.length,
    scenario.address,
  );
  for (const fault of scenario.faults) {
    if (!Number.isInteger(fault.codewordBit) || fault.codewordBit < 0 || fault.codewordBit >= SECDED_CODEWORD_BITS) {
      throw new RangeError(`Codeword bit index must be from 0 to ${SECDED_CODEWORD_BITS - 1}.`);
    }
    if (!Number.isInteger(fault.executionStep) || fault.executionStep < 1) {
      throw new RangeError("Fault execution steps must be positive integers.");
    }
  }
}

function validateScenarioValues(dataValue: number, seed: number, faultCount: number, address: number): void {
  if (!Number.isInteger(dataValue) || dataValue < 0 || dataValue > 0xff) {
    throw new RangeError("Memory value must be an integer from 0 to 255.");
  }
  if (!Number.isInteger(seed) || seed < 0 || seed > UINT32_MAX) {
    throw new RangeError(`Seed must be an unsigned 32-bit integer from 0 to ${UINT32_MAX}.`);
  }
  if (!Number.isInteger(faultCount) || faultCount < 0 || faultCount > SECDED_CODEWORD_BITS) {
    throw new RangeError(`Fault count must be an integer from 0 to ${SECDED_CODEWORD_BITS}.`);
  }
  if (!Number.isInteger(address) || address < 0 || address >= RAM_SIZE) {
    throw new RangeError(`RAM address must be an integer from 0 to ${RAM_SIZE - 1}.`);
  }
}
