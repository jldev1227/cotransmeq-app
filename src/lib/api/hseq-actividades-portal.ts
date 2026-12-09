import { portalFetch } from '$lib/stores/portalStore'

const base = '/conductor-portal/mis-actividades'
const enc = (value: string) => encodeURIComponent(value)
const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

async function data<T>(path: string, options?: RequestInit): Promise<T> {
	const response = await portalFetch(path, options)
	return response.data as T
}

export const hseqActividadesPortalApi = {
	listar: (vigencia?: number) => data<any[]>(`${base}${vigencia ? `?vigencia=${vigencia}` : ''}`),
	async subir(seguimientoId: string, files: File[], observacion?: string, actualizar = false) {
		const root = `${base}/${enc(seguimientoId)}/evidencia`
		const entrega = await data<{ evidencia_id: string }>(root, { method: 'POST', body: JSON.stringify({ observacion }) })
		for (const file of files) {
			if (file.size > 50 * 1024 * 1024) throw new Error(`${file.name}: el límite es 50 MB.`)
			const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
			const mimeType = file.type || 'application/octet-stream'
			const ticket = await data<{ archivo_id: string; url: string; headers: Record<string, string> }>(
				`${root}/${enc(entrega.evidencia_id)}/archivos/presign`,
				{ method: 'POST', body: JSON.stringify({ nombre_archivo: file.name, mime_type: mimeType, tamano_bytes: file.size, checksum_sha256: hex(new Uint8Array(digest)) }) }
			)
			const uploaded = await fetch(ticket.url, { method: 'PUT', headers: ticket.headers, body: file })
			if (!uploaded.ok) throw new Error(`No se pudo cargar ${file.name} (${uploaded.status}).`)
			await data(`${root}/${enc(entrega.evidencia_id)}/archivos/${enc(ticket.archivo_id)}/confirmar`, { method: 'POST' })
		}
		return data(`${root}/${enc(entrega.evidencia_id)}/finalizar`, { method: 'POST', body: JSON.stringify({ observacion, actualizar }) })
	},
	retirarArchivo: (seguimientoId: string, evidenciaId: string, archivoId: string) => data<any>(
		`${base}/${enc(seguimientoId)}/evidencia/${enc(evidenciaId)}/archivos/${enc(archivoId)}/retirar`, { method: 'POST' }
	),
	descargar: (seguimientoId: string, evidenciaId: string, archivoId: string) => data<{ url: string }>(
		`${base}/${enc(seguimientoId)}/evidencia/${enc(evidenciaId)}/archivos/${enc(archivoId)}/descargar`
	)
}
