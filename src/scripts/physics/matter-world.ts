import type MatterNS from 'matter-js';
import type { BodySpec, BodyState, LinkOptions, LinkState, PhysicsWorld } from './types';

type MatterModule = typeof MatterNS;

const FRAME = 1000 / 60;
const MAX_SUBSTEPS = 3;
/** 손가락으로 작은 물체를 잡을 때 허용하는 오차(px) */
const GRAB_SLOP = 28;
const WALL = 400;

interface MutableLink extends LinkState {
  constraint: MatterNS.Constraint;
}

/** Matter.js 구현. 엔진은 처음 쓸 때 따로 내려받는다(초기 번들에서 분리). */
export async function createMatterWorld(): Promise<PhysicsWorld> {
  const mod = (await import('matter-js')) as unknown as { default?: MatterModule } & MatterModule;
  const Matter: MatterModule = mod.default ?? mod;
  const { Engine, Bodies, Body, Composite, Constraint, Query } = Matter;

  const engine = Engine.create();
  const bodies = new Map<string, MatterNS.Body>();
  const stateById = new Map<string, BodyState>();
  const states: BodyState[] = [];
  const linkList: MutableLink[] = [];
  let walls: MatterNS.Body[] = [];
  let grabConstraint: MatterNS.Constraint | null = null;
  let heldId: string | null = null;
  let linkSeq = 0;

  const idOf = (body: MatterNS.Body) => body.label;

  function sync() {
    for (const state of states) {
      const body = bodies.get(state.id);
      if (!body) continue;
      state.x = body.position.x;
      state.y = body.position.y;
      state.angle = body.angle;
      state.vx = body.velocity.x;
      state.vy = body.velocity.y;
    }
    for (const link of linkList) {
      const { bodyA, bodyB } = link.constraint;
      if (!bodyA || !bodyB) continue;
      link.ax = bodyA.position.x;
      link.ay = bodyA.position.y;
      link.bx = bodyB.position.x;
      link.by = bodyB.position.y;
    }
  }

  const world: PhysicsWorld = {
    add(spec: BodySpec) {
      if (bodies.has(spec.id)) return;
      const options: MatterNS.IChamferableBodyDefinition = {
        label: spec.id,
        angle: spec.angle ?? 0,
        isStatic: spec.isStatic ?? false,
        isSensor: spec.sensor ?? false,
        restitution: spec.restitution ?? 0.2,
        friction: spec.friction ?? 0.4,
        frictionAir: spec.frictionAir ?? 0.012,
        density: spec.density ?? 0.001,
      };
      const w = spec.w ?? 0;
      const h = spec.h ?? 0;
      const r = spec.r ?? 0;
      const body =
        spec.shape === 'circle'
          ? Bodies.circle(spec.x, spec.y, r, options)
          : Bodies.rectangle(spec.x, spec.y, w, h, options);
      bodies.set(spec.id, body);
      Composite.add(engine.world, body);

      const state: BodyState = {
        id: spec.id,
        shape: spec.shape,
        x: spec.x,
        y: spec.y,
        angle: spec.angle ?? 0,
        w,
        h,
        r,
        vx: 0,
        vy: 0,
      };
      stateById.set(spec.id, state);
      states.push(state);
    },

    remove(id) {
      const body = bodies.get(id);
      if (!body) return;
      if (heldId === id) world.release();
      for (let i = linkList.length - 1; i >= 0; i--) {
        const c = linkList[i]!.constraint;
        if (c.bodyA === body || c.bodyB === body) world.unlink(linkList[i]!.id);
      }
      Composite.remove(engine.world, body);
      bodies.delete(id);
      stateById.delete(id);
      const index = states.findIndex((s) => s.id === id);
      if (index >= 0) states.splice(index, 1);
    },

    get: (id) => stateById.get(id),
    all: () => states,

    setBounds(width, height, sides = {}) {
      const { floor = true, ceiling = false, walls: side = true } = sides;
      if (walls.length) Composite.remove(engine.world, walls);
      const opts = { isStatic: true, friction: 0.6, restitution: 0.2 };
      walls = [];
      if (floor) walls.push(Bodies.rectangle(width / 2, height + WALL / 2, width + WALL * 2, WALL, opts));
      if (ceiling) walls.push(Bodies.rectangle(width / 2, -WALL / 2, width + WALL * 2, WALL, opts));
      if (side) {
        // 옆벽은 위로 길게 세워, 화면 위에서 떨어지는 물체도 밖으로 새지 않게 한다.
        walls.push(Bodies.rectangle(-WALL / 2, height / 2 - height, WALL, height * 4, opts));
        walls.push(Bodies.rectangle(width + WALL / 2, height / 2 - height, WALL, height * 4, opts));
      }
      Composite.add(engine.world, walls);
    },

    setGravity(x, y) {
      engine.gravity.x = x;
      engine.gravity.y = y;
    },

    setStatic(id, value) {
      const body = bodies.get(id);
      if (body && body.isStatic !== value) Body.setStatic(body, value);
    },

    setSensor(id, value) {
      const body = bodies.get(id);
      if (body) body.isSensor = value;
    },

    setPosition(id, x, y, angle) {
      const body = bodies.get(id);
      if (!body) return;
      Body.setPosition(body, { x, y });
      if (angle !== undefined) Body.setAngle(body, angle);
    },

    setVelocity(id, vx, vy) {
      const body = bodies.get(id);
      if (body) Body.setVelocity(body, { x: vx, y: vy });
    },

    push(id, fx, fy) {
      const body = bodies.get(id);
      if (body) Body.applyForce(body, body.position, { x: fx * body.mass, y: fy * body.mass });
    },

    pull(id, tx, ty, strength = 4e-6) {
      const body = bodies.get(id);
      if (!body) return;
      Body.applyForce(body, body.position, {
        x: (tx - body.position.x) * strength * body.mass,
        y: (ty - body.position.y) * strength * body.mass,
      });
    },

    steer(id, tx, ty, ease = 0.12, angle) {
      const body = bodies.get(id);
      if (!body) return;
      Body.setPosition(body, {
        x: body.position.x + (tx - body.position.x) * ease,
        y: body.position.y + (ty - body.position.y) * ease,
      });
      Body.setVelocity(body, { x: 0, y: 0 });
      if (angle !== undefined) {
        // 가장 가까운 방향으로 돌린다.
        const diff = Math.atan2(Math.sin(angle - body.angle), Math.cos(angle - body.angle));
        Body.setAngle(body, body.angle + diff * ease);
        Body.setAngularVelocity(body, 0);
      }
    },

    link(a, b, options: LinkOptions = {}) {
      const bodyA = bodies.get(a);
      const bodyB = bodies.get(b);
      const id = `link-${linkSeq++}`;
      if (!bodyA || !bodyB) return id;
      const constraint = Constraint.create({
        bodyA,
        bodyB,
        length: options.length,
        stiffness: options.stiffness ?? 0.02,
        damping: options.damping ?? 0.05,
      });
      Composite.add(engine.world, constraint);
      linkList.push({
        id,
        constraint,
        ax: bodyA.position.x,
        ay: bodyA.position.y,
        bx: bodyB.position.x,
        by: bodyB.position.y,
      });
      return id;
    },

    unlink(linkId) {
      const index = linkList.findIndex((l) => l.id === linkId);
      if (index < 0) return;
      Composite.remove(engine.world, linkList[index]!.constraint);
      linkList.splice(index, 1);
    },

    links: () => linkList,

    grab(x, y) {
      world.release();
      const candidates = [...bodies.values()].filter((b) => !b.isStatic);
      let target = Query.point(candidates, { x, y })[0];
      if (!target) {
        let best = GRAB_SLOP * GRAB_SLOP;
        for (const body of candidates) {
          const dx = body.position.x - x;
          const dy = body.position.y - y;
          const d = dx * dx + dy * dy;
          if (d < best) {
            best = d;
            target = body;
          }
        }
      }
      if (!target) return null;
      grabConstraint = Constraint.create({
        pointA: { x, y },
        bodyB: target,
        pointB: { x: x - target.position.x, y: y - target.position.y },
        length: 0,
        stiffness: 0.18,
        damping: 0.2,
      });
      Composite.add(engine.world, grabConstraint);
      heldId = idOf(target);
      return heldId;
    },

    dragTo(x, y) {
      if (!grabConstraint) return;
      grabConstraint.pointA.x = x;
      grabConstraint.pointA.y = y;
    },

    release() {
      if (grabConstraint) Composite.remove(engine.world, grabConstraint);
      grabConstraint = null;
      heldId = null;
    },

    held: () => heldId,

    step(dtMs) {
      const dt = Math.min(dtMs, FRAME * MAX_SUBSTEPS);
      const n = Math.max(1, Math.ceil(dt / FRAME));
      for (let i = 0; i < n; i++) Engine.update(engine, dt / n);
      sync();
    },

    destroy() {
      Composite.clear(engine.world, false);
      Engine.clear(engine);
      bodies.clear();
      stateById.clear();
      states.length = 0;
      linkList.length = 0;
    },
  };

  return world;
}
