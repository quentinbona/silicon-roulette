import { useMemo, useState } from "react";
import { runSimulation } from "./simulation/engine";
import type { SimulationResult } from "./simulation/types";

type FaultMode = "single" | "double" | "random";

const initialSimulation = runSimulation({ operands: [13, 29] });

function byte(value: number): string {
  return value.toString(2).padStart(8, "0");
}

function App() {
  const [operandA, setOperandA] = useState(13);
  const [operandB, setOperandB] = useState(29);
  const [faultMode, setFaultMode] = useState<FaultMode>("single");
  const [selectedBit, setSelectedBit] = useState(0);
  const [result, setResult] = useState<SimulationResult>(initialSimulation);
  const [runCount, setRunCount] = useState(0);
  const [message, setMessage] = useState("System ready. Inject a fault to begin.");

  const registerBits = useMemo(() => byte(result.conventionalValue), [result.conventionalValue]);
  const faultSet = new Set(result.faultBits);

  function execute(bits: number[]) {
    const next = runSimulation({ operands: [operandA, operandB], faultBits: bits });
    setResult(next);
    setRunCount((count) => count + 1);
    setMessage(
      bits.length === 0
        ? "Clean run complete. No fault injected."
        : `${bits.length} bit${bits.length === 1 ? "" : "s"} flipped in the result register.`,
    );
  }

  function updateOperands(nextA: number, nextB: number) {
    setOperandA(nextA);
    setOperandB(nextB);
    setResult(runSimulation({ operands: [nextA, nextB] }));
    setMessage("Operands updated. Register reset.");
  }

  function injectFault() {
    if (faultMode === "single") {
      execute([selectedBit]);
      return;
    }
    if (faultMode === "double") {
      execute([selectedBit, (selectedBit + 1) % 8]);
      return;
    }
    const first = Math.floor(Math.random() * 8);
    let second = Math.floor(Math.random() * 7);
    if (second >= first) second += 1;
    execute([first, second]);
  }

  function reset() {
    const next = runSimulation({ operands: [operandA, operandB] });
    setResult(next);
    setMessage("Register reset. No fault injected.");
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Silicon Roulette home">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </span>
          <span className="brand-name">silicon<span>roulette</span></span>
        </a>
        <div className="topbar-meta">
          <span className="status-dot" />
          <span>SIMULATION ONLINE</span>
          <span className="meta-divider" />
          <span>UVM COMPUTER SCIENCE FAIR</span>
        </div>
        <a className="fair-date" href="https://uvm.edu/" target="_blank" rel="noreferrer">
          DEC 11 <span>’26</span>
          <span className="arrow" aria-hidden="true">↗</span>
        </a>
      </header>

      <section className="intro">
        <div className="eyebrow"><span>01</span> THE BIT FLIP LAB</div>
        <h1>One tiny flip.<br /><span>A world of difference.</span></h1>
        <p>
          Inject a fault into a virtual processor. Follow the error as it travels —
          and see what error correction can catch.
        </p>
        <div className="intro-rule" />
      </section>

      <section className="workspace" aria-label="Hardware fault simulator">
        <div className="panel sim-panel">
          <div className="panel-heading">
            <div>
              <span className="section-index">SIMULATION / 001</span>
              <h2>Set up a run</h2>
            </div>
            <span className="live-tag"><span className="status-dot" /> LIVE</span>
          </div>

          <div className="operation-row">
            <label>
              <span>OPERAND A</span>
              <div className="number-input">
                <input
                  type="number"
                  min="0"
                  max="255"
                  step="1"
                  value={operandA}
                  onChange={(event) => updateOperands(clampByte(event.target.value), operandB)}
                  aria-label="Operand A"
                />
                <small>DEC</small>
              </div>
            </label>
            <span className="operator" aria-hidden="true">+</span>
            <label>
              <span>OPERAND B</span>
              <div className="number-input">
                <input
                  type="number"
                  min="0"
                  max="255"
                  step="1"
                  value={operandB}
                  onChange={(event) => updateOperands(operandA, clampByte(event.target.value))}
                  aria-label="Operand B"
                />
                <small>DEC</small>
              </div>
            </label>
            <div className="operation-result">
              <span>ALU OUTPUT</span>
              <strong>{result.expectedValue}</strong>
              <small className="carry-status">CARRY OUT {result.carry ? "1" : "0"}</small>
            </div>
          </div>

          <div className="fault-divider"><span>FAULT INJECTION</span><span /></div>

          <div className="fault-controls">
            <label className="mode-control">
              <span>FAULT PATTERN</span>
              <select
                value={faultMode}
                onChange={(event) => setFaultMode(event.target.value as FaultMode)}
                aria-label="Fault pattern"
              >
                <option value="single">Single bit flip</option>
                <option value="double">Double bit flip</option>
                <option value="random">Random double flip</option>
              </select>
            </label>
            <label className="mode-control bit-control">
              <span>TARGET BIT</span>
              <select
                value={selectedBit}
                onChange={(event) => setSelectedBit(Number(event.target.value))}
                disabled={faultMode === "random"}
                aria-label="Target bit"
              >
                {Array.from({ length: 8 }, (_, bit) => (
                  <option value={bit} key={bit}>BIT {bit} · {2 ** bit}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="bit-register" aria-label={`8-bit result ${registerBits}`}>
            {registerBits.split("").map((bit, index) => {
              const bitIndex = 7 - index;
              return (
                <div
                  className={`register-bit ${faultSet.has(bitIndex) ? "is-faulted" : ""}`}
                  key={bitIndex}
                >
                  <span>{bitIndex}</span>
                  <strong>{bit}</strong>
                </div>
              );
            })}
          </div>

          <div className="action-row">
            <button className="inject-button" onClick={injectFault}>
              <span className="button-icon" aria-hidden="true">↯</span>
              INJECT FAULT
              <span className="button-arrow" aria-hidden="true">↗</span>
            </button>
            <button className="reset-button" onClick={reset}>RESET REGISTER <span>↺</span></button>
          </div>
          <p className="helper-text" aria-live="polite">{message}</p>
        </div>

        <div className="panel flow-panel">
          <div className="panel-heading">
            <div>
              <span className="section-index">DATA PATH / LIVE TRACE</span>
              <h2>Follow the fault</h2>
            </div>
            <span className="run-counter">RUN <b>{String(runCount).padStart(3, "0")}</b></span>
          </div>

          <div className="pipeline">
            <div className="pipeline-node">
              <span className="node-glyph cpu-glyph" aria-hidden="true"><i /><i /><i /><i /></span>
              <span className="node-label">CPU / ALU</span>
              <span className="node-value">{result.operands[0]} + {result.operands[1]}</span>
            </div>
            <span className="pipeline-link" aria-hidden="true"><i /></span>
            <div className={`pipeline-node ${result.faultBits.length ? "fault-node" : ""}`}>
              <span className="node-glyph register-glyph" aria-hidden="true">R</span>
              <span className="node-label">REGISTER</span>
              <span className="node-value">{byte(result.conventionalValue)}</span>
            </div>
            <span className={`pipeline-link ${result.faultBits.length ? "fault-link" : ""}`} aria-hidden="true"><i /></span>
            <div className="pipeline-split">
              <span className="split-junction" />
              <span className="split-path" />
            </div>
            <div className="memory-branches">
              <div className="memory-branch">
                <span className="branch-line" aria-hidden="true" />
                <div className={`memory-node ${result.conventionalStatus === "corrupted" ? "node-error" : ""}`}>
                  <span className="memory-name">STANDARD RAM</span>
                  <strong>{byte(result.conventionalValue)}</strong>
                  <span className={result.conventionalStatus === "corrupted" ? "result-error" : "result-ok"}>
                    {result.conventionalStatus === "corrupted" ? "● CORRUPTED" : "● INTACT"}
                  </span>
                </div>
              </div>
              <div className="memory-branch protected-branch">
                <span className="branch-line" aria-hidden="true" />
                <div className={`memory-node ${result.protectedStatus === "detected" ? "node-detected" : result.protectedStatus === "corrected" ? "node-corrected" : ""}`}>
                  <span className="memory-name">ECC-PROTECTED RAM</span>
                  <strong>{result.protectedValue === null ? "— — — — — — — —" : byte(result.protectedValue)}</strong>
                  <span className={
                    result.protectedStatus === "detected"
                      ? "result-detected"
                      : result.protectedStatus === "corrected"
                        ? "result-corrected"
                        : "result-ok"
                  }>
                    {result.protectedStatus === "detected"
                      ? "● ERROR DETECTED"
                      : result.protectedStatus === "corrected"
                        ? "● ERROR CORRECTED"
                        : "● INTACT"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="trace-footer">
            <div className="trace-status">
              <span className={`trace-indicator ${result.faultBits.length ? "trace-alert" : ""}`} />
              <span>{result.faultBits.length ? "FAULT PROPAGATED" : "NO ACTIVE FAULTS"}</span>
            </div>
            <span className="syndrome-label">SYNDROME <b>{result.syndrome.toString(2).padStart(4, "0")}</b></span>
          </div>
        </div>
      </section>

      <section className="bottom-grid">
        <div className="panel compare-panel">
          <div className="bottom-heading">
            <span className="section-index">SIDE BY SIDE</span>
            <h2>Same fault. Different outcome.</h2>
          </div>
          <div className="comparison">
            <div className="compare-row compare-header">
              <span>MEMORY TYPE</span><span>STORED VALUE</span><span>OUTCOME</span>
            </div>
            <div className="compare-row">
              <span><i className="key-dot standard" /> Standard memory</span>
              <code>{byte(result.conventionalValue)} <small>({result.conventionalValue})</small></code>
              <span className={result.conventionalStatus === "corrupted" ? "table-bad" : "table-good"}>
                {result.conventionalStatus === "corrupted" ? "Silent corruption" : "No error"}
              </span>
            </div>
            <div className="compare-row">
              <span><i className="key-dot protected" /> SECDED protected</span>
              <code>{result.protectedValue === null ? "────────" : byte(result.protectedValue)} <small>({result.protectedValue ?? "—"})</small></code>
              <span className={result.protectedStatus === "detected" ? "table-warn" : "table-good"}>
                {result.protectedStatus === "corrected" ? "Corrected" : result.protectedStatus === "detected" ? "Detected · uncorrectable" : "No error"}
              </span>
            </div>
          </div>
        </div>

        <aside className="insight-card">
          <div className="insight-top">
            <span className="section-index">THE BIG IDEA</span>
            <span className="insight-mark" aria-hidden="true">✳</span>
          </div>
          <h2>Errors happen.<br /><em>Silence is the problem.</em></h2>
          <p>
            A flipped bit can turn a correct answer into a quiet mistake.
            SECDED memory can correct one bad bit — or flag two before they go unnoticed.
          </p>
          <span className="insight-foot">SINGLE ERROR CORRECTION · DOUBLE ERROR DETECTION</span>
        </aside>
      </section>

      <footer className="footer">
        <span>BUILT TO MAKE THE INVISIBLE, VISIBLE.</span>
        <span>AN INTERACTIVE COMPUTER RELIABILITY EXPERIMENT</span>
      </footer>
    </main>
  );
}

function clampByte(value: string): number {
  if (value === "") return 0;
  return Math.max(0, Math.min(255, Math.trunc(Number(value))));
}

export default App;
