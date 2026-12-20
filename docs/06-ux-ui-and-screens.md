# 06 — UX/UI, Pantallas Mobile-First y Dirección Visual

## 1. Principios de Interfaz (Web MVP → Mobile PWA)

> **Idioma de la Aplicación (Regla Fija):** Toda la interfaz de usuario, pantallas, botones, nombres de héroes, talentos, habilidades, equipo, sets, edificios, materiales y tooltips del juego están **100% en Inglés**.

Aunque el MVP se ejecute primero en navegador web, toda la interfaz se diseña **Mobile-First (formato vertical 9:16)** para que el salto a PWA móvil sea cero-fricción:

- **En móvil:** Pantalla completa vertical con barra de navegación inferior accesible con el pulgar (`5 tabs`: `Dungeon`, `Party`, `Gear`, `Forge`, `Castle`).
- **En escritorio (Web MVP):** Contenedor centrado tipo app (`max-width: 480px–540px` o layout adaptable de 2 columnas en pantalla ancha donde el panel de estadísticas/inventario puede acompañarte) con atajos de teclado opcionales (`1–4` Ultimates, `Q/E` Potions, `Space` Pause).
- **Cero saturación de texto:** Números abreviados (`1.4K`, `23.8M`), indicadores visuales directos (`▲ +38 GS` verde / `▼ -12 GS` rojo), iconos claros por rol y colores de rareza inequívocos.
- **Un toque para acciones frecuentes:** Equipar mejora, romper pieza (`Salvage`), cambiar de piso Idle, lanzar Ultimate o recoger recompensas offline en 1–2 toques máximo.

---

## 2. Arquitectura de Navegación (5 Tabs + Active Combat View)

```text
┌─────────────────────────────────────────────┐
│  [Top Bar]   Max Floor: 14   |   GS: 1.24K  │
│  Materials: 🔩 840  ✨ 120  💎 14  👑 3      │
├─────────────────────────────────────────────┤
│                                             │
│                ACTIVE TAB VIEW              │
│                                             │
├─────────────────────────────────────────────┤
│ [⚔️ Dungeon] [🛡️ Party] [🎒 Gear] [🔨 Forge] [🏰 Castle] │
└─────────────────────────────────────────────┘
```

Cuando el jugador inicia una run en **Modo Activo**, la barra inferior se oculta y la pantalla pasa a modo **Combate Activo en Arena 2D** a pantalla completa para maximizar visibilidad y ergonomía táctil.

---

## 3. Detalle de Pantallas Clave

### 3.1 Pestaña 1 — Mazmorra & Modo Idle (Pantalla Principal)

Reúne los dos pilares del core loop sin menús anidados:

1. **Tarjeta Superior — Empuje Activo (`Nivel Máx + 1`):**
   - Muestra el siguiente piso bloqueado (ej. `Piso 15 — Guardia de la Torre`), su `Gear Req` vs tu `Party GS` (con semáforo: Verde `≥100%`, Ámbar `80–99%`, Rojo `<80%`), tipo de piso (Estándar / Vanguardia ×5 / **Gran Boss ×10**) y badge de *First Clear* (ej. `+1 Punto de Talento` / `Drop chance Receta Set`).
   - Botón principal: **"Preparar e Iniciar (3:00 · 50 Mobs)"** → abre el modal compacto de despliegue previo.
2. **Panel Inferior — Motor Idle Activo:**
   - **Selector de Piso Idle** (lista rápida o stepper `- / +` entre `Piso 1` y `Piso Máx`, con accesos rápidos a **Bosses ×10** y una etiqueta **"⭐ Mejor Mats/h"** calculada dinámicamente para ayudarte a detectar el *sweet spot*).
   - **Barra de progreso en vivo del Clear actual** (ej. `Clear #42 · 00:34 / 01:12 · 2.5× Speed`).
   - **Dashboard de rendimiento estimado:**
     - `Clears / hora` · `Mats / hora` · `Piezas / hora` · `Pity Receta (si es ×10)`.
   - **Cofre de Loot Idle acumulado** con vista previa rápida de piezas/materiales y botón **"Recoger"** (y al volver tras cerrar la app, modal de **"Resumen Offline"**).

---

### 3.2 Modal de Preparación Pre-Combate (Estilo *Eternal Ember*)

