# 03 — Characters

## KAZE — The Ghost Ronin (player)
- **Sheet:** pale robe `#BFD8E8`, hollow mask `o #F2F6FA`, sash `:` red, blade `/ \`, wisp `~` cyan.
- **Stats:** HP 100, speed 5.6 tiles/s, light 14 (up to +6 combo), heavy 30, dodge 0.26 s i-frames,
  Spirit Sight drains 16 resolve/s, parry grants +18 resolve, each hit +8 resolve.
- **Animations:** idle, walk, atk1, atk2, atk3, heavy, dodge, guard, hit, dead, spirit.
- **Voice:** weary, dry, never cruel by default. Short sentences. Addresses the dead politely.

## HINA — Shrine Maiden
- **Sheet:** white `m`, red hakama `#`, black hair `w`. **Role:** neutral NPC, chapter I. She speaks
  the outro of chapter I, the intro of II and II's outro. She is the moral witness of the story.
- **Animations:** idle, walk, talk.

## THE FRIGHTENED LOOTER (chapter I)
- **Sheet:** bandit palette. **Role:** neutral; cowers when Kaze approaches. Striking him is a free
  moral action (mercy −15) that does not block the chapter.

## Captains (bosses — boss HP bar at top of screen)
| Chapter | Name | Base | HP | Speed | Damage | Behaviour |
|---|---|---|---|---|---|---|
| II | JUBEI, THE BLADE-BROKEN | Duelist | 110 | 3.2 | 16 | fast windup, 3-hit pressure |
| III | THE MARSH ONI | Duelist | 110 | 3.2 | 16 | arena on the last island, fog-shrouded |
| IV | ONI GENERAL GORŌ | Oni | 120 | 1.7 | 22 | slow crushing cleave, huge knockback |
| V | LORD KUROGANE | Duelist | 110 | 3.2 | 16 | final duel in the keep |

## Enemy archetypes
| Type | Sheet | HP | Speed | Range | Damage | AI notes |
|---|---|---|---|---|---|---|
| Bandit (ashigaru) | `b` rust | 34 | 2.7 | 1.5 | 9 | patrols home point; chases within 8.5 tiles |
| Looter | bandit | 34 | 2.7 | – | – | neutral; cowers |
| Spearman | `s` blue | 42 | 2.2 | 2.9 | 13 | long reach, punishes greed |
| Archer | `a` green | 26 | 2.0 | 7.5 | 8 | kites at 6.5 tiles, fires arrows |
| Oni | `O` red | 120 | 1.7 | 1.9 | 22 | slow windup (0.65 s), boss-tier |
| Duelist | `D` white | 110 | 3.2 | 1.9 | 16 | boss; tight windup (0.38 s) |

## Sprite grammar
Each actor is a 4–6 row × 4–8 column glyph drawing. Master char = robe, second = skin/mask, third =
weapon. Flipping is automatic from `facing`. Palette is per sheet, never per frame.
