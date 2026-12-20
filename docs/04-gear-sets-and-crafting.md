# 04 — Equipo (Gear), Rarezas, Gear Sets y Crafteo

## 1. Principios del Sistema de Equipo

- **Simplicidad estructural:** Solo **3 slots por héroe** (**Arma**, **Armadura**, **Trinket**) → `12 piezas equipadas` en la party activa (`15` si equipas también al 5.º héroe).
- **Universalidad sin fricción:** Cualquier héroe puede equipar cualquier Arma, Armadura o Trinket. La identidad de build nace de **qué combinación de stats** y **qué Gear Set** equipas a cada héroe.
- **Profundidad de itemización:** Combinar valores **absolutos (`+X`)** y **porcentuales (`+X%`)**, junto con las reglas únicas de cada slot, las **4 rarezas** y los **Gear Sets**, genera decisiones de optimización muy ricas sin complicar la interfaz móvil.

---

## 2. Los 3 Slots y sus Reglas Especiales

| Slot | Stat Implícito Fijo | Afijos por Rareza | Identidad de Optimización |
| :--- | :--- | :--- | :--- |
| **Arma** (*Weapon*) | **`+1` stat fijo: `Weapon Damage`** *(valor absoluto escalado por `iLvl` y rareza)* | `N` stats aleatorios *(absolutos o `%`)* | Fuente principal del daño base; clave para DPS y poder de curación de Healer. |
| **Armadura** (*Armor*) | **`+1` stat fijo: `Base Armor`** *(valor absoluto escalado por `iLvl` y rareza, simétrico al Arma)* | `N` stats aleatorios *(absolutos o `%`)* | Base garantizada de mitigación + stats híbridos (Stamina, Armor, velocidades o daño). |
| **Trinket** (*Trinket*) | Ninguno | **`N` stats SIEMPRE en `%`** *(ej. `+20% Armor`, `+14% Attack Damage`, `+15% Casting Speed`)* | Multiplicador de endgame; escala brutalmente con los stats absolutos del Arma, la Armadura y los Barracones. |

---

## 3. Rarezas y Cantidad de Stats

El sistema cuenta con **4 rarezas** claramente diferenciadas por color y número de líneas de stats (afijos):

| Rareza | Color UI | Afijos (`N`) | Total líneas en Arma / Armadura *(+1 implícito)* | Total líneas en Trinket *(100% `%`)* | Multiplicador de calidad de roll |
| :--- | :--- | :-: | :-: | :-: | :-: |
| **Blue** *(Raro)* | `#3B82F6` (Azul) | **2 stats** | `1 implícito + 2 = 3` | `2` | `1.00×` |
| **Epic** *(Épico)* | `#A855F7` (Morado) | **3 stats** | `1 implícito + 3 = 4` | `3` | `1.15×` |
| **Legendary** *(Legendario)* | `#F59E0B` (Dorado) | **4 stats** | `1 implícito + 4 = 5` | `4` | `1.35×` |
| **Mystic** *(Místico)* | `#EF4444` / `#EC4899` (Carmesí/Prisma) | **5 stats** | `1 implícito + 5 = 6` | `5` | `1.60×` |

### Distribución de Rarezas por Progresión de Piso (Propuesta Base)

Conforme subes pisos (y mejoras la **Herrería** en el Castillo), mejora la calidad de los drops:

| Tramo de Pisos | Blue | Epic | Legendary | Mystic |
| :--- | :-: | :-: | :-: | :-: |
| **Pisos 1 – 9** | `75%` | `22%` | `3%` | `0%` |
| **Pisos 10 – 19** | `55%` | `32%` | `11%` | `2%` |
| **Pisos 20 – 39** | `35%` | `38%` | `21%` | `6%` |
| **Pisos 40+** *(y escala suavemente)* | `20%` | `35%` | `30%` | `15%` |

*(En **Pisos ×5** y **Pisos ×10**, las probabilidades de Epic/Legendary/Mystic reciben un bono adicional.)*

---

## 4. Pool de Stats (Absolutos y Porcentuales)

Todos los slots pueden rolear cualquiera de los **5 stats básicos** del juego:

1. **Attack Damage** (`+X` o `+X%`)
2. **Stamina** (`+X` o `+X%`)
3. **Attack Speed** (`+X` rating o `+X%`)
4. **Casting Speed** (`+X` rating o `+X%`)
5. **Armor** (`+X` o `+X%`)

