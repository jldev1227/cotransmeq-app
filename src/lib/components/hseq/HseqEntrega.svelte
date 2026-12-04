<script lang="ts">
	import { onMount } from 'svelte';
	import { hseqApi } from '$lib/api/hseq';
	import { toast } from '$lib/stores/toast';
	let { evidenciaId, archivoInicialId = '', puedeEditar = false, cerrar, actualizado = () => {} }: { evidenciaId: string; archivoInicialId?: string; puedeEditar?: boolean; cerrar: () => void; actualizado?: () => void } = $props();
	let evidencia = $state<any>(null);
	let error = $state('');
	let saving = $state(false);
	let archivoActivoId = $state('');
	let mostrarRechazo = $state(false);
	let motivoRechazo = $state('');
	let revisiones = $state<Record<string, { estado: string; observacion: string }>>({});
	let notaRevision = $state('');
	const archivoActivo = $derived(evidencia?.archivos?.find((file: any) => file.id === archivoActivoId) ?? evidencia?.archivos?.[0] ?? null);
	async function cargar() {
		try {
			evidencia = await hseqApi.detalleEvidencia(evidenciaId);
			if (!evidencia?.archivos?.some((file: any) => file.id === archivoActivoId)) archivoActivoId = evidencia?.archivos?.find((file: any) => file.id === archivoInicialId)?.id ?? evidencia?.archivos?.[0]?.id ?? '';
			if (evidencia?.requisitos?.length && !Object.keys(revisiones).length) revisiones = Object.fromEntries(evidencia.requisitos.map((link: any) => [link.id, { estado: link.estado ?? (link.veredicto === 'CUMPLE' ? 'APROBADA' : link.veredicto === 'NO_APLICA' ? 'NO_APLICA' : link.veredicto === 'REQUIERE_AJUSTE' ? 'REQUIERE_AJUSTE' : 'CARGADA'), observacion: link.observacion ?? '' }]));
		} catch (e) { error = e instanceof Error ? e.message : 'No se pudo consultar la entrega.'; }
	}
	onMount(() => { void cargar(); });
	async function guardar(file: any) {
		saving = true;
		try { await hseqApi.metadatosArchivo(file.id, { fecha_documento: file.fecha_documento?.slice(0,10) || null, descripcion_corta: file.descripcion_corta || null }); await cargar(); toast.success('Datos documentales guardados.'); }
		catch (e) { toast.error(e instanceof Error ? e.message : 'No se pudo guardar.'); } finally { saving = false; }
	}
	async function descartar(file: any, motivoPredefinido?: string) {
		const motivo = motivoPredefinido ?? window.prompt('Motivo para descartar este archivo')?.trim();
		if (!motivo) return;
		saving = true;
		try { await hseqApi.descartarArchivo(file.id, motivo); await cargar(); actualizado(); toast.success('Archivo descartado. El historial se conserva.'); }
		catch (e) { toast.error(e instanceof Error ? e.message : 'No se pudo descartar.'); } finally { saving = false; }
	}
	async function reemplazar(file: any, event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const nuevo = input.files?.[0];
		if (!nuevo) return;
		saving = true;
		try { await hseqApi.subirArchivo(evidenciaId, nuevo); await hseqApi.descartarArchivo(file.id, `Reemplazado por ${nuevo.name}`); await cargar(); actualizado(); toast.success('Archivo reemplazado. El anterior permanece en auditoría.'); }
		catch (e) { await cargar(); actualizado(); toast.error(e instanceof Error ? e.message : 'No se pudo reemplazar por completo. Revisa los archivos antes de continuar.'); }
		finally { input.value = ''; saving = false; }
	}
	async function rechazar() {
		const motivo = motivoRechazo.trim();
		if (!motivo) { toast.error('Escribe el motivo y qué debe corregir la persona.'); return; }
		saving = true;
		try { await hseqApi.revisarEvidencia(evidenciaId, { estado: 'REQUIERE_AJUSTE', observacion: motivo, vinculos: [] }); await cargar(); actualizado(); mostrarRechazo = false; motivoRechazo = ''; toast.success('Ajuste solicitado y persona notificada.'); }
		catch (e) { toast.error(e instanceof Error ? e.message : 'No se pudo solicitar el ajuste.'); } finally { saving = false; }
	}
	async function guardarRevision() {
		if (!puedeEditar || !evidencia?.requisitos?.length) return;
		const links = evidencia.requisitos.map((link: any) => ({ ...revisiones[link.id], id: link.id }));
		const rechazo = links.find((link: any) => ['REQUIERE_AJUSTE'].includes(link.estado) || link.estado === 'REQUIERE_AJUSTE');
		const motivo = String(rechazo?.observacion || notaRevision || '').trim();
		if (rechazo && !motivo) { toast.error('Escribe el motivo en el requisito que requiere ajuste.'); return; }
		saving = true;
		try {
			if (typeof (hseqApi as any).revisarVinculo === 'function' && evidencia.requisitos.some((link: any) => link.veredicto !== undefined)) {
				for (const link of evidencia.requisitos) {
					const draft = revisiones[link.id];
					const veredicto = draft.estado === 'APROBADA' ? 'CUMPLE' : draft.estado === 'CARGADA' ? 'POR_REVISAR' : draft.estado;
					await (hseqApi as any).revisarVinculo(evidenciaId, link.id, veredicto, draft.observacion || '');
				}
			} else {
				const estado = links.some((link: any) => link.estado === 'REQUIERE_AJUSTE') ? 'REQUIERE_AJUSTE' : links.length && links.every((link: any) => ['APROBADA', 'NO_APLICA'].includes(link.estado)) ? 'APROBADA' : 'CARGADA';
				await hseqApi.revisarEvidencia(evidenciaId, { estado, observacion: motivo || notaRevision.trim() || null, vinculos: links });
			}
			revisiones = {}; notaRevision = ''; await cargar(); actualizado(); toast.success('Revisión guardada y estados actualizados.');
		} catch (e) { toast.error(e instanceof Error ? e.message : 'No se pudo guardar la revisión.'); } finally { saving = false; }
	}
	function navegarArchivo(delta: number) {
		const files = evidencia?.archivos ?? [];
		if (!files.length) return;
		const index = Math.max(0, files.findIndex((file: any) => file.id === archivoActivo?.id));
		archivoActivoId = files[(index + delta + files.length) % files.length].id;
	}
