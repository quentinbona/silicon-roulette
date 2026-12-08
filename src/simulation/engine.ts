import {
  decodeSecded,
  encodeSecded,
  flipDataBits,
  flipEncodedDataBits,
} from "./ecc";
import type { SimulationInput, SimulationResult } from "./types";

const BYTE_MASK = 0xff;

export function runSimulation({
  operands,
  faultBits = [],
}: SimulationInput): SimulationResult {
  const [left, right] = operands;
  validateByte(left, "First operand");
  validateByte(right, "Second operand");
  validateFaultBits(faultBits);

  const sum = left + right;
  const expectedValue = sum & BYTE_MASK;
  const conventionalValue = flipDataBits(expectedValue, faultBits);
  const decoded = decodeSecded(flipEncodedDataBits(encodeSecded(expectedValue), faultBits));

  return {
    operands: [left, right],
    expectedValue,
    carry: sum > BYTE_MASK,
    faultBits: [...faultBits],
    conventionalValue,
    conventionalStatus: conventionalValue === expectedValue ? "intact" : "corrupted",
    protectedValue: decoded.status === "detected" ? null : decoded.value,
    protectedStatus: decoded.status,
    syndrome: decoded.syndrome,
  };
}

function validateByte(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0 || value > BYTE_MASK) {
    throw new RangeError(`${label} must be an integer from 0 to 255.`);
  }
}

function validateFaultBits(bits: readonly number[]): void {
  if (
    bits.length > 2 ||
    bits.some((bit) => !Number.isInteger(bit) || bit < 0 || bit > 7) ||
    new Set(bits).size !== bits.length
  ) {
    throw new RangeError("Choose one or two distinct data bits from 0 to 7.");
  }
}