### Reglas de Generación de Afijos (Clean Rolling)
- **Arma y Armadura:** Cada afijo elige uno de los 5 stats y decide si sale en formato **Absoluto** (p. ej. `60%`) o **Porcentual** (p. ej. `40%`).
- **Trinket:** Cada afijo elige uno de los 5 stats y sale **siempre en formato Porcentual (`%`)**, con rangos porcentuales más altos que en Arma/Armadura (p. ej. `+12%` a `+25%` Armor/Stamina/AD según rareza) para darle verdadera identidad de pieza multiplicadora.
- **Sin duplicados exactos en una misma pieza:** Una misma pieza no puede rolear dos veces el mismo `(stat + tipo)`, pero **sí** puede rolear su versión plana y su versión porcentual en la misma pieza (ej. `+45 Attack Damage` y `+12% Attack Damage` en una Arma Legendaria — ¡un *god roll* muy satisfactorio!).
- **¿Cómo se combinan los valores absolutos y porcentuales?**
  $$\text{StatFinal} = \left(\text{BaseHéroe} + \sum \text{Flat}\right) \times \left(1 + \sum \text{Percent}\right)$$
  - *Nota para `Attack Speed` y `Casting Speed`:* El valor absoluto actúa como *Speed Rating* escalado por nivel (`+rating` convertido a `%` con rendimientos decrecientes) y el `%` suma directamente al multiplicador de velocidad, con un cap razonable (p. ej. `3.0×` velocidad máx.) para mantener el combate fluido en Canvas.

### Cálculo de Gear Score (`GS`)
Cada pieza calcula un **Gear Score (`GS`)** transparente que permite:
1. Comparar de un vistazo en móvil si una pieza nueva mejora el poder (`▲ +42 GS` en verde / `▼ -15 GS` en rojo).
2. Sumar el `PartyGS` de los 4 héroes activos para determinar el **Idle Clear Speed** frente al `GearReq(L)` del piso.

Fórmula orientativa:
$$\text{ItemGS} = \text{BasePower}(\text{iLvl}) \times \text{RarityMult} \times \text{RollQuality}(0.85\text{–}1.15) \times \text{SetBonusFactor}$$

---

## 5. Sistema de Gear Sets

### 5.1 Cómo se Consiguen los Gear Sets
- **Fuente de Recetas:** Los **Grandes Bosses cada 10 pisos (`Piso 10, 20, 30, 40, 50...`)** tienen una **probabilidad de drop de Receta de Set** (*Set Blueprint / Recipe*).
- **Desbloqueo permanente:** Una vez obtienes una receta, queda aprendida permanentemente en tu **Forja del Castillo** (no se vuelve a consumir).
- **Escalado infinito de Recetas:** Cuando crafteas una pieza de una receta ya desbloqueada, la pieza se fabrica al **`iLvl` actual de tu progreso** (p. ej. tu piso más alto completado o nivel de Herrería). Así, el Set del Piso 10 sigue siendo totalmente viable si lo recrafteas al llegar al Piso 70 u 80.
- **Fabricación:** Para craftear una pieza de Set en la Forja necesitas **Materiales de Crafteo** + **Esencias de Boss** (que caen en pisos ×10).

### 5.2 Activación de Bonificaciones (Adaptado a 3 Slots)
Como cada héroe equipa **3 piezas** (Arma, Armadura, Trinket), cada Gear Set tiene **dos umbrales de activación**:
- **Bonus (2/3):** Se activa al equipar 2 piezas del mismo Set (permite mantener un Trinket o Arma *god roll* fuera de set si prefieres).
- **Bonus (3/3):** Efecto definitorio de build al completar las 3 piezas del Set en ese héroe.

### 5.3 Catálogo Inicial de Gear Sets (Pisos 10 a 50 — Copy In-Game en Inglés)

| Floor Boss | Set Name | Ideal Role | 2-Piece Bonus (2/3) | 3-Piece Bonus (3/3) |
| :-: | :--- | :--- | :--- | :--- |
| **Floor 10** | **Bastion's Aegis** | Tank / Off-tank | `+20% Armor` and `+15% Stamina` | Every `8s` in combat, gain a `15% Max HP` Shield and emit an AoE **Taunt** pulse. |
| **Floor 20** | **Sacred Dawn** | Healer / Support | `+18% Casting Speed` and `+15% Attack Damage` | Heals grant a Shield equal to `20%` of the amount healed and `+10% Attack Speed` for `4s`. |
| **Floor 30** | **Crimson Fang** | DPS Melee / Ranged | `+20% Attack Speed` and `+15% Attack Damage` | Every `5th` attack deals `180%` damage and heals the wearer for `6%` of damage dealt. |
| **Floor 40** | **Arcane Ash** | DPS Mage / AoE | `+20% Casting Speed` and `+18% Attack Damage` | Skills apply **Burn** (`35% AD` over `3s`); burning enemies explode in AoE on death. |
| **Floor 50** | **Sovereign's Banner** | Flex Support / Party | `+15% Stamina` and `+15% Attack/Casting Speed` | Party Aura: All allies gain `+12% Attack Damage` and `+10% Armor` (does not stack). |

