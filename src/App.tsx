import { useState } from "react";
import MemoryComparison from "./components/MemoryComparison";
import {
  configureFaultSimulation,
  createFaultSimulation,
  injectTargetedFault,
  stepFaultSimulation,
} from "./simulation/faultEngine";
import { DEMO_PROGRAMS } from "./simulation/programs";
import { RAM_SIZE } from "./simulation/types";
import type {
  FaultConfig,
  FaultLocation,
  FaultSimulationState,
  SimulationTimelineEvent,
} from "./simulation/faultTypes";
import type { CpuProgram, Instruction } from "./simulation/types";

const RAM_PAGE_SIZE = 16;
const INITIAL_PROGRAM = DEMO_PROGRAMS[0];
const INITIAL_FAULT_CONFIG: FaultConfig = { probability: 0, seed: 12_345 };
const GUIDED_SCENARIOS = [
  { id: "baseline", time: "0:00", title: "Clean baseline", detail: "Step ADD AND STORE. RAM[12] ends at 42." },
  { id: "propagation", time: "0:45", title: "Follow a flipped bit", detail: "Flip RAM[10] bit 0, then follow LOAD → ADD → STORE." },
  { id: "branch", time: "1:30", title: "Watch control flow diverge", detail: "A flipped input changes the JZ decision." },
] as const;

type GuidedScenarioId = (typeof GUIDED_SCENARIOS)[number]["id"];

function byte(value: number): string {
  return value.toString(2).padStart(8, "0");
}

function formatInstruction(instruction: Instruction): string {
  switch (instruction.op) {
    case "LOAD":
      return `LOAD  R${instruction.register}, [${instruction.address}]`;
    case "STORE":
      return `STORE R${instruction.register}, [${instruction.address}]`;
    case "ADD":
    case "SUB":
      return `${instruction.op.padEnd(5, " ")} R${instruction.destination}, R${instruction.source}`;
    case "JMP":
    case "JZ":
      return `${instruction.op.padEnd(5, " ")} ${instruction.target}`;
    case "HALT":
      return "HALT";
  }
}

