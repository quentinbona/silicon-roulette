import { describe, expect, it } from "vitest";
import { createCpu, runCpu, stepCpu } from "./engine";
import { DEMO_PROGRAMS } from "./programs";
import type { CpuProgram, Instruction } from "./types";

const oneInstructionProgram = (instruction: Instruction): CpuProgram => ({
  id: "test",
  name: "Test",
  description: "Program used to test one instruction.",
  initialMemory: { 10: 5, 11: 3 },
  instructions: [instruction, { op: "HALT" }],
});

describe("LOAD", () => {
  it("loads an addressed RAM byte and updates zero/negative flags", () => {
    let cpu = createCpu(oneInstructionProgram({ op: "LOAD", register: 0, address: 10 }));
    cpu = stepCpu(cpu);
    expect(cpu.registers).toEqual([5, 0]);
    expect(cpu.pc).toBe(1);
    expect(cpu.flags).toEqual({ zero: false, negative: false, carry: false, overflow: false });

    cpu = createCpu({
      ...oneInstructionProgram({ op: "LOAD", register: 0, address: 10 }),
      initialMemory: { 10: 0x80 },
    });
    expect(stepCpu(cpu).flags).toMatchObject({ negative: true, zero: false });
  });

  it("clears arithmetic flags", () => {
    const cpu = createCpu(oneInstructionProgram({ op: "LOAD", register: 0, address: 10 }));
    const stateWithFlags = { ...cpu, flags: { zero: false, negative: true, carry: true, overflow: true } };
    expect(stepCpu(stateWithFlags).flags).toEqual({
      zero: false,
      negative: false,
      carry: false,
      overflow: false,
    });
  });
});

describe("STORE", () => {
  it("stores a register byte to RAM and preserves flags", () => {
    const cpu = createCpu(oneInstructionProgram({ op: "STORE", register: 0, address: 12 }));
    const state = {
      ...cpu,
      registers: [42, 0] as [number, number],
      flags: { zero: false, negative: true, carry: true, overflow: false },
    };
    const next = stepCpu(state);
    expect(next.ram[12]).toBe(42);
    expect(next.flags).toEqual(state.flags);
    expect(next.pc).toBe(1);
  });
});

describe("ADD", () => {
  it("adds bytes and wraps modulo 256", () => {
    const cpu = createCpu(oneInstructionProgram({ op: "ADD", destination: 0, source: 1 }));
    const state = { ...cpu, registers: [250, 10] as [number, number] };
    const next = stepCpu(state);
    expect(next.registers[0]).toBe(4);
    expect(next.flags).toEqual({ zero: false, negative: false, carry: true, overflow: false });
  });

  it("sets zero and signed overflow flags", () => {
    const cpu = createCpu(oneInstructionProgram({ op: "ADD", destination: 0, source: 1 }));
    const zero = stepCpu({ ...cpu, registers: [255, 1] });
    expect(zero.registers[0]).toBe(0);
    expect(zero.flags).toMatchObject({ zero: true, carry: true, overflow: false });

    const overflow = stepCpu({ ...cpu, registers: [127, 1] });
    expect(overflow.registers[0]).toBe(128);
    expect(overflow.flags).toMatchObject({ negative: true, overflow: true, carry: false });
  });
});

describe("SUB", () => {
  it("subtracts bytes and wraps underflow", () => {
    const cpu = createCpu(oneInstructionProgram({ op: "SUB", destination: 0, source: 1 }));
    const next = stepCpu({ ...cpu, registers: [3, 5] });
    expect(next.registers[0]).toBe(254);
    expect(next.flags).toEqual({ zero: false, negative: true, carry: true, overflow: false });
  });

  it("sets zero and signed overflow flags", () => {
    const cpu = createCpu(oneInstructionProgram({ op: "SUB", destination: 0, source: 1 }));
    expect(stepCpu({ ...cpu, registers: [5, 5] })).toMatchObject({
      registers: [0, 5],
      flags: { zero: true, negative: false, carry: false, overflow: false },
    });
    expect(stepCpu({ ...cpu, registers: [128, 1] }).flags.overflow).toBe(true);
  });
});

