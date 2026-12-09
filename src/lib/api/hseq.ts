import { apiClient } from './apiClient'

const base = '/api/hseq'
const enc = encodeURIComponent
async function json<T>(request: Promise<{ data: { data: T } }>) { return (await request).data.data }
const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

export const hseqApi = {
 retirarAsignacion: (id: string) => json<any>(apiClient.delete(`${base}/asignaciones/${enc(id)}`)),
 actualizarAsignacion: (id: string, body: Record<string, unknown>) => json<any>(apiClient.patch(`${base}/asignaciones/${enc(id)}`, body)),
 detalleEvidencia: (id: string) => json<any>(apiClient.get(`${base}/evidencias/${enc(id)}/detalle`)),
 metadatosArchivo: (id: string, body: Record<string, unknown>) => json<any>(apiClient.patch(`${base}/archivos/${enc(id)}/metadatos`, body)),
 revisarEvidencia: (id: string, body: Record<string, unknown>) => json<any>(apiClient.patch(`${base}/evidencias/${enc(id)}/revision`, body)),
 descartarArchivo: (id: string, motivo: string) => json<any>(apiClient.post(`${base}/archivos/${enc(id)}/descartar`, { motivo })),
 async descargarZip(vigencia: number) {
  const response = await apiClient.get(`${base}/exportar.zip`, { params: { vigencia }, responseType: 'blob', timeout: 180000 });
  const url = URL.createObjectURL(response.data); const a = document.createElement('a'); a.href = url; a.download = `Evidencias-PESV-${vigencia}.zip`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
 },
  async misActividades(vigencia?: number) {
    const { data } = await apiClient.get(`${base}/mis-actividades`, { params: { vigencia } })
    return data.data as any[]
  },
  async crearEntregaActividad(seguimientoId: string, observacion?: string) {
    const { data } = await apiClient.post(`${base}/mis-actividades/${encodeURIComponent(seguimientoId)}/evidencia`, { observacion })
    return data.data
  },
  async crearArchivoActividad(seguimientoId: string, evidenciaId: string, payload: Record<string, unknown>) {
    const { data } = await apiClient.post(`${base}/mis-actividades/${encodeURIComponent(seguimientoId)}/evidencia/${encodeURIComponent(evidenciaId)}/archivos/presign`, payload)
    return data.data
  },
  async confirmarArchivoActividad(seguimientoId: string, evidenciaId: string, archivoId: string) {
    const { data } = await apiClient.post(`${base}/mis-actividades/${encodeURIComponent(seguimientoId)}/evidencia/${encodeURIComponent(evidenciaId)}/archivos/${encodeURIComponent(archivoId)}/confirmar`)
    return data.data
  },
  async finalizarEntregaActividad(seguimientoId: string, evidenciaId: string, observacion?: string, actualizar = false) {
    const { data } = await apiClient.post(`${base}/mis-actividades/${encodeURIComponent(seguimientoId)}/evidencia/${encodeURIComponent(evidenciaId)}/finalizar`, { observacion, actualizar })
    return data.data
  },
  async retirarArchivoActividad(seguimientoId: string, evidenciaId: string, archivoId: string) {
    const { data } = await apiClient.post(`${base}/mis-actividades/${encodeURIComponent(seguimientoId)}/evidencia/${encodeURIComponent(evidenciaId)}/archivos/${encodeURIComponent(archivoId)}/retirar`)
    return data.data
  },
  async descargarArchivoActividad(seguimientoId: string, evidenciaId: string, archivoId: string) {
    const { data } = await apiClient.get(`${base}/mis-actividades/${encodeURIComponent(seguimientoId)}/evidencia/${encodeURIComponent(evidenciaId)}/archivos/${encodeURIComponent(archivoId)}/descargar`)
    return data.data as { url: string }
  },
  async subirEvidenciaAsignada(seguimientoId: string, files: File[], observacion?: string, actualizar = false) {
    const entrega = await this.crearEntregaActividad(seguimientoId, observacion)
    for (const file of files) {
      if (file.size > 50 * 1024 * 1024) throw new Error(`${file.name}: el límite es 50 MB.`)
      const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
      const checksum = hex(new Uint8Array(digest))
      const mimeType = file.type || 'application/octet-stream'
      const ticket = await this.crearArchivoActividad(seguimientoId, entrega.evidencia_id, { nombre_archivo: file.name, mime_type: mimeType, tamano_bytes: file.size, checksum_sha256: checksum })
      const uploaded = await fetch(ticket.url, { method: 'PUT', headers: ticket.headers, body: file })
      if (!uploaded.ok) throw new Error(`No se pudo cargar ${file.name} (${uploaded.status}).`)
      await this.confirmarArchivoActividad(seguimientoId, entrega.evidencia_id, ticket.archivo_id)
    }
    return this.finalizarEntregaActividad(seguimientoId, entrega.evidencia_id, observacion, actualizar)
  },
  async generalidades() {
    const { data } = await apiClient.get(`${base}/generalidades`)
    return data.data
  },
  async guardarGeneralidades(datos: Record<string, unknown>) {
    const { data } = await apiClient.put(`${base}/generalidades`, { datos })
    return data.data
  },
  async sedes() {
    const { data } = await apiClient.get(`${base}/sedes`)
    return data.data as any[]
  },
  async crearSede(body: Record<string, unknown>) {
    const { data } = await apiClient.post(`${base}/sedes`, body)
    return data.data
  },
  async responsables() {
    const { data } = await apiClient.get(`${base}/responsables`)
    return data.data as { usuarios: any[]; conductores: any[] }
  },
  async requisitos(params: Record<string, unknown> = {}) {
    const { data } = await apiClient.get(`${base}/requisitos`, { params })
    return data.data as any[]
  },
  async crearRequisito(body: Record<string, unknown>) {
    const { data } = await apiClient.post(`${base}/requisitos`, body)
    return data.data
  },
  async actualizarRequisito(id: string, body: Record<string, unknown>) {
    const { data } = await apiClient.patch(`${base}/requisitos/${encodeURIComponent(id)}`, body)
    return data.data
  },
  async evidencias(vigencia: number, params: Record<string, unknown> = {}) {
    const { data } = await apiClient.get(`${base}/evidencias`, { params: { vigencia, ...params } })
    return data.data as any[]
  },
  async divulgaciones(vigencia: number) {
    const { data } = await apiClient.get(`${base}/divulgaciones`, { params: { vigencia } })
    return data.data as any[]
  },
  async crearDivulgacion(body: Record<string, unknown>) {
    const { data } = await apiClient.post(`${base}/divulgaciones`, body)
    return data.data
  },
  async publicarDivulgacion(id: string) {
    const { data } = await apiClient.post(`${base}/divulgaciones/${encodeURIComponent(id)}/publicar`)
    return data.data
  },
  async cerrarDivulgacion(id: string) {
    const { data } = await apiClient.post(`${base}/divulgaciones/${encodeURIComponent(id)}/cerrar`)
    return data.data
  },
  async descargarArchivoDivulgacion(id: string, archivoId: string) {
    const { data } = await apiClient.get(`${base}/divulgaciones/${encodeURIComponent(id)}/archivos/${encodeURIComponent(archivoId)}/descargar`)
    window.open(data.data.url, '_blank', 'noopener,noreferrer')
  },
  async subirArchivoDivulgacion(id: string, file: File) {
    if (file.size > 50 * 1024 * 1024) throw new Error(`${file.name}: el límite es 50 MB.`)
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
    const { data: ticket } = await apiClient.post(`${base}/divulgaciones/${encodeURIComponent(id)}/archivos/presign`, { nombre_archivo: file.name, mime_type: file.type || 'application/octet-stream', tamano_bytes: file.size, checksum_sha256: hex(new Uint8Array(digest)) })
    const response = await fetch(ticket.data.url, { method: 'PUT', headers: ticket.data.headers, body: file })
    if (!response.ok) throw new Error(`S3 rechazó ${file.name} (${response.status}).`)
    const { data: confirmation } = await apiClient.post(`${base}/divulgaciones/archivos/${encodeURIComponent(ticket.data.archivo_id)}/confirmar`)
    return confirmation.data
  },
  async crearEvidencia(body: Record<string, unknown>) {
    const { data } = await apiClient.post(`${base}/evidencias`, body)
    return data.data
  },
  async subirArchivo(evidenciaId: string, file: File, ubicacion?: string) {
    if (file.size > 50 * 1024 * 1024) throw new Error(`${file.name}: el límite es 50 MB.`)
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
    const checksum = hex(new Uint8Array(digest))
    const { data: ticket } = await apiClient.post(`${base}/evidencias/${encodeURIComponent(evidenciaId)}/archivos/presign`, {
      nombre_archivo: file.name,
      mime_type: file.type || 'application/octet-stream',
      tamano_bytes: file.size,
      checksum_sha256: checksum,
      ubicacion
    })
    const response = await fetch(ticket.data.url, { method: 'PUT', headers: ticket.data.headers, body: file })
    if (!response.ok) throw new Error(`S3 rechazó ${file.name} (${response.status}).`)
    const { data: confirmation } = await apiClient.post(`${base}/archivos/${encodeURIComponent(ticket.data.archivo_id)}/confirmar`)
    return confirmation.data
  },
  async descargarArchivo(archivoId: string) {
    const { data } = await apiClient.get(`${base}/archivos/${encodeURIComponent(archivoId)}/descargar`)
    window.open(data.data.url, '_blank', 'noopener,noreferrer')
  },
  async revisarVinculo(evidenciaId: string, linkId: string, veredicto: string, observacion: string) {
    const { data } = await apiClient.patch(`${base}/evidencias/${encodeURIComponent(evidenciaId)}/vinculos/${encodeURIComponent(linkId)}`, { veredicto, observacion })
    return data.data
  },
  async indicadores(vigencia: number) {
    const { data } = await apiClient.get(`${base}/indicadores`, { params: { vigencia } })
    return data.data as any[]
  },
  async guardarValor(codigo: string, vigencia: number, mes: number, body: Record<string, unknown>) {
    const { data } = await apiClient.put(`${base}/indicadores/${encodeURIComponent(codigo)}/valores/${vigencia}/${mes}`, body)
    return data.data
  },
  async cronograma(vigencia: number, mes?: number | null) {
    const { data } = await apiClient.get(`${base}/cronograma`, { params: { vigencia, mes: mes || undefined } })
    return data.data as any[]
  },
  async crearActividad(body: Record<string, unknown>) {
    const { data } = await apiClient.post(`${base}/cronograma`, body)
    return data.data
  },
  async actualizarActividad(id: string, body: Record<string, unknown>) {
    const { data } = await apiClient.patch(`${base}/cronograma/${encodeURIComponent(id)}`, body)
    return data.data
  },
  async asignaciones(vigencia: number) {
    const { data } = await apiClient.get(`${base}/asignaciones`, { params: { vigencia } })
    return data.data as any[]
  },
  async sugerenciasAsignacion() {
    const { data } = await apiClient.get(`${base}/asignaciones/sugerencias`)
    return data.data as { documentos: string[]; formatos: string[]; solicitantes: string[]; responsables: string[]; codigosFormato: string[] }
  },
  async crearAsignacion(body: Record<string, unknown>) {
    const { data } = await apiClient.post(`${base}/asignaciones`, body)
    return data.data
  },
  async actualizarSeguimiento(asignacionId: string, seguimientoId: string, body: Record<string, unknown>) {
    const { data } = await apiClient.patch(`${base}/asignaciones/${encodeURIComponent(asignacionId)}/seguimientos/${encodeURIComponent(seguimientoId)}`, body)
    return data.data
  },
  async normas() {
    const { data } = await apiClient.get(`${base}/normas`)
    return data.data as any[]
  },
  async crearNorma(body: Record<string, unknown>) {
    const { data } = await apiClient.post(`${base}/normas`, body)
    return data.data
  },
  async analisisNormativo(vigencia: number) {
    const { data } = await apiClient.get(`${base}/analisis-normativo`, { params: { vigencia } })
    return data.data as { analisis: any[]; requisitos_sin_analisis: any[]; normas: any[] }
  },
  async guardarAnalisis(requisitoId: string, body: Record<string, unknown>) {
    const { data } = await apiClient.put(`${base}/analisis-normativo/${encodeURIComponent(requisitoId)}`, body)
    return data.data
  },
  async auditoria(vigencia: number) {
    const { data } = await apiClient.get(`${base}/auditoria`, { params: { vigencia } })
    return data.data as any[]
  }
}
