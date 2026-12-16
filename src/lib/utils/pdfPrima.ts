/** Desprendible de prima RH-FR-30, basado en el formato físico de liquidación. */
import type { Prima, FirmaConUrl } from '$lib/types/nomina';
import { imageToBase64Url } from '$lib/utils/pdfUtils';
import { blobDePdf, cargarPdfMake } from '$lib/utils/pdfmake-cargar';
import { logoPngDataUrl } from '$lib/utils/pdfControlDias';

const ES_COTRANSMEQ = true;
const MARCA = ES_COTRANSMEQ
	? { logo: '/assets/logo_nombre.webp', sello: '/assets/sello-firma-terceros.webp', color: '#E87500' }
	: { logo: '/assets/logo_transmeralda-264.webp', sello: '/assets/sello-firma-terceros.webp', color: '#13845A' };

function numero(value: unknown): number {
	const n = Number(value);
	return Number.isFinite(n) ? n : 0;
}

function monto(value: number): string {
	return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(value);
}

function fecha(value: string | Date | null | undefined): string {
	if (!value) return '';
	if (typeof value === 'string') {
		const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
		if (iso) return iso[3] + '/' + iso[2] + '/' + iso[1];
	}
	const d = value instanceof Date ? value : new Date(value);
	if (Number.isNaN(d.getTime())) return '';
	return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
}

function fechaHoy(): string {
	const parts = new Intl.DateTimeFormat('es-CO', {
		timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', year: 'numeric'
	}).formatToParts(new Date());
	const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
	return get('day') + '/' + get('month') + '/' + get('year');
}

function periodo(mes: number, anio: number): string {
	const inicio = mes === 6 ? 1 : mes === 12 ? 7 : mes;
	const fin = mes === 6 ? 6 : mes === 12 ? 12 : mes;
	const fechaFin = mes === 12 ? new Date(anio, 11, 30) : new Date(anio, fin, 0);
	return fecha(new Date(anio, inicio - 1, 1)) + '    a    ' + fecha(fechaFin);
}

function nombrePersona(persona: any): string {
	return [persona?.nombre, persona?.apellido].filter(Boolean).join(' ').trim();
}

const borde = {
	hLineWidth: () => 0.5,
	vLineWidth: () => 0.5,
	hLineColor: () => '#111111',
	vLineColor: () => '#111111',
	paddingLeft: () => 6,
	paddingRight: () => 6,
	paddingTop: () => 6,
	paddingBottom: () => 6
};

