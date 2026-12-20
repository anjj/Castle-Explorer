# 01 — Visión del Producto y Core Loop

## 1. Resumen Ejecutivo

**Castle Explorer** es un **RPG Idle Tycoon Hero Game** pensado inicialmente para uso personal en **Web (MVP)** con evolución natural a **PWA móvil**.

El jugador comanda una **party de 4 héroes** que explora una secuencia infinita de niveles en las mazmorras de un castillo. La progresión gira en torno a un equilibrio entre:

- **Empujar pisos nuevos en Modo Activo** (combate de oleadas de 3 minutos y 50 enemigos estilo *Eternal Ember*) para desbloquear mejores recompensas y techos de farmeo.
- **Optimizar el farmeo en Modo Idle** eligiendo el piso ya completado que mejor relación `velocidad de limpieza × recompensas` ofrece según el equipo actual.
- **Mejorar el equipo (Gear Progression)** combinando drops de mazmorra, desmantelamiento de piezas obsoletas, crafteo dirigido y activación de **Gear Sets**.

---

## 2. Plataforma y Estrategia de Entrega

| Fase | Formato | Objetivo |
| :--- | :--- | :--- |
| **Fase 1 — MVP Web** | Aplicación web responsiva (diseño *mobile-first*) | Validar core loop, combate activo de 3 min, farmeo idle, crafteo y progresión infinita en navegador sin fricción de despliegue. |
| **Fase 2 — Mobile PWA** | Progressive Web App (Manifest, Service Worker, instalación en Home Screen, soporte offline) | Experiencia nativa en móvil para partidas cortas (sesiones de 3-5 min) y recogida de recompensas idle en cualquier momento. |

> **Principio de diseño UI:** Aunque el MVP nazca en Web, la interfaz se diseñará *mobile-first* (pensada para una mano / pantalla vertical, o layout adaptable en escritorio) para evitar rediseños al pasar a PWA.

---

## 3. Core Loop (Bucle Principal de Juego)

```mermaid
flowchart TD
    A["Modo Activo: Empujar Nivel N (3 min spawn / 50 mobs)"] -->|Victoria 50/50| B["Desbloquea Nivel N para Idle + Recompensa de Nivel (Gear + Materiales)"]
    A -->|Derrota / Falta de poder| C["Modo Idle: Farmear mejor nivel completado (<= N-1)"]
    B --> C
    C -->|"Clear Speed segun Gear vs Req del Nivel"| D["Obtencion continua de Gear + Materiales"]
    D --> E["Gestion de Equipo: Equipar mejoras y Romper equipo sobrante"]
    E -->|Materiales| F["Forja / Gear Craft y Busqueda de Gear Sets"]
    F -->|Aumenta Poder de Party| G["Sube Clear Speed Idle y habilita empujar Nivel N+1"]
    G --> A
```

### Desglose de los Dos Modos de Juego

#### A. Modo Activo (Empuje de Progresión — Referencia: *Eternal Ember*)
- **Propósito:** Superar el siguiente nivel bloqueado (`Nivel Máximo + 1`) para expandir la frontera del castillo y mejorar el techo de farmeo Idle.
- **Party de 4 Héroes (elegidos de un roster fijo de 5):**
  - **Roster fijo de 5 héroes:** **Tank (F)**, **Healer (F)**, **DPS Melee (M)**, **DPS Ranged (F)** y **DPS Mage (F)**.
  - Cada héroe cuenta con un **árbol de talentos de 2 ramas estilo WoW** (solo una rama puede estar activa a la vez), permitiendo orientar la party de 4 al **Tri-meta (Tank + Healer + DPS) + 1 Flex (2.º DPS o Support/Utilidad)**.
- **Combate Activo en Arena 2D Top-Down (Canvas):**
  - **Preparación previa:** Elegir 4 héroes, su rama de talentos activa, formación/posicionamiento en la arena, equipo y configuración de pociones.
  - **Intervención en tiempo real:** Combate automático táctico (movimiento, aggro, ataques y habilidades básicas) con **Ultimates y Pociones activables** por el jugador (con opción de toggle `Manual / Auto`).
- **Reglas Fijas de Encuentro:**
  - **Ventana de spawn:** Siempre **3 minutos (180 segundos)** de aparición progresiva de oleadas.
  - **Volumen de enemigos:** Siempre **50 enemigos en total** por nivel, distribuidos entre **Normales**, **Élites** y **Boss(es)**.
  - **Condición de victoria:** Alcanzar el contador **50 / 50 enemigos eliminados** con la party viva.
- **Recompensa al completar:** Equipo (gear) + Materiales de crafteo + desbloqueo del nivel para farmeo Idle (y potencialmente bono de *First Clear* — `[Por definir]`).

