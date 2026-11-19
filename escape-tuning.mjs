/* Every gameplay number for EXIT 01 lives here. Logic files must not inline
 * magic numbers. Names follow the v3 design document, section 5.
 *
 * v4 retune: EXIT 01 is a "walk past them" stealth run, not a reflex test.
 * Cones are short, reaction windows are long, giving up is quick, and nothing
 * moves faster than a sprinting player. A bite is always fatal, so every other
 * system is tuned to make the bite avoidable rather than survivable. */
export const TUNE=Object.freeze({
  // 4-2 sight and exposure. Short cones so a zombie reads as a thing you route
  // around; a two-second stare before a chase so stepping back always works.
  VISION_FOV_DEG:85,VISION_RANGE_LIT:6,VISION_RANGE_DARK:3,CROUCH_VISION_MULT:.42,CLOSE_RANGE_ALWAYS_SEEN:1.4,
  VISION_HEIGHT_TOLERANCE:1.9,
  EXPOSURE_TO_ALERT:.9,EXPOSURE_TO_CHASE:2.2,EXPOSURE_DECAY:1.3,
  // 4-1 state machine. Short searches and a fast give-up keep the map walkable.
  SEARCH_MIN:2.5,SEARCH_MAX:4,ATTACK_TELL:.75,ATTACK_TELL_RANGE:1.6,
  ALERT_FORGET:2,CHASE_FORGET:.9,CHASE_HUNT_MAX:5,KNOCK_DURATION:1.4,
  // 4-3 noise radii. Player-made sound carries about a third as far as v3;
  // the tools the player throws on purpose stay loud.
  NOISE_RADIUS_CROUCH:.6,NOISE_RADIUS_WALK:2,NOISE_RADIUS_SPRINT:5.5,NOISE_RADIUS_NOISY_FLOOR:5,
  NOISE_RADIUS_BOTTLE:12,NOISE_RADIUS_KILL:6,NOISE_RADIUS_SHOVE:7,NOISE_RADIUS_PRY:8,
  NOISE_RADIUS_SMS:4,NOISE_RADIUS_EMERGENCY:8,NOISE_RADIUS_FOUND_PHONE:10,NOISE_RADIUS_MOTOR:18,
  NOISE_RADIUS_DOOR:9,NOISE_RADIUS_ALARM:60,NOISE_RADIUS_SHUTTER:10,
  // 4-4 zone noise contributions
  ZONE_ADD_WALK:.6,ZONE_ADD_SPRINT:2.5,ZONE_ADD_NOISY_FLOOR:3.5,ZONE_ADD_BOTTLE:25,ZONE_ADD_KILL:14,
  ZONE_ADD_SHOVE:20,ZONE_ADD_PRY:35,ZONE_ADD_SMS:10,ZONE_ADD_EMERGENCY:25,ZONE_ADD_FOUND_PHONE:25,
  ZONE_ADD_MOTOR:100,ZONE_ADD_DOOR:8,ZONE_ADD_ALARM:40,ZONE_ADD_SHUTTER:6,
  // 4-3 propagation between zones
  ZONE_SPREAD_OPEN:.5,ZONE_SPREAD_CLOSED:.25,ZONE_SPREAD_CUTOFF:.2,
  // 4-4 quiet zones (staging arrives in Phase 2; the ledger already runs)
  QUIET_DECAY_DELAY:1.5,QUIET_DECAY_PER_SEC:11,QUIET_STAGE_STIR:35,QUIET_STAGE_EMERGE:65,QUIET_STAGE_SWARM:100,
  QUIET_SWARM_LOCK:20,QUIET_SWARM_COOLDOWN:30,QUIET_GRACE:30,QUIET_SPAWN_MIN_DIST:10,QUIET_SPAWN_TELL:2,
  QUIET_FAKE_SOUND_MIN:20,QUIET_FAKE_SOUND_MAX:40,
  // 4-4 hordes
  HORDE_FOV_DEG:120,HORDE_VISION:5,HORDE_SEARCH:8,HORDE_SPEED_MULT:.5,HORDE_LURE_DURATION:20,
  // 4-6 crowbar and stealth. There is no grab minigame any more: contact kills,
  // so the crowbar only ever opens doors and takes an unaware enemy from behind.
  CROWBAR_STAGES:4,
  STEALTH_KILL_RANGE:1.7,STEALTH_KILL_BACK_DEG:140,STEALTH_KILL_HOLD:.8,
  // 4-7 phone (Phase 3)
  PHONE_SCREEN_LIGHT_RANGE:4,FOUND_PHONE_DELAY:10,FOUND_PHONE_RING:6,
  // 4-5 posture. Crouching costs less speed and makes far fewer noise events.
  CROUCH_SPEED_MULT:.62,
  FOOTSTEP_INTERVAL_CROUCH:.95,FOOTSTEP_INTERVAL_WALK:.7,FOOTSTEP_INTERVAL_SPRINT:.46,
  // Legacy (non-chapter) hiding keeps its own timing; the chapter uses SEARCH_MIN..MAX.
  LEGACY_HIDE_SECONDS:3.5,
  // S5 horn rhythm, heartbeat. The heartbeat is the only warning channel, so it
  // reaches further than any enemy can see.
  HORN_INTERVAL:15,HORN_FREEZE:3,HEARTBEAT_RANGE:15,

  // Enemy archetypes. Nothing here beats the player's 4.3 m/s sprint.
  LISTENER_SPEED:.8,LISTENER_RUSH:1.25,LISTENER_SEARCH:2,
  RUNNER_SPEED:.86,RUNNER_SIGHT:8,RUNNER_ANGLE:60,RUNNER_WAIT:3.5,
  FIRESUIT_SPEED:.55,FIRESUIT_SIGHT:9,
  WALKER_SEARCH:2,IDLE_WANDER_RADIUS:1.6,IDLE_WANDER_INTERVAL:[4,9],

  // Scripted set pieces still in place until their Phase rewrites land
  BOTTLE_INVESTIGATE:6,BOTTLE_THROW_RANGE:15,BOTTLE_FLIGHT:.75,BAG_SLOTS:3,
  CAR_ALARM_DURATION:26,ALARM_PULSE:.6,HORDE_RETURN_DELAY:20,
  PANEL_TELL:1,PANEL_SEARCH:2,S3_ALARM_LURE_DURATION:18,S3_ALARM_RUSH:2.8,S3_HORDE_SPEED:1.5,
  S3_SHUTTER_DURATION:4,S3_SHUTTER_INTERVAL:1,S3_SKIP_X:20,S3_SKIP_Z:-50.1,
  // Shared "arm in the gap" beat, used by the S5 barricades.
  ARM_REACT:2.6,ARM_PENALTY:9,
  S5_HOLD_DURATION:55,S5_BARRICADE_GAUGE:100,S5_BARRICADE_REPAIR_HOLD:1.6,S5_BARRICADE_REPAIR:55,
  // The companion crisis has to open and close inside S5_HOLD_DURATION, or the
  // window stops ticking the moment the bus door opens.
  S5_EVENT_LEFT:15,S5_EVENT_FIRE:28,S5_EVENT_RUNNERS:40,S5_EVENT_COMPANION:38,S5_COMPANION_WINDOW:14,
  /* The hold is 55 s instead of 90, but a barricade left alone still falls: each
   * one needs roughly one 1.6 s shove, where v3 wanted three 3 s shoves. */
  S5_DRAIN:[1.75,1.7,1.68],S5_LEFT_SURGE:.3,S5_FIRESUIT_DRAIN:1.4,S5_COMPANION_DRAIN:.5,S5_COMPANION_CRISIS:16,
  S5_RUNNER_JUMP:.74,S5_ARM_FIRST:11,S5_ARM_INTERVAL:7.5,S5_BUS_ARRIVAL:2.2,
  EXTINGUISHER_USES:3,EXTINGUISHER_RANGE:4,EXTINGUISHER_ANGLE:50,EXTINGUISHER_STUN:5,
  EXTINGUISHER_SMOKE:4,EXTINGUISHER_PULSE:1,

  COMPANION_DISTANCE:[1.5,3],COMPANION_RECOVER:6,COMPANION_WARNING_RANGE:10,COMPANION_WARNING_COOLDOWN:6,
  NOTIFICATION_SECONDS:4,TRAIN_BANG_SECONDS:5,ENV_MOTION_SECONDS:1.8,CAR_DOOR_STUN:4,
  DEBUG_NOISE_SECONDS:.5,FIRST_TRAIN_TITLE_SECONDS:720,ENDING_BOARD_DURATION:2.8,
  USE_REACH:1.75,USE_HEIGHT:.52,SAFE_WAIT:1,STREET_NAV_CELL:1,OUTDOOR_TARGET_REPATH:1.1,
});

