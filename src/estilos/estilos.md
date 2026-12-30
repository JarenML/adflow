Las reglas de los estilos visuales que trae AdFlow. Cada estilo recibe su sección (el número es el que citan sus
notas en estilos.json) y §1-E, la común a todos. Si el playbook define un estilo o su propia §1-E, manda el playbook.

## 1. REGLAS COMUNES

### 1-E. Estilos visuales: se suman a lo que ya funciona (todos los estilos, §15–§40; §23 es el formato Ranking)

Un estilo cambia **cómo se ve** el video, no lo que lo hace funcionar. §1-A (momentos, cambios anclados
a palabras, algo nuevo cada ~1,5 s), §1-B (transiciones que nacen de la escena) y §1-D (los 5 pilares)
valen igual en todos los estilos. La sección de cada estilo agrega su look y sus piezas; si algo de ella
parece contradecir esto, manda esto, salvo lo que la plantilla del estilo fija (la maqueta única del
Isométrico, el fondo fijo de Mascota).

**1. Ningún hueco vacío.** Las imágenes se generan sin texto, así que todo lo que en la imagen sirve para
«decir» algo sale en blanco: globos de diálogo, nubes de pensamiento, pantallas de celular, monitor o
tablet, letreros, hojas, pizarras, etiquetas. En el video final **ninguno queda vacío**: el montaje lo
rellena con una pieza 2D animada, dibujada en el estilo del video (redondeada y brillante en Caricatura,
trazo negro en Palitos, línea fina en Minimalista, bloques en Pixel, tiza en Pizarra, tinta y trama en Cómic, color plano en Afiche, borde negro y blanco en Caricatura 2D, línea a tinta en Tinta, caracteres verdes en Terminal, línea blanca de plano en Plano, contorno negro contra la luz en Silueta, papel con borde blanco en Recortes, grano y blanco y negro en Manguera, polígonos planos en Low poly, cubitos en Vóxel, líneas talladas en Linograbado, trama de tres tintas en Risografía, yeso blanco y un color en Escenario 3D):
- nube de pensamiento → lo que la persona piensa: un «?» o un «!», un ícono o una mini ilustración del
  objeto (la factura, el reloj, el chat) o de 1 a 3 palabras;
- globo de diálogo → la frase corta que dice (6 palabras como máximo) o un ícono dibujado (check, pulgar);
- pantalla → la interfaz: el chat con sus burbujas, la notificación, el dato, el botón;
- hoja, pizarra o letrero → la lista, el check, la cifra, el título.
El relleno entra en la palabra que lo nombra (pilar 5), con su sonido (pop), y va dentro del mismo
contenedor que la imagen (posición en % de la imagen), para seguirla cuando la cámara se acerca o se
mueve. Si una escena no tiene nada que poner ahí, su prompt de imagen no pide globo ni pantalla.

**2. La capa 2D de siempre, encima del estilo.** Además del título del estilo, cada escena con imagen
lleva al menos una pieza 2D que se mueve con la voz y explica lo que pasa: un chip («SIN RESPUESTA»), un
contador, una flecha o línea que señala, un ícono que sale del objeto, una mini tarjeta, un check o una
cruz. Son las piezas de `ui.tsx` y `flat.tsx` con los colores y las formas del estilo. Una imagen sola,
con solo su título y los subtítulos, nunca carga una escena entera.

**3. Transiciones que unen, también con estilo.** El corte propio de un estilo (el empuje con destello de
Caricatura, el `SaltoEscala` de Ilustrado) es un acento, no la única unión: va en los giros de la
historia (el problema, la llegada de la solución, el resultado), como mucho en la mitad de los cortes. Los
demás cortes se unen con algo de la escena anterior (§1-B, pilar 4): la cámara entra en la nube o en la
pantalla y su relleno se vuelve la escena siguiente; el objeto del relleno vuela y aterriza en la
siguiente; un barrido o una máscara con la forma de un objeto (la puerta del corte que se abre, el círculo
de la lupa); el título que se transforma en el siguiente; el mismo encuadre que cambia de estado (antes →
después). Cuando un estilo dice «cortes secos» quiere decir sin fundido ni deslizamiento genérico, no sin unión:
entre dos imágenes distintas, un corte seco solo va en la acción (el gesto sigue en el plano siguiente).
Nunca un fundido cruzado entre dos imágenes.

**En el guion**, cada escena con imagen lleva:
- `rellenos`: uno por cada globo, nube, pantalla u hoja que pida su imagen:
  `[{"donde": "nube de pensamiento sobre Carmen, arriba a la izquierda", "que": "un «?» y un ícono de chat", "palabra": "agente"}]`;
- `transicion_salida`: qué objeto la une con la siguiente y cómo (o «acento del estilo» en un giro);
- en `prompt_imagen`, cada globo, nube o pantalla **grande, vacío y en un lugar claro** («a large empty
  white thought cloud above her head, upper left»), para que el relleno encaje.

**En el montaje**, revisa con `npx remotion still` un cuadro de cada escena con imagen después de que
entran sus rellenos (ningún globo, nube o pantalla en blanco, y al menos una pieza 2D además del título)
y un cuadro a mitad de cada corte (se ve qué une las dos escenas).

---

## 15. ESTILO ISOMÉTRICO (una maqueta que crece)

Un **estilo visual** que se elige en AdFlow (Estilo visual → Isométrico) para cualquier formato que use
`plantilla-proyecto/` (Episodio, Informativo, Reto solo con la demo): el formato decide qué se cuenta, este
estilo decide cómo se ve. Sirve para **mostrar cómo funciona algo como un sistema**. Una maqueta isométrica (vista desde arriba en
diagonal, fondo oscuro, brillo neón) en la que cada capítulo agrega una pieza: primero se ve el problema
(rojo, saturado, la cola que crece) y luego la pieza nueva que lo resuelve (verde, fluye). Por los caminos
corren puntos de luz (consultas, pedidos, documentos) y arriba unos contadores cambian en vivo. Al final la
cámara se aleja y se ve la maqueta entera con un resumen. Sirve para un tipo de negocio («Cómo la IA atiende
un colegio») o un proceso («De la consulta al pago, sin papeles»). Sin imágenes, clips ni personajes:
todo es dibujo (`plantilla-proyecto/src/estilos/isometrico.tsx`), con la voz del narrador.

### 15-A. Guion: capítulos de problema → solución

La estructura del formato (su gancho, sus pasos y su cierre) se cuenta con estos capítulos:

1. **Gancho (2–3 s, `momento: "gancho"`):** la situación en una frase, con la maqueta mínima en pantalla
   (las personas y el lugar que las atiende). «Ciento veinte familias escriben cada día. Una sola persona
   responde.»
2. **2 a 4 capítulos.** Cada uno es una escena con: un número, un título de 1 a 3 palabras en mayúsculas
   («ASISTENTE IA») y un subtítulo de menos de 8 palabras. El primero muestra el problema
   (`momento: "problema"`): algo se satura y un contador lo dice («RESPUESTA 6 h»). Los siguientes agregan
   UNA pieza cada uno y muestran el cambio (`momento: "solucion"`): el contador mejora («30 s»), lo saturado
   se alivia. La pieza nueva siempre es algo que la marca hace de verdad (§5).
3. **El todo (`momento: "resumen"`):** la cámara se aleja, la maqueta completa a la vista, una frase de cierre
   corta («UN COLEGIO QUE ATIENDE 24/7») y una leyenda con 2 a 4 filas (una por pieza).
4. **Cierre:** la invitación de §5, unida al tema del video + escena final
   estándar.

Reglas:
- **Una sola maqueta.** Nada aparece y desaparece sin razón: lo de un capítulo se queda en los siguientes.
- **Números creíbles y marcados como ejemplo:** los contadores ilustran (120 consultas, 6 h → 30 s), no
  prometen; nunca una cifra presentada como dato real de un cliente. La voz los dice como ejemplo («en un
  colegio con unas ciento veinte consultas al día…»).
- **Sin logo intermedio.** La marca va en la leyenda (logo oficial) y en la escena final.

**Tipos de escena:** `2d_isometrico` (gancho, capítulos y resumen) y `escena_final`. Cada escena lleva su
`momento`, en `texto_pantalla` el título y el subtítulo del capítulo, y sus `cambios` (qué pieza entra, qué
contador cambia, dónde va la cámara), anclados a palabras.

### 15-B. Montaje

- **Un componente, tramos por escena.** Todo el explicador es UN componente (`src/scenes/Explicador.tsx`)
  con `<Maqueta>` (la cámara por tomas), sus piezas (`Caja`, `Gente`, `Persona`, `Camino`, `Chip`),
  `<Cabecera>` (título, barra de capítulos, capítulo actual y hasta 2 contadores) y `<Leyenda>` (resumen y
  logo). En `Root.tsx` cada escena `2d_isometrico` es `tramo(Explicador, inicio)` con corte seco, para que
  la maqueta siga sin saltos y cada escena conserve su toma de voz; la escena final va sobre el último
  cuadro congelado, como siempre.
- **Todo entra con la voz (§1-D, pilar 5):** la pieza cae (`useEntra`, `sube={(1 - e) * 6}`) en la palabra
  que la nombra, el contador cambia cuando se dice el número, los caminos nuevos se iluminan cuando se
  explica el flujo.
