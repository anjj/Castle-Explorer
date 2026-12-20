# 05 — Capa Tycoon: Gestión del Castillo y Progresión a Largo Plazo

## 1. Filosofía Tycoon en Castle Explorer

La capa **Tycoon** convierte tu castillo en una **base operativa que evoluciona contigo** a medida que conquistas pisos más profundos. En lugar de añadir monedas artificiales inconexas, las mejoras del castillo se financian directamente con los **mismos 4 materiales de mazmorra/salvage** definidos en [04-gear-sets-and-crafting.md](./04-gear-sets-and-crafting.md) (`Fragmentos de Hierro`, `Polvo Arcano`, `Núcleo Estelar` y `Esencia de Boss`).

Esto crea una tensión económica muy satisfactoria en cada sesión:
> *"¿Gasto mis materiales en craftear 3 piezas nuevas para intentar pasar el Piso 15 ahora mismo, o invierto en subir la Herrería y el Almacén Idle para producir un +25% más rápido y sacar mejores rarezas esta noche?"*

---

## 2. Las 4 Instalaciones Clave del Castillo (Nombres In-Game en Inglés)

El castillo consta de **4 edificios principales**, cada uno con niveles continuos (escalado infinito suave para acompañar las mazmorras infinitas) e **hitos de desbloqueo de QoL / mecánicas** en niveles clave:

### 2.1 Blacksmith *(Herrería / Forja)*
**Rol:** Motor de calidad del equipo, eficiencia de crafteo y automatización de inventario.

| Upgrade | Effect per Level | Unlock Milestones (Tycoon QoL) |
| :--- | :--- | :--- |
| **Forge Mastery** | `+1.5%` rarity upgrade chance on craft & `-1%` material cost (cap `-35%`) | **Lv. 2:** Unlocks **Auto-Salvage (Blue)**<br>**Lv. 4:** Unlocks **Refined Forge (`Epic+`)**<br>**Lv. 6:** Unlocks **Auto-Salvage Filter (`Blue` + `Epic` / GS Lock)**<br>**Lv. 8:** Unlocks **Master Forge (`Legendary+`)**<br>**Lv. 10:** Unlocks **Batch Craft (`×5`)** & `+10%` Salvage yield |

### 2.2 Barracks *(Barracones)*
**Rol:** Progresión permanente de los 5 héroes (sin XP individual) y fuente de **Talent Points** junto con los pisos del castillo.

| Upgrade | Effect per Level | Unlock Milestones |
| :--- | :--- | :--- |
| **Global Training** | Boosts base stats of **all 5 heroes** (`+4% Base Stamina`, `+4% Base Attack Damage`, `+4% Base Armor` per level) | **Lv. 2, 5, 8, 12, 16:** Grants **+1 Global Talent Point** to all 5 heroes (`5 pts` via Barracks)<br>**Lv. 3:** Unlocks **2 Party Presets** (e.g. *Boss Push* & *Speed Farm*)<br>**Lv. 7:** Unlocks **3rd Party Preset** & 1-tap swap |

### 2.3 Idle Vault *(Almacén Idle)*
**Rol:** Optimización del motor Idle, capacidad offline y expansión de inventario.

| Upgrade | Effect per Level | Unlock Milestones |
| :--- | :--- | :--- |
| **Expedition Logistics** | `+3%` global **Idle Clear Speed** & `+3% Idle Materials` per level | **Lv. 1 (base):** Offline cap **`4h`** · Bag `40 slots`<br>**Lv. 3:** Offline cap **`8h`** · Bag `60 slots`<br>**Lv. 6:** Offline cap **`12h`** · Bag `80 slots`<br>**Lv. 9:** Offline cap **`18h`** · Bag `100 slots`<br>**Lv. 12:** Offline cap **`24h`** · Bag `120 slots` |

### 2.4 Alchemy Lab *(Laboratorio de Alquimia)*
**Rol:** Potencia las **Potions** usadas en Modo Activo y desbloquea su automatización estilo *Eternal Ember*.

| Upgrade | Effect per Level | Unlock Milestones |
| :--- | :--- | :--- |
| **Alchemical Mastery** | `+5%` Potion potency & `-2%` Potion cooldown (cap `-30%`) | **Lv. 1 (base):** **Healing Potion** (`2 charges/run`, heals party `30% HP`)<br>**Lv. 2:** Unlocks configurable **Auto-Potion** (threshold e.g. `< 40% HP`)<br>**Lv. 4:** Unlocks **Bastion Potion** (`25% Max HP` Shield + `+25% Armor` for `6s`)<br>**Lv. 6:** Unlocks **Fury Potion** (`+25% Attack/Casting Speed` & `+20% AD` for `8s`)<br>**Lv. 8:** `+1 extra charge` per run for both potion slots (`3 charges/run`) |

