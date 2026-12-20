# 07 — Arquitectura Técnica, Alcance del MVP y Plan de Implementación

## 1. Stack Tecnológico (100% Client-Side: Web MVP → PWA Móvil)

| Capa | Tecnología | Justificación |
| :--- | :--- | :--- |
| **Lenguaje** | **TypeScript (strict)** | Tipos fuertes para fórmulas RPG, stats, árboles de talentos, ítems y esquema de guardado versionado. |
| **Bundler / Dev** | **Vite** | Arranque instantáneo, build estático ligero y soporte nativo para PWA (`vite-plugin-pwa`) en Fase 2. |
| **UI** | **React 19** | Ecosistema rápido para interfaces reactivas (inventario, tooltips, árboles WoW, dashboard Idle, Castillo). |
| **Estilos** | **Tailwind CSS** *(o CSS Modules limpio con tokens)* | Prototipado mobile-first veloz con tokens de color consistentes y diseño táctil limpio. |
| **Estado Global** | **Zustand** | Ligero, sin boilerplate, ideal para estado del juego persistido + comunicación fluida con el motor de combate. |
| **Combate 2D** | **HTML5 Canvas 2D** *(motor ligero propio en TS)* | Cero sobrecarga de motores pesados; control total sobre el bucle `fixed-timestep`, telegraphs, partículas y 60 FPS en móvil. |
| **Persistencia** | **`IndexedDB` / `localStorage`** + **Export/Import JSON** | Guardado local automático cada pocos segundos y tras cada acción clave; respaldo y transferencia PC ↔ móvil sin servidor. |
| **Testing** | **Vitest** | Pruebas unitarias rápidas para toda la lógica pura del motor (combate, escalado, Clear Speed, rolls de gear, crafteo y migraciones de save). |

---

## 2. Principio Arquitectónico Clave: Motor Desacoplado de la UI

Toda la simulación del juego vive en módulos **TypeScript puros sin dependencias de React ni del DOM** (`src/engine/`). Esto ofrece tres ventajas decisivas:

1. **Testabilidad total:** Podemos simular batallas completas de 3 minutos y 50 mobs en milisegundos con tests automatizados (`Vitest`) para validar balance, aggro, DPS, curación y que los Bosses ×10 son superables.
2. **Estabilidad a 60 FPS en móvil:** El Canvas 2D lee directamente el estado mutable del motor de combate en `requestAnimationFrame` (sin provocar re-renders de React en cada frame); React solo actualiza el HUD ligero (HP/Energía/Reloj/Kills) a ~10–15 Hz o por evento.
3. **Balance centralizado:** Todas las constantes de curvas (`1.16`, probabilidades de rareza, árboles de talentos, sets y costes de Castillo) viven en `src/data/` para iterar números rápido sin tocar la lógica.

### Estructura de Carpetas Propuesta

```text
castle-explorers/
├── docs/                           # Documentación GDD (01 a 07)
├── public/                         # Iconos y assets estáticos (y manifest en Fase 2)
├── src/
│   ├── data/                       # Configuración y tablas de balance (datos estáticos)
│   │   ├── balance.ts              # Curvas de escalado (GearReq, HP/ATK mobs, Clear Speed, costes)
│   │   ├── heroes.ts               # Los 5 héroes fijos, stats base y kits de habilidades
│   │   ├── talents.ts              # Los 10 árboles WoW (5 héroes × 2 ramas × 4 tiers)
│   │   ├── sets.ts                 # Catálogo de Gear Sets (Pisos 10..50) y bonos 2/3 y 3/3
│   │   ├── castle.ts               # Los 4 edificios Tycoon, niveles e hitos de desbloqueo
│   │   └── enemies.ts              # Arquetipos (Normal, Ranged, Élite, Boss ×10) y oleadas
│   ├── engine/                     # Lógica 100% pura (sin React ni Canvas)
│   │   ├── stats.ts                # Cálculo de stats finales de héroe, sets, Barracones y Gear Score
│   │   ├── items.ts                # Generador de piezas (3 slots, 4 rarezas, rolls, GS, salvage)
│   │   ├── crafting.ts             # Forja estándar, forja de recetas de Set y Auto-Salvage
│   │   ├── idle.ts                 # Fórmula de Clear Speed, cálculo de sweet spot y catch-up Offline
│   │   ├── castle.ts               # Reglas de mejora de edificios y desbloqueos QoL / Talentos
│   │   ├── combat/
│   │   │   ├── types.ts            # Estado de arena, entidades, proyectiles, telegraphs, buffs
│   │   │   ├── spawner.ts          # Reloj estricto 3:00 / 8 oleadas / 50 mobs totales
│   │   │   ├── ai.ts               # Movimiento, rango, kiting, amenaza/aggro y targeting
│   │   │   ├── skills.ts           # Resolución de ataques, habilidades, Ultimates, Pociones y Sets
│   │   │   └── simulation.ts       # Fixed-timestep step(dt) + victoria (50/50) / derrota (0/4)
│   │   └── save.ts                 # Esquema SaveData v1, validación, migraciones y Export/Import JSON
│   ├── canvas/
│   │   └── ArenaRenderer.ts        # Renderizado HTML5 Canvas 2D (arena, héroes, mobs, telegraphs, VFX)
│   ├── store/
│   │   └── gameStore.ts            # Zustand store: estado persistido, loop Idle y puente con Combate
│   ├── ui/
│   │   ├── layout/                 # AppShell mobile-first, Header, BottomNav
│   │   ├── dungeon/                # Pantalla Mazmorra + Selector Idle + Modal Pre-Combate + Resumen Offline
│   │   ├── combat/                 # Vista Combate (Canvas + HUD Ultimates/Pociones + Resumen Post-Run)
│   │   ├── party/                  # Selector 5 héroes + Stats + Árbol de Talentos 2 ramas WoW
│   │   ├── inventory/              # Bolsa de Gear, filtros, comparación ▲/▼ y Salvage masivo
│   │   ├── forge/                  # Crafteo por Slot + Recetas de Gear Sets (con barra Pity)
│   │   └── castle/                 # 4 Instalaciones Tycoon + Ajustes / Export-Import JSON
│   ├── App.tsx
│   └── main.tsx
└── tests/                          # Suites Vitest (engine/*)
```