</script>

<div class="overlay" onclick={(event) => { if (event.target === event.currentTarget) cerrar(); }}>
	<div class="dialog" role="dialog" aria-modal="true" aria-label="Evidencia del trabajador" tabindex="-1">
		<header><div><small class="eyebrow">CENTRO DE EVIDENCIAS · ENTREGA</small><h2>{evidencia?.actividad || 'Evidencia del trabajador'}</h2></div><button class="close" onclick={cerrar}>Cerrar</button></header>
		{#if error}<p role="alert">{error}</p>{:else if !evidencia}<p>Cargando entrega…</p>{:else}
			<div class="evidence-meta"><span>{evidencia.responsable || 'Sin responsable'}</span><span>{evidencia.fecha_ejecucion?.slice(0,10) || 'Fecha sin registrar'}</span><span class={`status ${String(evidencia.estado).toLowerCase()}`}>{String(evidencia.estado).replaceAll('_', ' ')}</span></div>
			{#if evidencia.descripcion}<p class="description">{evidencia.descripcion}</p>{/if}
			{#if evidencia.observacion_revision}<p class="review-note"><strong>Observación de revisión:</strong> {evidencia.observacion_revision}</p>{/if}
			{#if evidencia.requisitos?.length}<details class="linked-reviews"><summary>Requisitos y revisión · {evidencia.requisitos.length}</summary><div class="review-list">{#each evidencia.requisitos as link (link.id)}{@const draft = revisiones[link.id]}<div class="review-item"><div><strong>{link.requisito?.codigo} · {link.item?.nombre ?? link.requisito?.nombre ?? 'Evidencia general'}</strong><small>Estado actual: {String(link.estado ?? link.veredicto ?? 'CARGADA').replaceAll('_', ' ')}</small></div><select disabled={!puedeEditar} value={draft?.estado ?? link.estado ?? 'CARGADA'} onchange={(event) => revisiones = { ...revisiones, [link.id]: { estado: (event.currentTarget as HTMLSelectElement).value, observacion: revisiones[link.id]?.observacion ?? link.observacion ?? '' } }}>{#each (link.veredicto !== undefined ? [{ value: 'CARGADA', label: 'Por revisar' }, { value: 'APROBADA', label: 'Cumple' }, { value: 'REQUIERE_AJUSTE', label: 'Requiere ajuste' }, { value: 'NO_APLICA', label: 'No aplica' }] : [{ value: 'CARGADA', label: 'Por revisar' }, { value: 'APROBADA', label: 'Aprobada' }, { value: 'REQUIERE_AJUSTE', label: 'Requiere ajuste' }, { value: 'NO_APLICA', label: 'No aplica' }]) as option}<option value={option.value}>{option.label}</option>{/each}</select><textarea disabled={!puedeEditar} rows="2" placeholder={draft?.estado === 'REQUIERE_AJUSTE' ? 'Motivo obligatorio para solicitar corrección' : 'Observación del requisito'} value={draft?.observacion ?? link.observacion ?? ''} oninput={(event) => revisiones = { ...revisiones, [link.id]: { estado: revisiones[link.id]?.estado ?? link.estado ?? 'CARGADA', observacion: (event.currentTarget as HTMLTextAreaElement).value } }}></textarea></div>{/each}<label class="general-note">Nota general de revisión<textarea disabled={!puedeEditar} rows="2" bind:value={notaRevision} placeholder="Comentario general, si aplica"></textarea></label>{#if puedeEditar}<button class="primary" disabled={saving} onclick={guardarRevision}>Guardar revisión</button>{/if}</div></details>{/if}
			{#if puedeEditar}
				{#if mostrarRechazo}<section class="reject-form" role="alert"><div><strong>Solicitar corrección</strong><small>El motivo se enviará a la persona y quedará en la trazabilidad.</small></div><textarea bind:value={motivoRechazo} rows="3" placeholder="Explica qué debe corregir o volver a cargar" required></textarea><div class="actions"><button class="reject" disabled={saving} onclick={rechazar}>Enviar rechazo con motivo</button><button class="secondary" disabled={saving} onclick={() => { mostrarRechazo = false; motivoRechazo = ''; }}>Cancelar</button></div></section>
				{:else}<div class="actions review-actions"><button class="reject" disabled={saving} onclick={() => mostrarRechazo = true}>Rechazar con motivo</button></div>{/if}
			{/if}
			{#if evidencia.archivos?.length}
				<section class="gallery" aria-label="Galería de adjuntos">
					<nav class="gallery-strip" aria-label="Adjuntos de la evidencia">{#each evidencia.archivos as file, index (file.id)}<button class:active={archivoActivo?.id === file.id} class="gallery-thumb" aria-label={`Ver adjunto ${index + 1}: ${file.nombre_archivo}`} onclick={() => archivoActivoId = file.id}>{#if file.mime_type?.startsWith('image/')}<img src={file.url} alt="" />{:else}<span class="file-icon">{file.mime_type === 'application/pdf' ? 'PDF' : file.nombre_archivo.split('.').pop()?.toUpperCase() || 'FILE'}</span>{/if}<small>{file.nombre_archivo}</small></button>{/each}</nav>
					<div class="gallery-detail">
						{#if archivoActivo}
							<div class="gallery-toolbar"><div><strong>{archivoActivo.descripcion_corta || archivoActivo.nombre_archivo}</strong><small>{archivoActivo.nombre_descarga} · {Math.ceil((archivoActivo.tamano_bytes || 0) / 1024)} KB</small></div><span>{evidencia.archivos.findIndex((file: any) => file.id === archivoActivo.id) + 1} / {evidencia.archivos.length}</span><div><button class="secondary" aria-label="Adjunto anterior" onclick={() => navegarArchivo(-1)}>‹</button><button class="secondary" aria-label="Adjunto siguiente" onclick={() => navegarArchivo(1)}>›</button></div></div>
							<div class="preview">{#if archivoActivo.mime_type?.startsWith('image/')}<img src={archivoActivo.url} alt={archivoActivo.nombre_archivo} />{:else if archivoActivo.mime_type === 'application/pdf'}<iframe title={archivoActivo.nombre_archivo} src={archivoActivo.url}></iframe>{:else}<div class="generic-preview"><span class="file-icon">{archivoActivo.nombre_archivo.split('.').pop()?.toUpperCase() || 'FILE'}</span><strong>{archivoActivo.nombre_archivo}</strong><small>Este formato se descarga para su visualización.</small></div>{/if}</div>
							<div class="actions file-actions"><a href={archivoActivo.url} target="_blank" rel="noopener noreferrer">Abrir original</a><a href={archivoActivo.descarga_url} target="_blank" rel="noopener noreferrer">Descargar</a></div>
							{#if puedeEditar}<div class="metadata"><label>Fecha real del documento<input type="date" value={archivoActivo.fecha_documento?.slice(0,10) || ''} onchange={(event) => archivoActivo.fecha_documento = event.currentTarget.value} /></label><label>Descripción corta<input maxlength="200" bind:value={archivoActivo.descripcion_corta} placeholder="Acta Asesoría Técnica SST" /></label><button disabled={saving} class="secondary" onclick={() => guardar(archivoActivo)}>Guardar datos</button><label class="replace">Reemplazar<input type="file" disabled={saving} onchange={(event) => reemplazar(archivoActivo, event)} /></label><button disabled={saving} class="secondary" onclick={() => descartar(archivoActivo)}>Descartar adjunto</button></div>{/if}
						{/if}
					</div>
				</section>
			{:else}<div class="empty-files">Esta entrega no tiene adjuntos verificados.</div>{/if}
			<details class="audit-history"><summary>Historial de la evidencia · {evidencia.historial?.length ?? 0} cambios</summary>{#each evidencia.historial ?? [] as entry (entry.id)}<p>{new Date(entry.created_at).toLocaleString('es-CO')} · {entry.accion}</p>{/each}</details>
		{/if}
	</div>
</div>

<style>
	.overlay{position:fixed;inset:0;background:#071c17b8;backdrop-filter:blur(3px);z-index:1000;display:flex;align-items:center;justify-content:center;padding:1rem}.dialog{--brand:#166534;--line:#d9e5df;--muted:#65766e;display:grid;gap:.85rem;background:var(--bg-card,#fff);color:var(--text-primary,#1f2937);border:1px solid var(--line);border-radius:16px;max-width:76rem;width:100%;max-height:94vh;overflow:auto;padding:1.2rem;font-size:.95rem}.dialog header,.actions,.metadata{display:flex;gap:.55rem;align-items:center;flex-wrap:wrap}.dialog header{justify-content:space-between;border-bottom:1px solid var(--line);padding-bottom:.75rem}.dialog h2{margin:.15rem 0 0;font-size:1.05rem}.eyebrow{color:var(--brand);font-size:.66rem;font-weight:800;letter-spacing:.08em}.dialog button,.replace{font:inherit;padding:.48rem .7rem;border:1px solid var(--line);border-radius:8px;background:white;color:inherit;cursor:pointer}.dialog button:hover,.gallery-thumb:hover{border-color:var(--brand)}.dialog button:disabled{opacity:.55;cursor:not-allowed}.close{font-weight:700}.evidence-meta{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;color:var(--muted);font-size:.78rem}.status{padding:.25rem .5rem;border-radius:99px;background:#eef3ef;font-size:.69rem;font-weight:750}.status.aprobada{background:#e6f4eb;color:#22613e}.status.requiere_ajuste{background:#fff0ed;color:#a23c30}.description,.review-note{margin:0;color:var(--muted);font-size:.82rem}.review-note{padding:.6rem .7rem;background:#fff8e9;border-radius:8px;color:#76521b}.reject{border-color:#d58b82!important;background:#fff3f1!important;color:#9f3025!important;font-weight:750}.secondary{background:#f7faf8!important}.reject-form{display:grid;gap:.6rem;padding:.8rem;border:1px solid #edc6c0;border-radius:11px;background:#fff8f6}.reject-form>div:first-child{display:grid;gap:.18rem}.reject-form small{color:var(--muted)}.reject-form textarea{width:100%;resize:vertical;border:1px solid var(--line);border-radius:8px;padding:.65rem;font:inherit}.gallery{display:grid;grid-template-columns:minmax(7rem,10rem) minmax(0,1fr);gap:.8rem;min-height:28rem}.gallery-strip{display:flex;flex-direction:column;gap:.4rem;max-height:64vh;overflow:auto;padding:.15rem}.gallery-thumb{display:grid;grid-template-columns:3.2rem minmax(0,1fr);align-items:center;gap:.45rem;text-align:left;padding:.35rem!important;min-height:3.8rem}.gallery-thumb.active{border-color:var(--brand)!important;background:#eaf5f0!important;box-shadow:inset 3px 0 var(--brand)}.gallery-thumb img{width:3.1rem;height:3.1rem;object-fit:cover;border-radius:6px}.gallery-thumb small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.67rem}.file-icon{display:grid;place-items:center;width:3rem;height:3rem;border-radius:7px;background:#edf3ef;color:var(--brand);font-size:.7rem;font-weight:850}.gallery-detail{display:grid;grid-template-rows:auto minmax(15rem,1fr) auto auto;gap:.45rem;min-width:0}.gallery-toolbar{display:flex;align-items:center;justify-content:space-between;gap:.5rem}.gallery-toolbar>div:first-child{display:grid;min-width:0}.gallery-toolbar strong,.gallery-toolbar small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gallery-toolbar small{color:var(--muted);font-size:.69rem}.gallery-toolbar>div:last-child{display:flex;gap:.25rem}.gallery-toolbar button{min-width:2rem;font-size:1.2rem;line-height:1}.preview{display:grid;place-items:center;min-height:16rem;overflow:hidden;border:1px solid var(--line);border-radius:10px;background:#f5f8f6}.preview>img{width:100%;height:100%;max-height:55vh;object-fit:contain}.preview iframe{width:100%;height:55vh;min-height:24rem;border:0;background:white}.generic-preview{display:grid;justify-items:center;gap:.7rem;text-align:center;padding:2rem;color:var(--muted)}.generic-preview .file-icon{width:4.5rem;height:4.5rem;font-size:.95rem}.file-actions a{color:var(--brand);font-weight:700;font-size:.76rem}.metadata{padding:.6rem 0;border-top:1px solid var(--line)}.metadata label{display:grid;gap:.25rem;font-size:.69rem;font-weight:700}.metadata input{min-width:0;max-width:15rem;padding:.45rem;border:1px solid var(--line);border-radius:7px;font:inherit}.replace{position:relative;display:inline-flex;align-items:center;min-height:2.2rem;font-size:.75rem;font-weight:700}.replace input{position:absolute;inset:0;width:100%;opacity:0;cursor:pointer}.audit-history{border-top:1px solid var(--line);padding-top:.6rem}.audit-history summary{cursor:pointer;font-weight:700;font-size:.78rem}.audit-history p{margin:.4rem 0;color:var(--muted);font-size:.72rem}.empty-files{padding:2rem;text-align:center;color:var(--muted);background:#f7faf8;border-radius:10px}
	.linked-reviews{border:1px solid var(--line);border-radius:10px;background:#fbfdfb}.linked-reviews>summary{padding:.65rem .75rem;cursor:pointer;font-size:.78rem;font-weight:750}.review-list{display:grid;gap:.55rem;padding:.65rem;border-top:1px solid var(--line)}.review-item{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(9rem,.6fr) minmax(12rem,1fr);align-items:center;gap:.45rem;padding-bottom:.5rem;border-bottom:1px solid var(--line)}.review-item>div{display:grid;gap:.15rem}.review-item strong{font-size:.74rem}.review-item small{color:var(--muted);font-size:.66rem}.review-item select,.review-item textarea,.general-note textarea{min-width:0;padding:.45rem;border:1px solid var(--line);border-radius:7px;background:white;font:inherit;font-size:.72rem}.general-note{display:grid;gap:.3rem;color:var(--muted);font-size:.7rem;font-weight:700}.review-list>.primary{justify-self:start;border-color:var(--brand);background:var(--brand);color:white;font-weight:750}.review-list>.primary:hover{background:#14532d}.general-note textarea{width:100%}
	@media(max-width:700px){.dialog{padding:.8rem}.gallery{grid-template-columns:1fr;min-height:0}.gallery-strip{flex-direction:row;max-height:none;overflow-x:auto}.gallery-thumb{flex:0 0 10rem}.preview iframe{height:55vh}.metadata{align-items:stretch}.metadata label{flex:1 1 9rem}.review-item{grid-template-columns:1fr}.review-item textarea{min-height:4rem}}
	.dialog{max-width:64rem;padding:1rem 1.2rem;gap:.7rem}
	.gallery{grid-template-columns:minmax(0,1fr);min-height:0;gap:.6rem}
	.gallery-detail{order:1;grid-template-rows:auto auto auto auto}
	.gallery-strip{order:2;flex-direction:row;max-height:none;overflow-x:auto;padding:.4rem 0;border-top:1px solid var(--line)}
	.gallery-thumb{flex:0 0 5.2rem;display:grid;grid-template-columns:1fr;justify-items:center;min-height:5.2rem}
	.gallery-thumb img{width:4.3rem;height:4.3rem}
	.gallery-thumb small{display:none}
	.preview{min-height:18rem;background:#edf2ef}
	.preview>img{max-height:58vh}
	.gallery-toolbar{padding:.3rem .1rem}
	.gallery-toolbar strong{font-size:.9rem}
	.gallery-toolbar>div:last-child button{min-width:2.4rem;min-height:2.4rem}
	.file-actions a{display:inline-flex;align-items:center;min-height:2rem;padding:.35rem .6rem;border:1px solid var(--line);border-radius:7px;background:#fff;text-decoration:none}
	.file-actions a:hover{border-color:var(--brand)}
</style>