---

## 3. Hoja de Ruta de Puntos de Talento (MVP: 10 Puntos por Héroe)

Tal como se definió en [02-heroes-and-combat.md](./02-heroes-and-combat.md), los **5 héroes comparten el mismo presupuesto de Puntos de Talento** sin XP individual. Los primeros **10 puntos** (suficientes para completar cualquier rama hasta su **Capstone de Tier 4**) provienen de dos fuentes equilibradas:

### Fuente A — Hitos de Pisos Completados (`5 Puntos`)
| Hito de Piso | Puntos otorgados | Momento de juego |
| :--- | :-: | :--- |
| **Piso 1** *(Primer clear)* | `+1 pt` | Introducción inmediata al árbol de talentos (Tier 1) |
| **Piso 5** *(Vanguardia #1)* | `+1 pt` | Refuerza Tier 1 |
| **Piso 10** *(Gran Boss #1)* | `+1 pt` | Desbloqueo de Tier 2 + primera receta de Set |
| **Piso 20** *(Gran Boss #2)* | `+1 pt` | Entrada en Tier 3 |
| **Piso 30** *(Gran Boss #3)* | `+1 pt` | Hacia el Capstone (Tier 4) |

### Fuente B — Mejoras de Barracones (`5 Puntos`)
- **Barracones Nv. 2, 5, 8, 12 y 16:** `+1 pt` cada hito (`5 puntos` totales).
- **Resultado:** El jugador puede llegar al **Capstone (8–10 puntos)** combinando empuje activo de pisos e inversión Tycoon en Barracones. Más allá de 10 puntos (post-MVP / pisos 40+), se pueden habilitar **Puntos de Maestría infinita** o un **Tier 5** en futuras versiones.

---

## 4. Curva de Costes del Castillo y Reglas de Auto-Salvage

### Curva de Costes de Mejora de Edificios
Cada edificio escala su coste de forma independiente según su nivel `B`:
- **Niveles 1 – 4:** Solo **Iron Shards** (`Cost = 40 × 1.65^(B-1)`).
- **Niveles 5 – 9:** **Iron Shards + Arcane Dust**.
- **Niveles 10+:** **Arcane Dust + Star Cores** (y **Boss Essence** en niveles hito que otorgan Talent Point o desbloqueo mayor).

### Sistema de Auto-Salvage (Clave del Feeling Tycoon)
Cuando la party farmea a `2–3 clears/minuto` en un piso inferior optimizado, el inventario se llenaría rápido si hubiese que romper a mano cada pieza. Las reglas configurables de **Auto-Salvage** (desbloqueadas en `Blacksmith`) resuelven esto limpiamente:
1. **Regla por Rareza:** `Auto-Salvage: [✓] Blue  [ ] Epic  [ ] Legendary` *(Mystic nunca se auto-rompe por defecto).*
2. **Protección de Mejoras (`Keep Upgrades`):** Toggle opcional *"Keep if higher GS than lowest equipped piece in slot"* — evita romper accidentalmente una mejora real.
3. **Resumen transparente:** Al volver de Idle u Offline, el modal muestra `"14 items kept · 82 auto-salvaged (+1.4K Iron Shards, +320 Arcane Dust)"`.

---

## 5. Ritmo de Progresión (Curva de Sesión de Juego)

| Etapa | Pisos | Experiencia del Jugador |
| :--- | :-: | :--- |
| **Inicio (Minutos 0–15)** | `1 – 5` | Completa Floor 1 en Activo, activa Idle en Floor 1, recibe 1.er Talent Point, mejora `Blacksmith`/`Barracks` a Lv. 2, equipa primeros Blue/Epic. |
| **Early Game (Día 1)** | `6 – 15` | Llega al **Floor 10 Boss**, desbloquea **Auto-Salvage** y **Auto-Potion**, consigue la primera receta (**Bastion's Aegis**) y empieza a elegir su *sweet spot* de farmeo Idle. |
| **Mid Game (Días 2–5)** | `16 – 35` | Experimenta rotando el 5.º héroe y cambiando ramas WoW (ej. *Chronomancy* o *Discipline*) para superar picos; craftea sets completos `3/3` y desbloquea los Capstones de Tier 4. |
| **Endgame Infinito** | `40 – ∞` | Búsqueda de *god rolls* **Legendary/Mystic** (especialmente Trinkets `%` + Weapons), recrafteo de Gear Sets a `iLvl` crecientes y optimización continua de Clear Speed + Castle. |