export async function generarPdfPrima(
	prima: Prima,
	firmas: Array<Pick<FirmaConUrl, 'presignedUrl'>> = [],
	salida: 'abrir' | 'base64' = 'abrir'
): Promise<void | string> {
	const pdfMake = await cargarPdfMake();
	const conductor: any = (prima as any).conductor || (prima as any).conductores || {};
	const mes = numero(prima.mes);
	const anio = numero(prima.anio) || new Date().getFullYear();
	const salario = numero(prima.sueldo_basico);
	const auxilio = numero(prima.auxilio_transporte);
	const variable = numero(prima.sueldo_variable);
	const base = prima.total_base_liquidacion != null
		? numero(prima.total_base_liquidacion) : salario + auxilio + variable;
	const valor = numero(prima.prima) + numero(prima.prima_pendiente);
	const [logo, sello] = await Promise.all([
		logoPngDataUrl(MARCA.logo), logoPngDataUrl(MARCA.sello)
	]);
	let firma: string | null = null;
	if (firmas[0]?.presignedUrl) {
		try {
			firma = await imageToBase64Url(firmas[0].presignedUrl);
		} catch {
			// El documento puede consultarse aun si la URL temporal de la firma expiró.
		}
	}

	const content: any[] = [
		{
			table: {
				widths: ['25%', '50%', '25%'],
				body: [[
					logo ? { image: logo, fit: [120, 42], alignment: 'center', margin: [0, 3, 0, 0] } : { text: ES_COTRANSMEQ ? 'COTRANSMEQ S.A.S.' : 'TRANSMERALDA S.A.S.', bold: true, fontSize: 9 },
					{ text: 'LIQUIDACIÓN PRIMA DE SERVICIO', bold: true, fontSize: 13, alignment: 'center', margin: [0, 17, 0, 0] },
					{
						table: {
							widths: ['*', '*'],
							body: [
								[{ text: 'Código:', bold: true, fontSize: 8 }, { text: 'RH-FR-30', alignment: 'right', fontSize: 8 }],
								[{ text: 'Versión:', bold: true, fontSize: 8 }, { text: '2', alignment: 'right', fontSize: 8 }],
								[{ text: 'Fecha:', bold: true, fontSize: 8 }, { text: fechaHoy(), alignment: 'right', fontSize: 8 }]
							]
						},
						layout: { ...borde, paddingLeft: () => 4, paddingRight: () => 4, paddingTop: () => 2, paddingBottom: () => 2 }
					}
				]]
			},
			layout: { ...borde, paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0 }
		},
		{ text: [{ text: 'FECHA:      ', bold: true }, fecha(prima.created_at || new Date())], fontSize: 10, margin: [0, 22, 0, 8] },
		{
			table: {
				widths: ['*'],
				body: [[{
					stack: [
						{ columns: [{ text: 'NOMBRE:', bold: true, width: 100 }, { text: nombrePersona(conductor) || 'N/A' }] },
						{ columns: [{ text: 'C.C.:', bold: true, width: 100 }, { text: String(conductor.numero_identificacion || conductor.cedula || 'N/A') }], margin: [0, 4, 0, 0] },
						{ columns: [{ text: 'PERIODO:', bold: true, width: 100 }, { text: periodo(mes, anio) }], margin: [0, 4, 0, 0] }
					],
					fontSize: 10
				}]]
			},
			layout: borde
		},
		{
			table: {
				widths: ['*'],
				body: [[{ columns: [
					{ text: 'TIEMPO TRABAJADO', bold: true },
					{ text: monto(numero(prima.tiempo_trabajado_dias)) + '   DÍAS', alignment: 'right' }
				], fontSize: 10 }]]
			},
			layout: { ...borde, paddingTop: () => 8, paddingBottom: () => 8 },
			margin: [0, 20, 0, 20]
		},
		{
			table: {
				widths: ['*', 70],
				body: [
					[{ text: 'SUELDO BÁSICO:' }, { text: monto(salario), alignment: 'right' }],
					[{ text: 'AUXILIO DE TRANSPORTE' }, { text: monto(auxilio), alignment: 'right' }],
					[{ text: 'SUELDO VARIABLE' }, { text: variable ? monto(variable) : '-', alignment: 'right' }],
					[{ text: 'TOTAL BASE DE LIQUIDACIÓN', bold: true }, { text: monto(base), alignment: 'right', bold: true }],
					[{ text: ' ' }, { text: ' ' }],
					[{ text: 'VALOR PRIMA DE SERVICIO', color: MARCA.color, bold: true }, { text: monto(valor), alignment: 'right', color: MARCA.color, bold: true }]
				].map((row) => row.map((cell) => ({ ...cell, fontSize: 10 })))
			},
			layout: { ...borde, paddingTop: () => 5, paddingBottom: () => 5 }
		},
		{
			table: {
				widths: ['*'],
				body: [[{ stack: [
					{ text: 'RECIBÍ DE CONFORMIDAD:', bold: true, fontSize: 10 },
					firma ? { image: firma, fit: [170, 55], margin: [30, 6, 0, 0] } : { text: ' ', margin: [0, 40, 0, 0] }
				] }]]
			},
			layout: borde,
			margin: [0, 22, 0, 20]
		},
		{
			table: {
				widths: ['50%', '50%'],
				body: [
					[{ text: 'ELABORÓ:', bold: true, fontSize: 10 }, { text: 'APROBÓ:', bold: true, fontSize: 10 }],
					[
						{ text: nombrePersona(prima.creado_por) || ' ', fontSize: 10, margin: [0, 35, 0, 0] },
						{ stack: [
							...(sello ? [{ image: sello, fit: [110, 50], margin: [0, 2, 0, 0] }] : []),
							{ text: nombrePersona(prima.actualizado_por) || ' ', fontSize: 9 }
						] }
					]
				]
			},
			layout: borde
		}
	];

	const docDefinition = {
		pageSize: 'A4',
		pageMargins: [40, 30, 40, 30],
		content,
		defaultStyle: { fontSize: 11 }
	};
	if (salida === 'base64') {
		const blob = await blobDePdf(pdfMake, docDefinition);
		return new Promise<string>((resolve, reject) => {
			const lector = new FileReader();
			lector.onload = () => resolve(String(lector.result).split(',')[1] || '');
			lector.onerror = () => reject(lector.error);
			lector.readAsDataURL(blob);
		});
	}
	pdfMake.createPdf(docDefinition).open();
}