- **La cámara acompaña (pilar 3):** se acerca (zoom 1,4–1,6) a lo que cambia en cada capítulo y se aleja
  (≈ 1) en el resumen. Lo importante siempre entre y ≈ 700 y ≈ 1500 del lienzo de 1080 (`pantallaY`), debajo
  de la cabecera.
- **Colores con significado:** rojo = saturado o problema, verde = resuelto, morado = la IA (bloque con
  `texto="IA"`), y un color propio por área (`ISO.teal`, `ISO.ambar`, `ISO.rosa`). Chips de 1 a 3 palabras
  en mayúsculas, sin encimarse (§6).
- **Subtítulos siempre**, debajo de la maqueta; en el resumen la leyenda ocupa ese espacio, así que el
  narrador ya no habla encima o los subtítulos se quitan en esa escena.
- Revisa cuadros con `npx remotion still`: cada capítulo en su momento de cambio y el resumen completo
  (nada cortado a los lados, nada encimado).

---

## 16. ESTILO CARICATURA 3D (corte transversal con Robly)

Un **estilo visual** que se elige en AdFlow (Estilo visual → Caricatura 3D) para cualquier formato que use
imágenes de escena (Episodio, Informativo con escenas reales): el formato decide qué se cuenta, este estilo
decide cómo se ve. Muestra **un problema cotidiano de un negocio explicado «por dentro»**, en un mundo 3D de juguete
(como una película animada o figuras de vinilo), con **Robly 3D** como personaje fijo que lo arregla. Lo
que engancha es el **corte transversal**: se abre lo que no se ve (el celular de la clínica, la bandeja
de correos, el archivador de facturas) y se ve el problema como una tubería atascada, una cola que se
desborda o papeles que se caen. Después llega Robly y todo fluye.

### 16-A. Guion

La estructura del formato se cuenta con estos momentos:

1. **Gancho (3–4 s, `momento: "gancho"`):** la escena del negocio con el problema visible y una pregunta
   de dolor como título («¿PIERDES PACIENTES?» / «POR WHATSAPP SIN RESPONDER»).
2. **Por dentro (`momento: "problema"`):** el corte transversal muestra por qué pasa (los mensajes se
   atascan, los pedidos se pierden) y qué cuesta (el cliente se va con otro). Una o dos escenas.
3. **Robly lo arregla (`momento: "solucion"`):** Robly 3D dentro del mismo corte ordena el flujo; todo se
   pone verde. Si hay pasos, van numerados en el título («1 · RESPONDE», «2 · AGENDA»).
4. **Cierre:** la invitación de §5, unida al tema del video + escena final estándar.

Cada escena lleva en `texto_pantalla` su **título** (1 a 4 palabras, mayúsculas) y su **subtítulo**
(corto, mayúsculas), y en `cambios` las palabras clave que se pintan de color en los subtítulos (2 o 3
por escena: el dolor en rojo o amarillo, la solución en cian).

**Imágenes:** todas las escenas son `real_imagen` (y como máximo 2 `real_clip` de 4 s, sin diálogo, para
que algo se mueva dentro del corte: los mensajes fluyen, Robly reacciona). El prompt de cada imagen nombra
a **Robly** cuando aparece (AdFlow le pasa a Codex la ficha de Robly 3D), describe el corte transversal
y termina SIEMPRE con este bloque de estilo, igual en todas:

