import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const params = new URLSearchParams(url.search);
	params.set('tab', 'cronograma');
	throw redirect(308, `/dashboard/plan-trabajo?${params.toString()}`);
};
