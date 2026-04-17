const STORAGE_KEY = "polymer-chain-rush-v1";
const FACT_DECK = [
  {
    threshold: 120,
    title: "Initiation",
    body: "An initiator creates the first radical site, opening the chain-growth reaction."
  },
  {
    threshold: 280,
    title: "Propagation",
    body: "Each monomer addition transfers the radical to the chain end, so growth can continue."
  },
  {
    threshold: 520,
    title: "Oxygen Quench",
    body: "Oxygen can intercept radical intermediates and suppress polymerization by forming less reactive species."
  },
  {
    threshold: 880,
    title: "Termination",
    body: "Two radicals can terminate when they meet, ending the chain's ability to keep propagating."
  },
  {
    threshold: 1280,
    title: "Combination",
    body: "Combination termination joins radical fragments into one dead chain, removing radical activity."
  },
  {
    threshold: 1800,
    title: "Disproportionation",
    body: "Disproportionation transfers a hydrogen atom between radicals, producing two non-radical chains."
  }
];

const RIVAL_PROFILES = [
  {
    id: "rival-a",
    name: "Peroxy Pip",
    color: "#ff78d2",
    accent: "#ffb6e8",
    behavior: {
      anchorWeight: 0.34,
      contestPenalty: 135,
      hazardPenalty: 90,
      scatterTurn: -1.25,
      scatterDistance: 74
    }
  },
  {
    id: "rival-b",
    name: "Azo Blaze",
    color: "#ffd96c",
    accent: "#fff0ad",
    behavior: {
      anchorWeight: 0.18,
      contestPenalty: 180,
      hazardPenalty: 70,
      scatterTurn: 1.6,
      scatterDistance: 96
    }
  },
  {
    id: "rival-c",
    name: "Nitro Flick",
    color: "#9a89ff",
    accent: "#c8bdff",
    behavior: {
      anchorWeight: 0.42,
      contestPenalty: 150,
      hazardPenalty: 135,
      scatterTurn: -2.1,
      scatterDistance: 82
    }
  }
];

const CONFIG = {
  width: 1000,
  height: 620,
  playerRadius: 13,
  rivalRadius: 12,
  pickupRadius: 7,
  chainSpacing: 17,
  maxDt: 0.035,
  basePlayerSpeed: 188,
  playerBoostMultiplier: 1.18,
  playerBoostDrainRate: 3.4,
  rivalBoostMultiplier: 1.15,
  rivalBoostDrainRate: 2.2,
  baseRivalSpeed: 144,
  rivalAvoidanceSpeed: 126,
  rivalTargetStickiness: 22,
  rivalReservationPenalty: 140,
  rivalAnchorWeight: 0.22,
  rivalSeparationRadius: 96,
  rivalSeparationStrength: 0.9,
  rivalPickupCrowdRadius: 150,
  rivalTargetLeadPenalty: 0.025,
  rivalScatterTimeMin: 0.34,
  rivalScatterTimeMax: 0.72,
  headCollisionDistance: 28,
  tailCollisionRadius: 14,
  tailCollisionStartIndex: 3,
  branchGainMultiplier: 0.85,
  branchGainFloor: 2,
  chainLag: 0.078,
  spawnInterval: 0.95,
  maxPickupsBase: 15,
  hazardInterval: 7.6,
  maxHazardsBase: 2,
  hazardWarnSeconds: 1.8,
  hazardLifetime: 12.5,
  hazardGrowthRate: 14,
  hazardStartRadius: 18,
  hazardMaxRadius: 48,
  hazardSpeedMin: 22,
  hazardSpeedMax: 56,
  terminatorInterval: 11.5,
  terminatorRadius: 11,
  terminatorSpeed: 200,
  terminatorTurnRate: 2.9,
  terminatorKillChance: 0.05,
  terminatorEscapeLossMinRatio: 0.25,
  terminatorEscapeLossMaxRatio: 0.25,
  terminatorLifetimeMin: 10,
  terminatorLifetimeMax: 10,
  rivalRespawnDelay: 15,
  rivalCount: 3,
  streakWindow: 2.35,
  streakBonusStep: 0.12,
  phaseDuration: 24,
  milestoneMessageDuration: 2.2,
  eventLogLimit: 6
};

/**
 * @typedef {"standby" | "running" | "paused" | "terminated"} RunState
 */

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const randomRange = (min, max) => min + Math.random() * (max - min);
const normalizeAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

class GameSimulation {
  constructor(config, persistData = {}) {
    this.config = config;
    this.persistData = {
      highScore: Number(persistData.highScore) || 0,
      bestChain: Number(persistData.bestChain) || 1
    };
    this.input = {
      move_up: false,
      move_down: false,
      move_left: false,
      move_right: false,
      move_boost: false
    };
    this.resetSession();
  }

  resetSession() {
    /** @type {RunState} */
    this.runState = "standby";
    this.time = 0;
    this.spawnTimer = 0;
    this.hazardTimer = 0;
    this.terminatorTimer = 0;
    this.bannerTimer = 0;
    this.currentBanner = "Press Initiate Run to trigger initiation.";
    this.lastHeadline = "Standby for initiation";
    this.terminationEvent = null;
    this.facts = [];
    this.eventLog = [];
    this.pickups = [];
    this.hazards = [];
    this.terminators = [];
    this.rivals = [];
    this.player = null;
    this.milestoneMessage = "Initiation window ready";
    this.restartReady = true;
    this.buildEntities();
    this.pushEvent("Initiator staged", "Standby state. Awaiting user trigger.");
  }

  buildEntities() {
    this.player = this.createActor({
      id: "player",
      name: "You",
      x: this.config.width * 0.5,
      y: this.config.height * 0.5,
      color: "#58e6ff",
      accent: "#baf8ff",
      radius: this.config.playerRadius,
      speed: this.config.basePlayerSpeed
    });

    this.rivals = RIVAL_PROFILES.slice(0, this.config.rivalCount).map((profile, index) =>
      this.createActor({
        id: profile.id,
        name: profile.name,
        x: 180 + index * 290,
        y: 130 + (index % 2) * 290,
        color: profile.color,
        accent: profile.accent,
        behavior: profile.behavior,
        radius: this.config.rivalRadius,
        speed: this.config.baseRivalSpeed
      })
    );
  }

  createActor({ id, name, x, y, color, accent, behavior, radius, speed }) {
    return {
      id,
      name,
      x,
      y,
      radius,
      speed,
      color,
      accent,
      behavior: behavior || null,
      alive: true,
      score: 0,
      chainLength: 1,
      streak: 0,
      lastPickupTime: -999,
      boostDrainBuffer: 0,
      spawnX: x,
      spawnY: y,
      respawnAt: null,
      velocity: { x: 0, y: 0 },
      trail: Array.from({ length: 12 }, () => ({ x, y })),
      segments: [{ x, y }],
      aiTargetId: null,
      anchor: { x, y },
      scatterTimer: 0,
      scatterTarget: null,
      targetMode: "seek",
      displayLength: 1
    };
  }

  startRun() {
    this.resetSession();
    this.runState = "running";
    this.restartReady = false;
    this.currentBanner = "Initiation successful. Capture monomers to propagate.";
    this.lastHeadline = "Propagation phase active";
    this.milestoneMessage = "Propagation window stable";
    this.pushEvent("Initiation", "Free-radical source activated. Propagation begins.");
    for (let index = 0; index < this.config.maxPickupsBase; index += 1) {
      this.spawnPickup();
    }
  }

  restartRun() {
    this.startRun();
  }

  togglePause() {
    if (this.runState === "running") {
      this.runState = "paused";
      this.currentBanner = "Reaction paused";
      this.lastHeadline = "Pause engaged";
      this.milestoneMessage = "Press P to resume";
    } else if (this.runState === "paused") {
      this.runState = "running";
      this.currentBanner = this.statusWarning();
      this.lastHeadline = "Propagation phase active";
      this.milestoneMessage = "Reaction resumed";
    }
  }