> Style: cute stylized 3D toy diorama like an animated movie / premium vinyl toys: rounded chunky shapes,
> smooth matte plastic, soft bright studio lighting, pastel but saturated colors (mint green wall, warm
> wood, terracotta), soft shadows, tilt-shift miniature feel. Vertical 9:16 composition. Keep the TOP 22%
> of the frame as a calm, plain mint-green wall with nothing important (titles will be added later) and
> the main action in the middle. Absolutely no text, no letters, no numbers, no logos anywhere in the
> image (except the «R» on Robly's chest if Robly appears).

Si la escena tiene un globo, una nube de pensamiento o una pantalla, el prompt la pide grande, vacía y en
un lugar claro, y el guion dice con qué se rellena (`rellenos`, §1-E).

Las personas del negocio son caricaturas de juguete (ojos grandes, ropa simple) y se repiten entre
escenas como referencia (`referencias`) para que sean las mismas. Sin «Recreación»: se ve que es dibujo.

### 16-B. Montaje

- Cada escena: la imagen con `Still` (cámara que se acerca a lo que se explica, del detalle al todo o al
  revés) y encima `<CabeceraCaricatura titulo sub />` (de `src/estilos/caricatura.tsx`).
- Los rellenos del guion (§1-E): cada globo, nube de pensamiento, pantalla u hoja de la imagen se llena
  con su pieza 2D (redondeada, borde suave, colores del estilo), en la palabra que la nombra. Además, al
  menos un chip, ícono, flecha o contador que explica lo que pasa en el corte transversal.
- Transiciones (§1-E): `<EntraConEmpuje>` (empuje con destello) solo en los giros: la entrada al corte
  transversal, la llegada de Robly y el resultado. Los demás cortes se unen con un objeto: la cámara
  entra en el corte o en la pantalla, la pieza que Robly mueve pasa a la escena siguiente, la puerta del
  corte se abre o se cierra como máscara. Nunca un fundido cruzado entre dos imágenes.
- Subtítulos de `voz.tsx` debajo de la acción, con las palabras clave del guion registradas en
  `PALABRAS_CLAVE` (palabra sin tildes en minúsculas → color: rojo `#ff6b6b` o amarillo `#ffd43b` para
  el problema, cian `#5ee7ff` para la solución).
- En la escena del problema, un temblor leve de cámara; en la de Robly, movimiento suave y limpio.
- Sin logo intermedio: la marca cierra con la escena final estándar después de la invitación.

---

## 17. ESTILO ILUSTRADO (cuento pintado con una protagonista)

Un **estilo visual** que se elige en AdFlow (Estilo visual → Ilustrado) para cualquier formato sin plantilla
propia: el formato decide qué se cuenta, este estilo decide cómo se ve. Trae sus propias imágenes y clips,
así que también sirve en los formatos «Solo 2D». Es una **ilustración pintada de cuento** (como un libro
infantil premium o un corto animado pintado a mano) con **una protagonista fija** —la persona del negocio:
la doctora, la dueña de la panadería, el profesor— que se repite y se mueve en cada escena. Lo que engancha:

- **La misma protagonista en todo el video**, con cara y ropa reconocibles: el espectador sigue a alguien.
- **Saltos de escala de cámara:** de una multitud a una sola persona, o de un objeto (el celular, el
  plato, el archivador) a su interior en macro, donde se ve el problema.
- **El dato vive dentro de la escena** («7 de 10 no vuelven» aparece contando sobre la calle llena de
  pacientes que se van), no en una tarjeta aparte.
- **La palabra clave en una caja de selección** en los subtítulos (como texto seleccionado en un editor).
- **Cierre para compartir:** «Envíaselo a ese colega que contesta WhatsApp a medianoche», con dos
  celulares que muestran el mismo video.

### 17-A. Guion

La estructura del formato se cuenta con estos momentos:

1. **Gancho (3–4 s, `momento: "gancho"`):** la protagonista en su negocio con el problema a la vista y
   una pregunta de dolor dicha por el narrador («¿Tu clínica contesta WhatsApp a medianoche?»). La cámara
   termina metiéndose en el objeto donde está el problema.
2. **Por dentro (`momento: "problema"`):** el salto de escala: el interior en macro (los mensajes
   atascados dentro del celular) y, si hace falta, el costo con la multitud (los pacientes que se van, con
   el dato dentro de la escena). Una o dos escenas.
3. **La solución (`momento: "solucion"`):** la protagonista aliviada con la pieza de IA funcionando (Robly
   pintado en el mismo estilo, si aparece; lo que entra se convierte en citas, pedidos o respuestas).
4. **Compartir (`momento: "comparte"`):** «Envíaselo a ese/esa … que …», nombrando a alguien concreto que
   tiene el mismo problema (el colega, la amiga que tiene una tienda). Sin imagen nueva: usa dos cuadros
   del video.
5. **Cierre:** la línea de cierre del playbook + escena final estándar.

En `cambios` va **la palabra clave de cada escena** (una, como mucho dos): se dibuja en caja de selección
cuando el narrador la dice. El dato de la escena del problema va en `texto_pantalla` (número + texto corto:
«7 | de 10 no vuelven»), y tiene que ser un dato real o uno que el guion presenta como ejemplo.

**Imágenes:** todas las escenas son `real_imagen` salvo la de compartir; de 2 a 4 de ellas son `real_clip`
de 4 s, sin diálogo, para que la protagonista se mueva (parpadea, se lleva la mano a la cabeza, ríe, las
burbujas flotan). La **primera** escena donde aparece la protagonista la describe completa (edad, cara,
pelo, ropa con un detalle fijo como un pin) y todas las siguientes la llevan en `referencias`, para que sea
siempre la misma persona. Si aparece Robly, el prompt dice que es el robot de la referencia pintado en el
mismo estilo. El prompt de cada imagen termina SIEMPRE con este bloque de estilo, igual en todas:

> Style: rich painterly digital illustration like a premium animated children's book or a hand-painted
> animated short: soft visible brush texture, warm cinematic lighting with gentle rim light, slightly
> stylized proportions (big expressive eyes, rounded features), not 3D plastic, not anime. Vertical 9:16
> composition. Keep the TOP 22% of the frame calm and simple (plain wall, sky or soft background, nothing
> important: captions and a logo go there). Absolutely no text, no letters, no numbers, no logos anywhere
> in the image (except the «R» on Robly's chest if Robly appears).

Sin «Recreación»: se ve que es dibujo. Los clips siguen §3; su movimiento es pequeño y vivo (un gesto, las
burbujas que suben), nunca un cambio de cara ni de ropa.

### 17-B. Montaje

Piezas de `src/estilos/ilustrado.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):

- Cada escena: la imagen con `Still` (o el clip con `OffthreadVideo`) y `<VeloSuperior />` encima, para
  que subtítulos y logo se lean sobre las paredes claras. `<MarcaEsquina />` fija arriba a la derecha en
  todo el video menos la escena final.
- **Salto de escala:** la escena que se mete en un punto termina con `Still` acercándose a ese punto (el
  celular, la puerta), y la siguiente entra con `<SaltoEscala>…</SaltoEscala>`. De la multitud a una
  persona es al revés: la escena empieza muy cerca de la protagonista y se abre a toda la calle.
- `<Motas />` en las escenas cálidas o mágicas (color verde suave para las burbujas, cálido para la
  solución); nunca en la del dato.
- El dato con `<DatoEnEscena numero texto />`, en la zona tranquila de la imagen.
- La escena de compartir con `<CierreComparte cuadros={['escenas/<gancho>', 'escenas/<solucion>']} />`.
- Subtítulos de `voz.tsx` **arriba** (`top={190}`, debajo del logo), con las palabras clave del guion en
  `CAJAS_CLAVE` (palabra sin tildes en minúsculas).
- Cortes con `SaltoEscala` o con un objeto que une las escenas (§1-E); sin logo intermedio ni puente al logo: la marca cierra con la escena
  final estándar.

---

## 18. ESTILO MINIMALISTA (un punto de luz sobre negro)

Un **estilo visual** que se elige en AdFlow (Estilo visual → Minimalista) para cualquier formato sin plantilla
propia. Sin imágenes ni clips: fondo negro, **un punto blanco con halo** y líneas finas. La idea se entiende
porque no hay nada más en pantalla. Sirve para conceptos (cómo fluye un mensaje, qué hace la IA) y para
números (la curva que se dibuja sola).

### 18-A. Guion

- Todas las escenas, salvo la escena final, son `2d_minimal`. El punto es el hilo del video: baja, se
  divide en nodos, los conecta, dibuja la curva, y pasa de una escena a la siguiente.
- En `texto_pantalla` solo lo que se ve escrito: nombres de nodos en minúsculas («mensaje», «IA», «cita»),
  un número grande, el título chico de la gráfica. Nada de frases largas: lo dice la voz.
- Si el tema tiene números, una escena es la **curva**: `datos` (de 4 a 8 valores) y `etiquetas` en
  `texto_pantalla`, con el resultado al final («+300 %»). Datos reales o presentados como ejemplo.

### 18-B. Montaje

Piezas de `src/estilos/minimal.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):
`<FondoNegro />` en todas las escenas; `<Escalones />` (el punto baja una escalera de líneas);
`<Flujo nodos={[{x, y, nombre}]} />` (los nodos aparecen y se conectan en orden); `<Curva datos etiquetas
titulo resultado />` (el punto dibuja la gráfica y el número sube). Todo blanco sobre negro; el único color
es el verde del resultado. Cada movimiento cae en la palabra de la voz que lo nombra. Sin logo intermedio.

---

## 19. ESTILO PALITOS (caricatura de monitos)

Un **estilo visual** para cualquier formato sin plantilla propia. Sin imágenes ni clips: **personas de
caricatura con forma humana** (brazos y piernas gruesos color piel con contorno fino, manos redondas,
zapatos, camiseta sin mangas del color de cada personaje y la cara de tres cuartos), en decorados simples (una tienda, una cocina, la
calle) con objetos que se reconocen. Es humor de situación: la historia la cuentan el **cuerpo**, la **cara**
y lo que cambia en los **objetos**.

### 19-A. Guion

- Todas las escenas, salvo la escena final, son `2d_palitos`. Cada personaje es un monito con un color
  fijo (el cliente azul, la dueña verde…), siempre el mismo.
- Cada momento se cuenta como una cadena: **detonante → reacción del cuerpo → acción con un objeto →
  consecuencia visible → nueva reacción**. Sin subtítulos se tiene que entender quién hace qué y quién
  cambia por eso. El giro de la historia es un cambio de pose y de cara a la vez (espera → se desespera →
  celebra).
- Una **pose fija por idea**: `parado`, `desesperado` (manos en la cabeza), `piensa` (mano al mentón),
  `celebra` (brazos arriba), `senala` (señala un objeto exacto), `encoge` (no sabe), `sentado`, `escribe`
  (en la laptop), `celular`. Caras: `normal`, `feliz`, `triste`, `llora`, `sorpresa`, `enojado`. Señales
  sobre la cabeza: `sudor`, `exclama`, `pregunta`, `idea`, `zzz`, `enojo`. En `cambios`, qué pose, cara y
  señal pone cada uno y en qué palabra; nada se mueve sin motivo.
- Los objetos que importan son de la lista (`celular`, `laptop`, `reloj`, `caja`, `billete`, `mesa`,
  `silla`, `mostrador`, `puerta`, `calendario`, `taza`) y **cambian**: el celular se llena de mensajes o
  muestra el check, el reloj avanza, la caja llega.
- En `texto_pantalla`: el **título** de la escena si lo hay (corto, con la palabra clave aparte: «Sin
  respuesta = **cliente perdido**»), lo que dicen los globos o la pantalla del celular (corto) y la hora
  que avanza si el tiempo importa («19:00 → 19:45»).
- **Acciones que se repiten** (`cavar`, `caminar`, `martillar`, `teclear`) para el esfuerzo que se ve: en
  `cambios`, cuándo empieza y cuándo para cada una. Gorro si ayuda a distinguir (`gorra`, `casco`).
- Para **comparar dos caminos** (a mano contra con IA, cambiar de lugar contra insistir), la escena es una
  **pantalla dividida**: cada lado con su personaje, su rótulo y su número que avanza a la par («CAMBIA DE
  LUGAR 10 m» / «MISMO LUGAR 100 m»). Si algo se acumula o se profundiza, la cámara acompaña con una
  regla al costado. La historia termina con una **revelación** que paga la espera (el agua que sale, el
  check, la venta), en el lado que gana.
- En `guion.md`, el decorado de cada escena: fondo (`cielo`, `interior`, `papel` o `noche` con el suelo en
  corte) y dónde va cada objeto.

### 19-B. Montaje

Piezas de `src/estilos/palitos.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):
`<Escenario tipo />` (`cielo` con nubes y suelo, `interior` con pared, zócalo y piso, o `papel` blanco
cuadriculado); dentro de un `<svg width={720} height={1280}>` los `<Objeto tipo x y escala />` y los
`<Monito x y color pose cara marca guion apunta />` (por defecto con forma humana; `figura="palito"` solo
si se pide el monito clásico de palitos finos), con los cambios del guion en `guion={[{ desde, pose,
cara, marca }]}` (entre poses el cuerpo pasa solo, sin saltos) y `<Flecha x1 y1 x2 y2 desde />`, que cae
justo en el objeto en la palabra que lo nombra. Fuera del svg: `<Titulo texto clave desde />` arriba,
`<Hora de a desde hasta x y />` y `<Burbuja x y texto desde />` para los globos. Lo que está detrás de un
mueble va antes en el svg (el mostrador tapa las piernas de quien atiende). Las pantallas muestran algo
(`pantalla` del celular o la laptop, §1-E). `saltito(frame, desde)` para el salto de alegría.

Para el esfuerzo y la comparación: `accion` en el Monito (o en su `guion`), con `gorro`, `colorGorro` y
`mira` (hacia dónde trabaja); `<Particulas cada={CICLO.cavar} />` en cada palada o martillazo;
`<Mitad lado="izq">` y `<Mitad lado="der">` para la pantalla dividida (cada mitad con su `Escenario` y su
svg, armados en 720 de ancho: se ve la franja central); `<Hoyo />` en corte, `<Regla />` y la cámara que baja
(`` <g transform={`translate(0 ${-camara})`}> `` en el svg y `camara` en `Escenario tipo="noche"`);
`<Contador etiqueta de a />` (o `valor`) arriba de cada lado; `<Revelacion />` para el final, con el
personaje montado encima. Cortes que unen con un objeto o en la acción (§1-E); sin logo intermedio.

---

## 20. ESTILO DESARME 3D (el objeto se abre en capas)

Un **estilo visual** para cualquier formato sin plantilla propia. Sin imágenes ni clips: un objeto en 3D se
**abre en capas en diagonal** y una línea con su nombre sale de cada capa. Sirve para un producto (un
celular, un empaque) y para mostrar el «por dentro» de un servicio (WhatsApp → IA → agenda → datos).

### 20-A. Guion

- La escena central es `2d_desarme`: de 3 a 6 capas, adelante lo que ve el cliente y atrás lo que lo
  sostiene. En `texto_pantalla`, los nombres de las capas en ese orden (1 o 2 palabras cada uno).
- La voz nombra las capas en orden mientras se abren; en `cambios`, qué capa se nombra en cada palabra.
- Las demás escenas son 2D con las piezas de siempre (§7-C): el gancho antes, la solución después.

### 20-B. Montaje

`<Desarme3D capas={[{ nombre, color, opaco?, grosor?, chips?, metal? }]} />` de `src/estilos/desarme.tsx`:
colores de la marca o del producto; `opaco` bajo para un vidrio; `chips` solo en una placa. La escena dura
lo que la voz que nombra las capas. Revisa con stills que se lean todos los nombres. Sin logo intermedio.

---

## 21. ESTILO MAPA 3D (la ruta real sobre la ciudad)

Un **estilo visual** para cualquier formato sin plantilla propia. Sin imágenes ni clips: la **ciudad real en
3D** (los edificios de OpenStreetMap, en blanco) y una **ruta de luz** entre dos lugares reales, con el pin
de salida azul y el de llegada rojo. Sirve para «cómo llegar», zona de reparto, cobertura o un recorrido.

### 21-A. Guion

- La escena central es `2d_mapa`. En `texto_pantalla`: el **origen** y el **destino** tal como se buscan en
  un mapa, con la ciudad («Plaza Mayor, Lima», «Parque Kennedy, Miraflores, Lima»), y el título corto que se
  ve arriba.
- Solo lugares que existen. La dirección de un negocio, solo si es pública. **La distancia no se inventa**:
  la calcula el mapa y la pieza la muestra.
- Las demás escenas son 2D con las piezas de siempre.

### 21-B. Montaje

1. Antes de armar las escenas: `node src/estilos/mapa-datos.mjs "<origen>" "<destino>"`. Ubica los lugares,
   traza la ruta en auto y baja los edificios de la zona en `public/mapa.json` (necesita internet; si un
   servidor no responde, reintenta solo; si no encuentra un lugar, escríbelo con la ciudad).
2. La escena `2d_mapa` es `<Mapa3D titulo="…" dura={…} />` de `src/estilos/mapa.tsx`: la ruta se dibuja
   mientras la voz la nombra (`dura`, en cuadros) y en el resto de la escena la cámara sube y la muestra
   entera. Revisa con stills el inicio y el final. Datos © OpenStreetMap. Sin logo intermedio.

---

## 22. ESTILO 3D REALISTA (explicativo en CGI)

Un **estilo visual** para cualquier formato sin plantilla propia. Trae sus propias imágenes y clips: una
**animación 3D realista** como las médicas o de ingeniería —el interior de algo en corte o macro, luz de
estudio, superficies brillantes— con **rótulos finos** (punto, línea y nombre) en cada parte.

### 22-A. Guion

- Escenas `real_imagen`; de 2 a 4 son `real_clip` de 4 s, sin diálogo, para que lo de adentro se mueva
  (las bacterias avanzan, el engranaje gira, el mensaje viaja por el cable). Sin personas reconocibles.
- En `texto_pantalla`, las partes que se nombran (1 a 3 palabras, como mucho 3 por escena); en `cambios`,
  en qué palabra aparece cada rótulo.
- El prompt de cada imagen describe el objeto en corte o macro y termina SIEMPRE con este bloque:

> Style: hyper-detailed 3D educational animation still, cinematic CGI render: cross-section or macro view,
> soft studio lighting, shallow depth of field, glossy surfaces with subsurface scattering, clean light
> gradient background, like a premium medical or engineering 3D explainer. Vertical 9:16, the subject
> centered, top 20% of the frame plain background. No text, no labels, no letters, no logos.

### 22-B. Montaje

Cada imagen con `Still` (o el clip con `OffthreadVideo`) a pantalla completa y encima los
`<Rotulo texto x y lado desde />` de `src/estilos/realista.tsx`, cada uno en la palabra que lo nombra y
dentro de la zona segura (el texto no se sale del cuadro: `lado={-1}` lo pone a la izquierda del punto).
Cortes con acercamiento o con un objeto que une las escenas (§1-E); sin logo intermedio.

---

## 24. ESTILO MASCOTA (Robly chibi presenta)

Un **estilo visual** para cualquier formato sin plantilla propia. Sin imágenes ni clips nuevos: **Robly en
versión chibi** (cabeza grande, ojos brillantes, mejillas, borde blanco de sticker) presenta sobre un
**escritorio oscuro** con lámpara cálida que no cambia en todo el video. Sus poses y el fondo ya vienen en
`src/estilos/mascota/`; no se generan.

### 24-A. Guion

- Todas las escenas, salvo la escena final, son `2d_mascota`. Robly le habla al público: en `cambios`, su
  pose en cada frase (`cruzado` para el gancho o el problema, `pulgar` para lo bueno, `senala` para
  presentar algo, `saluda` para abrir o cerrar).
- Cada escena tiene un **título en dos niveles**: palabra chica en minúsculas («número», «falta», «tú»)
  y palabra grande en mayúsculas con su color («TRES», «LA UNO», «ELIGES»). Un color por idea, y se repite
  en sus etiquetas.
- Los objetos van en `texto_pantalla`, cortos: etiquetas neón (1 a 3 palabras: «RESPONDE EN 30 s»),
  mensajes del celular, el nombre de la tarjeta de producto y lo que muestra.

### 24-B. Montaje

Piezas de `src/estilos/mascota.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):
`<FondoEscritorio />` en todas las escenas; `<RoblyChibi pose x y />` (salta al cambiar de pose y
respira; un poco a un lado cuando hay un objeto al otro); `<TituloDoble chico grande color />` arriba;
`<Pastilla texto color x y desde />`; `<CelularChat mensajes color />`; `<TarjetaProducto nombre color>`
a pantalla completa para presentar una herramienta o un resultado; `<CajasMisterio />` para un ranking.
Cada objeto entra en la palabra que lo nombra. Subtítulos de `voz.tsx` abajo, chicos (`top={1060}`).
Cortes que unen con un objeto o en la acción (§1-E); sin logo intermedio.

