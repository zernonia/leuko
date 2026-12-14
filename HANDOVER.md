# Leuko — handover

Working title. A roguelike where you are a white blood cell leading a squad of immune cells through the body, room by room. Squad-building from Brotato, room exploration and boss rooms from The Binding of Isaac, drawn as a vintage medical plate. Entry for the OpenGame jam (opengame.io/jam).

Status on 11 Dec 2026 (night): **a full run is playable and tested** in the chosen art direction: three body areas, uniquely shaped rooms with labelled anatomy, a shop room and a different boss fight per area.

## The three pillars

1. **Gameplay first.** A run is about 7 minutes: explore, clear rooms, build a squad, beat three bosses.
2. **Level-up mutation.** Your cells mutate and get stronger; the pathogens mutate too. (Not built yet.)
3. **Learning by playing.** Every mechanic is a true (simplified) fact about immunity, and the plate style lets the game label things the way a textbook does.

## Design in one table

| Roguelike piece | Leuko | The biology |
|---|---|---|
| Floors | Body areas: Throat → Lungs → Bloodstream | How an infection spreads deeper |
| Rooms | Chambers of tissue; doors seal until the germs are dead | An infection is cleared site by site |
| Obstacles | Tonsils, uvula, alveoli, valves, clots: block movement and shots | Named, labelled anatomy |
| Terrain | Mucus slows germs; cilia sweep them outward; blood flow carries everything | What these really do |
| Shop room | Lymph node, in a bean-shaped room (ochre door) | Where immune cells meet and multiply |
| Boss room | The area's queen (red door) | Bacteria grow as chains, pairs or clusters |
| 6 weapon slots | Squad of 6 immune cells orbiting you | Different cells do different jobs |
| Combine 2 weapons | Clonal expansion (buy a duplicate when full → tier up) | Cells that work get cloned |
| Currency | Antigens dropped by dead germs | Antigen fragments identify the invader |
| Level-up pick | Mutation: kills earn experience, each level banks a pick of 1 from 3, taken when the room is clear | B cells mutate to bind better |
| Difficulty | Five severities, I Mild to V Septic; winning one unlocks the next | Infections range from a sore throat to sepsis |
| Meta-progression | Memory cells earned every run, spent in the bone marrow; immunity to queens you have beaten | Why you rarely catch the same illness twice |

**Signature mechanic (not built yet): inflammation.** Strong picks raise an inflammation meter. More inflammation = more damage and attack speed, but the tissue starts taking damage from your own side. Max it out and you lose to your own immune response. This is the originality hook. Do not cut it.

## The first three bosses

(The four queens of the deeper areas are described under "Longer runs" below.)

Each is one of the three real arrangements bacteria grow in, and fights the way its shape suggests.

| Area | Boss | Shape | Fight |
|---|---|---|---|
| Throat | **Strep Queen** (Streptococcus) | A chain | A ten-bead chain that snakes after you with a limited turning circle, trembles, then sprints. Hitting any bead hurts the whole chain. At 75, 50 and 25% health its tail breaks off into loose cocci and the rest speeds up. Fought between two tonsils. |
| Lungs | **Pneumo Queen** (Pneumococcus) | A pair in a capsule | Ricochets round a four-lobed air sac firing rings of toxin; below half health, two rings. Its capsule soaks all damage until stripped, then stays down for 8 s. **Hits on a target marked by a B cell's antibodies ignore the capsule**, which is what antibodies really do for encapsulated bacteria. Alveoli give cover from the toxin. |
| Bloodstream | **Staph Queen** (Staphylococcus) | A cluster | In a heart-shaped chamber. Chases, calls in a ring of germs, winds up along a marked lane and charges. Below half health it charges twice and sprays toxin after each. |

Every boss gets a title card on entry (figure number, Latin name, one fact) and falls in slow motion, taking its brood with it.

## Longer runs: one more area per severity (added 12 Dec)

Severity now sets how long the run is as well as how hard: `floorsInRun(stage) = 2 + stage`.

| Severity | Areas | Last queen |
|---|---|---|
| I Mild | Throat, Lungs, Bloodstream | Staph Queen |
| II Moderate | + Heart | Entero Queen |
| III Severe | + Liver | Kleb Queen |
| IV Critical | + Kidney | **Coli Queen, three forms** |
| V Septic | + Brain | **Meningo Queen, three forms** |

The chapter page, the "Plate N of M" lines, the end screen and the severity blurbs on the title page all read the run's length. The title page shows seven queen silhouettes.

**The four deep areas** (`FLOORS[3..6]` in `data.ts`, layouts in `rooms.ts`):

| Area | Room shape | Anatomy | Queen | Fight |
|---|---|---|---|---|
| Heart | Round chambers with a swirl of blood | Valves, papillary muscle, clots | **Entero Queen** (Enterococcus) | Creeps after you and sprays a two-armed spiral of toxin that turns the other way each time, with gaps to breathe. Below half: three arms, and she calls germs after each spray. |
| Liver | Broad blunt lobes | Lobules (new art), bile that slows, sinusoid current | **Kleb Queen** (Klebsiella) | A slow tank in a slime capsule (antibodies get through, like the Pneumo Queen). Lobs slime at where you stand: marked circles that burst after a second. Below half: four lobs, and each burst throws shards. |
| Kidney | A bean, pinched on one side | Glomeruli (new art), tubule current, filtrate | **Coli Queen** (E. coli) | Swims fast with a wide turning circle, dropping toxin that sits where it falls, then stops and bursts a ring. |
| Brain | Folded on every side | Neurons with dendrites (new art), gyrus folds, glia | **Meningo Queen** (Meningococcus) | Vanishes, lands on a marked patch with a blast, and fires along straight lines; a second set of lines follows between the first. |

New pieces of engine: `lobs` (marked ground that bursts, `lob()` / `stepLobs()`), toxin that sits still (`Bullet.life`), `toxinAt`, `toxinRays`, `callGerms`. Three new obstacle kinds with their own drawing: `lobule`, `glomerulus`, `neuron`.

**The final queen at severity IV and V** (`isFinale`, `finaleHp`, `molt()`, `rage()` in `Game.ts`). The last queen of those runs has about three times the health (Coli ×3, Meningo ×1.7 on a larger base), the bar is notched at 66% and 33%, and a tag reads "Form II of III". At each notch she molts: 1.5 s where nothing hurts her, every bullet is wiped, the squad is pushed back, then two rings of toxin and an escort of germs. Her toxin and blasts do 1 more damage.

- Coli, form 2: faster, toxin sits for longer, a second ring after each burst, germs at each stop, and a fan of three aimed shots as she swims. Form 3: faster than you can run in a straight line, a tighter turn, a trail twice as dense, three rings of 18, a five-shot fan, and a ring of toxin every time she glances off a wall.
- Meningo, form 2: two jumps in a row, landing blasts are bigger and throw shards. Form 3: three jumps in a row, eight lines of toxin, and two extra marked patches at every jump, so you cannot tell which one she will land on (all three burst).

The same queens met earlier in a longer run (the Coli Queen at severity V) fight in their ordinary two-stage way.

**Scaling past the third area.** A squad is fully grown by then, so `deepScale` makes germ health grow 1.4× per extra area and shop prices and rerolls 1.5× per extra area. Room size, germ count and speed stop growing at the fourth area.

