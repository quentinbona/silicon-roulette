import { describe, expect, it } from "vitest";
import {
  createMemoryBank,
  injectMemoryBitFault,
  readMemoryByte,
  writeMemoryByte,
} from "./memory";

describe("addressable memory modes", () => {
  it("initializes and writes all 256 addresses in unprotected RAM", () => {
    let memory = createMemoryBank("unprotected", { 0: 12, 255: 254 });
    expect(memory.cells).toHaveLength(256);
    expect(readMemoryByte(memory, 0).value).toBe(12);
    expect(readMemoryByte(memory, 255).value).toBe(254);
    const updated = writeMemoryByte(memory, 255, 255);
    expect(readMemoryByte(updated, 255).value).toBe(255);
    expect(readMemoryByte(memory, 255).value).toBe(254);
  });

  it("encodes writes and corrects data or parity faults in protected RAM", () => {
    const pristine = createMemoryBank("protected", { 255: 0b1100_0011 });
    expect(pristine.cells).toHaveLength(256);
    expect(pristine.cells[255]).toHaveLength(13);

    const dataFault = injectMemoryBitFault(pristine, 255, 2);
    expect(readMemoryByte(dataFault, 255)).toMatchObject({
      value: 0b1100_0011,
      status: "corrected",
      correctedBit: 2,
    });

    const parityFault = injectMemoryBitFault(pristine, 255, 12);
    expect(readMemoryByte(parityFault, 255)).toMatchObject({
      value: 0b1100_0011,
      status: "corrected",
      correctedBit: 12,
    });
    expect(readMemoryByte(pristine, 255).status).toBe("intact");
  });

  it("blocks reads with detected double-bit errors and validates access", () => {
    const pristine = createMemoryBank("protected", { 3: 99 });
    const oneFault = injectMemoryBitFault(pristine, 3, 0);
    const twoFaults = injectMemoryBitFault(oneFault, 3, 1);
    expect(readMemoryByte(twoFaults, 3)).toMatchObject({ value: null, status: "detected" });
    expect(() => readMemoryByte(pristine, 256)).toThrow(RangeError);
    expect(() => writeMemoryByte(pristine, -1, 0)).toThrow(RangeError);
    expect(() => injectMemoryBitFault(pristine, 0, 13)).toThrow(RangeError);
    expect(() => injectMemoryBitFault(createMemoryBank("unprotected"), 0, 8)).toThrow(RangeError);
    expect(() => createMemoryBank("unprotected", { 0: 256 })).toThrow(RangeError);
  });
});
