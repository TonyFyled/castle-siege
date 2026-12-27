PROJECT EXPANSION: KINGDOM DEFENSE SYSTEMS
MULTI-AGENT SWARM IMPLEMENTATION
You are continuing development of the existing medieval castle siege game.
Your task is to implement FIVE major interconnected gameplay systems:

1. Deployable soldiers and army command.
2. Hero units with abilities, equipment and progression.
3. Multiple enemy factions with unique combat behavior.
4. Dynamic random battlefield events.
5. Permanent progression, research and unlocks.

These systems must integrate into the existing game rather than operate as separate prototypes.
CRITICAL EXECUTION INSTRUCTIONS
USE THE SWARM.
Launch five specialized agents concurrently, with each agent owning one feature.
A sixth coordinating role, the integrator, must oversee architecture, shared interfaces, integration, balancing, testing and final quality.
Do not build everything sequentially.
Do not allow agents to rewrite existing systems unnecessarily.
Do not replace functional existing mechanics with placeholders.
The existing game already has:

* Castle and fortress architecture.
* Walls, gates and keep.
* Day/night cycle.
* Building and upgrades.
* Gold economy.
* Archer towers.
* Cannon towers.
* Mage towers.
* Spells.
* Boiling oil.
* Spike traps.
* Repair crews.
* Enemy AI.
* Siege equipment.
* Destruction.
* Wave progression.
* Procedural audio.
* Particles.
* Custom GLSL shaders.
* Camera controls.

Preserve and extend these systems.
The final game must remain a single HTML file using Three.js from a CDN, with no build step and no external assets.
All new systems must work with the existing game architecture.
AGENT 1 — DEPLOYABLE SOLDIERS AND ARMY COMMAND
OBJECTIVE
Transform the player from someone who only builds towers into an actual military commander.
Players must be able to recruit, deploy, position, upgrade and command friendly soldiers.
Soldiers should participate in real-time battles, defend walls, fight enemy units, protect siege entrances and respond to orders.
1. Soldier classes
Implement six distinct troop classes.
Swordsmen
Role: General-purpose melee infantry.
Appearance:

* Medieval chainmail or plate armor.
* Sword.
* Shield.
* Helmet.
* Leather belt and equipment.
* Individual color variations.

Abilities:

* Melee attacks.
* Shield blocking.
* Defensive formations.
* Protect nearby ranged units.

Combat behavior:

* Engage nearby enemies.
* Block incoming attacks.
* Form defensive lines.
* Retreat when critically injured if ordered.

Spearmen
Role: Anti-heavy-unit defense.
Appearance:

* Long wooden spears.
* Medium armor.
* Shield.
* Distinctive formation equipment.

Abilities:

* Increased damage against ogres and large creatures.
* Anti-cavalry defense.
* Defensive spear-wall formation.
* Extended melee range.

Spearmen should be particularly useful against enemies attempting to breach the gate.
Archers
Role: Ranged defense.
Appearance:

* Bows.
* Quivers.
* Leather armor.
* Hooded or helmeted variants.

Abilities:

* Standard arrows.
* Focused volley.
* Fire arrows as an unlockable upgrade.
* High-ground accuracy bonus.

Allow archers to occupy designated wall positions and defensive towers.
Crossbowmen
Role: Armor penetration.
Appearance:

* Detailed crossbows.
* Bolts.
* Heavier armor.

Abilities:

* High single-target damage.
* Armor penetration.
* Slower reload.
* Increased effectiveness against elite enemies.

Knights
Role: Elite defensive units.
Appearance:

* Heavy plate armor.
* Distinctive helmets.
* Swords.
* Shields.
* Cloaks.
* Mounted variants where appropriate.

Abilities:

* High health.
* Powerful attacks.
* Defensive aura.
* Charge attack.
* Improved resistance to enemy attacks.

Knights should be expensive but powerful.
Engineers
Role: Battlefield support.
Appearance:

* Work clothing.
* Tool belts.
* Hammers.
* Construction equipment.

Abilities:

* Repair walls.
* Repair damaged towers.
* Reinforce gates.
* Construct temporary barricades.
* Repair siege damage faster than ordinary crews.