---

## 3. Esquema de Persistencia (`SaveData v1`)

Para proteger tu progreso personal a largo plazo (y permitir evolucionar el juego sin perder tu partida):

```ts
interface SaveDataV1 {
  version: 1;
  savedAt: number; // Unix timestamp ms (clave para cálculo Offline)
  progression: {
    highestClearedFloor: number;      // 0 al iniciar; N tras completar Piso N
    activeIdleFloor: number;          // 1..highestClearedFloor
    idleAccumulatorSec: number;       // Progreso parcial del clear Idle actual
    unlockedSetRecipes: string[];     // IDs de recetas desbloqueadas
    recipePity: Record<string, number>; // Progreso 0..100 por Boss ×10
  };
  materials: {
    ironShards: number;
    arcaneDust: number;
    starCores: number;
    bossEssence: number;
  };
  heroes: Record<HeroId, {
    activeBranch: 'A' | 'B';
    allocatedTalents: Record<string, number>; // nodeId -> puntos
    equipment: { weaponId: string | null; armorId: string | null; trinketId: string | null };
  }>;
  party: {
    activeHeroIds: HeroId[];          // Exactamente 4 héroes
    formation: Record<HeroId, { row: 0 | 1 | 2; col: 0 | 1 | 2 }>;
    potions: [PotionId, PotionId | null];
    autoUltimate: boolean;
    autoPotion: boolean;
    autoPotionThreshold: number;      // ej. 0.40
    presets: PartyPreset[];
  };
  inventory: GearItem[];
  castle: {
    blacksmithLevel: number;
    barracksLevel: number;
    vaultLevel: number;
    alchemyLevel: number;
    autoSalvage: {
      enabled: boolean;
      rarities: Rarity[];             // ej. ['blue']
      keepUpgrades: boolean;
    };
  };
  pendingIdleLoot: IdleLootBuffer;
}
```

- **Guardado automático:** Throttle cada 5 s durante Idle + guardado inmediato al terminar un combate, craftear, equipar, romper o mejorar el Castillo + listener `visibilitychange` / `pagehide` para capturar el instante exacto al cerrar en móvil.
- **Portabilidad:** Botón de **Exportar JSON** (descarga `.json` o copia texto) e **Importar JSON** con validación de esquema.

---

## 4. Alcance Estricto del MVP (Fase 1) vs. Fase 2 (PWA y Post-MVP)

