/** Genera el desprendible de prima con la misma maqueta del desprendible de nómina. */
import type { Prima, FirmaConUrl } from '$lib/types/nomina';
import { imageToBase64Url } from '$lib/utils/pdfUtils';
import { cargarPdfMake } from '$lib/utils/pdfmake-cargar';
import { logoPngDataUrl } from '$lib/utils/pdfControlDias';
import {
	paginaPrincipalDiseno2,
	type LineaDiseno,
	type MarcaDesprendible
} from '$lib/utils/pdfDesprendibleDiseno';

const MARCA: Omit<MarcaDesprendible, 'razonSocial' | 'nit' | 'logo' | 'sello'> & {
	logoUrl: string;
	selloUrl: string;
} = {
	nombre: 'Cotransmeq',
	oscuro: '#14532D',
	suave: '#FFEDD5',
	acento: '#F97316',
	borde: '#FED7AA',
	fondoSuave: '#FFF7ED',
	logoUrl: '/assets/logo_nombre.webp',
	selloUrl: '/assets/sello-firma-terceros.webp'
};

function numero(value: unknown): number {
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : 0;
}

function moneda(value: number): string {
	return new Intl.NumberFormat('es-CO', {
		style: 'currency',
		currency: 'COP',
		minimumFractionDigits: 0,
		maximumFractionDigits: 0
	}).format(value);
}

function fecha(value?: string | Date | null): string {
	if (!value) return '';
	if (typeof value === 'string') {
		const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
		if (match) return match[3] + '/' + match[2] + '/' + match[1];
	}
	const date = value instanceof Date ? value : new Date(value);
	if (Number.isNaN(date.getTime())) return '';
	return String(date.getDate()).padStart(2, '0') + '/' +
		String(date.getMonth() + 1).padStart(2, '0') + '/' + date.getFullYear();
}

function fechaActualColombia(): string {
	const partes = new Intl.DateTimeFormat('es-CO', {
		timeZone: 'America/Bogota',
		day: '2-digit',
		month: '2-digit',
		year: 'numeric'
	}).formatToParts(new Date());
	const parte = (tipo: string) => partes.find((item) => item.type === tipo)?.value ?? '';
	return `${parte('day')}/${parte('month')}/${parte('year')}`;
}

