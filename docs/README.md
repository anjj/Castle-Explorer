# Castle Explorer — Documentación de Producto y Diseño (GDD)

> **Concepto:** RPG Idle Tycoon Hero Game de exploración infinita de mazmorras en un castillo.  
> **Plataforma objetivo:** Web (MVP para uso personal) → PWA móvil instalable (Fase posterior).

---

## Mapa de Documentos

Trabajaremos la definición del producto de forma iterativa a través de esta serie de documentos antes de iniciar la implementación:

| # | Documento | Alcance | Estado |
| :-: | :--- | :--- | :--- |
| 01 | [Visión y Core Loop](./01-vision-and-core-loop.md) | Pilares del producto, plataformas, bucle Activo ↔ Idle ↔ Craft y capa Tycoon | 🟢 Consensuado |
| 02 | [Héroes, Talentos y Combate Activo](./02-heroes-and-combat.md) | 5 héroes fijos (2 ramas WoW c/u), party de 4, stats, Arena 2D Canvas, 3 min / 50 mobs | 🟢 Consensuado |
| 02b | [Especificación de Árboles de Talentos (EN)](./02b-talent-trees-spec.md) | Kits base + los 10 árboles WoW completos (60 nodos en 4 Tiers) con textos in-game en Inglés | 🟢 Consensuado |
| 03 | [Mazmorras Infinitas y Modo Idle](./03-dungeons-and-idle.md) | Pisos infinitos, Bosses ×10 (recetas + pity), oleadas 3 min / 50 mobs, escalado e Idle Clear Speed | 🟢 Consensuado |
| 04 | [Equipo, Rarezas, Gear Sets y Crafteo](./04-gear-sets-and-crafting.md) | 3 slots (Arma `+1 WD`, Armadura `+1 Armor`, Trinket `%`), 4 rarezas (Blue→Mystic), Sets y Forja | 🟢 Consensuado |
| 05 | [Capa Tycoon y Progresión del Castillo](./05-tycoon-and-progression.md) | 4 instalaciones (Herrería, Barracones, Almacén Idle, Alquimia), Auto-Salvage y ruta de talentos | 🟡 Listo para revisión |
| 06 | [UX/UI y Pantallas Mobile-First](./06-ux-ui-and-screens.md) | Navegación 5 pestañas, HUD de combate Canvas, selector Idle, árboles WoW y dirección visual | 🟡 Listo para revisión |
| 07 | [Arquitectura Técnica y Alcance MVP](./07-tech-and-mvp-scope.md) | Stack React + TS + Vite + Canvas 2D client-side, SaveData JSON, hoja de ruta PWA e hitos M1–M6 | 🟡 Listo para revisión |

---

## Pilares Cerrados

1. **Progresión Infinita basada en Equipo (Gear Progression):** Niveles infinitos en las mazmorras del castillo con dificultad y requisito de equipo crecientes, y **Grandes Bosses cada 10 pisos** con drop chance de Receta de Set (Activo `25%` / Idle `8%` + *Pity*).
2. **Equipo Simple con Profundidad en Sets y Crafteo:** 3 slots universales por héroe — **Arma** (`+1 Weapon Damage` implícito), **Armadura** (`+1 Base Armor` implícito) y **Trinket** (`100%` stats en `%`) — con **5 stats base** (`Attack Damage`, `Stamina`, `Attack Speed`, `Casting Speed`, `Armor`), **4 rarezas** (`Blue 2`, `Epic 3`, `Legendary 4`, `Mystic 5`), **Gear Sets (`2/3` y `3/3`)** crafteables al `iLvl` actual, **Crafteo** y **Desmantelamiento**.
3. **5 Héroes Fijos con Árboles estilo WoW (Party de 4):** **Tank (F)**, **Healer (F)**, **DPS Melee (M)**, **DPS Ranged (F)** y **DPS Mage (F)**, cada uno con **2 ramas de talentos exclusivas** (solo 1 activa a la vez) y progresión pura por hitos de pisos + Barracones (sin XP individual).
4. **Modo Activo en Arena 2D Canvas (*Eternal Ember*):** Preparación previa (formación `3×3`, equipo, ramas, pociones) + auto-combate táctico con **Ultimates y Pociones activables** (manual o toggle auto). Spawner fijo de **3 minutos** y **50 enemigos totales**; tras 3:00, tiempo ilimitado de limpieza hasta llegar a `50/50` o caer la party.
5. **Modo Idle Estratégico (Clear Speed + Offline):** Farmeo pasivo de cualquier piso ya completado, con velocidad dinámica según `PartyGS / GearReq(L)` que premia elegir el punto dulce de farmeo, más progreso offline (`4h → 24h`).
6. **Capa Tycoon del Castillo (4 Instalaciones):** **Blacksmith**, **Barracks**, **Idle Vault** y **Alchemy Lab**, financiados con los materiales de mazmorra/salvage (`Iron Shards`, `Arcane Dust`, `Star Cores`, `Boss Essence`) y desbloqueando QoL como **Auto-Salvage** y **Auto-Potion**.
7. **Idioma In-Game 100% Inglés:** Toda la UI, talentos, habilidades, equipo, Gear Sets, materiales, edificios y tooltips van en inglés.
8. **Web MVP Client-Side → Mobile PWA:** `React + TypeScript + Vite + HTML5 Canvas 2D`, guardado local con **Export/Import JSON** y diseño *mobile-first* preparado para empaquetado PWA en Fase 2.
