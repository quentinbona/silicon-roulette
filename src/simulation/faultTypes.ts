import type { CpuState, RegisterIndex } from "./types";

export type FaultLocation =
  | { kind: "register"; register: RegisterIndex }
  | { kind: "ram"; address: number };

export type FaultPropagation = {
  executionStep: number;
  instructionIndex: number;
  instruction: string;
  from: string;
  to: string;
  kind: "data" | "control";
};

export type InjectedFault = {
  id: number;
  originalValue: number;
  corruptedValue: number;
  bit: number;
  location: FaultLocation;
  executionStep: number;
  propagation: FaultPropagation[];
};

export type FaultOutcome =
  | "normal"
  | "silent-data-corruption"
  | "detected-error"
  | "invalid-execution";

export type FaultConfig = {
  probability: number;
  seed: number;
};

export type SimulationTimelineEvent =
  | {
      id: number;
      kind: "fault";
      executionStep: number;
      location: FaultLocation;
      bit: number;
      originalValue: number;
      corruptedValue: number;
    }
  | {
      id: number;
      kind: "instruction";
      executionStep: number;
      instructionIndex: number;
      instruction: string;
      pcBefore: number;
      pcAfter: number;
      registersAfter: [number, number];
      outcome: FaultOutcome;
    }
  | {
      id: number;
      kind: "diagnostic";
      executionStep: number;
      message: string;
    };

export type NewSimulationTimelineEvent = SimulationTimelineEvent extends infer Event
  ? Event extends { id: number }
    ? Omit<Event, "id">
    : never
  : never;

export type FaultProvenance = {
  registers: [number[], number[]];
  ram: number[][];
  flags: Record<"zero" | "negative" | "carry" | "overflow", number[]>;
};

export type FaultSimulationState = {
  cpu: CpuState;
  referenceCpu: CpuState;
  executionStep: number;
  config: FaultConfig;
  randomState: number;
  faults: InjectedFault[];
  timeline: SimulationTimelineEvent[];
  timelineSequence: number;
  provenance: FaultProvenance;
  outcome: FaultOutcome;
  executionError: string | null;
};