---

## 25. ESTILO PIXEL (videojuego de 8 bits)

Un **estilo visual** para cualquier formato sin plantilla propia. Sin imágenes ni clips: un **videojuego
retro de 8 bits**, todo en bloques, colores planos y movimiento a saltos. El negocio es un nivel que se
juega: el problema es el obstáculo, cada logro suma puntos.

### 25-A. Guion

- Todas las escenas, salvo la escena final, son `2d_pixel`. El protagonista es un personaje en pixel art
  con un color de ropa fijo, siempre el mismo.
- El video avanza por niveles: el gancho es el «game over» o la vida que se pierde (el cliente que no
  responde), y la solución gana monedas, puntos y vidas. Cada capítulo puede abrir con su pantalla
  «NIVEL 2: …».
- En `cambios`, qué pasa en cada palabra: camina, salta, cara `feliz` o `triste`, la moneda que suma,
  la barra que se llena, los puntos que suben.
- En `texto_pantalla`, solo lo que se lee: el título del nivel, la caja de diálogo (corta, como mucho
  8 palabras), lo que suma cada moneda («+1 cita»), la etiqueta de la barra.

### 25-B. Montaje

Piezas de `src/estilos/pixel.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):
`<FondoPixel hora />` (cielo en franjas de día, atardecer o noche y suelo de bloques); `<Personaje x y
color cara camina salto />`; `<Sprite filas paleta x y px />` para cualquier objeto en pixel art, con
`SPRITES` (corazón, moneda, estrella, celular, reloj, check, sobre) listos; `<HUD puntos vidas nivel />`
arriba; `<Moneda x y desde texto />`; `<Barra x y valor etiqueta desde />`; `<Dialogo texto desde quien />`;
`<Nivel titulo texto />` a pantalla completa; `<Scanlines />` encima de todo. Todo se mueve a saltos con
`paso(frame)`; nada se desliza suave. Subtítulos de `voz.tsx` abajo, fuera de la caja de diálogo. Cortes
con la pantalla de Nivel o en la acción (§1-E); sin logo intermedio.

---

## 26. ESTILO PIZARRA (la clase escrita con tiza)

Un **estilo visual** para cualquier formato sin plantilla propia. Sin imágenes ni clips: una **pizarra
verde** donde todo se dibuja y se escribe a tiza mientras la voz explica. Sirve para conceptos y pasos:
se entiende como una clase bien dada.

### 26-A. Guion

- Todas las escenas, salvo la escena final, son `2d_pizarra`. La primera escribe el título de la clase
  («Citas 101», «WhatsApp con IA 101»).
- Cada escena dibuja una idea simple a tiza (monigotes, el celular, la caja, una flecha) y escribe lo
  importante. En `cambios`, qué se dibuja, se escribe o se encierra en cada palabra.
- En `texto_pantalla`, lo que se escribe: palabras sueltas o frases de 2 a 5 palabras, el número grande.
  Lo largo lo dice la voz.
- Tiza blanca para todo y **un solo color** (amarillo, rosa o celeste) para lo importante: el número, la
  palabra clave, la flecha que lleva a la solución.

### 26-B. Montaje

Piezas de `src/estilos/pizarra.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):
`<FondoPizarra>` en todas las escenas y, dentro (son elementos de su svg de 720×1280), `<TituloClase
texto sub />`, `<Tiza x y texto desde tam color />` (se escribe sola), `<Trazo d desde />` para cualquier
dibujo, `<Flecha x1 y1 x2 y2 desde />`, `<Circulo x y rx desde />` para encerrar, `<Monigote x y desde />`;
`anchoTiza(texto, tam)` para centrar o encerrar un texto. Nada aparece de golpe: todo se traza en la
palabra que lo nombra. El corte entre escenas es `<Borrado desde />` o en la acción (§1-E); sin logo
intermedio. Subtítulos de `voz.tsx` abajo.

