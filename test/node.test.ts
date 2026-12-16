import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { IExecuteFunctions } from 'n8n-workflow';

import { VietCodexApi } from '../credentials/VietCodexApi.credentials';
import { VietCodex } from '../nodes/VietCodex/VietCodex.node';
import {
	buildToolRequest,
	executeVietCodexJob,
	normalizeBaseUrl,
	type HttpRequestFn,
} from '../nodes/VietCodex/transport';

const PACKAGE_ROOT = path.resolve(__dirname, '..');

test('package.json complies with 2026 n8n Verified Community Node rules (0 runtime dependencies)', () => {
	const pkgPath = path.join(PACKAGE_ROOT, 'package.json');
	const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
		name: string;
		license: string;
		keywords: string[];
		dependencies?: Record<string, string>;
		devDependencies?: Record<string, string>;
		n8n?: {
			n8nNodesApiVersion: number;
			credentials: string[];
			nodes: string[];
		};
	};

	assert.equal(pkg.name, 'n8n-nodes-vietcodex');
	assert.equal(pkg.license, 'MIT');
	assert.ok(pkg.keywords.includes('n8n-community-node-package'));
	assert.equal(Object.keys(pkg.dependencies ?? {}).length, 0);
	assert.ok(pkg.devDependencies?.typescript);
	assert.deepEqual(pkg.n8n, {
		n8nNodesApiVersion: 1,
		credentials: ['dist/credentials/VietCodexApi.credentials.js'],
		nodes: ['dist/nodes/VietCodex/VietCodex.node.js'],
	});
});

test('VietCodexApi credentials define Bearer auth and /v1/credits/balance test endpoint', () => {
	const creds = new VietCodexApi();
	assert.equal(creds.name, 'vietCodexApi');
	assert.equal(creds.displayName, 'VietCodex API');

	const apiKeyProp = creds.properties.find((p) => p.name === 'apiKey');
	const baseUrlProp = creds.properties.find((p) => p.name === 'baseUrl');
	assert.ok(apiKeyProp);
	assert.equal(apiKeyProp.typeOptions?.password, true);
	assert.ok(baseUrlProp);
	assert.equal(baseUrlProp.default, 'https://api.vietcodex.com');

	assert.deepEqual(creds.authenticate, {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	});

	assert.deepEqual(creds.test, {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/v1/credits/balance',
			method: 'GET',
		},
	});
});

test('normalizeBaseUrl trims trailing slashes and defaults to https://api.vietcodex.com', () => {
	assert.equal(normalizeBaseUrl(undefined), 'https://api.vietcodex.com');
	assert.equal(normalizeBaseUrl('  '), 'https://api.vietcodex.com');
	assert.equal(normalizeBaseUrl('https://api.vietcodex.com///'), 'https://api.vietcodex.com');
	assert.equal(normalizeBaseUrl('http://localhost:8000/'), 'http://localhost:8000');
});

