# Build an AI-Assisted 3D Hardware Simulation for Your Project

A reusable guide for students and AI coding agents. Use the architecture behind
this project's Three.js dashboard to build a visual companion for **your own**
robot, greenhouse, conveyor, parking system, laboratory model, or other device.
You do not need a parking barrier, a particular microcontroller, or our backend
framework to apply the pattern.

**Start here:** copy the prompt in [Section 1](#1-copy-paste-prompt-for-your-agent)
into your coding agent while it is working in **your project's repository**.
The rest of this file provides the implementation context and review checklist.

## What we mean by simulation

The goal is a 3D scene that makes a physical system understandable: its parts,
current reported state, recent events, and operating rules. The same scene can
also run clearly labeled synthetic scenarios before hardware is available.

This is a **digital-twin-style visualization**, not augmented reality: we render
a virtual model in a browser rather than register graphics over a live camera
view. It is not a physics-accurate simulator, firmware emulator, or hardware
safety certification. Those are separate requirements if your project needs them.

There are three distinct capabilities:

1. **Local preview:** synthetic state changes affect only the scene.
2. **Backend-connected visualization:** the scene reflects application data,
   which may contain simulated events, device-reported events, or both.
3. **Hardware-validated synchronization:** real device changes have been observed
   to reach the backend and the scene correctly, including failures and delays.

Implement and label these capabilities separately. A working browser animation
or reachable API does not establish the third capability.

## 1. Copy-paste prompt for your agent

The block below is a reusable request, not the original historical prompt used
to build this repository. You can paste it without filling in a template: the
agent should inspect your project first and ask only for genuinely missing facts.

```text
Build a project-specific, AI-assisted 3D hardware simulation and dashboard in
the repository I currently have open.

Read this reference guide first:
https://github.com/0merUfuk/smart-plate-barrier/blob/main/HARDWARE_SIMULATION_GUIDE.md

Use that repository as an architectural example, not as the target to modify.
Follow my repository's instructions, conventions, ownership boundaries, and
existing API contracts. Do not copy the parking application, its design, device
credentials, or hardware-specific rules into my project.

1. Inspect my README, architecture, frontend, backend, firmware, tests, and any
   supplied hardware photos, diagrams, or parts list. Identify the actual system,
   physical components, changing states, measurements, events, and available
   interfaces. Distinguish implemented behavior from plans. Ask concise questions
   only when a missing fact blocks a concrete decision; continue independent work.

2. Give a short implementation plan with acceptance criteria, then implement the
   authorized work. Reuse my existing stack. Use Three.js where appropriate;
   if another renderer or a new frontend is necessary, explain the smallest
   compatible choice rather than replacing the application. Do not introduce
   an unrelated backend, database, or communication service.

3. Define the state-to-visual mapping before building geometry. For every moving
   part, indicator, measurement, fault, and control, identify its real data source,
   units, valid values, timing, and meaning when missing. Separate commanded,
   reported, and physically measured states. Do not invent telemetry or infer
   physical movement from an authorization, button click, or completed animation.

4. Create an understandable 3D model of my actual system. Use simple geometry
   first, correct pivots and axes, labeled parts, restrained lighting, orbit/reset
   controls, and readable state overlays. Use photos for layout reference, not as
   proof of dimensions or operation. Do not obtain paid or unlicensed assets.

5. Keep transport, decoding, application state, visual rules, and Three.js scene
   lifecycle separate. Let the existing dashboard and scene consume one validated
   snapshot. Start with the project's existing transport; use polling, SSE, or
   WebSocket only as justified by its update requirements. Keep network polling
   out of the animation loop. Handle missing, stale, malformed, duplicate, and
   out-of-order data, reconnects, and device restarts explicitly.

6. Provide clearly separated local-preview and live-data modes. Preview controls
   must not contact or actuate hardware. Mark simulated values and display the
   active source, last update, and connection/freshness state. Returning to live
   mode must restore the latest valid authoritative snapshot without replaying
   preview events. If hardware or an endpoint is unavailable, use a labeled
   fixture adapter and record exactly what remains unverified.

7. Treat physical control as separate scope. Do not add or enable actuation just
   because a 3D control exists. If my project's authorized scope includes remote
   commands, route them through the backend and device validation/interlocks,
   show requested/accepted/completed/failed status separately, and never treat
   a local visual change as confirmation. Keep device secrets out of browser code.

8. Make animation independent of frame rate and robust to tab suspension. Handle
   resize, repeated mounting, cleanup, WebGL failure, reduced motion, and keyboard
   access. Keep status readable as ordinary text even without a 3D canvas. Use a
   fallback instead of silently showing a blank scene.

9. Add meaningful tests for my project's visual/state rules, schema validation,
   preview isolation, shared-state consistency, stale/unknown/error states,
   reconnect behavior, and any authorized commands. Run the relevant tests,
   type checks, lint, and build. Inspect the actual browser for rendering,
   responsive layout, controls, and WebGL failures; DOM tests alone are not GPU
   verification. Report checks you cannot run and their impact.

10. Deliver the implementation, startup/configuration instructions, a state-to-
    visual map, a short demo sequence, verification results, and remaining
    hardware/API dependencies. Follow my repository's commit/publication rules;
    do not publish or deploy without authorization. Do not call the complete
    hardware loop verified until it has been tested with the real device.

The result should explain and demonstrate my project, not merely decorate it
with a generic animated model. Start by inspecting the current repository.
```

## 2. How this project's implementation works

The reference is the Smart Plate Barrier school project: an ESP32-CAM, a barrier
arm/servo, sensors, indicator LEDs, a Python backend, and a web dashboard.
The 3D scene represents the physical layout using Three.js primitives: boxes for
equipment, cylinders for camera/sensor features, spheres for LEDs, and groups for
assemblies. A pivot group rotates the arm; materials and lights show LED states.
No external 3D model is required for this scene.

The implementation was AI-assisted. The reproducible method is to supply the
agent with project context, physical layout references, existing API/state rules,
and observable acceptance criteria; then review geometry, state mapping, and
integration separately. Asking only for a "realistic 3D dashboard" leaves the
agent to invent the most important behavior.

### Verified code structure and current limits

The following describes source inspected at commit
[`252fda6b`](https://github.com/0merUfuk/smart-plate-barrier/tree/252fda6b4cb4865e0bcaac2e18d722a6b5ca53a8)
on 8 December 2026. It does not claim a new physical-device test.

| Reference | Responsibility |
| --- | --- |
| [`web/src/components/barrier-3d-model.tsx`](web/src/components/barrier-3d-model.tsx) | Three.js scene, camera, lights, geometry, arm animation, HUD, local preview and reset controls |
| [`web/src/lib/barrier-state.ts`](web/src/lib/barrier-state.ts) | Pure visual/state rules, state mapping and animation timing constants |
| [`web/src/features/dashboard/use-dashboard.ts`](web/src/features/dashboard/use-dashboard.ts) | Shared dashboard data owner, refresh/polling and backend mutations |
| [`web/src/lib/api/client.ts`](web/src/lib/api/client.ts) | HTTP requests, timeouts and classified errors |
| [`web/src/lib/api/decode.ts`](web/src/lib/api/decode.ts) and [`types.ts`](web/src/lib/api/types.ts) | Runtime response validation and normalized client types |
| [`web/src/features/dashboard/dashboard.tsx`](web/src/features/dashboard/dashboard.tsx) | Supplies the same snapshot to cards and the 3D scene |
| [`web/next.config.ts`](web/next.config.ts) and [`api-config.ts`](web/src/lib/api-config.ts) | Same-origin demo API forwarding, endpoint configuration and polling settings |
| [`backend/store.py`](backend/store.py) and [`domain.py`](backend/domain.py) | Stored state, event handling and application transition rules |
| [`backend/fastapi_app.py`](backend/fastapi_app.py) and [`docs/api.md`](docs/api.md) | Device observations/events and dashboard-facing API contract |
| [`firmware/esp32_cam/esp32_cam.ino`](firmware/esp32_cam/esp32_cam.ino) | Device-side reference for camera requests, movement and reported events; code presence is not physical validation |
| [`barrier-state.test.ts`](web/src/lib/barrier-state.test.ts) and [`barrier-3d-model.test.tsx`](web/src/components/barrier-3d-model.test.tsx) | Rule and component tests; not proof of rendered WebGL or physical operation |

The browser gets `/api/state` through the existing backend. Successful reads are
followed by a configured 1,500 ms polling interval while the tab is visible;
network/processing time adds delay. This is near-real-time visualization, not
hard-real-time synchronization or an existing WebSocket stream.

Device observations provide recognition results. Device events such as
`barrier_opened` and `barrier_closed` update the backend's representation of the
barrier. The dashboard and scene then consume that representation. The browser
does not need a microcontroller connection or a device token.

Important limits in the reference:

- `/api/state` includes demo and device-origin information; the visual state is
  not inherently a physically measured position. A reported movement event is
  also not independent position feedback.
- The 3D component's `live` label means the **backend read succeeded**, not that
  the physical board is online. `device_last_seen` is last recorded contact,
  not a heartbeat or continuous connection proof.
- The 3D test buttons change local preview only. The dashboard's separate demo
  form creates backend synthetic observations; those are different operations.
- The arm interpolates between reported endpoint states. Its approximately
  500 ms travel and 3-second red indication are visual rules based on the
  firmware's intended behavior, not measured mechanical timing.
- Physical hardware validation remains outside this source-only demonstration;
  see [`CLOSURE.md`](CLOSURE.md) and [`docs/decisions.md`](docs/decisions.md).

Treat these limits as design lessons. Do not copy a backend-connected badge into
another project and relabel it "hardware connected."

## 3. Architecture to reuse

```mermaid
flowchart TD
    H["Physical device: sensors and actuator"] --> E["Device observations and events"]
    E --> B["Backend: validation, rules and stored state"]
    B --> A["Validated client snapshot"]
    A --> D["Dashboard cards and history"]
    A --> V["Visual-state mapping"]
    V --> S["3D scene and text overlays"]
    P["Local preview fixtures"] --> V
```

Preview is an isolated source selector, not a mutation of the live snapshot.
The diagram shows observation flow, not a browser-to-motor control path. Projects
that require physical commands must design that separate, acknowledged path.

Keep five responsibilities distinguishable, even if a small project puts some
of them in the same file:

1. **Transport:** obtain snapshots or events from the existing API.
2. **Decode:** reject malformed values and normalize names, units and identities.
3. **Application state:** own the latest accepted snapshot and its freshness.
4. **Visual rules:** map that state to targets, indicators and labels.
5. **Renderer:** animate and draw those targets without authorizing operations.

The key is shared meaning, not matching our folder names or technology stack.

## 4. Plan the adaptation before drawing

### A. Give the agent useful context

- [ ] Describe what the system does and what a student should understand by
  watching the visualization.
- [ ] Provide actual component photos, a wiring/placement sketch, existing code
  and API documentation. Separate measured dimensions from illustrative scale.
- [ ] Identify each moving/observable part, its pivot or motion axis, and what
  information is actually available from it.
- [ ] List normal states, forbidden transitions, faults and recovery behavior.
- [ ] Identify the current frontend/backend and whether hardware is available.
- [ ] Decide whether the deliverable is visualization only, synthetic scenario
  testing, or an explicitly authorized control interface.

An agent should infer these from a repository where possible. If pump status or
arm position is not measured, it must say so rather than manufacture a sensor.

### B. Write a state-to-visual map

For every visible property, record **source field → meaning → visual response →
behavior when unavailable**. This small mapping prevents a beautiful scene from
making incorrect claims.

| Example system | Source and meaning | Visual response | Unknown or stale data |
| --- | --- | --- | --- |
| Barrier | Reported open/closed state | Arm target rotation and status label | Mark last-known or unknown; do not imply a verified closed position |
| Greenhouse | Measured temperature and relay-command state | Temperature label, commanded-pump badge; animate flow only when justified | Show missing measurement; relay-on alone does not prove water flow |
| Conveyor | Measured speed, drive command and jam fault | Belt motion from speed, separate command badge and fault highlight | Freeze/mark last-known motion instead of claiming current speed |
| Robot | Measured joint angles or explicitly estimated pose | Joint-group rotations with units and coordinate frame documented | Label estimates and missing joints; do not present targets as measurements |

For a project-specific snapshot, consider entity/device ID, boot/session ID,
sequence/revision, observation timestamp, source mode, valid measurements, units,
reported state and fault. These are design inputs, not a schema already supplied
by this repository. Use `null` or explicit validity for unknown values; do not
substitute zero, "off," or "closed" merely to simplify rendering.

Distinguish backend receive time, sensor observation time and browser fetch time.
Use sequence/session information for ordering when device clocks are unreliable.
A newly fetched old measurement is still an old measurement.

## 5. Build in small, testable steps

### Step 1 — Inspect and agree on the contract

- [ ] Read the target repository's instructions and implemented interfaces.
- [ ] Produce the component/state map and identify missing data explicitly.
- [ ] Reuse the existing contract; mark new telemetry/command endpoints as
  proposals until their implementation and validation exist.

**Done when:** every planned visual has a real field or an explicitly synthetic
fixture, and no hardware capability is invented.

### Step 2 — Build a minimal static model

- [ ] Represent important parts using boxes, cylinders, planes and groups.
- [ ] Put a moving part under a parent group located at its physical pivot.
- [ ] Establish axes, angle units and a consistent illustrative scale.
- [ ] Add restrained lighting, orbit controls, reset view and readable labels.
- [ ] Match the target project's visual design; do not copy our parking layout.

**Done when:** a person can identify the system's parts and motion direction.
Photorealism and elaborate textures are optional; explanatory geometry comes first.

### Step 3 — Implement behavior as pure rules

- [ ] Define valid state-to-position/color/label mappings outside scene setup.
- [ ] Keep event identity separate from persistent state: a new alert may flash,
  but refreshing the same old event must not flash repeatedly.
- [ ] Encode domain-specific transitions. In our barrier, rejection does not
  close an open arm; explicit clearance does. Other projects need their own rules.
- [ ] Add isolated local scenarios and a prominent preview-mode label.

**Done when:** rules can be tested without a canvas and preview sends no network
mutation or device command.

### Step 4 — Bind live data to the same visual model

- [ ] Use one decoded snapshot for cards, charts and the 3D scene.
- [ ] Keep raw backend state separate from scene-ready targets; adapt field
  names and units once at the boundary.
- [ ] Preserve last-known data on a read failure but clearly mark it stale.
  Before the first successful read, show unknown rather than invented values.
- [ ] Show API reachability and device-data freshness separately.
- [ ] On return from preview, read/use the latest valid live snapshot; preview
  state must not be written back into it.

**Done when:** all views agree, missing/invalid data is visible, and switching
modes cannot actuate hardware or replay synthetic events.

### Step 5 — Choose update behavior deliberately

Polling is adequate for many slow classroom models. Reuse it if it meets the
required observation latency. Use SSE for server-to-browser event delivery or
WebSocket for a justified bidirectional channel when the system actually needs
it; a 3D scene alone does not require either.

- [ ] Avoid overlapping requests and stale responses overwriting newer state.
- [ ] Treat duplicates, old event history and a new boot/session correctly.
- [ ] If short events must all be shown, use an event cursor/replay strategy;
  polling only the latest snapshot can miss intermediate changes.
- [ ] Resynchronize from an authoritative snapshot after reconnecting. A push
  connection still needs ordering, deduplication and missing-event recovery.
- [ ] Pause or reduce background work appropriately; a returning tab must not
  replay minutes of animation as if those movements are happening now.

**Done when:** delay and reconnect behavior is defined and observed, with no
unsupported "instant," "lossless," or hard-real-time claim.

### Step 6 — Make the renderer durable

Keep scene construction separate from changing targets. Update refs or equivalent
scene handles rather than rebuilding geometry on every API response. For motion,
use elapsed time, not a fixed angle increment per frame:

```text
step = speed_per_second * elapsed_seconds
current += clamp(target - current, -step, +step)
```

Clamp unusually large time steps or snap to current state on resume, according
to the visual contract. Interpolation is presentation, not a fabricated physical
measurement. If measured motion is absent, label it as an animation/estimate.

- [ ] Resize renderer and camera with their container; bound pixel ratio and
  scene complexity for ordinary school laptops and mobile screens.
- [ ] Dispose owned geometries, materials, textures, controls and renderer;
  cancel animation frames, observers, timers and listeners on teardown.
  Repeated mounting must not accumulate canvases or GPU resources.
- [ ] Provide explicit loading/WebGL-unavailable/error fallback and text status.
  A blank canvas or a test-only WebGL bypass is not a user-facing fallback.
- [ ] Keep controls usable by keyboard, respect reduced motion, and avoid
  communicating state through color alone.

**Done when:** resizing, tab suspension, remounting and missing WebGL do not
destroy the dashboard's usefulness. This is an adoption checklist; it does not
assert every resource/fallback improvement is already implemented in our sample.

## 6. Physical commands are a separate feature

A visual button does not need to move a motor. Our 3D preview buttons do not.
If your project explicitly needs control, use the existing authorized backend
and device rules. Display at least the distinction between a requested action
and a confirmed outcome. An HTTP success or an animation reaching its target is
not proof that an actuator reached the same target.

Device authentication belongs at the device/backend boundary, not in browser
source or public environment variables. Keep preview data out of the real event
store. Preserve local interlocks and fault behavior; the renderer must not
become the system's authorization or safety controller.

Do not copy hard-coded addresses, credentials, GPIO assignments, timing constants
or servo angles from a reference project. Select and validate them for your own
hardware. This guide does not authorize wiring changes, public deployment, paid
services or remote actuation.

## 7. Verification and classroom demonstration

### Automated checks

- [ ] State mapping and allowed transitions match the target project's rules.
- [ ] Missing fields, invalid values/units and malformed payloads are handled.
- [ ] Cards and scene consume the same state, including updates and faults.
- [ ] Preview makes no backend mutation/device call and cannot overwrite live data.
- [ ] Old/duplicate events do not replay animations or transient indicators.
- [ ] Initial unknown, stale data, reconnect and session change are covered.
- [ ] Existing tests, type checks, lint and build pass with recorded commands.

Our tests under `web/src/` demonstrate pure-rule and component checks. Some
component tests run without WebGL in JSDOM. They verify labels and interactions,
not pixels, GPU resource cleanup, or device operation.

### Browser and hardware checks

- [ ] Inspect the real browser: geometry, pivots, indicators, camera/reset,
  responsive layout, keyboard controls and reduced-motion behavior.
- [ ] Test backend unavailable, network loss, delayed data and WebGL failure.
- [ ] If hardware is available, observe a real change and follow its event
  through device → backend → client snapshot → visual response. Record the
  actual source and observed delay; do not infer it from smooth animation.
- [ ] Where commands are authorized, test acknowledgement, failure and local
  interlock behavior separately from visualization.

Use this short presentation sequence:

1. Explain the physical system and identify its parts in the 3D model.
2. Run one normal and one fault/rejection scenario in **labeled preview mode**.
3. Switch to backend data and show the actual update source and timestamp.
4. If verified hardware is connected, demonstrate one real reported change;
   otherwise state that this step is pending.
5. Disconnect the data source and show stale/unknown behavior.

## 8. What to deliver in another project

- [ ] The integrated scene and a short state-to-visual mapping.
- [ ] Startup/configuration instructions using that project's existing tools.
- [ ] Clearly labeled preview scenarios and a documented live data source.
- [ ] Tests, actual verification results and a brief demonstration sequence.
- [ ] A list of missing telemetry, unverified hardware and other honest limits.

The transferable result is **a visual explanation driven by trustworthy project
state**, not a parking model, a generic animation, or a promise that AI-generated
code has already been validated. Use this single guide as context, then let your
agent implement and verify the right model for your own system.
