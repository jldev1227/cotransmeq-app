# Centro de evidencias HSEQ / PESV

## Objetivo

La ruta `/dashboard/plan-trabajo` aloja el Centro de evidencias HSEQ/PESV. La interfaz consolida
requisitos, evidencias, indicadores y seguimiento con datos propios de Cotransmeq.

## Navegación

1. **Generalidades:** ficha de empresa y sedes.
2. **Resumen:** cobertura de requisitos, evidencias pendientes y alertas.
3. **Requisitos:** catálogo base con evidencias esperadas normalizadas.
4. **Asignaciones:** solicitudes de documentos con responsables y seguimiento mensual.
5. **Cronograma:** actividades únicas o recurrentes, ejecución e historial.
6. **Cargue de evidencias:** soportes vinculados a requisitos e ítems.
7. **Historial de evidencias:** consulta y exportación de registros.
8. **Indicadores:** definiciones y valores por vigencia/periodo.
9. **Análisis normativo:** aplicabilidad y fundamento por requisito.

La URL conserva `vista`, `anio`, `trimestre`, `mes`, `estado`, `area`, `responsable`, `q` y
`pagina`. Los valores por defecto no se escriben. Búsqueda, back/forward, recarga y enlaces
compartidos usan el núcleo común de listados.

## Componentes previstos

- Encabezado de ciclo y selector de periodo.
- Una vista principal con pestañas y filtros por vigencia/sede.
- Registros normalizados para requisitos, evidencias, indicadores y análisis normativo.
- Carga directa de archivos al bucket privado con validación de integridad.
- Seguimiento de actividades y asignaciones asociado al mismo catálogo de requisitos.

## Comportamiento

- Cada evidencia puede cubrir varios requisitos e ítems, con revisión independiente.
- Los valores mensuales de indicadores enlazan sus soportes.
- La API conserva auditoría, estados e historial de reprogramaciones.
- La UI no sustituye la autorización del servidor.

## Diseño y accesibilidad

- Svelte 5 con runes y TypeScript sin `any` en contratos nuevos.
- Página a ancho completo, rejillas fluidas y tablas con scroll local.
- Estados expresados con icono, color y texto.
- Foco visible, navegación por teclado, diálogos accesibles y objetivos táctiles de 44 px.
- Gráficos siempre acompañados por valor o tabla accesible.
- Carga independiente por vista y skeletons que no bloquean toda la ruta.

## Integraciones visibles

Los enlaces profundos deben conservar entidad y periodo al navegar a Flota, Conductores,
Servicios, Formularios/Envíos, Asistencias, Evaluaciones, Acciones Correctivas, Terceros y
Extractos. Al volver, la URL restaura el contexto PESV.

