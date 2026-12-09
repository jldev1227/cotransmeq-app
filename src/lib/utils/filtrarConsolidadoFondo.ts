import type { ConsolidadoFondo } from '$lib/api/viaticos';

/** Conserva los saldos reales y recalcula el resumen desde una recarga concreta. */
export function filtrarConsolidadoDesdeRecarga(
	consolidado: ConsolidadoFondo,
	recargaId: string
): ConsolidadoFondo {
	const indice = consolidado.movimientos.findIndex(
		(m) => m.id === recargaId && m.tipo === 'RECARGA'
	);
	if (indice < 0) throw new Error('El saldo recibido seleccionado ya no está en el periodo.');
	const movimientos = consolidado.movimientos.slice(indice);
	const primero = movimientos[0];
	const totales = { recibido: 0, anticipos: 0, gastos: 0, ajustes: 0, reversos: 0, cierres: 0 };
	for (const m of movimientos) {
		if (m.tipo === 'RECARGA') totales.recibido += m.entra;
		else if (m.tipo === 'ANTICIPO') totales.anticipos += m.sale;
		else if (m.tipo === 'GASTO_EMPRESA') totales.gastos += m.sale;
		else if (m.tipo === 'AJUSTE') totales.ajustes += m.entra - m.sale;
		else if (m.tipo === 'REVERSO') totales.reversos += m.entra - m.sale;
		else if (m.tipo === 'CIERRE') totales.cierres += 1;
	}
	return {
		...consolidado,
		desde: primero.fecha_operacion ?? primero.fecha.slice(0, 10),
		saldo_inicial: primero.saldo_antes,
		saldo_final: movimientos.at(-1)?.saldo_despues ?? primero.saldo_antes,
		totales,
		cierres: consolidado.cierres.filter((c) => movimientos.some((m) => m.id === c.id)),
		movimientos
	};
}