---

## 27. ESTILO CÓMIC (viñetas, globos y onomatopeyas)

Un **estilo visual** para cualquier formato que use imágenes de escena. La historia se cuenta como un
**cómic pop**: tinta negra gruesa, colores primarios planos, trama de puntos y ángulos dramáticos. Las
imágenes son viñetas sin texto; los globos, las cartelas y las onomatopeyas los pone el montaje.

### 27-A. Guion

- Escenas `real_imagen` (cada imagen, una viñeta) y la escena final; sin `real_clip` ni logo intermedio.
  Las personas del negocio son personajes de cómic que se repiten entre escenas (`referencias`).
- Un ángulo de cómic por viñeta, que cambie entre escenas: contrapicado para el problema, primer plano
  para la reacción, plano general para la solución.
- En `texto_pantalla`, lo que se lee: la **cartela** del narrador («MIENTRAS TANTO, EN LA PANADERÍA…»,
  como mucho 6 palabras), cada **globo** (como mucho 6 palabras, y quién lo dice; `pensamiento` para lo
  que piensa, `grito` para el susto) y la **onomatopeya** del giro («¡DING!», «¡ZAS!», «¡PUM!»). En
  `cambios`, en qué palabra entra cada uno.

**Imágenes:** el prompt de cada imagen describe la viñeta (quién, qué hace, el ángulo) y termina SIEMPRE con
este bloque de estilo, igual en todas:

> Style: classic pop-art comic book panel: bold black ink outlines of varying weight, flat saturated
> colors (primary red, yellow, cyan, with deep blue shadows), Ben-Day halftone dot shading, dramatic
> camera angle, speed lines only where something moves, expressive cartoon faces. Vertical 9:16
> composition with the main action in the middle and the TOP 25% of the frame calm (a plain halftone
> background) because balloons and captions are added later. Absolutely no text, no letters, no numbers,
> no speech balloons and no logos anywhere in the image.

Si en la viñeta hay una pantalla o una hoja, el prompt la pide grande y vacía, y el guion dice con qué se
rellena (`rellenos`, §1-E). Sin «Recreación»: se ve que es dibujo.

### 27-B. Montaje

Piezas de `src/estilos/comic.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):
`<Papel />` de fondo; la imagen en una `<Vineta src x y w h desde giro />` (sin medidas ocupa la página;
dos o tres por página para el antes y el después o una secuencia), que entra de golpe con un temblor;
`<Globo texto x y cola tipo desde />` con la cola hacia la boca de quien habla; `<Cartela texto desde />`
arriba; `<Onomatopeya texto x y desde />` en el giro; `<Trama />` para sombrear una zona. Ningún globo
vacío. Cortes: la viñeta siguiente cae sobre la página o la cámara entra en una viñeta (§1-E), nunca un
fundido cruzado; sin logo intermedio. Subtítulos de `voz.tsx` abajo, fuera de los globos.

---

## 28. ESTILO AFICHE (ilustración plana y títulos enormes)

Un **estilo visual** para cualquier formato que use imágenes de escena. Cada escena es un **afiche**:
ilustración plana con cuatro colores, formas grandes y grano de imprenta, y un título enorme en bloques de
color. Se ve diseñado y limpio; sirve para mensajes claros y datos.

### 28-A. Guion

- Escenas `real_imagen` (ilustración plana) y la escena final; sin `real_clip` ni logo intermedio. Las
  personas del negocio se repiten entre escenas (`referencias`).
- Cada escena tiene un **título** de afiche en `texto_pantalla`: 1 a 3 palabras por línea, como mucho 2
  líneas («¿PIERDES / PEDIDOS?», «RESPONDE / EN 10 S»). Si hay un número, el **dato** (número y 1 a 2
  palabras) y las **etiquetas** que nombran algo de la imagen (1 a 3 palabras). En `cambios`, en qué
  palabra entra cada uno.

**Imágenes:** el prompt de cada imagen describe la escena con formas simples y termina SIEMPRE con este
bloque de estilo, igual en todas:

> Style: flat vector poster illustration like a contemporary editorial or mid-century travel poster:
> large simple geometric shapes, no outlines, a limited palette of 4 colors plus off-white (deep teal,
> coral, mustard yellow and navy on cream), subtle risograph grain texture, strong clean silhouettes,
> generous negative space. Vertical 9:16 composition with the TOP 30% of the frame as a plain flat color
> area with nothing in it, because a big title is added later. Absolutely no text, no letters, no numbers
> and no logos anywhere in the image.

Si hay una pantalla o un letrero, el prompt lo pide liso y vacío, y el guion dice con qué se rellena
(`rellenos`, §1-E). Sin «Recreación».

### 28-B. Montaje

Piezas de `src/estilos/afiche.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):
la imagen con `<Lamina src />` (empuje lento y recto); `<TituloAfiche lineas desde fondo />` en la zona lisa
de arriba; `<Dato numero texto x y desde />` y `<Etiqueta texto x y desde />` en la palabra que los nombra;
`<Forma tipo x y tam color desde />` para un adorno geométrico; `<Grano />` encima de todo. Solo los colores
de `AFICHE`, sin contornos ni sombras, movimientos rectos con frenado suave y sin rebotes. El corte es
`<Bloque />`: un color plano barre la pantalla al final de una escena y se va (`salir`) al inicio de la
siguiente; o en la acción (§1-E), nunca un fundido cruzado. Sin logo intermedio. Subtítulos de `voz.tsx`
abajo.

---

## 29. ESTILO CARICATURA 2D (sketch de comedia en dibujo animado)

Un **estilo visual** para cualquier formato que use imágenes de escena. La historia se cuenta como un
**sketch de comedia corto** en dibujo animado plano: personajes de cara blanca con ojos grandes, ropa de
color y manos negras, sobre fondos detallados y luminosos. Las imágenes y los clips de IA ponen a los
personajes y su movimiento; los globos, las marcas y el golpe del remate los pone el montaje.

### 29-A. Guion

- **Dos personajes fijos**: la persona del negocio y su cliente (o un compañero). Descritos completos en
  la primera escena donde aparecen (pelo, ropa y colores) y luego en `referencias`, para que sean siempre
  los mismos.
- **Un chiste en tres tiempos**:
  1. **La situación**: alguien pide algo normal («¿A qué hora contestan el WhatsApp?»).
  2. **El giro**: la respuesta absurda que deja ver el problema del negocio («Los martes.»).
  3. **El remate**: el primer plano de la cara de susto de quien escucha, con estallido de fondo.
  Después, la solución en una o dos escenas (la misma situación, ahora resuelta), y la escena final.
- Escenas `real_imagen` y de 2 a 4 `real_clip` de 4 s sin diálogo, para que los personajes se muevan:
  caminan, gesticulan, se acercan, se agarran la cabeza. El remate es una `real_imagen` (el temblor lo
  pone el montaje). Sin logo intermedio.
- En `texto_pantalla`, cada **línea de diálogo** (como mucho 7 palabras, y quién la dice), el **grito**
  del remate (como mucho 3 palabras: «¡¿LOS MARTES?!») y las **marcas** (sudor, «!», «?», vapor). En
  `cambios`, en qué palabra entra cada globo. La voz en off, si la hay, solo presenta y cierra; el chiste
  lo cuentan los globos.

**Imágenes:** el prompt de cada imagen describe la escena (quién, dónde, qué hace, qué cara pone) y
termina SIEMPRE con este bloque de estilo, igual en todas:

> Style: flat 2D cartoon like a modern animated comedy short for social media: characters with plain round
> white faces (no skin tone on the face, pure white), big round white eyes with small black pupils, simple
> thick eyebrows and a small expressive mouth, slightly oversized heads, thin clean black outlines, simple
> bodies with bold flat-colored clothes and black hands; the background is detailed and bright, clean
> vector illustration with soft flat shading, light perspective and many small objects, like a cartoon
> set. Vertical 9:16 composition with the TOP 20% of the frame calm (wall or sky) because subtitles go
> there later. Absolutely no text, no letters, no numbers and no logos anywhere in the image.