/* 4-11 difficulty. Placement and routes never change with difficulty; only how
 * far enemies see and how fast a zone forgets the noise you made. `easy` is the
 * default because EXIT 01 is meant to be finished. */
export const DIFFICULTIES=Object.freeze({
  easy:{name:'쉬움',durability:6,sight:.75,quietDecay:13},
  normal:{name:'보통',durability:TUNE.CROWBAR_STAGES,sight:.9,quietDecay:TUNE.QUIET_DECAY_PER_SEC},
  hard:{name:'어려움',durability:3,sight:1,quietDecay:7},
});

export const TOOLS=Object.freeze({bottle:{name:'유리병',uses:1},extinguisher:{name:'소화기',uses:TUNE.EXTINGUISHER_USES},remote:{name:'차량 리모컨 키',uses:1}});

/* 4-3 source table. radius drives who hears it, zoneAdd drives the quiet-zone
 * ledger, and `reach` caps how far a plain walker will escalate. */
export const NOISE_SOURCES=Object.freeze({
  crouch:{radius:TUNE.NOISE_RADIUS_CROUCH,zoneAdd:0,reach:'alert'},
  walk:{radius:TUNE.NOISE_RADIUS_WALK,zoneAdd:TUNE.ZONE_ADD_WALK,reach:'alert'},
  sprint:{radius:TUNE.NOISE_RADIUS_SPRINT,zoneAdd:TUNE.ZONE_ADD_SPRINT,reach:'investigate'},
  floor:{radius:TUNE.NOISE_RADIUS_NOISY_FLOOR,zoneAdd:TUNE.ZONE_ADD_NOISY_FLOOR,reach:'investigate'},
  bottle:{radius:TUNE.NOISE_RADIUS_BOTTLE,zoneAdd:TUNE.ZONE_ADD_BOTTLE,reach:'investigate'},
  kill:{radius:TUNE.NOISE_RADIUS_KILL,zoneAdd:TUNE.ZONE_ADD_KILL,reach:'investigate'},
  shove:{radius:TUNE.NOISE_RADIUS_SHOVE,zoneAdd:TUNE.ZONE_ADD_SHOVE,reach:'investigate'},
  pry:{radius:TUNE.NOISE_RADIUS_PRY,zoneAdd:TUNE.ZONE_ADD_PRY,reach:'investigate'},
  sms:{radius:TUNE.NOISE_RADIUS_SMS,zoneAdd:TUNE.ZONE_ADD_SMS,reach:'investigate'},
  emergency:{radius:TUNE.NOISE_RADIUS_EMERGENCY,zoneAdd:TUNE.ZONE_ADD_EMERGENCY,reach:'investigate'},
  phone:{radius:TUNE.NOISE_RADIUS_FOUND_PHONE,zoneAdd:TUNE.ZONE_ADD_FOUND_PHONE,reach:'investigate'},
  motor:{radius:TUNE.NOISE_RADIUS_MOTOR,zoneAdd:TUNE.ZONE_ADD_MOTOR,reach:'investigate'},
  door:{radius:TUNE.NOISE_RADIUS_DOOR,zoneAdd:TUNE.ZONE_ADD_DOOR,reach:'investigate'},
  alarm:{radius:TUNE.NOISE_RADIUS_ALARM,zoneAdd:TUNE.ZONE_ADD_ALARM,reach:'investigate'},
  shutter:{radius:TUNE.NOISE_RADIUS_SHUTTER,zoneAdd:TUNE.ZONE_ADD_SHUTTER,reach:'investigate'},
});
