import { describe, expect, it } from "vitest";
import {
  compareMemoryModes,
  createSeededMemoryScenario,
  isParityCodewordBit,
} from "./memoryComparison";
import type { MemoryFaultScenario } from "./memoryComparison";

describe("protected and unprotected memory comparison", () => {
  it("corrects a data-bit fault while unprotected memory silently changes", () => {
    const scenario: MemoryFaultScenario = {
      kind: "targeted",
      address: 12,
      dataValue: 0b1010_0101,
      seed: 1,
      faults: [{ codewordBit: 2, executionStep: 1 }],
    };
    const result = compareMemoryModes(scenario);
    expect(result.unprotected).toMatchObject({ value: 0b1010_0100, outcome: "silent-corruption" });
    expect(result.protected).toMatchObject({
      value: scenario.dataValue,
      outcome: "corrected",
      decoderStatus: "corrected",
      correctedBit: 2,
    });
  });

  it("allows faults in parity bits and corrects them without changing unprotected data", () => {
    const scenario: MemoryFaultScenario = {
      kind: "targeted",
      address: 7,
      dataValue: 173,
      seed: 2,
      faults: [{ codewordBit: 0, executionStep: 1 }],
    };
    const result = compareMemoryModes(scenario);
    expect(isParityCodewordBit(0)).toBe(true);
    expect(result.unprotected).toMatchObject({ value: 173, outcome: "intact", appliedDataBits: [] });
    expect(result.protected).toMatchObject({ value: 173, outcome: "corrected", correctedBit: 0 });
  });

  it("identifies each parity and data codeword position", () => {
    const parityPositions = new Set([0, 1, 3, 7, 12]);
    for (let bit = 0; bit < 13; bit += 1) {
      expect(isParityCodewordBit(bit)).toBe(parityPositions.has(bit));
    }
  });

  it("detects two faults in protected memory under the same scenario", () => {
    const scenario: MemoryFaultScenario = {
      kind: "targeted",
      address: 42,
      dataValue: 173,
      seed: 3,
      faults: [
        { codewordBit: 2, executionStep: 1 },
        { codewordBit: 0, executionStep: 2 },
      ],
    };
    const result = compareMemoryModes(scenario);
    expect(result.scenario).toEqual(scenario);
    expect(result.unprotected.outcome).toBe("silent-corruption");
    expect(result.protected).toMatchObject({
      value: null,
      outcome: "detected",
      decoderStatus: "detected",
    });
  });

  it("uses the same reproducible seeded scenario for both memory modes", () => {
    const firstScenario = createSeededMemoryScenario(42, 0x1234_5678, 2, 10);
    const secondScenario = createSeededMemoryScenario(42, 0x1234_5678, 2, 10);
    expect(firstScenario).toEqual(secondScenario);
    expect(firstScenario.faults).toHaveLength(2);
    expect(firstScenario.faults[0].codewordBit).not.toBe(firstScenario.faults[1].codewordBit);

    const result = compareMemoryModes(firstScenario);
    expect(result.scenario.faults).toEqual(firstScenario.faults);
    expect(result.protected.mode).toBe("protected");
    expect(result.unprotected.mode).toBe("unprotected");
  });

  it("classifies multi-bit miscorrection and undetected patterns honestly", () => {
    const tripleFault: MemoryFaultScenario = {
      kind: "targeted",
      address: 0,
      dataValue: 0b1010_0101,
      seed: 9,
      faults: [0, 1, 2].map((codewordBit, index) => ({ codewordBit, executionStep: index + 1 })),
    };
    expect(compareMemoryModes(tripleFault).protected).toMatchObject({
      value: 0b1010_0100,
      outcome: "miscorrected",
    });

    const fourFaults: MemoryFaultScenario = {
      ...tripleFault,
      faults: [0, 1, 3, 6].map((codewordBit, index) => ({ codewordBit, executionStep: index + 1 })),
    };
    expect(compareMemoryModes(fourFaults).protected).toMatchObject({
      value: 0b1010_1101,
      outcome: "undetected-corruption",
    });
  });

  it("rejects invalid fault positions and scenario parameters", () => {
    expect(() => createSeededMemoryScenario(256, 1, 1)).toThrow(RangeError);
    expect(() => createSeededMemoryScenario(1, -1, 1)).toThrow(RangeError);
    expect(() => createSeededMemoryScenario(1, 1, 14)).toThrow(RangeError);
    expect(() => createSeededMemoryScenario(1, 1, 1, 256)).toThrow(RangeError);
    expect(() => isParityCodewordBit(13)).toThrow(RangeError);
    expect(() => compareMemoryModes({
      kind: "targeted",
      address: 0,
      dataValue: 1,
      seed: 1,
      faults: [{ codewordBit: 13, executionStep: 1 }],
    })).toThrow(RangeError);
  });
});
