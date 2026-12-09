import type { ConsolidadoFondo } from '$lib/api/viaticos';

/** Filtra por fecha efectiva y recalcula los saldos del tramo exportado. */
export function filtrarConsolidadoDesdeRecarga(
	consolidado: ConsolidadoFondo,
	recargaId: string
): ConsolidadoFondo {
	const indice = consolidado.movimientos.findIndex(
		(m) => m.id === recargaId && m.tipo === 'RECARGA'
	);
	if (indice < 0) throw new Error('El saldo recibido seleccionado ya no está en el periodo.');
	const primero = consolidado.movimientos[indice];
	const fechaInicio = primero.fecha_operacion ?? primero.fecha.slice(0, 10);
	/// Un anticipo registrado después de la recarga puede haberse entregado antes de recibirla.
	const movimientos = consolidado.movimientos
		.slice(indice)
		.filter((m) => (m.fecha_operacion ?? m.fecha.slice(0, 10)) >= fechaInicio);
	let saldo = primero.saldo_antes;
	const filas = movimientos.map((m) => {
		const saldoAntes = saldo;
		saldo += m.entra - m.sale;
		return { ...m, saldo_antes: saldoAntes, saldo_despues: saldo };
	});
	const totales = { recibido: 0, anticipos: 0, gastos: 0, ajustes: 0, reversos: 0, cierres: 0 };
	for (const m of filas) {
		if (m.tipo === 'RECARGA') totales.recibido += m.entra;
		else if (m.tipo === 'ANTICIPO') totales.anticipos += m.sale;
		else if (m.tipo === 'GASTO_EMPRESA') totales.gastos += m.sale;
		else if (m.tipo === 'AJUSTE') totales.ajustes += m.entra - m.sale;
		else if (m.tipo === 'REVERSO') totales.reversos += m.entra - m.sale;
		else if (m.tipo === 'CIERRE') totales.cierres += 1;
	}
	return {
		...consolidado,
		desde: fechaInicio,
		saldo_inicial: primero.saldo_antes,
		saldo_final: saldo,
		totales,
		cierres: consolidado.cierres
			.filter((c) => filas.some((m) => m.id === c.id))
			.map((c) => ({ ...c, restante: filas.find((m) => m.id === c.id)!.saldo_despues })),
		movimientos: filas
	};
}
