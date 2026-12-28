# URBAN SKYLINES

**Game Design Document + Complete Development Roadmap**  
**Platform:** Roblox  
**Genre:** City-building / city-management simulation  
**Document status:** Initial production plan  
**Target:** A playable, expandable city-builder inspired by the city-building genre. Urban Skylines must have its own identity, interface, art, maps, and systems.

---

## 0. Product vision

Urban Skylines is a city-building simulation in which the player starts with a small settlement and gradually develops it into a connected, functioning city. The player designs roads, zones land, provides services, balances a budget, manages traffic, and watches neighbourhoods grow.

The goal is not to make a Roblox tycoon with a city-shaped map. The goal is to make a real city simulation that runs reliably on Roblox and remains understandable on both desktop and mobile.

### The player promise

> **Plan the city. Build the systems. Watch it come alive.**

### Design pillars

1. **The city is the game.** Building, observing, and improving the city should be enjoyable without constant quests or clicks.
2. **Systems connect.** Roads affect access. Access affects growth. Growth affects jobs, traffic, taxes, and service demand.
3. **Readable simulation.** Players should be able to understand why a district is growing, struggling, or losing money.
4. **Freedom with useful constraints.** Players can plan organically, but land, money, capacity, and space matter.
5. **Performance before scale.** A smaller city that runs smoothly is better than a huge city that freezes.
6. **Build for Roblox devices.** Desktop gets precise tools; mobile gets a deliberate touch interface, not a squeezed desktop layout.

### Product scope

- **Primary experience:** One persistent city owned by a player.
- **Initial session model:** One active city per game server during the first playable versions. This keeps simulation and save ownership simple. The architecture should not prevent a later multi-city or co-op model.
- **Later social features:** Visit another player's city, city tours, and optional co-op editing with permissions.
- **Initial platforms:** PC and mobile. Tablet support should follow the mobile layout. Console controls are a later milestone.
- **Core mode:** Sandbox city-building with progression and an optional challenge layer later.

### Non-goals for version 1.0

Do not attempt these until the core city loop is stable:

- A fully realistic, individually simulated life for every citizen.
- Thousands of independently thinking traffic agents.
- Multiplayer editing by many players at once.
- Infinite procedural maps.
- Complex financial markets, political systems, or detailed industry supply chains.
- Destruction-heavy disasters or large physics simulations.
- Player scripting or user-generated building logic.

These are attractive ideas, but they create major performance and development risks before the basic game is proven.

---

## 1. Core gameplay loop

The main loop should be understandable within the first few minutes:

1. **Connect the settlement.** Extend a road from the starting highway or entrance.
2. **Create neighbourhoods.** Add residential, commercial, and industrial zones beside accessible roads.
3. **Provide essentials.** Supply electricity and water, and manage waste and sewage as the city grows.
4. **Attract residents and jobs.** Buildings develop when demand, access, services, and land value allow it.
5. **Manage the budget.** Collect taxes and pay road, utility, and service upkeep.
6. **Solve problems.** Improve traffic, add services, expand utilities, and fix poorly planned districts.
7. **Expand.** Unlock more land, building types, transport, and city services.
8. **Improve the city.** Beautify districts, raise land value, and build a recognisable skyline.

The loop repeats at a larger scale. New systems should introduce new planning decisions rather than just increase the number of buttons.

### First-session experience

The first 10 minutes should teach the player by letting them build a small working settlement.

- Start with a compact map, a road connection, a small amount of money, and a short welcome sequence.
- Use a guided first road placement, then let the player draw a second road themselves.
- Introduce zoning only after the player has a usable road.
- Show the first buildings appear after the player connects the required services.
- Explain one important issue at a time. Avoid a wall of tutorial text.
- Allow the player to dismiss guidance and continue in sandbox mode.

The tutorial should teach the actual tools. It should not play the city for the player.

---

## 2. World and map design

### Starting map

The first map should be a **small, mostly buildable valley or coastal plain** with:

- One starting highway or entrance connection.
- A clear central build area.
- A river, coastline, or hill feature that creates interesting planning choices without blocking the whole map.
- A few distant landmarks for visual identity.
- A boundary that makes the first map manageable.
- Expansion tiles visible beyond the starting area.

Do not make the first map enormous. Start with a compact area that can be filled and tested quickly.

### Map tiles and expansion

The map is divided into a fixed set of buildable tiles. Players begin with a small group of tiles and purchase or unlock neighbouring tiles with in-game currency and progression.

Each tile stores:

- Tile identifier and coordinates.
- Purchase/unlock state.
- Buildable area mask.
- Terrain and water constraints.
- Optional resource or landmark metadata.

The city save stores tile state, not a separate copy of every terrain object.

### Districts

Districts are named areas that help organise the city. In early versions, districts are mostly player-created labels and data groupings. Later they can support policies, service priorities, specialisation, and visual themes.

Suggested district types:

- Downtown
- Residential neighbourhood
- Commercial centre
- Industrial estate
- Harbour / logistics area
- University / education quarter
- Park and recreation area

District names are examples, not fixed map requirements.

### Terrain and placement rules

- Roads must respect map boundaries and blocked terrain.
- Building lots must fit available parcels.
- Water placement and shoreline rules must be explicit.
- Bridges, tunnels, steep slopes, and complex terrain tools are post-launch features unless the first map specifically requires one simple bridge.
- Use clear placement previews: valid placement, invalid placement, and reason.

---

## 3. Road construction system

Road construction is the most important building tool. It should be prototyped before most other systems.

### Player actions

- Click/tap to begin a road.
- Drag or click/tap another point to define its end.
- Snap to existing road endpoints and valid intersections.
- Show a live preview while drawing.
- Confirm or cancel before spending money.
- Upgrade or replace a road where allowed.
- Delete a road with a clear warning if it disconnects buildings or services.

### Road types

**Version 1.0 set:**

- Local road: low capacity, low cost.
- Avenue: higher capacity, more lanes, higher upkeep.
- Highway connector: fast, limited access.

**Later additions:**

- One-way roads.
- Pedestrian paths.
- Bridges and tunnels.
- Bus lanes and dedicated transit roads.
- Decorative road styles and district-specific road assets.

### Road data model

Road logic must be stored independently from the road's visible 3D parts.

A road network is a graph:

- **Node:** endpoint, junction, or connection point.
- **Edge:** road segment connecting two nodes.
- **Edge attributes:** road type, length, direction rules, lane capacity, speed, upkeep, and geometry reference.

The graph is the source of truth for connectivity, zoning access, route calculations, and road upgrades. The 3D road mesh is a representation of that graph.

### Geometry and intersections

- Begin with straight segments and simple intersections.
- Add curved segments once straight-road placement is stable.
- Generate junction visuals from connected road edges.
- Prevent overlapping or duplicate nodes when roads snap together.
- Validate minimum segment length, slope, boundary, and collision rules.
- Avoid building every road from large numbers of tiny Parts. Prototype the rendering approach and profile it; use reusable meshes or batched geometry where practical.

### Road tool quality requirements

- Preview must closely match the final road placement.
- Snapping must be predictable and visible.
- Road placement must not create accidental gaps.
- Undo should be supported for the most recent build actions as early as practical.
- Cost must be shown before confirmation.
- The player must be able to cancel without losing money.

---

## 4. Zoning and land development

Zoning lets players choose what type of development may appear beside roads.

### Initial zone categories

- **Residential:** homes and apartments.
- **Commercial:** shops, restaurants, and offices in later stages.
- **Industrial:** factories, workshops, and warehouses.

### Zoning rules

- A zone must be close enough to a valid road.
- A zone must be inside owned/buildable land.
- A zone cannot overlap blocked terrain or another incompatible lot.
- The game should show the usable zoning cells beside a road.
- Players should be able to paint, erase, and replace zones.
- Zone colour must be paired with an icon or label so the system is not colour-only.

### Development rules

Buildings should grow automatically when the following conditions are met:

- There is demand for that category.
- The lot is connected to a valid road.
- Required utilities are available.
- The city has enough available capacity where relevant.
- The building's location and land value permit its current level.

A building should not appear randomly without an explanation. When a lot cannot develop, show the main missing condition.

### Building levels

Buildings can have a small number of visual and functional levels. Higher levels represent better development and can increase residents, jobs, tax contribution, or land value.

The first version should use a limited set of building templates rather than trying to create a huge catalogue.

### Lot and building data

Every lot should have a stable ID and store its grid/parcel position, zone type, road access, development state, and building reference. Avoid using the visible Model instance as the only record of a building.

---

## 5. Citizens, population, and demand

Citizens make the city feel alive, but simulating every person independently is too expensive for the first release.

### Simulation approach

Use a **hybrid simulation**:

- The server tracks population, households, jobs, demand, service needs, and broad commuting flows as aggregate numbers.
- The game creates visible NPCs and vehicles near the player for atmosphere and local activity.
- Distant citizens are represented by aggregate data, not thousands of active characters.
- Visual NPCs are not the source of truth for the economy.

### Citizen groups

For version 1.0, use simple household and worker groups rather than complex individual biographies.

Track, at city or district level:

- Residents.
- Available workers.
- Employed workers.
- Unemployed workers.
- Students, as a later extension.
- Household demand for services.

### Demand indicators

A simple residential/commercial/industrial demand system can guide development.

Demand should be affected by:

- Available jobs and workers.
- Existing housing capacity.
- Business activity.
- Road access and traffic.
- Utility and service capacity.
- Taxes and land value.

Do not make demand a mysterious bar. The UI should provide a short explanation of the biggest factors pushing demand up or down.

### Happiness and land value

Happiness and land value should use understandable inputs, such as:

