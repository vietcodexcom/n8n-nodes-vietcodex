import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	Icon,
	INodeProperties,
} from 'n8n-workflow';

export class VietCodexApi implements ICredentialType {
	name = 'vietCodexApi';

	displayName = 'VietCodex API';

	icon: Icon = {
		light: 'file:vietcodex.svg',
		dark: 'file:vietcodex.svg',
	};

	documentationUrl = 'https://api.vietcodex.com/docs';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			placeholder: 'vc_live_...',
			description: 'Your VietCodex API key (starts with vc_live_). Get credits at https://api.vietcodex.com/docs#pricing.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://api.vietcodex.com',
			required: true,
			description: 'VietCodex API gateway base URL',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/v1/credits/balance',
			method: 'GET',
		},
	};
}
