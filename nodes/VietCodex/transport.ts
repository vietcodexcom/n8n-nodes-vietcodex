import type { IDataObject, IHttpRequestOptions } from 'n8n-workflow';

export type VietCodexResource = 'video' | 'audio' | 'pdf' | 'image';

export type VietCodexOperation =
	| 'extractHardsubSrt'
	| 'transcribe'
	| 'separateStems'
	| 'extractTables'
	| 'compress'
	| 'generateQrArt'
	| 'pixelate';

export interface ToolRequestSpec {
	path: string;
	body: IDataObject;
}

export interface VietCodexJobResponse extends IDataObject {
	job_id?: string;
	status?: 'QUEUED' | 'PROCESSING' | 'DONE' | 'FAILED' | 'TIMEOUT' | string;
	result?: IDataObject;
	artifacts?: IDataObject;
	charged_credits?: number;
	estimated_credits?: number;
	error_code?: string;
	error_message?: string;
	error?: string;
	detail?: string;
}

export type HttpRequestFn = (options: IHttpRequestOptions) => Promise<unknown>;

export interface ExecuteJobOptions {
	baseUrl?: string;
	path: string;
	body: IDataObject;
	pollIntervalMs?: number;
	maxPollAttempts?: number;
	sleepFn?: (ms: number) => Promise<void>;
}

const DEFAULT_BASE_URL = 'https://api.vietcodex.com';
const DEFAULT_POLL_INTERVAL_MS = 2000;
const DEFAULT_MAX_POLL_ATTEMPTS = 90;

const defaultSleep = (ms: number): Promise<void> =>
	new Promise((resolve) => setTimeout(resolve, ms));

export function normalizeBaseUrl(baseUrl?: string): string {
	const trimmed = (baseUrl ?? '').trim();
	if (!trimmed) {
		return DEFAULT_BASE_URL;
	}
	return trimmed.replace(/\/+$/, '');
}

function asPositiveInt(value: unknown): number | undefined {
	if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
		return undefined;
	}
	return Math.trunc(value);
}

type RequestBuilder = (params: IDataObject) => ToolRequestSpec;

const TOOL_BUILDERS: Record<string, RequestBuilder> = {
	'video:extractHardsubSrt': (params) => ({
		path: '/v1/video/hardsub-srt',
		body: {
			video_url: String(params.videoUrl ?? ''),
			language: String(params.language ?? 'auto'),
		},
	}),
	'audio:transcribe': (params) => ({
		path: '/v1/audio/transcribe',
		body: {
			audio_url: String(params.audioUrl ?? ''),
			language: String(params.language ?? 'auto'),
			output_format: String(params.outputFormat ?? 'srt'),
		},
	}),
	'audio:separateStems': (params) => ({
		path: '/v1/audio/separate-stems',
		body: {
			audio_url: String(params.audioUrl ?? ''),
			stems: String(params.stems ?? '2stems'),
		},
	}),
	'pdf:extractTables': (params) => ({
		path: '/v1/pdf/extract-tables',
		body: {
			pdf_url: String(params.pdfUrl ?? ''),
			borderless: Boolean(params.borderless ?? false),
		},
	}),
	'pdf:compress': (params) => ({
		path: '/v1/pdf/compress',
		body: {
			pdf_url: String(params.pdfUrl ?? ''),
			level: String(params.level ?? 'recommended'),
		},
	}),
	'image:generateQrArt': (params) => ({
		path: '/v1/image/qr-art',
		body: {
			url_content: String(params.urlContent ?? ''),
			prompt: String(params.prompt ?? ''),
		},
	}),
	'image:pixelate': (params) => {
		const body: IDataObject = {
			image_url: String(params.imageUrl ?? ''),
		};
		const pixelSize = asPositiveInt(params.pixelSize);
		const paletteSize = asPositiveInt(params.paletteSize);
		if (pixelSize !== undefined) {
			body.pixel_size = pixelSize;
		}
		if (paletteSize !== undefined) {
			body.palette_size = paletteSize;
		}
		return {
			path: '/v1/image/pixelate',
			body,
		};
	},
};

export function buildToolRequest(
	resource: string,
	operation: string,
	params: IDataObject,
): ToolRequestSpec {
	const builder = TOOL_BUILDERS[`${resource}:${operation}`];
	if (!builder) {
		throw new Error(`Unsupported VietCodex operation: ${resource}.${operation}`);
	}
	return builder(params);
}

function formatJobError(res: VietCodexJobResponse, fallbackStatus: string): Error {
	const code = res.error_code ?? res.error ?? fallbackStatus;
	const msg = res.error_message ?? res.detail ?? `VietCodex job ended with status ${fallbackStatus}`;
	const jobSuffix = res.job_id ? ` (job_id: ${res.job_id})` : '';
	return new Error(`${code}: ${msg}${jobSuffix}`);
}

export async function executeVietCodexJob(
	httpRequest: HttpRequestFn,
	options: ExecuteJobOptions,
): Promise<VietCodexJobResponse> {
	const baseUrl = normalizeBaseUrl(options.baseUrl);
	const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
	const maxPollAttempts = options.maxPollAttempts ?? DEFAULT_MAX_POLL_ATTEMPTS;
	const sleepFn = options.sleepFn ?? defaultSleep;

	let current = (await httpRequest({
		method: 'POST',
		url: `${baseUrl}${options.path}`,
		qs: { wait: 'true' },
		body: options.body,
		json: true,
	})) as VietCodexJobResponse;

	if (current.status === 'FAILED' || current.status === 'TIMEOUT') {
		throw formatJobError(current, current.status);
	}

	if (current.status === 'DONE' || (!current.status && !current.job_id)) {
		return current;
	}

	if (current.status !== 'QUEUED' && current.status !== 'PROCESSING') {
		return current;
	}

	const jobId = current.job_id;
	if (!jobId) {
		throw new Error(`VietCodex returned status ${current.status} without a job_id`);
	}

	for (let attempt = 0; attempt < maxPollAttempts; attempt += 1) {
		await sleepFn(pollIntervalMs);
		current = (await httpRequest({
			method: 'GET',
			url: `${baseUrl}/v1/jobs/${encodeURIComponent(jobId)}`,
			json: true,
		})) as VietCodexJobResponse;

		if (current.status === 'DONE') {
			return current;
		}
		if (current.status === 'FAILED' || current.status === 'TIMEOUT') {
			throw formatJobError(current, current.status);
		}
	}

	throw new Error(
		`POLL_TIMEOUT: VietCodex job ${jobId} did not finish within ${maxPollAttempts} polling attempts`,
	);
}