- Access to services.
- Noise and pollution.
- Parks and recreation.
- Traffic and commute conditions.
- Education and health access.
- Local taxes.

Keep the initial formula simple and tune it with playtests. Do not introduce dozens of hidden modifiers.

---

## 6. Economy and budget

The city should have a clear financial loop: development creates residents and jobs; residents and businesses contribute taxes; city services and infrastructure cost money.

### Income

- Residential taxes.
- Commercial taxes.
- Industrial taxes.
- Optional milestone grants or one-time rewards.

### Expenses

- Road upkeep.
- Electricity and water operations.
- Sewage and waste management.
- Healthcare, education, police, and fire services.
- Public transport, when introduced.

### Financial interface

Display:

- Current treasury.
- Income per simulation period.
- Expenses per simulation period.
- Net balance.
- Current tax settings.
- A clear warning before the city reaches a critical budget state.

### Taxes

Allow players to adjust taxes within a narrow, understandable range. Higher taxes may increase income but can reduce happiness, demand, or development. Avoid making the best strategy a single obvious maximum setting.

### Financial failure

Do not abruptly destroy a player's city because they made one mistake. Use escalating warnings and recovery options:

1. Budget warning.
2. Reduced growth or service effectiveness.
3. Optional service budget reductions.
4. A recoverable deficit state with clear suggestions.

A player should understand how to recover.

---

## 7. Utilities and city services

Utilities should create meaningful layout decisions without becoming tedious to place.

### Utilities

**Electricity**
- Power source or plant creates supply.
- Buildings require power.
- A network or coverage system distributes power.
- Capacity shortages are visible on an overlay.

**Water and sewage**
- Water source and treatment/pumping capacity supply buildings.
- Sewage capacity must keep up with population.
- Pipes or simplified network links connect the system.
- Water availability and pollution should be shown clearly.

**Waste**
- Waste is generated by population and industry.
- Collection and processing capacity must be sufficient.
- Waste buildings need sensible access and placement rules.

### Services

- Healthcare.
- Fire response.
- Police and safety.
- Education.
- Parks and recreation.

Each service should have:

- Operating cost.
- Capacity.
- Coverage or travel-time reach.
- A visible service overlay.
- A clear status when demand exceeds capacity.

### Implementation order

1. Electricity and water availability.
2. Sewage and waste capacity.
3. Healthcare and fire coverage.
4. Police and education.
5. Parks and recreation.

### Simplification rule

Use coverage and capacity calculations for the first release. Do not attempt a complex physical fluid or electrical simulation. The player should plan a functioning network, but the game should not spend its server budget simulating every unit of water.

---

## 8. Traffic and transportation

Traffic is one of the game's signature systems, but it is also a major performance risk.

### Version 1.0 traffic model

- Use the road graph for connectivity.
- Estimate trips between residential, commercial, and industrial areas.
- Route traffic through road edges using a pathfinding algorithm such as A*.
- Track traffic volume and approximate congestion per road segment.
- Reduce route desirability when an edge becomes congested.
- Spawn a limited number of visible vehicles near the player to represent the calculated flow.
- Use simplified aggregate calculations for distant roads.

### Traffic overlays

- Traffic volume.
- Congestion.
- Road capacity.
- Commute access.

### Transport progression

**Version 1.0:** road traffic and basic road capacity.  
**Later:** bus routes, bus stops, passenger demand, metro/rail, stations, pedestrian paths, and intercity transport.

### Traffic debugging

The development build should be able to display:

- Road graph nodes and edges.
- Route paths.
- Edge traffic volume.
- Edge capacity.
- Congestion score.
- Unreachable destinations.

This makes it possible to fix the simulation instead of guessing why traffic is broken.

---

## 9. Progression and unlocks

Progression should unlock new planning choices, not force repetitive grinding.

### Milestone structure

| Stage | City state | Example unlocks |
|---|---|---|
| 0 | New settlement | Local roads, basic residential zoning, basic power and water |
| 1 | Small village | Commercial and industrial zones, first services |
| 2 | Growing town | Avenues, more service types, additional map tiles |
| 3 | Established city | Higher-density buildings, public transport foundations |
| 4 | Major city | Advanced transport, special districts, landmarks |
| 5 | Metropolis | Large-scale planning tools and cosmetic city options |

The milestones are progression targets, not population thresholds that should be blindly copied. Balance them through playtesting.

### Unlock conditions

Use a combination of:

- Population.
- City income or budget health.
- Service coverage.
- Road connectivity.
- Time spent playing, only where it does not create forced waiting.

### Challenges (later)

Optional scenarios can introduce specific constraints:

- Build a profitable town on a small map.
- Improve a congested downtown.
- Connect separated districts.
- Grow a town while protecting a park or waterfront.

Challenges should be optional and should not replace the sandbox.

---

## 10. Art direction and audio

### Visual identity

