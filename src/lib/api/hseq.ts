import { apiClient } from './apiClient'

const base = '/api/hseq'
const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

export const hseqApi = {
	async generalidades() {
		const { data } = await apiClient.get(`${base}/generalidades`);
		return data.data;
	},
	async guardarGeneralidades(datos: Record<string, unknown>) {
		const { data } = await apiClient.put(`${base}/generalidades`, { datos });
		return data.data;
	},
	async requisitos() {
		const { data } = await apiClient.get(`${base}/requisitos`);
		return data.data as any[];
	},
	async responsables() {
		const { data } = await apiClient.get(`${base}/responsables`);
		return data.data as { usuarios: any[]; conductores: any[] };
	},
	async crearRequisito(body: Record<string, unknown>) {
		const { data } = await apiClient.post(`${base}/requisitos`, body);
		return data.data;
	},
	async evidencias(vigencia: number) {
		const { data } = await apiClient.get(`${base}/evidencias`, { params: { vigencia } });
		return data.data as any[];
	},
	async ocurrenciasPlan(vigencia: number) {
		const { data } = await apiClient.get(`${base}/plan-ocurrencias`, { params: { vigencia } });
		return data.data as any[];
	},
	async crearEvidencia(body: Record<string, unknown>) {
		const { data } = await apiClient.post(`${base}/evidencias`, body);
		return data.data;
	},
	async subirArchivo(evidenciaId: string, file: File) {
		if (file.size > 50 * 1024 * 1024) throw new Error(`${file.name}: el límite es 50 MB.`);
		const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
		const checksum = hex(new Uint8Array(digest));
		const { data: ticket } = await apiClient.post(`${base}/evidencias/${encodeURIComponent(evidenciaId)}/archivos/presign`, {
			nombre_archivo: file.name,
			mime_type: file.type || 'application/octet-stream',
			tamano_bytes: file.size,
			checksum_sha256: checksum
		});
		const response = await fetch(ticket.data.url, { method: 'PUT', headers: ticket.data.headers, body: file });
		if (!response.ok) throw new Error(`S3 rechazó ${file.name} (${response.status}).`);
		const { data: confirmacion } = await apiClient.post(`${base}/archivos/${encodeURIComponent(ticket.data.archivo_id)}/confirmar`);
		return confirmacion.data;
	},
	async descargarArchivo(archivoId: string) {
		const { data } = await apiClient.get(`${base}/archivos/${encodeURIComponent(archivoId)}/descargar`);
		window.open(data.data.url, '_blank', 'noopener,noreferrer');
	},
	async descargarSoporteAnterior(archivoId: string) {
		const { data } = await apiClient.get(`${base}/plan-archivos/${encodeURIComponent(archivoId)}/descargar`);
		window.open(data.data.url, '_blank', 'noopener,noreferrer');
	},
	async revisarEvidencia(id: string, estado: 'APROBADA' | 'REQUIERE_AJUSTE', observacion: string) {
		const { data } = await apiClient.patch(`${base}/evidencias/${encodeURIComponent(id)}/revision`, { estado, observacion });
		return data.data;
	},
	async indicadores(vigencia: number) {
		const { data } = await apiClient.get(`${base}/indicadores`, { params: { vigencia } });
		return data.data as any[];
	},
	async guardarValor(codigo: string, vigencia: number, mes: number, body: Record<string, unknown>) {
		const { data } = await apiClient.put(`${base}/indicadores/${encodeURIComponent(codigo)}/valores/${vigencia}/${mes}`, body);
		return data.data;
	},
	async cronograma(vigencia: number) {
		const { data } = await apiClient.get(`${base}/cronograma`, { params: { vigencia } });
		return data.data as any[];
	},
	async auditoria(vigencia: number) {
		const { data } = await apiClient.get(`${base}/auditoria`, { params: { vigencia } });
		return data.data as any[];
	},
	async crearActividad(body: Record<string, unknown>) {
		const { data } = await apiClient.post(`${base}/cronograma`, body);
		return data.data;
	},
	async actualizarActividad(id: string, body: Record<string, unknown>) {
		const { data } = await apiClient.patch(`${base}/cronograma/${encodeURIComponent(id)}`, body);
		return data.data;
	}
};