El remate pide: «Extreme close-up reaction shot of [personaje], from the chest up, facing the camera,
totally shocked: huge bulging round eyes with tiny pupils and thin red veins, mouth wide open in a scream,
both hands at the sides of the face. Behind the character, an explosive cartoon burst background: jagged orange and
yellow rays, with white comic smoke puffs around the head.» Las imágenes no llevan globos; si hay una
pizarra, pantalla o letrero, el prompt la pide vacía y el guion dice con qué se rellena (`rellenos`, §1-E).
Los clips de IA describen solo el movimiento (§3), sin cambiar el dibujo. Sin «Recreación»: se ve que es
dibujo.

### 29-B. Montaje

Piezas de `src/estilos/caricatura2d.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada
render): cada imagen o clip con `<Plano src video? />` (empuje lento y leve vaivén de cámara de mano);
cada línea con `<Dice texto x y cola desde />` encima de la cabeza de quien habla, con la cola hacia su
boca, sin tapar caras ni el relleno de la pizarra; `<Marca tipo x y desde />` junto a la cabeza (sudor
cuando algo incomoda, «?» cuando no entiende, «!» cuando se da cuenta); el remate con
`<Reaccion src desde />` (destello, zoom de golpe y temblor), `<Dice … grito />` arriba y dos
`<Marca tipo="vapor" />` a los lados de la cabeza. Como mucho dos globos a la vez. Cortes en la acción o
con el golpe de `Reaccion`, nunca un fundido cruzado; sin logo intermedio. Subtítulos de `voz.tsx` arriba
solo para la voz en off.

---

## 30. ESTILO TINTA (la calle a tinta, de la tarde a la noche)

Un **estilo visual** que no usa imágenes: todo se dibuja en el montaje con una línea de tinta fina y
apenas temblorosa sobre papel cálido. La calle del negocio se ve **de frente**, como un plano de
fachadas lleno de detalle (toldos, vitrinas, letreros, macetas), con figuras **sin cara** que caminan de
verdad (el pie apoyado no patina) y el **paso del tiempo** como hilo: con la noche, el dibujo se invierte
(tinta clara sobre papel índigo) y la luz sale de las ventanas y los faroles. El trazo, la caminata y la
paleta vienen de *line-art-animation* (JDhruv14, licencia MIT).

### 30-A. Guion

- Todas las escenas, salvo la final, son `2d_tinta`; sin `real_imagen`, `real_clip`, prompts de imagen
  ni logo intermedio.
- **Una sola calle** para todo el video: de 2 a 4 locales con su letrero; el del negocio siempre igual y
  con su color de acento.
- **El tiempo cuenta la historia**: el problema pasa con luz de tarde y la noche llega con el giro. Los
  demás locales cierran (baja la persiana) o se apagan; el del negocio sigue encendido gracias a lo que
  ofrece («A las 9 p. m. todos cierran… tu WhatsApp sigue atendiendo»).
- Las **personas** son figuras sin cara: quién es cada una se dice por su ropa, su peinado (`pelo`,
  `moño`, `gorra`, `bombin`) o lo que lleva (`bolsa`, `maletin`). Caminan, se detienen frente a algo y
  miran. Nada de gestos de caricatura: aquí la vida está en caminar bien y en la luz.
- En `cambios`, qué pasa en cada palabra (alguien entra en cuadro, se enciende una ventana, baja una
  persiana, cae la noche); en `texto_pantalla`, la frase escrita a mano de cada escena (como mucho 7
  palabras).

### 30-B. Montaje

Piezas de `src/estilos/tinta.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):
`<Hoja tau>` es el lienzo (todo lo demás va dentro, como SVG) y `tiempo(frame, de, a, dur)` da el `tau`
de cada cuadro (0,68 tarde → 0,76 atardecer → 0,86 noche); `<Cielo />` primero; una `<Fachada />` por local
(`letrero`, `acento`, `luz` para que las ventanas se enciendan una a una, `cierra` para bajar la
persiana); `<Farol />`; `<Calle y />`; `<Caminante />` (`para` en el cuadro en que se detiene frente a
algo); `<Letra texto />` arriba, fuera de la Hoja, para la frase a mano. La cámara se acerca despacio al
local del negocio con un `transform` en un `g`. Uno o dos colores de acento en áreas chicas (toldos,
bufanda); todo lo demás es tinta y papel. Cortes en la acción, con la cámara que entra en una ventana o
con la noche que cae, nunca un fundido cruzado; sin logo intermedio. Subtítulos de `voz.tsx` abajo, sobre
la calle.

---

## 31. ESTILO TERMINAL (la consola: letras verdes sobre negro)

Un **estilo visual** que no usa imágenes: todo está hecho de caracteres verdes sobre negro, como una
consola. Le va bien a una marca de IA: muestra «tu negocio por dentro», con lo que el sistema hace mientras
nadie mira.

### 31-A. Guion

- Todas las escenas, salvo la final, son `2d_terminal`; sin `real_imagen`, `real_clip`, prompts de imagen
  ni logo intermedio.
- Cada escena es **un comando y lo que la consola responde**: el comando se escribe en minúsculas, como
  una orden corta y entendible (`robly --atender whatsapp`, `ventas --hoy`); la respuesta es una de estas:
  - una **figura hecha de caracteres**: un emoji o una palabra corta (🤖, 📱, 💬, «24/7»);
  - un **registro** de 2 a 5 líneas con hora y lo que pasó (`[ok] 23:14 cita agendada`); `[!]` para lo
    que espera, `[x]` para lo que se pierde;
  - una **barra de progreso** que se llena (`atendidos [██████····] 64%`).
- El problema sale en rojo o ámbar (`[x] 14 mensajes sin responder`) y la solución en verde. Las horas de
  madrugada en el registro cuentan solas que la atención sigue de noche.
- En `cambios`, en qué palabra se escribe cada comando, aparece cada figura o línea, o se llena la barra;
  en `texto_pantalla`, el comando y las líneas tal como se leen.

### 31-B. Montaje

Piezas de `src/estilos/terminal.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):
`<Pantalla>` de fondo (brillo de fósforo, líneas de barrido); `<Escribe texto />` para el comando, con
cursor; `<Ascii de />` para la figura (`de` = un emoji o una palabra; entra descifrándose);
`<Registro lineas />`; `<Barra etiqueta pct />`; `<Caja titulo />` para enmarcar un panel; `<Glitch />`
para los cortes. Solo `VERDE`, `AMBAR`, `ROJO` y `TENUE`. Cortes con `Glitch` o en la acción, nunca un
fundido cruzado; sin logo intermedio. Subtítulos de `voz.tsx` abajo, fuera del registro.

---

## 32. ESTILO PLANO (el plano técnico azul)

Un **estilo visual** que no usa imágenes: un plano técnico azul que se dibuja solo. Líneas blancas sobre
la cuadrícula, cotas con flechas, flujos entre las piezas, notas numeradas y el rótulo del plano en la
esquina. Sirve para explicar **cómo funciona** un servicio, pieza por pieza.

### 32-A. Guion

- Todas las escenas, salvo la final, son `2d_plano`; sin `real_imagen`, `real_clip`, prompts de imagen ni
  logo intermedio.
- El video es **un solo plano que crece**: cada escena agrega piezas (el celular del cliente, Robly, la
  agenda, la caja: cajas con su nombre en mayúsculas y un contorno simple), los **flujos** que las
  conectan (qué va de dónde a dónde), una **cota** con el dato que importa («24 h», «3 s», «S/ 0») y
  **notas numeradas** con lo que pasa en cada paso (como mucho 4 palabras: «1. Entra el mensaje»).
- El rótulo lleva el título del plano (2 o 3 palabras: «Atención 24/7»).
- En `cambios`, en qué palabra se traza cada pieza, flujo, cota o nota; en `texto_pantalla`, las
  etiquetas, las cotas, las notas y el título del rótulo.

### 32-B. Montaje

Piezas de `src/estilos/plano.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):
`<Lamina>` es el papel (todo lo demás va dentro, como SVG); `<Caja etiqueta />` y `<Trazo d />` para las
piezas; `<Flujo puntos />` para lo que va de una a otra; `<Cota texto />` para el dato; `<Nota n texto a />`
para cada paso; `<Lapiz />` para el eje donde nace el dibujo; `<Rotulo titulo sub />` (`sub` = el nombre de la marca) abajo a la derecha desde
la primera escena. Solo líneas blancas sobre el azul. El plano no se borra entre escenas: la cámara se
mueve por él o se acerca a la pieza nueva, nunca un fundido cruzado; sin logo intermedio. Subtítulos de
`voz.tsx` abajo, encima del rótulo.

---

## 33. ESTILO SILUETA (sombras chinescas al atardecer)

Un **estilo visual** que no usa imágenes: figuras negras recortadas contra un atardecer, como sombras
chinescas. Sin caras: todo se cuenta con la **pose**, el **contorno** y la **luz**. Sirve para historias
emotivas y pausadas (el dueño que cierra tarde, la vecina que llega cuando todos se fueron).

### 33-A. Guion

- Todas las escenas, salvo la final, son `2d_silueta`; sin `real_imagen`, `real_clip`, prompts de imagen
  ni logo intermedio.
