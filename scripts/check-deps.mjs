import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkgPath = path.join(rootDir, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

const runtimeDeps = Object.keys(pkg.dependencies ?? {});
if (runtimeDeps.length > 0) {
	console.error(
		`[check-deps] FAIL: 2026 n8n Verified Community Nodes require 0 runtime dependencies, found: ${runtimeDeps.join(', ')}`,
	);
	process.exit(1);
}

const allowedImports = new Set(['n8n-workflow']);
const scanDirs = ['credentials', 'nodes'];
const importRe = /^\s*(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/gm;

function walkTsFiles(dir) {
	if (!fs.existsSync(dir)) return [];
	const entries = fs.readdirSync(dir, { withFileTypes: true });
	const files = [];
	for (const entry of entries) {
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			files.push(...walkTsFiles(fullPath));
		} else if (entry.isFile() && entry.name.endsWith('.ts')) {
			files.push(fullPath);
		}
	}
	return files;
}

const violations = [];
for (const relDir of scanDirs) {
	for (const file of walkTsFiles(path.join(rootDir, relDir))) {
		const content = fs.readFileSync(file, 'utf8');
		for (const match of content.matchAll(importRe)) {
			const spec = match[1];
			if (!spec.startsWith('.') && !allowedImports.has(spec)) {
				violations.push(`${path.relative(rootDir, file)} -> ${spec}`);
			}
		}
	}
}

if (violations.length > 0) {
	console.error(
		`[check-deps] FAIL: Disallowed runtime imports found:\n${violations.map((v) => `  - ${v}`).join('\n')}`,
	);
	process.exit(1);
}

console.log('[check-deps] PASS: 0 runtime dependencies and only allowed imports.');