Antes de entrar al combate activo (y editable en 5 segundos):
- **Selector de Party (4 de 5 héroes):** Toca los 4 héroes activos (muestra su rama activa actual `A/B` con switch rápido).
- **Cuadrícula Táctica `3×3`:** Arrastra o toca para situar a tus 4 héroes en **Vanguardia** (fila superior, frente a los spawns), **Centro** o **Retaguardia**.
- **Cinturón de Pociones (2 slots):** Elige tus 2 pociones desbloqueadas y toggle `Auto-Poción` (con slider de umbral HP, ej. `< 40%`).
- **Botón CTA:** **"¡A la Batalla!"**.

---

### 3.3 Pantalla de Combate Activo (Arena 2D Top-Down en Canvas)

```text
┌─────────────────────────────────────────────┐
│ FLOOR 15 ⏱️ 01:42 / 03:00  💀 28/50 [1x][⏸]│
├─────────────────────────────────────────────┤
│          [Portal]       [Portal]            │
│                                             │
│           🔴 Elite   ⚪ ⚪                   │
│             (red telegraph)                 │
│                 🛡️ Tank                     │
│           ⚔️ Melee                          │
│                                             │
│        🏹 Ranged   🔮 Mage   💚 Healer      │
│                                             │
├─────────────────────────────────────────────┤
│ [Auto-Ult: OFF] [Auto-Pot: ON]  🧪x2  🛡️x2  │
├─────────────────────────────────────────────┤
│ [🛡️ Valeria] [💚 Lyra]  [⚔️ Kael] [🔮 Morg.] │
│  HP ██████   HP █████   HP ████   HP █████  │
│  ULT 100%⚡  ULT 72%    ULT 45%   ULT 100%⚡ │
└─────────────────────────────────────────────┘
```

- **Legibilidad visual en Canvas 2D:**
  - **Héroes:** Anillo de color por rol (Azul acero Tank, Verde esmeralda Healer, Rojo carmesí Melee, Ámbar Ranged, Violeta Mage), dirección de ataque, indicador sutil de escudo/buffs.
  - **Enemigos:** Normales (pequeños), Élites (medianos con aura dorada/naranja + barra de vida visible), Boss (grande con corona/aura y **barra de HP dedicada bajo el header** cuando aparece).
  - **Telegraphs:** Zonas rojas/naranjas translúcidas que se rellenan en el suelo antes de impactos AoE de Élites/Boss para que el jugador sepa exactamente cuándo pulsar una **Bastion Potion** o la **Ultimate** del Tank/Healer.
  - **Feedback táctil:** Al llegar al `100%` de energía, la tarjeta del héroe brilla y pulsa suavemente; un toque dispara la Ultimate al instante con destello en Canvas.
- **Post-3:00:** El reloj cambia a etiqueta **"🧹 CLEANUP PHASE (Spawns Stopped)"** mostrando los enemigos restantes (`48/50 → 49/50 → 50/50`) hasta la victoria o derrota.
- **Pantalla de Resultado (`Victory` / `Defeat`):** Resumen de tiempo total, DPS/Healing meter por héroe, loot obtenido (con botones rápidos **`Equip`** / **`Salvage`**), materiales y botones **`Next Floor (N+1)`** o **`Return to Castle`**.

---

### 3.4 Pestaña 2 — Party y Árboles de Talentos (Estilo WoW)

- **Selector superior de los 5 héroes:** Valeria (Tank F), Lyra (Healer F), Kael (Melee M), Sylva (Ranged F), Morgana (Mage F), indicando con un icono cuáles 4 están en la party activa y botón rápido para cambiar Presets (desbloqueados en Barracones).
- **Vista de Héroe (Sub-pestañas `Resumen / Equipo` y `Talentos`):**
  - **Resumen:** Stats totales finales (`HP`, `AD`, `AS`, `CS`, `Armor`, `% Mitigación`, `GS`), sus 3 slots equipados (Arma, Armadura, Trinket), estado de **Gear Set (`2/3` o `3/3`)** y sus 4 habilidades.
  - **Talentos (2 Ramas Exclusivas):**
    - Dos columnas o toggle grande superior: **`[ Rama A ]`** vs **`[ Rama B ]`** (con distintivo **"ACTIVA"** en verde/dorado).
    - Puntos disponibles mostrados claramente (`Puntos: 6 / 10` + botón **"Reiniciar gratis"**).
    - Árbol vertical de **4 Tiers** conectados con líneas luminosas: los nodos invertidos se iluminan; tocar un nodo muestra descripción exacta y permite asignar/quitar punto.

