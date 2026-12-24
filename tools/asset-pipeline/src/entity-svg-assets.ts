// High-craft 2x HD Inked-Vector SVG illustrations for ALL 6 Monsters & 5 Distinct Town NPCs.
// Monster silhouettes traced closely from docs/concepts/target_monsters.jpg!
// Exported as transparent WebP sprites into apps/client/public/assets/entities/.

export interface EntitySvgSpec {
  id: string;
  filename: string;
  alias: string;
  width: number;
  height: number;
  svg: string;
}

const INK = '#120f1c';

const p = (d: string, fill: string, sw = 5.5) =>
  `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round" style="paint-order:stroke fill"/>`;

const wrap = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="geometricPrecision">${body}</svg>`;

export function buildAllEntitySvgs(): EntitySvgSpec[] {
  return [
    // --- 1. VERDANT SLIME (facing left, glossy emerald with leaf & glowing eyes!) ---
    {
      id: 'verdant_slime',
      filename: 'verdant_slime.webp',
      alias: 'entity_verdant_slime',
      width: 240,
      height: 220,
      svg: wrap(240, 220, `
        <!-- Floating droplets -->
        ${p('M186,74 C194,66 206,74 198,84 C190,90 180,82 186,74 Z', '#75eb6d', 4)}
        ${p('M162,48 C166,42 174,48 168,54 Z', '#99f78a', 3.5)}
        <!-- Glossy translucent teardrop slime dome -->
        ${p('M26,164 C18,118 54,54 114,48 C154,44 198,82 210,140 C216,174 196,198 124,200 C56,202 32,188 26,164 Z', '#4ec959', 6.5)}
        <!-- Core shadow & bottom bounce light -->
        <path d="M126,56 C168,66 202,110 202,158 C196,184 166,196 112,196 C158,182 180,146 168,94 Z" fill="#2c8c3d" opacity="0.72"/>
        <ellipse cx="118" cy="182" rx="68" ry="12" fill="#a8ff96" opacity="0.48"/>
        <!-- Trapped floating leaf inside slime -->
        ${p('M152,140 C168,128 188,136 184,158 C166,164 152,156 152,140 Z', '#2d6e32', 3.2)}
        <path d="M156,144 Q170,148 180,156" stroke="#75c763" stroke-width="2" fill="none"/>
        <!-- Glossy cel specular highlight -->
        <path d="M52,116 C64,82 94,64 118,62 C100,78 84,96 76,120 Z" fill="#e6ffde" opacity="0.88"/>
        <circle cx="48" cy="130" r="6" fill="#e6ffde" opacity="0.82"/>
        <!-- Mischievous glowing eyes -->
        ${p('M58,144 L86,154 L78,166 L54,160 Z', '#fff885', 4)}
        ${p('M102,154 L132,144 L134,160 L108,166 Z', '#fff885', 4)}
        <circle cx="70" cy="154" r="3" fill="${INK}"/>
        <circle cx="118" cy="154" r="3" fill="${INK}"/>
      `),
    },

    // --- 2. BRIAR GOBLIN SCOUT (facing left, hunched leaf-hood, yellow eyes, notched cleaver!) ---
    {
      id: 'briar_goblin',
      filename: 'briar_goblin.webp',
      alias: 'entity_briar_goblin',
      width: 280,
      height: 300,
      svg: wrap(280, 300, `
        <!-- Rear claw hand & legs -->
        ${p('M160,180 L218,176 L228,214 L212,226 L196,214 L196,198 L162,202 Z', '#628a45', 5.5)}
        ${p('M106,222 L134,226 L122,272 L96,282 L84,274 L102,258 Z', '#5b823f', 5.5)}
        ${p('M164,222 L192,220 L206,268 L224,278 L208,286 L184,278 L168,248 Z', '#4d7035', 5.5)}
        <!-- Tattered leather loincloth & stitched pouch belt -->
        ${p('M96,196 L184,196 L198,248 L156,238 L140,256 L118,236 L88,244 Z', '#7a5435', 5.5)}
        ${p('M94,186 L186,186 L182,208 L98,208 Z', '#52341f', 5)}
        <rect x="128" y="186" width="24" height="22" rx="4" fill="#c99c4a" stroke="${INK}" stroke-width="4"/>
        <!-- Hunched torso -->
        ${p('M102,134 L178,134 L182,192 L100,192 Z', '#6b9448', 5.8)}
        <path d="M138,136 L176,136 L180,190 L138,190 Z" fill="#4f7036" opacity="0.7"/>
        <!-- Leaf hood & cape mantle -->
        ${p('M84,114 C104,76 174,78 196,118 L210,148 L168,142 L144,162 L118,142 L78,148 Z', '#4f7a38', 5.8)}
        <!-- Pointed goblin ears & fierce grimacing head -->
        ${p('M108,108 L64,98 L94,126 Z', '#709c4d', 5)}
        ${p('M166,108 L216,96 L182,126 Z', '#5c823f', 5)}
        ${p('M100,98 C100,72 174,72 176,106 L170,136 C158,154 126,156 106,138 Z', '#78a854', 6)}
        ${p('M112,110 L134,116 L130,124 L110,120 Z', '#ffe84d', 3.5)}
        ${p('M146,116 L166,110 L166,120 L146,124 Z', '#ffe84d', 3.5)}
        <path d="M116,136 L154,132" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>
        <!-- Front arm gripping notched crude iron cleaver -->
        ${p('M46,66 L80,62 L92,184 L58,184 Z', '#9ca3b0', 5.8)}
        <path d="M46,66 L64,64 L66,184 L58,184 Z" fill="#dce3ed"/>
        <path d="M52,112 L62,120 L52,128" fill="none" stroke="${INK}" stroke-width="4"/>
        ${p('M46,178 L98,178 L94,194 L50,194 Z', '#4d3a2c', 5)}
        ${p('M66,194 L82,194 L80,224 L64,224 Z', '#593c28', 4.8)}
        ${p('M58,194 L92,190 L96,214 L60,214 Z', '#6b9448', 5)}
      `),
    },

    // --- 3. GNARLROOT WARDEN (Mossy Ancient Treant Boss, facing left!) ---
    {
      id: 'gnarlroot_warden',
      filename: 'gnarlroot_warden.webp',
      alias: 'entity_gnarlroot_warden',
      width: 340,
      height: 360,
      svg: wrap(340, 360, `
        <!-- Massive bark legs / roots -->
        ${p('M96,246 L146,246 L124,334 L72,340 L60,322 L92,300 Z', '#4f3523', 6.5)}
        ${p('M192,246 L246,246 L274,332 L222,342 L202,312 Z', '#422c1d', 6.5)}
        <!-- Towering twisted bark trunk torso -->
        ${p('M76,138 C86,86 244,86 264,142 L252,262 L92,262 Z', '#63432c', 6.8)}
        <path d="M164,104 L256,144 L248,258 L168,258 Z" fill="#422c1d" opacity="0.7"/>
        <!-- Heavy hanging branch arms -->
        ${p('M46,154 L94,146 L86,282 L40,298 L20,276 L46,244 Z', '#5c3d28', 6.2)}
        ${p('M246,146 L298,162 L322,292 L276,304 L254,252 Z', '#4a3120', 6.2)}
        <!-- Lush layered moss & antler boughs crown -->
        ${p('M96,112 L46,36 L98,74 L122,22 L144,72 Z', '#4f3523', 5.8)}
        ${p('M224,112 L286,32 L238,78 L210,18 L194,74 Z', '#4f3523', 5.8)}
        ${p('M44,118 C48,66 132,48 188,68 C248,54 294,84 288,132 C244,160 98,158 44,118 Z', '#3e7a3b', 6.2)}
        <path d="M70,104 C98,70 162,64 218,86 C174,108 118,118 70,104 Z" fill="#70b84b"/>
        <!-- Glowing spirit emerald eyes & bark rune core -->
        ${p('M112,172 L142,182 L134,196 L108,188 Z', '#baff63', 4)}
        ${p('M186,182 L214,172 L218,188 L192,196 Z', '#baff63', 4)}
        ${p('M162,208 L184,232 L162,256 L140,232 Z', '#8cff57', 4.5)}
      `),
    },

    // --- 4. SUNSPIRE SENTINEL (Golden Order Automaton Knight, facing left!) ---
    {
      id: 'sunspire_sentinel',
      filename: 'sunspire_sentinel.webp',
      alias: 'entity_sunspire_sentinel',
      width: 300,
      height: 340,
      svg: wrap(300, 340, `
        <!-- Glowing radiant cape -->
        ${p('M186,112 L248,138 L266,288 L208,266 L174,284 Z', '#2554b8', 6)}
        <!-- Tall ivory-gold armored legs -->
        ${p('M102,216 L144,216 L138,318 L92,318 Z', '#d9e0ee', 6)}
        ${p('M162,216 L204,216 L216,318 L170,318 Z', '#b8c3d9', 6)}
        ${p('M90,300 L144,300 L140,322 L84,322 Z M168,300 L220,300 L222,322 L166,322 Z', '#eab946', 5)}
        <!-- Marble-gold automaton cuirass -->
        ${p('M86,110 L216,110 L196,222 L106,222 Z', '#e3e8f2', 6.5)}
        ${p('M150,114 L212,114 L194,218 L150,218 Z', '#b8c3d9', 0)}
        ${p('M106,120 L196,120 L184,154 L151,170 L118,154 Z', '#eab946', 5)}
        ${p('M151,126 L166,146 L151,166 L136,146 Z', '#4fd4ff', 4)}
        <!-- Broad golden pauldrons -->
        ${p('M60,138 C58,92 106,86 122,124 L112,158 L64,154 Z', '#eab946', 6)}
        ${p('M180,124 C196,86 244,92 242,138 L238,154 L190,158 Z', '#d1a134', 6)}
        <!-- Crested automaton greathelm & azure visor -->
        ${p('M116,64 C116,34 186,34 188,64 L184,114 L120,114 Z', '#e6ebf5', 6.2)}
        ${p('M146,24 L164,40 L158,112 L144,112 Z', '#eab946', 4.8)}
        ${p('M120,76 L176,74 L174,88 L122,88 Z', '#1b2030', 3.5)}
        ${p('M126,78 L166,78 L164,84 L128,84 Z', '#4fe0ff', 2.5)}
        <!-- Radiant halberd left -->
        ${p('M48,18 L72,62 L62,102 L44,82 L32,122 L28,58 Z', '#f0f5ff', 5.5)}
        ${p('M48,88 L60,88 L62,318 L50,318 Z', '#eab946', 5)}
      `),
    },

    // --- 5. DREADKEEP REVENANT (Skeletal Knight traced from target_monsters.jpg!) ---
    {
      id: 'dread_skeleton',
      filename: 'dread_skeleton.webp',
      alias: 'entity_dread_skeleton',
      width: 320,
      height: 350,
      svg: wrap(320, 350, `
        <!-- Tattered dark violet cloak sweeping right -->
        ${p('M162,114 L268,144 L298,250 L256,238 L266,288 L216,258 L194,296 L154,264 Z', '#493159', 6)}
        <path d="M180,126 L262,150 L286,238 L212,248 Z" fill="#2c1d38" opacity="0.65"/>
        <!-- Battered dark obsidian plate greaves & boots -->
        ${p('M108,218 L146,218 L134,316 L88,332 L78,318 L104,296 Z', '#464257', 6)}
        ${p('M170,218 L206,218 L228,322 L248,334 L196,332 L176,296 Z', '#383447', 6)}
        <!-- Tattered purple waist cloth & skull belt -->
        ${p('M114,200 L204,200 L214,274 L172,256 L156,282 L134,256 L104,272 Z', '#553a69', 5.8)}
        ${p('M112,188 L208,188 L204,208 L116,208 Z', '#635c75', 5)}
        ${p('M160,184 L174,198 L160,212 L146,198 Z', '#9992ab', 4)}
        <!-- Ribbed obsidian skeletal knight cuirass -->
        ${p('M104,116 L214,116 L196,196 L122,196 Z', '#4b455c', 6.5)}
        <path d="M126,144 L192,144 M130,162 L188,162 M134,180 L184,180" stroke="${INK}" stroke-width="4.5"/>
        <!-- Spiked menacing pauldrons -->
        ${p('M66,144 L76,92 L96,74 L112,102 L124,142 L74,158 Z', '#524b63', 6)}
        ${p('M194,142 L208,100 L226,70 L246,96 L256,144 L244,160 Z', '#423c52', 6)}
        <!-- Crowned Skull head + glowing cyan eye sockets! -->
        ${p('M124,52 L134,22 L148,44 L160,16 L174,44 L188,24 L196,52 L196,86 L124,86 Z', '#544e66', 5.8)}
        ${p('M128,62 C128,46 186,46 186,68 L182,102 L172,116 L142,116 L132,102 Z', '#e2dfd8', 5.8)}
        <ellipse cx="144" cy="80" rx="8" ry="10" fill="${INK}"/>
        <ellipse cx="170" cy="80" rx="8" ry="10" fill="${INK}"/>
        <circle cx="144" cy="80" r="4.5" fill="#47fff0"/>
        <circle cx="170" cy="80" r="4.5" fill="#47fff0"/>
        <path d="M144,104 L170,104 M150,99 L150,110 M158,99 L158,110 M165,99 L165,110" stroke="${INK}" stroke-width="3"/>
        <!-- Menacing notched greatsword angled forward-left -->
        ${p('M16,258 L64,196 L154,192 L162,216 L76,226 L22,272 Z', '#9ca5b8', 6)}
        <path d="M22,262 L70,206 L152,202" fill="none" stroke="#dce4f2" stroke-width="4"/>
        ${p('M144,174 L168,180 L178,228 L154,234 Z', '#59526b', 5.2)}
        ${p('M168,200 L216,196 L214,214 L168,218 Z', '#382a33', 4.8)}
      `),
    },

    // --- 6. MALAKOR, ARCHITECT OF THE FRACTURE (3-Phase Raid Boss traced from target_monsters.jpg!) ---
    {
      id: 'malakor_rift_boss',
      filename: 'malakor_rift_boss.webp',
      alias: 'entity_malakor_rift_boss',
      width: 480,
      height: 460,
      svg: wrap(480, 460, `
        <!-- Tail sweeping right -->
        ${p('M316,328 C372,336 426,312 456,280 C432,332 390,370 318,366 Z', '#3e2d52', 6.8)}
        <!-- Massive Tattered Dragon-Construct Wings with glowing magenta fracture veins -->
        ${p('M186,164 L96,42 L18,176 C68,166 86,216 94,258 C134,218 164,216 190,236 Z', '#3b254f', 7)}
        <path d="M182,164 L96,48 L48,166 M142,118 L94,244" fill="none" stroke="#241630" stroke-width="7"/>
        <path d="M116,144 L96,178 L112,206 M148,118 L138,162" stroke="#ff388c" stroke-width="5" fill="none" stroke-linecap="round"/>
        ${p('M292,164 L394,26 L464,196 C414,182 392,232 384,274 C344,234 316,228 290,248 Z', '#472c5e', 7)}
        <path d="M296,164 L390,34 L434,188 M338,118 L384,256" fill="none" stroke="#261733" stroke-width="7"/>
        <path d="M366,148 L386,184 L368,216 M342,114 L354,164" stroke="#ff388c" stroke-width="5" fill="none" stroke-linecap="round"/>
        <!-- Heavy armored obsidian dragon legs -->
        ${p('M164,284 L218,284 L204,398 L142,418 L132,398 L168,376 Z', '#48385c', 6.8)}
        ${p('M258,284 L314,284 L334,404 L360,420 L292,420 L264,376 Z', '#382a4a', 6.8)}
        <!-- Massive plated obsidian chest & blazing Fracture Core! -->
        ${p('M146,166 L326,166 L300,304 L172,304 Z', '#453459', 7)}
        <path d="M236,168 L322,168 L296,302 L236,302 Z" fill="#2d1f3d" opacity="0.72"/>
        <!-- Blazing magenta-crimson chest cracks & core star -->
        <path d="M180,196 L236,232 L292,196 M236,232 L236,294 M200,262 L236,240 L272,262" fill="none" stroke="#ff2e7a" stroke-width="7" stroke-linecap="round"/>
        ${p('M236,196 L256,226 L236,256 L216,226 Z', '#ff8cd1', 4)}
        <!-- Armored muscular arms with glowing crack runes -->
        ${p('M112,174 L164,174 L152,292 L106,312 L84,288 L112,258 Z', '#523e69', 6.8)}
        <path d="M126,204 L138,248 L118,274" stroke="#ff388c" stroke-width="5" fill="none" stroke-linecap="round"/>
        ${p('M312,174 L368,174 L394,296 L354,320 L328,288 Z', '#3b2b4d', 6.8)}
        <path d="M352,204 L344,248 L364,274" stroke="#ff388c" stroke-width="5" fill="none" stroke-linecap="round"/>
        <!-- Fierce horned obsidian dragon head facing left -->
        ${p('M198,92 L176,34 L222,74 Z', '#5c4675', 6)}
        ${p('M248,92 L296,30 L274,82 Z', '#47345e', 6)}
        ${p('M146,120 L196,76 L266,84 L286,136 L248,174 L172,176 L138,144 Z', '#4e3c63', 7)}
        <!-- Glowing crimson jaw fangs & eyes -->
        <polygon points="154,142 198,146 184,164 156,158" fill="#17091f"/>
        <path d="M160,146 L168,158 M174,146 L180,158" stroke="#ff7ec8" stroke-width="3"/>
        ${p('M186,112 L214,122 L206,134 L182,124 Z', '#ff4785', 3.5)}
        ${p('M232,122 L252,114 L250,126 L232,132 Z', '#ff4785', 3.5)}
      `),
    },

    // --- 5 DISTINCT TOWN NPC SILHOUETTES (replacing identical rectangle NPCs!) ---
    {
      id: 'npc_rowan',
      filename: 'npc_rowan.webp',
      alias: 'entity_npc_rowan',
      width: 190,
      height: 270,
      svg: wrap(190, 270, `
        <!-- Captain Rowan: Noble Hearthspire Knight Captain with broadsword planted -->
        ${p('M66,184 L118,184 L114,256 L62,256 Z', '#8f242c', 5.5)}
        ${p('M48,108 L138,108 L124,196 L64,196 Z', '#c9383c', 6)}
        ${p('M58,112 L128,112 L120,136 L93,148 L66,136 Z', '#f0be4a', 4.8)}
        ${p('M34,122 C34,88 70,86 72,118 L66,144 L34,140 Z', '#f0be4a', 5.5)}
        ${p('M114,118 C116,86 152,88 152,122 L150,140 L120,144 Z', '#d4a336', 5.5)}
        ${p('M136,128 L152,128 L150,256 L138,256 Z', '#cad4e6', 5)}
        ${p('M124,124 L166,124 L162,138 L126,138 Z', '#f0be4a', 4.5)}
        ${p('M66,54 C66,24 120,24 120,56 L116,96 C108,108 78,108 70,96 Z', '#f0c59c', 5.8)}
        ${p('M60,52 C68,22 118,18 126,52 L114,48 L96,60 L78,46 Z', '#5c3c28', 5.5)}
        <circle cx="84" cy="70" r="4" fill="${INK}"/><circle cx="104" cy="70" r="4" fill="${INK}"/>
      `),
    },
    {
      id: 'npc_sera',
      filename: 'npc_sera.webp',
      alias: 'entity_npc_sera',
      width: 190,
      height: 270,
      svg: wrap(190, 270, `
        <!-- Sera (Color Salon): Stylish arcane seamstress with flowing violet dress & floating mirror -->
        ${p('M60,126 L126,126 L150,254 L94,242 L40,254 Z', '#8738b8', 6)}
        ${p('M68,128 L118,128 L112,240 L74,240 Z', '#f0a6de', 4)}
        ${p('M62,102 L124,102 L118,142 L68,142 Z', '#9e47d4', 5.8)}
        <!-- Floating golden salon mirror -->
        ${p('M146,104 C162,104 172,118 170,136 C168,154 156,162 146,162 C136,162 126,154 126,136 C126,118 134,104 146,104 Z', '#f2c852', 4.5)}
        <ellipse cx="148" cy="133" rx="14" ry="20" fill="#a8efff"/>
        ${p('M68,48 C68,20 118,20 118,52 L114,90 C106,102 80,102 72,90 Z', '#f5ccb0', 5.5)}
        ${p('M56,74 C52,22 124,12 132,68 L118,118 L108,82 L110,50 L74,56 L66,112 Z', '#d9489c', 5.5)}
        <circle cx="84" cy="68" r="3.8" fill="${INK}"/><circle cx="102" cy="68" r="3.8" fill="${INK}"/>
      `),
    },
    {
      id: 'npc_orin',
      filename: 'npc_orin.webp',
      alias: 'entity_npc_orin',
      width: 190,
      height: 270,
      svg: wrap(190, 270, `
        <!-- Vaultkeeper Orin: Dignified royal-blue robed banker holding golden ledger & vault key -->
        ${p('M50,104 L138,104 L148,256 L42,256 Z', '#1e4294', 6)}
        ${p('M84,104 L106,104 L112,256 L78,256 Z', '#f0c352', 4.5)}
        <!-- Tall ornate key staff -->
        ${p('M152,82 L164,82 L162,254 L152,254 Z', '#eab946', 4.8)}
        <circle cx="158" cy="70" r="18" fill="none" stroke="#eab946" stroke-width="8"/>
        ${p('M68,48 C68,22 120,22 120,52 L116,96 L72,96 Z', '#edc29d', 5.5)}
        <!-- Flowing white beard & royal cap -->
        ${p('M70,76 L118,76 L108,128 L94,142 L80,128 Z', '#dce4f0', 5)}
        ${p('M58,46 C68,16 124,16 130,46 Z', '#254fa8', 5.5)}
        <circle cx="84" cy="64" r="3.6" fill="${INK}"/><circle cx="104" cy="64" r="3.6" fill="${INK}"/>
      `),
    },
    {
      id: 'npc_garrick',
      filename: 'npc_garrick.webp',
      alias: 'entity_npc_garrick',
      width: 210,
      height: 270,
      svg: wrap(210, 270, `
        <!-- Garrick (Forge & Merge): Broad-shouldered bearded blacksmith with leather apron & hammer -->
        ${p('M60,180 L146,180 L140,256 L66,256 Z', '#47362b', 6)}
        ${p('M48,104 L158,104 L150,236 L58,236 Z', '#784e2e', 6.2)}
        ${p('M64,104 L142,104 L138,168 L68,168 Z', '#a85a32', 4.5)}
        <!-- Heavy warhammer held over shoulder -->
        ${p('M152,44 L196,44 L194,88 L150,88 Z', '#757e91', 5.5)}
        ${p('M166,88 L178,88 L174,230 L164,230 Z', '#5e3c22', 5)}
        ${p('M74,48 C74,22 132,22 132,54 L128,96 L78,96 Z', '#ebb88f', 5.8)}
        ${p('M74,76 L132,76 L122,126 L103,138 L84,126 Z', '#8f4726', 5.5)}
        <circle cx="92" cy="64" r="4" fill="${INK}"/><circle cx="114" cy="64" r="4" fill="${INK}"/>
      `),
    },
    {
      id: 'npc_pip',
      filename: 'npc_pip.webp',
      alias: 'entity_npc_pip',
      width: 170,
      height: 200,
      svg: wrap(170, 200, `
        <!-- Pip (Inn & World Portal): Cute hooded fantasy forest sprite / guide creature! -->
        ${p('M48,144 L76,144 L74,186 L46,186 Z M94,144 L122,144 L124,186 L96,186 Z', '#6b472b', 5)}
        ${p('M34,86 L136,86 L146,166 L85,152 L24,166 Z', '#218c6b', 5.8)}
        <!-- Glowing travel orb staff -->
        ${p('M138,76 L150,76 L146,186 L136,186 Z', '#6e4425', 4.8)}
        <circle cx="144" cy="62" r="16" fill="#5eead4" stroke="${INK}" stroke-width="5"/>
        <!-- Cute pointed hood & furry ears -->
        ${p('M42,58 L20,26 L62,48 Z M128,58 L150,26 L108,48 Z', '#1a6e54', 5.2)}
        ${p('M46,56 C46,24 124,24 124,56 L122,102 L48,102 Z', '#f7dfb8', 5.8)}
        ${p('M40,56 C48,18 122,18 130,56 C108,42 62,42 40,56 Z', '#218c6b', 5.5)}
        <circle cx="72" cy="74" r="5.5" fill="${INK}"/><circle cx="98" cy="74" r="5.5" fill="${INK}"/>
        <circle cx="70" cy="71.5" r="2" fill="#ffffff"/><circle cx="96" cy="71.5" r="2" fill="#ffffff"/>
      `),
    },
  ];
}
