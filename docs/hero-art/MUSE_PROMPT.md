# Muse prompt: characters and equipment

One fixed prompt for every armor, helm, cape, weapon and hair style. Change only the two lines marked `>>`.

## Attach, in this order

| # | File | What it fixes |
|---|---|---|
| 1 | `template/parts-sheet.png` | Which part goes where, its size and its joints |
| 2 | `template/base-pose.png` | The base pose the parts are worn in |
| 3 | `template/style-hero.png` | Painting style |
| 4 | Your own reference (optional) | The design. Without it Muse invents one from the `DESIGN` line |

Never attach pictures from AdventureQuest Worlds, RedHero or another game.

## The prompt

```text
Paint equipment parts for a 2D cutout character in a side-view fantasy browser MMORPG. The parts are cut out by a program and hung on a fixed skeleton, so position and size matter more than anything else.

>> DESIGN: {describe the set in one or two sentences, or write: your own original idea for a {theme} set}
>> PAINT CELLS: {for example 5, 6, 7, 8, 9, 10, 11, 12}

IMAGE 1 is the layout sheet, 2560x1440. Paint each part inside its numbered cell, over the guide shape. Grey shapes are the body: cover them completely. Dashed shapes only show where an item sits and about how large it is; its outline is yours to design. Red rings are joints: keep every joint at exactly the same place.
IMAGE 2 is the fixed base pose. It shows how the parts fit together when worn. Do not paint this picture.
IMAGE 3 is the painting style: brushwork, line, light, level of detail and body proportions. Do not copy its armor design.
IMAGE 4, if attached, is the design to follow. Adapt it to the shapes in IMAGE 1.

CELLS:
1 head: bald head and neck, seen from the side, face to the right
2 front hair: fringe and top of the hair only
3 back hair: the hair behind the head and neck only
4 helm: worn over the head, face to the right
5 chest: chest and belly armor with collar, without arms
6 upper arm: with the shoulder plate, hanging straight down
7 forearm and hand: hanging straight down, hand closed around a handle that is NOT painted, with the back of the hand towards the viewer
8 belt and front cloth
9 back coat or skirt, hanging behind the legs
10 thigh: straight down, without the knee guard
11 shin: straight down, with the knee guard at the top, without the foot
12 foot: seen from the side, toes to the right, sole flat
13 cape: fastened at the ring, flowing back to the left
14 weapon: lying level, the handle to the left and the striking end to the right, the ring where the hand holds it. No hand. No glow.

RULES:
- Output one picture, 2560x1440, with the same layout as IMAGE 1. Do not move, resize, rotate, mirror or re-center any part.
- Paint only the cells listed in PAINT CELLS. Leave all other cells empty.
- Every part is complete and separate: no other part touches it, nothing leaves its cell, no holes, no faded or cut edges. Limb ends at a joint are round and fully painted, because they overlap the next part.
- Everything faces right. Each limb is painted once; the game uses it for both sides.
- Same warm light from the upper left on all parts. Thin dark brown contour. Large shapes that can still be read when the character is 180 pixels tall.
- Main plates and cloth, trim, and accents each keep one clear colour, so that players can recolour them.

BACKGROUND: one flat pure green (#00FF00), without shading or shadows, and no green on the parts. If the design needs green, use flat pure magenta (#FF00FF) for the whole background instead.

DO NOT PAINT: the guide shapes, cell borders, numbers, red rings, text, logo, signature, ground, shadows, magic effects, a complete character, or any design from an existing game.
```

## What to put in `PAINT CELLS`

| Item | Cells |
|---|---|
| Armor or class outfit | `5, 6, 7, 8, 9, 10, 11, 12` |
| Helm | `4` |
| Cape | `13` |
| Weapon | `14` |
| New hero head | `1, 2, 3` |
| Hair style | `2, 3` |
| Full set | `4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14` |

## Two designs to prove the base with

```text
>> DESIGN: a storm mage: layered dark blue robe with silver trim, soft leather boots, small shoulder cape on the upper arm, violet gems. Light cloth, no heavy plates.
>> PAINT CELLS: 5, 6, 7, 8, 9, 10, 11, 12
```

```text
>> DESIGN: a tall wizard staff of dark twisted wood, silver bands, a violet crystal held by silver claws at the right end. About as long as the character is tall, held near the middle.
>> PAINT CELLS: 14
```

The staff needs its ring near the middle, so it reaches further to the left than the dashed sword. Cell 14 has room for it.

## Keep it when

- Every part sits on its guide shape and the ring positions are covered by it.
- Round ends at shoulder, elbow, hip and knee are complete.
- No borders, numbers or rings were painted.
- The far hand and weapon hand are one closed fist without a handle.

If one part is wrong, stay in the same chat and write:

```text
Change only cell {N}: {what is wrong and how it should look}. Keep every other cell, the layout, the sizes and the background exactly as they are.
```

Save results as `painted/<item-name>.png`, for example `painted/armor_storm_mage.png`.

`pnpm assets:template` in `tools/asset-pipeline` draws the first two attachments again after a change of the skeleton or the stance. `style-hero.png` is a picture of the hero at `/demo` and is replaced by hand.

## Put it in the game

In `tools/asset-pipeline`, name the picture and the colours it is painted in. Players can change the parts in those colours; everything else keeps its paint.

```bash
pnpm assets:import armor_storm_mage --base '#2b4a9a' --trim '#c4c8d0' --acc '#7a35c8'
```

The command prints a `/demo?wear=...` address to try the item on. Each kind of part becomes its own item: a full set named `storm_mage` gives `helm_storm_mage`, `armor_storm_mage` and so on. Head and hair cells also take `--skin`, `--eye` and `--hair`. It stops with the cell number when paint leaves a cell. `pnpm assets:check` tests the importer itself.
