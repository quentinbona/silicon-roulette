# Silicon Roulette

An interactive hardware fault injection and error propagation simulator for the UVM Computer Science Fair on December 11, 2026. Flip bits in an 8-bit virtual processor, trace the result through ordinary memory, and compare it with SECDED-protected memory.

The simulator is a client-side educational model. It demonstrates single-error correction and double-error detection; it does not interact with physical hardware or model every detail of a real processor or memory controller.

## Quick start

Requirements: Node.js 22.12 or newer and npm 10 or newer.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. See [DEVELOPMENT.md](./DEVELOPMENT.md) for project structure and commands, and [ROADMAP.md](./ROADMAP.md) for planned milestones.

## What works today

- 8-bit addition with configurable operands and carry-out.
- Targeted single-bit, adjacent double-bit, and random double-bit fault injection.
- A live data-path view and side-by-side standard versus ECC-protected memory results.
- Hamming SECDED (13,8) encoding, single-bit correction, and double-bit detection.
- Responsive interface, keyboard-accessible controls, and a reduced-motion preference.

## GitHub Pages

The repository includes a GitHub Actions workflow that tests and builds on pushes to `main`, then deploys `dist/` to GitHub Pages. In repository **Settings → Pages**, select **GitHub Actions** as the build and deployment source. The Vite base path is derived from `GITHUB_REPOSITORY` in Actions, so the project site works under `/<repository-name>/`.

To check the Pages build locally:

```sh
GITHUB_ACTIONS=true GITHUB_REPOSITORY=owner/silicon-roulette npm run build
```

## License

MIT. See [LICENSE](./LICENSE).