describe("JMP and JZ", () => {
  it("jumps unconditionally to an absolute instruction index", () => {
    const program = {
      ...oneInstructionProgram({ op: "JMP", target: 2 }),
      instructions: [
        { op: "JMP", target: 2 },
        { op: "LOAD", register: 0, address: 10 },
        { op: "HALT" },
      ] as const,
    };
    expect(stepCpu(createCpu(program)).pc).toBe(2);
  });

  it("takes JZ only when the zero flag is set", () => {
    const program = {
      ...oneInstructionProgram({ op: "JZ", target: 2 }),
      instructions: [
        { op: "JZ", target: 2 },
        { op: "LOAD", register: 0, address: 10 },
        { op: "HALT" },
      ] as const,
    };
    const cpu = createCpu(program);
    expect(stepCpu(cpu).pc).toBe(1);
    const zeroState = { ...cpu, flags: { zero: true, negative: false, carry: true, overflow: true } };
    const branched = stepCpu(zeroState);
    expect(branched.pc).toBe(2);
    expect(branched.flags).toEqual(zeroState.flags);
    expect(stepCpu(zeroState).flags).toEqual(zeroState.flags);
  });

  it("JMP preserves status flags", () => {
    const cpu = createCpu({
      ...oneInstructionProgram({ op: "JMP", target: 1 }),
      instructions: [{ op: "JMP", target: 1 }, { op: "HALT" }],
    });
    const state = { ...cpu, flags: { zero: true, negative: true, carry: true, overflow: true } };
    expect(stepCpu(state).flags).toEqual(state.flags);
  });
});

describe("HALT, reset, and program boundaries", () => {
  it("halts at HALT and further steps leave the state unchanged", () => {
    const cpu = createCpu(oneInstructionProgram({ op: "HALT" }));
    const halted = stepCpu(cpu);
    expect(halted).toMatchObject({ pc: 0, halted: true, haltReason: "instruction" });
    expect(stepCpu(halted)).toBe(halted);
  });

  it("halts naturally at program end and handles empty programs", () => {
    const program = {
      ...oneInstructionProgram({ op: "LOAD", register: 0, address: 10 }),
      instructions: [{ op: "LOAD", register: 0, address: 10 }] as const,
    };
    expect(stepCpu(createCpu(program))).toMatchObject({ pc: 1, halted: true, haltReason: "program-end" });
    expect(createCpu({ ...program, instructions: [] })).toMatchObject({
      pc: 0,
      halted: true,
      haltReason: "program-end",
    });
  });

  it("can reset a mutated demonstration state from its original program", () => {
    const program = DEMO_PROGRAMS[0];
    const fresh = createCpu(program);
    const changed = stepCpu(stepCpu(fresh));
    const reset = createCpu(program);
    expect(changed.registers).not.toEqual(reset.registers);
    expect(reset).toMatchObject({ registers: [0, 0], pc: 0, halted: false });
    expect(reset.ram[10]).toBe(24);
  });

  it("runs a bounded countdown loop and preserves the original state", () => {
    const start = createCpu(DEMO_PROGRAMS[1]);
    const finished = runCpu(start);
    expect(finished).toMatchObject({ halted: true, haltReason: "instruction", registers: [0, 1] });
    expect(finished.ram[12]).toBe(0);
    expect(start.pc).toBe(0);
  });

  it("stops a non-terminating program at the step limit", () => {
    const loop = createCpu({
      ...DEMO_PROGRAMS[0],
      instructions: [{ op: "JMP", target: 0 }],
    });
    expect(runCpu(loop, 4)).toMatchObject({ pc: 0, halted: false });
    expect(() => runCpu(loop, 0)).toThrow(RangeError);
  });
});

describe("address and program validation", () => {
  it("accepts the first and last RAM address", () => {
    const program: CpuProgram = {
      ...oneInstructionProgram({ op: "LOAD", register: 0, address: 0 }),
      initialMemory: { 0: 12, 255: 255 },
      instructions: [
        { op: "LOAD", register: 0, address: 255 },
        { op: "HALT" },
      ],
    };
    expect(stepCpu(createCpu(program)).registers[0]).toBe(255);
  });

  it("rejects invalid addresses, values, and jump targets", () => {
    expect(() => createCpu({
      ...oneInstructionProgram({ op: "LOAD", register: 0, address: 256 }),
    })).toThrow(RangeError);
    expect(() => createCpu({
      ...oneInstructionProgram({ op: "LOAD", register: 0, address: -1 }),
    })).toThrow(RangeError);
    expect(() => createCpu({
      ...oneInstructionProgram({ op: "STORE", register: 0, address: 1.5 }),
    })).toThrow(RangeError);
    expect(() => createCpu({
      ...DEMO_PROGRAMS[0],
      initialMemory: { 256: 1 },
    })).toThrow(RangeError);
    expect(() => createCpu({
      ...DEMO_PROGRAMS[0],
      initialMemory: { 1: 256 },
    })).toThrow(RangeError);
    expect(() => createCpu({
      ...oneInstructionProgram({ op: "JMP", target: 2 }),
    })).toThrow(RangeError);
  });
});
