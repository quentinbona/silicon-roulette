import { describe, expect, it } from "vitest";
import { decodeSecded, encodeSecded } from "./ecc";
import { runSimulation } from "./engine";

describe("SECDED encoding", () => {
  it("round-trips every byte", () => {
    for (let value = 0; value < 256; value += 1) {
      expect(decodeSecded(encodeSecded(value))).toMatchObject({
        value,
        status: "intact",
        syndrome: 0,
      });
    }
  });

  it("corrects a flipped bit and detects two flipped bits", () => {
    const pristine = encodeSecded(0b1010_0101);
    const singleFault = [...pristine];
    singleFault[5] ^= 1;
    expect(decodeSecded(singleFault)).toMatchObject({
      value: 0b1010_0101,
      status: "corrected",
    });

    const doubleFault = [...pristine];
    doubleFault[5] ^= 1;
    doubleFault[8] ^= 1;
    expect(decodeSecded(doubleFault).status).toBe("detected");
  });

  it("corrects every single-bit error and detects every double-bit error", () => {
    const pristine = encodeSecded(0b1010_0101);

    for (let first = 0; first < pristine.length; first += 1) {
      const singleFault = [...pristine];
      singleFault[first] ^= 1;
      expect(decodeSecded(singleFault)).toMatchObject({
        value: 0b1010_0101,
        status: "corrected",
      });

      for (let second = first + 1; second < pristine.length; second += 1) {
        const doubleFault = [...pristine];
        doubleFault[first] ^= 1;
        doubleFault[second] ^= 1;
        expect(decodeSecded(doubleFault).status).toBe("detected");
      }
    }
  });

  it("corrects a flipped overall parity bit", () => {
    const codeword = encodeSecded(0b1100_0011);
    codeword[12] ^= 1;
    expect(decodeSecded(codeword)).toMatchObject({
      value: 0b1100_0011,
      status: "corrected",
    });
  });
});

describe("runSimulation", () => {
  it("shows a single-bit fault corrupting conventional memory while ECC corrects it", () => {
    expect(runSimulation({ operands: [13, 29], faultBits: [0] })).toMatchObject({
      expectedValue: 42,
      conventionalValue: 43,
      conventionalStatus: "corrupted",
      protectedValue: 42,
      protectedStatus: "corrected",
    });
  });

  it("marks double-bit corruption as detected and uncorrectable", () => {
    expect(runSimulation({ operands: [13, 29], faultBits: [0, 1] })).toMatchObject({
      conventionalValue: 41,
      protectedValue: null,
      protectedStatus: "detected",
    });
  });

  it("rejects invalid operands and duplicate or out-of-range fault bits", () => {
    expect(() => runSimulation({ operands: [256, 1] })).toThrow(RangeError);
    expect(() => runSimulation({ operands: [1, 2], faultBits: [2, 2] })).toThrow(RangeError);
    expect(() => runSimulation({ operands: [1, 2], faultBits: [8] })).toThrow(RangeError);
  });

  it("wraps the byte result and records carry out", () => {
    expect(runSimulation({ operands: [255, 1] })).toMatchObject({
      expectedValue: 0,
      carry: true,
    });
  });
});
