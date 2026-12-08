import { createCpu, stepCpu } from "./engine";
import { nextRandom, normalizeSeed } from "./random";
import { BYTE_MAX, RAM_SIZE } from "./types";
import type { CpuProgram, CpuState, Instruction, RegisterIndex } from "./types";
import type {
  FaultConfig,
  FaultLocation,
  FaultProvenance,
  FaultSimulationState,
  InjectedFault,
  NewSimulationTimelineEvent,
} from "./faultTypes";

const UINT32_MAX = 0xffff_ffff;
const FAULTABLE_LOCATION_COUNT = 2 + RAM_SIZE;

export function createFaultSimulation(
  program: CpuProgram,
  config: FaultConfig = { probability: 0, seed: 1 },
): FaultSimulationState {
  validateConfig(config);
  const cpu = createCpu(program);
  return {
    cpu,
    referenceCpu: createCpu(program),
    executionStep: 0,
    config: { ...config },
    randomState: normalizeSeed(config.seed),
    faults: [],
    timeline: [],
    timelineSequence: 0,
    provenance: emptyProvenance(),
    outcome: "normal",
    executionError: null,
  };
}

export function configureFaultSimulation(
  state: FaultSimulationState,
  config: FaultConfig,
): FaultSimulationState {
  validateConfig(config);
  return {
    ...state,
    config: { ...config },
    randomState: config.seed === state.config.seed ? state.randomState : normalizeSeed(config.seed),
  };
}

export function injectTargetedFault(
  state: FaultSimulationState,
  location: FaultLocation,
  bit: number,
): FaultSimulationState {
  if (state.cpu.halted || state.executionError) {
    throw new Error("Cannot inject a fault after the CPU has stopped.");
  }
  validateBit(bit);
  const originalValue = readLocation(state.cpu, location);
  const corruptedValue = originalValue ^ (1 << bit);
  const id = state.faults.length + 1;
  const fault: InjectedFault = {
    id,
    originalValue,
    corruptedValue,
    bit,
    location,
    executionStep: state.executionStep + 1,
    propagation: [],
  };
  const provenance = cloneProvenance(state.provenance);
  addProvenance(provenance, location, id);
  const cpu = writeLocation(state.cpu, location, corruptedValue);
  const faults = [...state.faults, fault];
  const timeline = appendTimeline(state, {
    kind: "fault",
    executionStep: state.executionStep + 1,
    location,
    bit,
    originalValue,
    corruptedValue,
  });

  return {
    ...state,
    cpu,
    faults,
    ...timeline,
    provenance,
    outcome: compareOutcome(cpu, state.referenceCpu),
  };
}

export function stepFaultSimulation(state: FaultSimulationState): FaultSimulationState {
  if (state.cpu.halted || state.executionError) return state;

  const invalidReason = invalidCpuState(state.cpu);
  if (invalidReason) {
    return {
      ...state,
      ...appendTimeline(state, {
        kind: "diagnostic",
        executionStep: state.executionStep + 1,
        message: invalidReason,
      }),
      outcome: "invalid-execution",
      executionError: invalidReason,
    };
  }

  let current = state;
  if (state.config.probability > 0) {
    const [roll, afterRoll] = nextRandom(current.randomState);
    current = { ...current, randomState: afterRoll };
    if (roll < state.config.probability) {
      const [locationRoll, afterLocation] = nextRandom(current.randomState);
      const [bitRoll, afterBit] = nextRandom(afterLocation);
      const locationIndex = Math.floor(locationRoll * FAULTABLE_LOCATION_COUNT);
      const location: FaultLocation = locationIndex < 2
        ? { kind: "register", register: locationIndex as RegisterIndex }
        : { kind: "ram", address: locationIndex - 2 };
      current = { ...current, randomState: afterBit };
      current = injectTargetedFault(current, location, Math.floor(bitRoll * 8));
    }
  }

  const instructionIndex = current.cpu.pc;
  const instruction = current.cpu.program.instructions[instructionIndex];
  if (!instruction) {
    const message = `No instruction exists at program counter ${instructionIndex}.`;
    return {
      ...current,
      ...appendTimeline(current, {
        kind: "diagnostic",
        executionStep: current.executionStep + 1,
        message,
      }),
      outcome: "invalid-execution",
      executionError: message,
    };
  }

  const nextCpu = stepCpu(current.cpu);
  const nextReferenceCpu = stepCpu(current.referenceCpu);
  const provenance = cloneProvenance(current.provenance);
  const faults = current.faults.map((fault) => ({ ...fault, propagation: [...fault.propagation] }));
  propagateFaults(
    instruction,
    instructionIndex,
    current.executionStep + 1,
    provenance,
    faults,
  );

  const outcome = nextCpu.pc !== nextReferenceCpu.pc
    ? "detected-error"
    : compareOutcome(nextCpu, nextReferenceCpu);
  const timeline = appendTimeline(current, {
    kind: "instruction",
    executionStep: current.executionStep + 1,
    instructionIndex,
    instruction: formatInstruction(instruction),
    pcBefore: current.cpu.pc,
    pcAfter: nextCpu.pc,
    registersAfter: [...nextCpu.registers],
    outcome,
  });

  return {
    ...current,
    ...timeline,
    cpu: nextCpu,
    referenceCpu: nextReferenceCpu,
    executionStep: current.executionStep + 1,
    faults,
    provenance,
    outcome,
  };
}