Engineers should complement the existing repair crew system rather than duplicate it.
2. Recruitment system
Create a recruitment interface.
The player can recruit troops using gold.
Each unit should have:

* Recruitment cost.
* Health.
* Damage.
* Attack speed.
* Movement speed.
* Armor.
* Upkeep where applicable.
* Upgrade level.

Display available troops, costs, current army size and maximum capacity.
Introduce an army capacity system.
Capacity can increase through:

* Keep upgrades.
* Military research.
* Specific kingdom upgrades.

Recruitment should be possible during the day.
During the night, allow limited emergency recruitment if the player has unlocked the relevant technology.
3. Deployment and positioning
Players must be able to position soldiers strategically.
Implement:

* Wall assignments.
* Tower assignments.
* Gate defense.
* Courtyard defense.
* Ground patrols.
* Formation positioning.
* Rally points.

Allow players to click a soldier or squad and issue orders.
Commands:

* Move here.
* Defend position.
* Attack target.
* Hold position.
* Follow hero.
* Return to castle.
* Retreat.

Add visible ground markers when issuing commands.
Show the selected squad with a subtle outline or selection indicator.
Allow selection of multiple soldiers.
4. Formation system
Implement several tactical formations.
Shield wall

* Swordsmen align side by side.
* Increased frontal protection.
* Reduced movement speed.

Spear wall

* Spearmen point weapons outward.
* Strong against large enemies and cavalry.
* Reduced effectiveness against ranged attacks.

Archer line

* Archers position themselves at range.
* Improved firing efficiency.

Defensive circle

* Soldiers surround a protected unit.
* Useful for defending engineers and heroes.

Charge formation

* Knights move together towards a designated target.
* High impact damage.
* Vulnerable after the charge.

Formations must influence actual combat behavior, not simply change the appearance of units.
5. Soldier AI
Use finite state machines and squad-level coordination.
States:

* Idle.
* Moving.
* Forming.
* Defending.
* Attacking.
* Blocking.
* Retreating.
* Following.
* Repairing.
* Dead.

Implement:

* Target selection.
* Local avoidance.
* Friendly collision prevention.
* Enemy engagement.
* Formation maintenance.
* Position reassignment.

Soldiers should not all attack the same target if multiple threats exist.
They should prioritize enemies based on distance, threat and player orders.
6. Soldier animations
Create believable procedural animation.
Required animations:

* Idle.
* Walking.
* Running.
* Sword attack.
* Shield block.
* Spear thrust.
* Bow draw.
* Bow release.
* Crossbow reload.
* Death.
* Hit reaction.
* Charge.
* Repair.

Avoid rigid robotic movement.
Use procedural articulation and animation blending.
7. Soldier progression
Troops earn experience through combat.
Experience rewards:

* Enemy kills.
* Surviving waves.
* Boss encounters.
* Successful defensive actions.

Levels should improve relevant attributes.
Allow the player to upgrade troop equipment.
Examples:

* Better swords.
* Stronger armor.
* Improved shields.
* Better bows.
* Reinforced crossbows.

Veteran troops should have subtle visual differences.
8. Army HUD
Create an army command panel showing:

* Total soldiers.
* Available recruitment.
* Army capacity.
* Squad composition.
* Selected squad health.
* Squad orders.
* Formation.
* Experience and level.

The interface must remain compact and not obscure the battlefield.
AGENT 2 — HERO UNITS
OBJECTIVE
Introduce controllable legendary heroes who can directly influence battles.
Heroes should be powerful, visually distinctive and strategically important.
The player should choose a hero before beginning a run.
Heroes must have independent abilities, health, cooldowns, equipment and progression.
1. Hero classes
Implement four heroes.
THE WARLORD
Role: Frontline combat specialist.
Appearance:

* Heavy medieval plate armor.
* Large two-handed sword.
* Battle scars.
* Distinctive helmet.
* Dark red or bronze accents.

Abilities:
Whirlwind

* Spins with weapon extended.
* Damages nearby enemies.
* Multiple hit detection events.
* Impact particles.

Groundbreaker