  endRunEarly() {
    if (this.runState !== "running" && this.runState !== "paused") {
      return;
    }

    this.terminateRun({
      cause: "manual",
      sourceEntityId: "player",
      summaryLabel: "Run ended",
      details: "The reaction was stopped manually before a termination event."
    });
  }

  setInput(action, active) {
    if (Object.prototype.hasOwnProperty.call(this.input, action)) {
      this.input[action] = active;
    }
  }

  update(dt) {
    if (this.runState !== "running") {
      return;
    }

    const step = Math.min(dt, this.config.maxDt);
    this.time += step;
    this.spawnTimer += step;
    this.hazardTimer += step;

    this.updatePlayer(step);
    this.updateRivals(step);
    this.updateHazards(step);
    this.updateTerminators(step);
    this.resolvePickups();
    this.resolveCollisions();
    this.updateRivalRespawns();
    this.unlockFacts();
    this.ensureArenaDensity();
    this.updateBannerTimer(step);
  }

  updateBannerTimer(dt) {
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0 && this.runState === "running") {
        this.currentBanner = this.statusWarning();
      }
    }
  }

  updatePlayer(dt) {
    const axisX = (this.input.move_right ? 1 : 0) - (this.input.move_left ? 1 : 0);
    const axisY = (this.input.move_down ? 1 : 0) - (this.input.move_up ? 1 : 0);
    let magnitude = Math.hypot(axisX, axisY);
    let velocityX = 0;
    let velocityY = 0;

    if (magnitude > 0) {
      magnitude = 1 / magnitude;
      velocityX = axisX * magnitude;
      velocityY = axisY * magnitude;
    }

    const boosting = this.input.move_boost && magnitude > 0 && this.player.chainLength > 1;
    const speedMultiplier = boosting ? this.config.playerBoostMultiplier : 1;
    if (boosting) {
      this.player.boostDrainBuffer += this.config.playerBoostDrainRate * dt;
      const chainLoss = Math.floor(this.player.boostDrainBuffer);
      if (chainLoss > 0) {
        this.player.boostDrainBuffer -= chainLoss;
        const burnedUnits = this.reduceActorChain(this.player, chainLoss);
        if (burnedUnits > 0) {
          this.milestoneMessage = `Boost burn -${burnedUnits}`;
        }
      }
    } else {
      this.player.boostDrainBuffer = 0;
    }

    this.player.velocity.x = velocityX * this.player.speed * speedMultiplier;
    this.player.velocity.y = velocityY * this.player.speed * speedMultiplier;
    this.player.x += this.player.velocity.x * dt;
    this.player.y += this.player.velocity.y * dt;
    this.keepActorInBounds(this.player);
    this.updateTrail(this.player, dt);
  }

  updateRivals(dt) {
    const speedBoost = 1 + this.phaseIndex() * 0.08;
    const reservedPickupIds = new Set();

    this.rivals.forEach((rival) => {
      if (!rival.alive) {
        return;
      }

      const nearbyHazard = this.findThreateningHazard(rival);
      const nearbyTerminator = this.findThreateningTerminator(rival);
      let target = null;

      if (nearbyHazard) {
        rival.boostDrainBuffer = 0;
        rival.targetMode = "avoid";
        const dx = rival.x - nearbyHazard.x;
        const dy = rival.y - nearbyHazard.y;
        const mag = Math.max(1, Math.hypot(dx, dy));
        rival.velocity.x = (dx / mag) * this.config.rivalAvoidanceSpeed * speedBoost;
        rival.velocity.y = (dy / mag) * this.config.rivalAvoidanceSpeed * speedBoost;
      } else if (nearbyTerminator) {
        rival.targetMode = "evade";
        const evadeTarget = this.createTerminatorEvadeTarget(rival, nearbyTerminator);
        const flee = this.directionToward(rival, evadeTarget);
        const separation = this.computeRivalSeparation(rival);
        const steerX = flee.x + separation.x * this.config.rivalSeparationStrength * 0.8;
        const steerY = flee.y + separation.y * this.config.rivalSeparationStrength * 0.8;
        const mag = Math.max(1, Math.hypot(steerX, steerY));
        const boosting = rival.chainLength > 1;
        const rivalSpeed =
          rival.speed *
          speedBoost *
          (boosting ? this.config.rivalBoostMultiplier : 1);

        if (boosting) {
          rival.boostDrainBuffer += this.config.rivalBoostDrainRate * dt;
          const chainLoss = Math.floor(rival.boostDrainBuffer);
          if (chainLoss > 0) {
            rival.boostDrainBuffer -= chainLoss;
            this.reduceActorChain(rival, chainLoss);
          }
        } else {
          rival.boostDrainBuffer = 0;
        }

        rival.velocity.x = (steerX / mag) * rivalSpeed;
        rival.velocity.y = (steerY / mag) * rivalSpeed;
      } else if (rival.scatterTimer > 0 && rival.scatterTarget) {
        rival.boostDrainBuffer = 0;
        rival.targetMode = "scatter";
        rival.scatterTimer = Math.max(0, rival.scatterTimer - dt);
        const scatter = this.directionToward(rival, rival.scatterTarget);
        const separation = this.computeRivalSeparation(rival);
        const steerX = scatter.x + separation.x * this.config.rivalSeparationStrength;
        const steerY = scatter.y + separation.y * this.config.rivalSeparationStrength;
        const mag = Math.max(1, Math.hypot(steerX, steerY));
        rival.velocity.x = (steerX / mag) * rival.speed * speedBoost;
        rival.velocity.y = (steerY / mag) * rival.speed * speedBoost;
        if (distance(rival, rival.scatterTarget) < 18 || rival.scatterTimer === 0) {
          rival.scatterTimer = 0;
          rival.scatterTarget = null;
        }
      } else {
        rival.boostDrainBuffer = 0;
        rival.targetMode = "seek";
        target = this.choosePickupTarget(rival, reservedPickupIds);
        if (target) {
          rival.aiTargetId = target.id;
          reservedPickupIds.add(target.id);
          const pursuit = this.directionToward(rival, target);
          const separation = this.computeRivalSeparation(rival);
          const anchorDrift = this.directionToward(rival, rival.anchor);
          const steerX =
            pursuit.x +
            separation.x * this.config.rivalSeparationStrength +
            anchorDrift.x * this.config.rivalAnchorWeight;
          const steerY =
            pursuit.y +
            separation.y * this.config.rivalSeparationStrength +
            anchorDrift.y * this.config.rivalAnchorWeight;
          const mag = Math.max(1, Math.hypot(steerX, steerY));
          rival.velocity.x = (steerX / mag) * rival.speed * speedBoost;
          rival.velocity.y = (steerY / mag) * rival.speed * speedBoost;
        } else {
          rival.aiTargetId = null;
          rival.velocity.x *= 0.92;
          rival.velocity.y *= 0.92;
        }
      }

      rival.x += rival.velocity.x * dt;
      rival.y += rival.velocity.y * dt;
      this.keepActorInBounds(rival);
      this.updateTrail(rival, dt);
    });
  }

  directionToward(actor, target) {
    const dx = target.x - actor.x;
    const dy = target.y - actor.y;
    const mag = Math.max(1, Math.hypot(dx, dy));
    return { x: dx / mag, y: dy / mag };
  }

  computeRivalSeparation(actor) {
    let steerX = 0;
    let steerY = 0;

    this.rivals.forEach((other) => {
      if (!other.alive || other.id === actor.id) {
        return;
      }

      const dx = actor.x - other.x;
      const dy = actor.y - other.y;
      const gap = Math.hypot(dx, dy);
      if (gap === 0 || gap > this.config.rivalSeparationRadius) {
        return;
      }

      const weight = (this.config.rivalSeparationRadius - gap) / this.config.rivalSeparationRadius;
      steerX += (dx / gap) * weight;
      steerY += (dy / gap) * weight;
    });

    return { x: steerX, y: steerY };
  }

  updateTrail(actor, dt) {
    actor.trail.unshift({ x: actor.x, y: actor.y });
    const maxTrailSamples = Math.max(
      20,
      Math.ceil(actor.chainLength * (this.config.chainSpacing / 5))
    );
    if (actor.trail.length > maxTrailSamples) {
      actor.trail.length = maxTrailSamples;
    }

    const segments = [{ x: actor.x, y: actor.y }];
    for (let index = 1; index < actor.chainLength; index += 1) {
      const trailIndex = Math.min(
        actor.trail.length - 1,
        Math.floor(index * (this.config.chainSpacing * 0.75))
      );
      const sample = actor.trail[trailIndex] || actor.trail[actor.trail.length - 1];
      segments.push({ x: sample.x, y: sample.y });
    }
    actor.segments = segments;
    actor.displayLength = actor.chainLength;
  }

  updateHazards(dt) {
    const phase = this.phaseIndex();
    const currentMaxHazards = this.config.maxHazardsBase + Math.floor(phase / 2);

    if (this.hazardTimer >= Math.max(3.2, this.config.hazardInterval - phase * 0.65)) {
      this.hazardTimer = 0;
      if (this.hazards.length < currentMaxHazards) {
        this.spawnHazard();
      }
    }

    this.hazards = this.hazards.filter((hazard) => {
      hazard.age += dt;
      if (!hazard.active && hazard.age >= hazard.warningDuration) {
        hazard.active = true;
        this.showBanner("Oxygen ambush active", this.config.milestoneMessageDuration);
      }

      if (hazard.active) {
        hazard.radius = Math.min(
          hazard.maxRadius,
          hazard.radius + hazard.growthRate * dt
        );
        hazard.x += hazard.vx * dt;
        hazard.y += hazard.vy * dt;

        if (hazard.x - hazard.radius < 0 || hazard.x + hazard.radius > this.config.width) {
          hazard.vx *= -1;
        }
        if (hazard.y - hazard.radius < 0 || hazard.y + hazard.radius > this.config.height) {
          hazard.vy *= -1;
        }

        hazard.x = clamp(hazard.x, hazard.radius, this.config.width - hazard.radius);
        hazard.y = clamp(hazard.y, hazard.radius, this.config.height - hazard.radius);
      }

      return hazard.age < hazard.lifetime;
    });
  }

  updateTerminators(dt) {
    if (this.terminators.length === 0) {
      this.terminatorTimer += dt;
      if (this.terminatorTimer >= this.config.terminatorInterval) {
        this.terminatorTimer = 0;
        this.spawnTerminator();
      }
    }

    this.terminators = this.terminators.filter((terminator) => {
      terminator.age += dt;
      if (terminator.age >= terminator.lifetime) {
        this.pushEvent(
          "Termination species decayed",
          "The short-lived scavenger diffused away before it could trap a radical."
        );
        return false;
      }

      const target = this.closestLiveRadical(terminator);
      if (!target) {
        return false;
      }

      terminator.targetId = target.id;
      const pursuit = this.directionToward(terminator, target);
      const desiredHeading = Math.atan2(pursuit.y, pursuit.x);
      const currentHeading = Number.isFinite(terminator.heading)
        ? terminator.heading
        : desiredHeading;
      const headingDelta = normalizeAngle(desiredHeading - currentHeading);
      const maxTurn = this.config.terminatorTurnRate * dt;
      terminator.heading = currentHeading + clamp(headingDelta, -maxTurn, maxTurn);
      terminator.velocity.x = Math.cos(terminator.heading) * terminator.speed;
      terminator.velocity.y = Math.sin(terminator.heading) * terminator.speed;
      terminator.x += terminator.velocity.x * dt;
      terminator.y += terminator.velocity.y * dt;
      this.keepActorInBounds(terminator);
      return true;
    });
  }

  resolvePickups() {
    const removed = new Set();
    const allActors = [this.player, ...this.rivals.filter((rival) => rival.alive)];

    this.pickups.forEach((pickup) => {
      for (const actor of allActors) {
        if (removed.has(pickup.id)) {
          break;
        }

        if (distance(actor, pickup) <= actor.radius + pickup.radius) {
          removed.add(pickup.id);
          this.collectPickup(actor, pickup);
        }
      }
    });

    this.pickups = this.pickups.filter((pickup) => !removed.has(pickup.id));
  }

  collectPickup(actor, pickup) {
    actor.chainLength += pickup.value;
    actor.lastPickupTime = this.time;
    actor.streak += 1;
    const multiplier = 1 + Math.min(1.8, Math.max(0, actor.streak - 1) * this.config.streakBonusStep);
    actor.score += Math.round((18 + actor.chainLength * 1.7) * multiplier);

    if (actor.id === "player") {
      this.persistData.bestChain = Math.max(this.persistData.bestChain, actor.chainLength);
      this.showBanner(
        actor.streak >= 4 ? "Propagation streak" : "Monomer captured",
        this.config.milestoneMessageDuration
      );
      const note =
        actor.streak >= 4
          ? `Chain stabilized. Streak ${actor.streak} pushes your multiplier higher.`
          : `Propagation extended to ${actor.chainLength} repeat units.`;
      this.pushEvent("Propagation", note);
      this.milestoneMessage =
        actor.streak >= 4
          ? `Propagation streak x${this.multiplierForActor(actor).toFixed(1)}`
          : `Chain length ${actor.chainLength}`;
    } else {
      actor.aiTargetId = null;
      actor.scatterTimer = randomRange(
        this.config.rivalScatterTimeMin,
        this.config.rivalScatterTimeMax
      );
      actor.scatterTarget = this.createScatterTarget(actor);
    }

    this.updateTrail(actor, this.config.chainLag);
  }

  resolveCollisions() {
    if (!this.player.alive) {
      return;
    }

    for (const hazard of this.hazards) {
      if (
        hazard.active &&
        distance(this.player, hazard) <= this.player.radius + hazard.radius
      ) {
        this.terminateRun({
          cause: "oxygen",
          sourceEntityId: hazard.id,
          summaryLabel: "Oxygen quench",
          details: "An oxygen pocket intercepted the active radical and shut down propagation."
        });
        return;
      }
    }

    const consumedTerminators = new Set();
    for (const terminator of this.terminators) {
      const liveTargets = [this.player, ...this.rivals.filter((rival) => rival.alive)];
      const caught = liveTargets.find(
        (actor) => distance(actor, terminator) <= actor.radius + terminator.radius + 2
      );

      if (!caught) {
        continue;
      }

      consumedTerminators.add(terminator.id);
      if (caught.id === "player") {
        if (Math.random() < this.config.terminatorKillChance) {
          this.terminateRun({
            cause: "terminator",
            sourceEntityId: terminator.id,
            summaryLabel: "Termination species capture",
            details: "A short-lived termination species trapped your radical and shut down the chain instantly."
          });
          this.terminators = this.terminators.filter((entry) => !consumedTerminators.has(entry.id));
          return;
        }
        this.resolveTerminatorEscape(terminator);
        continue;
      }

      if (Math.random() < this.config.terminatorKillChance) {
        this.markRivalTerminated(caught);
        this.pushEvent(
          "Rival trapped",
          `${caught.name} was caught by the termination species and removed from the arena.`
        );
        continue;
      }

      this.resolveRivalTerminatorEscape(caught, terminator);
    }

    if (consumedTerminators.size > 0) {
      this.terminators = this.terminators.filter((entry) => !consumedTerminators.has(entry.id));
    }

    for (const rival of this.rivals) {
      if (!rival.alive) {
        continue;
      }

      if (distance(this.player, rival) <= this.config.headCollisionDistance) {
        const byCombination = rival.chainLength >= this.player.chainLength;
        this.terminateRun({
          cause: "collision",
          sourceEntityId: rival.id,
          summaryLabel: byCombination
            ? "Termination by combination"
            : "Termination by disproportionation",
          details: byCombination
            ? `${rival.name} collided head-on with your radical. Both active sites were neutralized.`
            : `${rival.name} clipped your growing chain and forced a disproportionation-style shutdown.`
        });
        return;
      }
    }

    const playerTailHit = this.findTailCollision(this.player, this.rivals.filter((rival) => rival.alive));
    if (playerTailHit) {
      this.resolveTailBranchCollision(this.player, playerTailHit.owner, playerTailHit.segmentIndex);
      return;
    }

    for (const rival of this.rivals) {
      if (!rival.alive) {
        continue;
      }

      const target = this.findTailCollision(rival, [this.player, ...this.rivals.filter((other) => other.alive && other.id !== rival.id)]);
      if (target) {
        this.resolveTailBranchCollision(rival, target.owner, target.segmentIndex);
      }
    }

    for (let index = 0; index < this.rivals.length; index += 1) {
      const rival = this.rivals[index];
      if (!rival.alive) {
        continue;
      }

      for (let inner = index + 1; inner < this.rivals.length; inner += 1) {
        const other = this.rivals[inner];
        if (!other.alive) {
          continue;
        }

        if (distance(rival, other) <= this.config.headCollisionDistance) {
          const summaryLabel =
            rival.chainLength >= other.chainLength
              ? "Rival termination by combination"
              : "Rival termination by disproportionation";
          this.markRivalTerminated(rival);
          this.markRivalTerminated(other);
          this.pushEvent(
            "Rival collision termination",
            `${rival.name} and ${other.name} collided and both lost radical activity. ${summaryLabel}.`
          );
        }
      }
    }

    this.rivals.forEach((rival) => {
      if (!rival.alive) {
        return;
      }

      for (const hazard of this.hazards) {
        if (
          hazard.active &&
          distance(rival, hazard) <= rival.radius + hazard.radius
        ) {
          this.markRivalTerminated(rival);
          this.pushEvent(
            `${rival.name} quenched`,
            "A rival radical entered an oxygen pocket and dropped from the race."
          );
          break;
        }
      }
    });
  }

  findTailCollision(attacker, candidates) {
    for (const owner of candidates) {
      if (!owner.alive || owner.id === attacker.id || owner.segments.length <= this.config.tailCollisionStartIndex) {
        continue;
      }

      for (
        let segmentIndex = this.config.tailCollisionStartIndex;
        segmentIndex < owner.segments.length;
        segmentIndex += 1
      ) {
        const segment = owner.segments[segmentIndex];
        if (distance(attacker, segment) <= attacker.radius + this.config.tailCollisionRadius) {
          return { owner, segmentIndex };
        }
      }
    }

    return null;
  }

  resolveTailBranchCollision(attacker, owner, segmentIndex) {
    if (!attacker.alive || !owner.alive) {
      return;
    }

    const branchGain = Math.max(
      this.config.branchGainFloor,
      Math.round(attacker.chainLength * this.config.branchGainMultiplier)
    );
    owner.chainLength += branchGain;
    owner.score += 40 + branchGain * 14;
    owner.lastPickupTime = this.time;
    owner.streak += 1;
    owner.displayLength = owner.chainLength;
    this.updateTrail(owner, this.config.chainLag);

    if (owner.id === "player") {
      this.persistData.bestChain = Math.max(this.persistData.bestChain, owner.chainLength);
      this.showBanner("Branched side-chain captured", this.config.milestoneMessageDuration);
      this.pushEvent(
        "Branch graft formed",
        `${attacker.name} hit segment ${segmentIndex} of your chain and terminated into a branched structure. Your polymer gained ${branchGain} units.`
      );
      this.milestoneMessage = `Branched chain +${branchGain}`;
    } else {
      owner.aiTargetId = null;
      owner.scatterTimer = randomRange(
        this.config.rivalScatterTimeMin,
        this.config.rivalScatterTimeMax
      );
      owner.scatterTarget = this.createScatterTarget(owner);
    }

    if (attacker.id === "player") {
      this.terminateRun({
        cause: "branch",
        sourceEntityId: owner.id,
        summaryLabel: "Branched chain termination",
        details: `Your radical head hit ${owner.name}'s tail and grafted in as a branch at segment ${segmentIndex}. ${owner.name}'s chain gained ${branchGain} units while your active site terminated.`
      });
      return;
    }

    this.markRivalTerminated(attacker);

    if (owner.id === "player") {
      return;
    }

    this.pushEvent(
      "Branched rival graft",
      `${attacker.name} hit ${owner.name}'s tail, terminated as a branch, and increased ${owner.name}'s chain by ${branchGain}.`
    );
  }

  createScatterTarget(actor) {
    const heading = Math.atan2(actor.velocity.y || 0.01, actor.velocity.x || 0.01);
    const turn = actor.behavior?.scatterTurn ?? 0;
    const distanceFromHead = actor.behavior?.scatterDistance ?? 80;
    const targetX = actor.x + Math.cos(heading + turn) * distanceFromHead;
    const targetY = actor.y + Math.sin(heading + turn) * distanceFromHead;
    return {
      x: clamp(targetX, actor.radius + 16, this.config.width - actor.radius - 16),
      y: clamp(targetY, actor.radius + 16, this.config.height - actor.radius - 16)
    };
  }

  createTerminatorEvadeTarget(actor, terminator) {
    const awayX = actor.x - terminator.x;
    const awayY = actor.y - terminator.y;
    const awayMag = Math.max(1, Math.hypot(awayX, awayY));
    const normAwayX = awayX / awayMag;
    const normAwayY = awayY / awayMag;
    const tangentX = -normAwayY;
    const tangentY = normAwayX;
    const centerX = this.config.width * 0.5 - actor.x;
    const centerY = this.config.height * 0.5 - actor.y;
    const centerMag = Math.max(1, Math.hypot(centerX, centerY));
    const normCenterX = centerX / centerMag;
    const normCenterY = centerY / centerMag;

    const wallMargin = 110;
    const nearWall =
      actor.x < wallMargin ||
      actor.x > this.config.width - wallMargin ||
      actor.y < wallMargin ||
      actor.y > this.config.height - wallMargin;
    const tangentSign =
      (centerX * tangentX + centerY * tangentY) >= 0 ? 1 : -1;
    const travel = nearWall ? 170 : 132;
    const targetX =
      actor.x +
      (normAwayX * 0.72 + normCenterX * 0.48 + tangentX * tangentSign * 0.38) * travel;
    const targetY =
      actor.y +
      (normAwayY * 0.72 + normCenterY * 0.48 + tangentY * tangentSign * 0.38) * travel;

    return {
      x: clamp(targetX, actor.radius + 32, this.config.width - actor.radius - 32),
      y: clamp(targetY, actor.radius + 32, this.config.height - actor.radius - 32)
    };
  }

  markRivalTerminated(rival) {
    rival.alive = false;
    rival.targetMode = "quenched";
    rival.scatterTimer = 0;
    rival.scatterTarget = null;
    rival.aiTargetId = null;
    rival.respawnAt = this.time + this.config.rivalRespawnDelay;
  }

  updateRivalRespawns() {
    this.rivals.forEach((rival) => {
      if (rival.alive || rival.respawnAt === null || this.time < rival.respawnAt) {
        return;
      }

      rival.alive = true;
      rival.score = 0;
      rival.chainLength = 1;
      rival.displayLength = 1;
      rival.streak = 0;
      rival.lastPickupTime = -999;
      rival.boostDrainBuffer = 0;
      rival.x = rival.spawnX;
      rival.y = rival.spawnY;
      rival.anchor = { x: rival.spawnX, y: rival.spawnY };
      rival.velocity = { x: 0, y: 0 };
      rival.trail = Array.from({ length: 12 }, () => ({ x: rival.x, y: rival.y }));
      rival.segments = [{ x: rival.x, y: rival.y }];
      rival.targetMode = "seek";
      rival.respawnAt = null;
      this.pushEvent(
        `${rival.name} reinitiated`,
        `${rival.name} returned to the arena with a fresh chain and score reset.`
      );
    });
  }

  terminateRun({ cause, sourceEntityId, summaryLabel, details }) {
    this.runState = "terminated";
    this.player.alive = false;
    this.terminationEvent = {
      cause,
      timestamp: this.time,
      sourceEntityId,
      summaryLabel
    };
    this.currentBanner = summaryLabel;
    this.lastHeadline = "Termination event recorded";
    this.milestoneMessage = summaryLabel;
    this.persistData.highScore = Math.max(this.persistData.highScore, this.player.score);
    this.persistData.bestChain = Math.max(this.persistData.bestChain, this.player.chainLength);
    this.pushEvent("Termination", details);
    this.restartReady = true;
  }

  ensureArenaDensity() {
    const phase = this.phaseIndex();
    const pickupCap = this.config.maxPickupsBase + Math.min(10, phase * 2);
    while (this.pickups.length < pickupCap) {
      this.spawnPickup();
    }

    this.rivals.forEach((rival) => {
      if (!rival.alive) {
        return;
      }

      if (this.time - rival.lastPickupTime > this.config.streakWindow) {
        rival.streak = 0;
      }
    });

    if (this.time - this.player.lastPickupTime > this.config.streakWindow) {
      this.player.streak = 0;
    }
  }

  unlockFacts() {
    FACT_DECK.forEach((fact) => {
      if (
        this.player.score >= fact.threshold &&
        !this.facts.some((entry) => entry.threshold === fact.threshold)
      ) {
        this.facts.push(fact);
        this.showBanner(`Fact unlocked: ${fact.title}`, this.config.milestoneMessageDuration);
        this.pushEvent("Lab note unlocked", fact.body);
      }
    });
  }

  spawnPickup() {
    const pickup = {
      id: crypto.randomUUID ? crypto.randomUUID() : `pickup-${Math.random().toString(16).slice(2)}`,
      type: "monomer",
      x: randomRange(50, this.config.width - 50),
      y: randomRange(50, this.config.height - 50),
      value: 1,
      lifetime: 999,
      radius: this.config.pickupRadius,
      pulse: Math.random() * Math.PI * 2
    };
    this.pickups.push(pickup);
  }

  spawnHazard() {
    const margin = 90;
    const angle = Math.random() * Math.PI * 2;
    const speed = randomRange(this.config.hazardSpeedMin, this.config.hazardSpeedMax);
    const hazard = {
      id: `hazard-${Math.random().toString(16).slice(2)}`,
      type: "oxygen",
      x: randomRange(margin, this.config.width - margin),
      y: randomRange(margin, this.config.height - margin),
      radius: this.config.hazardStartRadius,
      maxRadius: this.config.hazardMaxRadius + this.phaseIndex() * 5,
      growthRate: this.config.hazardGrowthRate + this.phaseIndex() * 1.8,
      active: false,
      age: 0,
      lifetime: this.config.hazardLifetime + this.phaseIndex() * 1.1,
      warningDuration: this.config.hazardWarnSeconds,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed
    };
    this.hazards.push(hazard);
    this.showBanner("Oxygen quench risk", this.config.milestoneMessageDuration);
    this.pushEvent(
      "Oxygen warning",
      "A new oxygen pocket is diffusing into the arena. Avoid its activation ring."
    );
  }

  spawnTerminator() {
    const spawn = this.randomEdgeSpawn(this.config.terminatorRadius + 16);
    const heading = Math.atan2(
      this.config.height * 0.5 - spawn.y,
      this.config.width * 0.5 - spawn.x
    );
    const terminator = {
      id: `terminator-${Math.random().toString(16).slice(2)}`,
      type: "terminator",
      name: "Termination Species",
      x: spawn.x,
      y: spawn.y,
      radius: this.config.terminatorRadius,
      speed: this.config.terminatorSpeed + this.phaseIndex() * 8,
      age: 0,
      lifetime: randomRange(
        this.config.terminatorLifetimeMin,
        this.config.terminatorLifetimeMax
      ),
      color: "#ffb347",
      accent: "#fff2c8",
      velocity: { x: 0, y: 0 },
      heading,
      targetId: null,
      pulse: Math.random() * Math.PI * 2
    };
    this.terminators.push(terminator);
    this.showBanner("Termination species released", this.config.milestoneMessageDuration);
    this.pushEvent(
      "Termination species released",
      "A short-lived scavenger entered the arena and is hunting the nearest live radical."
    );
  }

  reduceActorChain(actor, amount) {
    const chainLoss = Math.min(amount, Math.max(0, actor.chainLength - 1));
    if (chainLoss <= 0) {
      return 0;
    }

    actor.chainLength -= chainLoss;
    actor.displayLength = actor.chainLength;
    actor.streak = 0;
    this.updateTrail(actor, this.config.chainLag);
    return chainLoss;
  }

  resolveTerminatorEscape(terminator) {
    const escapedUnits = this.reduceActorChain(
      this.player,
      Math.max(
        1,
        Math.round(
          this.player.chainLength *
            randomRange(
              this.config.terminatorEscapeLossMinRatio,
              this.config.terminatorEscapeLossMaxRatio
            )
        )
      )
    );
    this.showBanner("Narrow escape", this.config.milestoneMessageDuration);
    this.pushEvent(
      "Termination species grazed",
      escapedUnits > 0
        ? `The hunter clipped your radical, but you escaped after losing ${escapedUnits} repeat units.`
        : "The hunter nearly trapped your radical, but you slipped away intact."
    );
    this.milestoneMessage = `Chain length ${this.player.chainLength}`;
    const dx = this.player.x - terminator.x;
    const dy = this.player.y - terminator.y;
    const mag = Math.max(1, Math.hypot(dx, dy));
    this.player.x += (dx / mag) * 36;
    this.player.y += (dy / mag) * 36;
    this.keepActorInBounds(this.player);
    this.updateTrail(this.player, this.config.chainLag);
  }

  resolveRivalTerminatorEscape(rival, terminator) {
    const escapedUnits = this.reduceActorChain(
      rival,
      Math.max(
        1,
        Math.round(
          rival.chainLength *
            randomRange(
              this.config.terminatorEscapeLossMinRatio,
              this.config.terminatorEscapeLossMaxRatio
            )
        )
      )
    );
    rival.aiTargetId = null;
    rival.scatterTimer = randomRange(
      this.config.rivalScatterTimeMin,
      this.config.rivalScatterTimeMax
    );
    rival.scatterTarget = this.createScatterTarget(rival);
    const dx = rival.x - terminator.x;
    const dy = rival.y - terminator.y;
    const mag = Math.max(1, Math.hypot(dx, dy));
    rival.x += (dx / mag) * 32;
    rival.y += (dy / mag) * 32;
    this.keepActorInBounds(rival);
    this.updateTrail(rival, this.config.chainLag);
    this.pushEvent(
      `${rival.name} escaped`,
      escapedUnits > 0
        ? `${rival.name} survived the hunter but lost ${escapedUnits} repeat units.`
        : `${rival.name} slipped away from the hunter intact.`
    );
  }

  keepActorInBounds(actor) {
    actor.x = clamp(actor.x, actor.radius + 12, this.config.width - actor.radius - 12);
    actor.y = clamp(actor.y, actor.radius + 12, this.config.height - actor.radius - 12);
  }

  randomEdgeSpawn(radius) {
    const side = Math.floor(Math.random() * 4);

    if (side === 0) {
      return { x: radius, y: randomRange(radius, this.config.height - radius) };
    }
    if (side === 1) {
      return { x: this.config.width - radius, y: randomRange(radius, this.config.height - radius) };
    }
    if (side === 2) {
      return { x: randomRange(radius, this.config.width - radius), y: radius };
    }
    return { x: randomRange(radius, this.config.width - radius), y: this.config.height - radius };
  }

  closestLiveRadical(seeker) {
    const liveTargets = [this.player, ...this.rivals.filter((rival) => rival.alive)];
    let nearest = null;
    let nearestDistance = Number.POSITIVE_INFINITY;

    liveTargets.forEach((target) => {
      const gap = distance(seeker, target);
      if (gap < nearestDistance) {
        nearestDistance = gap;
        nearest = target;
      }
    });

    return nearest;
  }

  closestPickup(actor) {
    let nearest = null;
    let nearestDistance = Number.POSITIVE_INFINITY;

    this.pickups.forEach((pickup) => {
      const currentDistance = distance(actor, pickup);
      if (currentDistance < nearestDistance) {
        nearestDistance = currentDistance;
        nearest = pickup;
      }
    });

    return nearest;
  }

  choosePickupTarget(actor, reservedPickupIds) {
    const currentTarget = actor.aiTargetId
      ? this.pickups.find((pickup) => pickup.id === actor.aiTargetId)
      : null;
    let bestTarget = null;
    let bestScore = Number.POSITIVE_INFINITY;
    const liveRivals = this.rivals.filter((rival) => rival.alive);
    const highestRivalScore = Math.max(0, ...liveRivals.map((rival) => rival.score));

    this.pickups.forEach((pickup) => {
      const actorDistance = distance(actor, pickup);
      const anchorDistance = distance(actor.anchor, pickup);
      let score = actorDistance + anchorDistance * (actor.behavior?.anchorWeight ?? this.config.rivalAnchorWeight);

      if (reservedPickupIds.has(pickup.id)) {
        score += this.config.rivalReservationPenalty;
      }

      if (currentTarget && pickup.id === currentTarget.id) {
        score -= this.config.rivalTargetStickiness;
      }

      liveRivals.forEach((other) => {
        if (other.id === actor.id) {
          return;
        }

        const rivalPickupDistance = distance(other, pickup);
        if (rivalPickupDistance < this.config.rivalPickupCrowdRadius) {
          const crowdWeight =
            (this.config.rivalPickupCrowdRadius - rivalPickupDistance) /
            this.config.rivalPickupCrowdRadius;
          score += crowdWeight * (actor.behavior?.contestPenalty ?? this.config.rivalReservationPenalty);
        }
      });

      this.hazards.forEach((hazard) => {
        const bufferDistance = distance(pickup, hazard) - hazard.radius;
        if (bufferDistance < 90) {
          const hazardWeight = (90 - bufferDistance) / 90;
          score += hazardWeight * (actor.behavior?.hazardPenalty ?? 90);
        }
      });

      if (highestRivalScore > 0) {
        score += actor.score * this.config.rivalTargetLeadPenalty;
      }

      if (score < bestScore) {
        bestScore = score;
        bestTarget = pickup;
      }
    });

    return bestTarget;
  }

  findThreateningHazard(actor) {
    return this.hazards.find(
      (hazard) =>
        hazard.active &&
        distance(actor, hazard) <= hazard.radius + actor.radius + 54
    );
  }

  findThreateningTerminator(actor) {
    return this.terminators.find(
      (terminator) =>
        terminator.targetId === actor.id ||
        distance(actor, terminator) <= actor.radius + terminator.radius + 140
    );
  }

  showBanner(message, duration) {
    this.currentBanner = message;
    this.bannerTimer = duration;
  }

  pushEvent(title, body) {
    this.eventLog.unshift({ title, body });
    this.eventLog = this.eventLog.slice(0, this.config.eventLogLimit);
  }

  phaseIndex() {
    return Math.floor(this.time / this.config.phaseDuration);
  }

  difficultyLabel() {
    return `Phase ${this.phaseIndex() + 1}`;
  }

  multiplierForActor(actor) {
    return 1 + Math.min(1.8, Math.max(0, actor.streak - 1) * this.config.streakBonusStep);
  }

  stabilityPercent() {
    if (this.runState === "standby") {
      return 100;
    }
    const hazardLoad = this.hazards.reduce(
      (sum, hazard) => sum + (hazard.active ? hazard.radius / hazard.maxRadius : 0.18),
      0
    );
    const rivalPressure = this.rivals.filter((rival) => rival.alive).length * 3;
    const phasePressure = this.phaseIndex() * 7;
    const terminatorPressure = this.terminators.length > 0 ? 16 : 0;
    const raw = 100 - hazardLoad * 14 - rivalPressure - phasePressure - terminatorPressure;
    return clamp(Math.round(raw), 8, 100);
  }

  statusWarning() {
    const activeHazards = this.hazards.filter((hazard) => hazard.active).length;
    if (this.runState === "terminated") {
      return this.currentBanner;
    }
    if (this.runState === "paused") {
      return "Reaction paused";
    }
    if (this.terminators.length > 0) {
      return "Termination species tracking nearest radical";
    }
    if (activeHazards >= 2) {
      return "Oxygen density rising";
    }
    if (this.player.streak >= 4) {
      return "Propagation streak intact";
    }
    return "Monitor oxygen pockets";
  }

  leadName() {
    const standings = this.standings();
    return standings.length > 0 ? standings[0].name : "Player";
  }

  standings() {
    const entries = [this.player, ...this.rivals].map((actor) => ({
      id: actor.id,
      name: actor.name,
      score: actor.score,
      chainLength: actor.chainLength,
      alive: actor.alive
    }));

    return entries.sort((a, b) => b.score - a.score || b.chainLength - a.chainLength);
  }

  persistSnapshot() {
    return {
      highScore: this.persistData.highScore,
      bestChain: this.persistData.bestChain
    };
  }

  summaryCopy() {
    if (!this.terminationEvent) {
      return "The run is still active.";
    }

    return `${this.terminationEvent.summaryLabel}. You survived ${this.time.toFixed(
      1
    )} seconds and reached chain length ${this.player.chainLength}.`;
  }

  snapshot() {
    return {
      runState: this.runState,
      time: this.time,
      player: this.player,
      rivals: this.rivals,
      pickups: this.pickups,
      hazards: this.hazards,
      terminators: this.terminators,
      facts: this.facts,
      eventLog: this.eventLog,
      currentBanner: this.currentBanner,
      headline: this.lastHeadline,
      milestoneMessage: this.milestoneMessage,
      summaryText: this.summaryCopy(),
      persist: this.persistData,
      terminationEvent: this.terminationEvent,
      difficultyLabel: this.difficultyLabel(),
      stabilityPercent: this.stabilityPercent(),
      warning: this.statusWarning(),
      leader: this.leadName(),
      standings: this.standings(),
      multiplier: this.multiplierForActor(this.player)
    };
  }
}

