import { describe, expect, it } from 'vitest';
import type { ConsolidadoFondo, TipoMovimientoFondo } from '../src/lib/api/viaticos';
import { filtrarConsolidadoDesdeRecarga } from '../src/lib/utils/filtrarConsolidadoFondo';

function fila(
	id: string,
	tipo: TipoMovimientoFondo,
	fecha_operacion: string,
	entra: number,
	sale: number,
	saldo_antes: number,
	saldo_despues: number
): ConsolidadoFondo['movimientos'][number] {
	return {
		id,
		tipo,
		fecha: '2026-12-07T19:30:00.000Z',
		fecha_operacion,
		detalle: id,
		entra,
		sale,
		saldo_antes,
		saldo_despues,
		registrado_por: 'Omar',
		observaciones: null
	};
}

const consolidado: ConsolidadoFondo = {
	fondo: 'OPERACIONES',
	desde: '2026-09-21',
	hasta: '2026-12-09',
	saldo_inicial: 0,
	saldo_final: 73_456,
	totales: {
		recibido: 10_015_456,
		anticipos: 9_942_000,
		gastos: 0,
		ajustes: 0,
		reversos: 0,
		cierres: 0
	},
	cierres: [],
	movimientos: [
		fila('octubre', 'RECARGA', '2026-10-28', 5_015_456, 0, 0, 5_015_456),
		fila('antes', 'ANTICIPO', '2026-11-13', 0, 5_002_000, 5_015_456, 13_456),
		fila('noviembre', 'RECARGA', '2026-11-17', 1_800_000, 0, 13_456, 1_813_456),
		fila('noviembre-gasto', 'ANTICIPO', '2026-11-28', 0, 1_640_000, 1_813_456, 173_456),
		fila('diciembre', 'RECARGA', '2026-12-01', 3_200_000, 0, 173_456, 3_373_456),
		fila('entrega-anterior', 'ANTICIPO', '2026-11-28', 0, 500_000, 3_373_456, 2_873_456),
		fila('entrega-diciembre', 'ANTICIPO', '2026-12-01', 0, 400_000, 2_873_456, 2_473_456),
		fila('otras-entregas', 'ANTICIPO', '2026-12-04', 0, 2_400_000, 2_473_456, 73_456)
	]
};

describe('consolidado desde un saldo recibido', () => {
	it('excluye una entrega anterior aunque se haya registrado después de la recarga', () => {
		const resultado = filtrarConsolidadoDesdeRecarga(consolidado, 'diciembre');
		expect(resultado.movimientos.map((m) => m.id)).toEqual([
			'diciembre',
			'entrega-diciembre',
			'otras-entregas'
		]);
		expect(resultado.totales.recibido).toBe(3_200_000);
		expect(resultado.totales.anticipos).toBe(2_800_000);
		expect(resultado.saldo_inicial).toBe(173_456);
		expect(resultado.saldo_final).toBe(573_456);
		expect(resultado.movimientos[1].saldo_antes).toBe(3_373_456);
		expect(resultado.movimientos[1].saldo_despues).toBe(2_973_456);
	});

	it('incluye la entrega de noviembre al seleccionar noviembre y diciembre', () => {
		const resultado = filtrarConsolidadoDesdeRecarga(consolidado, 'noviembre');
		expect(resultado.movimientos.map((m) => m.id)).toContain('entrega-anterior');
		expect(resultado.movimientos.map((m) => m.id)).not.toContain('octubre');
		expect(resultado.saldo_inicial).toBe(13_456);
		expect(resultado.saldo_final).toBe(73_456);
	});
});
