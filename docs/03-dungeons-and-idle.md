# 03 — Mazmorras Infinitas, Oleadas y Modo Idle (Clear Speed)

## 1. Estructura de las Mazmorras Infinitas del Castillo

El castillo se organiza en una **progresión infinita de pisos** (`Nivel 1, Nivel 2, ..., Nivel N → ∞`), agrupados visual y mecánicamente en **Alas / Bloques de 10 pisos**:

| Tipo de Piso | Frecuencia | Composición fija (Total = 50 enemigos) | Particularidad y Recompensa |
| :--- | :--- | :--- | :--- |
| **Piso Estándar** | `1–4, 6–9, 11–14...` | **45 Normales** + **4 Élites** + **1 Jefe de Piso** | Progresión base de Gear Score, drops de equipo y materiales estándar. |
| **Piso Vanguardia** | Múltiplos de 5 (`5, 15, 25...`) | **43 Normales** + **6 Élites** + **1 Jefe Reforzado** | Prueba intermedia de aguante/DPS; mayor probabilidad de rareza Epic+ y bonus de materiales. |
| **Piso Boss de Castillo** | Múltiplos de 10 (`10, 20, 30...`) | **42 Normales** + **7 Élites** + **1 Gran Boss** | **Drop chance de Receta de Gear Set** + Esencias de Boss + hito que otorga **Puntos de Talento** (en primera victoria) y desbloquea mejoras de Castillo. |

### Reglas Invariantes de Todo Nivel
1. **Ventana de Spawn:** Siempre **180 segundos (3:00)**.
2. **Enemigos Totales:** Siempre **50 enemigos** (Normales + Élites + Boss).
3. **Cierre tras 3:00:** El spawner se detiene; el jugador tiene **tiempo ilimitado** para rematar a los enemigos restantes hasta llegar a `50/50` (o perder si cae la party).
4. **Desbloqueo secuencial:** Para intentar el `Nivel N` en Modo Activo, primero debes completar el `Nivel N - 1`. Una vez completado el `Nivel N`, queda desbloqueado permanentemente para **Modo Idle** (y rejugable en Modo Activo).

---

## 2. Calendario de Oleadas (Timeline de 3 Minutos)

Para que el combate de 3 minutos tenga ritmo reconocible y decisiones tácticas con Ultimates y Pociones, los 50 enemigos se distribuyen en **8 oleadas fijas** a lo largo de los 180 segundos:

| Tiempo | Oleada | Piso Estándar (45N / 4E / 1B) | Piso Boss ×10 (42N / 7E / 1GB) | Rol táctico del momento |
| :-: | :--- | :--- | :--- | :--- |
| `0:00` | Oleada 1 | 6 Normales | 5 Normales | Apertura y posicionamiento; empieza a cargar Ultimates. |
| `0:22` | Oleada 2 | 7 Normales | 6 Normales | Primer chequeo de AoE / limpieza rápida. |
| `0:45` | Oleada 3 | 6 Normales + **1 Élite** | 5 Normales + **1 Élite** | Primer pico de daño al Tank; primera rotación de Ultimates. |
| `1:10` | Oleada 4 | 7 Normales | 6 Normales + **1 Élite** | Presión sostenida; evita que se acumulen mobs vivos. |
| `1:35` | Oleada 5 | 6 Normales + **1 Élite** | 6 Normales + **2 Élites** | Mitad de combate; suele requerir buena gestión de Healer / Poción. |
| `2:00` | Oleada 6 | 5 Normales + **1 Élite** | 6 Normales + **1 Élite** | Pre-clímax; preparar cooldowns para el tramo final. |
| `2:25` | Oleada 7 | 4 Normales + **1 Élite** | 4 Normales + **2 Élites** | Oleada pesada de desgaste justo antes del Boss. |
| `2:50` | Oleada 8 *(Clímax)* | 4 Normales + **1 Boss** | 4 Normales + **1 Gran Boss** | Aparece el Boss antes del minuto 3:00; tras 3:00 cesa todo spawn. |

> **Dinámica emergente clave:** Como los enemigos nuevos aparecen cada ~22–25 s independientemente de si mataste la oleada anterior, **tener buen DPS evita que se acumulen oleadas simultáneas** y saturen al Tank y al Healer.

