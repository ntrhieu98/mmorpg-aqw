# Hero art prompt kit

Fixed prompts for painting the hero with Nano Banana 3, one master picture first and then one part at a time.
Copy a block as it is and replace only the `{SLOTS}`. The style decision is in `docs/adr/0005-painted-style.md`.

| Who | Does |
|---|---|
| You, in Nano Banana 3 | Run the prompts, attach the images, download the PNG |
| Helper agent (Muse or another) | Fills in the slots, looks at each result, says redo or keep (block 5) |
| Claude Code in this repo | Checks files, builds the recolour mask, attaches parts to the skeleton |

Only Nano Banana 3 paints. Two image models in one hero give two styles.

## Order

1. **Master**: prompt 1 until you like it. Save as `painted/master.png`. **Stop until you approve it.**
2. **Trial**: prompt 2 for parts 21, 33, 37 and 39 (chest and the near arm). They go on the skeleton first, because the shoulder and elbow are where this method can fail.
3. **The rest** of the table, only after the trial moves well.

## Settings

- Aspect ratio **1:1**. Resolution 2K for the master, 1K for parts. Thinking level high, if it is offered.
- Transparent background **on**, if there is a switch. If there is none, or the result is not transparent, replace the prompt's `BACKGROUND` line with:
  `BACKGROUND: one flat, even, pure green (#00FF00) with no shading. No green anywhere on the subject.`
- Start a **new chat for every part** and attach the same images again. Do not build on the previous part's result, or the style drifts.

## 1. Master character

Attach, in this order:
1. `guides/master_pose.png`
2. `aqw-rea-painted/handoff-local/mau-mot-base-ba-bo-giap-B.webp`

```text
Paint one finished 2D game character: an original young knight for a side-view fantasy browser MMORPG.

IMAGE 1 is the layout. Copy its pose, body proportions (about 5 heads tall), facing direction, position and size in the frame, and which piece of equipment sits where. Do not copy its flat vector drawing style.
IMAGE 2 is the painting style. Use the leftmost knight for the brushwork, materials, level of detail, face and hair. Do not copy its taller proportions, its background, its long white coat or the glow on its sword.

STYLE: rich hand-painted fantasy illustration. Three clear steps of shading: base colour, warm shadow, sunlit highlight. Warm key light from the upper left, thin golden rim light. Thin dark brown contour, slightly heavier around the silhouette. Large readable shapes that still work when the character is 180 pixels tall.

SUBJECT: ivory plate armour with worn metal edges; oversized layered shoulder plate on the near arm; crimson cloth collar, belt cloth and flowing cape with torn gold-trimmed hem; gold trim on the plates; cyan gems; dark brown gloves and belt; dark blue-grey undersuit at the joints; messy brown hair; blue eyes, calm determined face. The near hand holds a steel greatsword low, pointing forward and down.

FAR SIDE: the far arm and far leg are painted in full colour with the same detail and brightness as the near ones. Never a black or dark silhouette.

COLOUR RULES: crimson only on cloth, gold only on trim, cyan only on gems, ivory on plates.

FRAMING: whole figure visible, nothing cropped, same position and scale as IMAGE 1. Do not re-center, enlarge or crop.

BACKGROUND: isolated on a transparent background.

EXCLUDE: text, logo, signature, ground, cast shadow on the ground, magic effects, glow around the sword, second character, any design from an existing game.
```

Keep it when all are true:
- Head to body is about 1:5, and both legs, both arms and the sword can be read at 180 px tall.
- The far arm and leg have full colour.
- Pose and sword angle match the guide.
- The hand has a normal shape and really holds the grip.

## 2. One part

Attach, in this order:
1. `guides/{FILE}`
2. `painted/master.png`

```text
Repaint one separate body part of a 2D cutout game character.

IMAGE 1 is the exact shape, position, angle and size of the part. IMAGE 2 is the finished character: take the design, materials, colours, light and brushwork from it.

PART: {PART}

TASK: repaint IMAGE 1 in the painted style of IMAGE 2. Output only this one part, alone. Keep the outline of IMAGE 1 at its exact original pixel coordinates and scale. Do not re-center, rotate, enlarge or crop. Small painted details may cross the outline slightly.

COMPLETE PART: other parts will cover some of it in the game, but paint every area of it fully, including the areas that are hidden in IMAGE 2. No holes, no cut edges, no fading out. Where the limb has round ends, keep them round and fully painted, because they overlap the next part at the joint.

STYLE: hand-painted, three clear steps of shading, warm light from the upper left, thin golden rim light, thin dark brown contour.

COLOUR RULES: crimson only on cloth, gold only on trim, cyan only on gems, ivory on plates.

BACKGROUND: isolated on a transparent background.

EXCLUDE: the rest of the body, any other part, text, cast shadow, glow, magic effects.
```

Save the result as `painted/{FILE}`, with exactly the same file name as the guide.

### Slots: Vanguard set (23 parts)