> **Más allá del Piso 50 (`Pisos 60, 70, 80...`):** Se pueden introducir nuevos Sets en fases posteriores o desbloquear **Recipe Masteries (Tier II / III)** que potencian los bonos de los Sets existentes al avanzar en pisos profundos.

---

## 6. Economía de Materiales, Desmantelamiento (Salvage) y Crafteo

### 6.1 Tipos de Materiales (Nombres In-Game en Inglés)

Para evitar un inventario lleno de 30 minerales distintos, el MVP usa **4 recursos claros**:

| Material (In-Game) | Fuente Principal | Uso |
| :--- | :--- | :--- |
| **Iron Shards** | Recompensa de todos los pisos + **Salvage Blue** (y algo en superiores) | Standard Forge, mejoras iniciales del Castillo. |
| **Arcane Dust** | Pisos 10+ + **Salvage Epic** (y superiores) | Refined/Master Forge, mejoras medias del Castillo. |
| **Star Cores** | Pisos 20+ + **Salvage Legendary / Mystic** | Master Forge (`Legendary+` / `Mystic`), mejoras avanzadas del Castillo. |
| **Boss Essence** | **Pisos ×10** (y menor chance en ×5) | Requisito especial para craftear piezas de **Gear Set** en la Forja. |

### 6.2 Desmantelamiento (Romper Equipo / Salvage)
- Romper una pieza devuelve materiales según su **Rareza** y escalados por su **`iLvl`** (para que romper piezas de pisos altos siempre compense).
- **Retorno de Crafteo:** Romper una pieza crafteada devuelve aprox. el **35–45%** de su coste en materiales (fomenta reciclar sin crear bucles infinitos gratuitos).
- **QoL Tycoon — Auto-Salvage:** En la Herrería/Castillo se desbloquean reglas automáticas como *"Romper automáticamente todo equipo Blue"* o *"Romper automáticamente piezas sin Set por debajo de X GS"*, convirtiendo automáticamente el farmeo Idle en flujo limpio de materiales.

### 6.3 La Forja (Gear Craft)

En la Forja el jugador puede realizar **dos tipos de crafteo**:

1. **Crafteo Estándar (por Slot):**
   - Eliges el slot exacto (**Arma**, **Armadura** o **Trinket**) → elimina la frustración de necesitar un Trinket y que no caiga.
   - Se fabrica al **`iLvl` máximo desbloqueado** (o el máximo que permita tu nivel de Herrería).
   - Eliges el **Tier de Forja** según materiales disponibles:
     - *Forja Estándar* (Hierro): garantiza `Blue+` (con chance de `Epic`/`Legendary`).
     - *Forja Refinada* (Hierro + Polvo Arcano): garantiza `Epic+` (con chance de `Legendary`/`Mystic`).
     - *Forja Maestra* (Polvo Arcano + Núcleo Estelar): garantiza `Legendary+` (con mayor chance de `Mystic`).

2. **Crafteo de Gear Set (por Receta):**
   - Eliges una **Receta de Set desbloqueada** + el **Slot** (Arma, Armadura o Trinket).
   - Consume materiales + **Esencia de Boss**.
   - Garantiza rareza mínima **`Epic+`** (con buena probabilidad de `Legendary` y `Mystic`, mejorable con el nivel de Herrería) y sale al **`iLvl` actual** para que nunca quede obsoleto.

---

## 7. Decisiones Cerradas de este Documento

- [x] **Tríada simétrica de Slots:** Arma (`+1 Weapon Damage` implícito + `N` afijos), Armadura (`+1 Base Armor` implícito + `N` afijos), Trinket (`N` afijos **siempre en `%`**).
- [x] **Rarezas cerradas:** Blue (`2`), Epic (`3`), Legendary (`4`), Mystic (`5`).
- [x] **Recetas de Gear Set:** Caen en Bosses cada 10 pisos (Activo `25%` / Idle `8%` + *Pity*), se desbloquean permanentemente y **escalan automáticamente al `iLvl` de tu progreso actual** al craftearlas en la Forja.
- [ ] **Post-MVP (Backlog):** Reroll / Encantamiento de 1 stat específico en piezas Legendary/Mystic en la Forja.
