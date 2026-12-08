import type { CpuProgram } from "./types";

export const DEMO_PROGRAMS: readonly CpuProgram[] = [
  {
    id: "add-and-store",
    name: "Add and store",
    description: "Load two bytes from RAM, add them, and store the result.",
    initialMemory: { 10: 24, 11: 18 },
    instructions: [
      { op: "LOAD", register: 0, address: 10 },
      { op: "LOAD", register: 1, address: 11 },
      { op: "ADD", destination: 0, source: 1 },
      { op: "STORE", register: 0, address: 12 },
      { op: "HALT" },
    ],
  },
  {
    id: "countdown",
    name: "Countdown loop",
    description: "Subtract one in a loop; JZ exits when the counter reaches zero.",
    initialMemory: { 10: 4, 11: 1 },
    instructions: [
      { op: "LOAD", register: 0, address: 10 },
      { op: "LOAD", register: 1, address: 11 },
      { op: "SUB", destination: 0, source: 1 },
      { op: "STORE", register: 0, address: 12 },
      { op: "JZ", target: 6 },
      { op: "JMP", target: 2 },
      { op: "HALT" },
    ],
  },
  {
    id: "branch-if-zero",
    name: "Conditional branch",
    description: "Subtract equal values to set Z, then branch over a store.",
    initialMemory: { 10: 7, 11: 7 },
    instructions: [
      { op: "LOAD", register: 0, address: 10 },
      { op: "LOAD", register: 1, address: 11 },
      { op: "SUB", destination: 0, source: 1 },
      { op: "JZ", target: 5 },
      { op: "STORE", register: 0, address: 12 },
      { op: "HALT" },
    ],
  },
];