| `{FILE}` | `{PART}` |
|---|---|
| **Trial** | |
| `21_armor_vanguard_trunk.png` | the torso without arms, neck or legs: ivory breastplate with gold trim, gold crest with a cyan gem, crimson collar, plated belly, dark undersuit below the waist |
| `33_armor_vanguard_upperArmL.png` | the near upper arm: dark undersuit sleeve with one ivory plate, round at the shoulder and at the elbow |
| `37_armor_vanguard_forearmL.png` | the near forearm: ivory elbow plate, ivory bracer, gold cuff, and a closed dark brown glove as if gripping a sword handle, without the sword |
| `39_armor_vanguard_torso.png` | the oversized near shoulder plate: layered ivory plates, gold rims, crimson inlay with a cyan gem, small gold neck guard, without the arm |
| **Head** | |
| `29_body_head.png` | the bald head without hair or neck: young man's face with blue eyes, calm and determined, one ear, skin fully painted over the skull |
| `30_hair_front_hair.png` | only the front hair: messy brown fringe and top of the hair, without face or head |
| `03_hair_back_hair.png` | only the back hair: messy brown hair that lies behind the head and neck, in shade, without face or head |
| `20_body_head.png` | the bare neck only: a short column of skin in the shade of the chin |
| `31_helm_vanguard_plumed_head.png` | a closed steel knight helm with a gold centre ridge, dark eye slit, faint cyan eyes, without the plume |
| `02_helm_vanguard_plumed_hair.png` | only the crimson helmet plume, swept backward, without the helm |
| **Cape and weapon** | |
| `00_cape_vanguard_royal_cape.png` | only the crimson cape seen from the side, falling from the shoulders and flowing back, torn hem with gold trim |
| `35_weapon_vanguard_greatsword_sword.png` | only the greatsword: steel blade with cyan gems, gold crossguard, dark leather grip, without a hand and without glow |
| **Hips and near leg** | |
| `25_armor_vanguard_hips.png` | the dark leather belt with a gold buckle and the crimson front cloth with gold trim hanging from it |
| `24_armor_vanguard_thighL.png` | the near hip plate: one ivory plate with a gold lower rim |
| `14_armor_vanguard_thighL.png` | the near thigh: dark undersuit with an ivory plate, round at the hip and at the knee |
| `16_armor_vanguard_shinL.png` | the near shin: ivory knee plate with gold rim, small crimson cloth under it, ivory greave, gold ankle band, without the foot |
| `15_armor_vanguard_footL.png` | the near boot: ivory plated boot with a dark sole, flat on the ground |
| **Far side, full colour** | |
| `04_armor_vanguard_shieldArm.png` | the whole far arm in full colour: dark undersuit upper arm, ivory bracer, gold cuff, relaxed dark brown glove |
| `05_armor_vanguard_torso.png` | the far shoulder plate in full colour: rounded ivory plate with a gold rim, without the arm |
| `23_armor_vanguard_thighR.png` | the far hip plate in full colour: one ivory plate with a gold lower rim |
| `08_armor_vanguard_thighR.png` | the far thigh in full colour: dark undersuit with an ivory plate, round at the hip and at the knee |
| `10_armor_vanguard_shinR.png` | the far shin in full colour: gold knee plate, ivory greave, gold ankle band, without the foot |
| `09_armor_vanguard_footR.png` | the far boot in full colour: ivory plated boot with a dark sole, flat on the ground |

The other 18 guides are the Arcanist set. Its table is written after the Vanguard works.

## 3. Fix one thing

Same chat, on the result you want to fix.

```text
Edit this image. Change only this: {WHAT IS WRONG AND HOW IT SHOULD LOOK}.
Keep everything else identical: outline, position, size, colours, brushwork, light and transparent background. Do not re-center, enlarge or crop.
```

After two failed fixes, start again from prompt 2 in a new chat.

## 4. Common faults

| Fault | Text for prompt 3 |
|---|---|
| Neighbouring parts appear | Remove everything except {PART}. Leave the removed area empty. |
| Hole or cut edge at a joint | Paint the {upper / lower} end as a complete round shape with the same material. |
| Looks like flat vector art | Replace the flat fills with painted brushwork and three steps of shading, as in the character picture. |
| Too dark on the far side | Paint it as bright as the near side, in full ivory and gold. |
| Moved or resized | Do not fix. Run prompt 2 again in a new chat. |

## 5. Instructions for the helper agent

Give the agent this block together with this file, the `guides` folder and, later, `painted/master.png`.

```text
You assist me with hero art for my game. Follow the attached PROMPTS.md exactly.

You do:
- Go through the parts in the order of the file, one at a time.
- For each part, give me the full prompt 2 with {PART} filled in, the two files to attach and the file name to save as.
- When I send a result, compare it with the guide and master.png and check: only this part is visible; same outline, position, angle and size; no holes or cut edges; round joints complete; painted style and colours match the master; the background is really transparent, not a painted grey-white pattern.
- Answer "KEEP" or "REDO", with one reason and the prompt 3 text or the advice to start again.
- Keep a list: file name, KEEP / REDO, number of tries.

You do not:
- Change the wording of the prompts, except the {SLOTS}. If a prompt keeps failing, tell me what you would change and wait.
- Paint or edit images yourself, or use another image model.
- Go on to the parts before I approve the master, or past the 4 trial parts before I say the trial works.
- Buy anything, start a trial subscription or use a paid API.
- Use pictures, names or designs from AdventureQuest Worlds or another game.

Start by asking me for master.png. If I do not have it yet, give me prompt 1 and its two attachments.
```

## Checking the files

From `tools/asset-pipeline`: `pnpm assets:guides --check`. It tests the file name, the transparency and whether the part moved or changed size. It does not judge the painting. A file on green fails the transparency test until the green is removed.

`pnpm assets:guides` draws the guides again after a change in `src/hero-parts.ts`.
Guide numbers follow the layer order there, so adding a layer in the middle renames the later files.
