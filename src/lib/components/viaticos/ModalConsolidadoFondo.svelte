<script lang="ts">
	import ModalBase from '$lib/components/ui/ModalBase.svelte';
	import { moneda, type ConsolidadoFondo } from '$lib/api/viaticos';
	import { filtrarConsolidadoDesdeRecarga } from '$lib/utils/filtrarConsolidadoFondo';

	interface Props {
		open: boolean;
		consolidado: ConsolidadoFondo | null;
		cargando: boolean;
		generando: boolean;
		oncerrar: () => void;
		onexportar: (recargaId: string | null) => void;
	}
	let { open, consolidado, cargando, generando, oncerrar, onexportar }: Props = $props();
	let modo = $state<'todo' | 'recargas'>('todo');
	let hastaIndice = $state(0);
	$effect(() => {
		if (open) {
			modo = 'todo';
			hastaIndice = 0;
		}
	});
	const recargas = $derived(
		(consolidado?.movimientos.filter((m) => m.tipo === 'RECARGA') ?? []).slice().reverse()
	);
	const seleccionadas = $derived(recargas.slice(0, hastaIndice + 1));
	const inicio = $derived(seleccionadas.at(-1));
	const vistaFiltrada = $derived(
		consolidado && inicio ? filtrarConsolidadoDesdeRecarga(consolidado, inicio.id) : null
	);

	function fecha(ymd: string | undefined) {
		if (!ymd) return 'Sin fecha';
		const [a, m, d] = ymd.slice(0, 10).split('-');
		return `${d}/${m}/${a}`;
	}
	function registro(iso: string) {
		return new Date(iso).toLocaleString('es-CO', {
			timeZone: 'America/Bogota',
			day: '2-digit',
			month: '2-digit',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit',
			hour12: true
		});
	}
</script>

<ModalBase
	{open}
	title="Consolidado del saldo"
	eyebrow="VIÁTICOS · PDF"
	subtitle="Elige desde qué saldo recibido incluir los movimientos."
	tamano="sm"
	bloqueado={generando}
	{oncerrar}
>
	{#if cargando}
		<p class="estado">Consultando los movimientos del periodo…</p>
	{:else if consolidado}
		<div class="opciones">
			<label class="modo">
				<input type="radio" name="alcance-consolidado" value="todo" bind:group={modo} />
				<span>Todo el periodo <small>{consolidado.movimientos.length} movimientos</small></span>
			</label>
			<label class="modo">
				<input
					type="radio"
					name="alcance-consolidado"
					value="recargas"
					bind:group={modo}
					disabled={!recargas.length}
				/>
				<span>Desde un saldo recibido</span>
			</label>
			{#if modo === 'recargas'}
				<p class="ayuda">
					Marca los saldos que deseas abarcar. Se incluyen los movimientos desde el más antiguo
					marcado y todos los saldos posteriores. Se excluyen entregas anteriores a la fecha de ese
					saldo, aunque se hayan registrado después.
				</p>
				<div class="recargas">
					{#each recargas as recarga, indice (recarga.id)}
						<label class="recarga">
							<input
								type="checkbox"
								checked={indice <= hastaIndice}
								disabled={indice === 0}
								onchange={() => (hastaIndice = indice === hastaIndice ? indice - 1 : indice)}
							/>
							<span
								><strong>{fecha(recarga.fecha_operacion)}</strong><small
									>Registro: {registro(recarga.fecha)} · {recarga.registrado_por ??
										'Sin usuario'}</small
								></span
							>
							<b>{moneda(recarga.entra)}</b>
						</label>
					{/each}
				</div>
				<p class="resumen">
					Se incluirán {seleccionadas.length} saldo{seleccionadas.length === 1 ? '' : 's'} recibido{seleccionadas.length ===
					1
						? ''
						: 's'} y {vistaFiltrada?.movimientos.length ?? 0} movimientos. Saldo anterior al inicio: {moneda(
						inicio?.saldo_antes ?? 0
					)}.
				</p>
			{/if}
		</div>
	{:else}
		<p class="estado">No se pudo cargar el consolidado.</p>
	{/if}
	{#snippet pie()}
		<button type="button" class="btn-secondary" onclick={oncerrar} disabled={generando}
			>Cancelar</button
		>
		<button
			type="button"
			class="btn-primary"
			disabled={cargando || !consolidado || generando}
			onclick={() => onexportar(modo === 'todo' ? null : (inicio?.id ?? null))}
			>{generando ? 'Generando…' : 'Descargar PDF'}</button
		>
	{/snippet}
</ModalBase>

<style>
	.opciones {
		display: grid;
		gap: 0.85rem;
	}
	.modo,
	.recarga {
		display: flex;
		align-items: center;
		gap: 0.7rem;
		cursor: pointer;
	}
	.modo {
		font-weight: 650;
		color: var(--text-primary);
	}
	.modo small,
	.recarga small {
		display: block;
		color: var(--text-muted);
		font-weight: 400;
		font-size: 0.75rem;
	}
	.ayuda,
	.resumen,
	.estado {
		color: var(--text-secondary);
		font-size: 0.82rem;
		line-height: 1.5;
	}
	.recargas {
		display: grid;
		max-height: 17rem;
		overflow: auto;
		border: 1px solid var(--border-subtle);
		border-radius: 10px;
	}
	.recarga {
		padding: 0.7rem;
		border-bottom: 1px solid var(--border-subtle);
	}
	.recarga:last-child {
		border-bottom: 0;
	}
	.recarga span {
		flex: 1;
		min-width: 0;
	}
	.recarga b {
		font-size: 0.83rem;
		white-space: nowrap;
	}
	.resumen {
		margin: 0;
	}
</style>