test('buildToolRequest maps all 7 operations across 4 resources accurately', () => {
	assert.deepEqual(
		buildToolRequest('video', 'extractHardsubSrt', {
			videoUrl: 'https://example.com/clip.mp4',
			language: 'zh',
		}),
		{
			path: '/v1/video/hardsub-srt',
			body: {
				video_url: 'https://example.com/clip.mp4',
				language: 'zh',
			},
		},
	);

	assert.deepEqual(
		buildToolRequest('audio', 'transcribe', {
			audioUrl: 'https://example.com/speech.mp3',
			language: 'vi',
			outputFormat: 'vtt',
		}),
		{
			path: '/v1/audio/transcribe',
			body: {
				audio_url: 'https://example.com/speech.mp3',
				language: 'vi',
				output_format: 'vtt',
			},
		},
	);

	assert.deepEqual(
		buildToolRequest('audio', 'separateStems', {
			audioUrl: 'https://example.com/song.mp3',
			stems: '4stems',
		}),
		{
			path: '/v1/audio/separate-stems',
			body: {
				audio_url: 'https://example.com/song.mp3',
				stems: '4stems',
			},
		},
	);

	assert.deepEqual(
		buildToolRequest('pdf', 'extractTables', {
			pdfUrl: 'https://example.com/invoice.pdf',
			borderless: true,
		}),
		{
			path: '/v1/pdf/extract-tables',
			body: {
				pdf_url: 'https://example.com/invoice.pdf',
				borderless: true,
			},
		},
	);

	assert.deepEqual(
		buildToolRequest('pdf', 'compress', {
			pdfUrl: 'https://example.com/big.pdf',
			level: 'extreme',
		}),
		{
			path: '/v1/pdf/compress',
			body: {
				pdf_url: 'https://example.com/big.pdf',
				level: 'extreme',
			},
		},
	);

	assert.deepEqual(
		buildToolRequest('image', 'generateQrArt', {
			urlContent: 'https://vietcodex.com',
			prompt: 'cyberpunk neon pagoda',
		}),
		{
			path: '/v1/image/qr-art',
			body: {
				url_content: 'https://vietcodex.com',
				prompt: 'cyberpunk neon pagoda',
			},
		},
	);

	assert.deepEqual(
		buildToolRequest('image', 'pixelate', {
			imageUrl: 'https://example.com/avatar.png',
			pixelSize: 12,
			paletteSize: 16,
		}),
		{
			path: '/v1/image/pixelate',
			body: {
				image_url: 'https://example.com/avatar.png',
				pixel_size: 12,
				palette_size: 16,
			},
		},
	);

	assert.deepEqual(
		buildToolRequest('image', 'pixelate', {
			imageUrl: 'https://example.com/avatar.png',
		}),
		{
			path: '/v1/image/pixelate',
			body: {
				image_url: 'https://example.com/avatar.png',
			},
		},
	);

	assert.throws(() => buildToolRequest('video', 'unknownOp', {}), /Unsupported/);
});

test('executeVietCodexJob returns immediately when ?wait=true finishes with DONE', async () => {
	const calls: Array<{ method: string; url: string; qs?: unknown; body?: unknown }> = [];
	const httpRequest: HttpRequestFn = async (opts) => {
		calls.push({ method: opts.method, url: opts.url, qs: opts.qs, body: opts.body });
		return {
			job_id: 'job_sync_1',
			status: 'DONE',
			result: { srt: '1\n00:00:00,000 --> 00:00:01,000\nHello' },
			charged_credits: 40,
		};
	};

	const res = await executeVietCodexJob(httpRequest, {
		baseUrl: 'https://api.vietcodex.com/',
		path: '/v1/video/hardsub-srt',
		body: { video_url: 'https://example.com/a.mp4', language: 'auto' },
		sleepFn: async () => {},
	});

	assert.equal(res.status, 'DONE');
	assert.equal(res.job_id, 'job_sync_1');
	assert.equal(calls.length, 1);
	assert.deepEqual(calls[0], {
		method: 'POST',
		url: 'https://api.vietcodex.com/v1/video/hardsub-srt',
		qs: { wait: 'true' },
		body: { video_url: 'https://example.com/a.mp4', language: 'auto' },
	});
});

test('executeVietCodexJob polls GET /v1/jobs/{job_id} on QUEUED/PROCESSING until DONE', async () => {
	const calls: Array<{ method: string; url: string }> = [];
	let pollCount = 0;
	const httpRequest: HttpRequestFn = async (opts) => {
		calls.push({ method: opts.method, url: opts.url });
		if (opts.method === 'POST') {
			return {
				job_id: 'job_async_42',
				status: 'QUEUED',
			};
		}
		pollCount += 1;
		if (pollCount === 1) {
			return { job_id: 'job_async_42', status: 'PROCESSING' };
		}
		return {
			job_id: 'job_async_42',
			status: 'DONE',
			result: { tables_markdown: '| a | b |' },
		};
	};

	const res = await executeVietCodexJob(httpRequest, {
		baseUrl: 'https://api.vietcodex.com',
		path: '/v1/pdf/extract-tables',
		body: { pdf_url: 'https://example.com/doc.pdf', borderless: false },
		pollIntervalMs: 1,
		maxPollAttempts: 5,
		sleepFn: async () => {},
	});

	assert.equal(res.status, 'DONE');
	assert.equal(pollCount, 2);
	assert.deepEqual(calls, [
		{ method: 'POST', url: 'https://api.vietcodex.com/v1/pdf/extract-tables' },
		{ method: 'GET', url: 'https://api.vietcodex.com/v1/jobs/job_async_42' },
		{ method: 'GET', url: 'https://api.vietcodex.com/v1/jobs/job_async_42' },
	]);
});

