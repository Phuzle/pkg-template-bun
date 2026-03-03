# Bun npm package template

Config-driven Bun template for publishing npm packages to `https://npm.registry.hpanel.phuzle.com/`.

## Features

- Interactive `init` script to scaffold `config.json`
- Dynamic package metadata generation during `build`
- Multi-entry exports (root + subpath exports)
- Multi-format outputs (`esm`, `cjs`)
- Multi-target JavaScript outputs (`es2020`, `es2015`, `es5`)
- Type declaration generation (`dist/types`)
- Private registry-ready publish defaults

## Setup

```bash
bun install
```

## 1) Initialize template config

```bash
bun run init:template
```

This creates/updates `config.json` and adds missing entrypoint files if needed.

## 2) Build

```bash
bun run build
```

Build output:

- `dist/esm/<target>/...`
- `dist/cjs/<target>/...`
- `dist/types/...`
- `dist/package.json` (generated from `config.json`)

## 3) Publish to private registry

```bash
npm adduser --registry https://npm.registry.hpanel.phuzle.com/
npm run publish:private
```

`publish:private` publishes the generated `dist` package.

## Config format

`config.json` controls package identity, export entrypoints, build targets/formats, and registry settings.

Entrypoint example:

```json
{
	"entrypoints": [
		{ "name": ".", "input": "./src/index.ts" },
		{ "name": "./utils", "input": "./src/utils.ts" }
	]
}
```