### Arquetipos de Enemigos (Variedad Ligera para MVP)
Para que los pisos no se sientan clónicos sin disparar la complejidad de desarrollo, el generador de oleadas combina **4 arquetipos base** con temática rotativa cada 10 pisos (`Catacombs` → `Garrison` → `Arcane Spire` → `Blood Crypt` → `Obsidian Keep` → ciclo con tiers `II, III...`):
- **Melee Swarm (Normal):** Corre directo al Tank; daño moderado, HP bajo.
- **Ranged / Caster (Normal):** Ataca desde media distancia; presiona al Tank o a la retaguardia si no se controla.
- **Élite (Brute / Hechicero):** HP ×6, daño ×2.2 y **1 ataque con telegraph rojo en el suelo** (cono o círculo AoE).
- **Boss / Gran Boss:** HP ×25–35, daño ×3.2, **2 habilidades con telegraph** (golpe frontal pesado al Tank + área/pulso que castiga a toda la party) y, en pisos ×10, mecánica insignia (ej. escudo periódico o invocación menor cosmética/buff).

---

## 3. Escalado Matemático Infinito

En un juego de niveles infinitos, las fórmulas deben crecer con **curva exponencial controlada** para que:
- Cada salto de 5–10 pisos se sienta como un muro real que te invita a farmear Idle, desmantelar y craftear.
- Los números sean legibles (formato `1.2K`, `45.8K`, `3.4M`, `1.2B`) y nunca rompan las fórmulas de combate.

### Fórmulas Base por Nivel de Piso `L` (`L ≥ 1`)

- **Gear Requirement (`GearReq`) del piso `L`:**
  $$\text{GearReq}(L) = \text{round}\!\left(100 \cdot 1.16^{(L - 1)}\right)$$
  *(Crece un +16% por piso → aprox. ×4.4 cada 10 pisos, ×19.5 cada 20 pisos.)*

- **Escalado de Vida y Daño de Enemigos:**
  - $\text{MobHP}(L) = \text{BaseHP} \cdot 1.17^{(L - 1)}$
  - $\text{MobATK}(L) = \text{BaseATK} \cdot 1.14^{(L - 1)}$
  *(La vida escala ligeramente más rápido que el ataque para que el combate siga siendo táctico en pisos altos y no se convierta en one-shots instantáneos.)*

- **Item Level (`iLvl`) del equipo dropeado/crafteado en el piso `L`:**
  - $\text{iLvl}(L) = L$ *(directo y transparente: equipo del Piso 14 es `iLvl 14`, escalando sus stats con la misma curva base `1.15^(iLvl - 1)`).*

- **Materiales base por clear en el piso `L`:**
  $$\text{BaseMats}(L) = \text{round}\!\left(10 \cdot 1.10^{(L - 1)}\right)$$
  *(Los materiales escalan a un ritmo más suave que el poder, para que el coste de crafteo y mejoras del Castillo se mantengan manejables.)*

### Tabla de Referencia de Escalado

| Piso (`L`) | `GearReq(L)` | Multiplicador HP Mob | Multiplicador ATK Mob | Materiales Base / Clear | Hito del Piso |
| :-: | :-: | :-: | :-: | :-: | :--- |
| **1** | `100` | `1.00×` | `1.00×` | `10` | Introducción al castillo |
| **5** | `181` | `1.87×` | `1.69×` | `15` | Primer Piso Vanguardia |
| **10** | `380` | `4.11×` | `3.25×` | `24` | **Gran Boss #1** (Drop chance Receta Set T1) |
| **20** | `1.68K` | `19.7×` | `12.1×` | `61` | **Gran Boss #2** (Drop chance Receta Set T2) |
| **30** | `7.40K` | `94.9×` | `44.8×` | `159` | **Gran Boss #3** (Drop chance Receta Set T3) |
| **50** | `144K` | `2.19K×` | `616×` | `1.07K` | **Gran Boss #5** (Drop chance Receta Set T5) |
| **100** | `241M` | `5.63M×` | `434K×` | `125K` | Endgame infinito |

*(Todos los coeficientes `1.16`, `1.17`, `1.14`, `1.10` se almacenarán en un archivo de configuración/balance central para afinarlos fácilmente durante playtesting.)*

---

## 4. Modo Idle — Clear Speed Dinámico y Estrategia de Farmeo

Esta es una de las mecánicas centrales de **Castle Explorer**: elegir **en qué piso ya completado** dejar farmeando a tu party para maximizar el rendimiento según tu objetivo actual (materiales/min, piezas para romper/min, `iLvl` alto o receta de Boss ×10).

### 4.1 Fórmula de Clear Speed

Definimos el **Ratio de Poder (`R`)** de la party activa respecto al piso `L` seleccionado:

