import type {
	IExecuteFunctions,
	IDataObject,
} from 'n8n-workflow';

export async function ceidgRequest(
	this: IExecuteFunctions,
	endpoint: string,
	query: IDataObject = {},
): Promise<any> {
	const options = {
		method: 'GET',
		url: `https://dane.biznes.gov.pl${endpoint}`,
		qs: query,
		json: true,
	};

	// Użyj wbudowanych credów: HTTP Header Auth (Authorization: Bearer ...)
	// W UI przypniesz je do node’a.
	return await this.helpers.httpRequestWithAuthentication.call(
		this,
		'httpHeaderAuth',
		options,
	);
}

// Prosta paginacja (page/limit) – aż do pustej strony
export async function ceidgRequestAll(
	this: IExecuteFunctions,
	endpoint: string,
	query: IDataObject,
): Promise<any[]> {
	const all: any[] = [];
	let page = (query.page as number) || 1;
	const limit = (query.limit as number) || 200;

	// unikamy modyfikacji oryginalnego obiektu
	const baseQuery: IDataObject = { ...query };

	while (true) {
		const res = await ceidgRequest.call(this, endpoint, {
			...baseQuery,
			page,
			limit,
		});

		const items = (res?.data as any[]) || [];
		if (!items.length) break;

		all.push(...items);
		page += 1;

		// jeśli API zwraca total/pages, możesz z tego skorzystać:
		// if (res.pages && page > res.pages) break;
	}
	return all;
}
