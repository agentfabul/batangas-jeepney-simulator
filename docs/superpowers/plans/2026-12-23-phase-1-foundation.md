# Phase 1 Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A playable drive along the real Alangilan - Bayan corridor, with menus, two cameras and a driving display.

**Architecture:** A build-time script turns a raw OpenStreetMap extract into small 250 m map sections plus one overview file. At run time a plain TypeScript simulation (driving, collision, route progress) runs apart from React; React Three Fiber draws the world and React draws menus and the driving display.

**Tech Stack:** React, TypeScript, Vite, Tailwind CSS, Three.js, React Three Fiber, Drei, Zustand, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-23-phase-1-foundation-design.md`

## Global Constraints

- 1:1 scale; +x is east, -z is north, units are metres.
- No network map service at run time. "© OpenStreetMap contributors" always visible in play.
- Red `Rosario`/`Lipa`, yellow `Balagtas`/`Alangilan` body colours.
- Routes are found only over real OSM roads, respecting one-way tags. Filled sections are recorded in the output.
- Unverified routes and stops are labelled as such.
- No game logic inside React components.
- The project is not a git repository and no commits were requested, so commit steps are omitted.

## Review Focus

1. Window loses focus while W is held: throttle must release (Task 3).
2. Frame hitch or background tab: a long frame must not tunnel through a building (Task 3).
3. Driving past the edge of the map: vehicle stops, with a way back (Task 3).
4. A map section fails to load: play continues and it is retried (Task 4).
5. Leaving the route: guidance says so and progress does not jump to a parallel leg (Task 2).

## Tasks

### Task 1: Map conversion

**Files:** `scripts/fetch-osm.sh`, `scripts/build-map.ts`, `src/game/maps/{projection,graph,types}.ts`, `data/routes/*.json`; output `public/map/`; tests `tests/map.test.ts`.

**Produces:** `project(lat, lon): [x, z]`; `RoadGraph.route(via: Pt[], preferred: Set<number>): {pts, filledMetres}`; types `MapOverview`, `MapChunk`, `RouteData`.

- [ ] Tests: 0.001 deg latitude is 111 m +/- 1; the graph refuses a wrong-way trip on a one-way road; preferred ways win over a slightly shorter alternative.
- [ ] Tests on the generated map: both directions have no gap over 80 m, every route point lies on an OSM road, length 6-11 km each, stops in increasing order.
- [ ] Implement, run `npm run map:build`, tests pass.

### Task 2: Route progress

**Files:** `src/game/routes/progress.ts`; tests `tests/progress.test.ts`.

**Produces:** `class RouteTracker { constructor(route); update(x, z): RouteProgress }` with `{along, remaining, offRoute, nextStop, distanceToStop, arrived}`.

- [ ] Tests: advances along a line; does not jump to a parallel later leg; over 35 m away is `offRoute`; next stop changes after passing it.
- [ ] Implement with a search window around the last known position.

### Task 3: Driving

**Files:** `src/game/vehicles/driving.ts`, `src/game/physics/collision.ts`, `src/game/engine/input.ts`; tests `tests/driving.test.ts`.

**Produces:** `stepVehicle(state, input, dt)`; `class CollisionWorld { addChunk; removeChunk; resolve(state) }`; `createKeyboard(target)`.

- [ ] Tests: reaches 60-90 km/h top speed; brakes from 50 km/h within 30 m; S from rest reverses; steering right increases heading clockwise; hits a wall without passing through at top speed with a 0.5 s frame; blur clears keys; stops at map bounds.
- [ ] Implement a kinematic bicycle model at a fixed 1/60 s step.

### Task 4: World

**Files:** `src/game/environment/{ChunkManager,buildChunk,materials,World}.ts(x)`; tests `tests/chunks.test.ts`.

- [ ] Tests: wanted sections for a position and radius; a failed load is retried later; far sections are released.
- [ ] Implement roads, markings, sidewalks, buildings, trees, posts, streetlights.

### Task 5: Jeepney and cameras

**Files:** `src/game/vehicles/jeepneyModel.ts`, `src/game/camera/CameraRig.tsx`, `src/game/engine/GameScene.tsx`.

- [ ] Yellow body, chrome front, signboard, open windows, rear entrance, benches, dashboard, steering wheel, turning wheels, brake lights.
- [ ] Chase camera with distance and height, pulled in front of buildings; driver camera; C switches.

### Task 6: Menus and driving display

**Files:** `src/stores/*.ts`, `src/pages/*.tsx`, `src/components/hud/*.tsx`.

- [ ] Menu, route selection, settings, pause, arrival; speed, route, next stop, mini-map, attribution.

### Task 7: Verification

- [ ] `npm test`, `npm run build`, then drive both cameras and both directions in the browser and check the console and frame rate.
