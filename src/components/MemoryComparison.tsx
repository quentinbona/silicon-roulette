import { useState } from "react";
import {
  compareMemoryModes,
  createSeededMemoryScenario,
  isParityCodewordBit,
} from "../simulation/memoryComparison";
import type { MemoryComparisonResult } from "../simulation/memoryComparison";

const INITIAL_VALUE = 42;
const INITIAL_SEED = 20_261_211;
const INITIAL_ADDRESS = 12;
const INITIAL_FAULT_COUNT = 2;

type MemoryMode = "unprotected" | "protected";

function byte(value: number): string {
  return value.toString(2).padStart(8, "0");
}

function MemoryComparison() {
  const [dataValue, setDataValue] = useState(INITIAL_VALUE);
  const [address, setAddress] = useState(INITIAL_ADDRESS);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const [faultCount, setFaultCount] = useState(INITIAL_FAULT_COUNT);
  const [targetCodewordBit, setTargetCodewordBit] = useState(0);
  const [activeMode, setActiveMode] = useState<MemoryMode>("protected");
  const [comparison, setComparison] = useState<MemoryComparisonResult>(() =>
    compareMemoryModes(
      createSeededMemoryScenario(INITIAL_VALUE, INITIAL_SEED, INITIAL_FAULT_COUNT, INITIAL_ADDRESS),
    ),
  );

  function runScenario() {
    const scenario = createSeededMemoryScenario(dataValue, seed, faultCount, address);
    setComparison(compareMemoryModes(scenario));
  }

  function runTargetedBit() {
    setComparison(compareMemoryModes({
      kind: "targeted",
      address,
      dataValue,
      seed,
      faults: [{ codewordBit: targetCodewordBit, executionStep: 1 }],
    }));
  }

  return (
    <section className="memory-comparison panel" aria-labelledby="memory-comparison-title">
      <div className="panel-heading memory-comparison-heading">
        <div>
          <span className="section-index">MEMORY RELIABILITY / MATCHED FAULT SCENARIO</span>
          <h2 id="memory-comparison-title">Protected or unprotected?</h2>
        </div>
        <span className="secded-badge">EXTENDED HAMMING · (13,8)</span>
      </div>

      <p className="memory-comparison-intro">
        The same fault positions are applied to both copies of a byte. SECDED RAM has 8 data bits
        and 5 parity bits; unprotected RAM has no parity cells, so parity-position faults have no
        corresponding bit there.
      </p>

      <div className="ecc-mode-control">
        <span>ECC MODE FOCUS</span>
        <div role="group" aria-label="Select ECC mode focus">
          <button
            type="button"
            className={activeMode === "unprotected" ? "selected" : ""}
            aria-pressed={activeMode === "unprotected"}
            onClick={() => setActiveMode("unprotected")}
          >
            OFF · PLAIN RAM
          </button>
          <button
            type="button"
            className={activeMode === "protected" ? "selected" : ""}
            aria-pressed={activeMode === "protected"}
            onClick={() => setActiveMode("protected")}
          >
            ON · SECDED
          </button>
        </div>
        <small>Both lanes run the same fault scenario; this selects which result to emphasize.</small>
      </div>

      <div className="memory-scenario-controls">
        <label>
          <span>INITIAL BYTE · DEC</span>
          <input
            type="number"
            min="0"
            max="255"
            step="1"
            value={dataValue}
            onChange={(event) => setDataValue(clampInteger(event.target.value, 0, 255))}
          />
        </label>
        <label>
          <span>RAM ADDRESS</span>
          <input
            type="number"
            min="0"
            max="255"
            step="1"
            value={address}
            onChange={(event) => setAddress(clampInteger(event.target.value, 0, 255))}
          />
        </label>
        <label>
          <span>FAULT COUNT</span>
          <select value={faultCount} onChange={(event) => setFaultCount(Number(event.target.value))}>
            {Array.from({ length: 14 }, (_, count) => (
              <option value={count} key={count}>{count} {count === 1 ? "fault" : "faults"}</option>
            ))}
          </select>
        </label>
        <label>
          <span>SCENARIO SEED</span>
          <input
            type="number"
            min="0"
            max="4294967295"
            step="1"
            value={seed}
            onChange={(event) => setSeed(clampInteger(event.target.value, 0, 0xffff_ffff))}
          />
        </label>
        <button className="step-button memory-run-button" onClick={runScenario}>
          RUN IDENTICAL SCENARIO <span aria-hidden="true">↗</span>
        </button>
      </div>

      <div className="targeted-codeword-controls">
        <label>
          <span>TARGET ONE CODEWORD POSITION</span>
          <select
            value={targetCodewordBit}
            onChange={(event) => setTargetCodewordBit(Number(event.target.value))}
          >
            {Array.from({ length: 13 }, (_, bit) => (
              <option value={bit} key={bit}>
                POSITION {bit + 1} · {isParityCodewordBit(bit) ? "PARITY" : "DATA"}
              </option>
            ))}
          </select>
        </label>
        <button className="step-button memory-run-button" onClick={runTargetedBit}>
          COMPARE TARGETED BIT <span aria-hidden="true">↗</span>
        </button>
        <small>Use this control to demonstrate a specific data-bit or parity-bit fault.</small>
      </div>

      <div className="scenario-summary" aria-live="polite">
        <span>{comparison.scenario.kind === "seeded" ? "SHARED SEEDED FAULTS" : "SHARED TARGETED FAULT"}</span>
        <strong>
          {comparison.scenario.faults.length === 0
            ? "No bit flips"
            : comparison.scenario.faults.map((fault) => {
              const position = fault.codewordBit + 1;
              const type = isParityCodewordBit(fault.codewordBit) ? "parity" : "data";
              return `step ${fault.executionStep}: position ${position} (${type})`;
            }).join(" · ")}
        </strong>
        <small>
          Hamming positions 1–13; {comparison.scenario.kind === "seeded"
            ? `generated once from seed ${comparison.scenario.seed}.`
            : `targeted position; seed ${comparison.scenario.seed} is not used.`}
        </small>
      </div>

      <div className="memory-mode-results">
        <MemoryResultCard
          title="UNPROTECTED RAM"
          active={activeMode === "unprotected"}
          value={comparison.unprotected.value}
          outcome={comparison.unprotected.outcome}
          explanation={
            comparison.unprotected.outcome === "silent-corruption"
              ? "Data bit(s) changed; this memory has no error correction."
              : comparison.scenario.faults.length > comparison.unprotected.appliedDataBits.length
                ? "No data bit changed; parity positions do not exist in this mode."
                : "Stored byte matches the original value."
          }
          bits={byte(comparison.unprotected.value)}
        />
        <MemoryResultCard
          title="SECDED-PROTECTED RAM"
          active={activeMode === "protected"}
          value={comparison.protected.value}
          outcome={comparison.protected.outcome}
          explanation={protectedExplanation(comparison)}
          bits={comparison.protected.receivedCodeword.map(String).join("")}
        />
      </div>

      <div className="codeword-visualization">
        <div className="codeword-heading">
          <span>RECEIVED 13-BIT CODEWORD</span>
          <span>DATA SLOTS 3, 5, 6, 7, 9, 10, 11, 12 · PARITY SLOTS 1, 2, 4, 8, 13</span>
        </div>
        <ol className="codeword-grid" aria-label="Received SECDED codeword, positions 1 through 13">
          {comparison.protected.receivedCodeword.map((bit, index) => {
            const isFaulted = comparison.scenario.faults.some((fault) => fault.codewordBit === index);
            return (
              <li className={`${isParityCodewordBit(index) ? "parity-bit" : "data-bit"} ${isFaulted ? "faulted-codeword-bit" : ""}`} key={index}>
                <span>{index + 1}</span><strong>{bit}</strong>
              </li>
            );
          })}
        </ol>
      </div>

      <aside className="secded-limits">
        <strong>SECDED has limits.</strong>
        <span>
          It guarantees correction of one flipped bit and detection of two. With three or more
          errors, a pattern can be miscorrected or even appear valid; do not treat the decoder's
          result as reliable beyond the two-bit guarantee.
        </span>
      </aside>
    </section>
  );
}

