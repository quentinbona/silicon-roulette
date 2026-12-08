export const SECDED_DATA_POSITIONS = [3, 5, 6, 7, 9, 10, 11, 12] as const;
export const SECDED_PARITY_POSITIONS = [1, 2, 4, 8] as const;
export const SECDED_CODEWORD_BITS = 13;

export type SecdedStatus = "intact" | "corrected" | "detected";

export type SecdedDecodeResult = {
  value: number | null;
  status: SecdedStatus;
  syndrome: number;
  correctedBit: number | null;
};

export function encodeSecded(value: number): number[] {
  validateByte(value);
  const codeword = Array<number>(SECDED_CODEWORD_BITS).fill(0);

  SECDED_DATA_POSITIONS.forEach((position, bit) => {
    codeword[position - 1] = (value >> bit) & 1;
  });

  for (const parityPosition of SECDED_PARITY_POSITIONS) {
    let parity = 0;
    for (let position = 1; position <= 12; position += 1) {
      if ((position & parityPosition) !== 0 && position !== parityPosition) {
        parity ^= codeword[position - 1];
      }
    }
    codeword[parityPosition - 1] = parity;
  }

  codeword[12] = codeword.slice(0, 12).reduce((parity, bit) => parity ^ bit, 0);
  return codeword;
}

export function decodeSecded(codeword: readonly number[]): SecdedDecodeResult {
  if (
    codeword.length !== SECDED_CODEWORD_BITS ||
    codeword.some((bit) => bit !== 0 && bit !== 1)
  ) {
    throw new RangeError(`SECDED codewords must contain exactly ${SECDED_CODEWORD_BITS} binary bits.`);
  }

  let syndrome = 0;
  for (const parityPosition of SECDED_PARITY_POSITIONS) {
    let parity = 0;
    for (let position = 1; position <= 12; position += 1) {
      if ((position & parityPosition) !== 0) parity ^= codeword[position - 1];
    }
    if (parity !== 0) syndrome |= parityPosition;
  }

  const overallParity = codeword.reduce((parity, bit) => parity ^ bit, 0);
  const corrected = [...codeword];
  let status: SecdedStatus = "intact";
  let correctedBit: number | null = null;

  if (syndrome !== 0 && overallParity === 0) {
    status = "detected";
  } else if (syndrome !== 0 && overallParity === 1) {
    if (syndrome > 12) {
      status = "detected";
    } else {
      correctedBit = syndrome - 1;
      corrected[correctedBit] ^= 1;
      status = "corrected";
    }
  } else if (syndrome === 0 && overallParity === 1) {
    correctedBit = 12;
    corrected[correctedBit] ^= 1;
    status = "corrected";
  }

  if (status === "detected") {
    return { value: null, status, syndrome, correctedBit: null };
  }

  let value = 0;
  SECDED_DATA_POSITIONS.forEach((position, bit) => {
    value |= corrected[position - 1] << bit;
  });

  return { value, status, syndrome, correctedBit };
}

function validateByte(value: number): void {
  if (!Number.isInteger(value) || value < 0 || value > 0xff) {
    throw new RangeError("SECDED data values must be integers from 0 to 255.");
  }
}
