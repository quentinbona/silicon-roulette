export type SimulationResult = {
  operands: [number, number];
  expectedValue: number;
  carry: boolean;
  faultBits: number[];
  conventionalValue: number;
  conventionalStatus: "intact" | "corrupted";
  protectedValue: number | null;
  protectedStatus: "intact" | "corrected" | "detected";
  syndrome: number;
};

export type SimulationInput = {
  operands: [number, number];
  faultBits?: number[];
};
