import { decodeSecded, encodeSecded, SECDED_CODEWORD_BITS } from "./secded";
import type { SecdedStatus } from "./secded";
import { RAM_SIZE } from "./types";

export type UnprotectedMemory = {
  mode: "unprotected";
  cells: number[];
};

export type ProtectedMemory = {
  mode: "protected";
  cells: number[][];
};

export type MemoryBank = UnprotectedMemory | ProtectedMemory;

export type UnprotectedMemoryRead = {
  mode: "unprotected";
  value: number;
  status: "unprotected";
  syndrome: 0;
  correctedBit: null;
};

export type ProtectedMemoryRead = {
  mode: "protected";
  value: number | null;
  status: SecdedStatus;
  syndrome: number;
  correctedBit: number | null;
};

export type MemoryRead = UnprotectedMemoryRead | ProtectedMemoryRead;

export function createMemoryBank(
  mode: "unprotected",
  initialValues?: Readonly<Record<number, number>>,
): UnprotectedMemory;
export function createMemoryBank(
  mode: "protected",
  initialValues?: Readonly<Record<number, number>>,
): ProtectedMemory;
export function createMemoryBank(
  mode: MemoryBank["mode"],
  initialValues: Readonly<Record<number, number>> = {},
): MemoryBank {
  if (mode === "unprotected") {
    const cells = Array<number>(RAM_SIZE).fill(0);
    for (const [addressText, value] of Object.entries(initialValues)) {
      const address = Number(addressText);
      validateAddress(address);
      validateByte(value);
      cells[address] = value;
    }
    return { mode, cells };
  }

  const cells = Array.from({ length: RAM_SIZE }, () => encodeSecded(0));
  for (const [addressText, value] of Object.entries(initialValues)) {
    const address = Number(addressText);
    validateAddress(address);
    validateByte(value);
    cells[address] = encodeSecded(value);
  }
  return { mode, cells };
}

export function readMemoryByte(memory: UnprotectedMemory, address: number): UnprotectedMemoryRead;
export function readMemoryByte(memory: ProtectedMemory, address: number): ProtectedMemoryRead;
export function readMemoryByte(memory: MemoryBank, address: number): MemoryRead {
  validateAddress(address);
  if (memory.mode === "unprotected") {
    return {
      mode: memory.mode,
      value: memory.cells[address],
      status: "unprotected",
      syndrome: 0,
      correctedBit: null,
    };
  }

  return { mode: memory.mode, ...decodeSecded(memory.cells[address]) };
}

export function writeMemoryByte(memory: UnprotectedMemory, address: number, value: number): UnprotectedMemory;
export function writeMemoryByte(memory: ProtectedMemory, address: number, value: number): ProtectedMemory;
export function writeMemoryByte(memory: MemoryBank, address: number, value: number): MemoryBank {
  validateAddress(address);
  validateByte(value);
  if (memory.mode === "unprotected") {
    const cells = [...memory.cells];
    cells[address] = value;
    return { mode: memory.mode, cells };
  }

  const cells = [...memory.cells];
  cells[address] = encodeSecded(value);
  return { mode: memory.mode, cells };
}

export function injectMemoryBitFault(memory: UnprotectedMemory, address: number, bit: number): UnprotectedMemory;
export function injectMemoryBitFault(memory: ProtectedMemory, address: number, bit: number): ProtectedMemory;
export function injectMemoryBitFault(
  memory: MemoryBank,
  address: number,
  bit: number,
): MemoryBank {
  validateAddress(address);
  const maximumBit = memory.mode === "protected" ? SECDED_CODEWORD_BITS - 1 : 7;
  if (!Number.isInteger(bit) || bit < 0 || bit > maximumBit) {
    throw new RangeError(`Bit index must be from 0 to ${maximumBit} for ${memory.mode} memory.`);
  }

  if (memory.mode === "unprotected") {
    const cells = [...memory.cells];
    cells[address] ^= 1 << bit;
    return { mode: memory.mode, cells };
  }

  const cells = [...memory.cells];
  const word = [...cells[address]];
  word[bit] ^= 1;
  cells[address] = word;
  return { mode: memory.mode, cells };
}

function validateAddress(address: number): void {
  if (!Number.isInteger(address) || address < 0 || address >= RAM_SIZE) {
    throw new RangeError(`RAM address must be an integer from 0 to ${RAM_SIZE - 1}.`);
  }
}

function validateByte(value: number): void {
  if (!Number.isInteger(value) || value < 0 || value > 0xff) {
    throw new RangeError("Memory values must be integers from 0 to 255.");
  }
}
