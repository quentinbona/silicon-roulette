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
  simulation/
    ecc.ts          SECDED (13,8) encode/decode and bit-flip primitives
    engine.ts       Validated, deterministic simulation orchestration
    types.ts        Domain input and result types
    engine.test.ts  Pure simulation and ECC tests
  App.tsx           React controls, trace, and result presentation
  main.tsx          Browser entry point
  styles.css        Application styles and responsive layouts
```

The simulation layer has no browser or React dependency: inputs are validated and a result is returned as plain data. UI state and random fault selection stay in the React layer. Keep new simulation rules in `src/simulation/` and test them with Vitest; keep presentation and interaction in the UI.

## Working agreements

- Keep the simulation deterministic: pass selected fault bit indices into `runSimulation` rather than generating randomness in the engine.
- Operands are unsigned bytes; addition wraps to 8 bits and reports carry separately.
- SECDED parity uses even parity and positions 1, 2, 4, 8, with the overall parity bit at position 13.
- Run `npm test` and `npm run build` before opening a pull request.
- Do not add a backend, telemetry, secrets, or paid-service requirement; the app is a static site.