**Shop change that affects every run.** The same boost costs 30% more each time you take it (the card says "You have 2. It costs more each time."), and each reroll in a shop adds 2 to the next. Before this, cheap rerolls let a player stack one boost without limit; the bot, taught to reroll, was killing the Staph Queen in five seconds.

**Bot results, 12 Dec** (the bot now rerolls and spends like a player): severity I with no upgrades 9 of 12 won (about 8 minutes); severity II, no upgrades, 1 of 4; severity III, no upgrades, 1 of 3 (a five-area win took 17 minutes); severity IV with every upgrade, 4 of 5, the last fight taking 60 to 100 s and costing 40 to 55 vitality; severity V with every upgrade, 0 of 2 after the final queen was added, both dying to her third form with 3% and 8% of her health left after about 100 s. A severity V run is about 21 minutes.

## On OpenGame (12 Dec)

- Account `@zernonia`. Game page: https://opengame.io/g/5xybxhm89v (public id `5xybxhm89v`). Once published it runs at `https://rk5nqz7qrsft.opengame.gg`.
- Uploaded with the OpenGame CLI (`npm i -g @opengamehq/cli`; its `AGENTS.md` is the guide). `opengame.json` in this folder holds the title, tagline, description, genre, controls, players and the gallery; `.opengame/` holds the link to the game and should be kept. The build it uploads is `dist/` from `npm run build`.
- Two builds uploaded on 12 Dec; both passed the automated review first time. The second (release `a9612dd5`) has the share text pointing at the game's page. 3 of the day's 5 deploys were left afterwards.
- Listing filled in: tagline, description, "Made with" Claude and ElevenLabs. The banner is left for OpenGame to draw.
- Gallery (12 Dec): six captioned plates instead of raw screenshots, `media/plate-01-leuko.png` to `plate-06-queens.png` (1920x1080). Each has a headline, a line or two of explanation and labels on leader lines; the cover names Brotato and The Binding of Isaac as the inspiration. They are built by `tools/gallery/build.mjs` (HTML rendered with Playwright, Gelasio font from `@fontsource/gelasio`) from shots taken by `tools/gallery/raw.mjs`; both scripts use absolute paths under `/home/claude/gallery` and need adjusting to run elsewhere. The earlier raw screenshots are kept in `media/raw/` and are no longer on the page. `opengame media sync` adds what `page.gallery` lists but does not remove what it no longer lists: take old items off with `opengame media rm <id> --yes`.
- **AI Game Vault (12 Dec):** submitted to aigamevault.com for review through the submit form's own endpoint, with an eight-step build log (five of the prompts quoted as typed), engine PixiJS, genre Roguelike, "mostly AI", maker @zernonia and the cover `media/cover-16x10.png` (built by `tools/gallery/cover.mjs`). Hours and tool cost were left blank. A copy of what was sent, minus the contact email, is in `tools/aigamevault-submission.json`. It is not listed until it is approved on the site.
- **Published and entered in Game Jam #1 on 12 Dec** as version 1.0 (release `a9612dd5`, submission SUB-10031): genre track RPG, sponsor track "Best use of the ElevenLabs API", models Claude and ElevenLabs. A third jam detail to remember: the account can hold 2 entries and this is the first.
- Genre was published as RPG (the site had first read it as Puzzle & casual).
- After publishing, a new `opengame deploy` of this folder is an update to the live game and goes public by itself once it passes review.

## The severity V plate (added 12 Dec)

Beating the Meningo Queen at severity V shows its own screen instead of the ordinary "Infection cleared" (`champion` in `App.vue`): "The patient lives.", a red CLEARED stamp, all seven queens struck through, four figures (time, germs destroyed, level, cells evolved), the squad, and a **share box**.

- The share box holds ready-made text: severity, time, kills, level, the squad by name, a one-line dare, `#Leuko` and a link. **Copy result** puts it on the clipboard; where the embed forbids that, it selects the text and says to press Ctrl+C. **Post on X** opens a prefilled post in a new tab. A line underneath suggests screenshotting the plate.
- The link is `SHARE_URL` in `data.ts`, now the game's own page on OpenGame.
- No image is generated for download: embedded viewers block downloads, so the plate is built to be screenshotted.
- Run time is new in the summary (`run.time`, seconds of play; pauses, shops and the mutation picker do not count).
- Wins at severity I to IV and all losses keep the ordinary end screen.

## 12 Dec, third pass: three forms stay, and the last queen can be beaten

- **A queen who has three forms keeps them at higher severities** (`threeForms(floor, stage)`). The Coli Queen has three forms at severity IV (as the last queen) and now also at severity V, where the Meningo Queen follows her. Her banner reads "Queen of the kidney · three forms" there; "The last queen" is kept for the actual last one (`isFinale`).
- **Health multipliers** (`finaleHp(floor, stage)`): Coli 4.2 at severity IV, 1.8 at severity V; Meningo 1.7 (was 2.4).
- **Meningo Queen eased**, because she was reported as impossible: six lines of toxin in every form (the last form had eight), a longer stop after each run of jumps (1.9 s after two jumps, 1.6 s after three), a smaller and rarer escort, and four germs instead of six after a molt.
- **Toxin from a three-form queen no longer does 1 extra damage.** Her blasts (marked ground) still do.
- Replaying only the fights with a grown but unevolved squad at full health: Meningo, final form included, 8 wins of 8 in 115 to 145 s, losing 14 to 28 of 31 vitality each time. Coli at severity V, 5 of 6 in about a minute. No full severity V run has been made since.

## 12 Dec, second pass: harder, more different, more of them

**The red zone now starts at area 5.** The Liver is `dread: true`: red floor, brick-red walls, red page, the edge glow, and the two dangerous music loops (so the Kleb Queen gets the harsher queen track). Severity III, IV and V each end in the red.

**Areas 1 to 3 each have their own germ and their own current.**

| Area | Germ | What it does | Current |
|---|---|---|---|
| Throat | **Diphtheria** | Walks into range (about 250 px), plants itself and lobs a slow toxin bead every 2 to 3 s. It stays put until you go and kill it. Not in the rooms next to the start | None |
| Lungs | **Mold** | Never moves. Every 3 to 4 s it swells and puffs a ring of six spores that hang in the air for 4 s | **Breath**: the air swings in and out about every 6.5 s and carries you, germs and dust with it |
| Bloodstream | **Infected red cell** | Drifts toward you; within 100 px it swells and bursts into five fast merozoites. Shot open at range, only three get out | **Pulse**: the existing current now surges with each heartbeat (also in the Heart) |

Each of these also turns up thinly in the next area along. First sightings have notes, and "Breath" and "Pulse" are explained once.

**Second forms: some germs are not dead when you kill them** (`secondForm()` in `Game.ts`).

| Germ | Becomes | Then |
|---|---|---|
| Yeast (areas 2 on, area 1 from severity II) | **Hypha**, its thread form: small, about four times as fast | Dies normally |
| Amoeba (Liver on) | **Cyst**, a shell that does not move | Reopens as an amoeba at 60% health after 5.5 s unless broken first. The second amoeba leaves nothing |
| Clostridium (last two areas) | **Spore** (after its toxin burst) | Regrows a clostridium after 4.5 s unless broken first |

Cysts and spores beat faster and flush red in their last second and a half.

