import type {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IDataObject,
} from 'n8n-workflow';

import { ceidgRequest, ceidgRequestAll } from './GenericFunctions';

export class CEIDG implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'CEIDG',
		name: 'ceidg',
		icon: 'file:ceidg.svg', // opcjonalnie dodaj ikonę do folderu
		group: ['transform'],
		version: 1,
		description: 'Consume CEIDG (dane.biznes.gov.pl) API',
		defaults: { name: 'CEIDG' },
		inputs: ['main'],
		outputs: ['main'],
		credentials: [
			{
				name: 'httpHeaderAuth',
				required: true,
				// W credach ustawisz: Header Name=Authorization, Value=Bearer {{$env.CEIDG_JWT}}
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				default: 'companies',
				options: [
					{ name: 'Companies', value: 'companies' },
				],
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				default: 'getMany',
				options: [
					{ name: 'Get Many', value: 'getMany' },
				],
			},

			// Parametry filtrów
			{
				displayName: 'Date From',
				name: 'dateFrom',
				type: 'string',
				default: '={{$json.from || $now.minus({hours:48}).toISO()}}',
				description: 'ISO date/time, e.g., 2025-10-18T00:00:00Z',
			},
			{
				displayName: 'Date To',
				name: 'dateTo',
				type: 'string',
				default: '={{$json.to || $now.toISO()}}',
				description: 'ISO date/time',
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				default: 'AKTYWNY',
				options: [
					{ name: 'AKTYWNY', value: 'AKTYWNY' },
					{ name: 'WSZYSTKIE', value: '' },
				],
			},
			{
				displayName: 'Return All',
				name: 'returnAll',
				type: 'boolean',
				default: true,
				description: 'If true, paginate until all items are fetched',
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 1000 },
				default: 200,
				displayOptions: {
					show: { returnAll: [false] },
				},
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				default: {},
				options: [
					{
						displayName: 'Use Rozpoczecia (start) Dates',
						name: 'useStartDates',
						type: 'boolean',
						default: true,
						description: 'If false, switch to wpis/modified fields if API to wymaga',
					},
					{
						displayName: 'Raw Response',
						name: 'raw',
						type: 'boolean',
						default: false,
						description: 'Output raw API objects without mapping',
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			const resource = this.getNodeParameter('resource', i) as string;
			const operation = this.getNodeParameter('operation', i) as string;

			if (resource === 'companies' && operation === 'getMany') {
				const dateFrom = this.getNodeParameter('dateFrom', i) as string;
				const dateTo = this.getNodeParameter('dateTo', i) as string;
				const status = (this.getNodeParameter('status', i) as string) || undefined;
				const returnAll = this.getNodeParameter('returnAll', i) as boolean;
				const limit = this.getNodeParameter('limit', i, 200) as number;
				const additional = this.getNodeParameter('additionalFields', i, {}) as IDataObject;

				const useStartDates = additional.useStartDates !== false; // domyślnie true
				const raw = additional.raw === true;

				// Nazwy parametrów mogą się różnić w nowej specyfikacji – tu wariant z data_rozpoczecia_*
				const baseQuery: IDataObject = useStartDates
					? { data_rozpoczecia_od: dateFrom, data_rozpoczecia_do: dateTo }
					: { data_wpisu_od: dateFrom, data_wpisu_do: dateTo };

				if (status) baseQuery.status = status;

				let results: any[] = [];
				if (returnAll) {
					results = await ceidgRequestAll.call(this, '/api/ceidg/v2/firmy', {
						...baseQuery,
						limit: 200,
					});
				} else {
					const res = await ceidgRequest.call(this, '/api/ceidg/v2/firmy', {
						...baseQuery,
						limit,
						page: 1,
					});
					results = (res?.data as any[]) || [];
				}

				// Mapowanie (flat) – żeby było gotowe pod INSERT
				const mapped = raw ? results : results.map((x) => {
					const adres = x && x.adres ? x.adres : {};
					const daty = x && x.daty ? x.daty : {};
					const pkdArr = Array.isArray(x?.pkd) ? x.pkd : [];
					const pkdGl = x?.pkdGlowny || (pkdArr.length ? pkdArr[0]?.kod : null);
					const dataRoz = (daty?.dataRozpoczecia || x?.dataRozpoczecia || '')
						?.toString()
						?.slice(0, 10);

					return {
						ceidg_id: x?.id || x?.identyfikator || x?.ceidgId || null,
						nip: x?.nip || null,
						regon: x?.regon || null,
						nazwa: x?.nazwa || x?.pelnaNazwa || null,
						status: x?.status || null,
						pkd_glowny: pkdGl || null,
						adres_ulica: adres?.ulica || null,
						adres_miasto: adres?.miejscowosc || null,
						adres_kod: adres?.kodPocztowy || null,
						adres_woj: adres?.wojewodztwo || null,
						data_rozpoczecia: dataRoz || null,
						data_wpisu: daty?.dataWpisu || x?.dataWpisu || null,
						zrodlo_json: x,
					};
				});

				for (const r of mapped) returnData.push({ json: r as IDataObject });
			}
		}
		return [returnData];
	}
}
