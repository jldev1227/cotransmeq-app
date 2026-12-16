import type { Prima } from '$lib/types/nomina';

export function fechaSoloDia(value: string | Date | null | undefined): string {
	if (!value) return '';
	if (value instanceof Date) return value.toISOString().slice(0, 10);
	return String(value).slice(0, 10);
}

export function periodoPrimaPredeterminado(mes: number, anio: number) {
	const inicio = mes === 6 ? `${anio}-01-01` : mes === 12 ? `${anio}-07-01` : `${anio}-${String(mes).padStart(2, '0')}-01`;
	const fin = mes === 6
		? `${anio}-06-30`
		: mes === 12
			? `${anio}-12-30`
			: new Date(Date.UTC(anio, mes, 0)).toISOString().slice(0, 10);
	return { inicio, fin };
}

/** Convención laboral comercial de 30 días, incluyendo el día inicial. */
export function diasPeriodoComercial(inicio: string, fin: string): number {
	const parse = (value: string) => {
		const [year, month, day] = value.slice(0, 10).split('-').map(Number);
		return { year, month, day };
	};
	if (!inicio || !fin) return 0;
	const a = parse(inicio);
	const b = parse(fin);
	if (![a.year, a.month, a.day, b.year, b.month, b.day].every(Number.isFinite)) return 0;
	const dias = (b.year - a.year) * 360 + (b.month - a.month) * 30 + b.day - a.day + 1;
	return dias > 0 ? dias : 0;
}

export function periodoFechasPrima(prima: Pick<Prima, 'mes' | 'anio' | 'fecha_inicio_periodo' | 'fecha_fin_periodo'>) {
	const predeterminado = periodoPrimaPredeterminado(Number(prima.mes), Number(prima.anio));
	return {
		inicio: fechaSoloDia(prima.fecha_inicio_periodo) || predeterminado.inicio,
		fin: fechaSoloDia(prima.fecha_fin_periodo) || predeterminado.fin
	};
}

export function fechaPrimaLegible(value: string | Date | null | undefined) {
	const iso = fechaSoloDia(value);
	if (!iso) return '—';
	const [year, month, day] = iso.split('-').map(Number);
	if (![year, month, day].every(Number.isFinite)) return '—';
	const date = new Date(Date.UTC(year, month - 1, day, 12));
	return new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
}

export function rangoPrimaLegible(prima: Pick<Prima, 'mes' | 'anio' | 'fecha_inicio_periodo' | 'fecha_fin_periodo'>) {
	const rango = periodoFechasPrima(prima);
	return `${fechaPrimaLegible(rango.inicio)} – ${fechaPrimaLegible(rango.fin)}`;
}

export function rangoPrimaPdf(prima: Pick<Prima, 'mes' | 'anio' | 'fecha_inicio_periodo' | 'fecha_fin_periodo'>) {
	const rango = periodoFechasPrima(prima);
	const toDDMMYYYY = (iso: string) => {
		const [year, month, day] = iso.split('-');
		return `${day}/${month}/${year}`;
	};
	return { inicio: toDDMMYYYY(rango.inicio), fin: toDDMMYYYY(rango.fin) };
}