**Swarms.** Rooms hold about 40% more germs (`roomEnemies`), groups are bigger from the second area (`waveSize`), and **the next group arrives while a few germs are still alive** (`waveOverlap`) instead of waiting for the last one to die. Germs alive at once in an ordinary room, measured: about 12 in the Throat, 14 in the Lungs, 21 in the Bloodstream (it was at most one group of 7 plus whatever divided). The cap on dividing went from 16 to 24 in area 1, up to 39 from area 4.

**Harder overall.** Germ health per area is steeper (`1 + 0.9 x area`, was `0.5`), germs are about 11% faster, the grace after being hit is 0.55 s (was 0.6), heart drops are a little rarer, the first three queens have more health (Strep 760, Pneumo 1,400, Staph 5,000), the Throat always has one resistant strain and the Bloodstream two. To stop the bigger swarms from simply feeding the squad, levels need more XP (`14 + 11 x level`), shop prices start 10% higher, and **cloning a cell costs more at each tier** (1.6 times to reach tier II, 2.2 times to reach tier III; prices on the table update as you buy).

**Evolutions make the infection tougher.** Every evolved cell in the squad adds 12% health to ordinary germs and 5% to queens (`resistance()`). The queen figure is deliberately smaller than what an evolution adds in damage, so evolving always shortens a queen fight; an earlier try at 20% made evolved squads take longer than unevolved ones.

**Capsule (shield) fixes.** What was wrong or unclear:
- A hit on a capsule showed no number, so it looked as if nothing was happening. Soaked damage now floats up in grey-blue.
- A hit bigger than what was left of the capsule was thrown away. The remainder now carries on into the germ (also for the Pneumo and Kleb Queens).
- An **Encapsulated resistant strain had a capsule in the rules but none on screen** and no bar. It now wears one and has a capsule bar under its health.
- With a B cell in the squad, antibodies go straight through a capsule, so the germ lost health while its capsule looked untouched. The capsule now turns pale blue while that is happening and the bar reads "Capsule · antibodies going through".

**Screen shake** can be turned off from the pause sheet; it is saved with the other settings.

**Bot, final numbers for this pass.** Severity I, no upgrades: 4 of 8 with the last settings but one, then prices were eased slightly (expect a little over half). Earlier the same day it was 8 of 8. Severity IV with every upgrade: 2 of 3, final fights 100 to 225 s (run before the queen resistance was cut from 20% to 5% per evolution, so expect slightly shorter). Not re-run after these changes: severity II, III and V.

**Watch for:** about one run in ten the bot dies in the very first room with its lone neutrophil. The first room is 10 germs in two groups. If new players bounce off it, lower `roomEnemies` for area 1 or set `waveOverlap(0)` to 0.

## Evolutions (added 12 Dec)

The squad used to top out by the third area: six cells at tier III and nothing left to build. Now a tier III cell is not finished. **Tier III plus one particular mutation turns it into a different cell** (`EVOLUTIONS` in `data.ts`, `checkEvolutions()` in `Game.ts`).

| Cell | Needs the mutation | Becomes | What changes |
|---|---|---|---|
| Neutrophil | Multi-lobed nucleus | **NET caster** | Every third volley throws a net (82 px, 2.8 s): germs in it move at 45% speed and are burned twice a second |
| Macrophage | Giant cell | **Giant cell** | Bites hit 40% harder and 40% wider, and each one shocks everything within 112 px for 55% damage |
| B cell | Affinity maturation | **Plasma cell** | Fires about 2.4 times as fast (each shot 80% damage) and antibodies pass through two germs |
| NK cell | Cytotoxic burst | **Killer cell** | Hits 35% harder, finishes germs under 45% health (was 30%), and every germ it kills explodes |
| Eosinophil | Respiratory burst | **Degranulator** | Six granules per spray, a little faster, and every second spray also goes out as a ring of ten |
| Helper T cell | Interferon | **Effector T cell** | Double the speed-up, and every 9 s a cytokine surge gives the squad +60% attack speed for 2.5 s |

How the player finds out and gets there:

- It happens by itself the moment both halves are in place (on taking the mutation, or on buying the last clone): an "Evolved" stamp, a gold burst, a toast with the new cell's name and what it does, new art on the field.
- A cell that reaches tier III without its mutation says so: "Take Multi-lobed nucleus and it evolves into a NET caster".
- **A cell that is ready always gets its mutation offered** at the next level-up. Mutation cards carry a gold line: "Evolves your Neutrophil into a NET caster now", or "A tier III Neutrophil with this becomes a NET caster" if the cell is not there yet.
- Shop tooltips on cell cards name the path. Evolved cells have a gold slot and a star in the squad bar, and their own name.

New engine pieces: `nets` (`castNet`, `stepNets`, `netSlow`), `storm`, and `Member.evolved / count / special`. Art for the six is in `art.evolved`.

