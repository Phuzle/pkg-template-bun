import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import type { ModuleFormat, TemplateConfig } from "./types";

const DEFAULT_CONFIG: TemplateConfig = {
	name: "@phuzle/my-package",
	version: "0.1.0",
	description: "A Bun-powered npm package.",
	license: "MIT",
	author: "",
	homepage: "",
	repository: "",
	keywords: [],
	registry: "https://npm.registry.hpanel.phuzle.com/",
	entrypoints: [{ name: ".", input: "./src/index.ts" }],
	build: {
		outdir: "./dist",
		formats: ["esm", "cjs"],
		sourcemap: true,
		minify: false,
		external: [],
	},
	files: ["esm", "cjs", "types"],
	packageManager: "bun@1.3.9",
	type: "module",
	sideEffects: false,
	engines: {
		node: ">=18",
	},
	publishConfig: {},
};

async function fileExists(filePath: string): Promise<boolean> {
	try {
		await access(filePath, constants.F_OK);
		return true;
	} catch {
		return false;
	}
}

function parseCsv(inputValue: string): string[] {
	return inputValue
		.split(",")
		.map((value) => value.trim())
		.filter(Boolean);
}

function normalizeSubpath(name: string): string {
	if (name === ".") return ".";
	if (name.startsWith("./")) return name;
	return `./${name}`;
}

function parseEntrypoints(value: string): TemplateConfig["entrypoints"] {
	const parsed = value
		.split(",")
		.map((pair) => pair.trim())
		.filter(Boolean)
		.map((pair) => {
			const [rawName, rawInput] = pair.split(":").map((segment) =>
				segment.trim()
			);
			if (!rawName || !rawInput) {
				throw new Error(
					"Invalid entrypoint format. Use comma-separated pairs like .:./src/index.ts,./utils:./src/utils.ts",
				);
			}
			return { name: normalizeSubpath(rawName), input: rawInput };
		});

	if (parsed.length === 0) {
		throw new Error("At least one entrypoint is required.");
	}

	return parsed;
}

async function ensureEntrypointFiles(
	entrypoints: TemplateConfig["entrypoints"],
): Promise<void> {
	for (const entry of entrypoints) {
		if (await fileExists(entry.input)) {
			continue;
		}

		const absoluteDir = path.dirname(path.resolve(entry.input));
		await mkdir(absoluteDir, { recursive: true });

		const functionName = entry.name === "."
			? "index"
			: entry.name.replace("./", "").replaceAll(/[^a-zA-Z0-9]/g, "_");

		const fileContent =
			`export function ${functionName}() {\n  return \"${entry.name} ready\";\n}\n`;
		await writeFile(entry.input, fileContent, "utf8");
	}
}

async function loadExistingConfig(): Promise<TemplateConfig> {
	if (!(await fileExists("./config.json"))) {
		return DEFAULT_CONFIG;
	}

	const raw = await readFile("./config.json", "utf8");
	return {
		...DEFAULT_CONFIG,
		...JSON.parse(raw),
		build: {
			...DEFAULT_CONFIG.build,
			...(JSON.parse(raw).build ?? {}),
		},
	} as TemplateConfig;
}

const existing = await loadExistingConfig();
const rl = createInterface({ input, output });

async function ask(prompt: string, defaultValue: string): Promise<string> {
	const answer = await rl.question(`${prompt} (${defaultValue}): `);
	return answer.trim() || defaultValue;
}

try {
	const name = await ask("Package name", existing.name);
	const version = await ask("Version", existing.version);
	const description = await ask("Description", existing.description ?? "");
	const license = await ask("License", existing.license ?? "MIT");
	const author = await ask("Author", existing.author ?? "");
	const repository = await ask(
		"Repository URL",
		typeof existing.repository === "string" ? existing.repository : "",
	);
	const homepage = await ask("Homepage", existing.homepage ?? "");
	const keywordsRaw = await ask(
		"Keywords (comma separated)",
		(existing.keywords ?? []).join(","),
	);
	const entrypointsRaw = await ask(
		"Entrypoints (. and subpaths, format subpath:input)",
		existing.entrypoints.map((entry) => `${entry.name}:${entry.input}`)
			.join(","),
	);
	const formatsRaw = await ask(
		"Build formats (comma separated: esm,cjs)",
		existing.build.formats.join(","),
	);
	const outdir = await ask("Build output directory", existing.build.outdir);
	const registry = await ask(
		"Publish registry",
		existing.registry ?? "https://npm.registry.hpanel.phuzle.com/",
	);

	const config: TemplateConfig = {
		...existing,
		name,
		version,
		description,
		license,
		author,
		repository,
		homepage,
		keywords: parseCsv(keywordsRaw),
		registry,
		entrypoints: parseEntrypoints(entrypointsRaw),
		build: {
			...existing.build,
			outdir,
			formats: parseCsv(formatsRaw) as ModuleFormat[],
		},
	};

	await ensureEntrypointFiles(config.entrypoints);
	await writeFile(
		"./config.json",
		`${JSON.stringify(config, null, "\t")}\n`,
		"utf8",
	);

	output.write(
		"\nconfig.json generated successfully. Run 'bun run build' next.\n",
	);
} finally {
	rl.close();
}