class GameRenderer {
  constructor(canvas, config) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.config = config;
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  resize() {
    const ratio = window.devicePixelRatio || 1;
    this.canvas.width = this.config.width * ratio;
    this.canvas.height = this.config.height * ratio;
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  render(state) {
    const ctx = this.context;
    ctx.clearRect(0, 0, this.config.width, this.config.height);
    this.drawArena(ctx, state);
    this.drawPickups(ctx, state.pickups, state.time);
    this.drawHazards(ctx, state.hazards, state.time);
    this.drawTerminators(ctx, state.terminators, state.time);
    this.drawActorChain(ctx, state.player, true);
    state.rivals.forEach((rival) => this.drawActorChain(ctx, rival, false));
    this.drawActor(ctx, state.player, true);
    state.rivals.forEach((rival) => this.drawActor(ctx, rival, false));
    this.drawArenaFrame(ctx, state);
    if (state.runState !== "running") {
      this.drawStandbyOverlay(ctx, state);
    }
  }

  drawArena(ctx, state) {
    const gradient = ctx.createLinearGradient(0, 0, 0, this.config.height);
    gradient.addColorStop(0, "#102345");
    gradient.addColorStop(1, "#07101f");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, this.config.width, this.config.height);

    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = "#9ac2ff";
    ctx.lineWidth = 1;
    for (let x = 40; x < this.config.width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.config.height);
      ctx.stroke();
    }
    for (let y = 40; y < this.config.height; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.config.width, y);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = "#59efff";
    ctx.beginPath();
    ctx.arc(this.config.width * 0.5, this.config.height * 0.5, 180, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.fillStyle = "rgba(88, 230, 255, 0.12)";
    ctx.font = "700 22px Georgia";
    ctx.fillText(`Reaction phase: ${state.difficultyLabel}`, 28, this.config.height - 28);
    ctx.restore();
  }