Measured on a packed group of germs that cannot die (so the Killer cell's explosions do not show): NET caster +170%, Plasma cell +350%, Degranulator +100%, Killer cell +37%, Effector +40% to the squad. To pay for this, the four deep queens have about 10% more health and the final forms more again (`finaleHp`: 3.8 at severity IV, 2.4 at V).

Bot, with every upgrade: severity IV won 3 of 3 with two or three cells evolved (final fight 52 to 73 s before the health increase). Severity V: one run evolved all six cells and beat the Meningo Queen's final form for the first time, in 105 s, before her health was raised again; the other died to the Entero Queen with a half-built squad.

**Not done:** evolved cells do not go on to a second evolution, and nothing yet rewards evolving the same cell twice in a squad beyond both copies evolving.

## Three more germs, in the Heart and Liver (added 12 Dec)

| Germ | Where | What it does |
|---|---|---|
| **Strep chain** | Heart, some in the Liver | When it dies it breaks into three fast loose cocci |
| **Salmonella** | Heart, Liver, a few later | Circles you at about 180 px and leaves toxin that sits for 3.4 s |
| **Amoeba** | Liver, a few later | Big and slow; within 215 px it drags you toward it at 64 px/s (you walk at 250) |

## The last two areas: red pages, darker music, three new germs (added 12 Dec)

The Kidney and the Brain are marked `dread: true` in `FLOORS`.

- **Look.** Floor and walls are red (`paper`, `wall`), the page outside the room is red too (`ground`, set on the Pixi background and on the room-change fade), and a slow dark-red glow sits at the edges of the screen (`.dread` in `App.vue`). The title page goes back to cream.
- **Music.** Two more ElevenLabs loops: `bgm-deep` (64 s, low strings and a heartbeat drum) while exploring areas 6 and 7, and `bgm-deepqueen` (48 s, fast drums and stabbing strings) for their queens, which includes both three-form final queens. 840 credits. Nobody has listened to them yet; if either is wrong, regenerate that node in the "Leuko game audio" flow and replace the file in `src/audio/`.
- **Germs** (only in these two areas; `pickEnemy` has a fourth table):

| Germ | What it does | How to deal with it |
|---|---|---|
| **Pseudomonas** | Keeps 200 to 320 px away, circles, stops and spits an aimed shot every 2.5 to 3 s (three as a resistant strain) | Close in; it backs off slowly |
| **Listeria** | Creeps, locks on to where you are, trembles for half a second, then rockets 430 px/s in a straight line on a comet tail | Step aside during the tremble |
| **Clostridium** | Slow and tough; bursts into six beads of toxin when it dies (ten as a resistant strain) | Kill it at range |

Each has a first-sighting note. They use three new fields on `Enemy`: `act`, `actT` and the locked line `ax, ay`.

**Entero Queen eased a little** (health 12,000 to 10,000; her three-armed spiral turns slower than the two-armed one). In this session's full runs the bot started dying to her far more often (2 passes in 8, against 14 in 15 before) although nothing about her had changed; squads seemed to arrive weaker, and I could not pin down why. Watch this fight when you play severity II.

**Room timers no longer grow.** The abscess is 28 s and the protect room 26 s in every area (they were up to 41 s and 38 s by the fourth area). The germs get harder with depth; the wait does not get longer.

## Severity and what carries over

A run is no longer the whole game. Every run, won or lost, pays **memory cells**: `(rooms cleared + 6 per queen + 12 for a win) × severity bonus`, where the bonus is +30% per severity above I. Progress is saved in the browser (`localStorage`, key `leuko.meta.v1`) and loads on start; if storage is blocked the game still runs, it just forgets.

| Severity | What changes (cumulative) |
|---|---|
| I. Mild | The base game. |
| II. Moderate | Germs 15% tougher per step from here on. Swarms and yeasts from the first area. |
| III. Severe | Capsuled germs in every area. Queens +30% health (plus 10% per severity). |
| IV. Critical | Germs 12% faster. Two doubling-clock rooms per area, 20 s instead of 26 s. Hearts drop 18% instead of 30%. |
| V. Septic | Cocci divide twice. Queens act 20% faster. No full heal between areas. |

Winning the highest unlocked severity unlocks the next. The menu shows the ladder; locked rungs are greyed.

**Bone marrow** (permanent upgrades, bought with memory cells):

| Upgrade | Ranks and cost | Effect |
|---|---|---|
| Dense marrow | 5: 8, 14, 22, 32, 45 | +1 vitality per rank |
| Antigen reserve | 3: 10, 20, 34 | Start with 8 more antigens per rank |
| Standing patrol | 2: 30, 60 | Start with a Macrophage; rank 2 adds a B cell |
| Swollen node | 1: 40 | Lymph nodes offer a fifth choice |
| Clotting | 2: 15, 30 | Hearts heal 1 more and drop 10% more often per rank |

Everything costs 330 in total. A severity I win pays about 47, so the full set is roughly five to seven runs.

**Immunity.** Beating a queen once makes you immune: +20% damage to her in every later run. The menu shows the three queens as unknown silhouettes until you have beaten them.

All of it lives in `src/game/meta.ts` (upgrades, saving) and the stage functions in `data.ts`. "Reset progress" in the bone marrow screen needs two clicks.

## Finding the queen, moving between areas, and the camera

**The queen's door** is its own piece of art, half as big again as a plain door: red, ringed with thorns, with warning strokes fanning across the floor, a gold crown floating in the doorway and a red label, "The queen's chamber". Plain doors to the lymph node are labelled too. The first time you stand next to her room in an area, a note says the queen is behind the red door, and whether there is a lymph node you have not found. On the minimap her room is a red cell with a crown that pulses until you go in. Once she is dead the door goes back to a plain one marked "cleared". If the camera is zoomed in far enough that the door and its label are both out of view, a crown badge sits on the edge of the screen and points to it.

**Between areas** a title page slides across like a turned page: "Plate II of III, The Lungs", the area's one-line fact, a three-stop route (Throat, Lungs, Bloodstream) with the current stop lit, and whether vitality was restored. The fight waits behind it. It leaves by itself after 3 to 4 seconds, or on any key or click. It also opens the run.

**Camera zoom** is a setting (`settings` in `meta.ts`, saved under `leuko.settings.v1`, separate from progress). 100% shows the whole room where the window shape allows; the default is 125%; the top is 200%. Change it with the slider in the pause menu, the mouse wheel, or the − and = keys. When the room does not fit, the camera keeps you in the middle and stops at the room's edges, with extra margin so the title and squad bar never cover a door.

## Builds: cells, mutations, elites

**Six squad cells** (all in `CELLS` in `data.ts`, all sold in the lymph node):

| Cell | Job |
|---|---|
| Neutrophil | Fast single shots |
| Macrophage | Melee bite, 35% chance to heal on a kill |
| B cell | Antibodies mark a target: it takes 50% more damage, slows, and its capsule is ignored |
| NK cell | Slow, heavy, long-range shots. Finishes any ordinary germ at or under 30% health |
| Eosinophil | Sprays four granules at close range |
| Helper T cell | Does not attack. The whole squad attacks 15% faster (more per tier) |

**Lymph node cards say what they are.** Each offer has a coloured band and a one-line note worked out from your squad at that moment: slate "New squad cell" (a kind you lack), lighter slate "Squad cell" (another copy, with how many you have), plum "Clone upgrade" (squad full, names the cell and the tier it reaches), grey when it cannot fit, and ochre "Boost" (no slot). Cells are listed before boosts, cell icons sit in a square frame and boosts in a round one, and a legend under the heading explains the three colours. The logic is `tag()` in `App.vue`. Lymph node cards and mutation cards share one skeleton of four rows (band, picture and name, what it does, button). What it means for your squad and the biology line are in a tooltip (`.tip`) shown on hover or keyboard focus; bone marrow rows use the same tooltip. The title screen lists controls as a row of key caps instead of a paragraph. The rows are a CSS subgrid shared across the line of cards, so every part sits level with its neighbours whatever the text length. Do not put `container-type` on the card itself: it switches the subgrid off. The narrow-card rule lives on `.card-top` instead.

**Experience and mutations.** Every kill gives experience (tougher germs give more, a queen gives 14). A level needs `12 + 9 × level`, which comes to eight or nine levels in a full run. Each level banks one mutation. When the doors are open again a picker offers three; number keys 1 to 3 or a click take one. A mutation lasts for the run. The HUD shows the level bar and "Mutation ready". There are 15 (`MUTATIONS` in `data.ts`), most stackable:

- Change how you fight: Multi-lobed nucleus (extra shot per volley), Piercing granules, Cytotoxic burst (15% crits), Complement cascade (marked germs explode), Respiratory burst (being hit damages what is near), Interferon (germs near you slow down).
- Reward a squad: Affinity maturation (needs a B cell), Giant cell (needs a Macrophage). These are only offered while that cell is in the squad.
- A deal with a cost: Histamine (+30% damage, every hit on you hurts 1 more). This is the first piece of the inflammation idea.
- Plain boosts: Fever spike, Dense membrane, Chemokine trail, Phagocytosis, Resolution, Antigen presenting.

**The build is worn.** What you have taken shows on the cells (`this.fx` and the block after the player in `render()`), driven by the stats and mods, so mutations and boosts with the same effect share a look:

| Taken | What you see |
|---|---|
| Dense membrane, Tough membrane | One extra ink wall round your cell per 3 vitality gained, up to three |
| Interferon | A teal dashed ring at the distance germs slow down |
| Pseudopods, Chemokine trail | An ochre dashed ring at your pickup reach |
| Histamine | A red inflamed glow that grows with each dose |
| Respiratory burst | Thorns round the cell |
| Chemotaxis, Chemokine trail | A ghost trail when you move |
| Fever, Fever spike | The squad turns warmer in colour and steams |
| Good sleep | Green motes of repair drifting up |
| Cytokine signal, Histamine | Bigger shots |
| Piercing granules | Longer shots |
| Affinity maturation | Bigger antibodies |
| Giant cell | Bigger macrophages |
| Multi-lobed nucleus | More shots per volley |

Taking a mutation, or walking out of the lymph node with a new boost, makes the cell swell, glow and throw three rings (`takeHold`). The pause menu lists this run's build as chips, green for mutations and ochre for boosts. Not yet shown on the cell: Cytotoxic burst, Complement cascade, Phagocytosis, Resolution, Antigen presenting (they show only when they trigger).

**Resistant strains (elites).** One fight room per area holds one (two in the last area from severity III, one more from severity IV; in the first area only if there is a room three deep). It is one and a half times the size with six times the health, has a health bar at the top of the screen, and carries one trait, shown by the colour of its ring and named in the bar:

| Trait | What it does | Answer |
|---|---|---|
| Motile | 70% faster than its kind | Keep moving, slow it with antibodies |
| Prolific | Sheds a daughter every 2.6 s | Kill it first |
| Toxigenic | Throws a ring of toxin every 3.4 s | Use organs as cover |
| Encapsulated | A capsule worth 22% of its health that regrows | A B cell's marks go through it |

The first area only rolls Motile or Prolific. Killing one explodes it, stamps "Strain destroyed", drops a heart and 8 antigens and banks a mutation.

**Abscess (horde survival).** From the second area on, one fight room per area is an abscess, and its door is labelled so before you walk in. You do not clear it, you outlast it: a "Survive" clock runs for 31 s (36 s in the last area) while germs keep arriving in groups that get bigger and faster, up to 17 alive at once (22 in the last area, where a resistant strain also joins at the halfway mark). When the clock runs out everything left pops in a ripple spreading out from you, and you get a heart and 10 antigens. Horde germs give 40% of the usual antigens and half the experience, so an abscess is a rush and not a jackpot. Tune in `hordeTime`, `hordeCap` and `stepHorde`.

**Protect room (ward).** One fight room per area holds a piece of the body under attack, and its door says "Tissue under attack": a tonsil follicle in the throat, an alveolus in the lungs, a fresh clot in the blood (`WARDS` in `data.ts`, each with a one-line fact shown on entry). It sits near the middle inside a dashed green ring, with its own health bar under a "Protect" clock (26, 30 or 34 seconds). Three germs in four head for the tissue instead of you and feed on it once they reach it (1.3 damage a second each); it pales, reddens and shudders as it goes. Outcomes:

- **Held until the clock runs out**: everything left pops in a ripple from the tissue, "saved" is stamped, and you get a heart and 8 antigens. Keep it above 60% and it also banks a mutation.
- **It dies**: "lost" is stamped, the germs turn on you and the room becomes an ordinary fight with no reward.

The first area's is gentle (cocci only, one or two at a time, six alive at most). Simulated with the player circling the tissue: three cells in the second area save it with 65 to 98% left, five or six cells keep it near 100%, and walking away loses it every time. The balance bot does not guard, so it always loses the tissue and fights on. Tune in `wardHp`, `wardTime`, `wardCap`, `WARD_CHEW` and `stepDefend`.

**Ambush.** From the second area on, one fight room per area releases every germ at once instead of in groups.

Special rooms are handed out from the deepest fight rooms in a fixed order (`generateFloor`): strains, abscess, protect room, doubling clock, ambush. In 30 generated maps per area, the second and third areas had a strain, a protect room and a clock every time and an abscess 28 to 30 times. The first area is small: it gets a protect room and usually a clock, and almost never a strain.

## Big moments

- **Chains and cascades.** Kills within 2 seconds of each other build a chain, shown at the right edge and growing and reddening as it climbs. Each kill in a chain pops at a higher pitch. At 10, 25, 50, 75, 100 and then every 50 a cascade goes off: a gold explosion from you, a shockwave that hurts and scatters nearby germs, a blink of slow motion, two antigens and a "Cascade ×N" stamp.
- **Explosions** (`explode`): a blast followed by three more rings chasing it outward, debris, a blot and a camera kick. Used for strains, queens (three in a row), complement bursts, cascades and the abscess draining.
- **Stamps** (`ui.stamp`): a red rubber-stamp word slammed across the page for "Strain destroyed", "Queen destroyed", "Abscess drained" and cascades.
- **Level up**: an explosion and a shockwave that shoves germs away from you.
- **Pickups** chime higher with each antigen grabbed in a row.
- Effects that need a delay go through `this.later`, a tiny scheduler stepped with the simulation.

**Queens can no longer sit out of reach.** The one unexplained stall from earlier was the Pneumo Queen wedged between a wall and an alveolus where the organ blocked every shot. If nothing touches a queen for 14 seconds she is now flushed back to the middle of the room.

Queens were given more health to match the stronger squads: Strep 580, Pneumo 1000, Staph 2600 (before severity scaling).

## Sound

All audio was generated with **ElevenLabs** through its Flows canvas (flow "Leuko game audio"): 19 effects with the sound effects v3 model and two music loops with music v2.5, about 1,530 credits in total. The prompts are on the flow's nodes. Files were then trimmed of leading silence, levelled and re-encoded with ffmpeg and live in `src/audio`.

- `src/game/audio.ts` is the engine: `sound.play(name)` for effects (rate-limited per effect, some with random pitch) and `sound.scene(track, level)` for music. Music crossfades between "explore" and "queen", goes quiet behind menus and silent under the versus banner. Loops overlap their own start and end so the join cannot be heard.
- `src/game/audioData.ts` embeds the files as data URIs and is loaded on demand after the first click or key press (browsers allow no sound before that). Nothing is fetched and no key is in the build.
- Volume: Music and Effects sliders in the pause menu, M mutes. Saved with the other settings.
- Effects: shoot, hit, kill, hurt, pickup, heal, door, clear, click, buy, versus, land, fall, bite, alarm, lose, win, clone, page.
- **Nobody has listened to these yet.** They were checked for level, length and silence only. Listen, then regenerate any that are wrong by editing the prompt on the flow node and re-running that node.
- This may qualify for the jam's ElevenLabs track. The title screen credits it.

## Keys

WASD or arrows move. Number keys pick whatever is numbered on screen: severity on the title, upgrades in the bone marrow, offers in the lymph node, mutations in the picker. R rerolls, B opens the bone marrow, T returns to the title from the end screen, Enter begins or plays again, Esc pauses or goes back, M mutes, − and = or the mouse wheel zoom. Buttons show their key.

## The versus banner

Entering a queen's chamber shows a full-screen banner: you on a paper half, her on a red half, split by an ink diagonal, with a "versus" stamp and her one-line fact. It lasts 3.4 seconds or until a key or click, the fight waits behind it, and she lands 1.3 seconds after it clears. Portraits are baked large in `makeArt` (`art.portraits`). It replaced the small title card.

## Motion

Everything that appears or goes away is animated. All of it is CSS in `App.vue` (the "motion" block) apart from the in-room effects in `Game.ts`.

- **Menus** (title, bone marrow, pause, lymph node, end screen): the backdrop fades, the sheet settles into place and its contents follow in order; closing is quicker than opening. Lymph node cards and bone marrow rows are dealt in one after another. Buttons lift on hover and press in.
- **HUD**: slides in from the edges when a run starts. Vitality and queen bars drain with a pale "just lost" bar that catches up; vitality pulses when low. Numbers bump when they change. Squad slots and minimap rooms pop in. Toasts rise in and change over cleanly.
- **Room change**: a paper sheet slides off the way the world scrolls (walk east, it leaves to the west). Doors thump when they seal and when they open.
- **Queen**: on entry the edges darken, the camera leans in 10% and the title card draws itself (rule, then name, then fact). She lands with a flash, three rings, thrown ink and a third of a second of slow motion; her bar unrolls. She falls with a flash, more rings and the existing slow motion; the portal grows in.
- **Death**: the end screen waits three quarters of a second so the last moment can be seen, then the memory cells count up.
- New and cloned squad cells pop in beside you.
- `prefers-reduced-motion` turns the CSS motion off.

**Safety net:** if a sealed fight room goes 28 seconds without the squad landing a single hit, whatever is left "starves" and the room carries on. One bot run in about thirty stalled in a room for a reason that could not be reproduced; this makes sure a player can never be trapped. Queens are exempt.

## Jam constraints (read from opengame.io/jam on 11 Dec)

- Entries close **18 Dec, 11:59 pm PT = Sat 19 Dec, 3:59 pm Malaysia time**.
- Judged equally on creativity, depth, fun, performance, visual fidelity.
- Solo entrants, max two entries each. The game must be made during the jam.
- Must be complete and playable, not a prototype.
- Desktop browser, nothing to install. Static files, `index.html` at the build root, uncompressed.
- First frame must render with no server (review runs offline).
- Fully playable with mouse and keyboard. Must handle window resize.
- No sign-in, payments, ads, or API keys in the build.
- An automated review playtests each entry before it goes public. **Submit a first build by Thu 17 Dec.**
- Optional sponsor track: ElevenLabs (best use of its API). SFX and a narrator voice generated at build time could qualify.

Re-read the page before submitting; rules can change.

## Tech

- Vite + TypeScript, PixiJS 8 for the rooms, Vue 3 for all UI (HUD, minimap, shop, menus).
- `npm run dev` to work, `npm run build` for the jam build (`dist/`, relative paths, static).
- `npm run build:single` makes one self-contained `dist-single/index.html` for quick sharing.
- No assets are loaded. All art is drawn in code and baked into textures. No web fonts (Georgia with serif fallbacks).

| File | What it holds |
|---|---|
| `src/game/data.ts` | **All content and balance**: cells, pathogens, bosses, floors, room sizes, terrain strengths, shop items, prices. Tune here. |
| `src/game/rooms.ts` | **Room shapes and anatomy.** A room's wall is a radius per angle (a "star-shaped" room), so inside-tests, wall collision and door positions are one lookup. Seeded generators for each area's shapes, organs, terrain and labels. The heart. |
| `src/game/art.ts` | **All visuals, in the plate style.** `specimen()` inks, washes and hatches a round body; `union()` inks several circles as one organ; `bakeRoom()` engraves a room. `makeArt` bakes everything, plus an ink-silhouette twin for hit flashes. |
| `src/game/Game.ts` | Simulation (`step`) and rendering (`render`), kept separate. Floor generator, doors, collision, pathfinding, the three boss patterns, shop actions, effects, camera. |
| `src/game/meta.ts` | What survives between runs: memory cells, upgrade ranks, unlocked severity, queen immunity. Load, save, reset. |
| `src/game/store.ts` | The reactive `ui` object. The only bridge from game to Vue. |
| `src/App.vue` | HUD, minimap, boss bars, doubling clock, title card, menu with severity ladder, bone marrow screen, pause, lymph node shop, end screens with the run summary. All plate-styled in CSS. |

Conventions worth keeping:

- `step(dt)` never touches sprites; `render()` never changes game state. A bot can play a whole run in about a second.
- Vue only reads `ui` and calls public methods (`start`, `buy`, `reroll`, `leaveShop`, `togglePause`).
- `window.__leuko` is the live `Game` for console poking (`.settings`, `.meta`, `.ui` are on it). `routeDir(x, y)` gives a walking direction that routes round organs.
- `import 'pixi.js/unsafe-eval'` at the top of `Game.ts` makes Pixi work under strict CSP hosts. Leave it.
- In `art.ts`, start every arc with `arcSeg()`. A bare `g.arc()` draws a stray line from wherever the pen was.
- Germs path with a flow field: straight at you when the line is clear of organs, otherwise downhill on a grid flooded from your position five times a second. Add new solid things to `layout.obstacles` and they are handled.

## Art direction: Anatomy Plate

Chosen from five mock-ups. Rules of the style:

- Cream paper `#efe4cc`, sepia ink `#3a2a1e`, dusty red `#b5544a`, ochre `#c9973a`, plum nuclei, slate and indigo for contrast.
- Ink outline, a watercolour wash printed a hair off-register, hatching in the lower-right crescent, a pale highlight arc. Small spheres skip the hatching so their colour reads.
- **No faces.** Specimens are drawn as a textbook would. You are marked with a dashed red ring instead.
- The background stays quiet: tissue cells at about 10% ink. Anatomy is the only thing drawn at full strength.
- Labels are part of the art: italic serif text on leader lines, figure numbers, plate titles, Roman numerals.
- Hits stamp an ink silhouette; deaths leave an ink blot that fades over nine seconds.

## What exists now

**Structure**
- Three floors of 7, 8 then 9 rooms, grown so a new room touches only one existing room (branchy, with dead ends). Deepest dead end is the boss; another dead end is the lymph node.
- **Every room has a unique outline** generated from its seed: pinched ovals in the throat, lobed air sacs in the lungs, long narrow vessels in the blood, a bean for the lymph node, a heart for the final chamber.
- **Anatomy per area**, each with a textbook label: tonsils, a uvula growing in from the wall, mucus pools (throat); alveoli clusters, cilia fields, mucus (lungs); valves, platelet clots, a steady current and drifting red cells (blood).
- Fight rooms seal on entry; germs arrive in groups of up to 7 behind a surveyor's mark. 30% chance of a heart on clearing.
- Minimap, tinted doors, shop with persistent stock and rising reroll cost, portal to the next area, full heal on arrival (not on severity V).
- **Doubling clock**: one fight room per area (two from severity IV), never next to the start, shows a countdown. At zero every germ in the room splits in two. It can fire twice, then the colony "has outgrown its food" and the clock stops, so the room is always clearable. Clearing before the first doubling pays 8 antigens.

**Combat**
- Squad of up to 6: **Neutrophil** fast shooter; **Macrophage** melee lunge, 35% chance to heal 1 HP on a kill; **B cell** antibodies mark the target for 3 s (+50% damage taken, slowed 30%, and capsule-piercing).
- Duplicate when full merges to tier II or III (+60% damage per tier).
- **Coccus** divides once if left alive (twice on severity V). **Bacillus** fast rod. **Colony** tanky cluster.
- **Vibrio** (swarm): tiny, fast, weaving comma-shaped swimmers that arrive in packs of 6. Weak alone, a problem for a squad of slow hitters.
- **Yeast** (multiplication): slow and tough; swells and pinches off a bud every 4.2 s. A bud grows into a full yeast in 7 s unless killed. Each yeast has a limited number of buds (3, then 1 for its daughters, then none), so a room cannot grow without end. Kill buds first.
- **Klebsiella** (strong shield): a rod in a slime capsule worth 18 damage that regrows 3.5 s after the last hit. Hits on an antibody-marked target skip the capsule, the same rule as the Pneumo Queen, so a B cell is the answer.
- Cilia and currents never push a germ harder than 70% of its own speed, so slow germs cannot be pinned out of reach.
- The first time a Vibrio, yeast, Klebsiella or colony appears in a run, a one-line field note says what it is and how to beat it.
- Organs block shots from both sides, so they are cover.
- 6 stat boosts, each with a "why" line.

## Test results (headless Chrome, production build)

- Type-check and build clean. No console errors. Single-file build runs offline and inside a sandboxed frame with a strict content policy.
- Mechanics checked directly: a plain hit on a capsule takes 0 health, a marked hit takes full damage, the capsule regrows; one yeast becomes 3 yeasts and 2 buds in 18 s; swarms arrive in sixes; the clock doubled 9 germs to 18 and paid the early-clear bonus; a lost run paid 11 memory cells, a won one 47 and unlocked severity II; three upgrades bought and applied to the next run; progress survived a page reload.
- A scripted bot explores every room, shops and fights all three bosses. Three runs per setting:

  | Severity | Upgrades | Result |
  |---|---|---|
  | I | none | 3 of 3 won |
  | II | none | 2 of 3 won, one death in the first area |
  | III | none | 2 of 3 won, one death in the first area |
  | IV | all | 3 of 3 won |
  | V | all | 3 of 3 won |
  | V | none | 0 of 3 (cannot happen in play: V is locked behind four wins) |

- A full run enters about 45 to 50 rooms. Most germs alive at once: about 15 to 19.
- Two stalls were found and fixed on the way: yeast could out-breed a small squad for 20 minutes (now a bud limit), and a cilia field could hold a slow yeast against a wall (now the 70% push cap).
- Runs last 6 to 8 minutes. Boss fights last about 20 to 80 seconds. The Pneumo fight is much shorter with a B cell in the squad, as intended.
- Before pathfinding was added, germs could wedge behind organs and stall a room. That is fixed and no run has stalled since.
- Room change costs 5–30 ms of script and about 50 ms of GPU work on a software renderer, hidden by the 0.3 s page-turn fade.
- Layout checked at 809×867 (2x) and 1280×800: HUD blocks do not overlap.

### Clips and polish pass (12 Dec, live on OpenGame since 12 Dec 13:3x UTC as release `009b97f6`, SUB-10158; jam entry kept, tracks RPG and ElevenLabs)

- **Opening** (`src/Clip.vue`, four scenes, about 26 s untouched): the queens' bacteria shown as harmless residents ("You have never been alone"), a row of white flags with "We come in peace" stamped "(Probably.)", one slipping through the lining and dividing, then the alarm and you rolling in with a squad. It plays before the first run only (`meta.opening`, cleared by "Reset progress"), and again from the title with O. This is the tie to the Honest AI Jam theme "We come in peace (probably)". The biology behind it: all seven queens are species that commonly live on healthy people.
- **Ending** (three scenes, about 20 s): the last queen topples, a temperature chart comes down to 37.0, memory cells settle on a shelf with the memory cells the run earned, stamped "Peace again. (Probably.)". It plays on every won run, before the results screen (`ui.clip` holds that screen back).
- Both are DOM and CSS over the game, built from the baked art the page already has (`ui.icons`, `ui.portraits`). Space, Enter, the right arrow or a click moves on; Esc skips. `Game.begin()` is what the Begin button and Enter call; `Game.start()` still starts a run directly and is what the tests use.
- **Area pages**: each area's title page now has a figure with you rolling in and three of that area's germs popping up with their names (`AREA_SPECIMENS` in `data.ts`); it sways in the lungs, beats in the bloodstream and heart, and glows red from the liver on. Pages stay up 4.5 s (first) or 5.5 s, still skipped by any key.
- **Unspent antigens** now become memory cells when a run ends, one per 25, and the end screen says how many came that way.
- **First-room deaths looked into.** 7 of 40 bot runs died in the first 45 s at severity I. Every one was the bot steering into the pocket between the uvula and the wall and standing there; germs do not block you, so a person can walk out through them. Nothing was changed for it. The same pocket exists beside the heart's papillary muscle and the brain's fold.
- Checks on this build: type-check and both builds clean; `clips.mjs` (every scene, keys, untouched run-through, narrow window) no errors; the regression set (mech, av, queens, finale, germs, evo, early, phase2, horde, ward, cards, chapter, champion) no errors; offline single-file and sandboxed strict-CSP both reach "playing"; bot at severity I: 3 of 4 full runs won, the fourth died in the first minute. The older tests now mark the opening as seen before pressing Begin.
- `Clip.vue`'s styles are `scoped` on purpose. Unscoped, its `.hero` and `.fallen` rules also hit the title screen's leucocyte figure and the end screen's figure (the leucocyte sat over the LEUKO title; the user caught it). `tools/screens-test.mjs` checks both screens after their animations settle.
- Not done: nobody has watched the clips with sound; the fever chart and the scenes were checked at 1280 wide and 430 wide only.

### Trailer for X (14 Dec)

- `Leuko trailer.mp4` (second cut, the one to post): 38.6 s, 1920x1080, 30 fps, H.264 + AAC, 35 MB. It opens cold on a liver abscess (horde room) at severity V with a fully evolved squad, captioned "Brotato meets The Binding of Isaac. Inside your own body", ending on "Abscess drained"; then a 2.1 s title, throat, bloodstream, mutation cards and an evolution, the brain, the Meningo Queen's banner and fight, and an end card with the play link and the inspiration line. The first cut (43.6 s) opened with 9 s of the game's opening scenes; the user found that too slow. The `hook` scene is still in the script but not in the cut.
- The cold open is staged to be as full as the game allows: germs are kept alive for the first 23 s of the abscess clock so the room is at its cap of 22, then released for the shot.
- Filmed from the real game by `tools/promo/shoot.mjs` with `tools/promo/lib.mjs`: the page's clock is stepped a frame at a time (Playwright `page.clock`) and CSS animations are moved by hand through the Web Animations API, so frames are exact however slow the screenshot is. One JPEG per frame, one encoded file per scene, joined without re-encoding. The scripts use absolute paths under `/home/claude/promo`.
- The footage is staged: squads, areas and rooms are set up for the camera, the cell is steered by script, and its health is topped up so no shot ends in a death. Captions and the two cards are overlays added for the film, not part of the game.
- Sound: the game's own `bgm-queen` throughout, plus a few of its effects at the cuts, levelled to about -15 LUFS. In-game shot and hit sounds are not in it. Nobody has listened to the mix; only its levels were measured.

### Source on GitHub (14 Dec)

- Public repository: https://github.com/zernonia/leuko, branch `main`. This folder is its working copy (`origin`). `node_modules`, `dist`, `dist-single`, `artifact` and `.opengame/` are ignored; `.opengame/project.json` holds a deploy key and must stay out.
- No licence file yet, so the code is public to read but all rights are reserved until the owner picks one.
- The trailer is not in the repository (35 MB).

### Known gaps

- **Balance is bot-checked only.** The bot kites well and dodges bullets badly, so treat every number as a first guess. With every upgrade bought the bot wins severity V three times out of three, so the top end is probably too easy for a good player. Severity V with no upgrades is brutal in the first rooms.
- Progress is per browser and per site address. If the jam host serves the game from a new address after a resubmission, saves start again.
- The bone marrow has five upgrades. It needs more sinks once the first 330 memory cells are spent (starting characters, a codex).
- **Economy**: one shop per floor leaves 100+ antigens unspent by the end. Mutations and more sinks are needed.
- The player does not path round organs (a human steers); only germs and the test bot do.
- Real-GPU frame rate was not measured (the test machine has no GPU).
- Audio has not been listened to by anyone (see Sound).
- With hordes, a full run is now 500 to 600 kills instead of about 320. Bot results after tuning: severity I 4 of 4, severity III with no upgrades 2 of 4, severity V with all upgrades 4 of 4.
- Mutation balance is a first guess. The bot picks mutations at random and wins severity I every time; a player choosing well will be stronger still.
- The Pneumo Queen can take over a minute without a B cell in the squad.
- **Deep areas and the final forms are bot-tuned only.** Nobody has played areas 4 to 7. The final Meningo Queen has never been beaten in a full run by the bot (it came within 3%). If she is too much, lower `finaleHp` first, then the jump chain in `stepMeningo`.
- At severity III with no upgrades the bot dies in the very first room about one run in eight (a swarm of vibrio on a lone neutrophil). Seen before this change too. Worth a look by hand.
- Late shops: with prices rising, 100 to 500 antigens can still be left over in areas 5 to 7.
- The Kleb Queen reuses the Pneumo Queen's capsule sprite, stretched. The four new queens share the existing queen music.

## Roadmap (Malaysia time)

| Day | Goal |
|---|---|
| Fri 11 | ~~Queen's door, area title pages, camera zoom, motion pass~~, ~~Core loop~~, ~~rooms and bosses~~, ~~Anatomy Plate art~~, ~~shaped rooms with anatomy~~, ~~three boss fights~~, ~~five severities~~, ~~memory cells and bone marrow~~, ~~swarm, budding and capsuled germs~~, ~~doubling clock~~ done. |
| Sat 12 | **Play it. Tune by hand.** Fix whatever feels wrong first. |
| Sun 13 | ~~XP and mutation picks~~, ~~NK, Eosinophil, Helper T~~ done on Fri 11. Remaining: more mutations, Killer T, Dendritic. |
| Mon 14 | Viruses (ignore you, infect tissue cells, which burst into more viruses). Inflammation meter. |
| Tue 15 | A treasure room and one more room type per area. ~25 mutations and items. Cancer as a late enemy if time allows. |
| Wed 16 | ~~Audio~~ done on Fri 11 (needs a listen). A narrator voice if wanted. |
| Thu 17 | Starting characters (as bone marrow unlocks), codex as a bound book of plates, end-of-run chart, biology fact-check, performance pass. **First submission.** |
| Fri 18 | Playtest, balance, fixes, final publish. |
| Sat 19 | Buffer until 3:59 pm. Emergencies only. |

**Cut order if behind:** cancer → codex depth → third character → Complement and Dendritic cells. Never cut: inflammation, mutations, the three boss fights.

## Biology to fact-check before shipping

Every line of text is a simplification written from general knowledge. Check each against a reliable source and soften anything shaky. Look at these first:

- Boss facts: "Streptococci grow in chains", "Pneumococcus grows in pairs inside a slippery capsule; antibodies give your cells a grip", "Staphylococci grow in clusters, like a bunch of grapes".
- Terrain labels: "Mucus, slows germs", "Cilia, sweep germs out", "Clot (platelets)", "Alveoli (air sacs)".
- Area facts: "Most germs get in through the nose and mouth", "Germs that get past the throat can settle deep in the lungs", "An infection that reaches the blood can spread everywhere."
- Boost lines: "Many immune cells work faster at fever temperature", "The body does much of its repair work while you sleep."
- Room names borrow real anatomy loosely (a "Vestibule" in the throat, a "Lobule" in the lungs). Fine as flavour; do not present the map as an accurate atlas.
- New germs and their first-sighting field notes (`FIELD_NOTES` in `data.ts`): Vibrio as a fast comma-shaped swimmer; "Yeast. It multiplies by budding" and the bud limit (real yeast cells do stop after a number of buds, but the numbers here are for balance); Klebsiella's slime capsule and antibodies getting past it.
- Doubling clock: bacteria do multiply by splitting in two, but 20 to 26 seconds is game time, not biology. Do not state a real doubling time without a source.
- Upgrade lines: "Marrow is where every blood cell is made", "Cells keep samples of old invaders on show long after the fight", "Some immune cells live in your tissues full time", "Nodes swell during an infection because the cells inside are multiplying", "Platelets plug a wound so the tissue underneath can mend".
- "Memory cells" as a currency and "immunity" as +20% damage are loose metaphors for immune memory. Severity names (Mild to Septic) are flavour, not clinical grades.
- New cells: NK cells really target the body's own infected or cancerous cells, not bacteria; eosinophils are best known against parasites and in allergy; helper T cells direct other cells. The roles here are simplified.
- Mutation lines (15 of them in `MUTATIONS`): check each "why", especially Histamine, Interferon, Complement cascade and Multi-lobed nucleus.
- "Resistant strain" hints at antibiotic resistance. The game never mentions antibiotics, so keep it as flavour.
- Macrophage healing on kills and hearts are game rewards, not biology.
- Early-area germs: diphtheria's toxin and club-shaped rods are real (the germ does not throw it); Aspergillus spore heads are real; malaria parasites do multiply inside red cells and burst out as merozoites, shown with the real ring form. Second forms: Candida really switches between yeast and thread (hyphal) forms; Entamoeba forms cysts; Clostridium forms spores. "Kill it before it reopens" is game language.
- Evolutions: NETs, multinucleated giant cells, plasma cells and degranulation are real. NK cells do not turn into a different "killer cell", and a helper T cell becoming an "effector" is a loose use of a real term. Each evolution's `why` line needs the same check as the rest.
- Heart and Liver germs: strep chains are real (viridans streptococci and heart valves); Salmonella leaving toxin is game language; the amoeba is modelled on Entamoeba, which does cause liver abscesses, but nothing drags a white cell in.
- New germs: Pseudomonas as a toxin "spitter" (it does make toxins and a blue-green pigment, but nothing spits), Listeria's comet tail (real, but it happens inside the body's own cells), Clostridium's drumstick shape and spore (real; "bursts into toxin when it dies" is game language).
- New areas (all from general knowledge): "Germs in the blood can settle on the valves of the heart", "All the blood from the gut is filtered through the liver", "The kidneys clean the blood", "A barrier guards the brain. Very few germs can cross it."
- New queen facts: enterococci on heart valves (endocarditis vegetations), Klebsiella's capsule, E. coli swimming with flagella "against the flow" (ascending urinary infection), meningococci crossing into the lining of the brain. Meningococcus is drawn as a pair of bean-shaped cells; Enterococcus as a short chain.
- New protect-room facts: "A damaged valve leaks for life", "The liver can regrow, but only from tissue that survives", "Each kidney has about a million of these filters, and lost ones are not replaced", "Most nerve cells are never replaced."
- New labels: Papillary muscle, Lobule, Bile, Sinusoid current, Glomerulus (filter), Tubule current, Filtrate, Neuron, Fold (gyrus), Glia. "Kupffer cells" was dropped. A queen "molting" between forms is pure game language; bacteria do not molt.
- The game must never read as medical advice. Keep it to how the body works.