function propagateFaults(
  instruction: Instruction,
  instructionIndex: number,
  executionStep: number,
  provenance: FaultProvenance,
  faults: InjectedFault[],
): void {
  const instructionText = formatInstruction(instruction);
  const recordPropagation = (
    faultIds: readonly number[],
    from: string,
    to: string,
    kind: "data" | "control" = "data",
  ) => {
    for (const id of faultIds) {
      const fault = faults[id - 1];
      if (fault) {
        fault.propagation.push({ executionStep, instructionIndex, instruction: instructionText, from, to, kind });
      }
    }
  };

  switch (instruction.op) {
    case "LOAD": {
      const source = provenance.ram[instruction.address];
      const target = `R${instruction.register}`;
      recordPropagation(source, `RAM[${instruction.address}]`, target);
      provenance.registers[instruction.register] = [...source];
      provenance.flags.zero = [...source];
      provenance.flags.negative = [...source];
      provenance.flags.carry = [];
      provenance.flags.overflow = [];
      return;
    }
    case "STORE": {
      const source = provenance.registers[instruction.register];
      recordPropagation(source, `R${instruction.register}`, `RAM[${instruction.address}]`);
      provenance.ram[instruction.address] = [...source];
      return;
    }
    case "ADD":
    case "SUB": {
      const sourceIds = union(
        provenance.registers[instruction.destination],
        provenance.registers[instruction.source],
      );
      const from = `R${instruction.destination}, R${instruction.source}`;
      const to = `R${instruction.destination}`;
      recordPropagation(sourceIds, from, to);
      provenance.registers[instruction.destination] = sourceIds;
      provenance.flags.zero = [...sourceIds];
      provenance.flags.negative = [...sourceIds];
      provenance.flags.carry = [...sourceIds];
      provenance.flags.overflow = [...sourceIds];
      return;
    }
    case "JZ": {
      const source = provenance.flags.zero;
      recordPropagation(source, "Z flag", "program counter", "control");
      return;
    }
    case "JMP":
    case "HALT":
      return;
  }
}

function compareOutcome(cpu: CpuState, referenceCpu: CpuState): FaultSimulationState["outcome"] {
  if (cpu.pc !== referenceCpu.pc) return "detected-error";
  if (
    cpu.registers.some((value, index) => value !== referenceCpu.registers[index]) ||
    cpu.ram.some((value, index) => value !== referenceCpu.ram[index]) ||
    cpu.flags.zero !== referenceCpu.flags.zero ||
    cpu.flags.negative !== referenceCpu.flags.negative ||
    cpu.flags.carry !== referenceCpu.flags.carry ||
    cpu.flags.overflow !== referenceCpu.flags.overflow
  ) {
    return "silent-data-corruption";
  }
  return "normal";
}

