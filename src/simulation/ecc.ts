const DATA_POSITIONS = [3, 5, 6, 7, 9, 10, 11, 12] as const;
const PARITY_POSITIONS = [1, 2, 4, 8] as const;
const CODEWORD_LENGTH = 13;

export type DecodeResult = {
  value: number;
  status: "intact" | "corrected" | "detected";
  syndrome: number;
};

export function encodeSecded(value: number): number[] {
  const codeword = Array<number>(CODEWORD_LENGTH).fill(0);

  DATA_POSITIONS.forEach((position, bit) => {
    codeword[position - 1] = (value >> bit) & 1;
  });

  for (const parityPosition of PARITY_POSITIONS) {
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

export function decodeSecded(codeword: readonly number[]): DecodeResult {
  if (codeword.length !== CODEWORD_LENGTH || codeword.some((bit) => bit !== 0 && bit !== 1)) {
    throw new RangeError("SECDED codewords must contain exactly 13 bits.");
  }

  let syndrome = 0;
  for (const parityPosition of PARITY_POSITIONS) {
    let parity = 0;
    for (let position = 1; position <= 12; position += 1) {
      if ((position & parityPosition) !== 0) {
        parity ^= codeword[position - 1];
      }
    }
    if (parity !== 0) syndrome |= parityPosition;
  }

  const overallParity = codeword.reduce((parity, bit) => parity ^ bit, 0);
  let status: DecodeResult["status"] = "intact";

  if (syndrome !== 0 && overallParity === 0) {
    status = "detected";
  } else if (syndrome !== 0 && overallParity === 1) {
    if (syndrome > 12) status = "detected";
    else {
      codeword = flipAt(codeword, syndrome - 1);
      status = "corrected";
    }
  } else if (syndrome === 0 && overallParity === 1) {
    codeword = flipAt(codeword, 12);
    status = "corrected";
  }

  let value = 0;
  DATA_POSITIONS.forEach((position, bit) => {
    value |= codeword[position - 1] << bit;
  });

  return { value, status, syndrome };
}

export function flipDataBits(value: number, bitIndices: readonly number[]): number {
  return bitIndices.reduce((flipped, bit) => flipped ^ (1 << bit), value);
}

export function flipEncodedDataBits(
  codeword: readonly number[],
  bitIndices: readonly number[],
): number[] {
  const flipped = [...codeword];
  for (const bit of bitIndices) {
    flipped[DATA_POSITIONS[bit] - 1] ^= 1;
  }
  return flipped;
}

function flipAt(bits: readonly number[], index: number): number[] {
  const flipped = [...bits];
  flipped[index] ^= 1;
  return flipped;
}
