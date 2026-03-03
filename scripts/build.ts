import { build } from "esbuild";
import {
	access,
	copyFile,
	mkdir,
	readFile,
	rm,
	writeFile,
} from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import type { TemplateConfig } from "./types";

function assertTemplateConfig(config: TemplateConfig): void {
	if (!config.name || !config.version) {
		throw new Error("config.json requires 'name' and 'version'.");
	}
	if (!Array.isArray(config.entrypoints) || config.entrypoints.length === 0) {
		throw new Error(
			"config.json requires at least one entrypoint in 'entrypoints'.",
		);
	}
	if (
		!Array.isArray(config.build.formats) ||
		config.build.formats.length === 0
	) {
		throw new Error(
			"config.json requires at least one build format in 'build.formats'.",
		);
	}
}

function normalizeSubpath(name: string): string {
	if (name === ".") return ".";
	if (name.startsWith("./")) return name;
	return `./${name}`;
}

function subpathToBaseFile(subpath: string): string {
	if (subpath === ".") return "index";
	return `${subpath.slice(2)}/index`;
}

function getEntrypointMap(
	entrypoints: TemplateConfig["entrypoints"],
): Record<string, string> {
	return Object.fromEntries(
		entrypoints.map((
			{ name, input },
		) => [subpathToBaseFile(normalizeSubpath(name)), input]),
	);
}

function createExportsMap(config: TemplateConfig): Record<string, unknown> {
	const exportsMap: Record<string, unknown> = {};
	const hasEsm = config.build.formats.includes("esm");
	const hasCjs = config.build.formats.includes("cjs");

	for (const rawEntrypoint of config.entrypoints) {
		const subpath = normalizeSubpath(rawEntrypoint.name);
		const baseFile = subpathToBaseFile(subpath);
		const conditions: Record<string, string> = {
			types: `./types/${baseFile}.d.ts`,
		};

		if (hasEsm) {
			conditions.import = `./esm/${baseFile}.js`;
		}

		if (hasCjs) {
			conditions.require = `./cjs/${baseFile}.cjs`;
		}

		conditions.default = hasEsm
			? `./esm/${baseFile}.js`
			: `./cjs/${baseFile}.cjs`;

		exportsMap[subpath] = conditions;
	}

	return exportsMap;
}

async function fileExists(filePath: string): Promise<boolean> {
	try {
		await access(filePath, constants.F_OK);
		return true;
	} catch {
		return false;
	}
}

const rawConfig = await readFile("./config.json", "utf8");
const config = JSON.parse(rawConfig) as TemplateConfig;

assertTemplateConfig(config);

const outdir = config.build.outdir || "./dist";
const entryPoints = getEntrypointMap(config.entrypoints);

await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });

for (const format of config.build.formats) {
	await build({
		entryPoints,
		outdir: path.join(outdir, format),
		bundle: true,
		platform: "neutral",
		format,
		sourcemap: config.build.sourcemap ?? true,
		minify: config.build.minify ?? false,
		splitting: format === "esm",
		outExtension: format === "cjs" ? { ".js": ".cjs" } : undefined,
		external: config.build.external ?? [],
		packages: "external",
		logLevel: "info",
	});
}

const tscProcess = Bun.spawnSync(["bunx", "tsc", "-p", "tsconfig.build.json"], {
	stdout: "inherit",
	stderr: "inherit",
});

if (tscProcess.exitCode !== 0) {
	throw new Error(
		`Type declaration build failed with exit code ${tscProcess.exitCode}.`,
	);
}

const exportsMap = createExportsMap(config);
const rootEntrypoint = config.entrypoints.find((entry) =>
	normalizeSubpath(entry.name) === "."
);
const rootBaseFile = subpathToBaseFile(
	rootEntrypoint ? normalizeSubpath(rootEntrypoint.name) : ".",
);

const generatedPackageJson = {
	name: config.name,
	version: config.version,
	description: config.description,
	license: config.license,
	author: config.author,
	homepage: config.homepage,
	repository: config.repository,
	keywords: config.keywords,
	type: config.type ?? "module",
	main: `./cjs/${rootBaseFile}.cjs`,
	module: `./esm/${rootBaseFile}.js`,
	types: `./types/${rootBaseFile}.d.ts`,
	exports: exportsMap,
	files: config.files ?? ["esm", "cjs", "types"],
	sideEffects: config.sideEffects ?? false,
	engines: config.engines,
	packageManager: config.packageManager,
	publishConfig: {
		...(config.publishConfig ?? {}),
		registry: config.registry ?? "https://npm.registry.hpanel.phuzle.com/",
	},
};

await writeFile(
	path.join(outdir, "package.json"),
	`${JSON.stringify(generatedPackageJson, null, "\t")}\n`,
	"utf8",
);

if (await fileExists("./README.md")) {
	await copyFile("./README.md", path.join(outdir, "README.md"));
}

if (await fileExists("./LICENSE")) {
	await copyFile("./LICENSE", path.join(outdir, "LICENSE"));
}