test('executeVietCodexJob throws descriptive error when job ends with FAILED or TIMEOUT', async () => {
	const httpRequest: HttpRequestFn = async (opts) => {
		if (opts.method === 'POST') {
			return { job_id: 'job_fail_9', status: 'PROCESSING' };
		}
		return {
			job_id: 'job_fail_9',
			status: 'FAILED',
			error_code: 'SSRF_BLOCKED',
			error_message: 'Private IP target rejected',
		};
	};

	await assert.rejects(
		() =>
			executeVietCodexJob(httpRequest, {
				baseUrl: 'https://api.vietcodex.com',
				path: '/v1/image/pixelate',
				body: { image_url: 'http://127.0.0.1/x.png' },
				pollIntervalMs: 1,
				maxPollAttempts: 3,
				sleepFn: async () => {},
			}),
		/SSRF_BLOCKED.*Private IP target rejected/,
	);

	const timeoutRequest: HttpRequestFn = async () => ({
		job_id: 'job_timeout_1',
		status: 'TIMEOUT',
		error_code: 'GPU_BUSY',
		error_message: 'GPU leased by studio',
	});

	await assert.rejects(
		() =>
			executeVietCodexJob(timeoutRequest, {
				baseUrl: 'https://api.vietcodex.com',
				path: '/v1/video/hardsub-srt',
				body: { video_url: 'https://example.com/v.mp4', language: 'auto' },
				sleepFn: async () => {},
			}),
		/GPU_BUSY.*GPU leased by studio/,
	);

	const neverDoneRequest: HttpRequestFn = async (opts) =>
		opts.method === 'POST'
			? { job_id: 'job_slow_7', status: 'QUEUED' }
			: { job_id: 'job_slow_7', status: 'PROCESSING' };

	await assert.rejects(
		() =>
			executeVietCodexJob(neverDoneRequest, {
				baseUrl: 'https://api.vietcodex.com',
				path: '/v1/pdf/compress',
				body: { pdf_url: 'https://example.com/a.pdf', level: 'recommended' },
				pollIntervalMs: 1,
				maxPollAttempts: 2,
				sleepFn: async () => {},
			}),
		/POLL_TIMEOUT.*job_slow_7/,
	);
});

test('VietCodex node throws NodeOperationError when continueOnFail is false', async () => {
	const node = new VietCodex();
	const failingContext = {
		getInputData: () => [{ json: {} }],
		getCredentials: async () => ({ apiKey: 'vc_live_test', baseUrl: 'https://api.vietcodex.com' }),
		getNodeParameter: (name: string, _index?: number, fallback?: unknown) => {
			const table: Record<string, unknown> = {
				resource: 'audio',
				operation: 'separateStems',
				audioUrl: 'https://example.com/song.mp3',
				additionalOptions: { stems: '2stems' },
			};
			return name in table ? table[name] : fallback;
		},
		continueOnFail: () => false,
		getNode: () => ({ name: 'VietCodex', type: 'n8n-nodes-vietcodex.vietCodex', typeVersion: 1 }),
		helpers: {
			httpRequestWithAuthentication: async () => ({
				job_id: 'job_fail_strict',
				status: 'FAILED',
				error_code: 'INSUFFICIENT_CREDITS',
				error_message: 'Balance too low',
			}),
		},
	} as unknown as IExecuteFunctions;

	await assert.rejects(() => node.execute.call(failingContext), /INSUFFICIENT_CREDITS.*Balance too low/);
});

