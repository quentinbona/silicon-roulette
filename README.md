# Silicon Roulette

**Status: In Progress** — approved for exhibition at the UVM Computer Science Fair on December 11, 2026.

![Silicon Roulette virtual CPU simulator overview](docs/screenshots/silicon-roulette-overview.png)

An interactive educational virtual CPU for the UVM Computer Science Fair on December 11, 2026. Select a demonstration program and single-step a tiny processor to follow its registers, status flags, program counter, and addressable RAM.

This is a deterministic, client-side teaching model, not a physical CPU. All faults and ECC behavior are simulated in software; results are not diagnoses of physical hardware.

## Quick start

Requirements: Node.js 22.12 or newer and npm 10 or newer.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. See [DEVELOPMENT.md](./DEVELOPMENT.md) for project structure and commands, and [ROADMAP.md](./ROADMAP.md) for planned milestones.

## What works today

- Two 8-bit general-purpose registers and 256 addressable bytes of data RAM.
- `LOAD`, `STORE`, `ADD`, `SUB`, `JMP`, `JZ`, and `HALT`.
- Single-step execution, CPU reset, and three preloaded demonstration programs.
- Clickable binary RAM bits for direct targeted fault injection.
- Zero, negative, carry/borrow, and signed-overflow flags.
- Targeted register/RAM bit flips and seeded random injection with configurable per-instruction probability.
- Fault provenance through loads, arithmetic, stores, and conditional branches, compared with a clean reference run.
- A bounded, state-backed execution timeline and simulated reference-monitor diagnostics.
- Hamming SECDED (13,8) memory encoding, decoding, single-bit correction, and double-bit detection.
- Side-by-side protected/unprotected memory experiments using the same reproducible seeded fault positions, including data and parity bits, with an ECC comparison-focus toggle.
- One-click guided scenarios for a clean baseline, fault propagation, and branch divergence, plus a short ECC comparison script.
- Strictly deterministic simulation independent of React, with automated instruction, fault, and edge-case tests.
- Responsive interface, keyboard-accessible controls, and a reduced-motion preference.

## CPU behavior

- Registers and RAM hold unsigned bytes, `0–255`. RAM addresses are direct byte addresses, `0–255`; uninitialized cells start at zero. Program instructions are separate from data RAM.
- `LOAD Rn, [address]` reads RAM into a register. `STORE Rn, [address]` writes a register to RAM. `ADD Rn, Rm` and `SUB Rn, Rm` update `Rn`.
- Arithmetic wraps modulo 256. `Z` is set when the 8-bit result is zero; `N` mirrors its high bit. `C` is carry-out for addition and borrow for subtraction. `V` is signed two's-complement overflow.
- `LOAD` updates `Z` and `N` and clears `C` and `V`. `ADD`/`SUB` update all four flags. `STORE`, `JMP`, `JZ`, and `HALT` preserve flags.
- The program counter indexes instructions, starting at zero. `JMP` and taken `JZ` use absolute instruction indexes, which must point inside the program. Other instructions advance the counter by one. Falling off the end halts with PC at the instruction count; `HALT` leaves PC on the halt instruction.
- `JZ` branches when `Z` is set. Reset restores registers, flags, PC, and RAM to the selected program's initial state.

See [DEVELOPMENT.md](./DEVELOPMENT.md) for instruction details and simulator architecture.

## Fault simulation

Targeted faults flip one selected bit immediately, before the next instruction. Random mode performs one probability trial before each instruction; on success it flips one uniformly selected bit in one of the two registers or 256 RAM bytes. The configurable 32-bit seed makes the random sequence repeatable. A parallel clean reference CPU is used to show divergence and trace tainted values.

Outcome labels describe this software model: **silent data corruption** means the virtual CPU state differs without a modeled CPU detector; **detected error** means the simulator's reference monitor noticed control-flow divergence; **invalid execution** means the simulator stopped on invalid CPU state. This project does not diagnose physical hardware, and simulator detection is not a hardware diagnosis.

## SECDED memory comparison

The memory lab encodes each 8-bit value as an extended Hamming (13,8) codeword: Hamming parity bits occupy positions 1, 2, 4, and 8; overall even parity is at position 13; data occupies positions 3, 5, 6, 7, 9, 10, 11, and 12. It runs one seeded list of bit faults against both memory modes. Data-bit faults map to the matching unprotected data bit; parity-bit faults only affect protected memory because unprotected memory has no parity cells.

SECDED guarantees correction of any single-bit error and detection of any double-bit error. It cannot reliably identify all errors involving more than two bits: some patterns can be miscorrected as a single-bit error, and others can appear valid while containing corrupted data. The simulator demonstrates these limitations; it is not a hardware diagnostic tool. The CPU's separate instruction simulation still uses plain RAM; the SECDED mode comparison is an independent memory experiment.

## GitHub Pages

The repository includes a GitHub Actions workflow that tests and builds on pushes to `main`, then deploys `dist/` to GitHub Pages. In repository **Settings → Pages**, select **GitHub Actions** as the build and deployment source. The Vite base path is derived from `GITHUB_REPOSITORY` in Actions, so the project site works under `/<repository-name>/`.

To check the Pages build locally:

```sh
GITHUB_ACTIONS=true GITHUB_REPOSITORY=owner/silicon-roulette npm run build
```

## License

MIT. See [LICENSE](./LICENSE).
