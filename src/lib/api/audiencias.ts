import { fetchConSesion } from './fetchConSesion';

export type Audiencia =
	| { modo: 'TODOS' }
	| {
			modo: 'PERSONALIZADO';
			administrativos: { incluido: boolean; modo: 'TODOS' | 'AREAS' | 'ESPECIFICOS'; areas: string[]; ids: string[] };
			conductores: { incluido: boolean; modo: 'TODOS' | 'SEDES' | 'ESPECIFICOS'; sedes: string[]; ids: string[] };
		};

export interface PersonaAudiencia { id: string; nombre: string; correo?: string | null; documento?: string | null; areas?: string[]; sede?: string | null }
export interface CatalogoAudiencias { administrativos: PersonaAudiencia[]; conductores: PersonaAudiencia[]; areas: string[]; sedes: string[] }
export interface SeguimientoDestinatario { id: string; tipo: 'ADMINISTRATIVO' | 'CONDUCTOR'; persona_id: string; nombre: string; correo: string | null; areas: string[]; sede: string | null; estado: string; asignado_at: string; respondido_at: string | null; motivo_justificacion?: string | null; justificado_at?: string | null }
export interface Seguimiento { seguimiento: boolean; audiencia: Audiencia; total: number; limite_at?: string | null; conteos: Record<string, number>; destinatarios: SeguimientoDestinatario[] }

async function json<T>(url: string, init?: RequestInit): Promise<T> {
	const res = await fetchConSesion(url, init);
	const body = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(body?.message || body?.error || 'No se pudo consultar la audiencia');
	return body.data as T;
}

export const audienciasAPI = {
	catalogo: (params: { tipo?: 'ADMINISTRATIVO' | 'CONDUCTOR'; q?: string; ids?: string[] } = {}) => {
		const query = new URLSearchParams();
		if (params.tipo) query.set('tipo', params.tipo);
		if (params.q?.trim()) query.set('q', params.q.trim());
		if (params.ids?.length) query.set('ids', params.ids.join(','));
		return json<CatalogoAudiencias>(`/api/audiencias/catalogo${query.size ? `?${query}` : ''}`);
	},
	seguimiento: (tipo: 'ENCUESTA' | 'ASISTENCIA' | 'EVALUACION', id: string) =>
		json<Seguimiento>(`/api/audiencias/${tipo}/${encodeURIComponent(id)}`),
	justificar: (tipo: 'ENCUESTA' | 'ASISTENCIA' | 'EVALUACION', id: string, destinatarioId: string, motivo: string) =>
		json<void>(`/api/audiencias/${tipo}/${encodeURIComponent(id)}/destinatarios/${encodeURIComponent(destinatarioId)}/justificar`, {
			method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ motivo })
		})
};
