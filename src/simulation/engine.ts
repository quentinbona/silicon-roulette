import { BYTE_MAX, RAM_SIZE, REGISTER_COUNT } from "./types";
import type { CpuFlags, CpuProgram, CpuState, Instruction, RegisterIndex } from "./types";

const INITIAL_FLAGS: CpuFlags = {
  zero: false,
  negative: false,
  carry: false,
  overflow: false,
};

export function createCpu(program: CpuProgram): CpuState {
  validateProgram(program);
  const ram = Array<number>(RAM_SIZE).fill(0);

  for (const [addressText, value] of Object.entries(program.initialMemory)) {
    const address = Number(addressText);
    ram[address] = value;
  }

  const emptyProgram = program.instructions.length === 0;
  return {
    program,
    registers: [0, 0],
    pc: 0,
    flags: { ...INITIAL_FLAGS },
    ram,
    halted: emptyProgram,
    haltReason: emptyProgram ? "program-end" : null,
  };
}

export function stepCpu(state: CpuState): CpuState {
  if (state.halted) return state;

  const instruction = state.program.instructions[state.pc];
  if (!instruction) {
    return { ...state, halted: true, haltReason: "program-end" };
  }

  const registers: [number, number] = [...state.registers];
  const ram = [...state.ram];
  let flags = state.flags;
  let nextPc = state.pc + 1;
  let halted = false;
  let haltReason: CpuState["haltReason"] = null;

  switch (instruction.op) {
    case "LOAD": {
      const value = ram[instruction.address];
      registers[instruction.register] = value;
      flags = { ...flags, ...resultFlags(value), carry: false, overflow: false };
      break;
    }
    case "STORE":
      ram[instruction.address] = registers[instruction.register];
      break;
    case "ADD": {
      const left = registers[instruction.destination];
      const right = registers[instruction.source];
      const fullResult = left + right;
      const result = fullResult & BYTE_MAX;
      registers[instruction.destination] = result;
      flags = {
        ...resultFlags(result),
        carry: fullResult > BYTE_MAX,
        overflow: (~(left ^ right) & (left ^ result) & 0x80) !== 0,
      };
      break;
    }
    case "SUB": {
      const left = registers[instruction.destination];
      const right = registers[instruction.source];
      const result = (left - right) & BYTE_MAX;
      registers[instruction.destination] = result;
      flags = {
        ...resultFlags(result),
        carry: left < right,
        overflow: ((left ^ right) & (left ^ result) & 0x80) !== 0,
      };
      break;
    }
    case "JMP":
      nextPc = instruction.target;
      break;
    case "JZ":
      if (flags.zero) nextPc = instruction.target;
      break;
    case "HALT":
      nextPc = state.pc;
      halted = true;
      haltReason = "instruction";
      break;
  }

  if (!halted && nextPc === state.program.instructions.length) {
    halted = true;
    haltReason = "program-end";
  }

  return {
    ...state,
    registers,
    pc: nextPc,
    flags,
    ram,
    halted,
    haltReason,
  };
}

export function runCpu(state: CpuState, maxSteps = 10_000): CpuState {
  if (!Number.isInteger(maxSteps) || maxSteps < 1) {
    throw new RangeError("Maximum steps must be a positive integer.");
  }

  let nextState = state;
  for (let steps = 0; steps < maxSteps && !nextState.halted; steps += 1) {
    nextState = stepCpu(nextState);
  }
  return nextState;
}

function resultFlags(value: number): Pick<CpuFlags, "zero" | "negative"> {
  return { zero: value === 0, negative: (value & 0x80) !== 0 };
}

function validateProgram(program: CpuProgram): void {
  if (!program.id || !program.name || !program.description) {
    throw new TypeError("Programs require an id, name, and description.");
  }

  for (const instruction of program.instructions) {
    validateInstruction(instruction, program.instructions.length);
  }

  for (const [addressText, value] of Object.entries(program.initialMemory)) {
    const address = Number(addressText);
    validateAddress(address);
    validateByte(value, `Initial RAM value at address ${address}`);
  }
}

function validateInstruction(instruction: Instruction, instructionCount: number): void {
  switch (instruction.op) {
    case "LOAD":
    case "STORE":
      validateRegister(instruction.register);
      validateAddress(instruction.address);
      return;
    case "ADD":
    case "SUB":
      validateRegister(instruction.destination);
      validateRegister(instruction.source);
      return;
    case "JMP":
    case "JZ":
      if (!Number.isInteger(instruction.target) || instruction.target < 0 || instruction.target >= instructionCount) {
        throw new RangeError(`Jump target must be an instruction index from 0 to ${instructionCount - 1}.`);
      }
      return;
    case "HALT":
      return;
  }
}

function validateRegister(register: RegisterIndex): void {
  if (!Number.isInteger(register) || register < 0 || register >= REGISTER_COUNT) {
    throw new RangeError(`Register index must be 0 or ${REGISTER_COUNT - 1}.`);
  }
}

function validateAddress(address: number): void {
  if (!Number.isInteger(address) || address < 0 || address >= RAM_SIZE) {
    throw new RangeError(`RAM address must be an integer from 0 to ${RAM_SIZE - 1}.`);
  }
}

function validateByte(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0 || value > BYTE_MAX) {
    throw new RangeError(`${label} must be an integer from 0 to ${BYTE_MAX}.`);
  }
}