Urban Skylines should use a **clean, colourful, stylised 3D** art direction. The city should read clearly from an elevated camera while still looking attractive up close.

- Distinct silhouettes for important buildings.
- Readable road markings and intersections.
- Controlled, warm colours rather than excessive neon.
- Daylight that keeps the map readable.
- A restrained night mode with visible windows and street lighting.
- Clear visual differences between residential, commercial, and industrial areas.
- Simple but expressive NPCs and vehicles.

### Camera

- Elevated/isometric-friendly view.
- Pan, zoom, and rotate.
- Smooth movement with predictable limits.
- Optional camera reset and focus-on-selection.
- Camera controls must not conflict with road drawing.

### Time and weather

**Version 1.0:** day/night cycle and simple weather visuals if performance allows.  
**Later:** rain effects, seasonal visuals, fog, and weather effects on traffic. Weather must not be a required simulation dependency in the first release.

### Audio

- Quiet city ambience.
- Distinct but subtle UI sounds.
- Road placement and build confirmation sounds.
- Optional background music with a volume control.
- Audio should never be required to understand an alert.

---

## 11. User interface and controls

The interface should keep the city visible. Most actions should happen through a compact construction toolbar and contextual information panels.

### Main screen layout

**Top bar**
- City name.
- Treasury and net income.
- Population.
- Demand indicators.
- Simulation speed and pause.

**Bottom toolbar**
- Roads.
- Zoning.
- Utilities.
- Services.
- Transport.
- Landscaping.
- Districts / city information.

**Context panel**
- Selected road, building, service, or district.
- Relevant stats and actions.
- Upgrade, rename, manage, or delete actions where supported.

**Overlay selector**
- Electricity.
- Water.
- Traffic.
- Land value.
- Service coverage.
- Pollution, when introduced.

### Desktop controls

| Action | Suggested control |
|---|---|
| Pan camera | WASD or middle-mouse drag |
| Rotate camera | Right-mouse drag or Q/E |
| Zoom | Mouse wheel |
| Select | Left click |
| Cancel tool | Esc / right click |
| Pause | Space |
| Undo | Ctrl+Z |
| Redo | Ctrl+Y |
| Open build menu | Toolbar / shortcut keys |

These are defaults and should be configurable where practical.

### Mobile controls

- One-finger drag for camera pan when not using a build tool.
- Pinch to zoom.
- Two-finger rotate or a dedicated rotate control.
- Large tool buttons with clear labels.
- Road placement uses tap-to-start and tap-to-end, with an obvious preview.
- Important confirmation buttons stay away from screen edges and Roblox mobile controls.
- Never rely on hover-only information.

### UI quality requirements

- Every tool has a short name and icon.
- Selected tool is obvious.
- Invalid placement explains why.
- Important information is not communicated by colour alone.
- Text remains readable on small screens.
- The interface does not cover the centre of the build area unnecessarily.

---

## 12. Technical architecture (Roblox)

### Architecture principles

1. The **server owns the authoritative city state**: money, road graph, zoning, buildings, population, simulation, and saves.
2. The **client owns presentation and input**: camera, previews, UI, local effects, and non-authoritative visual animation.
3. The client sends build requests; the server validates every request before changing the city.
4. The city is stored as compact data, not as a giant collection of Workspace Instances.
5. Simulation runs on controlled intervals, not expensive per-frame loops.
6. Visual details can be simplified or streamed without changing the underlying city data.

### Suggested Roblox project structure

```text
ReplicatedStorage
  Shared
    Config
    Types
    Catalogs
    Math
    RoadGeometry
    Constants
  Remotes
    RequestBuild
    RequestUndo
    RequestToolAction
    CitySnapshot
    CityDelta
    Notification

ServerScriptService
  Bootstrap.server.lua
  Services
    CitySessionService
    BuildService
    RoadService
    RoadGraphService
    ZoningService
    BuildingService
    UtilityService
    EconomyService
    CitizenService
    TrafficService
    CityServiceService
    ProgressionService
    SaveService
    PermissionService

ServerStorage
  AssetTemplates
    Roads
    Buildings
    Services
    Vehicles

StarterPlayer
  StarterPlayerScripts
    Controllers
      CameraController
      InputController
      BuildController
      SelectionController
      OverlayController
      CityViewController

StarterGui
  MainGui
    TopBar
    BuildToolbar
    ContextPanel
    OverlayMenu
    Notifications
    Tutorial

Workspace
  Map
  ActiveCityVisuals
  Landmarks
```

This is a starting structure, not a requirement to create every module on day one. Keep modules small and give each service one clear responsibility.

### Core services and responsibilities