$$R = \frac{\text{PartyGS}}{\text{GearReq}(L)}$$

A partir de `R`, calculamos el **Tiempo de Clear Idle (`ClearTime`)** en segundos:

- **Referencia base:** A `R = 1.0` (equipo justo en el recomendado del piso), el clear Idle dura **`180 s` (3:00)**, en total coherencia con el encuentro activo.
- **Escalado de velocidad:**
  $$\text{SpeedFactor}(R) = \text{clamp}\!\left(R^{1.35},\; 0.35,\; 9.0\right)$$
  $$\text{ClearTime}(L) = \frac{180}{\text{SpeedFactor}(R)} \quad \text{(segundos por clear)}$$

> **Límites del Clear Speed (`clamp`):**
> - **Techo de velocidad (`9.0×` → mínimo `20 s` por clear):** Al superar holgadamente el `GearReq` del piso (`R ≈ 5.1+`), alcanzas la velocidad máxima de `3 clears/min` (`20 s` por clear). Esto se siente rapidísimo sin inundar la UI ni romper el balance. *(Mejorable ligeramente con edificios del Castillo en Doc 05.)*
> - **Suelo de velocidad (`0.35×` → máximo `514 s` ≈ 8.5 min):** Si lograste superar un piso con mucho menos equipo gracias a tus manos en Modo Activo (`R = 0.6`), puedes farmearlo en Idle, pero irás muy lento (`~5.9 min/clear`).

### 4.2 Demostración del Trade-Off Estratégico (Ejemplo Real)

Supongamos que tu party tiene **`PartyGS = 420`** y acabas de superar con esfuerzo el **Piso 10 (`GearReq = 380`)**, pero también puedes farmear pisos inferiores:

| Piso elegido | `GearReq` | Ratio `R` | `SpeedFactor` | Tiempo / Clear | Clears / Hora | Mats / Clear | **Mats / Hora** | **Piezas Gear / Hora** | Mejor uso |
| :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :--- |
| **Piso 10** *(Boss)* | `380` | `1.11×` | `1.15×` | `157 s` | `22.9` | `24` | `550` | `~23` *(iLvl 10)* | Buscar **Receta de Set** + `iLvl 10` |
| **Piso 8** | `283` | `1.48×` | `1.70×` | `106 s` | `34.0` | `19` | `646` | `~34` *(iLvl 8)* | Balance intermedio |
| **Piso 6** | `210` | `2.00×` | `2.55×` | `71 s` | `50.7` | `16` | **`811`** | `~51` *(iLvl 6)* | **Óptimo en Mats/hora + Salvage** |
| **Piso 4** | `156` | `2.69×` | `3.80×` | `47 s` | `76.6` | `13` | **`996`** | **`~77`** *(iLvl 4)* | **Máxima granja de Salvage / Mats** |
| **Piso 1** | `100` | `4.20×` | `6.94×` | `26 s` | `138.5` | `10` | **`1.38K`** | **`~138`** *(iLvl 1)* | Granja extrema de volumen (pero baja rareza/iLvl) |

> **Nota clave de balance (Evitar "explotar Piso 1 para siempre"):** En el ejemplo superior, si `BaseMats` creciera solo `1.10×` mientras `SpeedFactor` llega hasta `9.0×`, el Piso 1 daría más materiales brutos que el Piso 10 aunque sus piezas sean `iLvl 1` de baja rareza.  
> **Solución elegante en el diseño:**
> 1. Los pisos más altos otorgan **tiers superiores de materiales** y **mayor probabilidad de Epic/Legendary/Mystic** (que al romperse dan mucho más material de calidad), y
> 2. Ajustar la pendiente de `BaseMats(L)` a `~1.18×` (o ligar la curva de `SpeedFactor` a un exponente `~1.15` y techo `6.0×` = `30 s` min) crea un **"punto dulce" (sweet spot)** dinámico unos **3 a 6 pisos por debajo de tu techo actual**, en lugar de quedarse en el Piso 1.
>
> Vamos a afinar los dos parámetros (`BaseMats` y `SpeedFactor`) en esta misma tabla para confirmar el punto dulce: con `BaseMats = 10 × 1.15^(L-1)` y `SpeedFactor = clamp(R^1.20, 0.4, 6.0)`:
> - Piso 10 (`R=1.11`): `159 s/clear` → `22.6 clears/h × 35 mats = 791 mats/h` + `iLvl 10` + Receta Boss.
> - **Piso 7 (`R=1.72`)**: `94 s/clear` → `38.3 clears/h × 23 mats = 881 mats/h` *(¡Punto dulce real: +11% mats/h y +69% piezas/h frente al Piso 10!)*.
> - Piso 4 (`R=2.69`): `55 s/clear` → `65.5 clears/h × 15 mats = 982 mats/h` *(solo materiales tier bajo)*.
> - Piso 1 (`R=4.20`): `32 s/clear` → `112 clears/h × 10 mats = 1120 mats/h` *(pero solo drops Blue de tier 1, sin Polvo Arcano ni Cristales)*.
>
> **Resultado:** El jugador siempre tiene una decisión inteligente entre:
> - **Tu piso máximo (o último Boss ×10):** Mejor `iLvl`, mejores rarezas, Esencias y Recetas de Set.
> - **3–6 pisos por debajo (Sweet Spot):** Máximo rendimiento de materiales relevantes + volumen de equipo de buena rareza para desmantelar.