### Fase 1 — MVP Web Jugable Completo
Todo lo imprescindible para jugar el bucle completo de principio a fin y disfrutar sesiones reales:
- [x] **5 héroes fijos** (Tank F, Healer F, Melee M, Ranged F, Mage F) con **2 ramas de talentos estilo WoW** completas (10 árboles × 4 tiers).
- [x] **Combate Activo en Arena 2D Canvas:** Formación `3×3`, spawner estricto de **3:00 y 50 enemigos** (Normales, Élites, Bosses ×10), limpieza ilimitada tras 3:00, aggro, telegraphs, **Ultimates + Pociones** (manual/auto) y control `1x / 2x`.
- [x] **Progresión infinita de pisos** + **Modo Idle con Clear Speed dinámico**, indicador de mejor piso `Mats/h` y **progreso Offline** (4h→24h).
- [x] **Sistema de Gear completo:** 3 slots (Arma `+1 WD`, Armadura `+1 Base Armor`, Trinket `100% %`), 4 rarezas (**Blue → Mystic**), los 5 stats en plano y `%`, **5 Gear Sets (Pisos 10–50)** con drop de recetas + Pity, **Desmantelamiento**, **Auto-Salvage** y **Forja**.
- [x] **Castillo Tycoon (4 instalaciones):** Herrería, Barracones, Almacén Idle y Laboratorio de Alquimia.
- [x] **Persistencia local + Export/Import JSON** y UI responsive *mobile-first*.

### Fase 2 — Conversión a Mobile PWA + Mejoras Post-MVP
Una vez validado el gameplay y el balance en el MVP Web:
- [ ] **Empaquetado PWA:** `manifest.webmanifest`, iconos adaptables iOS/Android, `Service Worker` con `vite-plugin-pwa` para carga instantánea y juego 100% offline, soporte `safe-area-inset` para notch/gestos móviles y opción de instalar en pantalla de inicio.
- [ ] **Reroll / Encantamiento de 1 afijo** en la Forja para piezas Legendary/Mystic.
- [ ] **Sonido / SFX opcionales** (golpes, drops Legendary/Mystic, forja, alerta de Boss).
- [ ] **Más contenido endgame:** Nuevos Sets para pisos `60–100+`, Maestrías de Talento más allá de 10 puntos y modificadores rotativos de ala de castillo.
- [ ] **Opcional (si se quisiera sync automático entre dispositivos):** Mini-backend en Go solo para sincronizar el blob `SaveData`.

---

## 5. Plan de Implementación por Hitos (Milestones)

Cuando demos luz verde para implementar, avanzaremos en **6 hitos verificables** (cada hito compilando y probado con tests antes de pasar al siguiente):

| Hito | Qué entregamos | Verificación |
| :-: | :--- | :--- |
| **M1 — Base del Proyecto & Motor de Datos** | Setup `Vite + React + TS + Tailwind + Zustand + Vitest`, estructura `src/data/` y `src/engine/` (`stats`, `items`, `crafting`, `idle`, `castle`, `save`). | Tests unitarios completos de fórmulas, rolls de gear, sets, Clear Speed y guardado JSON. |
| **M2 — Motor de Combate Activo (Sin UI)** | `spawner` (3:00 / 50 mobs), `ai` (aggro, kiting, targeting), `skills` (5 héroes + 10 ramas WoW + Sets + Pociones) y `simulation` determinista. | Tests headless simulando pisos 1, 10 y 20 verificando 50/50 kills, aggro del Tank y escalado. |
| **M3 — Arena 2D Canvas + HUD de Combate** | `ArenaRenderer.ts` (unidades, barras, telegraphs, proyectiles, floating text) + pantalla de Combate Activo (Ultimates, Pociones, `1x/2x`, Resumen post-run). | Prueba interactiva completa de una batalla de 3 min en navegador (escritorio y viewport móvil). |
| **M4 — Shell Mobile-First + Mazmorra/Idle + Party/Talentos** | Navegación 5 pestañas, pantalla Mazmorra & Selector Idle con cálculo en vivo + modal Offline, pantalla Party con los 5 héroes, formación `3×3` y árboles WoW de 2 ramas. | Flujo jugable: configurar party/ramas → ganar Piso 1 → farmear en Idle → subir talentos. |
| **M5 — Inventario, Forja (Sets) y Castillo Tycoon** | Gestión de bolsa con comparador `▲/▼ GS`, Salvage y Auto-Salvage, Forja estándar y de Recetas de Set (con Pity), y las 4 instalaciones del Castillo + Export/Import JSON. | Flujo completo Activo ↔ Idle ↔ Salvage ↔ Craft ↔ Castillo ↔ Piso 10 Boss y Receta de Set. |
| **M6 — Pulido de Balance, UX Móvil y Preparación PWA** | Afinado de curvas de dificultad y números (Pisos 1–30), pruebas en viewport móvil real, persistencia robusta y (cuando toque) activación de Manifest + Service Worker PWA. | Build de producción limpio, tests en verde y smoke test de sesión completa. |
