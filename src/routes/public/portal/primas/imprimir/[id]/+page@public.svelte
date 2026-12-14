<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { portalFetch } from '$lib/stores/portalStore';
	import { generarPdfPrima } from '$lib/utils/pdfPrima';

	const primaId = $derived($page.params.id!);
	let estado = $state<'cargando' | 'listo' | 'error'>('cargando');
	let mensaje = $state('');

	onMount(async () => {
		try {
			const response = await portalFetch(`/conductor-portal/primas/${encodeURIComponent(primaId)}/enriquecida`);
			const { prima, firma } = response.data;
			const firmas = firma?.origen === 'prima' && firma.presignedUrl
				? [{ presignedUrl: firma.presignedUrl, fecha_firma: firma.fecha_firma }]
				: [];
			const base64 = await generarPdfPrima(prima, firmas as any, 'base64');
			(window as any).__prima = { ok: true, base64 };
			estado = 'listo';
		} catch (error: any) {
			mensaje = error?.message || 'No se pudo generar el desprendible de prima.';
			(window as any).__prima = { ok: false, error: mensaje };
			estado = 'error';
		}
	});
</script>

<svelte:head><title>Desprendible de prima</title></svelte:head>
<p data-estado={estado}>{estado === 'cargando' ? 'Generando desprendible de prima…' : estado === 'listo' ? 'Desprendible listo.' : mensaje}</p>