* Slams weapon into the ground.
* Creates an expanding shockwave.
* Staggers nearby enemies.
* Deals additional damage to large enemies.

Battle Cry

* Temporary attack-speed and damage buff for nearby friendly soldiers.
* Soldiers respond with an animated rally.
* War drums intensify.

Ultimate: King's Wrath.
A powerful forward attack that damages multiple enemies and briefly knocks them back.
THE ARCHMAGE
Role: Magical battlefield control.
Appearance:

* Elaborate robes.
* Glowing staff.
* Arcane symbols.
* Floating magical particles.
* Animated magical effects.

Abilities:
Arcane Bolt

* Precision projectile.
* High single-target damage.

Frost Prison

* Creates a circular frost field.
* Freezes or slows enemies.
* Ice formations appear around affected enemies.

Arcane Shield

* Creates a protective barrier around friendly soldiers or the keep.

Ultimate: Arcane Cataclysm.
A massive magical explosion over a designated battlefield area.
THE RANGER
Role: Precision ranged combat.
Appearance:

* Hood.
* Leather armor.
* Bow.
* Quiver.
* Cloak.
* Distinctive equipment.

Abilities:
Piercing Shot

* Projectile passes through multiple enemies.

Explosive Arrow

* Area-of-effect explosion.

Hunter's Mark

* Marks a powerful enemy.
* Friendly towers and soldiers prioritize it.

Ultimate: Rain of Arrows.
A large volley targets a selected area.
THE PALADIN
Role: Defense and support.
Appearance:

* Heavy silver armor.
* Golden details.
* Shield.
* Holy weapon.
* Distinctive cape.

Abilities:
Healing Light

* Restores nearby friendly soldier health.

Divine Barrier

* Temporary protective shield around an area.

Shield of Valor

* Reduces damage taken by nearby troops and defensive structures.

Ultimate: Divine Intervention.
Temporarily restores nearby friendly units and significantly reinforces their defensive capabilities.
2. Hero controls
The hero must be directly controllable.
Controls:

* WASD: movement.
* Mouse: camera and aiming.
* Left mouse: basic attack.
* Right mouse: aim or special targeting depending on hero.
* Q: ability one.
* E: ability two.
* R: ability three.
* F: ultimate ability.
* Space: dodge or evade where supported.

Allow the player to switch between strategic camera and hero-controlled camera.
Make camera transitions smooth.
3. Hero combat
Implement:

* Melee hitboxes.
* Projectile targeting.
* Enemy lock-on.
* Damage feedback.
* Hit reactions.
* Stagger.
* Knockback.
* Dodge mechanics.
* Cooldowns.
* Ultimate charge.

Do not make abilities purely visual.
Every ability must interact with actual gameplay entities.
4. Hero progression
Each hero has:

* Level.
* Experience.
* Health.
* Damage.
* Ability levels.
* Ultimate charge.
* Equipment slots.

Implement equipment:

* Weapon.
* Armor.
* Accessory.
* Relic.

Examples:

* Sword of the Fallen King.
* Dragonhide Armor.
* Arcane Crystal.
* Guardian's Shield.

Equipment must produce meaningful gameplay changes.
5. Hero skill trees
Each hero gets a dedicated skill tree.
Warlord:

* Increased melee damage.
* Faster attacks.
* Larger shockwaves.
* Improved soldier buffs.

Archmage:

* Spell damage.
* Reduced cooldowns.
* Larger area effects.
* Longer freezes.

Ranger:

* Critical hits.
* Faster shooting.
* Improved range.
* Additional projectile penetration.

Paladin:

* Healing strength.
* Shield duration.
* Damage resistance.
* Improved repair support.

Use skill points earned through leveling.
6. Hero death and recovery
Heroes can be defeated.
Do not permanently remove a hero from a run after one mistake.
Implement:

* Knockdown state.
* Recovery timer.
* Revival mechanics.
* Increased recovery cost for repeated defeats.

Hero death should have meaningful consequences without making the game unnecessarily frustrating.
7. Hero presentation
Each hero needs:

* Selection screen.
* Character preview.
* Stats.
* Ability descriptions.
* Unique introduction.
* Dedicated UI portrait.
* Health bar.
* Ability cooldown indicators.
* Ultimate meter.

Hero models must look significantly more detailed than ordinary soldiers.
AGENT 3 — ENEMY FACTIONS
OBJECTIVE
Introduce distinct invading civilizations and monster factions.
Every faction must have a different visual identity, tactical approach, strengths and weaknesses.
The player must adapt their defenses depending on which faction is attacking.
Do not simply recolor existing infantry.
Create genuinely different enemy behaviors and silhouettes.
FACTION 1: THE IRON LEGION
Theme: Disciplined human military empire.
Visual identity:

* Heavy metal armor.
* Red and black banners.
* Organized formations.
* Military insignia.
* Siege engineering.

Units:

* Legion infantry.
* Shield guards.
* Crossbowmen.
* Elite knights.
* Siege engineers.
* Heavy battering ram.

Combat behavior:

* Organized formations.
* Shield-wall advances.
* Coordinated assaults.
* Protected siege equipment.
* Focused attacks on weak wall sections.

Weakness:

* Vulnerable to magical area attacks.
* Slower movement.
* Less effective when formations are disrupted.

FACTION 2: THE UNDEAD
Theme: Necromantic army.
Visual identity:

* Skeletons.
* Bone armor.
* Dark robes.
* Green and blue magical energy.
* Floating spectral particles.

Units:

* Skeleton infantry.
* Skeleton archers.
* Bone knights.
* Necromancers.
* Abominations.
* Bone giants.

Special abilities:

* Necromancers resurrect fallen enemies.
* Skeletons can reform after being damaged unless destroyed properly.
* Bone giants deal massive structural damage.
* Spectral units can temporarily bypass certain defensive obstacles.

Weakness:

* Vulnerable to fire.
* Vulnerable to holy damage.
* Necromancers are priority targets.

FACTION 3: THE ORC HORDE
Theme: Brutal, aggressive warrior civilization.
Visual identity:

* Heavy muscular bodies.
* Rough armor.
* War paint.
* Large weapons.
* Crude siege equipment.
* Tribal banners.

Units:

* Orc warriors.
* Berserkers.
* Trolls.
* War beasts.
* Ogre brutes.
* Heavy siege crews.

Special abilities:

* Berserkers increase attack speed when injured.
* Trolls regenerate health.
* War beasts charge defensive lines.
* Orc brutes deal high structural damage.

Weakness:

* Poor ranged protection.
* Vulnerable to focused archer fire.
* Berserkers are susceptible to crowd control.

FACTION 4: THE INFERNAL LEGION
Theme: Demonic invasion.
Visual identity:

* Charred armor.
* Molten cracks.
* Glowing eyes.
* Dark red and orange energy.
* Burning weapons.
* Smoke and embers.

Units:

* Hell infantry.
* Fire demons.
* Infernal archers.
* Flame casters.
* Flying demons.
* Infernal war beasts.

Special abilities:

* Fire attacks ignite structures.
* Flying demons bypass ordinary ground obstacles.
* Flame casters create burning areas.
* Demons resist ordinary fire damage.

Weakness:

* Vulnerable to frost.
* Vulnerable to certain magical attacks.
* More susceptible to crowd control than heavy armor suggests.

2. Faction selection and rotation
Introduce faction-based wave progression.
Do not spawn every faction randomly in every wave.
Create coherent invasion sequences.
Examples:

* Waves 1–4: Iron Legion.
* Wave 5: Iron Legion boss.
* Waves 6–9: Undead.
* Wave 10: Undead boss.
* Waves 11–14: Orc Horde.
* Wave 15: Orc boss.
* Waves 16–19: Infernal Legion.
* Wave 20: Infernal boss.

After wave 20, introduce mixed-faction invasions.
Randomize compositions within faction rules.
Allow special mixed-faction encounters for higher difficulty.
3. Faction bosses
Create a unique boss for each faction.
Iron Legion:
The Iron General.
Undead:
The Lich King.
Orc Horde:
The War Chief.
Infernal Legion:
The Infernal Overlord.
Each boss requires:

* Unique model.
* Large health bar.
* Introduction sequence.
* Multiple attack phases.
* Distinct abilities.
* Special audio.
* Unique death sequence.
* Reward drops.

Bosses must be actual combat encounters, not just oversized enemies with extra health.
4. Faction-specific mechanics
Introduce faction resistance and weaknesses.
Damage types:

* Physical.
* Fire.
* Frost.
* Lightning.
* Holy.
* Arcane.

Enemies should respond differently to each damage type.
Make these mechanics visible in the combat feedback.
Avoid requiring players to memorize hidden statistics.
5. Enemy intelligence
Faction AI should change tactics based on the fortress.
Examples:
Iron Legion:

* Concentrates on one gate.
* Uses shield formations.
* Protects siege equipment.

Undead:

* Uses necromancers behind infantry.
* Resurrects fallen soldiers.
* Exploits damaged walls.

Orcs:

* Rush multiple entry points.
* Use aggressive heavy units.
* Target weak structures.

Infernal Legion:

* Uses flying attacks.
* Creates burning ground.
* Targets clusters of defenses.

AGENT 4 — DYNAMIC BATTLEFIELD EVENTS
OBJECTIVE
Make every playthrough unpredictable.
Every night should have a chance of introducing a battlefield event that changes the player's strategy.
Events must affect actual game systems.
They must not be purely cosmetic announcements.
1. Environmental events
Heavy rain
Effects:

* Reduces visibility.
* Makes terrain muddy.
* Affects movement speed.
* Extinguishes some fires.
* Reduces fire-based damage.
* Changes environmental audio.

Visuals:

* Procedural rain.
* Wet surfaces.
* Water accumulation.
* Reflections.
* Atmospheric fog.

Thunderstorm
Effects:

* Random lightning strikes.
* Potential damage to exposed structures.
* Brief illumination of the battlefield.
* Temporary electrical effects.

Visuals:

* Dynamic clouds.
* Lightning bolts.
* Thunder.
* Rain.
* Flashes.

Dense fog
Effects:

* Reduced enemy visibility.
* Reduced effective archer range.
* More dangerous surprise attacks.
* Reduced battlefield awareness.

Visuals:

* Layered fog.
* Reduced distant contrast.
* Moving atmospheric particles.

Blizzard
Effects:

* Reduced movement speed.
* Frost accumulation.
* Reduced visibility.
* Frost vulnerability for certain units.

Visuals:

* Snow particles.
* Snow accumulation.
* Frozen surfaces.
* Wind effects.

Earthquake
Effects:

* Random wall damage.
* Temporary troop disruption.
* Potential structural collapse.
* Altered terrain in limited areas.

Visuals:

* Camera shake.
* Falling stones.
* Dust clouds.
* Ground cracks.

2. Strategic events
Supply caravan
A merchant caravan arrives during the day.
The player can purchase:

* Gold.
* Building materials.
* Soldier equipment.
* Healing supplies.
* Rare relics.

Allow the player to choose between buying and saving gold.
Reinforcements
Friendly soldiers arrive.
Possible units:

* Swordsmen.
* Archers.
* Knights.
* Engineers.

The composition should vary.
Plague outbreak
A disease affects part of the army.
Effects:

* Temporary reduction in soldier health.
* Reduced attack speed.
* Reduced recovery.

Allow the player to spend resources on treatment.
Sabotage
A hidden infiltrator damages a selected defensive structure.
The player must identify and eliminate the threat.
Deserters
Some low-morale soldiers attempt to leave.
The player can:

* Spend gold to restore morale.
* Use the hero's abilities.
* Accept losing some troops.

Emergency supplies
The player discovers resources in the surrounding environment.
Allow deployment of a small gathering squad.
3. Special magical events
Blood Moon

* Red atmospheric lighting.
* Stronger undead enemies.
* Increased enemy aggression.
* Higher rewards.
* More dangerous bosses.

Arcane Storm

* Magical energy appears across the battlefield.
* Spell cooldowns may change.
* Random magical explosions occur.
* Certain magical defenses become more powerful.

Solar Eclipse