| Service | Responsibility |
|---|---|
| CitySessionService | Creates and owns the active city session |
| BuildService | Receives build requests and coordinates validation |
| RoadService | Creates, edits, and removes road graph data |
| RoadGraphService | Connectivity, intersections, route graph, and graph queries |
| ZoningService | Zoning cells, parcel access, and zone rules |
| BuildingService | Building growth, upgrades, and lot occupancy |
| UtilityService | Electricity, water, sewage, and waste capacity |
| EconomyService | Taxes, income, expenses, and budget updates |
| CitizenService | Aggregate population, households, workers, and demand |
| TrafficService | Trip estimates, route assignment, and congestion |
| CityServiceService | Healthcare, fire, police, education, and park coverage |
| ProgressionService | Milestones, unlocks, and challenge state |
| SaveService | Load, validate, migrate, and persist city data |
| PermissionService | Ownership and later co-op permissions |

### Simulation scheduling

Use separate update frequencies for different systems.

- Input and camera: client frame updates.
- Build validation: when a player requests a change.
- Visual road/building updates: when city data changes.
- Economy and population: periodic simulation tick.
- Traffic: periodic or triggered recalculation, not every rendered frame.
- Distant visual traffic: lightweight client-side representation.

The exact tick intervals should be selected by profiling. Do not choose high-frequency simulation just because the game has a speed button.

### Server/client communication

Use RemoteEvents for requests and state updates where one-way communication is sufficient. Keep the remote API narrow. For example, send a typed road placement request rather than letting a client ask the server to modify arbitrary Instances.

The server must validate:

- Player owns or has permission to edit the city.
- Requested operation is known and allowed.
- Coordinates are inside unlocked/buildable land.
- Road geometry is valid and connected where required.
- Building or service placement is legal.
- Player has sufficient funds.
- Request size and frequency are within limits.
- Referenced IDs exist and belong to the active city.

Never trust the client for money, ownership, unlocks, or final placement validity.

### Performance strategy

- Keep canonical city data separate from visual Instances.
- Use reusable building and road assets.
- Avoid one active NPC per simulated resident.
- Limit visible vehicles and NPCs near the camera.
- Use distance-based detail and update frequency.
- Avoid large numbers of constantly moving or unanchored Parts.
- Profile server and client separately.
- Enable and test Roblox instance streaming for the world; do not assume every Workspace object is present on the client at join time.
- Keep ReplicatedStorage focused on content clients need immediately.