#### B. Modo Idle (Optimización y Farmeo)
- **Propósito:** Generar flujo constante de **materiales** y **equipo** (para equipar o desmantelar) mientras el jugador optimiza su economía o está ausente.
- **Selector de Nivel:** El jugador puede asignar el farmeo Idle a **cualquier nivel ya completado** (no está obligado a farmear el último).
- **Clear Speed Dinámico:**
  - Cada nivel `L` tiene un **Gear Requirement** (poder/nivel de equipo de referencia).
  - La velocidad a la que la party limpia el nivel `L` en modo Idle escala según la relación `Poder de Party / Gear Req(L)`.
  - **Decisión táctica clave:** Un nivel inferior `L - k` da recompensas base menores por clear, pero si se limpia significativamente más rápido, puede rendir más **materiales/minuto** o **piezas/hora** que el nivel máximo actual.

---

## 4. Pilares de Equipo y Economía (Resumen Inicial)

- **Simplicidad de Slots (3 por héroe = 12 piezas por party):**
  1. **Arma (*Weapon*)**
  2. **Armadura (*Armor*)**
  3. **Trinket (*Trinket*)**
- **Gear Progression:** El poder de cada pieza escala con el nivel de dungeon / nivel de crafteo, impulsando el progreso a través de niveles infinitos.
- **Gear Sets:** Conjuntos temáticos con bonificaciones al equipar varias piezas del mismo set (p. ej. bonus de 2 piezas / 3 piezas por héroe — `[Por definir]`).
- **Gear Craft & Salvage:**
  - **Romper equipo (*Dismantle / Salvage*):** Convierte equipo innecesario en materiales de crafteo.
  - **Crafteo (*Forge*):** Consume materiales para fabricar piezas específicas de slot (y potencialmente sets o mejoras de rareza — `[Por definir]`).

---

## 5. Capa Tycoon — Gestión del Castillo

El componente **Tycoon** se materializa en la gestión y mejora progresiva de las **instalaciones del castillo**, financiadas con recursos obtenidos de las mazmorras e Idle:

- **Herrería / Forja:** Desbloquea y mejora niveles de crafteo, calidad/rarezas y eficiencia de materiales.
- **Barracones / Sala de Entrenamiento:** Potencia a los 5 héroes, entrenamiento pasivo y gestión de ramas/talentos.
- **Almacén / Tesorería Idle:** Amplía capacidad de almacenamiento offline, eficiencia de farmeo y multiplicadores.
- **Automatizaciones (QoL Tycoon):** Desbloqueables progresivos como *auto-salvage* por rareza/nivel de poder, auto-recogida o colas de crafteo.

*(Detalle completo a desarrollar en `05-tycoon-and-progression.md`.)*

---

## 6. Decisiones Cerradas vs. Abiertas

### Decisiones Cerradas
- [x] **Idioma In-Game:** **100% Inglés** para toda la UI, héroes, talentos, habilidades, equipo, sets, edificios, materiales y tooltips.
- [x] **Control en Modo Activo:** Preparación previa (formación/equipo/ramas) + auto-combate táctico con **Ultimates y Pociones activables** (manual o toggle auto).
- [x] **Visualización del Combate (MVP):** **Arena 2D top-down en Canvas** con estética limpia/minimalista.
- [x] **Roster de Héroes:** **5 personajes fijos** — Tank (F), Healer (F), DPS Melee (M), DPS Ranged (F), DPS Mage (F) — con **árbol de talentos de 2 ramas estilo WoW** (solo 1 activa a la vez).
- [x] **Capa Tycoon:** Gestión y mejora de 4 instalaciones del castillo (`Blacksmith`, `Barracks`, `Idle Vault`, `Alchemy Lab`) y desbloqueo de automatizaciones (`Auto-Salvage`, `Auto-Potion`).

### Decisiones Abiertas para los Próximos Documentos
1. **Cierre tras el minuto 3:00 (`Doc 02/03`):** Cuando terminan los 3 minutos de spawn (50/50 mobs ya en arena) y aún quedan enemigos vivos, ¿tienes tiempo libre para rematarlos mientras sobrevivas o hay límite / *Enrage*?
2. **Progresión de Héroes y Puntos de Talento (`Doc 02`):** ¿Los héroes suben de nivel con XP de mazmorras/Idle para ganar puntos de talento, o se desbloquean por hitos de pisos completados / Barracones?
3. **Obtención de Gear Sets (`Doc 04`):** ¿Drops exclusivos de bosses/pisos clave, recetas/blueprints desbloqueables para craftear en la Forja, o ambos?
4. **Progreso Offline en Modo Idle (`Doc 03`):** ¿Cálculo de recompensas offline al cerrar la web/PWA con límite de horas ampliable en el Almacén del Castillo?
5. **Relación de Equipo entre Héroes (`Doc 04`):** ¿El equipo es genérico por slot (Arma/Armadura/Trinket equipable por cualquiera) o tiene afinidad/clase (ej. placas, tela, arco, bastón)?