- Un lugar simple (`campo`, `ciudad` o `mar`) con 1 o 2 objetos (`tienda` con su letrero, `arbol`,
  `farol`, `banca`, `cartel`). Las personas son figuras sin cara: quién es cada una se dice por el peinado
  o el sombrero (`pelo`, `moño`, `gorra`, `sombrero`) o por lo que lleva (`bolsa`, `maleta`).
- **La luz cuenta la historia**: el sol baja con el problema; la ventana o la puerta del negocio se
  enciende con la solución. El cielo puede pasar de `atardecer` a `noche` en el giro.
- Poses claras, una por momento: `camina`, `saluda`, `celebra`, `señala`, `cabizbajo`.
- En `cambios`, qué pasa en cada palabra (alguien entra, cambia de pose, se enciende la luz, cruzan las
  aves); en `texto_pantalla`, la frase de cada escena (como mucho 6 palabras).

### 33-B. Montaje

Piezas de `src/estilos/silueta.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):
`<Atardecer tono sol>` es el cielo (todo lo demás va dentro, como SVG; `sol` baja entre escenas);
`<Horizonte y tipo />`; `<Objeto tipo />` (la `tienda` con `luz` y `letrero`); `<Figura />` (con `a` y
`hasta` camina con el paso real; para cambiar de pose, una `Figura` por tramo); `<Aves />`; `<Frase />`
arriba, fuera del SVG; `<Destello />` al final. **Toda figura se recorta contra algo claro** (el sol, el
cielo o una puerta encendida), nunca negro sobre negro. Cortes en la acción o con el cielo que cambia de
tono, nunca un fundido cruzado; sin logo intermedio. Subtítulos de `voz.tsx` abajo, sobre el suelo negro.

---

## 34. ESTILO RECORTES (papel recortado en stop-motion)

Un **estilo visual** que no usa imágenes: piezas de papel recortado con borde blanco y sombra, sobre un
papel tapiz o un cartón, que se mueven **a saltos**, como una animación de stop-motion hecha a mano. Tono
cálido y casero, para negocios pequeños.

### 34-A. Guion

- Todas las escenas, salvo la final, son `2d_recortes`; sin `real_imagen`, `real_clip`, prompts de imagen
  ni logo intermedio.
- Un **muñeco de papel** (la persona del negocio o su cliente, siempre con la misma ropa) en un escenario
  (`tapiz`, `carton` o `cielo`, con piso de madera o sin él).
- Los objetos son **emojis recortados** que entran a saltos (📱 💬 ✅ ☕ 🪴 📦 🛵 💰): uno por idea, en la
  palabra que lo nombra.
- El título de la escena se arma con **letras de colores**, una por una (como mucho 5 palabras).
- En `cambios`, en qué palabra entra cada objeto, el muñeco camina, saluda o celebra, o se arma el
  título; en `texto_pantalla`, el título y qué emoji es cada objeto.

### 34-B. Montaje

Piezas de `src/estilos/recortes.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):
`<Escenario fondo piso>` de fondo; `<Muneco pose />` (con `a` y `hasta` camina); `<Recorte emoji />` para
cada objeto (o con hijos HTML/SVG; entra desde abajo, un lado o cayendo); `<Letras texto />` para el
título. **Todo lo que se mueve va a saltos** con `paso()` (una pose cada 2 cuadros): nada se desliza suave. Cortes con
un recorte grande que cruza la pantalla o en la acción, nunca un fundido cruzado; sin logo intermedio.
Subtítulos de `voz.tsx` abajo, sobre el piso.

---

## 35. ESTILO MANGUERA (dibujo animado de los años 30)

Un **estilo visual** que no usa imágenes: una película vieja en blanco y negro (grano, rayas, polvo,
parpadeo) donde los personajes tienen brazos y piernas de manguera, guantes blancos y ojos de pastel, y
todo baila al mismo compás. Tono alegre y travieso.

### 35-A. Guion

- Todas las escenas, salvo la final, son `2d_manguera`; sin `real_imagen`, `real_clip`, prompts de imagen
  ni logo intermedio.
- El protagonista es **Robly en versión años 30** (cabeza de caja con antena). Los demás personajes son
  propios, con sombrero o moño: **nunca personajes conocidos de esa época**, ni sus nombres.
- Los objetos **bailan** al compás (cada uno un emoji: 📱 ☎️ 💬 📦 ☕), uno por idea.
- Un **cartel de cine mudo** abre el video y marca los momentos clave (como mucho 6 palabras).
- En `cambios`, en qué palabra Robly baila, camina, saluda o se sorprende, y cuándo entra cada cartel u
  objeto; en `texto_pantalla`, el texto de cada cartel y qué emoji baila.

### 35-B. Montaje

Piezas de `src/estilos/manguera.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):
todo dentro de `<Pelicula>`; `<Escena fondo>` (`cuarto`, `telon` o `campo`) de fondo; `<Personaje />`
dentro de un `<svg>` del tamaño del video (`cabeza` robly, sombrero o moño; `pose` baila, camina, saluda,
sorpresa o parado; con `a` y `hasta` camina); `<Baila>` para los objetos, `<Golpe>` para la sorpresa,
`<Cartel>` para los carteles e `<Iris>` para cerrar. Todo al mismo `bpm` y a una pose cada 2 cuadros. Cortes con un
iris o un cartel, nunca un fundido cruzado; sin logo intermedio. Subtítulos de `voz.tsx` abajo, en blanco
con borde negro.

---

## 36. ESTILO LOW POLY (mundo 3D de juego de los 90)

Un **estilo visual** que no usa imágenes: un mundo 3D de polígonos planos a media resolución, con píxeles
duros, como un juego de los 90. Robly en bloques lo recorre y cada logro es un objeto que gira.

### 36-A. Guion

- Todas las escenas, salvo la final, son `2d_lowpoly`; sin `real_imagen`, `real_clip`, prompts de imagen
  ni logo intermedio.
- **Robly en bloques** camina por colinas, árboles y rocas hasta el **local del negocio** (con su letrero,
  como mucho 10 letras).
- Cada logro aparece como un **objeto que gira**: moneda, estrella, corazón o check.
- Tono de videojuego: misión, nivel, logro desbloqueado; un **título cromado** por escena (como mucho 4
  palabras).
- En `cambios`, por dónde camina Robly, en qué palabra saluda o salta y cuándo aparece cada objeto; en
  `texto_pantalla`, el título y el letrero.

### 36-B. Montaje

Piezas de `src/estilos/lowpoly.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):
`<Mundo camara>` (la cámara va de `de` a `a` mirando a `mira`) y dentro `<Terreno />`, `<Arbol />`,
`<Roca />`, `<Nube />`, `<Tienda letrero />`, `<Robly pose />` (parado, camina, saluda o salta; con `a` y
`hasta` camina) y `<Gira tipo />` para cada logro; `<Titulo90 />` va fuera del Mundo, encima. Cortes con
la cámara volando a la siguiente escena o con un objeto que gira, nunca un fundido cruzado; sin logo
intermedio. Subtítulos de `voz.tsx` abajo.

---

## 37. ESTILO VÓXEL (una maqueta de cubitos que se arma)

Un **estilo visual** que no usa imágenes: una maqueta de cubitos sobre un fondo liso, que se arma pieza por
pieza mientras gira despacio. El negocio es el local; cada idea es una pieza que cae en su lugar.

### 37-A. Guion

- Todas las escenas, salvo la final, son `2d_voxel`; sin `real_imagen`, `real_clip`, prompts de imagen
  ni logo intermedio.
- La **maqueta crece con la historia**: lo que ya se armó se queda, y la solución es la pieza que faltaba. El
  problema se ve (una `alerta`, un cliente que espera, el local sin nadie que atienda).
- Personajes: **Robly** y personas con un color de ropa fijo cada una. Caminan, saludan, celebran o señalan.
- Objetos listos: árbol, caja, celular con chat, calendario, moneda, check, corazón y alerta. Otro objeto (una
  taza, una camilla) se puede pedir con una forma simple, que se reconozca por su silueta.
- En `cambios`, en qué palabra cae cada pieza, quién camina y adónde, y la pose; en `texto_pantalla`, el título
  con su palabra clave (como mucho 5 palabras), el letrero (como mucho 7 letras) y los rótulos (1 a 3 palabras).

### 37-B. Montaje