---

## 5. Recompensas: Modo Activo vs. Modo Idle

| Aspecto | Victoria en Modo Activo | Cada Clear en Modo Idle |
| :--- | :--- | :--- |
| **Desbloqueo de siguiente piso (`N+1`)** | ✅ Sí (y desbloquea `N` para Idle) | ❌ No |
| **Bono *First Clear*** | ✅ Recompensa aumentada la 1.ª vez (piezas garantizadas + Puntos de Talento en hitos) | ❌ No |
| **Equipo (Gear)** | `2–3 piezas` del `iLvl` del piso (con mayor probabilidad de rareza alta) | `1 pieza` por clear del `iLvl` del piso |
| **Materiales de Crafteo** | `150%` de `BaseMats(L)` | `100%` de `BaseMats(L)` |
| **Receta de Gear Set (Pisos ×10)** | ✅ `25%` por clear activo + suma `+25%` al medidor *Pity* si no cae | ✅ `8%` por clear idle + suma `+8%` al medidor *Pity* si no cae |
| **Esencia de Boss (Pisos ×10)** | ✅ Garantizada (`2–3`) | ✅ Garantizada (`1`) |

> **Sistema de Protección contra Mala Suerte (*Pity*) por Receta:** Cada Piso ×10 con receta aún bloqueada tiene un medidor visible (`0% → 100%`). Cada victoria que no otorga la receta suma su probabilidad base (`+25%` Activo / `+8%` Idle) al acumulador; al llegar al `100%`, el siguiente clear garantiza la receta (máximo 4 clears activos o ~13 clears idle). Esto mantiene la emoción del drop evitando frustración en uso personal.

> **Nota sobre Idle simultáneo:** Mientras juegas una run de **Modo Activo** (3 minutos), el **Modo Idle** se pausa durante la batalla (tu party está peleando el piso nuevo) y se reanuda automáticamente al terminar.

---

## 6. Progreso Offline (Web MVP y PWA)

Aunque sea Web primero y PWA después, un RPG Idle necesita progreso offline fiable guardado en local (`localStorage` / `IndexedDB`):

1. Al cerrar la pestaña o salir de la app, se guarda `lastTickTimestamp` y el piso Idle activo.
2. Al volver, se calcula $\Delta t = \min(\text{ahora} - \text{lastTickTimestamp},\; \text{OfflineCap})$.
   - **Tope inicial (`OfflineCap`):** `4 horas` (ampliable a `8h → 12h → 24h` mejorando el **Almacén del Castillo** en la capa Tycoon).
3. Se calcula el número de clears completos: `clears = floor(Δt / ClearTime(L))`.
4. Se simulan/resuelven las recompensas (aplicando automáticamente reglas de **Auto-Salvage** si el jugador ya las desbloqueó en el Castillo) y se muestra un **Resumen de Bienvenida ("Mientras no estabas...")** con botón de **"Recoger todo"**.

---

## 7. Decisiones Cerradas de este Documento

- [x] **Recetas de Set en Pisos ×10:** Caen tanto en **Modo Activo (`25%`)** como en **Modo Idle (`8%`)**, respaldadas por un medidor de **protección contra mala suerte (*Pity*)** por receta.
- [x] **Progreso Offline:** Activo con tope inicial de **4 horas**, ampliable hasta **24 horas** mediante el **Almacén Idle** del Castillo (ver [05-tycoon-and-progression.md](./05-tycoon-and-progression.md)).
- [x] **Idle Clear Speed:** Basado en `PartyGS / GearReq(L)`, con trade-off estratégico que crea un punto dulce de farmeo unos 3–6 pisos por debajo de tu techo máximo.
