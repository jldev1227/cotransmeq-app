<script lang="ts">
 import { onMount } from 'svelte';
 import { hseqApi } from '$lib/api/hseq';
 import { toast } from '$lib/stores/toast';
 let { evidenciaId, puedeEditar = false, cerrar, actualizado = () => {} }: { evidenciaId: string; puedeEditar?: boolean; cerrar: () => void; actualizado?: () => void } = $props();
 let evidencia = $state<any>(null);
 let error = $state('');
 let saving = $state(false);
 async function cargar() { try { evidencia = await hseqApi.detalleEvidencia(evidenciaId); } catch (e) { error = e instanceof Error ? e.message : 'No se pudo consultar la entrega.'; } }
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
  const motivo = window.prompt('Explica por qué se rechaza la evidencia y qué debe corregir la persona')?.trim();
  if (!motivo) return;
  saving = true;
  try { await hseqApi.revisarEvidencia(evidenciaId, { estado: 'REQUIERE_AJUSTE', observacion: motivo, vinculos: [] }); await cargar(); actualizado(); toast.success('Ajuste solicitado y persona notificada.'); }
  catch (e) { toast.error(e instanceof Error ? e.message : 'No se pudo solicitar el ajuste.'); } finally { saving = false; }
 }
</script>
<div class="overlay"><div class="dialog" role="dialog" aria-modal="true" aria-label="Evidencia del trabajador" tabindex="-1">
 <header><h2>Evidencia del trabajador</h2><button onclick={cerrar}>Cerrar</button></header>
 {#if error}<p role="alert">{error}</p>{:else if !evidencia}<p>Cargando entrega…</p>{:else}
 <h3>{evidencia.actividad}</h3><p>{evidencia.responsable || 'Sin responsable'} · {evidencia.estado}</p>
 {#if puedeEditar}<div class="actions"><button disabled={saving} class="reject" onclick={rechazar}>Rechazar con motivo</button></div>{/if}
 <p>{evidencia.descripcion || ''}</p>{#if evidencia.observacion_revision}<p><strong>Observación de revisión:</strong> {evidencia.observacion_revision}</p>{/if}
 {#each evidencia.archivos ?? [] as file (file.id)}<article>
 <h3>{file.nombre_archivo}</h3><p>Descarga: {file.nombre_descarga}</p>
 <div class="actions"><a href={file.url} target="_blank" rel="noopener noreferrer">Abrir original</a><a href={file.descarga_url} target="_blank" rel="noopener noreferrer">Descargar</a></div>
 {#if file.mime_type?.startsWith('image/')}<img src={file.url} alt={file.nombre_archivo} />{:else if file.mime_type === 'application/pdf'}<iframe title={file.nombre_archivo} src={file.url}></iframe>{/if}
 {#if puedeEditar}<div class="metadata"><label>Fecha real del documento<input type="date" value={file.fecha_documento?.slice(0,10) || ''} onchange={(e) => file.fecha_documento = e.currentTarget.value} /></label><label>Descripción corta<input maxlength="200" bind:value={file.descripcion_corta} placeholder="Acta Asesoría Técnica SST Cotransmeq" /></label><button disabled={saving} onclick={() => guardar(file)}>Guardar datos del archivo</button></div><div class="actions"><label class="replace">Reemplazar archivo<input type="file" disabled={saving} onchange={(event) => reemplazar(file, event)} /></label><button disabled={saving} onclick={() => descartar(file)}>Descartar archivo</button></div><small>Confirma la fecha leyendo el documento. Si no puede verificarse, déjala vacía. Al descartar el último archivo se solicita un nuevo cargue.</small>{/if}
 </article>{:else}<p>No hay archivos verificados en esta entrega.</p>{/each}
 <details><summary>Historial de la evidencia</summary>{#each evidencia.historial ?? [] as h (h.id)}<p>{new Date(h.created_at).toLocaleString('es-CO')} · {h.accion}</p>{/each}</details>
 {/if}
</div></div>
<style>
.overlay{position:fixed;inset:0;background:#0008;z-index:1000;display:flex;align-items:center;justify-content:center;padding:1rem}.dialog{background:var(--bg-card,#fff);color:var(--text-primary,#1f2937);border-radius:12px;max-width:72rem;width:100%;max-height:92vh;overflow:auto;padding:1.5rem;font-size:1rem}header,.actions,.metadata{display:flex;gap:1rem;align-items:center;flex-wrap:wrap}header{justify-content:space-between}article{border-top:1px solid #cbd5e1;padding:1rem 0}label{display:grid;gap:.3rem}input,button,.replace{font:inherit;padding:.5rem;border:1px solid #94a3b8;border-radius:6px;background:transparent;color:inherit;cursor:pointer}a{color:var(--brand,#047857);text-decoration:underline}img{max-width:100%;max-height:32rem;object-fit:contain}iframe{width:100%;height:32rem;border:1px solid #cbd5e1}.metadata{margin:1rem 0}small{font-size:.875rem}.replace input{position:absolute;width:1px;height:1px;opacity:0}.reject{color:#a12727;border-color:#a12727}
</style>
