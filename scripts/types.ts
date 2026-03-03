export type ModuleFormat = "esm" | "cjs";

export type TemplateConfig = {
	name: string;
	version: string;
	description?: string;
	license?: string;
	author?: string;
	homepage?: string;
	repository?: string;
	keywords?: string[];
	registry?: string;
	entrypoints: Array<{
		name: string;
		input: string;
	}>;
	build: {
		outdir: string;
		formats: ModuleFormat[];
		sourcemap: boolean;
		minify: boolean;
		external: string[];
	};
	files?: string[];
	packageManager?: string;
	type?: "module" | "commonjs";
	sideEffects?: boolean;
	engines?: Record<string, string>;
	publishConfig?: Record<string, string>;
};