function invalidCpuState(cpu: CpuState): string | null {
  if (!Number.isInteger(cpu.pc) || cpu.pc < 0 || cpu.pc >= cpu.program.instructions.length) {
    return `Program counter ${cpu.pc} is outside the instruction memory.`;
  }
  if (cpu.ram.length !== RAM_SIZE) return `RAM must contain exactly ${RAM_SIZE} bytes.`;
  if (cpu.registers.some((value) => !isByte(value))) return "A register contains a value outside 0–255.";
  if (cpu.ram.some((value) => !isByte(value))) return "RAM contains a value outside 0–255.";
  if (Object.values(cpu.flags).some((flag) => typeof flag !== "boolean")) {
    return "A CPU status flag is not boolean.";
  }
  return null;
}

function readLocation(cpu: CpuState, location: FaultLocation): number {
  if (location.kind === "register") {
    validateRegister(location.register);
    return cpu.registers[location.register];
  }
  validateAddress(location.address);
  return cpu.ram[location.address];
}

function writeLocation(cpu: CpuState, location: FaultLocation, value: number): CpuState {
  if (location.kind === "register") {
    const registers: [number, number] = [...cpu.registers];
    registers[location.register] = value;
    return { ...cpu, registers };
  }
  const ram = [...cpu.ram];
  ram[location.address] = value;
  return { ...cpu, ram };
}

function addProvenance(provenance: FaultProvenance, location: FaultLocation, id: number): void {
  if (location.kind === "register") {
    provenance.registers[location.register] = union(provenance.registers[location.register], [id]);
  } else {
    provenance.ram[location.address] = union(provenance.ram[location.address], [id]);
  }
}

function cloneProvenance(provenance: FaultProvenance): FaultProvenance {
  return {
    registers: [ [...provenance.registers[0]], [...provenance.registers[1]] ],
    ram: provenance.ram.map((faultIds) => [...faultIds]),
    flags: {
      zero: [...provenance.flags.zero],
      negative: [...provenance.flags.negative],
      carry: [...provenance.flags.carry],
      overflow: [...provenance.flags.overflow],
    },
  };
}

function emptyProvenance(): FaultProvenance {
  return {
    registers: [[], []],
    ram: Array.from({ length: RAM_SIZE }, () => []),
    flags: { zero: [], negative: [], carry: [], overflow: [] },
  };
}

function appendTimeline(
  state: FaultSimulationState,
  event: NewSimulationTimelineEvent,
): Pick<FaultSimulationState, "timeline" | "timelineSequence"> {
  const id = state.timelineSequence + 1;
  return {
    timeline: [...state.timeline, { ...event, id }].slice(-200),
    timelineSequence: id,
  };
}

function union(left: readonly number[], right: readonly number[]): number[] {
  return [...new Set([...left, ...right])];
}

function validateConfig(config: FaultConfig): void {
  if (!Number.isFinite(config.probability) || config.probability < 0 || config.probability > 1) {
    throw new RangeError("Fault probability must be between 0 and 1.");
  }
  if (!Number.isInteger(config.seed) || config.seed < 0 || config.seed > UINT32_MAX) {
    throw new RangeError(`Seed must be an unsigned 32-bit integer from 0 to ${UINT32_MAX}.`);
  }
}

function validateBit(bit: number): void {
  if (!Number.isInteger(bit) || bit < 0 || bit > 7) {
    throw new RangeError("Fault bit must be an integer from 0 to 7.");
  }
}

function validateRegister(register: RegisterIndex): void {
  if (register !== 0 && register !== 1) {
    throw new RangeError("Fault target register must be R0 or R1.");
  }
}

function validateAddress(address: number): void {
  if (!Number.isInteger(address) || address < 0 || address >= RAM_SIZE) {
    throw new RangeError(`Fault target RAM address must be from 0 to ${RAM_SIZE - 1}.`);
  }
}

function isByte(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= BYTE_MAX;
}

function formatInstruction(instruction: Instruction): string {
  switch (instruction.op) {
    case "LOAD":
      return `LOAD R${instruction.register}, [${instruction.address}]`;
    case "STORE":
      return `STORE R${instruction.register}, [${instruction.address}]`;
    case "ADD":
    case "SUB":
      return `${instruction.op} R${instruction.destination}, R${instruction.source}`;
    case "JMP":
    case "JZ":
      return `${instruction.op} ${instruction.target}`;
    case "HALT":
      return "HALT";
  }
}
