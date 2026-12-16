import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import {
	buildToolRequest,
	executeVietCodexJob,
	type HttpRequestFn,
} from './transport';

const REQUIRED_PARAM_KEYS: Record<string, string[]> = {
	'video:extractHardsubSrt': ['videoUrl'],
	'audio:transcribe': ['audioUrl'],
	'audio:separateStems': ['audioUrl'],
	'pdf:extractTables': ['pdfUrl'],
	'pdf:compress': ['pdfUrl'],
	'image:generateQrArt': ['urlContent', 'prompt'],
	'image:pixelate': ['imageUrl'],
};

const OPTIONAL_PARAM_KEYS: Record<string, string[]> = {
	'video:extractHardsubSrt': ['language'],
	'audio:transcribe': ['language', 'outputFormat'],
	'audio:separateStems': ['stems'],
	'pdf:extractTables': ['borderless'],
	'pdf:compress': ['level'],
	'image:pixelate': ['pixelSize', 'paletteSize'],
};

export class VietCodex implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'VietCodex',
		name: 'vietCodex',
		icon: { light: 'file:vietcodex.svg', dark: 'file:vietcodex.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["resource"] + ": " + $parameter["operation"]}}',
		description:
			'Extract video hardsub SRT, transcribe & split audio stems, extract PDF tables & compress PDFs, and generate QR Art or pixelated images',
		defaults: {
			name: 'VietCodex',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'vietCodexApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Video',
						value: 'video',
					},
					{
						name: 'Audio',
						value: 'audio',
					},
					{
						name: 'PDF',
						value: 'pdf',
					},
					{
						name: 'Image',
						value: 'image',
					},
				],
				default: 'video',
			},

			// Video Operations
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['video'],
					},
				},
				options: [
					{
						name: 'Extract Hardsub SRT',
						value: 'extractHardsubSrt',
						description: 'Extract burned-in (hardsub) subtitles and speech to SRT',
						action: 'Extract hardsub SRT from a video',
					},
				],
				default: 'extractHardsubSrt',
			},

			// Audio Operations
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['audio'],
					},
				},
				options: [
					{
						name: 'Transcribe',
						value: 'transcribe',
						description: 'Transcribe speech audio to text, SRT, VTT, or JSON',
						action: 'Transcribe audio',
					},
					{
						name: 'Separate Stems',
						value: 'separateStems',
						description: 'Separate audio into 2 stems (vocals/instrumental) or 4 stems via Demucs',
						action: 'Separate audio stems',
					},
				],
				default: 'transcribe',
			},

			// PDF Operations
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['pdf'],
					},
				},
				options: [
					{
						name: 'Extract Tables',
						value: 'extractTables',
						description: 'OCR and extract PDF tables into JSON, Markdown, and XLSX',
						action: 'Extract tables from a PDF',
					},
					{
						name: 'Compress',
						value: 'compress',
						description: 'Compress a PDF file to reduce file size',
						action: 'Compress a PDF',
					},
				],
				default: 'extractTables',
			},

			// Image Operations
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['image'],
					},
				},
				options: [
					{
						name: 'Generate QR Art',
						value: 'generateQrArt',
						description: 'Generate a scannable artistic QR code PNG from a URL and prompt',
						action: 'Generate artistic QR code',
					},
					{
						name: 'Pixelate',
						value: 'pixelate',
						description: 'Convert an image into retro pixel art PNG',
						action: 'Pixelate an image',
					},
				],
				default: 'generateQrArt',
			},

			// Video fields
			{
				displayName: 'Video URL',
				name: 'videoUrl',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'https://example.com/video.mp4',
				displayOptions: {
					show: {
						resource: ['video'],
						operation: ['extractHardsubSrt'],
					},
				},
				description: 'Public URL of the video file to extract hardsub subtitles from',
			},
			{
				displayName: 'Additional Options',
				name: 'additionalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						resource: ['video'],
						operation: ['extractHardsubSrt'],
					},
				},
				options: [
					{
						displayName: 'Language',
						name: 'language',
						type: 'string',
						default: 'auto',
						description: 'Source subtitle/speech language code (e.g. auto, zh, vi, en)',
					},
				],
			},

			// Audio fields
			{
				displayName: 'Audio URL',
				name: 'audioUrl',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'https://example.com/audio.mp3',
				displayOptions: {
					show: {
						resource: ['audio'],
						operation: ['transcribe', 'separateStems'],
					},
				},
				description: 'Public URL of the audio file',
			},
			{
				displayName: 'Additional Options',
				name: 'additionalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						resource: ['audio'],
						operation: ['transcribe'],
					},
				},
				options: [
					{
						displayName: 'Language',
						name: 'language',
						type: 'string',
						default: 'auto',
						description: 'Audio language code (e.g. auto, vi, en, zh, ja)',
					},
					{
						displayName: 'Output Format',
						name: 'outputFormat',
						type: 'options',
						options: [
							{ name: 'JSON', value: 'json' },
							{ name: 'Plain Text', value: 'text' },
							{ name: 'SRT', value: 'srt' },
							{ name: 'VTT', value: 'vtt' },
						],
						default: 'srt',
						description: 'Preferred subtitle/transcript output format',
					},
				],
			},
			{
				displayName: 'Additional Options',
				name: 'additionalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						resource: ['audio'],
						operation: ['separateStems'],
					},
				},
				options: [
					{
						displayName: 'Stems Mode',
						name: 'stems',
						type: 'options',
						options: [
							{ name: '2 Stems (Vocals + Instrumental)', value: '2stems' },
							{ name: '4 Stems (Vocals, Drums, Bass, Other)', value: '4stems' },
						],
						default: '2stems',
						description: 'Number of Demucs audio stems to separate',
					},
				],
			},

			// PDF fields
			{
				displayName: 'PDF URL',
				name: 'pdfUrl',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'https://example.com/document.pdf',
				displayOptions: {
					show: {
						resource: ['pdf'],
						operation: ['extractTables', 'compress'],
					},
				},
				description: 'Public URL of the PDF file',
			},
			{
				displayName: 'Additional Options',
				name: 'additionalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						resource: ['pdf'],
						operation: ['extractTables'],
					},
				},
				options: [
					{
						displayName: 'Borderless Tables',
						name: 'borderless',
						type: 'boolean',
						default: false,
						description: 'Whether to detect borderless tables using layout OCR',
					},
				],
			},
			{
				displayName: 'Additional Options',
				name: 'additionalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						resource: ['pdf'],
						operation: ['compress'],
					},
				},
				options: [
					{
						displayName: 'Compression Level',
						name: 'level',
						type: 'options',
						options: [
							{ name: 'Extreme (Smallest Size)', value: 'extreme' },
							{ name: 'Low (High Quality)', value: 'low' },
							{ name: 'Recommended', value: 'recommended' },
						],
						default: 'recommended',
						description: 'PDF compression preset',
					},
				],
			},

			// Image fields
			{
				displayName: 'Target URL Content',
				name: 'urlContent',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'https://vietcodex.com',
				displayOptions: {
					show: {
						resource: ['image'],
						operation: ['generateQrArt'],
					},
				},
				description: 'Target URL or text encoded inside the QR code',
			},
			{
				displayName: 'Art Prompt',
				name: 'prompt',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'minimalist watercolor lotus garden',
				displayOptions: {
					show: {
						resource: ['image'],
						operation: ['generateQrArt'],
					},
				},
				description: 'Creative prompt describing the artistic QR style',
			},
			{
				displayName: 'Image URL',
				name: 'imageUrl',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'https://example.com/photo.png',
				displayOptions: {
					show: {
						resource: ['image'],
						operation: ['pixelate'],
					},
				},
				description: 'Public URL of the source image to pixelate',
			},
			{
				displayName: 'Additional Options',
				name: 'additionalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						resource: ['image'],
						operation: ['pixelate'],
					},
				},
				options: [
					{
						displayName: 'Palette Size',
						name: 'paletteSize',
						type: 'number',
						default: 0,
						typeOptions: {
							minValue: 0,
							maxValue: 256,
						},
						description: 'Number of colors in the quantized palette (0 uses server default)',
					},
					{
						displayName: 'Pixel Size',
						name: 'pixelSize',
						type: 'number',
						default: 0,
						typeOptions: {
							minValue: 0,
							maxValue: 128,
						},
						description: 'Pixel block size in pixels (0 uses server default)',
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const credentials = await this.getCredentials('vietCodexApi');
		const baseUrl = typeof credentials.baseUrl === 'string' ? credentials.baseUrl : undefined;

		const httpRequest: HttpRequestFn = async (options) =>
			this.helpers.httpRequestWithAuthentication.call(this, 'vietCodexApi', options);

		for (let itemIndex = 0; itemIndex < items.length; itemIndex += 1) {
			try {
				const resource = this.getNodeParameter('resource', itemIndex) as string;
				const operation = this.getNodeParameter('operation', itemIndex) as string;
				const opKey = `${resource}:${operation}`;
				const requiredKeys = REQUIRED_PARAM_KEYS[opKey] ?? [];
				const optionalKeys = OPTIONAL_PARAM_KEYS[opKey] ?? [];
				const additionalOptions = (this.getNodeParameter('additionalOptions', itemIndex, {}) ??
					{}) as IDataObject;

				const params: IDataObject = {};
				for (const key of requiredKeys) {
					params[key] = this.getNodeParameter(key, itemIndex) as IDataObject[string];
				}
				for (const key of optionalKeys) {
					if (key in additionalOptions && additionalOptions[key] !== undefined) {
						params[key] = additionalOptions[key];
					}
				}

				const spec = buildToolRequest(resource, operation, params);
				const result = await executeVietCodexJob(httpRequest, {
					baseUrl,
					path: spec.path,
					body: spec.body,
				});

				returnData.push({
					json: result,
					pairedItem: { item: itemIndex },
				});
			} catch (error) {
				if (this.continueOnFail()) {
					const message = error instanceof Error ? error.message : String(error);
					returnData.push({
						json: { error: message },
						pairedItem: { item: itemIndex },
					});
					continue;
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex });
			}
		}

		return [returnData];
	}
}