function periodo(mes: number, anio: number): { titulo: string; rango: string } {
	if (mes === 6) {
		return {
			titulo: 'Primer semestre ' + anio,
			rango: 'Periodo liquidado: 1 de enero al 30 de junio de ' + anio
		};
	}
	if (mes === 12) {
		return {
			titulo: 'Segundo semestre ' + anio,
			rango: 'Periodo liquidado: 1 de julio al 30 de diciembre de ' + anio
		};
	}
	const names = ['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
	const first = new Date(anio, mes - 1, 1);
	const last = new Date(anio, mes, 0);
	return {
		titulo: (names[mes] || 'Periodo') + ' ' + anio,
		rango: 'Periodo liquidado: ' + fecha(first) + ' al ' + fecha(last)
	};
}

function persona(prima: Prima): any {
	return (prima as any).conductor || (prima as any).conductores || {};
}

function nombreConductor(prima: Prima): string {
	const c = persona(prima);
	return [c.nombre, c.apellido].filter(Boolean).join(' ').trim() || 'N/A';
}

export async function generarPdfPrima(
	prima: Prima,
	firmas: Array<Pick<FirmaConUrl, 'presignedUrl'>> = [],
	salida: 'abrir' | 'base64' = 'abrir'
): Promise<void | string> {
	const pdfMake = await cargarPdfMake();
	const mes = numero(prima.mes);
	const anio = numero(prima.anio) || new Date().getFullYear();
	const tiempo = numero(prima.tiempo_trabajado_dias);
	const salario = numero(prima.sueldo_basico);
	const auxilio = numero(prima.auxilio_transporte);
	const variable = numero(prima.sueldo_variable);
	const base = prima.total_base_liquidacion != null
		? numero(prima.total_base_liquidacion)
		: salario + auxilio + variable;
	const primaPeriodo = numero(prima.prima);
	const saldoPendiente = numero(prima.prima_pendiente);
	const totalPrima = primaPeriodo + saldoPendiente;
	const estadoFirma = prima.firmado ? 'FIRMADO' : 'PENDIENTE DE FIRMA';
	const identidad = persona(prima);
	const datosPeriodo = periodo(mes, anio);

	const [logo, sello] = await Promise.all([
		logoPngDataUrl(MARCA.logoUrl),
		logoPngDataUrl(MARCA.selloUrl)
	]);
	let firma: string | null = null;
	if (firmas[0]?.presignedUrl) {
		try {
			firma = await imageToBase64Url(firmas[0].presignedUrl);
		} catch {
			// Si falla la URL firmada, el comprobante deja el espacio de firma pendiente.
		}
	}

	const marca: MarcaDesprendible = {
		...MARCA,
		razonSocial: 'SERVICIOS Y TRANSPORTES COTRANSMEQ S.A.S',
		nit: '901983227',
		logo,
		sello
	};
	const basicos: LineaDiseno[] = [
		{ concepto: 'Sueldo básico', valor: moneda(salario) },
		{ concepto: 'Auxilio de transporte', valor: moneda(auxilio) },
		{ concepto: 'Salario variable', valor: moneda(variable) },
		{ concepto: 'Base para liquidación', valor: moneda(base) }
	];
	const adicionales: LineaDiseno[] = [
		{
			concepto: 'Prima del periodo',
			detalle: 'Valor liquidado para el semestre',
			cantidad: tiempo + ' días',
			valor: moneda(primaPeriodo)
		},
		...(saldoPendiente > 0
			? [{ concepto: 'Saldo pendiente anterior', detalle: 'Valor pendiente reconocido en esta liquidación', valor: moneda(saldoPendiente) }]
			: [])
	];
	const novedades: LineaDiseno[] = [
		{
			concepto: 'Estado de firma',
			detalle: prima.firmado ? 'Firma registrada por el conductor' : 'Pendiente de firma del conductor',
			valor: estadoFirma,
			colorValor: prima.firmado ? '#166534' : '#A16207'
		}
	];

	const content = paginaPrincipalDiseno2(
		{
			nombre: nombreConductor(prima),
			cedula: String(identidad.numero_identificacion || identidad.cedula || 'N/A'),
			diasLaborados: String(tiempo),
			etiquetaDias: 'DÍAS RECONOCIDOS',
			cargo: identidad.cargo || 'Conductor',
			mes: datosPeriodo.titulo,
			tituloDocumento: 'Desprendible de prima',
			periodo: datosPeriodo.rango,
			codigoDocumento: 'RH-FR-30',
			versionDocumento: '2',
			basicos,
			subtituloBasicos: 'Base salarial usada para calcular la prima',
			tituloAdicionales: 'Liquidación de prima',
			descripcionAdicionales: 'Valores reconocidos para este periodo',
			adicionales,
			tituloNovedades: 'Estado y detalle',
			descripcionNovedades: 'Aprobación de la empresa y firma del conductor',
			novedades,
			deducciones: [],
			tituloResumen: 'Resumen de prima',
			descripcionResumen: 'Valor reconocido para pago',
			etiquetaIngresos: 'Prima reconocida',
			etiquetaDeducciones: 'Deducciones',
			etiquetaNeto: 'Total de prima',
			totalIngresos: moneda(totalPrima),
			totalDeducciones: moneda(0),
			neto: moneda(totalPrima),
			firma,
			fechaGeneracion: fechaActualColombia()
		},
		marca
	);

	const docDefinition = {
		pageSize: 'A4',
		pageMargins: [40, 30, 40, 30],
		content,
		defaultStyle: { fontSize: 11 }
	};
	const pdf = pdfMake.createPdf(docDefinition);
	if (salida === 'base64') {
		return new Promise<string>((resolve, reject) => {
			try {
				pdf.getBase64((base64: string) => resolve(base64));
			} catch (error) {
				reject(error);
			}
		});
	}
	pdf.open();
}