Official guidance: [Roblox instance streaming](https://create.roblox.com/docs/workspace/streaming) and [performance optimisation](https://create.roblox.com/docs/performance-optimization/improve).

---

## 13. City data model and saving

### Save the city as data

Do not try to save the entire Workspace. Save the logical city state and rebuild its visual representation when the player loads the city.

A versioned save should contain data similar to:

```lua
{
    schemaVersion = 1,
    cityId = "player-city",
    cityName = "New City",
    simulationTime = 0,
    treasury = 50000,
    unlockedTiles = {},
    roadNodes = {},
    roadEdges = {},
    lots = {},
    buildings = {},
    districts = {},
    policies = {},
    progression = {},
    settings = {}
}
```

This is illustrative. Define strict Luau types and validate the schema before relying on it.

### Save requirements

- Use a `schemaVersion` from the first save.
- Store stable IDs rather than references to live Instances.
- Save only changed/necessary data.
- Load and validate data before building the city visuals.
- Handle missing, malformed, or older fields safely.
- Add migration functions when the schema changes.
- Use protected calls and bounded retry/backoff for transient failures.
- Avoid saving on every click or simulation tick.
- Use an autosave strategy plus a shutdown save.
- Show a clear save status when a save fails; never silently pretend a save succeeded.
- Test with a separate development experience/data store. Do not use live player data for routine Studio tests.

Roblox's DataStoreService is intended for persistent player data. Its documentation recommends protected calls and describes `UpdateAsync()` for updates that need to account for the current stored value. See [Data stores](https://create.roblox.com/docs/cloud-services/data-stores) and [data store best practices](https://create.roblox.com/docs/cloud-services/data-stores/best-practices).

### Save safety

A save system is part of the core game, not a final polish task. Introduce it as soon as the city data model exists.

Test these cases:

- First-time player.
- Returning player.
- Player leaves during a build operation.
- Server shuts down.
- DataStore request fails temporarily.
- Save data contains an older schema.
- Two sessions attempt to write the same city.
- A city is close to the practical data-size limit.

If city data becomes too large, consider splitting data by map tile or data category. Do not introduce a complicated multi-key save design until measurements show it is needed.

---

## 14. Development roadmap

The roadmap is dependency-based, not date-based. Complete and test each gate before moving on. Do not start all systems at once.

### Phase 0 — Pre-production and project foundation

**Goal:** Make the project easy to build and test.

Tasks:
- Create the Roblox experience and a separate development/test version.
- Set up a clean place structure and source control workflow.
- Lock the initial map dimensions and camera style.
- Create the shared type definitions and city data schema.
- Create a small asset library with placeholder roads and buildings.
- Define the first 3 road types and 3 zone types.
- Create a performance test map.

**Exit gate:** A blank city can load, show the camera and UI, and create an empty city data model without errors.

### Phase 1 — Camera, input, and build-mode foundation

**Goal:** Make the city comfortable to inspect and edit.

Tasks:
- Implement camera pan, zoom, rotate, and bounds.
- Add desktop input mapping.
- Add basic touch input mapping.
- Implement grid/world coordinate conversion.
- Add selection and hover/tap feedback.
- Add build mode state and cancel behaviour.
- Add a basic notification/error message system.

**Exit gate:** The player can move around the empty map on PC and mobile without input conflicts.

### Phase 2 — Road-building prototype

**Goal:** Prove the most important tool.

Tasks:
- Implement road nodes and edges.
- Draw a straight road preview.
- Add snapping to endpoints.
- Add road placement validation.
- Add cost preview and confirmation.
- Generate a visible road from graph data.
- Generate simple T and cross intersections.
- Add road selection and deletion.
- Add road upgrade/replacement foundation.
- Add a development overlay for graph nodes and edges.

**Exit gate:** Players can build, connect, inspect, and remove a small road network without duplicate nodes, visual gaps, or invalid connections.

### Phase 3 — Zoning and automatic buildings

**Goal:** Turn roads into a growing settlement.

Tasks:
- Generate zoning cells alongside valid roads.
- Add residential, commercial, and industrial zones.
- Add paint, erase, and replace tools.
- Add lot validity checks.
- Create a small building template catalogue.
- Spawn buildings when conditions are met.
- Add basic building levels and upgrades.
- Add building selection and information panel.

**Exit gate:** A player can build roads, zone lots, and see appropriate buildings develop beside accessible roads.

### Phase 4 — Population, demand, and economy

**Goal:** Make growth and money meaningful.

Tasks:
- Track residents, households, workers, and jobs as aggregate data.
- Add residential/commercial/industrial demand.
- Add simple employment matching.
- Add taxes and tax income.
- Add road and building upkeep.
- Add an economy panel.
- Add happiness and land-value foundations.
- Add visible explanations for low demand and stalled growth.

**Exit gate:** City growth changes the economy, and the player can understand the main reasons their city is growing or struggling.

### Phase 5 — Utilities and essential services

**Goal:** Make infrastructure planning part of the game.

Tasks:
- Add electricity supply and demand.
- Add water supply and demand.
- Add sewage capacity.
- Add waste generation and collection/processing capacity.
- Add utility coverage overlays.
- Add healthcare and fire service coverage.
- Add police and education service foundations.
- Add service operating costs and capacity warnings.

**Exit gate:** Buildings can develop only when essential infrastructure conditions are met, and the player can identify and fix shortages.

### Phase 6 — Traffic simulation

**Goal:** Make road layout matter after the city grows.

Tasks:
- Build route calculations on the road graph.
- Add traffic demand estimates between district types.
- Track road volume and capacity.
- Calculate congestion.
- Add traffic overlay and road information.
- Add a limited number of visible vehicles near the camera.
- Add pathfinding and congestion debug tools.

**Exit gate:** Road layout changes have a visible effect on congestion, and traffic calculations remain within the performance budget.

### Phase 7 — Progression, map expansion, and city identity

**Goal:** Give players reasons to develop beyond the starting area.

Tasks:
- Add milestone progression.
- Add unlockable road/building/service types.
- Add map tiles and land purchase/unlock rules.
- Add city naming.
- Add district creation and naming.
- Add a small set of landmarks and decorative assets.
- Add a city overview panel.

**Exit gate:** A player can progress from a small settlement to a larger city with new planning options and a larger build area.

### Phase 8 — Persistence and recovery hardening

**Goal:** Make cities safe to keep.

Tasks:
- Complete versioned city serialization.
- Add load validation and migration structure.
- Add autosave with throttling and a dirty-state system.
- Add shutdown saving.
- Add bounded retry and error reporting.
- Add save/load test cases and failure simulation.
- Add a development-only reset tool.

**Exit gate:** A city survives leaving and rejoining, and save failures are visible and recoverable.

> Start the save-system skeleton in Phase 0 or Phase 1. This phase is the hardening and completion milestone, not the first time persistence is considered.

### Phase 9 — First complete playable loop (vertical slice)

**Goal:** Deliver a small but genuinely playable city-builder.

The vertical slice must include:
- One complete map.
- Camera and responsive build tools.
- Roads and intersections.
- Three zoning types.
- Automatic building development.
- Population and demand.
- Basic economy and taxes.
- Electricity and water.
- At least two city services.
- Basic traffic and congestion.
- Save/load.
- A short onboarding flow.

**Exit gate:** A new player can start a city, build a functioning settlement, grow it, encounter a manageable issue, solve it, save, leave, and return to the same city.

### Phase 10 — UX, performance, and device compatibility

**Goal:** Make the vertical slice reliable and comfortable.

Tasks:
- Test on low/mid-range mobile devices and desktop.
- Profile server simulation and client rendering separately.
- Reduce unnecessary Instances and per-frame work.
- Tune camera and tool behaviour.
- Improve mobile touch targets and layout.
- Add loading states and save status.
- Add accessibility improvements: text scale where possible, contrast, icons plus labels, and non-colour-only indicators.
- Fix tutorial confusion and usability issues found in playtests.

**Exit gate:** The game is stable under a representative city load on supported devices, with no known critical data-loss or progression blockers.

### Phase 11 — Alpha and beta

**Alpha:** Small controlled playtest. Focus on broken systems, confusing tools, saving, and performance.  
**Beta:** Larger test with progression balance, map pacing, onboarding, UI polish, and device coverage.

Tasks:
- Add structured bug reporting.
- Record performance and save errors.
- Watch new-player sessions and note where players get stuck.
- Tune starting money, taxes, unlocks, and growth speed.
- Remove features that are unstable or do not improve the core loop.
- Verify that tutorial completion is possible without developer help.

**Exit gate:** No critical bugs; the game loop is understandable; cities save correctly; performance is acceptable on the supported device range.

### Phase 12 — Version 1.0 release

**Release requirements:**
- Stable city creation and loading.
- Roads, zoning, buildings, and economy working together.
- Essential utilities and services.
- Basic traffic simulation.
- Clear UI and onboarding.
- A progression path and map expansion.
- Reliable save/load and recovery.
- PC and mobile support.
- A tested moderation/reporting and player-safety setup appropriate to the Roblox experience.

Do not label the game 1.0 just because all planned buttons exist. It is 1.0 when the complete city loop works reliably.

---

## 15. Post-launch roadmap

These systems are intentionally outside the first release. Choose them based on player feedback and measured performance.

### Update 1 — Public transport

- Bus stops and depots.
- Player-drawn bus routes.
- Passenger demand and route efficiency.
- Basic transit budget.

### Update 2 — Rail and advanced mobility

- Rail and metro lines.
- Stations and transfer points.
- Pedestrian paths and bicycle routes.
- More advanced traffic policies.

### Update 3 — District policies and specialisation

- District budgets and policies.
- Industrial and commercial specialisations.
- Noise, pollution, and land-value overlays.
- District-level statistics.

### Update 4 — More maps and environments

- Different terrain shapes.
- Coastal, flatland, river, and hilly maps.
- Map-specific landmarks and building sets.
- Optional map challenges.

### Update 5 — Co-op and city visits

- Visit another player's city.
- Read-only visitor mode.
- Invite-only co-op editing.
- Permission levels: owner, editor, visitor.
- Server-side ownership and edit validation.
- Conflict handling when more than one editor changes the same object.

Co-op should come after the single-owner city model and save system are reliable.

### Update 6 — Deeper simulation

Potential additions:
- More detailed industry supply chains.
- Education and worker qualification levels.
- Freight and cargo logistics.
- Advanced service response routing.
- Weather effects on traffic.
- Optional city challenges and scenarios.

Only add these if they create meaningful player decisions and can run within the performance budget.

---

## 16. Monetisation principles

The city simulation should remain fair. Do not sell advantages that make the core city management experience feel artificially restricted.

Good optional categories:

- Cosmetic building themes.
- Decorative props and parks.
- Visual vehicle skins.
- City nameplates and UI themes.
- Optional map/theme packs, provided the base game remains complete and enjoyable.

Avoid:

- Pay-to-win income multipliers that dominate progression.
- Paid recovery from deliberately harsh failure.
- Randomised paid rewards.
- Making essential city systems available only through payment.

Roblox monetisation must follow current platform rules and be transparent to players.

---

## 17. Testing and quality plan

### Functional tests

- Road connects to the correct nodes.
- Snap placement does not create duplicate intersections.
- Invalid placement does not spend money.
- Zoning only appears where valid road access exists.
- Buildings obey zone and utility conditions.
- Income and expenses update correctly.
- Service capacity shortages are reflected in overlays and building status.
- Traffic changes when roads are added, removed, or upgraded.
- Save/load restores the same logical city.
- Undo never refunds or duplicates funds incorrectly.

### Simulation tests

Create repeatable test cities:

1. Small grid town.
2. Long linear town.
3. Dense downtown.
4. Separate residential and industrial districts.
5. Poorly connected city used to test traffic warnings.
6. City close to the map boundary.
7. City with utility shortages and a negative budget.

Run the same simulation conditions and compare results after code changes.

### Performance tests

Track at least:

- Client frame rate and frame-time spikes.
- Server frame time and simulation time.
- Number of active Instances and visible vehicles/NPCs.
- Memory use where available.
- Build request response time.
- City load and save duration.
- DataStore failures and retry counts.

Set budgets after profiling a representative target device. Do not guess at the maximum city size before measuring it.

### Playtest questions

- Can a new player build a road without help?
- Do they understand why a building did or did not develop?
- Can they tell why the city is losing money?
- Can they identify traffic congestion and improve it?
- Is the mobile version comfortable to use?
- Do they want to keep building after the first milestone?

---

## 18. Risks and mitigation

| Risk | Why it matters | Mitigation |
|---|---|---|
| Road geometry becomes unreliable | Every major system depends on roads | Prototype roads first; keep graph data separate from visuals |
| Too many live NPCs/vehicles | Can overwhelm clients and servers | Aggregate simulation; show only a controlled number of agents |
| City saves become too large | Cities may stop saving safely | Compact stable-ID data; measure size; chunk only when necessary |
| Client exploits build remotes | Players could create free or invalid objects | Validate all critical requests on the server |
| Mobile UI becomes cramped | Many Roblox players use touch devices | Design touch controls early; test on real devices |
| Simulation becomes too complicated | Hard to debug and balance | Add one system at a time; expose debug overlays and explanations |
| Feature creep delays release | Core loop never becomes complete | Protect the version 1.0 scope; move advanced ideas post-launch |
| Visual city is expensive to render | Large maps can reduce frame rate | Reuse assets, stream world content, use distance-based detail, profile often |

---

## 19. Definition of done

A feature is not complete just because it works once in Studio.

Every system must:

- Have a clear owner module/service.
- Use the shared city data model.
- Validate server-side state changes.
- Have a clear player-facing UI state.
- Handle invalid input without breaking the city.
- Be tested with a small repeatable test case.
- Be profiled if it can run repeatedly or create many Instances.
- Save and reload correctly if it changes persistent city state.
- Work with the supported input methods for that milestone.

### Version 1.0 acceptance checklist

- [ ] A player can create and name a city.
- [ ] A player can pan, rotate, and zoom the camera.
- [ ] A player can build and connect roads.
- [ ] Intersections and road snapping are reliable.
- [ ] A player can zone residential, commercial, and industrial land.
- [ ] Buildings develop according to visible rules.
- [ ] Population, jobs, and demand update.
- [ ] Taxes, income, expenses, and treasury work.
- [ ] Electricity and water can be supplied.
- [ ] Sewage and waste capacity are represented.
- [ ] Essential city services have capacity and coverage.
- [ ] Traffic congestion responds to road layout.
- [ ] The player can unlock more land and progress.
- [ ] The city saves and loads reliably.
- [ ] PC and mobile controls are usable.
- [ ] Performance is tested on representative devices.
- [ ] No known critical data-loss, exploit, or progression bug remains.

---

## 20. Immediate build order — first 20 development tasks

This is the practical starting backlog. Do these in order unless a task reveals a dependency that needs correcting.

1. Create the Roblox experience and separate test environment.
2. Create the project folder structure and shared configuration module.
3. Define the first `CityState` data type and schema version.
4. Build a simple test map with boundaries and a highway entrance.
5. Implement the elevated camera: pan, zoom, rotate, and clamp.
6. Implement world-to-grid and grid-to-world conversion.
7. Add a basic build toolbar and selected-tool state.
8. Implement road node and edge data structures.
9. Implement straight-road preview.
10. Implement road snapping and intersection node reuse.
11. Implement server-side road placement validation.
12. Implement road placement cost and treasury validation.
13. Render roads from the confirmed graph data.
14. Add road selection, inspection, and deletion.
15. Add graph debug visualisation.
16. Add basic zoning cells beside roads.
17. Add residential zoning and one residential building template.
18. Add the first building development rule.
19. Add a minimal save/load round trip for roads and lots.
20. Playtest the first settlement loop and fix the foundation before adding more systems.

**First major milestone:** A player can enter an empty map, build a connected road layout, zone land, see a few homes appear, save the city, leave, and return to the same layout.

---

## 21. Official Roblox references

Use the current Creator Hub documentation when implementing platform-specific behaviour. Roblox APIs and platform recommendations can change.

- [Data stores](https://create.roblox.com/docs/cloud-services/data-stores) — persistent player and city data.
- [Data store best practices](https://create.roblox.com/docs/cloud-services/data-stores/best-practices) — retries, update patterns, and safe writes.
- [Securing the client-server boundary](https://create.roblox.com/docs/scripting/security/client-server-boundary) — validating client requests and protecting server state.
- [Remote events and callbacks](https://create.roblox.com/docs/scripting/events/remote) — client/server communication.
- [Instance streaming](https://create.roblox.com/docs/workspace/streaming) — loading and unloading Workspace content.
- [Performance optimisation](https://create.roblox.com/docs/performance-optimization/improve) — reducing load and improving performance.

---

## Final direction

**Do not start by building a gigantic city. Start by building a convincing city-building loop.**

The first real proof of Urban Skylines is simple: the player builds a road, zones land, homes appear, residents create demand, the budget changes, and the player can improve the layout. Once that loop works, every later system has a stable foundation.