test('VietCodex node executes with n8n httpRequestWithAuthentication and handles continueOnFail', async () => {
	const node = new VietCodex();
	assert.equal(node.description.name, 'vietCodex');
	assert.equal(node.description.displayName, 'VietCodex');
	assert.equal(node.description.credentials?.[0]?.name, 'vietCodexApi');

	const resourceProp = node.description.properties.find((p) => p.name === 'resource');
	assert.ok(resourceProp && 'options' in resourceProp);
	const resourceValues = (resourceProp.options as Array<{ value: string }>).map((o) => o.value);
	assert.deepEqual(resourceValues.sort(), ['audio', 'image', 'pdf', 'video']);

	// Enforce n8n non-required-fields-in-collection rule: every top-level field other than
	// resource/operation/collection must be marked required: true.
	for (const prop of node.description.properties) {
		if (prop.name === 'resource' || prop.name === 'operation' || prop.type === 'collection') {
			continue;
		}
		assert.equal(prop.required, true, `Top-level field "${prop.name}" must be required: true or inside Additional Options`);
	}

	const fakeContext = {
		getInputData: () => [{ json: {} }, { json: {} }],
		getCredentials: async () => ({ apiKey: 'vc_live_test', baseUrl: 'https://api.vietcodex.com' }),
		getNodeParameter: (name: string, index: number, fallback?: unknown) => {
			const table: Record<string, unknown> = {
				resource: index === 0 ? 'image' : 'video',
				operation: index === 0 ? 'generateQrArt' : 'extractHardsubSrt',
				urlContent: 'https://vietcodex.com',
				prompt: 'watercolor lotus',
				videoUrl: 'https://example.com/bad.mp4',
				additionalOptions: index === 0 ? {} : { language: 'zh' },
			};
			return name in table ? table[name] : fallback;
		},
		continueOnFail: () => true,
		getNode: () => ({ name: 'VietCodex', type: 'n8n-nodes-vietcodex.vietCodex', typeVersion: 1 }),
		helpers: {
			httpRequestWithAuthentication: async (_credName: string, opts: { body?: { video_url?: string } }) => {
				if (opts.body?.video_url) {
					return {
						job_id: 'job_err_2',
						status: 'FAILED',
						error_code: 'DOWNLOAD_FAILED',
						error_message: '404 Not Found',
					};
				}
				return {
					job_id: 'job_ok_1',
					status: 'DONE',
					result: { image_url: 'https://api.vietcodex.com/v1/artifacts/job_ok_1/qr_art.png' },
				};
			},
		},
	} as unknown as IExecuteFunctions;

	const output = await node.execute.call(fakeContext);
	assert.equal(output.length, 1);
	assert.equal(output[0].length, 2);
	assert.equal(output[0][0].json.job_id, 'job_ok_1');
	assert.equal(output[0][0].pairedItem?.item, 0);
	assert.match(String(output[0][1].json.error), /DOWNLOAD_FAILED/);
	assert.equal(output[0][1].pairedItem?.item, 1);
});

test('examples/douyin-hardsub-to-sheets.json is valid importable n8n workflow JSON', () => {
	const examplePath = path.join(PACKAGE_ROOT, 'examples', 'douyin-hardsub-to-sheets.json');
	const wf = JSON.parse(fs.readFileSync(examplePath, 'utf8')) as {
		name: string;
		nodes: Array<{ type: string; parameters?: Record<string, unknown> }>;
		connections: Record<string, unknown>;
	};

	assert.ok(typeof wf.name === 'string' && wf.name.length > 0);
	assert.ok(Array.isArray(wf.nodes) && wf.nodes.length >= 3);
	const vcNode = wf.nodes.find((n) => n.type === 'n8n-nodes-vietcodex.vietCodex');
	assert.ok(vcNode);
	assert.equal(vcNode.parameters?.resource, 'video');
	assert.equal(vcNode.parameters?.operation, 'extractHardsubSrt');
	assert.ok(wf.nodes.some((n) => n.type === 'n8n-nodes-base.googleSheets'));
	assert.ok(wf.connections && typeof wf.connections === 'object');
});
