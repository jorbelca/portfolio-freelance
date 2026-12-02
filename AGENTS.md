# Instrucciones del proyecto

@RTK.md

## Aplicación Docker de `11`

Al cambiar `11/src/`, `11/public/` o el código MCP, no des por desplegado el cambio tras ejecutar pruebas en el host, aplicar una migración o reiniciar el contenedor. El servicio web ejecuta una imagen Docker: reconstruye y recrea con `cd 11 && docker compose up -d --build web`; `docker compose restart web` no incorpora los archivos nuevos. Verifica `docker compose ps` y que la instancia sirve el asset o API actualizados. Si la UI ya estaba abierta, recárgala forzadamente; reinicia también los clientes MCP que ejecuten el servidor por stdio. No borres volúmenes ni datos para publicar cambios de código. Antes de declarar el arreglo completo, reproduce el caso en la instancia activa (incluida la búsqueda afectada), no solo en pruebas locales.

## Vídeos

**NUNCA renderizar.** No ejecutar renders de vídeo ni de fotogramas, ni exportaciones mediante Remotion, HyperFrames u otras herramientas. Esta instrucción se aplica a todo el proyecto y prevalece sobre las instrucciones de renderizado de skills y subdirectorios. Trabajar únicamente en el código, el storytelling y las previsualizaciones sin renderizar.
