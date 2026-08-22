# GR Supra A90 · visor 360°

Visor web estático, táctil y adaptable del Toyota GR Supra MK5. La librea negro/rojo se aplica únicamente a las mallas cuyo material exterior es `Paint`; cristales, ópticas, ruedas, rejillas e interior conservan sus materiales.

## Implementación de la librea

- La separación Obsidian Black / Soul Red se genera en el shader del material de pintura a partir de la posición local de la carrocería. Las franjas laterales se limitan a la unión puerta-aleta y las del techo siguen el eje longitudinal.
- Los patrocinadores se agrupan en 10 proyecciones de `DecalGeometry` (incluidos ambos laterales, capó y trasera), con texturas Canvas transparentes de resolución limitada para mantener un coste razonable en móviles.
- El GLB original no se modifica. Aunque sus mallas de pintura sí incluyen UV, no comparten un atlas de librea listo para editar; las proyecciones evitan alterar las texturas y materiales del resto del vehículo.

## Uso local

Los módulos ES y el GLB requieren HTTP (no abrir `index.html` con `file://`):

```bash
python3 -m http.server 8000
```

Abre `http://localhost:8000`. Three.js se importa desde jsDelivr, por lo que la primera carga requiere conexión a Internet.

## GitHub Pages

En **Settings → Pages**, selecciona **Deploy from a branch**, la rama publicada y la carpeta **/(root)**. El visor quedará en `https://USUARIO.github.io/REPOSITORIO/`.