---

### 3.5 Pestaña 3 — Inventario / Equipo (Gear)

- **Filtros rápidos en la parte superior:** Por Slot (`Todos / Arma / Armadura / Trinket`), por Rareza (`Blue / Epic / Legendary / Mystic`) y filtro `Solo Sets`.
- **Acciones en lote:** Botón **"Romper por rareza"** (ej. romper todos los Blue sobrantes en 1 toque con previsualización de materiales que recibirás) y acceso rápido a reglas de **Auto-Salvage**.
- **Tarjeta de Pieza (Tooltip / Detalle):**
  - Borde y brillo según rareza (`Blue`, `Epic`, `Legendary`, `Mystic`), `iLvl`, `Gear Score` y etiqueta de **Gear Set** si pertenece a uno.
  - Stat implícito destacado arriba (`+Weapon Damage` en Arma / `+Base Armor` en Armadura) separado por línea sutil de los `N` afijos (y en Trinket, badge **`100% % Stats`**).
  - Comparación lado a lado contra la pieza actualmente equipada del héroe seleccionado (`▲/▼`) con botón directo **"Equipar en [Héroe]"** o **"Romper (+Materiales)"**.

---

### 3.6 Pestaña 4 — La Forja (Gear Craft y Recetas de Set)

Dos sub-pestañas muy limpias:
1. **Crafteo Estándar:**
   - Elige Slot (`Arma` / `Armadura` / `Trinket`) + Tier de Forja (`Estándar Blue+` / `Refinada Epic+` / `Maestra Legendary+`).
   - Muestra exactamente el **`iLvl` resultante**, probabilidades de rareza actuales (con bono de Herrería) y coste en materiales.
   - Botón **"Forjar"** (y **"Forjar ×5"** al desbloquearse en Herrería Nv. 10) con animación corta y tarjetas de resultado con acción directa **"Equipar / Romper"**.
2. **Recetas de Gear Sets:**
   - Lista de los Sets (Piso 10, 20, 30, 40, 50...):
     - Si está **bloqueada:** muestra qué Boss ×10 la dropea y tu progreso del medidor **Pity (`50%`)**.
     - Si está **desbloqueada:** muestra bonos `2/3` y `3/3`, permite elegir el **Slot** deseado y craftearla al **`iLvl` de tu progreso actual** usando materiales + Esencia de Boss.

---

### 3.7 Pestaña 5 — El Castillo (Tycoon & Ajustes)

- **4 Tarjetas de Instalaciones:** **Herrería**, **Barracones**, **Almacén Idle** y **Laboratorio de Alquimia**.
  - Cada tarjeta muestra: Nivel actual, efecto actual → siguiente nivel, **próximo hito de desbloqueo** (ej. *"Nv. 2: Desbloquea Auto-Salvage Blue"* o *"Nv. 5: +1 Punto de Talento"*), coste en materiales y botón **"Mejorar"**.
- **Panel de Ajustes y Datos (en esquina superior ⚙️):**
  - **Exportar Partida (JSON / Copiar código)** e **Importar Partida** (backup personal y paso rápido entre PC y móvil).
  - Toggle de efectos visuales/números de daño, sonido/silencio (post-MVP) y opción de reiniciar partida con confirmación doble.

---

## 4. Dirección Visual y Paleta (Dark Medieval Fantasy Limpio)

- **Fondo y superficies:** Tonos oscuros de piedra y pizarra (`#0F1117`, `#181C26`, `#222838`) cómodos para móvil/OLED y que hacen resaltar el loot y la arena.
- **Acentos:** Oro antiguo (`#EAB308`) para botones de acción principal, hitos y coronas de Boss; rojo carmesí (`#EF4444`) para telegraphs de peligro y HP; azul eléctrico/cian (`#38BDF8`) para barras de Ultimate y energía.
- **Colores de Rareza (estándar RPG inmediato):**
  - `Blue`: `#3B82F6`
  - `Epic`: `#A855F7`
  - `Legendary`: `#F59E0B`
  - `Mystic`: `#EC4899` (con borde degradado carmesí/prisma)
- **Tipografía:** Sans-serif geométrica muy legible para UI (`Inter`) + tabular numbers (`font-variant-numeric: tabular-nums`) para contadores en tiempo real (`01:42`, `32/50`, `Mats/h`, `GS`) sin saltos de ancho.
