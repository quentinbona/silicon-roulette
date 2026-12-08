import { describe, expect, it } from "vitest";
import { decodeSecded, encodeSecded, SECDED_CODEWORD_BITS } from "./secded";

describe("extended Hamming SECDED (13,8)", () => {
  it("round-trips every byte and corrects every single-bit position", () => {
    for (let value = 0; value < 256; value += 1) {
      const codeword = encodeSecded(value);
      expect(codeword).toHaveLength(SECDED_CODEWORD_BITS);
      expect(decodeSecded(codeword)).toMatchObject({
        value,
        status: "intact",
        syndrome: 0,
        correctedBit: null,
      });
      for (const parityPosition of [1, 2, 4, 8]) {
        let parity = 0;
        for (let position = 1; position <= 12; position += 1) {
          if ((position & parityPosition) !== 0) parity ^= codeword[position - 1];
        }
        expect(parity).toBe(0);
      }
      expect(codeword.reduce((parity, bit) => parity ^ bit, 0)).toBe(0);

      for (let bit = 0; bit < SECDED_CODEWORD_BITS; bit += 1) {
        const corrupted = [...codeword];
        corrupted[bit] ^= 1;
        expect(decodeSecded(corrupted)).toMatchObject({
          value,
          status: "corrected",
          correctedBit: bit,
        });
      }
    }
  });

  it("detects every double-bit combination for every byte", () => {
    for (let value = 0; value < 256; value += 1) {
      const codeword = encodeSecded(value);
      for (let first = 0; first < SECDED_CODEWORD_BITS; first += 1) {
        for (let second = first + 1; second < SECDED_CODEWORD_BITS; second += 1) {
          const corrupted = [...codeword];
          corrupted[first] ^= 1;
          corrupted[second] ^= 1;
          expect(decodeSecded(corrupted)).toMatchObject({
            value: null,
            status: "detected",
            correctedBit: null,
          });
        }
      }
    }
  });

  it("documents miscorrection and undetected corruption beyond two bit errors", () => {
    const original = encodeSecded(0b1010_0101);
    const tripleFault = [...original];
    for (const bit of [0, 1, 2]) tripleFault[bit] ^= 1;
    expect(decodeSecded(tripleFault)).toMatchObject({
      value: 0b1010_0100,
      status: "corrected",
    });

    const fourFaults = [...original];
    for (const bit of [0, 1, 3, 6]) fourFaults[bit] ^= 1;
    expect(decodeSecded(fourFaults)).toMatchObject({
      value: 0b1010_1101,
      status: "intact",
    });
  });

  it("rejects non-byte values and malformed codewords", () => {
    expect(() => encodeSecded(-1)).toThrow(RangeError);
    expect(() => encodeSecded(256)).toThrow(RangeError);
    expect(() => decodeSecded([0, 1])).toThrow(RangeError);
    expect(() => decodeSecded(Array<number>(13).fill(2))).toThrow(RangeError);
  });
});
