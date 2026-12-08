export const REGISTER_COUNT = 2;
export const RAM_SIZE = 256;
export const BYTE_MAX = 0xff;

export type RegisterIndex = 0 | 1;

export type Instruction =
  | { op: "LOAD"; register: RegisterIndex; address: number }
  | { op: "STORE"; register: RegisterIndex; address: number }
  | { op: "ADD"; destination: RegisterIndex; source: RegisterIndex }
  | { op: "SUB"; destination: RegisterIndex; source: RegisterIndex }
  | { op: "JMP"; target: number }
  | { op: "JZ"; target: number }
  | { op: "HALT" };

export type CpuFlags = {
  zero: boolean;
  negative: boolean;
  carry: boolean;
  overflow: boolean;
};

export type CpuProgram = {
  id: string;
  name: string;
  description: string;
  instructions: readonly Instruction[];
  initialMemory: Readonly<Record<number, number>>;
};

export type CpuState = {
  program: CpuProgram;
  registers: [number, number];
  pc: number;
  flags: CpuFlags;
  ram: number[];
  halted: boolean;
  haltReason: "instruction" | "program-end" | null;
};
