# GR Supra A90 · visor 360°

Visor web estático, táctil y adaptable del Toyota GR Supra MK5. La librea negro/rojo se aplica únicamente a las mallas cuyo material exterior es `Paint`; cristales, ópticas, ruedas, rejillas e interior conservan sus materiales.

## Uso local

Los módulos ES y el GLB requieren HTTP (no abrir `index.html` con `file://`):

```bash
python3 -m http.server 8000
```

Abre `http://localhost:8000`. Three.js se importa desde jsDelivr, por lo que la primera carga requiere conexión a Internet.

## GitHub Pages

En **Settings → Pages**, selecciona **Deploy from a branch**, la rama publicada y la carpeta **/(root)**. El visor quedará en `https://USUARIO.github.io/REPOSITORIO/`.