function App() {
  const [selectedProgramId, setSelectedProgramId] = useState(INITIAL_PROGRAM.id);
  const [simulation, setSimulation] = useState<FaultSimulationState>(
    () => createFaultSimulation(INITIAL_PROGRAM, INITIAL_FAULT_CONFIG),
  );
  const [probability, setProbability] = useState(INITIAL_FAULT_CONFIG.probability);
  const [seed, setSeed] = useState(INITIAL_FAULT_CONFIG.seed);
  const [targetKind, setTargetKind] = useState<FaultLocation["kind"]>("ram");
  const [targetRegister, setTargetRegister] = useState<0 | 1>(0);
  const [targetAddress, setTargetAddress] = useState(10);
  const [targetBit, setTargetBit] = useState(0);
  const [ramPage, setRamPage] = useState(0);
  const [activeGuide, setActiveGuide] = useState<GuidedScenarioId | null>("baseline");

  const cpu = simulation.cpu;
  const selectedProgram = DEMO_PROGRAMS.find(({ id }) => id === selectedProgramId) ?? INITIAL_PROGRAM;
  const firstAddress = ramPage * RAM_PAGE_SIZE;

  function chooseProgram(program: CpuProgram) {
    setActiveGuide(null);
    setSelectedProgramId(program.id);
    setSimulation(createFaultSimulation(program, { probability, seed }));
    setRamPage(0);
  }

  function reset() {
    setActiveGuide(null);
    setSimulation(createFaultSimulation(selectedProgram, { probability, seed }));
  }

  function step() {
    setSimulation((current) => stepFaultSimulation(current));
  }

  function injectTargeted() {
    setActiveGuide(null);
    const location: FaultLocation = targetKind === "register"
      ? { kind: "register", register: targetRegister }
      : { kind: "ram", address: targetAddress };
    setSimulation((current) => injectTargetedFault(current, location, targetBit));
  }

  function changeConfig(next: FaultConfig) {
    setActiveGuide(null);
    setProbability(next.probability);
    setSeed(next.seed);
    setSimulation((current) => configureFaultSimulation(current, next));
  }

  function loadGuidedScenario(id: GuidedScenarioId) {
    const config = { probability: 0, seed };
    const program = id === "branch"
      ? DEMO_PROGRAMS.find(({ id: programId }) => programId === "branch-if-zero") ?? INITIAL_PROGRAM
      : INITIAL_PROGRAM;
    let nextSimulation = createFaultSimulation(program, config);

    if (id === "propagation") {
      nextSimulation = injectTargetedFault(nextSimulation, { kind: "ram", address: 10 }, 0);
    } else if (id === "branch") {
      nextSimulation = injectTargetedFault(nextSimulation, { kind: "ram", address: 11 }, 0);
    }

    setActiveGuide(id);
    setProbability(0);
    setSelectedProgramId(program.id);
    setSimulation(nextSimulation);
    setTargetKind("ram");
    setTargetAddress(id === "branch" ? 11 : 10);
    setTargetBit(0);
    setRamPage(0);
  }

  function injectRamBit(address: number, bit: number) {
    setActiveGuide(null);
    setTargetKind("ram");
    setTargetAddress(address);
    setTargetBit(bit);
    setSimulation((current) => injectTargetedFault(current, { kind: "ram", address }, bit));
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="https://quentinbona.com" aria-label="Quentin Bona portfolio home">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </span>
          <span className="brand-name">Quentin Bona</span>
        </a>
        <nav className="project-nav" aria-label="Project navigation">
          <a href="#cpu-workspace">CPU lab</a>
          <a href="#memory-comparison-title">Memory reliability</a>
          <a href="https://quentinbona.com/projects.html">Portfolio ↗</a>
        </nav>
        <div className="topbar-meta">
          <span className={`status-dot ${cpu.halted || simulation.executionError ? "is-halted" : ""}`} />
          <span>{simulation.executionError ? "INVALID EXECUTION" : cpu.halted ? "PROCESSOR HALTED" : "VIRTUAL CPU READY"}</span>
          <span className="meta-divider" />
          <span>UVM COMPUTER SCIENCE FAIR</span>
        </div>
        <a className="fair-date" href="https://uvm.edu/" target="_blank" rel="noreferrer">
          DEC 11 <span>’26</span>
          <span className="arrow" aria-hidden="true">↗</span>
        </a>
      </header>

      <section className="dashboard-metrics" aria-label="Live simulation metrics">
        <div>
          <span>CPU STATE</span>
          <strong><i className={`status-dot ${cpu.halted || simulation.executionError ? "is-halted" : ""}`} />{simulation.executionError ? "INVALID" : cpu.halted ? "HALTED" : "READY"}</strong>
        </div>
        <div><span>PROGRAM COUNTER</span><strong>{String(cpu.pc).padStart(2, "0")}</strong></div>
        <div><span>EXECUTED STEPS</span><strong>{simulation.executionStep}</strong></div>
        <div><span>FAULT EVENTS</span><strong>{simulation.faults.length}</strong></div>
        <div><span>RANDOM PROBABILITY</span><strong>{Math.round(simulation.config.probability * 100)}%</strong></div>
      </section>

      <section className="intro">
        <div className="eyebrow"><span>01</span> THE VIRTUAL CPU LAB</div>
        <h1>A computer, one step<br /><span>at a time.</span></h1>
        <p>
          Step a deterministic 8-bit CPU, inject controlled faults, and compare
          observed propagation with a SECDED-protected memory model.
        </p>
        <div className="intro-rule" />
      </section>

      <section className="guided-tour panel" aria-labelledby="guided-tour-title">
        <div className="guided-tour-heading">
          <div>
            <span className="section-index">PRESENTATION GUIDE / ABOUT 3 MINUTES</span>
            <h2 id="guided-tour-title">A short path through the experiment</h2>
          </div>
          <a href="#memory-comparison-title">Jump to ECC comparison ↓</a>
        </div>
        <ol className="guided-scenarios">
          {GUIDED_SCENARIOS.map((scenario) => (
            <li key={scenario.id}>
              <button
                type="button"
                className={activeGuide === scenario.id ? "active-guide" : ""}
                aria-pressed={activeGuide === scenario.id}
                onClick={() => loadGuidedScenario(scenario.id)}
              >
                <span>{scenario.time} · {scenario.title}</span>
                <small>{scenario.detail}</small>
              </button>
            </li>
          ))}
          <li>
            <a className="guided-ecc-note" href="#memory-comparison-title">
              <span>2:15 · ECC side-by-side</span>
              <small>Use the comparison below: select a data bit and compare SECDED correction with plain RAM corruption.</small>
            </a>
          </li>
        </ol>
      </section>

      <section className="cpu-workspace" id="cpu-workspace" aria-label="Virtual CPU simulator">
        <section className="panel program-panel" aria-labelledby="program-title">
          <div className="panel-heading">
            <div>
              <span className="section-index">PROGRAM / INSTRUCTION MEMORY</span>
              <h2 id="program-title">Choose a program</h2>
            </div>
            <span className={`live-tag ${cpu.halted || simulation.executionError ? "halted-tag" : ""}`}>
              <span className="status-dot" /> {simulation.executionError ? "ERROR" : cpu.halted ? "HALTED" : "READY"}
            </span>
          </div>

          <label className="program-picker">
            <span>DEMONSTRATION</span>
            <select
              value={selectedProgram.id}
              onChange={(event) => {
                const program = DEMO_PROGRAMS.find(({ id }) => id === event.target.value);
                if (program) chooseProgram(program);
              }}
            >
              {DEMO_PROGRAMS.map((program) => (
                <option value={program.id} key={program.id}>{program.name}</option>
              ))}
            </select>
          </label>
          <p className="program-description">{selectedProgram.description}</p>

          <div className="code-heading">
            <span>ADDR</span><span>INSTRUCTION</span><span>STATE</span>
          </div>
          <ol className="instruction-list" aria-label="Program instructions">
            {cpu.program.instructions.map((instruction, index) => {
              const isCurrent = !cpu.halted && cpu.pc === index;
              const hasExecuted = cpu.halted
                ? cpu.haltReason === "instruction" ? index <= cpu.pc : index < cpu.pc
                : index < cpu.pc;
              return (
                <li className={`${isCurrent ? "current-instruction" : ""} ${hasExecuted ? "executed-instruction" : ""}`} key={index}>
                  <span className="instruction-address">{String(index).padStart(2, "0")}</span>
                  <code>{formatInstruction(instruction)}</code>
                  <span className="instruction-state">{isCurrent ? "NEXT" : hasExecuted ? "DONE" : ""}</span>
                </li>
              );
            })}
          </ol>

          <div className="execution-controls">
            <button className="step-button" onClick={step} disabled={cpu.halted || Boolean(simulation.executionError)}>
              <span aria-hidden="true">▶</span>
              STEP INSTRUCTION
              <span className="button-shortcut">PC {String(cpu.pc).padStart(2, "0")}</span>
            </button>
            <button className="reset-button" onClick={reset}>RESET CPU <span>↺</span></button>
          </div>
          <p className="helper-text" aria-live="polite">
            {simulation.executionError
              ? `Execution stopped: ${simulation.executionError}`
              : cpu.halted
              ? cpu.haltReason === "instruction" ? "HALT instruction reached." : "Program ended."
              : `Next step: ${formatInstruction(cpu.program.instructions[cpu.pc])}`}
          </p>
        </section>

        <section className="panel state-panel" aria-labelledby="state-title">
          <div className="panel-heading">
            <div>
              <span className="section-index">PROCESSOR / CURRENT STATE</span>
              <h2 id="state-title">Inside the CPU</h2>
            </div>
            <span className="pc-indicator">PC <b>{String(cpu.pc).padStart(2, "0")}</b></span>
          </div>

          <OutcomeBanner simulation={simulation} />

          <div className="register-bank">
            {([0, 1] as const).map((index) => {
              const value = cpu.registers[index];
              return (
              <div className={`register-card ${simulation.provenance.registers[index].length ? "fault-tainted" : ""}`} key={index}>
                <span className="register-name">REGISTER R{index}</span>
                <strong>{byte(value)}</strong>
                <span className="register-decimal">DEC <b>{value}</b></span>
              </div>
              );
            })}
          </div>

          <div className="flags-heading">
            <span>STATUS FLAGS</span><span>UPDATED BY LOAD · ADD · SUB</span>
          </div>
          <div className="flag-bank" aria-label="CPU status flags">
            <Flag name="Z" label="ZERO" value={cpu.flags.zero} />
            <Flag name="N" label="NEGATIVE" value={cpu.flags.negative} />
            <Flag name="C" label="CARRY / BORROW" value={cpu.flags.carry} />
            <Flag name="V" label="OVERFLOW" value={cpu.flags.overflow} />
          </div>

          <div className="ram-heading">
            <div>
              <span className="section-index">DATA MEMORY</span>
              <h3>Addressable RAM <small>{RAM_SIZE} × 8-BIT</small></h3>
            </div>
            <label className="ram-page-picker">
              <span>PAGE</span>
              <select value={ramPage} onChange={(event) => setRamPage(Number(event.target.value))} aria-label="RAM page">
                {Array.from({ length: RAM_SIZE / RAM_PAGE_SIZE }, (_, page) => (
                  <option value={page} key={page}>
                    {String(page * RAM_PAGE_SIZE).padStart(3, "0")}–{String(page * RAM_PAGE_SIZE + RAM_PAGE_SIZE - 1).padStart(3, "0")}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="ram-grid" role="group" aria-label={`Clickable binary RAM addresses ${firstAddress} through ${firstAddress + RAM_PAGE_SIZE - 1}`}>
            {cpu.ram.slice(firstAddress, firstAddress + RAM_PAGE_SIZE).map((value, index) => {
              const address = firstAddress + index;
              return (
                <div className={`ram-cell ${value !== 0 ? "ram-in-use" : ""} ${simulation.provenance.ram[address].length ? "fault-tainted" : ""}`} key={address}>
                  <span>{String(address).padStart(3, "0")}</span>
                  <div className="ram-bits" role="group" aria-label={`Byte at RAM address ${address}`}>
                    {Array.from({ length: 8 }, (_, position) => 7 - position).map((bit) => {
                      const bitValue = (value >> bit) & 1;
                      return (
                        <button
                          type="button"
                          className={bitValue ? "ram-bit is-one" : "ram-bit"}
                          key={bit}
                          aria-label={`Flip bit ${bit} at RAM address ${address}; currently ${bitValue}`}
                          title={`Flip bit ${bit} at RAM[${address}]`}
                          disabled={cpu.halted || Boolean(simulation.executionError)}
                          onClick={() => injectRamBit(address, bit)}
                        >
                          {bitValue}
                        </button>
                      );
                    })}
                  </div>
                  <code>{value.toString(16).padStart(2, "0").toUpperCase()}</code>
                </div>
              );
            })}
          </div>
          <p className="ram-legend"><i /> Non-zero byte <span>Click a bit to flip · binary bits 7 → 0</span></p>
        </section>
      </section>

      <section className="trace-workspace" aria-label="Execution trace and simulated diagnostics">
        <ExecutionTimeline events={simulation.timeline} />
        <DiagnosticConsole simulation={simulation} />
      </section>

      <section className="fault-lab" aria-label="Fault injection and propagation">
        <div className="panel fault-control-panel">
          <div className="panel-heading">
            <div>
              <span className="section-index">FAULT INJECTION / CONTROLLED EXPERIMENT</span>
              <h2>Choose where to flip a bit</h2>
            </div>
          </div>

          <div className="target-controls">
            <label className="fault-field">
              <span>TARGET LOCATION</span>
              <select value={targetKind} onChange={(event) => setTargetKind(event.target.value as FaultLocation["kind"])}>
                <option value="register">Register</option>
                <option value="ram">RAM byte</option>
              </select>
            </label>
            {targetKind === "register" ? (
              <label className="fault-field">
                <span>REGISTER</span>
                <select value={targetRegister} onChange={(event) => setTargetRegister(Number(event.target.value) as 0 | 1)}>
                  <option value={0}>R0</option>
                  <option value={1}>R1</option>
                </select>
              </label>
            ) : (
              <label className="fault-field">
                <span>RAM ADDRESS</span>
                <input
                  type="number"
                  min="0"
                  max={RAM_SIZE - 1}
                  step="1"
                  value={targetAddress}
                  onChange={(event) => setTargetAddress(clampInteger(event.target.value, 0, RAM_SIZE - 1))}
                />
              </label>
            )}
            <label className="fault-field">
              <span>BIT POSITION</span>
              <select value={targetBit} onChange={(event) => setTargetBit(Number(event.target.value))}>
                {Array.from({ length: 8 }, (_, bit) => (
                  <option value={bit} key={bit}>BIT {bit} · 2^{bit}</option>
                ))}
              </select>
            </label>
            <button
              className="inject-button"
              onClick={injectTargeted}
              disabled={cpu.halted || Boolean(simulation.executionError)}
            >
              ↯ INJECT TARGETED FAULT
            </button>
          </div>

          <div className="random-controls">
            <label className="probability-field">
              <span>RANDOM FAULT PROBABILITY <b>{Math.round(probability * 100)}%</b></span>
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={Math.round(probability * 100)}
                onChange={(event) => changeConfig({ probability: Number(event.target.value) / 100, seed })}
              />
              <small>Chance of one random register/RAM bit flip before each instruction.</small>
            </label>
            <label className="seed-field">
              <span>RANDOM SEED</span>
              <input
                type="number"
                min="0"
                max="4294967295"
                step="1"
                value={seed}
                onChange={(event) => changeConfig({
                  probability,
                  seed: clampInteger(event.target.value, 0, 0xffff_ffff),
                })}
              />
            </label>
          </div>
          <p className="simulator-note">
            Faults are software simulations for education, not diagnoses of physical hardware.
          </p>
        </div>

        <div className="panel fault-history-panel">
          <div className="panel-heading">
            <div>
              <span className="section-index">FAULT TRACE / TAINT PROPAGATION</span>
              <h2>Follow affected data</h2>
            </div>
            <span className="run-counter">{simulation.faults.length} {simulation.faults.length === 1 ? "FAULT" : "FAULTS"}</span>
          </div>
          {simulation.faults.length === 0 ? (
            <p className="fault-empty">No faults injected. Enable a probability or target a bit to start an experiment.</p>
          ) : (
            <ol className="fault-history-list">
              {[...simulation.faults].reverse().map((fault) => (
                <li className="fault-event" key={fault.id}>
                  <div className="fault-event-heading">
                    <span>FAULT {String(fault.id).padStart(3, "0")} · BEFORE STEP {String(fault.executionStep).padStart(3, "0")}</span>
                    <strong>
                      {fault.location.kind === "register" ? `R${fault.location.register}` : `RAM[${fault.location.address}]`}
                      {" · BIT "}{fault.bit}
                    </strong>
                  </div>
                  <code className="fault-values">{byte(fault.originalValue)} <span>→</span> {byte(fault.corruptedValue)}</code>
                  {fault.propagation.length === 0 ? (
                    <p className="propagation-empty">Injected; not read by an executed instruction yet.</p>
                  ) : (
                    <ol className="propagation-list">
                      {fault.propagation.map((event, index) => (
                        <li key={`${fault.id}-${event.executionStep}-${index}`}>
                          <span>STEP {String(event.executionStep).padStart(3, "0")}</span>
                          <code>{event.instruction}</code>
                          <span>{event.from} → {event.to}{event.kind === "control" ? " · BRANCH" : ""}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>

      <MemoryComparison />

      <section className="bottom-grid">
        <div className="panel reference-panel">
          <div className="bottom-heading">
            <span className="section-index">INSTRUCTION SET</span>
            <h2>Seven simple instructions.</h2>
          </div>
          <div className="instruction-reference">
            <span><code>LOAD</code> RAM → register</span>
            <span><code>STORE</code> register → RAM</span>
            <span><code>ADD</code> add registers</span>
            <span><code>SUB</code> subtract registers</span>
            <span><code>JMP</code> branch always</span>
            <span><code>JZ</code> branch if zero</span>
            <span><code>HALT</code> stop CPU</span>
          </div>
        </div>

        <aside className="insight-card">
          <div className="insight-top">
            <span className="section-index">HOW THIS CPU WORKS</span>
            <span className="insight-mark" aria-hidden="true">✳</span>
          </div>
          <h2>Small machine.<br /><em>Real ideas.</em></h2>
          <p>
            Registers and RAM hold unsigned bytes. Arithmetic wraps at 255;
            flags preserve the carry, borrow, and signed overflow information.
          </p>
          <span className="insight-foot">8-BIT DATA · 256 ADDRESSABLE BYTES · STEP-BY-STEP</span>
        </aside>
      </section>

      <footer className="footer">
        <span>BUILT TO MAKE THE INVISIBLE, VISIBLE.</span>
        <span>AN INTERACTIVE COMPUTER ARCHITECTURE EXPERIMENT</span>
      </footer>
    </main>
  );
}

function Flag({ name, label, value }: { name: string; label: string; value: boolean }) {
  return (
    <div className={`flag-card ${value ? "flag-active" : ""}`}>
      <strong>{value ? "1" : "0"}</strong>
      <span>{name} · {label}</span>
    </div>
  );
}

function ExecutionTimeline({ events }: { events: SimulationTimelineEvent[] }) {
  const visibleEvents = events.slice(-16);
  return (
    <section className="panel timeline-panel" aria-labelledby="timeline-title">
      <div className="panel-heading">
        <div>
          <span className="section-index">STATE CHANGES / SIMULATION EVENTS</span>
          <h2 id="timeline-title">Execution timeline</h2>
        </div>
        <span className="run-counter">{events.length} EVENTS</span>
      </div>
      {visibleEvents.length === 0 ? (
        <p className="timeline-empty">Step the CPU or inject a bit to create a trace from actual simulation events.</p>
      ) : (
        <ol className="timeline-list" aria-live="polite">
          {visibleEvents.map((event) => (
            <li className={`timeline-event timeline-${event.kind}`} key={event.id}>
              <span className="timeline-id">T{String(event.id).padStart(3, "0")}</span>
              {event.kind === "fault" ? (
                <>
                  <div className="timeline-main">
                    <strong>BIT FLIP · {event.location.kind === "register" ? `R${event.location.register}` : `RAM[${event.location.address}]`} · BIT {event.bit}</strong>
                    <code>{byte(event.originalValue)} <span>→</span> {byte(event.corruptedValue)}</code>
                  </div>
                  <small>BEFORE STEP {String(event.executionStep).padStart(2, "0")}</small>
                </>
              ) : event.kind === "instruction" ? (
                <>
                  <div className="timeline-main">
                    <strong>{event.instruction}</strong>
                    <small>PC {String(event.pcBefore).padStart(2, "0")} → {String(event.pcAfter).padStart(2, "0")} · R0 {byte(event.registersAfter[0])} · R1 {byte(event.registersAfter[1])}</small>
                  </div>
                  <span className={`timeline-outcome timeline-outcome-${event.outcome}`}>{event.outcome.replaceAll("-", " ")}</span>
                </>
              ) : (
                <>
                  <div className="timeline-main">
                    <strong>INVALID EXECUTION</strong>
                    <small>{event.message}</small>
                  </div>
                  <small>STEP {String(event.executionStep).padStart(2, "0")}</small>
                </>
              )}
            </li>
          ))}
        </ol>
      )}
      {events.length > visibleEvents.length && (
        <p className="timeline-footnote">Showing the latest {visibleEvents.length} of {events.length} retained events.</p>
      )}
    </section>
  );
}

function DiagnosticConsole({ simulation }: { simulation: FaultSimulationState }) {
  const { cpu, referenceCpu } = simulation;
  const differingRegisters = cpu.registers
    .map((value, index) => value !== referenceCpu.registers[index] ? `R${index}` : null)
    .filter((name): name is string => name !== null);
  const differingAddresses = cpu.ram
    .map((value, address) => value !== referenceCpu.ram[address] ? address : null)
    .filter((address): address is number => address !== null);
  const differingFlags = (Object.keys(cpu.flags) as (keyof typeof cpu.flags)[])
    .filter((flag) => cpu.flags[flag] !== referenceCpu.flags[flag]);

  const statusMessage = simulation.outcome === "invalid-execution"
    ? simulation.executionError ?? "Execution stopped because the simulated state is invalid."
    : simulation.outcome === "detected-error"
      ? "The reference monitor observed a program-counter divergence."
      : simulation.outcome === "silent-data-corruption"
        ? "Simulated state differs from the fault-free reference; no CPU hardware detector is modeled."
        : "Observed state matches the fault-free reference.";

  return (
    <section className="panel diagnostic-panel" aria-labelledby="diagnostic-title">
      <div className="panel-heading">
        <div>
          <span className="section-index">REFERENCE MONITOR / SIMULATED ONLY</span>
          <h2 id="diagnostic-title">Diagnostic output</h2>
        </div>
      </div>
      <div className={`diagnostic-state diagnostic-${simulation.outcome}`} role="status" aria-live="polite">
        <strong>{simulation.outcome.replaceAll("-", " ")}</strong>
        <p>{statusMessage}</p>
      </div>
      <dl className="diagnostic-metrics">
        <div><dt>PROGRAM COUNTER</dt><dd>{cpu.pc} <span>/ ref {referenceCpu.pc}</span></dd></div>
        <div><dt>REGISTER DIFFERENCES</dt><dd>{differingRegisters.length} <span>{differingRegisters.length ? `· ${differingRegisters.join(", ")}` : "· none"}</span></dd></div>
        <div><dt>RAM DIFFERENCES</dt><dd>{differingAddresses.length} <span>{differingAddresses.length ? `· ${differingAddresses.map((address) => `[${address}]`).join(", ")}` : "· none"}</span></dd></div>
        <div><dt>FLAG DIFFERENCES</dt><dd>{differingFlags.length} <span>{differingFlags.length ? `· ${differingFlags.join(", ")}` : "· none"}</span></dd></div>
      </dl>
      <p className="diagnostic-caveat">This output compares two simulated CPU states. It is not a diagnosis of physical hardware.</p>
    </section>
  );
}

function OutcomeBanner({ simulation }: { simulation: FaultSimulationState }) {
  const messages = {
    normal: "No divergence from the fault-free reference CPU.",
    "silent-data-corruption": "State differs from the reference; the virtual CPU has no hardware error detector.",
    "detected-error": "Simulator reference monitor detected control-flow divergence; this is not hardware detection.",
    "invalid-execution": simulation.executionError ?? "Execution stopped because the simulated CPU state is invalid.",
  } satisfies Record<FaultSimulationState["outcome"], string>;

  return (
    <div className={`outcome-banner outcome-${simulation.outcome}`} role="status" aria-live="polite">
      <span>{simulation.outcome.replaceAll("-", " ")}</span>
      <small>{messages[simulation.outcome]}</small>
    </div>
  );
}

function clampInteger(value: string, minimum: number, maximum: number): number {
  if (value === "") return minimum;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return minimum;
  return Math.max(minimum, Math.min(maximum, Math.trunc(parsed)));
}

export default App;