function MemoryResultCard({
  title,
  active,
  value,
  outcome,
  explanation,
  bits,
}: {
  title: string;
  active: boolean;
  value: number | null;
  outcome: string;
  explanation: string;
  bits: string;
}) {
  return (
    <article className={`memory-result-card memory-result-${outcome} ${active ? "active-memory-mode" : ""}`}>
      <span>{title}{active ? " · FOCUS" : ""}</span>
      <strong>{value === null ? "READ BLOCKED" : `${value} · ${byte(value)}`}</strong>
      <b>{outcome.replaceAll("-", " ")}</b>
      <small>{explanation}</small>
      <code>{bits}</code>
    </article>
  );
}

function protectedExplanation(result: MemoryComparisonResult): string {
  switch (result.protected.outcome) {
    case "intact":
      return "No corruption found; the decoded byte matches the original.";
    case "corrected":
      return result.protected.correctedBit === null
        ? "A single-bit correction restored the original data."
        : `Corrected codeword bit ${result.protected.correctedBit + 1}; original data restored.`;
    case "detected":
      return `Uncorrectable pattern detected (syndrome ${result.protected.syndrome}); read blocked.`;
    case "miscorrected":
      return "More than two errors: decoder flipped a bit but returned incorrect data.";
    case "undetected-corruption":
      return "More than two errors: received word looked valid but decoded data is wrong.";
  }
}

function clampInteger(value: string, minimum: number, maximum: number): number {
  if (value === "") return minimum;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return minimum;
  return Math.max(minimum, Math.min(maximum, Math.trunc(parsed)));
}

export default MemoryComparison;