Piezas de `src/estilos/voxel.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):
`<FondoVoxel hora />` (día, atardecer o noche); `<MundoVoxel piezas vuelta px y hora />` con la lista de piezas
(`suelo` primero; `local` con `letrero`; `robly` y `persona` con `pose`, y con `a`, `sale` y `llega` para caminar;
los objetos; `propio` con `vox(…)`); encima, fuera del mundo, `<TituloVoxel texto clave />` y `<RotuloVoxel texto
x y />`.

- **El texto chico va en `RotuloVoxel`**, nunca en cubitos: al girar se rompe. En cubitos, solo el letrero.
- `vuelta` entre 0.6 y -0.6: más allá se ve la espalda de los personajes y el letrero no se lee. La escena
  siguiente sigue desde donde quedó.
- Una pieza empieza a caer en `desde` y llega 9 cuadros después: réstalos para que caiga en la palabra.
- Lo que ya estaba armado va sin `desde`. El check y la alerta, sobre fondo despejado, no delante de un árbol.
- Cortes con una pieza que cae o acercándose (`px` de 6 a 8), nunca un fundido cruzado; sin logo intermedio.
  Subtítulos de `voz.tsx` abajo.

---

## 38. ESTILO LINOGRABADO (una estampa tallada a mano)

Un **estilo visual** que no usa imágenes: cada escena es una **estampa tallada a mano**, con tinta negra y una
sola tinta de color sobre papel crema. La luz se cuenta con líneas talladas, gruesas en la sombra y finas en la
luz, y todo cambia a 10 poses por segundo, como si cada una se imprimiera. Tono artesanal y con carácter: sirve
para historias de barrio, oficios y mensajes fuertes.

### 38-A. Guion

- Todas las escenas, salvo la final, son `2d_linograbado`; sin `real_imagen`, `real_clip`, prompts de imagen
  ni logo intermedio.
- **El color es la señal.** Solo hay uno, y marca lo que importa en cada escena: el sol, la palabra clave, el
  mensaje sin responder, la ropa de la protagonista. Lo demás es negro y papel.
- **La luz cuenta la historia**: el problema pasa de `noche`, con el local a oscuras; la solución llega de `dia`,
  con el local abierto y el sol grande detrás.
- Una idea por estampa, con 1 a 3 figuras grandes. Personas (siempre con la misma ropa y el mismo pelo) y
  **Robly**: caminan, saludan, celebran, señalan o están cabizbajos.
- Objetos listos: ciudad, local con letrero, árbol, celular, taza, reloj, calendario, moneda, check, alerta,
  corazón y sobre. Otro objeto (una bicicleta, un pan) se puede pedir con una forma simple, que se reconozca
  por su silueta.
- En `cambios`, en qué palabra se estampa cada figura, quién camina y adónde, y la pose; en `texto_pantalla`, el
  título con su palabra clave (como mucho 5 palabras), el letrero (como mucho 9 letras) y los rótulos (1 a 3
  palabras).

### 38-B. Montaje

Piezas de `src/estilos/linograbado.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):
`<Estampa piezas hora sol suelo camara />` es la escena entera, con su lista de piezas de atrás hacia adelante;
encima, `<TituloLino texto clave />` y `<RotuloLino texto x y />`; `<Rodillo desde />` para los cortes.

- Una pieza con `desde` se estampa en ese cuadro: ponlo en la palabra que la nombra. Lo que ya estaba va sin
  `desde`.
- Un objeto que no está en la lista se dibuja con `propio` y sus `trazos`. En cada trazo, `luz` decide el
  tallado (0 negro, 1 liso, entre 0,3 y 0,8 se ven las líneas) y `dir` lo inclina: cambia `dir` entre dos planos
  vecinos para que se distingan.
- `color` acepta el color de la marca si es intenso (rojo, naranja, azul, verde); uno claro no se lee sobre el
  papel.
- Que nada tape una cara ni el título: el sol y los objetos que flotan van entre el título y las figuras.
- Cortes con `Rodillo` (la escena cambia en `desde` + 8, cuando tapa todo) o en la acción (§1-E), nunca un
  fundido cruzado; sin logo intermedio. Subtítulos de `voz.tsx` abajo, sobre el suelo.

---

## 39. ESTILO RISOGRAFÍA (un impreso de tres tintas)

Un **estilo visual** que no usa imágenes: un impreso de tres tintas (rosa, amarilla y azul) sobre papel crema, con
trama de puntos y las tintas apenas corridas, como un fanzine o el afiche de una feria. Formas planas y redondeadas,
colores vivos y 12 poses por segundo. Tono alegre y cercano: sirve para cafés, tiendas, clases, eventos y consejos.

### 39-A. Guion

- Todas las escenas, salvo la final, son `2d_risografia`; sin `real_imagen`, `real_clip`, prompts de imagen ni logo
  intermedio.
- Una composición simple por escena: un fondo (`sol`, `arcos`, `colinas`, `ventana` o `liso`) y de 1 a 4 figuras
  grandes. El fondo cambia con la idea, no con cada frase.
- Personas con un color de ropa fijo cada una, y **Robly**: caminan, saludan, celebran, señalan o están cabizbajos.
- Objetos listos: local con letrero, planta, celular, taza, reloj, calendario, moneda, check, alerta, corazón, sobre y
  estrella. Otro objeto se puede pedir con una forma simple y plana, de 1 a 3 colores.
- Solo existen las tres tintas y lo que sale de sumarlas (naranja, rojo, verde, morado): no pidas otros colores.
- En `cambios`, en qué palabra se imprime cada figura, quién camina y adónde, y la pose; en `texto_pantalla`, el título
  con su palabra clave (como mucho 5 palabras), el letrero (como mucho 8 letras) y los rótulos (1 a 3 palabras).

### 39-B. Montaje

Piezas de `src/estilos/risografia.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):
`<HojaRiso piezas fondo suelo imprime camara />` es la escena entera, con su lista de piezas de atrás hacia adelante;
encima, `<TituloRiso texto clave />` y `<RotuloRiso texto x y />`.

- Una pieza con `desde` se imprime tinta por tinta a partir de ese cuadro y queda completa unos 6 cuadros después:
  ponlo un poco antes de la palabra que la nombra. Lo que ya estaba va sin `desde`.
- Un objeto que no está en la lista se dibuja con `propio` y sus `trazos`: `tinta` es un color de `RISO` o la cantidad
  de cada tinta (`[rosa, amarillo, azul]`, de 0 a 1; los valores intermedios muestran la trama), `a` con `y` hace un
  degradado y `sobre` suma la tinta a lo de abajo.
- El título va sobre el papel o un fondo claro, arriba, y ninguna figura lo tapa.
- El corte es la hoja que se vuelve a imprimir (`imprime={0}` en la escena que entra) o en la acción (§1-E), nunca un
  fundido cruzado; sin logo intermedio. Subtítulos de `voz.tsx` abajo, sobre el suelo.

---

## 40. ESTILO ESCENARIO 3D (cada idea es una máquina)

Un **estilo visual** que no usa imágenes: un escenario oscuro con un solo foco y, bajo la luz, **una máquina u objeto en
3D** de yeso blanco que cuenta la idea con su movimiento. Un único color marca lo que importa. Tono sobrio y elegante:
sirve para explicar un problema, un proceso o el valor de un servicio sin mostrar pantallas ni personas.

### 40-A. Guion

- Todas las escenas, salvo la final, son `2d_escenario`; sin `real_imagen`, `real_clip`, prompts de imagen ni logo
  intermedio.
- **Una metáfora por escena**, que se entienda sin explicarla. Piezas listas: el **embudo** (entran muchos, pocos
  pasan), la **banda** (algo entra sin procesar y sale listo), la **balanza** (qué pesa más), la **palanca** (un cambio
  que enciende todo), los **engranajes** (un sistema que se traba y vuelve a andar), el **dominó** (una consecuencia
  tras otra), el **celular** (los mensajes que llegan), las **monedas** (lo que se acumula) y el **reloj** (el tiempo
  que se va). Otro objeto se puede pedir si se arma con formas simples.
- La locución nombra lo que hace la máquina en el momento en que lo hace. El problema y la solución pueden usar la
  misma máquina: primero se traba y después anda.
- **El color es lo que importa** en cada escena: los clientes que se pierden, la caja lista, la ficha que queda en pie.
- De 1 a 2 piezas por escena. En `cambios`, qué hace la máquina y en qué palabra; en `texto_pantalla`, el título con su
  palabra clave (como mucho 5 palabras) y los rótulos (1 a 3 palabras).

### 40-B. Montaje

Piezas de `src/estilos/escenario.tsx` (léelas antes; no las edites: AdFlow las reemplaza en cada render):
`<Escenario3D camara color foco>` y, dentro, las máquinas (`Embudo`, `Banda`, `Balanza`, `Palanca`, `Engranajes`,
`Domino`, `Celular3D`, `Monedas`, `Reloj3D`) o `<Pieza3D>` con mallas propias y material `<Yeso />` o `<Acento />`;
fuera, encima, `<TituloEscena texto clave />` y `<RotuloEscena texto x y />`; `<Apagon desde />` para los cortes.

- El cuadro muestra unos 3,5 m de ancho en el centro: si una pieza se sale, aleja la cámara o baja su `escala`. La
  `Banda` se sale a propósito.
- La cámara se mueve siempre, despacio y sin cambiar de lado; en el momento clave se acerca a la pieza de color.
- El momento clave cae en su palabra: `enciende`, `cuando`, `traba`, `arranca` y `cae` son cuadros de la escena. Con
  `desde`, la pieza cae y se posa 10 cuadros después.
- Un solo `color` en todo el video (puede ser el de la marca, si es intenso), el mismo en `Escenario3D` y `TituloEscena`.
- Título arriba, sobre lo oscuro, sin tapar la pieza. Cada movimiento lleva su efecto de sonido.
- Cortes con `Apagon` (la escena cambia en `desde` + 6) o en la acción (§1-E), nunca un fundido cruzado; sin logo
  intermedio. Subtítulos de `voz.tsx` abajo.
