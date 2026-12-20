# 02 — Héroes, Árboles de Talentos y Combate Activo

## 1. Roster Fijo de 5 Héroes y Party de 4

El jugador cuenta con un **roster fijo de 5 héroes**, de los cuales despliega **4 en la party activa** (tanto para Modo Activo como para el cálculo de poder/sinergia en Modo Idle).

La composición natural sigue el esquema **Tri-meta (Tank + Healer + DPS) + 1 Flex (2.º DPS o Support)**, logrando gran variedad táctica al combinar **qué 4 héroes entran** y **qué rama de talentos activa cada uno**.

| # | Rol | Género | Nombre | Arquetipo / Fantasía | Alcance | Branch A (Core) | Branch B (Alternative / Flex-Support) |
| :-: | :--- | :-: | :--- | :--- | :-: | :--- | :--- |
| 1 | **Tank** | F | **Valeria** *(Bastion Guardian)* | Frontline pesada de escudo y acero; ancla la arena y sostiene el aggro de las oleadas. | Melee | **Bulwark** *(Mitigación pura, bloqueo, taunt global, reducción de daño)* | **Commander** *(Ofensiva + Support: auras de AD/AS/CS a aliados y War Banner)* |
| 2 | **Healer** | F | **Lyra** *(Light Oracle)* | Sanadora sagrada que sostiene al Tank frente a élites/bosses y cura daño en área. | Ranged | **Restoration** *(Curación directa + HoTs, escudos preventivos y Guardian Angel)* | **Discipline** *(Híbrida Healer/Support: curación por daño vía Atonement y buffs de party)* |
| 3 | **DPS Melee** | M | **Kael** *(Shadowblade)* | Combatiente cuerpo a cuerpo de alto ritmo; derrite bosses o barre grupos junto al Tank. | Melee | **Executioner** *(Single-target burst, críticos y Bleed para derretir Élites y Bosses)* | **Whirlwind** *(AoE cleave 360°, Leech/off-tank ligero y Armor Shred)* |
| 4 | **DPS Ranged** | F | **Sylva** *(Huntress)* | Tiradora de precisión móvil desde retaguardia; daño constante y control táctico. | Ranged | **Marksman** *(Attack Speed extrema, Piercing Arrow y críticos garantizados)* | **Trapper** *(DPS/Support: Hunter's Mark [+daño recibido], Frostbite Trap Slow y reducción de CDs)* |
| 5 | **DPS Mage** | F | **Morgana** *(Arcanist)* | Hechicera elemental de gran impacto en área o control temporal de la arena. | Ranged | **Pyromancy** *(AoE masivo, Burn y explosiones en cadena Cataclysm)* | **Chronomancy** *(DPS/Support: reducción de CDs / Haste de party, Slows y Time Distortion)* |

> **Idioma in-game:** Todos los nombres propios, ramas, talentos, habilidades y textos de interfaz del juego van en **Inglés** (ver detalle completo en [02b-talent-trees-spec.md](./02b-talent-trees-spec.md)).

### ¿Por qué encajan tan bien 5 héroes + 2 ramas con el Tri-meta + Flex?
- **Setup clásico seguro (empuje difícil):** Valeria (*Bulwark*) + Lyra (*Restoration*) + Morgana (*Pyromancy* para oleadas) + Kael (*Executioner* para élites/boss).
- **Setup Control / Support:** Valeria (*Bulwark*) + Lyra (*Discipline*) + Sylva (*Trapper*) + Morgana (*Chronomancy*) — mucha ralentización, marcas de daño y cooldowns rápidos.
- **Setup Speed Clear / Ofensivo:** Valeria (*Commander*) + Lyra (*Discipline*) + Kael (*Whirlwind*) + Sylva (*Marksman*) — maximiza auras de daño/velocidad y Armor Shred para barrer los 50 mobs lo antes posible.

---

## 2. Sistema de Árbol de Talentos (Estilo WoW — 2 Ramas Exclusivas)

### Reglas Base
1. **Dos ramas por héroe:** Cada héroe tiene **Rama A** y **Rama B**.
2. **Exclusividad activa:** **Solo una rama puede estar activa a la vez** en cada héroe (similar a elegir especialización activa en WoW).
3. **Cambio de rama (Respec):** Libre y gratuito fuera de combate (desde la pantalla de Party/Héroe o antes de entrar a un piso) para incentivar adaptar tu build al piso o al tipo de boss sin fricción.
4. **Progresión de puntos (Sin XP individual):**
   - **Progresión pura por hitos de pisos completados y mejoras de Barracones** (sin barra de XP por héroe).
   - Todos los 5 héroes reciben automáticamente el mismo presupuesto de puntos de talento, eliminando el castigo por rotar al 5.º héroe del banquillo y vinculando directamente el empuje de pisos + la capa Tycoon (Barracones) con el poder de los árboles.
   - Cap inicial de **10 puntos por árbol** en el MVP (escalable con nuevos tiers/hitos más adelante).

### Estructura del Árbol por Rama (Diseño Compacto Mobile-First)

Para que el árbol se sienta profundo estilo WoW **sin resultar inmanejable en pantalla de móvil**, proponemos una estructura de **4 Tiers verticales** por rama (10 puntos totales para completarla):

```text
Tier 1 (0 pts req)   [ Nodo 1A (0/3) ]     [ Nodo 1B (0/3) ]   <- Pasivas base de la rama
                             │                     │
Tier 2 (3 pts req)   [ Habilidad/Modificador de Rama (0/1) ]   <- Desbloquea o transforma 1 skill clave
                             │
Tier 3 (4 pts req)   [ Nodo 3A (0/2) ]     [ Nodo 3B (0/2) ]   <- Sinergias con stats / party / debuffs
                             │                     │
Tier 4 (8 pts req)       [ CAPSTONE DE RAMA (0/1) ]            <- Talento definitivo que define el playstyle
```

- **Ejemplo rápido — Tank (Valeria):**
  - *Baluarte (Tier 4 Capstone — "Fortaleza Inquebrantable"):* Al activar la Ultimate, reduce el daño recibido por toda la party un 35% durante 6 s y genera un pulso de taunt que atrae a todos los enemigos en pantalla.
  - *Comandante (Tier 4 Capstone — "Estandarte de Asalto"):* Mientras Valeria tenga más del 50% de HP, otorga +20% ATK y +15% Vel. Ataque a toda la party y refleja un porcentaje de su DEF como daño AoE al recibir golpes.
- **Ejemplo rápido — Mage (Morgana):**
  - *Piromancia (Tier 4 Capstone — "Cataclismo"):* Los enemigos que mueren quemados explotan infligiendo daño AoE alrededor (ideal para encadenar limpieza de las oleadas de 50 mobs).
  - *Cronomancia (Tier 4 Capstone — "Distorsión Temporal"):* La Ultimate crea una zona temporal de 8 s que acelera un +30% la velocidad de ataque y recarga de habilidades de la party y ralentiza un 40% a los enemigos dentro.

*(La especificación completa nodo por nodo de los 10 árboles = 5 héroes × 2 ramas + kits base listos para implementar se encuentra en [02b-talent-trees-spec.md](./02b-talent-trees-spec.md).)*

---

## 3. Kit de Habilidades por Héroe

Para mantener el combate legible en Arena 2D móvil y fiel al estilo *Eternal Ember*, cada héroe tiene un kit limpio de **4 piezas**:

1. **Ataque Básico (Auto):** Ejecutado automáticamente según `Vel. Ataque`. Genera carga de energía para la Ultimate.
2. **Habilidad 1 — Core Skill (Auto con CD corto, 4–7 s):** Define su rol (ej. Golpe con Escudo + Taunt, Curación Rápida, Tajo Giratorio, Disparo Doble, Bola de Fuego).
3. **Habilidad 2 — Signature Skill (Auto con CD medio, 10–15 s):** Se **transforma o potencia según la rama de talentos activa** (Tier 2).
4. **Ultimate (Manual o Toggle Auto):** Se carga con energía (0 → 100%) al atacar, recibir daño o curar. Es el botón grande que el jugador dispara en el HUD para gestionar picos de peligro (oleadas de élites, mecánicas de boss o emergencias de HP).

---

## 4. Atributos (Stats) y Claridad en Combate

El sistema se apoya en **5 stats básicos claros** (disponibles en valores absolutos y `%` en el equipo) más el **`Weapon Damage`** implícito de las armas. Los efectos especiales (críticos, sangrados, escudos, auras, explosiones) viven en los **Árboles de Talentos** y **Gear Sets**, manteniendo el equipo muy limpio de leer en móvil:

| Stat | Símbolo | Valores | Función en Combate | Héroes que más lo priorizan |
| :--- | :-: | :-: | :--- | :--- |
| **Weapon Damage** *(implícito de Arma)* | `WD` | Plano | Daño base del arma que sirve de semilla al daño de ataques y habilidades. | Todos (especialmente DPS y Healer) |
| **Attack Damage** | `AD` | Plano y `%` | Incrementa el daño infligido (y el poder base de las curaciones de Lyra). | Melee, Ranged, Mage, Healer |
| **Stamina** | `STA` | Plano y `%` | Escala la **Vida Máxima (`HP`)** del héroe (p. ej. `1 STA = 10 HP`). | Tank, Melee (y supervivencia general) |
| **Attack Speed** | `AS` | Plano y `%` | Acelera la frecuencia de ataques básicos y la generación de energía física. | Ranged, Melee, Tank |
| **Casting Speed** | `CS` | Plano y `%` | Reduce el tiempo de casteo y/o cooldown de habilidades mágicas y curaciones. | Mage, Healer (y ramas Support/Aura) |
| **Armor** | `ARM` | Plano y `%` | Mitiga daño entrante mediante curva asintótica escalada por nivel de piso. | Tank (y supervivencia de retaguardia) |
| **Gear Score** *(derivado)* | `GS` | Derivado | Métrica agregada del poder del equipo de la party; define el **Idle Clear Speed** frente al `Gear Req` del piso. | Toda la Party |

> **Fórmula de Mitigación defensiva:** $\text{Reducción} = \frac{\text{Armor}}{\text{Armor} + 100 + 25 \cdot \text{Nivel}}$ — nunca llega al 100% y escala limpiamente en pisos infinitos.  
> **Detalle de escalado y rolls por rareza:** ver [04-gear-sets-and-crafting.md](./04-gear-sets-and-crafting.md).

---

## 5. Mecánicas del Combate Activo (Arena 2D Top-Down en Canvas)

### 5.1 Preparación Pre-Combate (Pantalla de Despliegue)
Antes de pulsar **"Iniciar Mazmorra (Nivel N)"**, el jugador ve la ficha del piso (composiciones de mobs, Gear Req recomendado, recompensas) y configura:
- **Selección de 4 de los 5 héroes** y su **rama activa** (A o B).
- **Formación inicial en cuadrícula** (p. ej. rejilla táctica `3×3` en la zona central/inferior de la arena: Vanguardia / Centro / Retaguardia).
  - La posición inicial determina quién intercepta primero las oleadas y mantiene a los Ranged/Mage/Healer protegidos detrás del Tank.
- **Cinturón de Pociones (2 slots rápidos):**
  - Ej. **Poción de Vida (Party o Objetivo más bajo)** y **Poción Táctica** (Escudo / Furia / Limpieza).
  - Configurable con regla automática opcional tipo *Eternal Ember* (ej. *"Auto-usar Poción de Vida si algún héroe baja de 35% HP"*).
- **Toggles de automatización en combate:** `Auto-Ultimates [ON/OFF]`, `Auto-Pociones [ON/OFF]`, `Velocidad [1x / 1.5x / 2x]`.

### 5.2 Arena 2D Top-Down y Comportamiento de IA
- **Geometría:** Arena rectangular compacta (optimizada para formato vertical móvil o vista centrada en escritorio) con **puntos/portales de spawn** en los bordes superior y laterales.
- **Estética MVP:** Limpia y legible en HTML5 Canvas 2D — fichas/siluetas diferenciadas por rol y color, anillos de rol/selección, barras de HP sobre unidades, **telegraphs rojos en el suelo** antes de ataques de área de Élites/Bosses, números de daño/curación flotantes y partículas claras de habilidades.
- **Sistema de Aggro / Threat (Clave del Tri-meta):**
  - Cada enemigo lleva una lista simple de amenaza sobre los 4 héroes.
  - El **Tank** tiene un multiplicador pasivo de amenaza (`×2.5`) + habilidades de **Taunt** que fuerzan el foco de enemigos cercanos.
  - Si el jugador mete demasiado DPS o coloca mal al Mage/Ranged sin protegerlos, un élite puede girar hacia la retaguardia → el posicionamiento y el aguante del Tank importan de verdad.
- **Movimiento y Kiting inteligente:**
  - **Tank:** Avanza hacia el grupo más denso o hacia el enemigo con mayor peligro (Boss/Élite) que amenace a un aliado.
  - **DPS Melee:** Se posiciona en flanco/cuerpo a cuerpo priorizando el objetivo marcado o el élite/boss más cercano.
  - **DPS Ranged / Mage / Healer:** Mantienen su rango óptimo y retroceden ligeramente si un enemigo melee los alcanza.

### 5.3 Estructura del Encuentro: 3 Minutos y 50 Enemigos

| Parámetro | Regla Fija |
| :--- | :--- |
| **Duración del Spawner** | **Exactamente 180 segundos (3:00)** |
| **Enemigos totales** | **Exactamente 50 enemigos** (Normales + Élites + Boss) |
| **Tras el minuto 3:00** | **Tiempo ilimitado de limpieza:** el spawner se detiene (ya salieron los 50/50) y el combate continúa hasta que limpies los restantes o caiga tu party |
| **Condición de Victoria** | Alcanzar **50 / 50 eliminados** con al menos 1 héroe vivo |
| **Condición de Derrota** | Los **4 héroes caen (0/4 vivos)** |

#### Ritmo Orientativo de Oleadas (Propuesta Base)
Un ritmo con crescendo claro mantiene los 3 minutos emocionantes y premia guardar Ultimates/Pociones para los picos:

| Tramo temporal | Evento / Oleada | Composición típica (Ejemplo piso estándar) |
| :--- | :--- | :--- |
| `0:00 – 0:45` | **Oleadas de apertura** | 15 Normales en 3 tandas suaves (permite cargar Ultimates) |
| `0:45 – 1:00` | **Pico 1 (Mini-élite)** | 6 Normales + **1 Élite** |
| `1:00 – 1:50` | **Presión media** | 12 Normales + **1 Élite** |
| `1:50 – 2:30` | **Oleada pesada** | 10 Normales + **2 Élites** |
| `2:30 – 3:00` | **Clímax / Boss Final** | **1 Boss** + 4 Normales escolta *(total acumulado = 50 enemigos)* |

> **Importante:** En pisos de hito (p. ej. cada 5 o 10 niveles), la proporción puede variar (más élites o un Boss especial con mecánicas/telegraphs más exigentes), **manteniendo siempre el invariante de 50 enemigos en 3:00 de spawn**. *(Detalle matemático en `03-dungeons-and-idle.md`.)*

### 5.4 Muerte de Héroes durante el Combate
- Si un héroe llega a `0 HP`, cae incapacitado durante el resto del combate (o puede ser revivido solo mediante una habilidad/poción específica si se añade más adelante — en MVP: cae hasta terminar la run, reforzando la importancia del Tank y el Healer).
- Si los 4 héroes caen → **Derrota** (el jugador no pierde equipo ni progreso; puede ajustar formación/ramas, mejorar equipo o farmear en Idle y reintentar).

---

## 6. Controles del Jugador durante los 3 Minutos (HUD de Combate)

Pensado para jugar cómodamente con pulgares en móvil (y clics/teclas `1-4`, `Q/E` en web):

- **Parte superior:** Nivel del piso (`Floor 14`), **Reloj de Spawn (`02:14 / 03:00`)**, **Contador de Kills (`31 / 50`)** con mini-iconos de Élites/Boss restantes, botón de Pausa y velocidad (`1x / 2x`).
- **Centro:** **Arena 2D Canvas** limpia con los 4 héroes, oleadas, telegraphs y efectos.
- **Parte inferior:**
  - **4 tarjetas compactas de héroes** con barra de HP + barra de Energía de Ultimate. Tocar una tarjeta cuando está al 100% dispara su **Ultimate**.
  - **2 botones de Poción** con contador de cargas / cooldown.
  - **Interruptores rápidos:** `Auto-Ult` y `Auto-Poción`.

---

## 7. Estado de Decisiones de este Documento

### Cerradas
- [x] **Regla tras el minuto 3:00:** Tiempo ilimitado de limpieza; al llegar a 3:00 deja de spawnear y ganas siempre que elimines a los enemigos restantes (50/50) antes de que caiga tu party.
- [x] **Progresión de Puntos de Talento:** Progresión pura por hitos de pisos completados y mejoras de Barracones (sin barra de XP individual por héroe).
- [x] **Stats base del sistema:** `Weapon Damage` (implícito en armas), `Attack Damage`, `Stamina`, `Attack Speed`, `Casting Speed` y `Armor` (en valores absolutos y `%`).

### Detalles menores a confirmar antes de implementar
1. **Multiplicador de velocidad en Modo Activo:** ¿Permitimos `1x / 2x` en combate activo (para resolver una run de 3 min de spawn en 1.5 min reales si se desea) o solo `1x`?
2. **Especificación exacta de los 10 árboles (5 héroes × 2 ramas):** En la fase previa a código podemos bajar a tabla JSON cada nodo exacto (nombres, valores y capstones).