* Sudden darkness.
* Stronger shadow-based enemies.
* Reduced visibility.
* Unique rewards.

4. Event selection system
Events should be selected through a weighted random system.
Avoid repeating the same event too frequently.
Use:

* Event rarity.
* Cooldown.
* Difficulty requirements.
* Faction compatibility.
* Current weather.
* Wave number.

Allow multiple events in advanced difficulties, but prevent combinations that make survival impossible.
5. Event presentation
Each event should receive:

* Notification.
* Short description.
* Visual transition.
* Audio cue.
* Gameplay effect.
* Optional player decision.

Use cinematic introductions for major events.
Display event duration and active effects in the HUD.
AGENT 5 — PERMANENT PROGRESSION, RESEARCH AND UNLOCKS
OBJECTIVE
Give players reasons to return after losing a run.
Introduce a meta-progression system that persists between separate playthroughs.
A failed defense should still provide some progress.
However, permanent progression must not make the game trivial.
1. Persistent currency
Introduce a second currency called KINGDOM RENOWN.
Gold is used during individual runs.
Renown is earned through:

* Completing waves.
* Defeating bosses.
* Reaching new milestones.
* Completing challenges.
* Discovering new enemy factions.
* Surviving difficult events.

Renown persists between runs.
Use it to unlock:

* New heroes.
* New equipment.
* Research.
* Starting bonuses.
* Additional defenses.
* Cosmetic rewards.

Do not make Renown replace the existing gold economy.
2. Technology tree
Create four major research branches.
MILITARY
Research:

* Better swords.
* Stronger armor.
* Improved shields.
* Advanced archery.
* Crossbow penetration.
* Knight training.
* Larger army capacity.
* Faster recruitment.
* Improved soldier morale.

ENGINEERING
Research:

* Reinforced walls.
* Stronger gates.
* Improved battlements.
* Advanced cannons.
* Faster repairs.
* Better siege defenses.
* Improved tower range.
* Additional defensive structures.

ARCANE
Research:

* Increased spell damage.
* Reduced spell cooldowns.
* Stronger frost.
* Improved lightning.
* More powerful meteor strikes.
* Magical barriers.
* Elemental resistance.
* Improved hero abilities.

ECONOMY
Research:

* Increased starting gold.
* Improved gold rewards.
* Reduced building costs.
* Merchant discounts.
* Additional resource capacity.
* Better supply caravans.
* Improved Renown rewards.

3. Research interface
Create an interactive technology tree.
Visual direction:

* Dark medieval parchment.
* Antique gold highlights.
* Engraved icons.
* Connecting research paths.
* Locked and unlocked states.
* Clear descriptions.

Each node must show:

* Research name.
* Cost.
* Prerequisites.
* Gameplay effect.
* Current level.
* Unlock status.

Make it possible to inspect the effects before purchasing.
4. Relic system
Introduce rare equipment and magical relics.
Examples:
Dragon Heart:

* Increases fire damage.

King's Crown:

* Increases gold earned.

Frozen Soul:

* Improves frost abilities.

Titan's Hammer:

* Improves structural durability.

Necromancer's Grimoire:

* Unlocks a limited necromantic ability.

Guardian's Sigil:

* Strengthens friendly soldiers.

Phoenix Feather:

* Provides one emergency hero revival.

Relics must have unique gameplay effects.
Some relics should be mutually exclusive or have drawbacks.
5. Equipment
Create equipment slots:

* Weapon.
* Armor.
* Accessory.
* Relic.

Allow equipment to be assigned to heroes.
Equipment should affect actual statistics and sometimes unlock new abilities.
Create multiple rarity levels:

* Common.
* Uncommon.
* Rare.
* Epic.
* Legendary.

Use visual changes where practical.
6. Unlock system
Progressively unlock:

* Heroes.
* Soldier classes.
* Advanced defenses.
* Faction information.
* Relics.
* Research nodes.
* Starting bonuses.

Do not unlock everything immediately.
Give players meaningful milestones.
7. Persistence
Because the game must remain a single HTML file with no backend, use browser localStorage for persistent progression.
Save:

* Renown.
* Unlocked heroes.
* Research.
* Equipment.
* Relics.
* Best wave.
* Statistics.
* Achievements.
* Selected preferences.

Implement:

* Automatic saving.
* Save versioning.
* Validation.
* Default values.
* Reset progress confirmation.
* Graceful handling of unavailable or corrupted storage.

Do not save temporary run state as permanent progression unless explicitly intended.
INTEGRATOR — SHARED ARCHITECTURE AND SYSTEM INTEGRATION
You are responsible for merging all five systems.
Do not let the agents independently create duplicate managers or global variables.
Create a central architecture that allows all systems to communicate.
Suggested managers:

* ArmyManager.
* SquadManager.
* HeroManager.
* FactionManager.
* EventManager.
* ProgressionManager.
* ResearchManager.
* RelicManager.
* EquipmentManager.

Reuse existing:

* EnemyManager.
* DefenseManager.
* DamageSystem.
* EconomyManager.
* WaveManager.
* WorldManager.
* AudioManager.
* ParticleManager.
* UIManager.

Shared event architecture
Implement a central event bus.
Suggested events:
army:unit-recruited
army:unit-selected
army:order-issued
army:squad-defeated
army:unit-level-up
hero:ability-used
hero:level-up
hero:knocked-down
hero:revived
faction:invasion-started
faction:boss-spawned
faction:boss-defeated
event:started
event:ended
event:choice-made
progression:renown-earned
progression:research-unlocked
progression:relic-acquired
game:day-started
game:night-started
game:wave-completed
game:run-ended
Shared gameplay rules

1. Soldiers must be valid targets for enemy AI.
2. Heroes must interact with all enemy factions.
3. Hero abilities must use the shared damage system.
4. Faction resistances must affect tower damage.
5. Faction weaknesses must affect hero abilities.
6. Battlefield events must modify actual game variables.
7. Permanent research must influence run initialization.
8. Relics must influence actual gameplay.
9. Gold and Renown must remain separate.
10. All new UI must fit the existing HUD design.

Avoid hardcoded interactions between unrelated agents.
Use event-driven communication wherever possible.
GAMEPLAY BALANCING
The five systems must work together without making the game too easy or excessively difficult.
Introduce difficulty scaling.
Early waves:

* Small army.
* Limited troop types.
* Basic faction mechanics.
* Few simultaneous events.

Middle waves:

* Mixed enemy compositions.
* More demanding tactical choices.
* Stronger bosses.
* More dangerous events.

Late waves:

* Coordinated faction attacks.
* Multiple attack lanes.
* Elite enemy combinations.
* More demanding resource management.
* Strong boss encounters.

Permanent progression should provide advantages but never guarantee victory.
Heroes should be powerful without replacing towers and soldiers.
Soldiers should be useful without making defensive construction irrelevant.
Random events should create interesting decisions rather than arbitrary punishment.
VISUAL AND ANIMATION REQUIREMENTS
The five systems must match the existing game's visual quality.
Do not introduce low-quality placeholder models.
Use procedural geometry, detailed material variation, custom GLSL and carefully designed animation.
New characters must have:

* Distinct silhouettes.
* Proper proportions.
* Detailed armor and equipment.
* Material variation.
* Idle animations.
* Combat animations.
* Hit reactions.
* Death animations.

Reuse geometry and materials intelligently.
Soldier shaders
Use existing stone, wood, metal and cloth shader libraries where possible.
Extend them for:

* Armor scratches.
* Cloth movement.
* Leather roughness.
* Metal reflections.
* Dirt accumulation.
* Battle wear.

Hero visual effects
Implement custom shaders for:

* Warlord shockwaves.
* Archmage runes.
* Ranger projectiles.
* Paladin barriers.
* Healing effects.
* Ultimate abilities.

Faction visual effects
Iron Legion:

* Metallic reflections.
* Banner movement.
* Dust.

Undead:

* Spectral particles.
* Necromantic glow.
* Bone materials.

Orcs:

* Weathered armor.
* Dust.
* Heavy impact effects.

Infernal Legion:

* Molten cracks.
* Fire.
* Embers.
* Heat distortion.

Dynamic weather shaders
Rain:

* Wet material response.
* Surface droplets.
* Water accumulation.

Snow:

* Accumulation masks.
* Frost.
* Ice.

Fog:

* Depth-aware atmospheric blending.

All new shaders must integrate with existing lighting and color management.
UI AND PLAYER EXPERIENCE
Expand the existing UI instead of replacing it.
Add the following screens:

1. Army recruitment.
2. Squad command.
3. Hero selection.
4. Hero ability interface.
5. Faction information.
6. Battlefield event notifications.
7. Kingdom progression.
8. Technology tree.
9. Relic inventory.
10. Equipment management.

Use consistent medieval visual design.
Use readable text, clear icons and restrained animation.
Do not overcrowd the battlefield.
The player should always understand:

* Which troops are selected.
* What orders they have.
* Which hero is active.
* Which enemy faction is attacking.
* Which event is active.
* What upgrades are available.
* What resources are needed.

Provide tutorials for new mechanics.
PERFORMANCE REQUIREMENTS
The expanded game must still target 60 FPS on reasonably capable desktop hardware.
This is particularly important because friendly soldiers, enemy armies, heroes, particles and siege equipment will all be active simultaneously.
Use:

* InstancedMesh.
* Shared geometries.
* Object pooling.
* Squad-level AI updates.
* Simplified distant characters.
* Animation LOD.
* Spatial partitioning.
* Capped particle counts.
* Efficient targeting.
* Frustum culling.
* Reusable materials.
* Reduced shadow casting for distant units.

Do not give every soldier expensive independent calculations every frame.
Use lower-frequency AI updates for distant units.
Preserve visual quality around the active combat area.
TESTING AND VALIDATION
After integration, test every feature in the actual running game.
Soldier tests

* Recruit every troop class.
* Select squads.
* Issue movement orders.
* Change formations.
* Attack enemies.
* Defend the gate.
* Repair structures.
* Verify experience and upgrades.

Hero tests

* Select all four heroes.
* Move and attack.
* Use every ability.
* Verify cooldowns.
* Test ultimate abilities.
* Test leveling.
* Test equipment.
* Test hero defeat and revival.

Faction tests

* Spawn all four factions.
* Verify unique appearances.
* Verify unique AI.
* Test resistance and weakness mechanics.
* Test boss encounters.
* Verify wave transitions.

Event tests

* Trigger every weather event.
* Trigger strategic events.
* Trigger magical events.
* Verify their actual gameplay effects.
* Verify event duration and expiration.
* Verify event combinations do not break the game.

Progression tests

* Earn Renown.
* Purchase research.
* Unlock heroes.
* Acquire relics.
* Equip items.
* Restart the game.
* Verify persistent data.
* Test corrupted or missing saves.
* Test reset progression.

Integration tests

* Verify soldiers, heroes and towers share the same damage system.
* Verify enemies can attack friendly soldiers.
* Verify friendly soldiers can attack every faction.
* Verify weather affects combat.
* Verify research affects run statistics.
* Verify hero equipment affects abilities.
* Verify all five systems work simultaneously.

Fix all discovered bugs.
Do not report a feature as complete unless it has actually been tested.
FINAL DELIVERABLE
Produce the updated single HTML file.
Preserve all existing game functionality.
The expanded game must have:

* Functional army recruitment and command.
* Four playable heroes.
* Four distinct enemy factions.
* Dynamic battlefield events.
* Permanent kingdom progression.
* A complete research tree.
* Relics and equipment.
* Functional UI.
* Persistent saves.
* Balanced gameplay.
* High-quality visuals.
* Stable performance.

No fake buttons.
No nonfunctional abilities.
No placeholder enemy factions.
No disconnected progression systems.
No missing functionality.
FINAL DIRECTIVE
Treat this as a major expansion of an existing game.
Use all five agents in parallel.
Have each agent build and test its assigned system.
Integrate continuously.
Prioritize actual gameplay depth, visual quality and system interactions.
Do not simply add five menus and call the expansion complete.
The player must feel like they are commanding an actual medieval kingdom under siege.
Build it, integrate it, test it, balance it and deliver the finished HTML file.