  drawPickups(ctx, pickups, time) {
    pickups.forEach((pickup) => {
      const pulse = 1 + Math.sin(time * 4 + pickup.pulse) * 0.22;
      ctx.save();
      ctx.translate(pickup.x, pickup.y);
      ctx.shadowBlur = 18;
      ctx.shadowColor = "rgba(156, 242, 108, 0.8)";
      ctx.fillStyle = "#9cf26c";
      ctx.beginPath();
      ctx.arc(0, 0, pickup.radius * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f1ffe5";
      ctx.beginPath();
      ctx.arc(0, 0, pickup.radius * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  drawHazards(ctx, hazards, time) {
    hazards.forEach((hazard) => {
      ctx.save();
      ctx.translate(hazard.x, hazard.y);
      const pulse = 1 + Math.sin(time * 5 + hazard.age * 2) * 0.08;

      ctx.strokeStyle = hazard.active ? "rgba(255, 97, 95, 0.92)" : "rgba(255, 140, 130, 0.68)";
      ctx.fillStyle = hazard.active ? "rgba(255, 97, 95, 0.16)" : "rgba(255, 130, 109, 0.08)";
      ctx.lineWidth = hazard.active ? 3 : 2;
      ctx.beginPath();
      ctx.arc(0, 0, hazard.radius * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (!hazard.active) {
        ctx.strokeStyle = "rgba(255, 214, 214, 0.26)";
        ctx.setLineDash([10, 10]);
        ctx.beginPath();
        ctx.arc(0, 0, hazard.maxRadius * 0.7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.restore();
    });
  }

  drawTerminators(ctx, terminators, time) {
    terminators.forEach((terminator) => {
      const pulse = 1 + Math.sin(time * 7 + terminator.pulse) * 0.18;
      ctx.save();
      ctx.translate(terminator.x, terminator.y);
      ctx.rotate((terminator.heading ?? 0) + Math.sin(time * 6 + terminator.pulse) * 0.18);
      ctx.shadowBlur = 22;
      ctx.shadowColor = "rgba(255, 179, 71, 0.9)";
      ctx.strokeStyle = "rgba(255, 240, 200, 0.95)";
      ctx.fillStyle = "rgba(255, 179, 71, 0.92)";
      ctx.lineWidth = 2.4;

      ctx.beginPath();
      for (let index = 0; index < 6; index += 1) {
        const outerAngle = (Math.PI * 2 * index) / 6;
        const innerAngle = outerAngle + Math.PI / 6;
        const outerRadius = terminator.radius * 1.1 * pulse;
        const innerRadius = terminator.radius * 0.48;
        if (index === 0) {
          ctx.moveTo(Math.cos(outerAngle) * outerRadius, Math.sin(outerAngle) * outerRadius);
        } else {
          ctx.lineTo(Math.cos(outerAngle) * outerRadius, Math.sin(outerAngle) * outerRadius);
        }
        ctx.lineTo(Math.cos(innerAngle) * innerRadius, Math.sin(innerAngle) * innerRadius);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#0f1829";
      ctx.beginPath();
      ctx.arc(0, 0, terminator.radius * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  drawActorChain(ctx, actor, isPlayer) {
    if (!actor.alive && !isPlayer) {
      return;
    }

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let index = actor.segments.length - 1; index >= 1; index -= 1) {
      const segment = actor.segments[index];
      const next = actor.segments[index - 1];
      const width = Math.max(3, 9 - index * 0.25);
      ctx.strokeStyle = isPlayer
        ? `rgba(88, 230, 255, ${Math.max(0.16, 0.76 - index * 0.032)})`
        : `rgba(255, 120, 210, ${Math.max(0.14, 0.68 - index * 0.03)})`;
      if (!isPlayer && actor.color !== "#ff78d2") {
        ctx.strokeStyle = this.hexToRgba(actor.color, Math.max(0.14, 0.68 - index * 0.03));
      }
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(segment.x, segment.y);
      ctx.lineTo(next.x, next.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawActor(ctx, actor, isPlayer) {
    if (!actor.alive && !isPlayer) {
      ctx.save();
      ctx.globalAlpha = 0.3;
    } else {
      ctx.save();
    }

    ctx.translate(actor.x, actor.y);
    ctx.shadowBlur = isPlayer ? 24 : 20;
    ctx.shadowColor = actor.color;
    ctx.fillStyle = actor.color;
    ctx.beginPath();
    ctx.arc(0, 0, actor.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = actor.accent;
    ctx.beginPath();
    ctx.arc(-4, -3, actor.radius * 0.24, 0, Math.PI * 2);
    ctx.arc(5, -3, actor.radius * 0.24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#0a1221";
    ctx.beginPath();
    ctx.arc(-4, -3, actor.radius * 0.11, 0, Math.PI * 2);
    ctx.arc(5, -3, actor.radius * 0.11, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = actor.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 4, actor.radius * 0.34, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();

    ctx.restore();
  }

  drawArenaFrame(ctx, state) {
    ctx.save();
    ctx.strokeStyle = "rgba(148, 182, 255, 0.24)";
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, this.config.width - 8, this.config.height - 8);

    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.font = "700 16px Trebuchet MS";
    ctx.fillText(`Stability forecast ${state.stabilityPercent}%`, 24, 30);
    ctx.fillText(`Lead ${state.leader}`, this.config.width - 210, 30);
    ctx.restore();
  }

  drawStandbyOverlay(ctx, state) {
    ctx.save();
    ctx.fillStyle = state.runState === "terminated"
      ? "rgba(18, 10, 18, 0.46)"
      : state.runState === "paused"
        ? "rgba(7, 18, 32, 0.5)"
        : "rgba(7, 14, 28, 0.38)";
    ctx.fillRect(0, 0, this.config.width, this.config.height);

    ctx.fillStyle = "#f4fbff";
    ctx.textAlign = "center";
    ctx.font = "700 42px Georgia";
    ctx.fillText(
      state.runState === "terminated"
        ? "Chain terminated"
        : state.runState === "paused"
          ? "Reaction paused"
          : "Ready for initiation",
      this.config.width / 2,
      this.config.height / 2 - 14
    );
    ctx.font = "600 18px Trebuchet MS";
    ctx.fillStyle = "#b8d2ef";
    ctx.fillText(state.currentBanner, this.config.width / 2, this.config.height / 2 + 26);
    ctx.restore();
  }

  hexToRgba(hex, alpha) {
    const normalized = hex.replace("#", "");
    const full = normalized.length === 3
      ? normalized.split("").map((char) => char + char).join("")
      : normalized;
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
}

class PolymerChainRushApp {
  constructor() {
    this.elements = this.getElements();
    this.simulation = new GameSimulation(CONFIG, this.readPersistedData());
    this.renderer = new GameRenderer(this.elements.canvas, CONFIG);
    this.lastTimestamp = performance.now();
    this.bindEvents();
    this.render();
    requestAnimationFrame((timestamp) => this.loop(timestamp));
  }

  getElements() {
    return {
      canvas: document.getElementById("gameCanvas"),
      startButton: document.getElementById("startButton"),
      restartButton: document.getElementById("restartButton"),
      scoreValue: document.getElementById("scoreValue"),
      highScoreValue: document.getElementById("highScoreValue"),
      chainValue: document.getElementById("chainValue"),
      bestChainValue: document.getElementById("bestChainValue"),
      streakValue: document.getElementById("streakValue"),
      multiplierValue: document.getElementById("multiplierValue"),
      timeValue: document.getElementById("timeValue"),
      phaseValue: document.getElementById("phaseValue"),
      runStateValue: document.getElementById("runStateValue"),
      stabilityValue: document.getElementById("stabilityValue"),
      stabilityBar: document.getElementById("stabilityBar"),
      eventBanner: document.getElementById("eventBanner"),
      eventLog: document.getElementById("eventLog"),
      headlineValue: document.getElementById("headlineValue"),
      subheadValue: document.getElementById("subheadValue"),
      leadValue: document.getElementById("leadValue"),
      warningValue: document.getElementById("warningValue"),
      milestoneValue: document.getElementById("milestoneValue"),
      leaderboard: document.getElementById("leaderboard"),
      factList: document.getElementById("factList"),
      summaryPanel: document.getElementById("summaryPanel"),
      summaryTitle: document.getElementById("summaryTitle"),
      summaryCopy: document.getElementById("summaryCopy"),
      summaryScore: document.getElementById("summaryScore"),
      summaryChain: document.getElementById("summaryChain"),
      summaryTime: document.getElementById("summaryTime")
    };
  }

  readPersistedData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (error) {
      return {};
    }
  }

  persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.simulation.persistSnapshot()));
    } catch (error) {
      // Ignore storage failures in standalone local-file mode.
    }
  }

  bindEvents() {
    this.elements.startButton.addEventListener("click", () => {
      this.simulation.startRun();
      this.persist();
      this.render();
    });

    this.elements.restartButton.addEventListener("click", () => {
      this.simulation.restartRun();
      this.persist();
      this.render();
    });

    const keyMap = {
      ArrowUp: "move_up",
      KeyW: "move_up",
      ArrowDown: "move_down",
      KeyS: "move_down",
      ArrowLeft: "move_left",
      KeyA: "move_left",
      ArrowRight: "move_right",
      KeyD: "move_right",
      ShiftLeft: "move_boost",
      ShiftRight: "move_boost"
    };

    window.addEventListener("keydown", (event) => {
      if (event.code === "KeyP") {
        event.preventDefault();
        this.simulation.togglePause();
        this.persist();
        this.render();
        return;
      }

      if (event.code === "Escape") {
        event.preventDefault();
        this.simulation.endRunEarly();
        this.persist();
        this.render();
        return;
      }

      if (event.code === "Space") {
        event.preventDefault();
        if (this.simulation.runState === "running") {
          return;
        }
        if (this.simulation.runState === "paused") {
          return;
        }
        if (this.simulation.runState === "terminated") {
          this.simulation.restartRun();
        } else {
          this.simulation.startRun();
        }
        this.persist();
        return;
      }

      const action = keyMap[event.code];
      if (action) {
        event.preventDefault();
        this.simulation.setInput(action, true);
      }
    });

    window.addEventListener("keyup", (event) => {
      const action = keyMap[event.code];
      if (action) {
        event.preventDefault();
        this.simulation.setInput(action, false);
      }
    });

    window.addEventListener("blur", () => {
      Object.keys(this.simulation.input).forEach((action) => {
        this.simulation.setInput(action, false);
      });
    });
  }

  loop(timestamp) {
    const dt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;

    this.simulation.update(dt);
    this.persist();
    this.render();
    requestAnimationFrame((nextTimestamp) => this.loop(nextTimestamp));
  }

  render() {
    const state = this.simulation.snapshot();
    this.renderer.render(state);
    this.updateHud(state);
  }

  updateHud(state) {
    this.elements.scoreValue.textContent = `${state.player.score}`;
    this.elements.highScoreValue.textContent = `${state.persist.highScore}`;
    this.elements.chainValue.textContent = `${state.player.chainLength}`;
    this.elements.bestChainValue.textContent = `${state.persist.bestChain}`;
    this.elements.streakValue.textContent = `${state.player.streak}`;
    this.elements.multiplierValue.textContent = `x${state.multiplier.toFixed(1)}`;
    this.elements.timeValue.textContent = `${state.time.toFixed(1)}s`;
    this.elements.phaseValue.textContent = state.difficultyLabel;
    this.elements.runStateValue.textContent =
      state.runState === "running"
        ? "Running"
        : state.runState === "paused"
          ? "Paused"
        : state.runState === "terminated"
          ? "Terminated"
          : "Standby";
    this.elements.stabilityValue.textContent = `${state.stabilityPercent}%`;
    this.elements.stabilityBar.style.transform = `scaleX(${state.stabilityPercent / 100})`;
    this.elements.eventBanner.textContent = state.currentBanner;
    this.elements.headlineValue.textContent = state.headline;
    this.elements.subheadValue.textContent =
      state.runState === "terminated"
        ? state.summaryText
        : state.runState === "paused"
          ? "Reaction paused. Press P to resume or Esc to end the run."
        : "Capture monomers to extend your chain while oxygen pockets, rival radicals, and brief termination-species hunts tighten the field.";
    this.elements.leadValue.textContent = state.leader;
    this.elements.warningValue.textContent = state.warning;
    this.elements.milestoneValue.textContent = state.milestoneMessage;

    this.renderList(
      this.elements.eventLog,
      state.eventLog,
      (entry) => `<strong>${entry.title}</strong><span>${entry.body}</span>`
    );

    this.renderList(
      this.elements.factList,
      state.facts.length > 0
        ? state.facts
        : [{ title: "No unlocks yet", body: "Reach score milestones to reveal polymerization field notes." }],
      (fact) => `<strong>${fact.title}</strong><span>${fact.body}</span>`
    );

    this.renderList(
      this.elements.leaderboard,
      state.standings,
      (entry, index) =>
        `<div><strong>${index + 1}. ${entry.name}</strong><span>${
          entry.alive ? "Active radical" : "Quenched"
        }</span></div><strong>${entry.score}</strong>`
    );

    const showSummary = state.runState === "terminated";
    this.elements.summaryPanel.hidden = !showSummary;
    if (showSummary) {
      this.elements.summaryTitle.textContent = state.terminationEvent.summaryLabel;
      this.elements.summaryCopy.textContent = state.summaryText;
      this.elements.summaryScore.textContent = `${state.player.score}`;
      this.elements.summaryChain.textContent = `${state.player.chainLength}`;
      this.elements.summaryTime.textContent = `${state.time.toFixed(1)}s`;
    }
  }

  renderList(container, entries, renderItem) {
    container.innerHTML = entries
      .map((entry, index) => `<li>${renderItem(entry, index)}</li>`)
      .join("");
  }
}

new PolymerChainRushApp();
