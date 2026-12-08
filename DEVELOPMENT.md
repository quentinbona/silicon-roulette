# Development

## Prerequisites

- Node.js 22.12+
- npm 10+

## Commands

```sh
npm ci             # Install the locked dependency tree
npm run dev        # Start Vite's development server
npm test           # Run the simulation engine tests once
npm run test:watch # Re-run tests as files change
npm run build      # Type-check and create the static production site in dist/
npm run preview    # Serve the production build locally
```

## Architecture

```text
src/
  vendor/
    qb-design-system.css  Vendored shared design tokens and base styles
  simulation/
    engine.ts       Pure CPU creation, validation, and instruction execution
    faultEngine.ts  Targeted/random fault injection and propagation tracking
    faultTypes.ts   Fault configuration, records, provenance, outcomes, and trace events
    random.ts       Shared deterministic xorshift32 generator
    secded.ts       Extended Hamming SECDED (13,8) codec
    memory.ts       256-byte protected/unprotected memory banks
    memoryComparison.ts Paired protected/unprotected memory scenarios
    programs.ts     Preloaded demonstration programs
    types.ts        Instruction, program, flags, and CPU state types
    engine.test.ts  CPU instruction and boundary tests
    faultEngine.test.ts  Fault injection, propagation, and outcome tests
    secded.test.ts  Exhaustive SECDED data/single/double-bit tests
    memory.test.ts  Addressable memory mode tests
    memoryComparison.test.ts  Paired mode and multi-bit limitation tests
  components/
    MemoryComparison.tsx  Interactive seeded ECC memory comparison
  App.tsx           React controls, guided scenarios, timeline, diagnostics, and CPU state
  main.tsx          Browser entry point
  styles.css        Application styles and responsive layouts
```

The simulation layer has no browser or React dependency. `createCpu` validates a program and returns a fresh CPU state; `stepCpu` returns a new state after one instruction; `runCpu` is a bounded helper for automated/programmatic execution. `faultEngine.ts` layers targeted and seeded random bit flips over this engine, keeps a clean reference CPU, tracks provenance, and records bounded execution/fault/diagnostic events independently of React. `secded.ts` owns the pure 13-bit codec; `memory.ts` exposes immutable 256-byte protected and unprotected RAM banks; `memoryComparison.ts` creates a seeded scenario once and applies the same scenario to both banks. The UI configures experiments and displays their state. Clickable CPU RAM bits inject real targeted faults through the fault engine; the ECC focus buttons only emphasize one of the two simultaneously simulated comparison lanes. Keep simulation rules in `src/simulation/` and test them with Vitest; keep presentation and interaction in the UI.

## Design system

The app vendors the MIT-licensed `qb-design-system.css` stylesheet in `src/vendor/` and imports it before `src/styles.css` in `src/main.tsx`. Its shared palette, typography, and browser foundations supply the base layer; the app's existing theme variables alias those tokens, while layout and component styling remain in `src/styles.css`. Keep the vendor file checked in so builds do not depend on a sibling repository; fonts continue to load from Google Fonts as before.

## Instruction and machine semantics

- There are two 8-bit general-purpose registers, `R0` and `R1`. The PC is an instruction index, not a RAM address. Instruction memory and data RAM are separate.
- RAM contains 256 bytes addressed directly from 0 through 255. Uninitialized bytes are zero. `LOAD Rn, [address]` copies RAM to a register; `STORE Rn, [address]` copies a register to RAM. Both addresses and initial memory values are validated.
- `ADD Rn, Rm` and `SUB Rn, Rm` replace the destination register and wrap the result modulo 256. `Z` means result is zero, `N` is the result's high bit, `C` means addition carry-out or subtraction borrow, and `V` means signed 8-bit overflow.
- `LOAD` updates `Z` and `N` and clears `C` and `V`. Arithmetic updates all flags. `STORE`, `JMP`, `JZ`, and `HALT` preserve flags.
- `JMP index` branches to an absolute instruction index. `JZ index` does so only when `Z` is set. Targets must reference an instruction in the program. Sequential execution increments PC; reaching the end halts with PC equal to the instruction count. `HALT` keeps PC on its own instruction, and subsequent steps do nothing.
- `createCpu(program)` is the reset operation: it restores zeroed registers/flags and a fresh RAM initialized from that program.
- Targeted injection flips one selected bit in a register or RAM byte immediately, before the next instruction. Its recorded execution step is one-based and names that upcoming instruction.
- Random injection makes one probability trial before each instruction. A successful trial selects one of both registers and all 256 RAM addresses uniformly, then selects one of eight bits. Probability is in `[0, 1]`; seed is an unsigned 32-bit integer. Seed zero maps to a fixed non-zero PRNG state so it remains deterministic.
- Fault provenance follows affected data from RAM through `LOAD`, through `ADD`/`SUB`, and into `STORE`; tainted zero flags are tracked through `JZ`. Overwriting a value with clean data removes its active taint, but the fault's recorded propagation history remains.
- The execution timeline is recorded by the fault simulation engine and retains the latest 200 events. Diagnostic counts compare the current simulated CPU state to its fault-free reference.
- Each fault simulation executes a parallel, fault-free reference CPU. Outcomes are normal when state matches; silent data corruption when data/flags differ without a control-flow divergence; detected error when the simulator's reference monitor sees divergent PCs; and invalid execution when the simulated PC/state cannot safely execute.
- Extended Hamming SECDED (13,8) uses even parity, Hamming parity at codeword positions 1, 2, 4, and 8, overall parity at position 13, and data at positions 3, 5, 6, 7, 9, 10, 11, and 12. The codec's bit-array index 0 corresponds to codeword position 1.
- SECDED corrects every single-bit error and detects every double-bit error. It cannot guarantee correct classification for more than two errors: some patterns are miscorrected and some multi-bit patterns are undetected. The tests include both cases.
- The memory comparison uses one generated sequence of distinct codeword-bit positions for both modes. Data positions flip the corresponding bit in both; a parity-position fault only flips the protected codeword because unprotected memory has no parity storage.
- The protected/unprotected comparison is a separate memory experiment; it does not change the CPU's plain-RAM instruction semantics. SECDED outcomes are educational simulation results, not diagnoses of physical hardware.
- **Detected error in the CPU fault view is a simulator reference comparison, not a modeled hardware detector or real hardware diagnosis.**
- The presentation guide loads deterministic clean, propagation, and branch-divergence scenarios. Its suggested timestamps are a talk outline, not runtime telemetry.
- Run `npm test` and `npm run build` before opening a pull request.
- Do not add a backend, telemetry, secrets, or paid-service requirement; the app is a static site.
