import { describe, expect, it } from "vitest";
import {
  configureFaultSimulation,
  createFaultSimulation,
  injectTargetedFault,
  stepFaultSimulation,
} from "./faultEngine";
import { DEMO_PROGRAMS } from "./programs";
import type { FaultConfig } from "./faultTypes";
import type { CpuProgram } from "./types";

const arithmeticProgram: CpuProgram = {
  id: "arithmetic",
  name: "Arithmetic",
  description: "Test load, compute, and store propagation.",
  initialMemory: { 10: 24, 11: 18 },
  instructions: [
    { op: "LOAD", register: 0, address: 10 },
    { op: "LOAD", register: 1, address: 11 },
    { op: "ADD", destination: 0, source: 1 },
    { op: "STORE", register: 0, address: 12 },
    { op: "HALT" },
  ],
};

const oneStepConfig: FaultConfig = { probability: 0, seed: 7 };

describe("targeted fault injection", () => {
  it("records a RAM bit flip and tracks it through LOAD, ADD, and STORE", () => {
    const initial = createFaultSimulation(arithmeticProgram, oneStepConfig);
    const injected = injectTargetedFault(initial, { kind: "ram", address: 10 }, 0);
    expect(injected.cpu.ram[10]).toBe(25);
    expect(injected.faults[0]).toMatchObject({
      originalValue: 24,
      corruptedValue: 25,
      bit: 0,
      location: { kind: "ram", address: 10 },
      executionStep: 1,
      propagation: [],
    });
    expect(injected.outcome).toBe("silent-data-corruption");
    expect(injected.timeline).toContainEqual(expect.objectContaining({
      kind: "fault",
      executionStep: 1,
      location: { kind: "ram", address: 10 },
      bit: 0,
      originalValue: 24,
      corruptedValue: 25,
    }));

    let state = injected;
    for (let step = 0; step < 4; step += 1) state = stepFaultSimulation(state);
    expect(state.cpu.ram[12]).toBe(43);
    expect(state.referenceCpu.ram[12]).toBe(42);
    expect(state.faults[0].propagation).toEqual([
      expect.objectContaining({ executionStep: 1, instruction: "LOAD R0, [10]", from: "RAM[10]", to: "R0" }),
      expect.objectContaining({ executionStep: 3, instruction: "ADD R0, R1", from: "R0, R1", to: "R0" }),
      expect.objectContaining({ executionStep: 4, instruction: "STORE R0, [12]", from: "R0", to: "RAM[12]" }),
    ]);
    expect(state.outcome).toBe("silent-data-corruption");
    expect(state.timeline.filter((event) => event.kind === "instruction")).toHaveLength(4);
    expect(state.timeline.at(-1)).toMatchObject({
      kind: "instruction",
      instructionIndex: 3,
      instruction: "STORE R0, [12]",
      pcBefore: 3,
      pcAfter: 4,
      registersAfter: [43, 18],
      outcome: "silent-data-corruption",
    });
    expect(initial.cpu.ram[10]).toBe(24);
  });

  it("flips a targeted register bit and records its original and corrupted values", () => {
    const program: CpuProgram = {
      ...arithmeticProgram,
      instructions: [{ op: "ADD", destination: 0, source: 1 }, { op: "HALT" }],
    };
    const injected = injectTargetedFault(
      createFaultSimulation(program, oneStepConfig),
      { kind: "register", register: 1 },
      7,
    );
    expect(injected.cpu.registers).toEqual([0, 128]);
    expect(injected.faults[0]).toMatchObject({
      originalValue: 0,
      corruptedValue: 128,
      bit: 7,
      location: { kind: "register", register: 1 },
    });
    expect(stepFaultSimulation(injected).cpu.registers).toEqual([128, 128]);
  });

  it("rejects out-of-range fault bits and RAM addresses", () => {
    const state = createFaultSimulation(arithmeticProgram, oneStepConfig);
    expect(() => injectTargetedFault(state, { kind: "register", register: 0 }, 8)).toThrow(RangeError);
    expect(() => injectTargetedFault(state, { kind: "ram", address: 256 }, 0)).toThrow(RangeError);
  });
});

describe("seeded random injection", () => {
  it("repeats exactly for the same seed and probability", () => {
    const config = { probability: 1, seed: 0x1234_5678 };
    const first = stepFaultSimulation(createFaultSimulation(DEMO_PROGRAMS[0], config));
    const second = stepFaultSimulation(createFaultSimulation(DEMO_PROGRAMS[0], config));
    expect(first.faults).toEqual(second.faults);
    expect(first.cpu).toEqual(second.cpu);
    expect(first.randomState).toBe(second.randomState);
    expect(first.faults).toHaveLength(1);
    const [fault] = first.faults;
    expect(fault.executionStep).toBe(1);
    expect(fault.bit).toBeGreaterThanOrEqual(0);
    expect(fault.bit).toBeLessThanOrEqual(7);
    expect(fault.corruptedValue).toBe(fault.originalValue ^ (1 << fault.bit));
    if (fault.location.kind === "ram") {
      expect(fault.location.address).toBeGreaterThanOrEqual(0);
      expect(fault.location.address).toBeLessThan(256);
    } else {
      expect([0, 1]).toContain(fault.location.register);
    }
  });

  it("injects no random faults at zero probability", () => {
    const next = stepFaultSimulation(createFaultSimulation(DEMO_PROGRAMS[0], oneStepConfig));
    expect(next.faults).toHaveLength(0);
    expect(next.outcome).toBe("normal");
  });

  it("accepts probability and seed changes without resetting the CPU", () => {
    const initial = createFaultSimulation(DEMO_PROGRAMS[0], oneStepConfig);
    const stepped = stepFaultSimulation(initial);
    const configured = configureFaultSimulation(stepped, { probability: 1, seed: 99 });
    expect(configured.cpu).toEqual(stepped.cpu);
    expect(configured.executionStep).toBe(1);
    expect(configured.randomState).not.toBe(stepped.randomState);
    expect(() => configureFaultSimulation(initial, { probability: 1.1, seed: 1 })).toThrow(RangeError);
    expect(() => configureFaultSimulation(initial, { probability: 0.1, seed: -1 })).toThrow(RangeError);
  });
});

describe("simulation outcomes", () => {
  it("reports normal execution when the state matches the clean reference", () => {
    const next = stepFaultSimulation(createFaultSimulation(DEMO_PROGRAMS[0], oneStepConfig));
    expect(next.outcome).toBe("normal");
    expect(next.cpu.registers).toEqual(next.referenceCpu.registers);
  });

  it("reports simulator-detected control-flow divergence without calling it a hardware diagnosis", () => {
    const branchProgram: CpuProgram = {
      id: "branch",
      name: "Branch",
      description: "A fault changes the zero-branch decision.",
      initialMemory: { 10: 1, 11: 9 },
      instructions: [
        { op: "LOAD", register: 0, address: 10 },
        { op: "JZ", target: 4 },
        { op: "LOAD", register: 1, address: 11 },
        { op: "JMP", target: 4 },
        { op: "HALT" },
      ],
    };
    let state = injectTargetedFault(
      createFaultSimulation(branchProgram, oneStepConfig),
      { kind: "ram", address: 10 },
      0,
    );
    state = stepFaultSimulation(state);
    state = stepFaultSimulation(state);
    expect(state.outcome).toBe("detected-error");
    expect(state.cpu.pc).toBe(4);
    expect(state.referenceCpu.pc).toBe(2);
    expect(state.faults[0].propagation).toContainEqual(
      expect.objectContaining({ kind: "control", from: "Z flag", to: "program counter" }),
    );
  });

  it("stops and labels an invalid program counter as invalid execution", () => {
    const state = createFaultSimulation(DEMO_PROGRAMS[0], oneStepConfig);
    const invalid = {
      ...state,
      cpu: { ...state.cpu, pc: 99 },
    };
    const result = stepFaultSimulation(invalid);
    expect(result.outcome).toBe("invalid-execution");
    expect(result.executionError).toContain("Program counter 99");
    expect(result.executionStep).toBe(0);
    expect(result.timeline).toContainEqual(expect.objectContaining({
      kind: "diagnostic",
      message: "Program counter 99 is outside the instruction memory.",
    }));
  });

  it("resets a zero seed to a deterministic non-zero random stream", () => {
    const withZeroSeed = createFaultSimulation(DEMO_PROGRAMS[0], { probability: 1, seed: 0 });
    const first = stepFaultSimulation(withZeroSeed);
    const second = stepFaultSimulation(createFaultSimulation(DEMO_PROGRAMS[0], { probability: 1, seed: 0 }));
    expect(first.faults).toEqual(second.faults);
    expect(first.randomState).not.toBe(0);
  });
});
