import { SPORTS } from './villaSports.js';
import { DATA_FONT, TITLE_FONT, UI_FONT } from './villaTypography.js';
import { BaseGame, createDefaultGameHost, type GameHost, type GameViewport } from '@carrick/game-sdk/game';
import { setCanvasDisplaySize } from '@carrick/game-sdk/render';
import { VillaScene, type VillaSceneState, type VillaView } from './villaScene.js';
import { createVillaActivities, CAR_DOOR_SECONDS, VILLA_RACING, VILLA_SNOOKER, VILLA_RUN_SPEED, VILLA_WALK_SPEED, nextVillaScreen, isVillaPilotSeat } from './villaActivities.js';
import {
  advanceVillaElevator, createVillaElevator, idleVillaElevator, requestVillaElevator, requestVillaElevatorDoor, VILLA_ELEVATOR,
  villaElevatorCabinContains, villaElevatorDoorwayObstructed, villaElevatorPanelButtons, villaElevatorShaftContains, villaElevatorSupportAt,
  type VillaElevatorPanelButton,
} from './villaElevator.js';
import {
  moveVillaPlayer, nearestVillaHotspot, villaFloor, villaRoomAt, villaSupportAt, villaCollides, villaWallOccludes,
  VILLA_ENTRANCE, VILLA_SPAWN, POOL,
  EYE_HEIGHT, type VillaPosition, type VillaHotspot,
} from './villaWorld.js';
import { advanceVillaMotion, createVillaMotion, jumpVillaMotion, toggleVillaCrouch, villaBodyHeight, villaEyeHeight } from './villaMotion.js';
import { createVillaDriving, type VillaDrivingState, type VillaDrivingInput } from './villaDriving.js';
import { advanceVillaScooter, createVillaScooter, villaScooterAnchors, villaScooterSafeExit, villaScooterExitClear, villaScooterPoseBlocked, VILLA_SCOOTER, VILLA_SCOOTER_LIMITS } from './villaScooter.js';
import { VILLA_AQUARIUM, villaRelaxSeat, resolveVillaSeatPosition, villaSeatExitCandidates, villaSeatColliderId, type VillaRelaxSeat } from './villaSeating.js';
import { advanceVillaRace, createVillaRace, VILLA_RACE_MAX_SPEED } from './villaRacing.js';
import { villaBikeDrive, villaDriverAxes } from './villaHandling.js';
import { advanceVillaSnooker, createVillaSnooker, shootVillaSnooker } from './villaSnooker.js';
import { callVillaCompanions, strokeVillaPet, advanceVillaPets, locateVillaPetVisitor, createVillaPets, feedVillaPet, wakeVillaPet, nearestVillaPet, villaPetLabel } from './villaPets.js';
import { VILLA_FAUCET } from './villaFaucet.js';
import { VILLA_TEA_BAR } from './villaTeaBar.js';
import { createVillaUseButton } from './villaUseButton.js';
import { villaDrivingTouchLayout, villaUseCircle, wrapVillaTouchHint } from './villaTouchUi.js';
import { SHELL_BUTTON_MARGIN, SHELL_CLUSTER_WIDTH } from '@carrick/game-sdk/layout';
import { createVillaHome, advanceVillaHome, cycleVillaTimeOfDay, setVillaTimeOfDay, setVillaHomeMode, setVillaHomeMinute, setVillaWeather, setVillaRoomLight, setVillaAllLights, setVillaLookSensitivity, type VillaHomeState } from './villaHome.js';
import { createVillaTerminal, type VillaTerminal, type VillaTerminalSnapshot } from './villaTerminal.js';
import { createVillaHouseClock, advanceVillaHouseClock, encodeVillaClockPreference, villaClockScene, VILLA_CLOCK_STORAGE } from './villaHouseClock.js';
import { VillaPetFeeders } from './villaPetFeeders.js';
import { VILLA_PET_FEEDER_SITES } from './villaPetFeederLayout.js';
import { createVillaTea, advanceVillaTea, interactVillaTea, type VillaTeaState } from './villaTea.js';
import { createVillaWardrobes, advanceVillaWardrobes, toggleVillaWardrobe, villaOpenableLabel, VILLA_WARDROBES, VILLA_FRIDGE_FREEZER, type VillaWardrobeState } from './villaWardrobe.js';
import { createVillaOutdoor, advanceVillaOutdoor, villaOutdoorSeat, villaSwingSeat, villaCampingSeat, pickUpVillaCampingChair, placeVillaCampingChair, type VillaOutdoorState } from './villaOutdoor.js';
import { createVillaPickup, type VillaPickupState } from './villaPickup.js';
import { createVillaSuv, type VillaSuvState } from './villaSuv.js';
import { villaEstateContains } from './villaEstateLayout.js';
import { isVillaPoweredGateLeaf } from './villaSouthGateLayout.js';
import { VillaAudio, type VillaAudioEngine } from './villaAudio.js';
import { advanceVillaBathDoors, createVillaBathDoors, toggleVillaBathDoor, VILLA_BATH_DOOR_DIMENSIONS, type VillaBathDoorId, type VillaBathDoorState } from './villaBathDoors.js';
import { resolveBathDoorUse, type VillaUseTarget } from './villaBathDoorUse.js';
import { advanceVillaPark, createVillaParkRun, villaParkAvailable, villaParkRouteClear, villaVehicleParked, villaParkRoute, type VillaParkRun } from './villaAutopilot.js';
import { createVillaRoadTour, startVillaRoadTour, advanceVillaRoadTour, cancelVillaRoadTour, type VillaRoadTour, type VillaRoadDestination } from './villaRoadTour.js';
import { villaCarNavigationLabel } from './villaCarNavigation.js';
import { villaCabinTravelButton, villaCabinTravelSnapshot, villaCabinGuidance, villaCabinRefusal } from './villaCabinTravel.js';
import { VILLA_VERSION } from './villaVersion.js';
import { villaAudioDriveDirection, type VillaInteractionCue } from './villaInteractionAudio.js';
import { villaStreamDistance, VILLA_STREAM } from './villaStream.js';
import { isVillaRoadVehicle, VILLA_ROAD_SPECS, VILLA_ROAD_VEHICLES, type VillaRoadVehicle } from './villaFleet.js';
import { drawVillaMapPanel, villaDefaultMapFloor } from './villaMapUi.js';
import { nearVillaPassengerGates } from './villaApronGuide.js';
import { createVillaFlight, advanceVillaFlight, toggleVillaFlightAutopilot, villaFlightControls, villaFlightCanBoard, villaFlightExit, villaFlightBoardPoint, villaFlightView, villaFlightHud, villaFlightTelemetry, villaFlightLocalPoint, type VillaFlightState } from './villaFlight.js';
import { createVillaExecutiveFlight, VILLA_EXECUTIVE_MAX_SPEED } from './villaExecutiveFlight.js';
import { EXECUTIVE_CABIN_LAYOUT as jetCabin } from './villaExecutiveCabinLayout.js';
import { VillaJetVisit } from './villaJetVisit.js';
import { createVillaGrandJetFlight, VILLA_GRAND_JET_MAX_SPEED } from './villaGrandJetFlight.js';
import { GRAND_JET_CABIN_LAYOUT as grandCabin, g700Zone, G700_ZONES } from './villaGrandJetCabinLayout.js';
import { VILLA_PRIVATE_BOARDING_ROUTES } from './villaAirfieldLayout.js';
import { VillaGrandBook } from './villaGrandBook.js';
import { getGrandTour } from './villaGrandTour.js';
import { GrandJournal } from './villaGrandJournal.js';
import { GrandPassage, grandWindowView } from './villaGrandPassage.js';
import { VillaGrandJetVisit } from './villaGrandJetVisit.js';
import { VILLA_ROAD_SIGHT, villaMotorcycleView, villaRoadView, villaRoadGear } from './villaRoadSight.js';
import { VILLA_BADMINTON, createVillaBadminton, interactVillaBadminton, leaveVillaBadminton, advanceVillaBadminton, villaBadmintonPrompt, villaBadmintonGuidance } from './villaBadminton.js';
import { createTeaRoom, selectTeaRoomLeaf, interactTeaRoom, advanceTeaRoom, teaRoomPrompt, teaRoomFeedback, isTeaRoomSeat, VILLA_TEA_ROOM_ANCHORS, type TeaRoomState } from './villaTeaRoom.js';
import { TeaRoomDialog } from './villaTeaRoomDialog.js';
import { gongfuView } from './villaGongfu.js';
import { isLandingShelfId, type LandingShelfId } from './villaLandingLibraryData.js';
import { LandingLibraryDialog } from './villaLandingLibraryDialog.js';
import { VillaTelemetryPublisher } from './villaTelemetry.js';

import { applyVillaHouseLightAction, loadVillaHouseLights, rememberVillaHouseLights } from './villaHouseLights.js';
import { createVillaDecor, type VillaDecor } from './villaDecor.js';
import { decorSupport, nearestDecorSupport } from './villaDecorLayout.js';
import { VillaDecorDialog } from './villaDecorDialog.js';
import { decorView } from './villaDecorScene.js';
import { advanceVillaCurtains, createVillaCurtains, curtainNear, toggleVillaCurtain, type CurtainRoom, type VillaCurtains } from './villaCurtains.js';
import { homeActions, type VillaHomeAction } from './villaHomeActions.js';
import { advanceCarriedTea, createCarriedTea, putAwayTea, sipTea, takeTea, type CarriedTea } from './villaPocketTea.js';
import { VillaReading } from './villaReading.js';
import { awayFromBays, placeParkedVehicles, rememberParking } from './villaParkingMemory.js';

import { drawCircuitHud } from './villaCircuitHud.js';
import { VillaGarageDialog } from './villaGarageDialog.js';
import { createVillaCollection, type VillaCollection } from './villaCollection.js';
import { createVillaRoadPanels, type VillaRoadPanel, type VillaRoadPanels } from './villaRoadPanels.js';
import { advanceRide, settleRide, createRide, createSuspension, type VillaSuspension } from './villaSuspension.js';
import { villaDriveInfo } from './villaDrivetrain.js';
import { advanceHoliday, createHoliday, enterHoliday, exitHoliday, flushHoliday, holidayAction, holidayFeet,
  holidayLabels, holidayTarget, holidayView, type VillaHoliday } from './villaHoliday.js';
import type { HolidaySpot } from './villaHolidayTypes.js';
import { VillaHolidayGuide } from './villaHolidayGuide.js';
import { VillaHolidayControls, type OutingAction } from './villaHolidayControls.js';
import { garageView, garageInterlock, roadExposure, roomForPanel, lapClock } from './villaMotorClub.js';
import { advanceCircuit, armCircuit, cancelCircuit, circuitGrid, createCircuitTrial, type CircuitId, type CircuitVehicle, type CircuitPose, type CircuitTrial } from './villaCircuit.js';

interface Point { x: number; y: number }
interface Button { id: string; x: number; y: number; w: number; h: number; label: string; floor?: string }
type VillaGameState = VillaSceneState & { decor:VillaDecor; curtains:VillaCurtains; carriedTea:CarriedTea; feeders: VillaPetFeeders; flight:VillaFlightState; jet:VillaFlightState; jetVisit:VillaJetVisit;
  /** The third player aeroplane: its own flight state and its own visitor. */
  grandJet:VillaFlightState; grandJetVisit:VillaGrandJetVisit; badminton:ReturnType<typeof createVillaBadminton>; teaRoom:TeaRoomState; home: VillaHomeState; outdoor: VillaOutdoorState; tea: VillaTeaState; wardrobes: VillaWardrobeState; pickup: VillaPickupState; suv: VillaSuvState; roadster:VillaDrivingState; cabriolet:VillaDrivingState; aquariumOn: boolean; bathDoors: VillaBathDoorState; grillLids: boolean[];
  /** One occupied journey, distinct from the three independently dispatchable parking runs. */
  roadTour: VillaRoadTour;
  holiday:VillaHoliday;
  garageOffset:number; garageFocus:CircuitVehicle|null; trial:CircuitTrial;
  roadPanels:VillaRoadPanels; collection:VillaCollection; ride:VillaSuspension;
  /** The existing one-key park command may send an unattended car home. */
  park: Record<VillaRoadVehicle, VillaParkRun> };
function initialHome(): VillaHomeState {
  let saved: string | null = null;
  try { saved = window.localStorage.getItem(VILLA_CLOCK_STORAGE); } catch { /* Optional per-device preference. */ }
  return createVillaHome(undefined, createVillaHouseClock(Date.now(), saved));
}
const initialVillaState = (feeders: VillaPetFeeders, home=initialHome()): VillaGameState => ({
  flight:createVillaFlight(), jet:createVillaExecutiveFlight(), jetVisit:new VillaJetVisit(),
  grandJet:createVillaGrandJetFlight(), grandJetVisit:new VillaGrandJetVisit(),
  badminton:createVillaBadminton(), teaRoom:createTeaRoom(),
  evening: home.darkness > .2, gaming: true, fedUntil: 0, ...createVillaActivities(), ...loadVillaHouseLights(home),
  decor:createVillaDecor(), curtains: createVillaCurtains(), carriedTea: createCarriedTea(),
  elevator: createVillaElevator(), driving: createVillaDriving(), pickup: createVillaPickup(), suv: createVillaSuv(), roadster: VILLA_ROAD_SPECS.roadster.create(), cabriolet: VILLA_ROAD_SPECS.cabriolet.create(), scooter: createVillaScooter(), race: createVillaRace(),
  snooker: createVillaSnooker(), snookerActive: false, pets: createVillaPets(home.clock, home.weather==='rain'), faucetOn: false, teaUntil: 0,
  home, feeders, outdoor: createVillaOutdoor(), tea: createVillaTea(), wardrobes: createVillaWardrobes(),
  bathDoors: createVillaBathDoors(), grillLids: [false, false, false],
  roadTour: createVillaRoadTour(),
  roadPanels:createVillaRoadPanels(),collection:createVillaCollection(),ride:createSuspension(),
  holiday:createHoliday(),trial:createCircuitTrial(),garageOffset:0,garageFocus:null,
  park: { car: createVillaParkRun(), pickup: createVillaParkRun(), suv: createVillaParkRun(), roadster:createVillaParkRun(), cabriolet:createVillaParkRun() },
});

/** A quiet, non-scoring first-person home. All scene resources belong to this game. */
/** One pointer-lock recentre delta is the cursor's displacement from the canvas
 *  centre, so it is large; a deliberate hand movement is not. */
const RECENTRE_JOLT = 150;
/** Look sensitivity per input channel: locked mouse deltas, unlocked drags
 *  (scaled by canvas pixel density) and touch drags. */
const LOCK_LOOK_SENSITIVITY = 0.0023;
const TOUCH_LOOK_SENSITIVITY = 0.0036;
export class VillaGame extends BaseGame {
  private scene: VillaScene | null = null;
  private firstStageFit: GameViewport | null = null;
  private get unavailable() { return !this.scene || this.scene.recovering; }
  private position: VillaPosition = { ...VILLA_SPAWN };
  private yaw = -0.74;
  private pitch = 0.14;
  private eyeY = 0;
  private time = 0;
  private readonly feeders = new VillaPetFeeders();
  private state: VillaGameState = initialVillaState(this.feeders);
  private clockPreference = encodeVillaClockPreference(this.state.home.clock);
  private terminal: VillaTerminal | null = null;
  private teaDialog: TeaRoomDialog | null = null;
  private readonly holidayGuide=new VillaHolidayGuide();
  private readonly holidayControls=new VillaHolidayControls();
  private readonly grandBook=new VillaGrandBook();
  private readonly passage=new GrandPassage();
  private journal=new GrandJournal(this.state.grandJet);
  private readonly garageDialog=new VillaGarageDialog();
  private readonly decorDialog=new VillaDecorDialog();
  private readonly reading = new VillaReading();
  private libraryDialog: LandingLibraryDialog | null = null;
  private accessVehicle: VillaRoadVehicle = 'car';
  private readonly keys = new Set<string>();
  /** A press and release can both arrive between frames, especially on a
   * software renderer. Buffer one brake or steering sample, never a launch. */
  private readonly drivePresses = new Set<string>();
  private motion = createVillaMotion();
  private readonly audio = new VillaAudio();
  /** Vehicle drive snapshot for the engine loop; null on foot. */
  private audioEngine: VillaAudioEngine | null = null;
  private audioFocusLost = false;
  private stepDistance = 0;
  private readonly driveAudioDirection = new Map<string, number>();
  private elevatorAudioPhase = 'closed';
  private rallyAudioHandbrake = false;
  private immersive = false;
  private promptAlpha = 0;
  private safetyBrake = true;
  private readonly touchActions = new Map<number, string>();
  private lastMouse: Point | null = null;
  private mouseLookEnabled = true;
  private hudHintShown = false;
  /** Granting pointer lock makes the browser emit one recentre move whose delta
   *  is far larger than hand motion. Without this guard that single event spun
   *  the camera the moment the player re-captured the mouse. */
  private skipLockRecentre = false;
  /** First observed grant time; Infinity while requested but not yet observed. */
  private lockGrantedAt = -Infinity;
  private wantPointerLock = false;
  private lockVersion = 0;
  private releasePending = false;
  private listenersBound = false;
  private transition: { from: VillaView; at: number } | null = null;
  private closeCarAt = Infinity;
  private enterCarAt = Infinity;
  private exitCarAt = Infinity;
  private joystick: { id: number; origin: Point; point: Point } | null = null;
  private lookTouch: { id: number; point: Point } | null = null;
  private touchMode = false;
  private mapOpen = false;
  private mapFloor = 0;
  private shellOverlayOpen = false;
  private get helpOpen() { return !!this.host.presentation?.isControlsOpen?.(); }
  private toast = '';
  private toastUntil = 0;
  private toastTarget = '';
  private readonly bathInterlock: { closing: VillaBathDoorId | null } = { closing: null };
  /** A blocked door swings only after the player backs off to a clear spot. */
  private doorStepBack: { from: VillaPosition; to: VillaPosition; at: number; seconds: number } | null = null;
  private doorStepBackVehicle: VillaRoadVehicle = 'car';
  private doorStepBackLeaving = false;
  /** Set once a step-back has cleared this vehicle's door for the current access. */
  private doorClearedVehicle: VillaRoadVehicle | null = null;
  private visited = new Set<string>();
  private lastLang: boolean | null = null;
  private lastTouchMode: boolean | null = null;
  private oldAriaLabel: string | null = null;
  private useButton: ReturnType<typeof createVillaUseButton> | null = null;
  private usePressedUntil = 0;
  private readonly resolveAsset: (relativePath: string) => string;
  private readonly telemetry = new VillaTelemetryPublisher();

  constructor(host?: GameHost, private readonly courtyard?: import('./villaCourtyardArrival.js').VillaCourtyardArrival,
              private firstView?: import('./villaArrival.js').VillaFirstView) {
    super(host ?? createDefaultGameHost('gameCanvas', 1120, 700));
    const hostAssetUrl = host?.assetUrl;
    this.resolveAsset = hostAssetUrl
      ? relativePath => hostAssetUrl(relativePath)
      : relativePath => {
          try { return new URL(relativePath, import.meta.url).href; }
          catch { return relativePath; }
        };
    this.oldAriaLabel = this.canvas.getAttribute('aria-label');
    this.useButton = createVillaUseButton(this.canvas, () => this.use(), () => this.roadNavigationAction());
    this.terminal = createVillaTerminal(this.canvas, {
      close: () => this.setTerminal(false),
      light: (id, on) => {
        if (setVillaRoomLight(this.state.home, id, on)) {this.audio.lightClick(); rememberVillaHouseLights(this.state.home,this.state);}
        this.terminalChanged();
      },
      lighting: action => {
        const s=this.state, next=applyVillaHouseLightAction(s.home,s,action);
        s.displayLights=next.displayLights; s.aquariumOn=next.aquariumOn;
        if (s.fireplace!==next.fireplace) this.setFireplace(next.fireplace);
        else rememberVillaHouseLights(s.home,s);
        if (action.type!=='tune') this.audio.cue('setting');
        this.terminalChanged();
      },
      arrange:()=>this.arrangeHome(),
      garage:()=>this.openGarage(),
      aviation:()=>this.openGrandBook(),
      holiday:()=>this.openHolidayGuide(),
      curtain: id => this.drawCurtains(id),
      restoreBays: () => {
        if(!this.scene) return;
        if(VILLA_ROAD_VEHICLES.some(id=>id!==this.state.seated&&(this.panelTravelLocked(id)||this.roadDoorOpen(id)||this.roadDoorProgress(id)>0))){
          this.refuse(this.isZhLang()?'请先在收藏车库关好车门和舱盖。':'Latch all doors and lids in the collection first.');return;
        }
        for(const id of VILLA_ROAD_VEHICLES) if(id!==this.state.seated)this.state.park[id].active=false;
        const pending=placeParkedVehicles(this.scene,this.state,this.time,this.groundPosition());
        if(pending)this.refuse(this.isZhLang()?'有车位被占用，请先让出空间。':'Clear the obstructed parking spaces first.');
        else this.audio.cue('park-arrive');
        this.terminalChanged();
      },
      allLights: on => {
        const changed = Object.values(this.state.home.roomLights).some(value => value !== on) || this.state.aquariumOn !== on || this.state.displayLights !== on;
        setVillaAllLights(this.state.home, on); this.state.aquariumOn = on; this.state.displayLights = on;
        if (changed) {this.audio.lightClick(); rememberVillaHouseLights(this.state.home,this.state);} this.terminalChanged();
      },
      time: value => this.clockCommand(setVillaTimeOfDay(this.state.home, value)),
      clockMode: mode => this.clockCommand(setVillaHomeMode(this.state.home, mode)),
      clockMinute: minute => this.clockCommand(setVillaHomeMinute(this.state.home, minute)),
      automaticFeed: on => { const before=this.feeders.revision;this.feeders.setEnabled(on);if(before!==this.feeders.revision)this.audio.cue('setting');this.terminalChanged(); },
      refillFeeders: () => { if(this.feeders.refill())this.audio.cue('setting');this.terminalChanged(); },
      mealTime: (slot,minute) => { if(!this.feeders.writable)return false;if(this.feeders.snapshot().schedule[slot]?.minute===minute)return true;
        const changed=this.feeders.setMealTime(slot,minute);if(changed)this.audio.cue('setting');this.terminalChanged();return changed; },
      weather: value => { const before = this.state.home.weather; setVillaWeather(this.state.home, value); if (before !== this.state.home.weather) this.audio.cue('setting'); this.terminalChanged(); },
      sensitivity: value => this.saveSensitivity(value),
      aimAssist: on => { if (this.state.snooker.aimAssist !== on) this.audio.cue('setting'); this.state.snooker.aimAssist = on; this.terminalChanged(); },
      fireplace: on => { this.setFireplace(on, true); this.terminalChanged(); },
      aquarium: on => { if (this.state.aquariumOn !== on) this.audio.lightClick(); this.state.aquariumOn = on; rememberVillaHouseLights(this.state.home,this.state); this.terminalChanged(); },
      sound: on => { const changed = this.audio.enabled !== on; this.audio.setEnabled(on); if (on) { this.primeAudio(); if (changed) this.audio.cue('setting'); } this.terminalChanged(); },
      park: id => { this.parkVehicleHome(id as VillaRoadVehicle); this.terminalChanged(); },
      startCarNavigation: destination => this.beginRoadNavigation(destination),
      stopCarNavigation: () => this.takeRoadControl(),
      // Isolated/older hosts have no game-action menu; keep touch access in
      // terminal Settings instead of restoring extra persistent HUD buttons.
      ...(!this.host.presentation?.setActions ? {
        home: () => { this.setTerminal(false); this.activate('home'); },
        immersive: () => { this.setTerminal(false); this.activate('immersion'); },
      } : {}),
    });
    // Terminal-local navigation has no action callback. Observe only its two
    // semantic selection families, after their real native callback commits;
    // device/settings/close clicks already sound at their owning action above.
    const selections = new WeakMap<Event, { node: Element; selected: string | null }>();
    const rememberSelection = (event: Event) => {
      const node = event.target instanceof Element ? event.target.closest('[data-villa-terminal-tab], [data-villa-camera]') : null;
      if (node) selections.set(event, { node, selected: node.getAttribute('aria-pressed') });
    };
    const soundSelection = (event: Event) => {
      const before = selections.get(event);
      if (before && before.selected !== 'true' && before.node.getAttribute('aria-pressed') === 'true') this.audio.cue('ui-tab');
    };
    this.terminal.element.addEventListener('click', rememberSelection, true);
    this.terminal.element.addEventListener('click', soundSelection);
    this.registerCleanup(() => {
      this.terminal?.element.removeEventListener('click', rememberSelection, true);
      this.terminal?.element.removeEventListener('click', soundSelection);
    });
  }

  /** Responsive viewport: logical drawing units become CSS pixels. Game state
   * (position, activities, panels) is never reset by a resize. */
  setViewport(viewport: GameViewport) {
    const seed=this.firstStageFit; this.firstStageFit=null;
    if (this.scene?.lowSpec && this.running && !this.presentationPaused && !document.hidden && !this.shellOpen()) {
      this.scene.setPrimaryAspect(viewport.width, viewport.height, 'live');
    } else this.scene?.setPrimaryAspect(viewport.width, viewport.height);
    // Only the synchronous handoff immediately after the real preview paint.
    // Insets, density, physical resize, a lost context or a later turn must redraw.
    if (seed && this.viewport===seed && !this.running && this.scene && !this.scene.lowSpec && this.scene.renderer.info.render.frame>0 &&
      !this.scene.renderer.getContext().isContextLost() && seed.width===viewport.width && seed.height===viewport.height && seed.dpr===viewport.dpr &&
      Object.values(viewport.safeArea).every(n=>n===0) && this.canvas.width===Math.floor(this.width*this.pixelRatio) && this.canvas.height===Math.floor(this.height*this.pixelRatio)) {
      this.viewport=viewport;
    } else this.resizeLogicalViewport(viewport);
    this.syncUseButton();
    this.publishState();
  }

  /** Host-owned menu entries: labels stay bilingual for the host to localize.
   * Do not start/restart or change presentation pause ownership from an action. */
  private publishActions() {
    this.host.presentation?.setActions?.([
      { id: 'villa-house', label: 'Home controls', labelZh: '住宅控制', run: () => this.setTerminal(true,'home') },
      { id: 'villa-map', label: 'Estate map', labelZh: '庄园导览', run: () => this.activate('map') },
      { id: 'villa-home', label: 'Return to entrance', labelZh: '回到门口', run: () => this.activate('home') },
      { id: 'villa-immersive', label: 'Immersive mode', labelZh: '沉浸模式', checked: this.immersive, run: () => this.activate('immersion') },
      { id: 'villa-settings', label: 'Settings', labelZh: '偏好设置', run: () => this.setTerminal(true,'settings') },
      { id: 'villa-guide', label: 'How to play', labelZh: '操作指南', run: () => this.activate('help') },
    ]);
  }

  private pilotFlight() { return this.state.seated==='jet' ? this.state.jet : this.state.seated==='grand-jet' ? this.state.grandJet : this.state.flight; }
  private location() {
    if(this.state.seated==='jet-cabin')return {id:'executive-cabin',name:'Skylark · guest cabin',zh:'云雀公务机 · 客舱'};
    if(this.state.seated==='jet')return {id:this.state.jet.airborne?'executive-flight':'executive-deck',name:'Skylark · flight deck',zh:'云雀公务机 · 驾驶舱'};
    if(this.state.seated==='grand-jet-cabin')return {id:'grand-cabin',name:'G700 · guest cabin',zh:'湾流 G700 · 客舱'};
    if(this.state.seated==='grand-jet')return {id:this.state.grandJet.airborne?'grand-flight':'grand-deck',name:'G700 · flight deck',zh:'湾流 G700 · 驾驶舱'};
    if (this.state.seated==='plane') return this.state.flight.airborne
      ? {id:'private-flight',name:'Private flight',zh:'私人飞机 · 空中'} : {id:'private-apron',name:'Private apron',zh:'私人机坪'};
    return villaRoomAt(this.groundPosition());
  }
  private holidayParent(){
    return this.canvas.closest<HTMLElement>('#gameApp')??this.canvas.parentElement??document.body;
  }
  private holidaySound(){
    const h=this.state.holiday;
    if(h?.sound){this.audio.cue(h.sound);h.sound=null;}
  }
  private saveGarden(){
    const h=this.state?.holiday;
    if(!h)return;
    if(h.book.garden.checkpoint>0)h.changed=true;
    flushHoliday(h);
  }
  private holidayReady(){
    const s=this.state;
    return this.running&&!this.presentationPaused&&!this.shellOpen()&&!this.helpOpen&&!document.hidden&&!this.unavailable&&
      !this.mapOpen&&!s.seated&&!s.snookerActive&&s.badminton.phase==='idle'&&!s.outdoor.camping.carried&&!this.inElevator()&&
      !this.motion.offset&&!this.motion.velocity&&!this.transition&&!this.doorStepBack&&this.enterCarAt===Infinity&&this.exitCarAt===Infinity;
  }
  private startHoliday(p:HolidaySpot,resume=false){
    const zh=this.isZhLang(),s=this.state,h=s.holiday;
    if(!this.holidayReady())return zh?'请先结束当前活动，站稳后再出发。':'Finish your activity and stand on firm ground first.';
    const height=villaBodyHeight(createVillaMotion());
    if(!this.canFit(height,p))return zh?'这里的落脚处被挡住了。':'The approach is blocked.';
    if(h.focus)exitHoliday(h,s.grillLids);
    if(!enterHoliday(h,p,s.grillLids,resume))return zh?'暂时无法开始这项活动。':'The activity is unavailable.';
    this.returnCup();this.clearInput();this.unlock();this.useButton?.hide();this.immersive=false;
    this.motion=createVillaMotion();this.mouseLookEnabled=false;
    this.position={x:p.x,y:p.y,z:p.z};this.eyeY=p.y;this.yaw=p.yaw;this.pitch=p.pitch??-.1;
    this.visited.add(villaRoomAt(p).id);this.toast='';this.toastUntil=0;
    this.scene?.invalidateCameraFrame?.();this.publishState();
    if(!this.holidayGuide.visible){this.holidaySound();this.showOuting();}
    return '';
  }
  private showOuting(){
    if(!this.state.holiday?.focus||!this.houseActive())return;
    this.holidayControls.update(this.holidayParent(),this.state.holiday,this.isZhLang(),this.touchMode,a=>this.outingCommand(a));
  }
  private nearHoliday(){
    const p=holidayTarget(this.groundPosition());
    if(!p)return;
    const h=this.state.holiday;
    if(p.kind==='golf'&&h.book.current.some(Boolean)){this.openHolidayGuide();return;}
    const error=this.startHoliday(p);
    if(error)this.refuse(error);
  }
  private finishOuting(){
    const s=this.state,h=s.holiday;
    if(!h?.focus)return;
    const feet=holidayFeet(h);
    if(feet&&this.canFit(villaBodyHeight(this.motion),feet)){
      const {x,y,z}=feet;this.position={x,y,z};this.eyeY=y;
    }
    this.pitch=-.1;this.yaw=h.focus.yaw;
    this.saveGarden();exitHoliday(h,s.grillLids);this.holidayControls.remove();
    this.clearInput();this.mouseLookEnabled=false;this.scene?.invalidateCameraFrame?.();
    this.syncUseButton();this.audio.cue('stand');this.publishState();
    this.canvas.focus({preventScroll:true});
  }
  private openHolidayGuide(){
    const s=this.state,zh=this.isZhLang(),h=s.holiday;
    if(!h||this.objectDialogOpen()||this.shellOpen()||this.presentationPaused||document.hidden)return;
    if(this.terminal?.visible)this.setTerminal(false);
    if(!this.holidayReady()){
      this.refuse(zh?'请先起身、放下露营椅或结束当前活动。':'Stand up, put down the chair or finish your activity first.');return;
    }
    this.interruptHouseClock();this.clearInput();this.unlock();this.mouseLookEnabled=false;
    this.useButton?.hide();this.holidayControls.hide();
    const ok=this.holidayGuide.open(this.holidayParent(),{
      zh,state:h,nearby:holidayTarget(this.groundPosition()),
      go:(p,resume)=>this.startHoliday(p,resume),
      repaint:()=>this.scene?.invalidateCameraFrame?.(),
      done:native=>{
        this.clearInput();this.syncAudioPause();this.syncFeedingSession();
        this.scene?.invalidateCameraFrame?.();this.syncUseButton();
        if(native&&this.houseActive()){
          this.canvas.focus({preventScroll:true});
          if(h.sound)this.holidaySound();else this.audio.cue('panel-close');
          this.showOuting();
        }
        this.publishState();
      }
    });
    if(ok)this.audio.cue('panel-open');
    else this.refuse(zh?'无法打开庄园假日。':'The outings guide could not open.');
    this.syncAudioPause();this.syncFeedingSession();this.publishState();
  }
  private outingCommand(a:OutingAction){
    const h=this.state.holiday;
    if(!h?.focus||!this.houseActive())return;
    this.primeAudio();
    if(a==='leave'){this.finishOuting();return;}
    if(a==='guide'){this.openHolidayGuide();return;}
    const riding=h.buggy.active;
    if(!holidayAction(h,a,this.state.grillLids)){this.audio.cue('busy');return;}
    if(riding!==h.buggy.active)this.clearInput();
    this.holidaySound();this.scene?.invalidateCameraFrame?.();this.showOuting();this.publishState();
  }
  private objectDialogOpen() { return !!(this.grandBook?.visible || this.holidayGuide?.visible || this.teaDialog?.visible || this.libraryDialog?.visible || this.reading?.visible || this.decorDialog?.visible || this.garageDialog?.visible); }
  private closeObjectDialogs() { this.grandBook?.close(); this.holidayGuide?.close(); this.teaDialog?.close(); this.libraryDialog?.close(); this.reading?.close(); this.decorDialog?.close(); this.garageDialog?.close(); }
  private panelTravelLocked(id:VillaRoadVehicle){
    const panels=this.state.roadPanels?.[id];
    return !!panels&&garageInterlock(id,panels,this.scene?.roadPanelProgress?.(id));
  }
  private operatePanel(id:VillaRoadVehicle,key:VillaRoadPanel,open:boolean){
    const s=this.state,p=s.roadPanels[id],zh=this.isZhLang(),pose=this.roadState(id);
    if(!this.garageDialog.visible||Math.abs(pose.speed)>.05||s.park[id].active||s.roadTour.active&&s.roadTour.vehicle===id)
      return zh?'请先停车并结束自动驾驶。':'Stop and disengage autodrive first.';
    if((id==='cabriolet'||id==='roadster')&&(key==='rear'||key==='roof')){
      const progress=this.scene?.roadPanelProgress?.(id);
      if(key==='roof'&&(p.rear||(progress?.rear??0)>0))return zh?'请先关好后盖。':'Latch the rear lid first.';
      if(key==='rear'&&progress&&Math.abs(progress.roof-Number(p.roof))>.0001)
        return zh?'请等顶篷停稳。':'Wait until the roof stops.';
    }
    if(!roomForPanel(id,key,pose,this.roadObstacles(id),s.seated?undefined:this.groundPosition()))
      return zh?'开合路径有遮挡，请让出空间。':'Something is in the way. Clear the sweep first.';
    if(key==='driverDoor')this.setRoadDoor(id,open);
    else p[key]=open;
    return '';
  }
  private openGarage(){
    const s=this.state,seat=s.seated,zh=this.isZhLang();
    if(!this.houseActive()||this.mapOpen||this.objectDialogOpen())return;
    if(this.terminal?.visible)this.setTerminal(false);
    const seated=isVillaRoadVehicle(seat)||seat==='scooter'?seat:null;
    const drive=seated==='scooter'?s.scooter:seated?this.roadState(seated):null;
    if(this.transition||this.doorStepBack||this.enterCarAt!==Infinity||this.exitCarAt!==Infinity||this.closeCarAt!==Infinity||
      this.inElevator()||s.snookerActive||s.badminton.phase!=='idle'||seat&&!seated||s.outdoor.camping.carried||this.motion.offset||this.motion.velocity||
      drive&&(Math.abs(drive.speed)>.05||s.roadTour.active||isVillaRoadVehicle(seated)&&s.park[seated].active)){
      this.refuse(zh?'请先停稳车辆或结束当前活动。':'Come to a stop or finish your current activity first.');return;
    }
    const host=this.canvas.closest<HTMLElement>('#gameApp')??this.canvas.parentElement??document.body;
    this.interruptHouseClock();this.clearInput();this.unlock();this.mouseLookEnabled=false;this.useButton?.hide();
    const refresh=(id:CircuitVehicle|null)=>{
      s.garageFocus=id;this.scene?.invalidateCameraFrame?.();this.publishState();
    };
    const ok=this.garageDialog.open(host,this.canvas,{
      zh,id:seated??this.nearestParkVehicle()??'car',seated,collection:s.collection,trial:s.trial,
      panel:(id,k)=>k==='driverDoor'?this.roadDoorOpen(id):s.roadPanels[id][k],
      operate:(id,k,open)=>this.operatePanel(id,k,open),start:track=>this.stageCircuit(track),refresh,
      done:(native,started)=>{
        this.clearInput();this.syncAudioPause();this.syncFeedingSession();refresh(null);this.syncUseButton();
        if(native&&this.houseActive()){
          this.canvas.focus({preventScroll:true});
          this.audio.cue(started?'park-arrive':'panel-close');
          if(started)this.message(zh?'从起线前出发，过线开始计时。':'Roll forward across the line to start the clock.');
        }
      }
    });
    if(ok)this.audio.cue('panel-open');
    else this.refuse(zh?'此浏览器无法打开车库视图。':'The collection view could not open.');
    this.syncAudioPause();this.syncFeedingSession();this.publishState();
  }
  private stageCircuit(track:CircuitId){
    const s=this.state,id=s.seated,zh=this.isZhLang(),spot=circuitGrid(track);
    if(!this.garageDialog.visible||id!==s.garageFocus||(!isVillaRoadVehicle(id)&&id!=='scooter')||
      this.shellOpen()||this.presentationPaused||document.hidden||this.unavailable)return zh?'请先坐进驾驶位。':'Take the driver seat first.';
    const bike=id==='scooter',car=bike?s.scooter:this.roadState(id);
    if(Math.abs(car.speed)>.05||!bike&&(!this.roadCabinSettled(id)||s.park[id].active||s.roadTour.active))
      return zh?'请停稳，关好所有车门和舱盖。':'Stop and latch all doors and lids first.';
    const blocked=bike?villaScooterPoseBlocked(spot,this.scene?.scooterObstacles??[]):this.roadSpec(id).blocked(spot,this.roadObstacles(id));
    if(blocked)return zh?'起线前有车，请先移开。':'The staging lane is occupied.';
    this.stopVehicle(car);
    Object.assign(car,{x:spot.x,z:spot.z,yaw:spot.yaw,contact:false});
    if(!bike)s.ride[id]=createRide();
    this.position={...(bike?villaScooterAnchors(s.scooter).seat:this.roadAnchors(id).seat)};
    this.eyeY=this.position.y;this.yaw=Math.PI+spot.yaw;this.pitch=bike?VILLA_SCOOTER.pitch:VILLA_ROAD_SIGHT[id].pitch;
    this.transition=null;s.roadTour=createVillaRoadTour();armCircuit(s.trial,track,id);
    this.scene?.updateActivities(this.time,s,this.groundPosition(),this.yaw);
    return '';
  }
  private timeCircuit(id:CircuitVehicle,before:CircuitPose,car:CircuitPose,dt:number){
    const t=this.state.trial;
    if(!t)return;
    const event=advanceCircuit(t,id,before,car,dt);
    if(!event)return;
    const zh=this.isZhLang();
    if(event==='invalid'){
      this.refuse(zh?'本圈无效，正向越过起线后重计。':'Lap invalid. Cross the line forwards to restart.');
    }else if(event==='split'){
      this.audio.cue('rally-split');
      this.message('S'+t.splits.length+'   '+lapClock(t.splits[t.splits.length-1]-(t.splits[t.splits.length-2]??0)));
    }else if(event==='finish'||event==='best'){
      this.audio.cue('rally-finish');
      this.message((event==='best'?(zh?'个人最佳':'Personal best'):(zh?'完成一圈':'Lap complete'))+'   '+lapClock(t.last?.time));
    }else this.audio.cue('rally-split');
  }
  private arrangeHome(){
    const s=this.state,zh=this.isZhLang();
    if(!this.houseActive()||this.mapOpen||this.objectDialogOpen())return;
    if(this.transition||this.doorStepBack||this.inElevator()||s.snookerActive||s.badminton.phase!=='idle'||
      s.seated&&!s.relaxSeatId||s.outdoor.camping.carried||this.motion.offset||this.motion.velocity){
      if(this.terminal?.visible)this.setTerminal(false);
      this.refuse(zh?'先结束手上的活动，再布置房间。':'Finish your current activity before arranging the house.');
      return;
    }
    if(this.terminal?.visible)this.setTerminal(false);
    const host=this.canvas.closest<HTMLElement>('#gameApp')??this.canvas.parentElement??document.body;
    this.interruptHouseClock();this.clearInput();this.unlock();this.mouseLookEnabled=false;this.useButton?.hide();
    const refresh=()=>{this.scene?.invalidateCameraFrame?.();this.publishState();};
    const opened=this.decorDialog.open(host,this.canvas,s.decor,nearestDecorSupport(this.groundPosition()).id,zh,refresh,
      (native,saved,durable)=>{
        this.clearInput();this.syncAudioPause();this.syncFeedingSession();refresh();this.syncUseButton();
        if(native&&this.houseActive()){
          this.canvas.focus({preventScroll:true});
          if(saved){
            this.audio.cue('place-chair');
            this.message(durable?(zh?'布置已保存。':'Arrangement saved.'):(zh?'浏览器无法存档，本次布置会保留到离开。':'Storage is unavailable. Changes last for this visit.'));
          }
        }
      });
    if(opened)this.audio.cue('panel-open');
    else this.refuse(zh?'此浏览器无法打开布置视图。':'The arrangement view could not open.');
    this.syncAudioPause();this.syncFeedingSession();this.publishState();
  }
  private drawCurtains(id:CurtainRoom) {
    toggleVillaCurtain(this.state.curtains,id);
    this.audio.cue(this.state.curtains.closed[id]?'slide-close':'slide-open');
    this.terminalChanged();
  }
  private shortActions(near:string|null|undefined) {
    if (!this.state.carriedTea || this.inElevator() || this.transition || this.doorStepBack) return [];
    return homeActions(this.state,this.groundPosition(),near??undefined,this.isZhLang());
  }
  private returnCup() {
    if(!this.state.carriedTea?.source)return;
    putAwayTea(this.state.carriedTea,this.state.tea,this.state.teaRoom);
    this.audio.cue('tea-set-down');
  }
  private homeGesture(action:VillaHomeAction) {
    if (!this.houseActive() || this.mapOpen || this.terminal?.visible || this.inElevator() || this.transition) return;
    const s=this.state,zh=this.isZhLang();
    switch(action.id){
      case 'cook': this.nearHoliday();return;
      case 'read': this.openReader();return;
      case 'draw-linen': {
        const window=curtainNear(this.groundPosition());
        if(window)this.drawCurtains(window);
        return;
      }
      case 'take-bar':
      case 'take-room':
        if(takeTea(s.carriedTea,s.tea,s.teaRoom,action.id==='take-bar'?'bar':'room')){
          this.audio.cue('moment');
          this.message(zh?'茶还温着。走一走，或到沙发上慢慢喝。':'Still warm. Take a walk or settle in on the sofa.');
        }
        break;
      case 'sip':
        if(sipTea(s.carriedTea))this.audio.cue('tea-drink');
        break;
      case 'call': {
        const invited=callVillaCompanions(s.pets,this.groundPosition());
        if(invited.length)this.audio.cue('moment');
        else this.message(zh?'它们正在忙，等一会再叫吧。':'They are busy. Try calling again in a little while.');
        break;
      }
      case 'stroke': {
        const id=this.hotspot()?.id;
        const animal=s.pets.pets.find(p=>'pet-'+p.id===id);
        if(animal?.companion&&strokeVillaPet(s.pets,animal.id))this.audio.cue('moment');
        break;
      }
    }
    this.syncUseButton();this.publishState();
  }
  private browseShelf(id: LandingShelfId) {
    this.openReader(id);
  }
  private openReader(id?:LandingShelfId) {
    if (this.objectDialogOpen()) return;
    const host = this.canvas.closest<HTMLElement>('#gameApp') ?? this.canvas.parentElement ?? document.body;
    // Native Use becomes hidden behind the sheet. On an ordinary reader dismissal
    // put keyboard focus back there (or on the canvas), never into a closed/paused game.
    const invoker = this.canvas.ownerDocument.activeElement;
    if(id)this.libraryDialog ??= new LandingLibraryDialog(host);
    this.clearInput(); this.unlock(); this.mouseLookEnabled = false; this.useButton?.hide(); this.interruptHouseClock();
    const dismiss = (nativeDismissal:boolean) => {
      this.clearInput(); this.syncAudioPause(); this.syncFeedingSession(); this.publishState(); this.syncUseButton();
      const doc=this.canvas.ownerDocument;
      if(nativeDismissal && doc.activeElement===doc.body && this.running && !this.presentationPaused && !this.shellOpen() && !doc.hidden) {
        const button=invoker instanceof HTMLButtonElement && invoker.matches('[data-villa-use]') && invoker.isConnected && !invoker.hidden ? invoker : this.canvas;
        button.focus({preventScroll:true}); // focus only: a reader's Escape is never a pointer-capture gesture
      }
    };
    const opened = id ? this.libraryDialog!.open(id,this.isZhLang(),dismiss) : this.reading.open(host,this.isZhLang(),dismiss);
    if (opened) this.audio.cue('panel-open');
    else this.refuse(id ? (this.isZhLang() ? '此浏览器打不开书目，书名也印在书脊上。' : 'The list could not open. You can also read the titles on the spines.') :
      (this.isZhLang() ? '此浏览器无法打开读本。' : 'The book could not open in this browser.'));
    this.syncAudioPause(); this.syncFeedingSession(); this.publishState();
  }
  private selectCabinetTea(source: 'cabinet' | 'caddy' = 'cabinet') {
    if (this.state.teaRoom.phase!=='idle') { this.refuse(this.isZhLang()?'先喝完这一泡，再换茶叶。':'Finish this infusion before choosing another tea.'); return; }
    this.clearInput(); this.mouseLookEnabled=false; this.unlock(); this.useButton?.hide();
    const root=this.canvas.closest<HTMLElement>('#gameApp') ?? this.canvas.parentElement ?? document.body;
    this.teaDialog ??= new TeaRoomDialog(root);
    this.interruptHouseClock();
    const opened=this.teaDialog.open(this.state.teaRoom,this.isZhLang(),(id,gongfu,largePot)=>{
      this.syncAudioPause();
      if(selectTeaRoomLeaf(this.state.teaRoom,id,gongfu,largePot)) { this.audio.cue('ui-tab'); this.message(teaRoomFeedback(this.state.teaRoom,'chosen',this.isZhLang())); }
    },()=>{this.clearInput();this.syncAudioPause();this.syncFeedingSession();this.publishState();this.syncUseButton();},source);
    this.syncFeedingSession();
    if(!opened)this.refuse(this.isZhLang()?(source==='caddy'?'此浏览器无法打开茶罐，请使用支持原生对话框的浏览器。':'此浏览器无法打开藏茶柜，请使用支持原生对话框的浏览器。')
      :(source==='caddy'?'This browser could not open the tea caddy.':'This browser could not open the tea cabinet.'));
    this.syncAudioPause(); this.publishState();
  }
  /** The tea table's own chain: take a caddy of leaves, brew, decant, then
   * sip. The same steps work standing at the table or seated in a guest place. */
  private useTeaService() {
    const zh = this.isZhLang(), state = this.state.teaRoom;
    if (state.carried) {this.returnCup();return;}
    if (state.phase === 'idle' && !state.leaf) { this.selectCabinetTea('caddy'); return; }
    const action = interactTeaRoom(state);
    this.audio.cue(action==='brew'?'tea-brew':action==='pour'?'tea-pour':action==='drink'?'tea-drink':action==='select'?'moment':'busy');
    this.message(teaRoomFeedback(state,action,zh));
    this.scene?.updateActivities(this.time, this.state, this.groundPosition(), this.yaw);
    this.publishState();
  }
  private openGrandBook(){
    const s=this.state,zh=this.isZhLang(),v=s.grandJetVisit,f=s.grandJet;
    if(!this.travelAvailable()||this.mapOpen||s.holiday?.focus)return;
    if(this.terminal?.visible)this.setTerminal(false);
    this.interruptHouseClock();this.clearInput();this.unlock();this.mouseLookEnabled=false;
    this.useButton?.hide();
    const ok=this.grandBook.open(this.holidayParent(),{
      zh,flight:f,visit:v,log:this.journal,passage:this.passage,minute:s.home.clock.minute,
      ground:this.groundPanel(),foot:this.holidayReady(),car:isVillaRoadVehicle(s.seated),
      atDoor:this.holidayReady()&&!v.suite.systems.towing&&villaFlightCanBoard(f,this.groundPosition()),
      time:m=>this.clockCommand(setVillaHomeMinute(s.home,m)),
      done:(native,action)=>{
        this.clearInput();this.syncAudioPause();this.syncFeedingSession();
        if(native&&this.travelAvailable()&&s===this.state&&v===s.grandJetVisit){
          this.canvas.focus({preventScroll:true});this.audio.cue('panel-close');
          if(action)this.grandAction(action);
        }
        this.scene?.invalidateCameraFrame?.();this.syncUseButton();this.publishState();
      }
    });
    if(ok)this.audio.cue('panel-open');
    else this.refuse(zh?'无法打开航程册。':'The flight book could not open.');
    this.syncAudioPause();this.syncFeedingSession();this.publishState();
  }
  private grandAction(action:string){
    const s=this.state,v=s.grandJetVisit,f=s.grandJet,zh=this.isZhLang();
    if(action==='drive'){
      const result=this.beginRoadNavigation('airport',true);
      if(typeof result==='string')this.refuse(result);
    }else if(action==='apron'||action==='ground'){
      const ramp=villaFlightExit(f),junction=VILLA_PRIVATE_BOARDING_ROUTES.g700[2];
      const p=action==='apron'?ramp:{x:junction.x,z:junction.z,y:f.groundY};
      if(!p||!this.holidayReady()||s.holiday?.focus||v.suite.systems.towing||!this.canFit(villaBodyHeight(createVillaMotion()),p)){
        this.refuse(zh?'步道暂时无法通行。':'Wait for the path to clear.');return;
      }
      this.returnCup();this.position={...p};this.eyeY=p.y;this.motion=createVillaMotion();
      this.yaw=-Math.PI*.5;this.pitch=.18;this.immersive=false;
      this.visited.add(villaRoomAt(p).id);
      this.message(action==='apron'?(zh?'已到左舷梯，互动登机。':'At the port steps. Use to board.'):(zh?'已到地勤站。':'At ground services.'));
    }else if(action==='board')this.boardGrandJetCabin();
    else if(action==='ap'&&s.seated==='grand-jet')this.toggleFlightAP();
    else if(action==='stand'&&s.seated==='grand-jet')this.leaveSeat();
    else if(action.startsWith('sys-')){
      const sys=v.suite.systems,idx=sys.controls(this.groundPanel(),zh).findIndex(x=>x.id===action.slice(4));
      if(idx>=0){sys.panel=idx;this.systemsCommand(0);}
    }else if(s.seated==='grand-jet-cabin'&&v.phase==='cabin'){
      if(action==='aisle')this.passage.cancel();
      else if(action==='use'&&v.action)this.useGrandJetCabin();
      else if(action.startsWith('use-')&&!v.action){
        const id=action.slice(4),idx=v.suite.choices(v.eye.z,zh).findIndex(x=>x.id===id);
        if(idx>=0){v.selection=idx;this.useGrandJetCabin(true);}
      }
    }
  }
  private lookAtTray(){
    const v=this.state.grandJetVisit;
    if(this.state.seated!=='grand-jet-cabin'||this.passage?.looking||this.passage?.walking)return;
    const aim=v.suite.serviceView(v.eye);
    if(aim){this.yaw=aim.yaw;this.pitch=aim.pitch;}
  }
  private toggleFlightAP() {
    if(!isVillaPilotSeat(this.state.seated)||this.mapOpen||this.terminal?.visible||this.helpOpen||this.shellOpen()||this.presentationPaused||document.hidden||this.audioFocusLost)return;
    if(this.state.seated==='jet' && !this.state.jetVisit.readyToFly){this.refuse(this.isZhLang()?'请等舱门关好、舷梯收回。':'Wait for the door to latch and the stairs to stow.');return;}
    if(this.state.seated==='grand-jet'&&this.state.grandJet.phase==='parked'&&!this.state.grandJetVisit.suite.systems.dispatch){
      this.refuse(this.isZhLang()?'请先启动双发并检查燃油。':'Check both engines and fuel.');return;
    }
    if(this.state.seated==='grand-jet' && !this.state.grandJetVisit.readyToFly){this.refuse(this.isZhLang()?'请等舱门关好、舷梯收回。':'Wait for the door to latch and the stairs to stow.');return;}
    const on=toggleVillaFlightAutopilot(this.pilotFlight());this.clearInput();this.audio.cue(on?'park-start':'park-cancel');
    this.message(this.isZhLang()?(on?(this.touchMode?'已开启自动飞行，点 AP 可接管。':'自动驾驶已接管。再按 V 可恢复手飞。'):'已切回手动驾驶。'):(on?(this.touchMode?'Autopilot engaged. Tap AP to take over.':'Autopilot engaged. V returns control to you.'):'You have control.'));
    this.publishState();
  }
  private boardExecutiveCabin(){
    const jet=this.state.jet,walk=this.state.jetVisit,feet=this.groundPosition();
    if(!this.travelAvailable()||this.mapOpen||this.terminal?.visible||this.state.seated||!villaFlightCanBoard(jet,feet)||this.motion.offset||this.motion.velocity)return;
    const c=Math.cos(jet.heading),s=Math.sin(jet.heading),dx=feet.x-jet.x,dz=feet.z-jet.z;
    if(!walk.board({x:c*dx+s*dz,y:feet.y-jet.y,z:-s*dx+c*dz},villaEyeHeight(this.motion)))return;
    // Before/after boarding the exact same eye looks in the exact same direction.
    // Only the coordinate frame changes; the walk up each actual tread follows on ticks.
    this.yaw+=jet.heading;this.state.seated='jet-cabin';this.state.relaxSeatId=null;this.motion=createVillaMotion();this.clearInput();
    this.audio.cue('stand');this.message(this.isZhLang()?'舱门正在打开，等舷梯放稳再登机。':'The door is opening. Boarding begins when the stairs are down.');
  }
  private cabinUse(zh:boolean,short=false){
    const v=this.state.jetVisit,action=v.action;
    if(short)return v.phase!=='cabin'?(zh?'稍候':'Wait'):action==='pilot'?(zh?'驾驶':'Pilot'):action==='door'?(zh?'下机':'Exit'):(zh?'指引':'Guide');
    if(v.phase!=='cabin')return zh?'正在通过舱门或移动就座，请稍候。':'Moving through the aircraft. Please wait.';
    if(action==='pilot')return this.touchMode?(zh?'点「驾驶」坐进左座':'Tap Pilot to take the left seat'):(zh?'按 E 坐进左侧驾驶位':'E · Take the left pilot seat');
    if(action==='door')return this.touchMode?(zh?'点「下机」沿舷梯离开':'Tap Exit to go down the stairs'):(zh?'按 E 沿舷梯下机':'E · Leave down the stairs');
    return zh?'沿过道看客舱；往机头可驾驶，左侧舱门下机。':'Walk the aisle; go forward to fly, or to the left entry to leave.';
  }
  private useJetCabin(){
    if(!this.travelAvailable()||this.mapOpen||this.terminal?.visible)return;
    const v=this.state.jetVisit,zh=this.isZhLang();
    if(v.action==='door'){
      const p=villaFlightExit(this.state.jet);
      if(!p||!this.canFit(1.75,p)){this.refuse(zh?'舷梯下方没有安全落脚点。':'There is no clear standing space below the stairs.');return;}
      v.leave();this.clearInput();this.audio.cue('stand');
    }else if(v.enterPilotSeat()){this.clearInput();this.audio.cue('sit');}
    else this.message(this.cabinUse(zh),2.8);
    this.publishState();
  }
  private advanceJetVisit(dt:number,forward:number,side:number){
    const v=this.state.jetVisit,jet=this.state.jet,zh=this.isZhLang();
    if(v.phase==='leaving'){const landing=villaFlightExit(jet);if(!landing||!this.canFit(1.75,landing))return;}
    const aim=v.guideYaw;
    if(aim!==null){const diff=Math.atan2(Math.sin(aim-this.yaw),Math.cos(aim-this.yaw));this.yaw+=Math.sign(diff)*Math.min(Math.abs(diff),dt*2.8);
      const p=v.phase==='boarding'?jetCabin.entryPitch:v.phase==='sitting'?jetCabin.driverEye.gaze:-.08;this.pitch+=(p-this.pitch)*Math.min(1,dt*4);}
    const moved=v.walk(forward,side,this.yaw,dt),event=v.advance(dt);
    if(moved>0){this.stepDistance+=moved;if(this.stepDistance>.69){this.stepDistance=0;this.audio.footstep(false);}}
    if(event==='seated'){
      this.state.seated='jet';this.pitch-=jetCabin.driverEye.gaze;this.position={x:jet.x,y:jet.y,z:jet.z};this.eyeY=jet.y;this.clearInput();
      this.message(zh?'已入驾驶位。可手飞，也可开启 AP 观景。':'At the flight controls. Fly manually or engage AP for a scenic circuit.');return;
    }
    const eye=villaFlightLocalPoint(jet,v.eye.x,v.eye.y,v.eye.z);this.position={x:eye.x,y:eye.y-jetCabin.standingEyeHeight,z:eye.z};this.eyeY=this.position.y;
    if(event==='boarded'||event==='stood'){this.clearInput();this.message(this.cabinUse(zh));}
    else if(event==='out'){
      this.state.seated=null;this.yaw-=jet.heading;this.motion=createVillaMotion();this.clearInput();this.audio.cue('stand');
      this.message(zh?'已走下舷梯，回到公务机步道。':'Back on the marked executive apron walk.');
    }
  }
  private boardGrandJetCabin(){
    if(this.state.grandJetVisit.suite.systems.towing)return;
    const jet=this.state.grandJet,walk=this.state.grandJetVisit,feet=this.groundPosition();
    if(!this.travelAvailable()||this.mapOpen||this.terminal?.visible||this.state.seated||!villaFlightCanBoard(jet,feet)||this.motion.offset||this.motion.velocity)return;
    const c=Math.cos(jet.heading),s=Math.sin(jet.heading),dx=feet.x-jet.x,dz=feet.z-jet.z;
    if(!walk.board({x:c*dx+s*dz,y:feet.y-jet.y,z:-s*dx+c*dz},villaEyeHeight(this.motion)))return;
    // Before/after boarding the exact same eye looks in the exact same direction.
    // Only the coordinate frame changes; the walk up each actual tread follows on ticks.
    this.yaw+=jet.heading;this.state.seated='grand-jet-cabin';this.state.relaxSeatId=null;this.motion=createVillaMotion();this.clearInput();
    this.audio.cue('stand');this.message(this.isZhLang()?'舱门正在打开，等舷梯放稳再登机。':'The door is opening. Boarding begins when the stairs are down.');
  }
  private quickTaxi=false;
  private groundPanel(){
    const {x,z}=this.position;
    return !this.state.seated&&Math.abs(x-130)<2&&Math.abs(z-43)<5;
  }
  private systemsCommand(step:number){
    const ground=this.groundPanel(),v=this.state.grandJetVisit,sys=v.suite.systems;
    if(!this.travelAvailable()||this.mapOpen||this.terminal?.visible||this.helpOpen||
      (!ground&&this.state.seated!=='grand-jet'))return;
    const zh=this.isZhLang(),list=sys.controls(ground,zh);
    sys.panel=(sys.panel+list.length+step)%list.length;
    if(!step){
      const option=list[sys.panel],error=sys.operate(option.id,this.state.grandJet,v.door,zh);
      if(error){this.refuse(error);return;}
      if(option.id==='service'){v.suite.water=100;v.suite.waste=0;}
      v.suite.revision++;
      this.message(option.label+' ✓',1.3);
    }
    this.audio.cue('ui-tab');this.publishState();
  }
  private grandCabinUse(zh:boolean,short=false){
    const v=this.state.grandJetVisit;
    if(v.phase!=='cabin')return zh?'稍候':'Wait';
    const prefix=short||this.touchMode?'':'E · ';
    if(this.passage?.looking)return prefix+(zh?(v.suite.blinds[this.passage.window]?'开帘':'关帘'):'Shade');
    if(v.action==='pilot')return prefix+(zh?'驾驶':'Fly');
    if(v.action==='door')return v.suite.crew?(zh?'飞行中舱门锁定':'Door locked in flight'):prefix+(zh?'下机':'Exit');
    if(short)return zh?'操作':'Use';
    const list=v.suite.choices(v.eye.z,zh);
    return (this.touchMode?'':'Q ↻ · E ')+list[v.selection%list.length].label;
  }
  private cycleSuite(dir:number){
    const v=this.state.grandJetVisit;
    if(!this.travelAvailable()||this.mapOpen||this.terminal?.visible||this.helpOpen||
      this.state.seated!=='grand-jet-cabin'||v.phase!=='cabin'||v.action)return;
    if(this.passage?.looking){
      const p=this.passage.window;
      this.passage.request(v,'pane'+(p<10?p+10:p-10),this.isZhLang());return;
    }
    const n=v.suite.choices(v.eye.z,this.isZhLang()).length;
    v.selection=(v.selection+dir+n)%n;this.audio.cue('ui-tab');this.publishState();
  }
  private useGrandJetCabin(fromBook=false){
    if(!this.travelAvailable()||this.mapOpen||this.terminal?.visible||this.helpOpen||this.state.seated!=='grand-jet-cabin')return;
    const v=this.state.grandJetVisit,zh=this.isZhLang(),suite=v.suite;
    if(v.phase!=='cabin')return;
    if(v.action==='door'){
      this.passage?.cancel();
      if(suite.crew){this.refuse(this.grandCabinUse(zh));return;}
      const p=villaFlightExit(this.state.grandJet);
      if(!p||!this.canFit(1.75,p)){this.refuse(zh?'舷梯下方没有安全落脚点。':'There is no clear standing space below the stairs.');return;}
      v.leave();this.clearInput();this.audio.cue('stand');
    }else if(v.action==='pilot'){
      if(!suite.crew&&!suite.secure){this.refuse(zh?'起飞前请收好卧铺、桌板、杯盘和抽屉，关闭厨卫设备。':'Secure berths, tables, cups, drawers, galley and water before takeoff.');return;}
      this.passage?.cancel();
      if(v.enterPilotSeat()){this.clearInput();this.audio.cue('sit');}
    }else{
      const list=suite.choices(v.eye.z,zh);
      const id=this.passage?.looking&&!fromBook?'blind'+this.passage.window:list[v.selection%list.length].id;
      if(!id.startsWith('blind')&&id!=='night')this.passage?.cancel();
      const result=suite.use(id,v.eye,zh,this.state.grandJet.phase==='parked');
      if(result.endsWith('✓')){
        if(id.startsWith('service'))this.lookAtTray();
        const aim=suite.equipmentView?.(id,v.eye);
        if(aim){this.yaw=aim.yaw;this.pitch=aim.pitch;}
        if(id==='wake')this.clockCommand(setVillaHomeMinute(this.state.home,suite.wakeHour*60));
        if(/^(seat|rotate|recline|nap|bed$)/.test(id)){
          const pose=suite.pose(v.eye);this.yaw=pose.yaw??this.yaw;this.pitch=pose.pitch??this.pitch;
        }
        this.audio.cue(id.startsWith('seat')?'sit':id==='bed'||id.startsWith('nap')?'bed':id==='rise'?'stand':id==='drink'?'tea-drink':'ui-tab');
        v.selection=Math.max(0,suite.choices(v.eye.z,zh).findIndex(p=>p.id===id));
      }
      this.message(result,1.8);
    }
    this.publishState();
  }
  private advanceGrandJetVisit(dt:number,forward:number,side:number){
    const v=this.state.grandJetVisit,jet=this.state.grandJet,zh=this.isZhLang();
    if(v.suite.crew){
      advanceVillaFlight(jet,villaFlightControls(0,0,false,false),dt);
      this.audioEngine={kind:'jet',speed:jet.speed,throttle:jet.engineSpool,maxSpeed:VILLA_GRAND_JET_MAX_SPEED};
      if(jet.phase==='parked'){v.suite.systems.groundPower=true;v.suite.crew=false;v.suite.groundDoor=true;v.suite.revision++;}
    }
    if(v.phase==='leaving'){const landing=villaFlightExit(jet);if(!landing||!this.canFit(1.75,landing))return;}
    if(forward||side)this.passage?.cancel();
    const guided=this.passage?.step(v,dt);
    if(guided?.blocked)this.refuse(zh?'通道被挡住了。':'The aisle is blocked.');
    const aim=v.guideYaw??guided?.yaw??null;
    if(aim!==null){const diff=Math.atan2(Math.sin(aim-this.yaw),Math.cos(aim-this.yaw));this.yaw+=Math.sign(diff)*Math.min(Math.abs(diff),dt*2.8);
      const p=v.phase==='boarding'?grandCabin.entryPitch:v.phase==='sitting'?grandCabin.driverEye.gaze:-.08;this.pitch+=(p-this.pitch)*Math.min(1,dt*4);}
    const moved=guided?.moved??v.walk(forward,side,this.yaw,dt),event=v.advance(dt);
    if(moved>0){this.stepDistance+=moved;if(this.stepDistance>.69){this.stepDistance=0;this.audio.footstep(false);}}
    if(event==='seated'){
      v.suite.crew=false;v.suite.revision++;this.state.seated='grand-jet';this.pitch-=grandCabin.driverEye.gaze;this.position={x:jet.x,y:jet.y,z:jet.z};this.eyeY=jet.y;this.clearInput();
      this.message(zh?'已入驾驶位。可手飞，也可开启 AP 观景。':'At the flight controls. Fly manually or engage AP for a scenic circuit.');return;
    }
    const pose=v.suite.pose(v.eye),eye=villaFlightLocalPoint(jet,pose.x,pose.y,pose.z);this.position={x:eye.x,y:eye.y-grandCabin.standingEyeHeight,z:eye.z};this.eyeY=this.position.y;
    if(event==='boarded'||event==='stood'){this.clearInput();this.message(this.grandCabinUse(zh));}
    else if(event==='out'){
      this.state.seated=null;this.yaw-=jet.heading;this.motion=createVillaMotion();this.clearInput();this.audio.cue('stand');
      this.message(zh?'已走下舷梯，回到公务机步道。':'Back on the marked executive apron walk.');
    }
  }
  private syncAudioPause() {
    this.audio.setPaused(!this.running || this.presentationPaused || this.shellOpen() || this.objectDialogOpen() || document.hidden || this.audioFocusLost || this.unavailable);
  }
  private primeAudio(event?: Event) {
    if (!this.running || this.presentationPaused || this.shellOpen() || document.hidden || this.unavailable) return;
    // Only genuine input can end the focus-loss silence. The audio module also
    // validates the event/activation before constructing or resuming a context.
    if (event?.isTrusted || navigator.userActivation?.isActive) this.audioFocusLost = false;
    this.syncAudioPause(); this.audio.prime(event);
  }
  setPresentationPaused(paused: boolean) {
    if (paused) {this.interruptHouseClock();if(this.state.roadTour.active||this.state.holiday?.focus)this.clearInput();
      this.holidayControls?.hide();this.saveGarden();}
    super.setPresentationPaused(paused); this.syncAudioPause(); this.syncFeedingSession();
  }
  /** Shell menus pause world input and audio immediately, not on a later RAF. */
  onShellOverlayChange(open: boolean) {
    if (open) {this.interruptHouseClock();this.holidayControls?.hide();}
    this.shellOverlayOpen = open; this.syncAudioPause(); this.syncFeedingSession();
    if (open) { this.mapOpen=false; this.closeObjectDialogs(); this.terminal?.hide(); this.cancelCarAccess(); this.clearInput(); this.mouseLookEnabled = false; this.unlock(); }
    else this.mouseLookEnabled = !this.mapOpen && !this.terminal?.visible && !this.helpOpen;
    this.syncUseButton();
    this.publishState();
  }

  stop() {
    this.saveGarden();this.holidayControls?.remove();
    this.interruptHouseClock(); this.feeders.setForeground(false);
    this.audio.setPaused(true);
    this.cancelCarAccess();
    this.resetRoadVehicles();
    super.stop();
    this.useButton?.hide(); this.closeObjectDialogs(); this.terminal?.hide();
  }

  /** Zero every road vehicle's motion through the one dispatch point, so a
   * newly added model cannot be forgotten by one of the reset sites. */
  private resetRoadVehicles() {
    if(this.state.trial)cancelCircuit(this.state.trial);
    this.state.roadTour=createVillaRoadTour();
    this.stopVehicle(this.state.scooter);
    for (const id of VILLA_ROAD_VEHICLES) {
      this.stopVehicle(this.roadState(id));
      this.state.park[id].active = false;
    }
  }

  private stopVehicle(vehicle: VillaDrivingState) {
    if (vehicle === this.state.scooter) this.state.scooter.bank = 0;
    vehicle.speed = vehicle.steering = 0;
    vehicle.handbrake = vehicle.braking = false;
    vehicle.stoppingPedal = 0;
  }

  private use() {
    if (!this.running || this.unavailable || this.mapOpen || this.terminal?.visible || this.objectDialogOpen() || this.helpOpen || this.immersive || this.shellOpen()) return;
    this.usePressedUntil = this.time + .28;
    this.interact(); this.publishState(); this.syncUseButton();
  }

  /** Seat and destination controls are for a stopped car at the circuit.
   * The service stick and emergency brake stay in their normal positions. */
  private trackMoving(){
    const s=this.state,seat=s.seated;
    if(!s.trial?.id||s.trial.vehicle!==seat)return false;
    const car=seat==='scooter'?s.scooter:isVillaRoadVehicle(seat)?this.roadState(seat):null;
    return !!car&&Math.abs(car.speed)>.12;
  }
  private syncUseButton() {
    if(this.state.holiday?.focus){this.useButton?.hide();return;}
    const circle = this.useCircle();
    const target = this.hotspot(), zh = this.isZhLang();
    const label = this.state.seated==='jet-cabin'?this.cabinUse(zh):this.state.seated==='jet'?(zh?'离开公务机驾驶座':'Leave the jet pilot seat'):this.state.seated==='grand-jet-cabin'?this.grandCabinUse(zh):this.state.seated==='grand-jet'?(zh?'离开公务机驾驶座':'Leave the grand jet pilot seat'):this.state.badminton.phase!=='idle'?(villaBadmintonPrompt(this.state.badminton,this.position,zh)||villaBadmintonGuidance(this.state.badminton,this.position,zh)):this.state.seated || this.state.snookerActive ? (zh ? '离开' : 'Exit')
      : target ? `${zh ? '互动' : 'Use'}: ${zh ? target.zh : target.name}` : (zh ? '互动：靠近可互动的物品' : 'Use: move closer to an interactive object');
    const controls=this.running && !this.trackMoving() && !this.objectDialogOpen() && !this.immersive && !this.mapOpen && !this.terminal?.visible && !this.helpOpen && !this.shellOpen() && !this.unavailable;
    const nav=controls && !this.presentationPaused && isVillaRoadVehicle(this.state.seated) && document.pointerLockElement!==this.canvas ? this.cabinNavButton() : null;
    this.useButton?.update({ ...circle, radius: circle.radius + 2 * this.uiScale(), width: this.width, height: this.height, label, visible: controls && this.touchMode,
      navigation:nav?{...nav,opensPanel:!this.state.roadTour.active}:undefined });
  }

  getDiagnostics() {
    return {
      cameraAspect: this.scene?.cameraAspect,
      renderWidth: this.scene?.renderer.domElement.width,
      softwareRenderer: this.scene?.lowSpec,
      renderHeight: this.scene?.renderer.domElement.height,
      paused: this.presentationPaused,
    };
  }

  /** API-1 prepares before its first fit. The shell's responsive stage already
   * has its real CSS size then: don't compile/rasterise a discarded landscape
   * view on a portrait device. Embedded and already-fitted hosts own their size. */
  private sizeFirstWorld() {
    if (this.viewport || this.scene || !this.host?.presentation?.setActions || this.canvas.id !== 'gameCanvas' || !this.canvas.isConnected) return;
    const stage = this.canvas.parentElement;
    if (stage?.id !== 'canvasWrapper' || !stage.closest('#gameApp')) return;
    // Layout pixels of the drawing area, not transformed screen/pointer coordinates.
    const width=stage.clientWidth, height=stage.clientHeight;
    if (!(Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0)) return;
    const dpr=this.canvas.ownerDocument?.defaultView?.devicePixelRatio || 1;
    const seed={width,height,dpr,safeArea:{top:0,right:0,bottom:0,left:0}};
    this.width=width; this.height=height; this.viewport=seed;
    this.canvas.style.left=this.canvas.style.top='0px';this.canvas.dataset.viewportMode='responsive';
    this.pixelRatio=setCanvasDisplaySize(this.canvas,this.ctx,width,height,width,dpr);
    this.firstStageFit=seed;
    queueMicrotask(()=>{if(this.firstStageFit===seed)this.firstStageFit=null;});
    // setViewport still owns the authoritative insets, DPR and later rotations.
  }

  init() {
    this.holidayControls?.remove();this.saveGarden();this.closeObjectDialogs(); this.sizeFirstWorld();
    this.audio.setPaused(true); this.audioEngine = null; this.stepDistance = 0; this.driveAudioDirection.clear(); this.elevatorAudioPhase = 'closed'; this.rallyAudioHandbrake = false;
    this.clearInput();
    this.position = { ...VILLA_SPAWN }; this.yaw = -0.74; this.pitch = 0.14; this.eyeY = 0;
    this.time = 0; this.mapOpen = false; this.mapFloor = 0;
    this.feeders.resync(); this.state = initialVillaState(this.feeders); this.passage?.cancel(); this.journal=new GrandJournal(this.state.grandJet); this.clockPreference=encodeVillaClockPreference(this.state.home.clock); this.motion = createVillaMotion(); this.immersive = false; this.promptAlpha = 0;
    this.publishActions(); // Register before any potentially slow renderer initialization.
    this.terminal?.hide(); this.accessVehicle = 'car';
    try { const value = window.localStorage.getItem('carrick:villa:look-sensitivity'); if (value?.trim()) setVillaLookSensitivity(this.state.home, Number(value)); } catch { /* Optional, Villa-only preference. */ }
    this.mouseLookEnabled = true; this.transition = null; this.closeCarAt = this.enterCarAt = this.exitCarAt = Infinity;
    this.toast = ''; this.toastUntil = 0; this.toastTarget = ''; this.bathInterlock.closing = null; this.doorStepBack = null; this.usePressedUntil = 0; this.visited = new Set(['garden']);
    this.telemetry.resetCache();
    this.touchMode = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    if (!this.scene) {
      const firstView = this.firstView;
      this.firstView = undefined;
      const changed = () => this.onGraphicsChange();
      try {
        this.scene = firstView ? firstView(this.resolveAsset, changed)
          : new VillaScene(this.resolveAsset, changed, this.courtyard);
      } catch { this.scene = null; }
    } else this.scene.resetVacuum?.();
    this.scene?.invalidateCameraFrame?.();
    this.state.home.curtainShade=this.state.curtains.shade;
    this.scene?.updateActivities(0, this.state);
    if(this.scene){
      placeParkedVehicles(this.scene,this.state,0);
      // The first frame exposes a real Use target before a positive-dt
      // update. Give it the same visitor and obstructions as that update,
      // without advancing time, daily routines or the automatic feeders.
      locateVillaPetVisitor(this.state.pets,this.scene.petObstacles??this.scene.colliders,this.groundPosition());
    }
    this.publishState();
  }

  private onGraphicsChange() {
    if (!this.running) return;
    if (this.unavailable) {
      this.interruptHouseClock();
      this.clearInput();
      this.unlock();
    }
    this.syncAudioPause();
    this.syncFeedingSession();
    this.syncUseButton();
    this.publishState();
    // Shell overlays suspend the frame loop. Repaint the recovered camera
    // without restarting play or advancing the simulation behind the guide.
    if (this.presentationPaused) this.renderFrame();
  }

  protected onStart() {
    this.audioFocusLost = false; this.syncAudioPause(); this.syncFeedingSession();
    this.publishActions();
    this.mouseLookEnabled = true;
    if (!this.listenersBound) {
      this.listenersBound = true;
      const blur = () => { this.saveGarden();this.holidayControls?.hide();this.interruptHouseClock(); this.closeObjectDialogs(); this.audioFocusLost = true; this.audio.setPaused(true); this.cancelCarAccess(); this.clearInput(); this.mouseLookEnabled = false; this.unlock(); };
      const cancelTouch = () => this.clearInput();
      const visibility = () => { this.interruptHouseClock(); this.syncFeedingSession(); if (document.hidden) blur(); };
      const pagehide = () => { this.saveGarden();this.interruptHouseClock(); this.feeders.setForeground(false); };
      const leave = () => { this.lastMouse = null; };
      const pointerMove = (e: MouseEvent) => {
        if (document.pointerLockElement !== this.canvas || !this.wantPointerLock || this.mapOpen || this.terminal?.visible || this.helpOpen || this.shellOpen()) return;
        // Chromium can deliver the grant's mousemove before pointerlockchange.
        // Start the window at the first observed grant, not at the async request.
        if (this.lockGrantedAt === Infinity) this.lockGrantedAt = this.time;
        if (this.skipLockRecentre) {
          if (e.movementX === 0 && e.movementY === 0) return;
          this.skipLockRecentre = false;
          // Only the browser's own recentre jolt is dropped, and only while it
          // can plausibly be the one arriving right after the grant. A large
          // move the player makes later is real input and must reach the camera.
          // A recentre is the cursor's whole displacement and runs to hundreds
          // of pixels; a hand flick is far smaller. 150 leaves every human move
          // reaching the camera while still swallowing the browser's jump.
          if (Math.abs(e.movementX) + Math.abs(e.movementY) > RECENTRE_JOLT && this.time - this.lockGrantedAt < .25) return;
        }
        this.look(e.movementX, e.movementY, LOCK_LOOK_SENSITIVITY);
      };
      const lockChange = () => {
        this.clearInput();
        if (document.pointerLockElement === this.canvas) {
          if (!this.wantPointerLock || this.mapOpen || this.terminal?.visible || this.helpOpen || this.shellOpen()) this.unlock();
          else {
            this.mouseLookEnabled = true;
            if (this.lockGrantedAt === Infinity) this.lockGrantedAt = this.time;
            if (!this.hudHintShown) { this.hudHintShown = true; this.message(this.isZhLang() ? 'Esc 打开庄园菜单，Tab 释放鼠标。' : 'Esc opens the Villa menu. Tab frees the cursor.'); }
          }
        } else {
          this.skipLockRecentre = false; this.lockGrantedAt = -Infinity;
          if (this.releasePending) this.releasePending = false;
          else if (this.wantPointerLock) {
            // A native Escape or focus loss, not a deliberate panel release.
            this.wantPointerLock = false; this.mouseLookEnabled = false;
            if (!document.hidden && document.hasFocus?.() && !this.audioFocusLost) this.openVillaMenu();
          }
        }
        this.publishState();
      };
      const mount = this.canvas.closest('#gameApp') ?? this.canvas.parentElement;
      const primeControl = (event: Event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (target === this.canvas || target?.closest('[data-villa-use], [data-villa-terminal], [data-villa-road-nav]')) this.primeAudio(event);
      };
      const gestures = ['keydown', 'mousedown', 'pointerdown', 'touchstart', 'touchend', 'click'];
      for (const type of gestures) mount?.addEventListener(type, primeControl, { capture: true, passive: true });
      // Muting is toggled by the button callback after capture. Bubble lets the
      // enabling click prime old WebKit, which has no navigator.userActivation.
      mount?.addEventListener('click', primeControl);
      window.addEventListener('blur', blur); window.addEventListener('pagehide',pagehide); window.addEventListener('pageshow',visibility);
      document.addEventListener('visibilitychange', visibility);
      document.addEventListener('mousemove', pointerMove);
      document.addEventListener('pointerlockchange', lockChange);
      this.canvas.addEventListener('touchcancel', cancelTouch);
      this.canvas.addEventListener('mouseleave', leave);
      this.registerCleanup(() => {
        for (const type of gestures) mount?.removeEventListener(type, primeControl, true);
        mount?.removeEventListener('click', primeControl);
        window.removeEventListener('blur', blur); window.removeEventListener('pagehide',pagehide); window.removeEventListener('pageshow',visibility);
        document.removeEventListener('visibilitychange', visibility);
        document.removeEventListener('mousemove', pointerMove);
        document.removeEventListener('pointerlockchange', lockChange);
        this.canvas.removeEventListener('touchcancel', cancelTouch);
        this.canvas.removeEventListener('mouseleave', leave);
        this.listenersBound = false; this.clearInput(); this.unlock();
      });
    }
    // The shell's start click/Enter grants the gesture: no hold-to-drag or extra L key.
    if (!this.touchMode && navigator.userActivation?.isActive) this.lockPointer();
  }

  restorePointerCapture() {
    if (this.running && !this.presentationPaused) this.lockPointer();
  }

  private lockPointer() {
    if (this.unavailable||this.state.holiday?.focus) return;
    this.primeAudio();
    if (this.touchMode || this.objectDialogOpen() || this.mapOpen || this.terminal?.visible || this.helpOpen || this.shellOpen()) return;
    if (document.pointerLockElement === this.canvas || this.wantPointerLock) return;
    this.mouseLookEnabled = true; this.lastMouse = null; this.wantPointerLock = true;
    this.skipLockRecentre = true; this.lockGrantedAt = Infinity;
    const version = ++this.lockVersion;
    const fallback = () => {
      if (version === this.lockVersion && this.running && !this.mapOpen && !this.terminal?.visible && !this.helpOpen && !this.shellOpen()) {
        this.wantPointerLock = false; this.mouseLookEnabled = true;
        this.skipLockRecentre = false; this.lockGrantedAt = -Infinity;
      }
    };
    try {
      const request = this.canvas.requestPointerLock?.();
      if (request && typeof request.then === 'function') request.then(() => {
        if (!this.running || !this.wantPointerLock || this.mapOpen || this.terminal?.visible || this.helpOpen || this.shellOpen()) this.unlock();
      }).catch(fallback);
    } catch { fallback(); }
  }

  private openVillaMenu() {
    if (!this.running || this.shellOpen() || this.mapOpen || this.terminal?.visible || this.objectDialogOpen()) return;
    this.canvas.closest?.('#gameApp')?.querySelector<HTMLButtonElement>('#overflowBtn')?.click();
  }

  private shellOpen(): boolean {
    return this.shellOverlayOpen;
  }

  private drivingSeat(): boolean { return isVillaPilotSeat(this.state.seated) || isVillaRoadVehicle(this.state.seated) || this.state.seated === 'racing' || this.state.seated === 'scooter'; }
  /** The touch layout of the current seat: the stick, the Exit circle and the
   * painted driving buttons. A seat that owns a wheel keeps its controls clear
   * of that wheel: in portrait the wheel fills the lower band of the screen. */
  private drivingTouch() {
    const driving = isVillaPilotSeat(this.state.seated) || isVillaRoadVehicle(this.state.seated);
    return villaDrivingTouchLayout(this.width, this.height, this.uiScale(), this.safe(), driving);
  }
  /** The Exit circle. The snooker table keeps its own compact circle. */
  private useCircle() {
    const s = this.uiScale(), safe = this.safe();
    return this.state.snookerActive ? villaUseCircle(this.width, this.height, s, true, safe) : this.drivingTouch().use;
  }
  /** Declarative dispatch per road vehicle via VILLA_ROAD_SPECS. */
  private roadSpec(id: VillaRoadVehicle) { return VILLA_ROAD_SPECS[id]; }
  private roadLimits(id: VillaRoadVehicle) { return VILLA_ROAD_SPECS[id].limits; }
  private travelAvailable() {
    return this.running && !this.presentationPaused && !this.unavailable && !this.shellOpen() && !this.helpOpen && !this.objectDialogOpen() && !document.hidden && !this.audioFocusLost;
  }
  private roadCabinSettled(id:VillaRoadVehicle) {
    return !this.transition && !this.doorStepBack && this.enterCarAt===Infinity && this.exitCarAt===Infinity && this.closeCarAt===Infinity && !this.roadDoorOpen(id) && this.roadDoorProgress(id)===0 && !this.panelTravelLocked(id);
  }
  private roadNavigationAction() {
    const id=this.state.seated;
    if(!isVillaRoadVehicle(id)||!this.travelAvailable()||this.mapOpen||this.terminal?.visible)return;
    if(this.state.roadTour.active){this.takeRoadControl();return;}
    if(this.panelTravelLocked(id)||this.roadDoorOpen(id)&&this.closeCarAt===Infinity&&this.exitCarAt===Infinity&&this.enterCarAt===Infinity){
      this.openGarage();return;
    }
    if(!this.roadCabinSettled(id)){this.refuse(this.isZhLang()?'请先等车门完全关好。':'Wait for the driver door to finish closing.');return;}
    this.setTerminal(true,'vehicles');
  }
  /** A hidden/stale terminal button cannot dispatch an empty vehicle. Replacement
   * is transactional: an impossible new route leaves the existing trip intact. */
  private beginRoadNavigation(destination:VillaRoadDestination,fromBook=false):boolean|string {
    const id=this.state.seated,zh=this.isZhLang();
    if(!this.travelAvailable()||!(this.terminal?.visible||fromBook&&destination==='airport')||!isVillaRoadVehicle(id)||!['estate','airport','garage'].includes(destination))return zh?'请先坐进驾驶位。':'Take the driver seat first.';
    if(this.panelTravelLocked(id))return zh?'请在收藏车库关好车门和舱盖，等顶篷停稳。':'Latch doors and lids in the collection and wait for the roof.';
    if(!this.roadCabinSettled(id))return zh?'请先等车门完全关好。':'Wait for the driver door to finish closing.';
    if(this.state.roadTour.active && this.state.roadTour.destination===destination)return villaCabinRefusal('active',destination,zh);
    const candidate=createVillaRoadTour();
    const reason=startVillaRoadTour(candidate,id,this.roadState(id),destination,this.roadObstacles(id));
    if(reason){this.audio.cue('reject');return villaCabinRefusal(reason,destination,zh);}
    if(this.state.trial)cancelCircuit(this.state.trial);
    this.state.park[id].active=false;this.state.roadTour=candidate;this.clearInput();this.audio.cue('park-start');
    this.message(zh?`开始自动驾驶：${villaCarNavigationLabel(destination,true)}`:`Autodrive: ${villaCarNavigationLabel(destination,false)}`);
    this.publishState();return true;
  }
  private takeRoadControl() {
    const t=this.state.roadTour,id=this.state.seated;
    if(!isVillaRoadVehicle(id)||!t.active||t.vehicle!==id)return false;
    cancelVillaRoadTour(t);this.safetyBrake=false; // A takeover is not a brake pedal. Held steering, gas or brake stays authoritative.
    this.audio.cue('park-cancel');
    this.message(this.isZhLang()?'已接管，现在由你驾驶。':'You have control.');this.publishState();this.syncUseButton();return true;
  }
  /** One-key parking: hand this car to its own autopilot and drive it home. */
  private parkVehicleHome(id: VillaRoadVehicle) {
    const spec = this.roadSpec(id), run = this.state.park[id], state = this.roadState(id);
    if (run.active) { run.active = false; this.audio.cue('park-cancel'); this.message(this.isZhLang() ? '已取消自动泊车。' : 'Auto-park cancelled.'); return; }
    if (this.panelTravelLocked(id)||this.roadDoorOpen(id)&&this.enterCarAt===Infinity&&this.exitCarAt===Infinity&&this.closeCarAt===Infinity) {
      this.refuse(this.isZhLang()?'请在收藏车库关好车门和舱盖。':'Latch the doors and lids in the collection.');return;
    }
    if (villaVehicleParked(id, state)) { this.refuse(this.isZhLang() ? '这辆车已经在自己的车位里。' : 'That car is already in its own bay.'); return; }
    if (!villaParkAvailable(id, state)) { this.refuse(this.isZhLang() ? '车横在车库地面上：请先把它开出来再自动泊车。' : 'That car is sideways inside the garage: drive it out before auto-parking.'); return; }
    if (this.state.seated === id) { this.cancelCarAccess(); this.closeCarAt = Infinity; }
    const points = villaParkRoute(id, state);
    // Never start a run that would scrape the estate: the route is validated with
    // the same blocking test the car itself uses before a wheel turns.
    const live = this.roadObstacles(id);
    // This long-range survey can anticipate ONLY the two powered leaves: the
    // gate senses unattended cars too. The drivetrain still tests both live
    // leaves, all piers and every other obstacle on every physical substep.
    const survey = villaEstateContains(state.x,state.z) ? live : live.filter(o => !isVillaPoweredGateLeaf(o));
    if (!villaParkRouteClear(points, pose => spec.blocked(pose, survey))) {
      this.refuse(this.isZhLang() ? '到车库的路线被挡住了，无法自动泊车。' : 'The route home is blocked, so auto-park cannot start.');
      return;
    }
    if (this.state.roadTour.active && this.state.roadTour.vehicle===id) cancelVillaRoadTour(this.state.roadTour);
    if(this.state.trial?.vehicle===id)cancelCircuit(this.state.trial);
    Object.assign(run, createVillaParkRun(), { active: true, points });
    this.audio.cue('park-start');
    this.message(this.isZhLang() ? '已启动自动泊车：车辆正沿庄园道路返回自己的车位。' : 'Auto-park engaged: the car is driving itself back to its own bay.');
  }
  private nearestParkVehicle(): VillaRoadVehicle | null {
    const p = this.groundPosition();
    let best: VillaRoadVehicle | null = null, bestDistance = Infinity;
    for (const id of VILLA_ROAD_VEHICLES) {
      const state = this.roadState(id);
      if (villaVehicleParked(id, state) || !villaParkAvailable(id, state)) continue;
      const d = Math.hypot(state.x - p.x, state.z - p.z);
      if (d < bestDistance) { bestDistance = d; best = id; }
    }
    return best;
  }
  private messageFailedPark(id: VillaRoadVehicle, reason: string) {
    const zh = this.isZhLang(), spec = this.roadSpec(id), name = zh ? spec.zh : spec.name;
    this.refuse(zh ? `${name}自动泊车中断（${reason === 'blocked' ? '前方受阻' : '路线丢失'}），请手动驾驶。` : `${name} auto-park stopped (${reason}); please take over.`);
  }
  private roadState(id: VillaRoadVehicle) { return VILLA_ROAD_SPECS[id].getState(this.state); }
  private roadAnchors(id: VillaRoadVehicle) { const s = VILLA_ROAD_SPECS[id]; return s.anchors(s.getState(this.state)); }
  private roadObstacles(id: VillaRoadVehicle) { return VILLA_ROAD_SPECS[id].getObstacles(this.scene); }
  private roadDoorProgress(id: VillaRoadVehicle) { return VILLA_ROAD_SPECS[id].getDoorProgress(this.scene); }
  private roadDoorOpen(id: VillaRoadVehicle) { return VILLA_ROAD_SPECS[id].getDoorOpen(this.state); }
  private setRoadDoor(id: VillaRoadVehicle, open: boolean) {
    const spec = VILLA_ROAD_SPECS[id], changed = spec.getDoorOpen(this.state) !== open;
    spec.setDoorOpen(this.state, open);
    if (changed) this.audio.vehicleDoor(open);
  }
  private roadSafeExit(id: VillaRoadVehicle) { const s = VILLA_ROAD_SPECS[id]; return s.safeExit(s.getState(this.state), this.roadObstacles(id)); }
  private roadExitClear(id: VillaRoadVehicle) { const s = VILLA_ROAD_SPECS[id]; return s.exitClear(s.getState(this.state), this.roadObstacles(id)); }
  private currentRelaxSeat(): VillaRelaxSeat | null { return villaOutdoorSeat(this.state.outdoor, this.state.relaxSeatId) ?? villaRelaxSeat(this.state.relaxSeatId); }

  private cancelCarAccess() {
    if (this.enterCarAt !== Infinity || this.exitCarAt !== Infinity || this.closeCarAt !== Infinity) this.setRoadDoor(this.accessVehicle, false);
    this.doorStepBack = null; this.doorClearedVehicle = null;
    this.enterCarAt = this.exitCarAt = this.closeCarAt = Infinity;
  }

  private terminalSnapshot(): VillaTerminalSnapshot {
    const v=this.terminal?.homeSelected ? this.scene?.vacuumProbe?.() : undefined;
    const room=v && villaRoomAt(v.position);
    return { carNavigation:isVillaRoadVehicle(this.state.seated) ? villaCabinTravelSnapshot(this.state.seated,this.state.roadTour) : undefined,
      vacuum:v && room ? { phase:v.phase, room:room.name, roomZh:room.zh }:undefined, home: this.state.home, zh: this.isZhLang(), dark: this.isDarkTheme(), version: VILLA_VERSION,
      curtains:this.state.curtains?.closed, displayLights:this.state.displayLights, canRestoreBays:awayFromBays(this.state),
      aimAssist: this.state.snooker.aimAssist, fireplace: this.state.fireplace, aquarium: this.state.aquariumOn,
      sound: this.audio.enabled, feeders:this.feeders, pets:this.state.pets.pets,
      petsSheltered: this.state.pets.pets.filter(pet => pet.sheltered).length, petCount: this.state.pets.pets.length,
      vehicles: VILLA_ROAD_VEHICLES.map(id => {
        const spec = VILLA_ROAD_SPECS[id], state = this.roadState(id);
        return { id, name: spec.name, zh: spec.zh,
          parked: villaVehicleParked(id, state),
          canPark: villaParkAvailable(id, state),
          driving: this.state.park[id].active };
      }) };
  }
  private terminalChanged() { this.terminal?.update(this.terminalSnapshot()); this.publishState(); }
  private rememberClock(explicit=true) {
    try {
      const store=window.localStorage,next=encodeVillaClockPreference(this.state.home.clock);
      // A background custom clock must not overwrite a newer explicit mode/time selected in another page.
      if(!explicit && store.getItem(VILLA_CLOCK_STORAGE)!==this.clockPreference)return;
      store.setItem(VILLA_CLOCK_STORAGE,next);this.clockPreference=next;
    } catch { /* Session still works without persistent storage. */ }
  }
  private clockCommand(changed: boolean) {
    if (changed) { this.rememberClock(); this.feeders.advance(this.state.home.clock, this.time); this.audio.cue('setting'); }
    this.terminalChanged();
  }
  private interruptHouseClock() { this.state.home.clock.resync = true; }
  private houseActive() { return this.running && !this.presentationPaused && !this.shellOpen() && !this.helpOpen && !this.objectDialogOpen() && !document.hidden && !this.unavailable; }
  private syncFeedingSession() { this.feeders.setForeground(this.houseActive()); }
  private setTerminal(open: boolean, section?: 'pets'|'vehicles'|'home'|'settings') {
    if (open && (!this.running || this.shellOpen() || this.helpOpen || this.objectDialogOpen() || this.unavailable)) return;
    if(open&&this.state.holiday?.focus)this.finishOuting();
    if (!!this.terminal?.visible !== open) this.audio.cue(open ? 'panel-open' : 'panel-close');
    const takingOver=!open && this.terminal?.visible && this.state.roadTour.phase==='cancelled' && !this.safetyBrake;
    this.cancelCarAccess(); this.clearInput(); this.unlock();
    if(takingOver)this.safetyBrake=false;
    if (open) {
      this.mapOpen = false; this.immersive = false; this.mouseLookEnabled = false;
      // A visit to in-car navigation freezes the driver's current pose, speed and
      // trip. Cancelling the destination picker must not silently park its vehicle.
      if (!isVillaRoadVehicle(this.state.seated)&&this.state.seated!=='scooter') this.resetRoadVehicles();
      this.state.race.speed = 0; this.terminal?.show(this.terminalSnapshot(),section);
    } else {
      this.terminal?.hide(); this.mouseLookEnabled = !this.mapOpen && !this.terminal?.visible && !this.helpOpen && !this.shellOpen();
      this.canvas.focus({ preventScroll: true });
    }
    this.publishActions(); this.syncUseButton(); this.publishState();
  }
  private saveSensitivity(value: number) {
    const before = this.state.home.lookSensitivity;
    setVillaLookSensitivity(this.state.home, value);
    if (before !== this.state.home.lookSensitivity) this.audio.cue('setting');
    try { window.localStorage.setItem('carrick:villa:look-sensitivity', String(this.state.home.lookSensitivity)); } catch { /* Private browsing can reject storage. */ }
    this.terminalChanged();
  }

  private clearInput() {
    this.holidayControls?.clear();
    this.drivePresses.clear();
    this.keys.clear(); this.touchActions.clear(); this.safetyBrake = true; this.lastMouse = null; this.joystick = null; this.lookTouch = null;
    this.stepDistance = 0; this.rallyAudioHandbrake = false;
  }

  private unlock() {
    this.wantPointerLock = false; this.lockVersion++;
    this.skipLockRecentre = false; this.lockGrantedAt = -Infinity;
    if (document.pointerLockElement === this.canvas) { this.releasePending = true; document.exitPointerLock?.(); }
  }

  private look(dx: number, dy: number, sensitivity: number) {
    sensitivity *= this.state.home.lookSensitivity;
    if (this.state.snookerActive) {
      if (!this.state.snooker.moving) {
        this.state.snooker.aim += dx * sensitivity * .35;
        this.state.snooker.power = Math.max(.05, Math.min(1, this.state.snooker.power - dy * sensitivity * .35));
      }
      return;
    }
    if(this.passage?.looking){this.passage.pan(-dx*sensitivity,-dy*sensitivity);return;}
    this.yaw -= dx * sensitivity;
    this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
    this.pitch = Math.max(-1.14, Math.min(1.14, this.pitch - dy * sensitivity));
  }

  update(dt: number) {
    // Passive pause synchronization only; never create/resume audio in a frame.
    this.syncAudioPause();
    if(this.garageDialog?.visible&&!document.hidden&&!this.presentationPaused&&!this.shellOpen()&&Number.isFinite(dt)){
      // Only the panel actuators advance in the collection. The house,
      // vehicle physics and the lap clock remain suspended.
      this.state.garageOffset+=Math.min(.05,Math.max(0,dt));
    }
    if (this.scene?.recovering || this.objectDialogOpen()) return;
    dt = Number.isFinite(dt) ? Math.max(0, Math.min(0.05, dt)) : 0;
    this.time += dt;
    this.audioEngine = null;
    const home = this.state.home, clock = home.clock;
    const houseActive = this.houseActive(); this.feeders.setForeground(houseActive); // No lock/storage operation when the state hasn't changed.
    if (!houseActive) this.interruptHouseClock();
    else if (dt > 0) {
      if (advanceVillaHouseClock(clock, dt)) {
        home.timeOfDay = villaClockScene(clock.minute);
        if (clock.mode === 'custom') this.rememberClock(false);
      }
      this.feeders.advance(clock, this.time);
    }
    if (houseActive && !this.mapOpen && !this.terminal?.visible) {
      advanceVillaCurtains(this.state.curtains,dt);
      if(advanceCarriedTea(this.state.carriedTea,dt))this.returnCup();
    }
    advanceVillaHome(home, dt, this.groundPosition()); this.state.evening = home.darkness > .2;
    const teaPhase = this.state.tea.phase;
    advanceVillaTea(this.state.tea, dt);
    if (!this.presentationPaused && !this.mapOpen && !this.terminal?.visible && !this.helpOpen && !this.shellOpen() && !document.hidden) {
      const phase=this.state.teaRoom.phase; advanceTeaRoom(this.state.teaRoom,dt);
      if(phase==='steeping'&&this.state.teaRoom.phase==='infused') this.cueAt('tea-ready',VILLA_TEA_ROOM_ANCHORS['tea-service'],7);
    }
    if (this.state.tea.phase !== teaPhase && (this.state.tea.phase === 'ready' || this.state.tea.phase === 'empty'))
      this.cueAt(this.state.tea.phase === 'ready' ? 'tea-ready' : 'tea-set-down', { x: VILLA_TEA_BAR.x, y: 1, z: VILLA_TEA_BAR.z }, 7);
    const heldDoor = this.bathInterlock.closing;
    advanceVillaBathDoors(this.state.bathDoors, dt, { position: this.groundPosition(), height: villaBodyHeight(this.motion) + this.motion.offset }, this.bathInterlock);
    if (this.bathInterlock.closing !== heldDoor) {
      if (this.bathInterlock.closing) this.message(this.isZhLang() ? '门轨被挡住了。请往门内或门外走一步，门会自动关上。' : 'Doorway blocked. Step clear of the track; the door will finish closing.');
      else if (heldDoor && !this.state.bathDoors[heldDoor]) this.message(this.isZhLang() ? '门轨已让开，继续关门。' : 'Track clear. The door is closing.');
    }
    const wardrobeBefore = Object.fromEntries(Object.entries(this.state.wardrobes.wardrobes).map(([id, wardrobe]) => [id, wardrobe.progress]));
    const wardrobeChanged = advanceVillaWardrobes(this.state.wardrobes, dt);
    const swingDirection = Math.sign(Math.cos(this.state.outdoor.swingPhase));
    advanceVillaOutdoor(this.state.outdoor, dt, this.state.relaxSeatId === 'swing');
    if (this.state.relaxSeatId === 'swing' && swingDirection !== Math.sign(Math.cos(this.state.outdoor.swingPhase))) this.audio.cue('swing');
    if (this.shellOpen() || document.hidden) { this.cancelCarAccess(); this.clearInput(); this.mouseLookEnabled = false; this.unlock(); }
    if (this.mapOpen || this.terminal?.visible || this.helpOpen) this.cancelCarAccess();
    if (this.transition && this.time - this.transition.at >= 0.45) this.transition = null;
    // Blocked door: glide the player clear, then open on the frame it arrives.
    if (this.doorStepBack) {
      const step = this.doorStepBack, progress = Math.min(1, (this.time - step.at) / step.seconds);
      const eased = progress * progress * (3 - 2 * progress);
      const x = step.from.x + (step.to.x - step.from.x) * eased, z = step.from.z + (step.to.z - step.from.z) * eased;
      this.position = { x, y: step.from.y + (step.to.y - step.from.y) * eased, z };
      this.eyeY = this.position.y;
      const vehicle = this.doorStepBackVehicle, leaving = this.doorStepBackLeaving;
      if (progress >= 1) {
        this.doorStepBack = null;
        this.state.relaxSeatId = null; this.state.relaxSeatPosition = this.state.relaxEntryPosition = null;
        // Stand back at the doorway so the normal automatic entry continues.
        const stance = this.driverDoorStance(vehicle);
        if (stance) { this.position = { ...stance }; this.eyeY = stance.y; }
        else this.doorClearedVehicle = vehicle;
        this.accessVehicle = vehicle; this.closeCarAt = Infinity; this.setRoadDoor(vehicle, true);
        const readyAt = this.time + Math.max(.02, (1 - this.roadDoorProgress(vehicle)) * CAR_DOOR_SECONDS);
        if (leaving) this.exitCarAt = readyAt; else this.enterCarAt = readyAt;
        this.message(this.isZhLang() ? (leaving ? '位置让开了，正在开门下车…' : '位置让开了，正在开门…')
          : (leaving ? 'Clear now. Opening the door to step out…' : 'Clear now. Opening the door…'));
      }
      this.publishState();
    }
    const access = this.accessVehicle;
    if (this.time >= this.closeCarAt) { this.setRoadDoor(access, false); this.closeCarAt = Infinity; }
    if (this.time >= this.enterCarAt && this.roadDoorProgress(access) === 1) {
      this.enterCarAt = Infinity;
      if (!this.state.seated && (this.atDriverDoor(access) || this.doorClearedVehicle === access) && this.roadExitClear(access)) this.takeSeat(access);
      else { this.setRoadDoor(access, false); this.refuse(this.isZhLang() ? '上车通道被挡住了，请重新靠近驾驶位。' : 'The entry is obstructed. Approach the driver door again.'); }
    }
    if (this.time >= this.exitCarAt && this.roadDoorProgress(access) === 1) { this.exitCarAt = Infinity; this.leaveSeat(); }
    const ground = this.groundPosition(), lift = this.state.elevator;
    const obstruction = villaElevatorDoorwayObstructed(ground, lift);
    idleVillaElevator(lift, dt, !this.state.seated && villaElevatorCabinContains(ground, lift), obstruction);
    const wasRiding = lift.riding;
    advanceVillaElevator(lift, dt, obstruction);
    if (wasRiding) {
      this.position.y = lift.y; this.eyeY = this.position.y;
      if (!lift.riding) { this.clearInput(); this.message(this.isZhLang() ? '已到达，电梯门已打开。' : 'Arrived. The doors are open.'); }
    }
    this.syncElevatorAudio();
    this.scene?.updateActivities(this.time, this.state, this.groundPosition(), this.yaw);
    if (wardrobeChanged && !this.state.seated && this.scene && villaCollides(this.groundPosition(), this.scene.colliders, villaBodyHeight(this.motion))) {
      for (const [id, progress] of Object.entries(wardrobeBefore)) this.state.wardrobes.wardrobes[id].progress = progress;
      this.scene.updateActivities(this.time, this.state, this.groundPosition(), this.yaw);
    }
    const holiday=this.state.holiday;
    if(holiday&&houseActive&&!this.mapOpen&&!this.terminal?.visible&&!this.audioFocusLost){
      const dir=(a:string,b:string)=>Number(this.keys.has(a)||this.keys.has(b));
      const active=!!holiday.focus;
      advanceHoliday(holiday,dt,{
        side:active?this.holidayControls.side||dir('d','arrowright')-dir('a','arrowleft'):0,
        forward:active?this.holidayControls.forward||dir('w','arrowup')-dir('s','arrowdown'):0,
        rain:home.rain>.34
      },this.state.grillLids);
      this.holidaySound();
    }
    const enabled = !holiday?.focus && !this.mapOpen && !this.terminal?.visible && !this.helpOpen && !this.shellOpen() && !document.hidden && !this.unavailable && !this.transition
      && this.enterCarAt === Infinity && this.exitCarAt === Infinity;
    if(enabled&&this.passage?.looking)this.passage.pan((Number(this.keys.has('arrowleft'))-Number(this.keys.has('arrowright')))*dt,0);
    else if (enabled && !this.drivingSeat() && !this.state.snookerActive) this.yaw += (Number(this.keys.has('arrowleft')) - Number(this.keys.has('arrowright'))) * dt * 1.5;
    let { forward, side, bothPedals } = enabled ? this.axes(true) : { forward: 0, side: 0, bothPedals: false };
    const held = (id: string) => [...this.touchActions.values()].includes(id);
    if (enabled && (Math.abs(forward) > .01 || bothPedals)) this.safetyBrake = false;
    const brake = !enabled || this.safetyBrake;
    const handbrake = enabled && (this.keys.has(' ') || held('brake') || this.drivePresses.has(' '));
    if (dt > 0 || !enabled) this.drivePresses.clear();
    const foreground=enabled && this.running && !this.presentationPaused && !this.audioFocusLost;
    const visit=this.state.jetVisit,grandVisit=this.state.grandJetVisit;
    if(foreground && visit.phase==='outside' && visit.door>0)visit.advance(dt);
    const suite=grandVisit.suite,sys=suite.systems;
    if(foreground){
      const jet=this.state.grandJet,atStand=jet.phase==='parked';
      sys.tick(jet,dt,grandVisit.door);
      if(atStand&&grandVisit.suite.crew)sys.groundPower=true;
      const before=suite.elapsed,preparing=suite.service?.phase==='preparing';
      suite.tick(dt,jet.y-jet.groundY,jet.phase);
      if(preparing&&suite.service?.phase==='served'){
        this.lookAtTray();this.audio.cue('tea-brew');
        this.message(this.isZhLang()?'餐点已送到。':'Your tray is ready.');
      }
      if(this.state.seated==='grand-jet-cabin'&&suite.powered&&suite.volume&&
        (suite.media===1||suite.bedTV)&&Math.floor(before*2)!==Math.floor(suite.elapsed*2))
        this.audio.cabinNote(Math.floor(suite.elapsed*2),suite.volume);
    }
    if(foreground && grandVisit.phase==='outside' && grandVisit.door>0)grandVisit.advance(dt);
    if(this.state.seated==='jet-cabin'){
      if(foreground)this.advanceJetVisit(dt,forward,side);
    } else if(this.state.seated==='grand-jet-cabin'){
      if(foreground){
        this.advanceGrandJetVisit(dt,forward,side);
        this.journal?.update(this.state.grandJet,dt,clock.minute,home.darkness>.5,suite.crew);
      }
    } else if (isVillaPilotSeat(this.state.seated)) {
      const flight=this.pilotFlight(),jet=this.state.seated==='jet',grand=this.state.seated==='grand-jet';
      const occupant=jet?visit:grandVisit;
      // Only the selected aircraft receives pilot inputs.
      // The parked neighbour, the map and an unattended terminal cannot move it.
      if(foreground){
        if(jet||grand)occupant.advance(dt);
        const throttleUp=this.keys.has('arrowup')||this.keys.has('+')||this.keys.has('=')||held('flight-power-up');
        const throttleDown=this.keys.has('arrowdown')||this.keys.has('-')||held('flight-power-down');
        if(((!jet&&!grand)||occupant.readyToFly)&&(!grand||sys.dispatch||flight.phase!=='parked')){
          if((jet||grand) && flight.autopilot && (Math.abs(forward)>.08||Math.abs(side)>.08||throttleUp||throttleDown||handbrake)){
            toggleVillaFlightAutopilot(flight);this.audio.cue('park-cancel');this.message(this.isZhLang()?'已接管，由你手飞。':'You have the flight controls.');}
          const wasParked=flight.phase==='parked',wasClimbing=flight.phase==='takeoff';
          const input=villaFlightControls(forward,side,throttleUp,throttleDown,handbrake);
          advanceVillaFlight(flight,input,dt);
          if(grand&&wasClimbing&&flight.autopilot&&(flight.phase as string)==='scenic')
            this.message(this.isZhLang()?'进入观景巡航。可离座，机组会接手返场。':'Scenic pass. Stand to hand over to the crew.',4);
          if(this.quickTaxi){
            for(let k=1;k<4&&this.canQuickTaxi();k++)advanceVillaFlight(flight,input,dt);
            if(!this.canQuickTaxi())this.quickTaxi=false;
          }
          if(grand)this.journal?.update(flight,dt,clock.minute,home.darkness>.5,false);
          if(grand&&!wasParked&&flight.phase==='parked')sys.groundPower=true;
          const power=(jet||grand) ? flight.engineSpool : flight.throttle;
          if(flight.speed>.15 || power>.015)this.audioEngine={kind:(jet||grand)?'jet':'plane',speed:flight.speed,throttle:power,maxSpeed:jet?VILLA_EXECUTIVE_MAX_SPEED:grand?VILLA_GRAND_JET_MAX_SPEED:36};
        }
      }
      this.position={x:flight.x,y:flight.y,z:flight.z};this.eyeY=flight.y;
    } else if (isVillaRoadVehicle(this.state.seated)) {
      const id = this.state.seated, car = this.roadState(id), oldYaw = car.yaw;
      const park=this.state.park[id], tour=this.state.roadTour, liveInput=enabled && !this.presentationPaused && !this.audioFocusLost;
      const manual=liveInput && (Math.abs(forward)>.08 || Math.abs(side)>.08 || handbrake || bothPedals);
      const beforeDrive = {...car};
      let input:VillaDrivingInput={throttle:0,steer:0,brake:true};
      if (tour.active && (tour.vehicle!==id || !this.roadCabinSettled(id))) cancelVillaRoadTour(tour);
      if (tour.active && manual) this.takeRoadControl(); // Keep the pressed input: it drives on THIS physics step.
      else if(!tour.active && tour.vehicle===id && (tour.phase==='arrived'||tour.phase==='failed') && manual) this.state.roadTour=createVillaRoadTour();
      if (tour.active) {
        if(liveInput){
          advanceVillaRoadTour(tour,car,dt,this.roadObstacles(id));input=tour.input;
          if(!tour.active){
            const zh=this.isZhLang();
            if(tour.phase==='arrived'){
              rememberParking(this.state,id);
              this.audio.cue('park-arrive');const at=tour.destination==='airport'?(zh?'私人停机坪':'the private apron'):tour.destination==='garage'?(zh?'自己的车位':'your garage bay'):(zh?'庄园观景终点':'the end of the estate drive');
              this.message(zh?`已到达${at}，车辆已停稳。`:`Arrived at ${at}. The car is stopped.`);
            }else this.refuse(zh?'路况不适合继续自动驾驶，车辆已停稳，请接管。':'The trip could not continue safely. The car is stopped; please take over.');
          }
        }
      } else if (!this.terminal?.visible && !this.mapOpen && !this.shellOpen() && !this.helpOpen && !this.presentationPaused && !this.audioFocusLost && !document.hidden) {
        if(park.active && manual){park.active=false;this.audio.cue('park-cancel');this.message(this.isZhLang()?'已接管驾驶，自动泊车取消。':'You took over, so auto-park is cancelled.');}
        const control=park.active?advanceVillaPark(id,car,car.speed,this.roadLimits(id),park,dt):null;
        if(control && park.failed){park.active=false;this.messageFailedPark(id,park.failed);}
        else if(control?.arrived){rememberParking(this.state,id);this.audio.cue('park-arrive');this.message(this.isZhLang()?'已自动泊入车库。':'Parked itself back in the garage.');}
        const interlock=this.roadDoorOpen(id)||this.roadDoorProgress(id)>0||this.exitCarAt!==Infinity||this.panelTravelLocked(id);
        // Taking over a trip clears the safety brake on this same frame.
        input=control && park.active ? control.input : {throttle:interlock?0:forward,steer:side,brake:!enabled||this.safetyBrake||interlock,bothPedals,
          handbrake:handbrake || (this.state.roadTour.phase==='arrived' && !manual)};
        this.roadSpec(id).advance(car,input,dt,this.roadObstacles(id));
        if(liveInput&&!control&&!park.active)this.timeCircuit(id,beforeDrive,car,dt);
      }
      const ride=this.state.ride?.[id],panels=this.state.roadPanels?.[id];
      if (liveInput) {
        this.driveFeedback(id,beforeDrive,car);
        if(ride)advanceRide(ride,id,beforeDrive,car,input.throttle,dt);
      }
      this.audioEngine=liveInput?{kind:id,speed:car.speed,throttle:car.braking?0:input.throttle,maxSpeed:this.roadLimits(id).maxSpeed,handbrake:car.handbrake,
        ...(panels&&ride?{slip:ride.slip,openCabin:roadExposure(id,panels,this.scene?.roadPanelProgress?.(id))}:{})}:null;
      this.yaw += car.yaw - oldYaw;
      this.position = { ...this.roadAnchors(id).seat }; this.eyeY = this.position.y;
    } else if (this.state.seated === 'scooter') {
      const scooter = this.state.scooter, oldYaw = scooter.yaw, beforeDrive = { ...scooter };
      if (!this.terminal?.visible&&!this.mapOpen&&!this.shellOpen()&&!this.helpOpen&&!this.presentationPaused&&!this.audioFocusLost&&!document.hidden) {
        advanceVillaScooter(scooter, { throttle: forward, steer: side, brake, handbrake, bothPedals }, dt, this.scene?.scooterObstacles ?? []);
        if(enabled)this.timeCircuit('scooter',beforeDrive,scooter,dt);
      }
      if (enabled) this.driveFeedback('scooter', beforeDrive, scooter);
      this.audioEngine = enabled ? { kind: 'scooter', speed: scooter.speed, throttle: scooter.braking ? 0 : forward, maxSpeed: VILLA_SCOOTER_LIMITS.maxSpeed, handbrake: scooter.handbrake } : null;
      this.yaw += scooter.yaw - oldYaw; this.position = { ...villaScooterAnchors(scooter).seat }; this.eyeY = this.position.y;
    } else if (this.state.seated === 'racing' && enabled && this.state.screenSource === 'pc') {
      const race = this.state.race, beforeRace = { collisions: race.crashes, handbrake: this.rallyAudioHandbrake }, checkpoint = race.checkpoint, laps = race.laps;
      advanceVillaRace(race, { throttle: bothPedals ? -1 : forward, steer: side, brake: brake || handbrake }, dt);
      this.driveFeedback('rally', beforeRace, { speed: race.speed, collisions: race.crashes, handbrake });
      this.rallyAudioHandbrake = handbrake;
      if (race.laps > laps) this.audio.cue('rally-finish');
      else if (race.checkpoint > checkpoint) this.audio.cue('rally-split');
      this.audioEngine = { kind: 'rally', speed: race.speed, throttle: Math.max(0, forward), maxSpeed: VILLA_RACE_MAX_SPEED, handbrake };
    } else if (this.state.snookerActive) {
      if (enabled && !this.state.snooker.moving) {
        this.state.snooker.aim += (side * .6 + (Number(held('aim-right')) - Number(held('aim-left'))) * .25) * dt;
        this.state.snooker.power = Math.max(.05, Math.min(1, this.state.snooker.power + (forward + Number(held('power-up')) - Number(held('power-down'))) * dt * .4));
      }
    } else if (this.state.seated && this.state.relaxSeatId === 'swing') {
      this.position = { ...villaSwingSeat(this.state.outdoor).seat }; this.eyeY = this.position.y;
    } else if (!this.state.seated && !lift.riding) {
      const base = this.groundPosition(), airborne = this.motion.offset > .001 || this.motion.velocity !== 0;
      advanceVillaMotion(this.motion, dt, height => this.canFit(height, base));
      const landed = airborne && this.motion.offset === 0 && this.motion.velocity === 0;
      if (landed) { this.audio.cue('land'); this.stepDistance = 0; }
      if (enabled) {
        const magnitude = Math.hypot(forward, side);
        if (magnitude > 1) { forward /= magnitude; side /= magnitude; }
        const speed = (this.keys.has('shift') && !this.motion.crouched ? VILLA_RUN_SPEED : VILLA_WALK_SPEED) * (1 - this.motion.stance * .52);
        const dx = (-Math.sin(this.yaw) * forward + Math.cos(this.yaw) * side) * speed * dt;
        const dz = (-Math.cos(this.yaw) * forward - Math.sin(this.yaw) * side) * speed * dt;
        const height = villaBodyHeight(this.motion) + this.motion.offset;
        const next = this.scene && (dx || dz) ? moveVillaPlayer(base, dx, dz, this.scene.colliders,
          (x, z, y) => this.supportAt(x, z, y, height), height) : base;
        this.position = { ...next, y: next.y + this.motion.offset };
        const running = this.keys.has('shift') && !this.motion.crouched;
        const travelled = Math.hypot(next.x - base.x, next.z - base.z);
        if (!airborne && this.motion.offset === 0 && !this.motion.velocity && travelled > .0001 && (dx || dz)) {
          this.stepDistance += travelled;
          if (this.stepDistance > (running ? 1.15 : .82)) { this.stepDistance = 0; this.audio.footstep(running); }
        } else this.stepDistance = 0;
      } else this.position.y = base.y + this.motion.offset;
      if (this.motion.offset > 0 || this.motion.velocity) this.eyeY = this.position.y;
      else this.eyeY += (this.position.y - this.eyeY) * Math.min(1, dt * 18);
      this.visited.add(villaRoomAt(this.groundPosition()).id);
    }
    if(enabled && !this.presentationPaused && !this.audioFocusLost && this.state.badminton.phase!=='idle') {
      const b=this.state.badminton,seq=b.sequence;advanceVillaBadminton(b,dt,this.position,this.yaw);
      if(b.sequence!==seq && (b.event==='return'||b.event==='feed'))this.audio.cue('shuttle-strike');
    }
    // Cars the player is not sitting in still drive themselves home.
    for (const id of VILLA_ROAD_VEHICLES) {
      if (this.state.seated === id) continue;
      const run = this.state.park[id];
      const ride=this.state.ride?.[id];
      if (!run.active) {if(ride&&houseActive)settleRide(ride,id,dt);continue;}
      const state = this.roadState(id);
      if(this.panelTravelLocked(id)){run.active=false;this.stopVehicle(state);continue;}
      const auto = advanceVillaPark(id, state, state.speed, this.roadLimits(id), run, dt);
      if (run.failed) { run.active = false; this.messageFailedPark(id, run.failed); continue; }
      if (auto.arrived) { rememberParking(this.state,id); this.audio.cue('park-arrive'); this.message(this.isZhLang() ? '车辆已自动泊入车库。' : 'The car parked itself back in the garage.'); continue; }
      const collisions = state.collisions,before={speed:state.speed,yaw:state.yaw};
      this.roadSpec(id).advance(state, auto.input, dt, this.roadObstacles(id));
      if(ride)advanceRide(ride,id,before,state,auto.input.throttle,dt);
      if (state.collisions > collisions) this.cueAt('collision', this.roadAnchors(id).seat, 9);
    }
    const pots = this.state.snooker.balls.filter(ball => ball.potted).length, foul = this.state.snooker.foul;
    advanceVillaSnooker(this.state.snooker, dt);
    if (this.state.snooker.balls.filter(ball => ball.potted).length > pots) this.cueAt('snooker-pot', { ...VILLA_SNOOKER.center, y: .85 }, 7);
    if (this.state.snooker.foul && this.state.snooker.foul !== foul) this.cueAt('reject', { ...VILLA_SNOOKER.center, y: .85 }, 7);
    this.scene?.updateActivities(this.time, this.state, this.groundPosition(), this.yaw);
    // Current vehicle footprints and swept pet bounds keep all encounters peaceful.
    if (houseActive) advanceVillaPets(this.state.pets, dt, this.scene?.petObstacles ?? this.scene?.colliders ?? [],
      enabled && !this.state.seated && !lift.riding ? this.groundPosition() : undefined,
      { raining: home.weather === 'rain' || home.rain > .18 }, clock, this.feeders,
      {yaw:this.yaw,fireplace:this.state.fireplace,sofa:this.state.relaxSeatId==='sofa-living'?this.state.relaxSeatPosition:null,
        driving:isVillaRoadVehicle(this.state.seated)||this.state.seated==='scooter'});
    this.scene?.updatePets(this.time, this.state.pets);
    this.promptAlpha += ((this.hotspot() && !this.state.seated && !this.state.snookerActive ? 1 : 0) - this.promptAlpha) * Math.min(1, dt * 10);
    const view = this.view(), earY = view.y + (view.eyeHeight ?? EYE_HEIGHT);
    this.audio.update({
      listener:{x:view.x,y:earY,z:view.z},curtainShade:this.state.home.curtainShade,
      roomId: this.location().id,
      poolDistance: this.audioDistance({ x: (POOL.minX + POOL.maxX) / 2, y: 0, z: (POOL.minZ + POOL.maxZ) / 2 }),
      fireDistance: this.audioDistance({ x: -10, y: .6, z: .95 }),
      fireplace: this.state.fireplace,
      streamDistance: Math.hypot(villaStreamDistance(view.x, view.z), earY - VILLA_STREAM.waterY),
      faucetOn: this.state.faucetOn, faucetDistance: this.audioDistance(VILLA_FAUCET.outlet),
      elevator: { moving: lift.phase === 'moving', distance: this.audioDistance({ x: VILLA_ELEVATOR.centerX, y: lift.y + 1.2, z: VILLA_ELEVATOR.centerZ }) },
      rain: this.state.home.rain,
      engine: this.audioEngine,
    });
    this.publishState();
  }

  private groundPosition(): VillaPosition { return { ...this.position, y: this.position.y - this.motion.offset }; }
  private supportAt(x: number, z: number, y: number, height: number): number | null {
    if(this.state.grandJetVisit?.suite.systems.blocksWalk(x,z))return null;
    return villaElevatorShaftContains(x, z) ? villaElevatorSupportAt(this.state.elevator, x, z, y) : villaSupportAt(x, z, y, height);
  }
  private canFit(height: number, base = this.groundPosition()): boolean {
    return this.supportAt(base.x, base.z, base.y, height) != null && !!this.scene && !villaCollides(base, this.scene.colliders, height);
  }
  private manualVehicle() {
    const seat = this.state.seated;
    return seat === 'scooter' ? this.state.scooter : isVillaRoadVehicle(seat) ? this.roadState(seat) : null;
  }

  private pressDrivingKey(key: string) {
    const vehicle = this.manualVehicle();
    if (!vehicle && this.state.seated !== 'racing') return;
    const speed = vehicle?.speed ?? this.state.race.speed;
    if (key === ' ' || key === 'd' || key === 'a' || key === 'arrowright' || key === 'arrowleft'
        || (speed > 0 && (key === 's' || key === 'arrowdown'))
        || (speed < 0 && (key === 'w' || key === 'arrowup'))) this.drivePresses.add(key);
  }

  /** A very quick release and re-press at rest also counts. A second key
   * or thumb still holding the brake must keep the direction interlock. */
  private releaseDrivingPedal() {
    const v = this.manualVehicle();
    if (!v?.stoppingPedal || v.speed !== 0) return;
    const { forward, bothPedals } = this.axes();
    if (!bothPedals && Math.sign(forward) !== v.stoppingPedal) v.stoppingPedal = 0;
  }

  private axes(includePresses = false) {
    const flight=isVillaPilotSeat(this.state.seated);
    if (this.drivingSeat() && !flight) {
      const stick = this.joystick;
      const radius = stick ? 56 * this.uiScale() : 1;
      const keys = includePresses && this.drivePresses.size ? new Set([...this.keys, ...this.drivePresses]) : this.keys;
      return villaDriverAxes(keys, stick ? (stick.point.x - stick.origin.x) / radius : 0,
        stick ? (stick.origin.y - stick.point.y) / radius : 0);
    }
    let forward = Number(this.keys.has('w') || (!flight && this.keys.has('arrowup'))) - Number(this.keys.has('s') || (!flight && this.keys.has('arrowdown')));
    let side = Number(this.keys.has('d')) - Number(this.keys.has('a'));
    if (this.drivingSeat() || this.state.snookerActive) side += Number(this.keys.has('arrowright')) - Number(this.keys.has('arrowleft'));
    if (this.joystick) {
      const radius = 56 * this.uiScale();
      side += (this.joystick.point.x - this.joystick.origin.x) / radius;
      forward -= (this.joystick.point.y - this.joystick.origin.y) / radius;
    }
    return { forward: Math.max(-1, Math.min(1, forward)), side: Math.max(-1, Math.min(1, side)), bothPedals: false };
  }
  private hotspot(): VillaUseTarget | null {
    if(this.state.holiday?.focus)return null;
    const p = this.groundPosition();
    // In the lift cabin, the crosshair picks the operating panel's button: the
    // buttons are centimetres apart, so proximity alone could never tell them apart.
    const aimed = this.elevatorAimButton();
    if (aimed) return { id: aimed.id, x: aimed.x, y: aimed.y, z: aimed.z, radius: .5, name: aimed.name, zh: aimed.zh };
    if (this.state.outdoor.camping.carried) return { id: 'camping-chair', x: p.x - Math.sin(this.yaw) * 1.25, y: p.y, z: p.z - Math.cos(this.yaw) * 1.25,
      name: 'Place the camping chair', zh: '放下露营椅', radius: 2 };
    if(this.state.seated==='jet-cabin'||this.state.seated==='jet'||this.state.seated==='grand-jet-cabin'||this.state.seated==='grand-jet')return null;
    if(!this.state.seated && this.state.jet && Math.abs(p.x-this.state.jet.x)<15 && Math.abs(p.z-this.state.jet.z)<15 && villaFlightCanBoard(this.state.jet,p))return {id:'executive-jet',...villaFlightBoardPoint(this.state.jet),radius:1.7,name:'Board the Skylark executive jet',zh:'登上云雀公务机'};
    if(!this.state.seated && this.state.grandJet && !this.state.grandJetVisit.suite.systems.towing && Math.abs(p.x-this.state.grandJet.x)<18 && Math.abs(p.z-this.state.grandJet.z)<18 && villaFlightCanBoard(this.state.grandJet,p))return {id:'grand-jet',...villaFlightBoardPoint(this.state.grandJet),radius:1.7,name:'Board the G700 grand jet',zh:'登上湾流 G700 公务机'};
    if (!this.state.seated && villaFlightCanBoard(this.state.flight,p)) return {id:'private-plane',...villaFlightBoardPoint(this.state.flight),radius:1.7,name:'Board private plane',zh:'登上私人飞机'};
    const scooter = villaScooterAnchors(this.state.scooter);
    const approach = scooter.exits.reduce((a, b) => Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? a : b);
    // Driver-side gating uses each profile's own door-hinge line, never a
    // hardcoded offset that can drift away from the real hinge.
    const roadDoor = (id: VillaRoadVehicle) => ({ door: this.roadAnchors(id).door, driverSide: VILLA_ROAD_SPECS[id].driverSide(this.roadState(id), p) });
    let fixture = nearestVillaHotspot(p, roadDoor('car'), approach, roadDoor('pickup'), roadDoor('suv'));
    const swing = villaSwingSeat(this.state.outdoor), camping = villaCampingSeat(this.state.outdoor);
    const extras: VillaHotspot[] = [
      ...SPORTS.flatMap(id=>{
        const {door,driverSide}=roadDoor(id),spec=this.roadSpec(id);
        return driverSide?[{id,...door,radius:2.1,name:'Drive '+spec.name,zh:'驾驶 '+spec.zh}]:[];
      }),
      { id: 'swing', ...swing.seat, radius: 1.85, name: 'Sit on the swing', zh: '坐上秋千' },
      { id: 'camping-chair', ...camping.seat, radius: 1.65, name: 'Sit · Q pick up chair', zh: '坐下 · Q 搬起露营椅' },
      ...VILLA_WARDROBES.map(wardrobe => ({ id: wardrobe.id, ...wardrobe.approach,
        x: Math.max(wardrobe.x - wardrobe.width / 2 + .2, Math.min(wardrobe.x + wardrobe.width / 2 - .2, p.x)), radius: 1.35,
        name: villaOpenableLabel(wardrobe.id, !!this.state.wardrobes.wardrobes[wardrobe.id]?.open, false)!,
        zh: villaOpenableLabel(wardrobe.id, !!this.state.wardrobes.wardrobes[wardrobe.id]?.open, true)! })),
    ];
    for (const candidate of extras) {
      const distance = Math.hypot(candidate.x - p.x, candidate.z - p.z);
      if (Math.abs(candidate.y - p.y) < .4 && distance < (candidate.radius ?? 1.5)
        && !villaWallOccludes(p, candidate)
        && (!fixture || distance < Math.hypot(fixture.x - p.x, fixture.z - p.z))) fixture = candidate;
    }
    // Operate the hopper from its service side (+Z). The animals approach the
    // dishes from −Z, where the original hand-feeding interaction keeps priority.
    if (Math.abs(p.y)<.35 && p.z>21.4 && p.z<23.3) {
      let best=fixture?Math.min(1.18,Math.hypot(p.x-fixture.x,p.z-fixture.z)):1.18, feeder:VillaUseTarget|null=null;
      for(const s of VILLA_PET_FEEDER_SITES){const x=s.bowl.x,z=s.bowl.z+s.binZ+s.binRadius,range=Math.hypot(p.x-x,p.z-z);
        if(p.z<z||range>=best)continue;
        best=range;feeder={id:'pet-feeders',x,y:0,z,radius:1.18,name:'Check feeding stations',zh:'查看自动喂食器',anchor:{x,y:s.binBottom+s.binHeight,z}};
      }
      if (feeder) {
        // The dog feeder and the swing face opposite sides of the same
        // path. A nearer hopper behind the player must not steal the seat.
        if (fixture?.id === 'swing') {
          const ahead = (q: { x: number; z: number }) =>
            (p.x - q.x) * Math.sin(this.yaw) + (p.z - q.z) * Math.cos(this.yaw);
          if (ahead(fixture) > .5 * Math.hypot(p.x - fixture.x, p.z - fixture.z) && ahead(feeder) <= 0) return fixture;
        }
        return feeder;
      }
    }
    const pet = nearestVillaPet(this.state.pets, p, this.scene?.colliders ?? [], {yaw:this.yaw, pitch:this.pitch});
    if (pet && (!fixture || !pet.companion || pet.companion.phase==='free') && (!fixture || Math.hypot(pet.x - p.x, pet.z - p.z) < Math.hypot(fixture.x - p.x, fixture.z - p.z))) {
      const { zh, en: name } = villaPetLabel(pet);
      return { id: `pet-${pet.id}`, x: pet.x, y: 0, z: pet.z, radius: 2.2,
        zh: pet.routine==='asleep' ? `轻唤${zh}` : pet.cooldown > 0 ? `${zh}吃饱啦` : `投喂${zh}`,
        name: pet.routine==='asleep' ? `Gently wake ${name.toLowerCase()}` : pet.cooldown > 0 ? `${name} is full` : `Feed ${name.toLowerCase()}` };
    }
    if(fixture?.id==='tea-service'||fixture?.id==='tea-cabinet')return {...fixture,...teaRoomPrompt(this.state.teaRoom,fixture.id)};
    const door = resolveBathDoorUse(p, this.state.bathDoors, fixture, this.yaw, this.pitch, villaEyeHeight(this.motion));
    if (door !== fixture) {
      const held = this.bathInterlock.closing;
      if (door && held && !this.state.bathDoors[held] && door.id === `bath-door-${held}`) return { ...door,
        zh: `让开门轨会自动关门 · ${door.zh}`, name: `Step clear to finish closing · ${door.name}` };
      return door;
    }
    if (fixture?.id === 'faucet') return { ...fixture, zh: this.state.faucetOn ? '关闭水龙头' : '打开水龙头', name: this.state.faucetOn ? 'Turn tap off' : 'Turn tap on' };
    if (fixture?.id === 'tea-bar') {
      if (this.state.tea.carried) return {...fixture,zh:'放回茶杯',name:'Return the cup'};
      const phase = this.state.tea.phase;
      return { ...fixture, zh: phase === 'empty' ? '冲一杯茶' : phase === 'brewing' ? '茶正在泡着' : phase === 'ready' ? '喝这杯茶' : '慢慢喝茶',
        name: phase === 'empty' ? 'Brew a cup of tea' : phase === 'brewing' ? 'Tea is brewing' : phase === 'ready' ? 'Drink the tea' : 'Enjoying the tea' };
    }
    if(!fixture&&!this.state.seated&&this.state.holiday&&this.state.badminton?.phase==='idle'&&!this.state.snookerActive){
      const spot=holidayTarget(p);
      if(spot&&spot.kind!=='grill'){
        const [zh,name]=holidayLabels[spot.kind];
        return {id:'holiday',x:spot.x,y:spot.y,z:spot.z,radius:2.4,zh,name,
          anchor:{x:spot.x-Math.sin(spot.yaw)*1.65,y:spot.y+.7,z:spot.z-Math.cos(spot.yaw)*1.65}};
      }
    }
    return fixture;
  }

  /** Read-only DOM telemetry is useful for accessibility and browser regression tests. */
  private publishState() {
    const data = this.canvas.dataset, pub = this.telemetry;
    const outing=this.state.holiday;
    pub.set(data,'villaOuting',outing?.focus?.kind??'');
    pub.set(data,'villaHolidayPhase',!outing?.focus?'':outing.buggy.active?'cart':outing.focus.kind==='golf'?outing.golf.phase:outing.book.garden.active?'garden':outing.leisure.phase);
    const px = +this.position.x.toFixed(3), py = +this.position.y.toFixed(3), pz = +this.position.z.toFixed(3);
    pub.setJson(data, 'villaPosition', `${px},${py},${pz}`, () => ({ x: px, y: py, z: pz }));
    const inRoadCab=isVillaRoadVehicle(this.state.seated);
    pub.set(data, 'villaFloor', isVillaPilotSeat(this.state.seated)?'air':this.state.seated==='jet-cabin'||this.state.seated==='grand-jet-cabin'?'cabin':inRoadCab?'road':String(villaFloor(this.position.y) + 1));
    pub.set(data, 'villaRoom', this.location().id);
    pub.set(data, 'villaRenderer', this.scene?.recovering ? 'recovering' : this.unavailable ? 'unavailable' : 'webgl');
    pub.set(data, 'villaMap', String(this.mapOpen));
    pub.set(data, 'villaMapFloor', String(this.mapFloor + 1));
    const ly = +this.yaw.toFixed(3), lp = +this.pitch.toFixed(3);
    pub.setJson(data, 'villaLook', `${ly},${lp}`, () => ({ yaw: ly, pitch: lp }));
    pub.set(data, 'villaVersion', VILLA_VERSION);
    pub.set(data, 'villaTime', this.state.home.timeOfDay);
    const clock=this.state.home.clock;
    pub.setJson(data,'villaClock',`${clock.mode}/${clock.dayKey}/${clock.minute}/${clock.discontinuity}`,()=>({mode:clock.mode,dayKey:clock.dayKey,minute:clock.minute,discontinuity:clock.discontinuity}));
    pub.setJson(data,'villaFeeders',`${clock.dayKey}/${clock.minute}/${this.feeders.revision}`,()=>this.feeders.snapshot(clock));
    pub.set(data, 'villaWeather', this.state.home.weather);
    const dk = +this.state.home.darkness.toFixed(3), rn = +this.state.home.rain.toFixed(3);
    pub.setJson(data, 'villaAtmosphere', `${dk},${rn}`, () => ({ darkness: dk, rain: rn }));
    pub.set(data, 'villaTerminal', String(!!this.terminal?.visible));
    const lightsSig = Object.entries(this.state.home.roomLights).map(([k, v]) => `${k}:${v ? 1 : 0}`).join('|');
    pub.setJson(data, 'villaLights', lightsSig, () => this.state.home.roomLights);
    pub.set(data, 'villaLookSensitivity', String(this.state.home.lookSensitivity));
    const wardSig = Object.entries(this.state.wardrobes.wardrobes).map(([k, w]) => `${k}:${w.open ? 1 : 0}:${w.progress}`).join('|');
    pub.setJson(data, 'villaWardrobes', wardSig, () => this.state.wardrobes.wardrobes);
    const bd = this.state.bathDoors;
    pub.setJson(data, 'villaBathDoors', `${bd.west},${bd.east},${bd.progressW},${bd.progressE}`, () => bd);
    const gl = this.state.grillLids;
    pub.setJson(data, 'villaGrills', `${gl[0]},${gl[1]},${gl[2]}`, () => gl);
    pub.set(data, 'villaSoundEnabled', this.audio.enabled ? 'on' : 'off');
    const camp = this.state.outdoor.camping, sw = +this.state.outdoor.swingAngle.toFixed(3);
    pub.setJson(data, 'villaOutdoor', `${camp.x},${camp.y},${camp.z},${camp.yaw},${camp.carried},${sw}`, () => ({ camping: camp, swingAngle: sw }));
    pub.set(data, 'villaFireplace', String(this.state.fireplace));
    pub.set(data, 'villaGaming', String(this.state.gaming));
    pub.set(data, 'villaFed', String(this.time < this.state.fedUntil));
    pub.set(data, 'villaFaucet', this.state.faucetOn ? 'on' : 'off');
    const tray=this.state.teaRoom, court=this.state.badminton, flight=this.state.flight;
    pub.set(data,'villaCarriedTea',this.state.carriedTea.source??'');
    pub.set(data,'villaCupsLeft',String(this.state.carriedTea.cupsLeft));
    pub.set(data,'villaReading',String(this.reading.visible));
    pub.set(data,'villaDecorSite',this.state.decor.edit?.site??'');
    pub.set(data,'villaCollectionSize',String(this.state.decor.items.length));
    pub.setJson(data,'villaCurtains',Object.values(this.state.curtains.closed).join(),()=>this.state.curtains.closed);
    pub.set(data,'villaDog',this.state.pets.pets.find(p=>p.kind==='dog')?.companion?.phase??'free');
    pub.set(data,'villaCat',this.state.pets.pets.find(p=>p.kind==='cat')?.companion?.phase??'free');
    pub.set(data,'villaTeaCabinet',String(!!this.teaDialog?.visible));
    pub.set(data,'villaLibraryOpen',String(!!this.libraryDialog?.visible));
    pub.setJson(data,'villaTeaRoom',`${tray.phase}:${tray.leaf}:${tray.gongfu}:${tray.largePot}:${tray.secondRound}`,()=>({
      phase:tray.phase,leaf:tray.leaf,gongfu:tray.gongfu,largePot:tray.largePot,secondRound:tray.secondRound,
    }));
    pub.set(data,'villaTeaCaddy',tray.leaf??'empty');
    pub.setJson(data,'villaBadminton',`${court.phase}:${court.rally}:${court.best}:${court.misses}`,()=>({phase:court.phase,rally:court.rally,best:court.best,misses:court.misses}));
    pub.setJson(data,'villaFlight',`${flight.phase}:${flight.autopilot}:${flight.x.toFixed(2)}:${flight.y.toFixed(2)}:${flight.z.toFixed(2)}:${flight.heading.toFixed(3)}:${flight.throttle.toFixed(2)}:${flight.speed.toFixed(2)}`,()=>villaFlightTelemetry(flight));
    const jet=this.state.jet,guest=this.state.jetVisit,stage=guest.phase,door=Math.round(guest.door*100);
    // The legacy flight channel remains the Willow. The jet reports its own identity,
    // owner and pose; no future SPA instance can inherit its pilot or open stairs.
    pub.setJson(data,'villaJet',`${stage}/${door}/${jet.phase}/${jet.autopilot}/${jet.x.toFixed(2)}/${jet.y.toFixed(2)}/${jet.z.toFixed(2)}/${jet.speed.toFixed(2)}/${jet.heading.toFixed(3)}/${jet.throttle.toFixed(2)}/${jet.gearExtension.toFixed(2)}/${jet.engineSpool.toFixed(2)}`,
      ()=>({...villaFlightTelemetry(jet),visit:stage,door:door/100,gear:jet.gearExtension,spool:jet.engineSpool,ready:guest.readyToFly}));
    const grand=this.state.grandJet,grandGuest=this.state.grandJetVisit,grandStage=grandGuest.phase,grandDoor=Math.round(grandGuest.door*100);
    // The Grand Jet reports its own identity, owner and pose on its own channel,
    // so no future SPA instance can inherit its pilot or its open stairs.
    const legKey=[grand.tour,grand.leg,this.passage?.window,this.passage?.walking,g700Zone(grandGuest.eye.z)].join('/');
    pub.setJson(data,'villaGrandJet',legKey+'/'+grandGuest.suite.revision+'/'+`${grandStage}/${grandDoor}/${grand.phase}/${grand.autopilot}/${grand.x.toFixed(2)}/${grand.y.toFixed(2)}/${grand.z.toFixed(2)}/${grand.speed.toFixed(2)}/${grand.heading.toFixed(3)}/${grand.throttle.toFixed(2)}/${grand.gearExtension.toFixed(2)}/${grand.engineSpool.toFixed(2)}`,
      ()=>({...villaFlightTelemetry(grand),tour:getGrandTour(grand).id,window:this.passage?.window??-1,walking:this.passage?.walking??'',
        zone:g700Zone(grandGuest.eye.z),visit:grandStage,door:grandDoor/100,gear:grand.gearExtension,spool:grand.engineSpool,ready:grandGuest.readyToFly,suite:grandGuest.suite.status}));
    const tour=this.state.roadTour, metres=Math.max(0,Math.round(tour.remaining));
    pub.setJson(data,'villaRoadTour',`${tour.vehicle}/${tour.phase}/${tour.destination}/${tour.waitingFor}/${tour.failed}/${metres}`,
      ()=>({vehicle:tour.vehicle,active:tour.active,phase:tour.phase,destination:tour.destination,waitingFor:tour.waitingFor,failed:tour.failed,remaining:metres}));
    pub.set(data, 'villaTea', this.state.tea.phase);
    pub.set(data, 'villaTeaFill', String(+this.state.tea.fill.toFixed(3)));
    const petsSig = this.state.pets.pets.map(p => `${p.id}:${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)},${p.mode},${p.visit},${p.feedCount},${p.cooldown.toFixed(2)},${p.sheltered ? 1 : 0},${p.shelterSite ?? ''},${p.shelterPhase ?? ''},${p.routine},${p.restSpot??''},${p.bowlFeedCount}`).join(';');
    pub.setJson(data, 'villaPets', petsSig, () => this.state.pets.pets.map(({ id, kind, sex, x, y, z, mode, visit, feedCount, cooldown, sheltered, shelterSite, shelterPhase, routine, restSpot, bowlFeedCount }) => ({
      id, kind, sex, x: +x.toFixed(3), y: +y.toFixed(3), z: +z.toFixed(3), mode, visit, feedCount, cooldown: +cooldown.toFixed(2), sheltered, shelterSite, shelterPhase, routine, restSpot, bowlFeedCount,
    })));
    pub.set(data, 'villaSeat', this.state.seated ?? 'none');
    pub.set(data, 'villaRelaxSeat', this.state.relaxSeatId ?? '');
    pub.set(data,'villaCollection',this.state.garageFocus??'');
    pub.set(data,'villaCircuit',this.state.trial?.id??'');
    pub.set(data,'villaLap',this.state.trial?.phase??'idle');
    pub.set(data, 'villaCarDoor', this.state.carDoorOpen ? 'open' : 'closed');
    pub.set(data, 'villaPickupDoor', this.state.pickupDoorOpen ? 'open' : 'closed');
    pub.set(data, 'villaSuvDoor', this.state.suvDoorOpen ? 'open' : 'closed');
    const parkSig = VILLA_ROAD_VEHICLES.map(id => {
      const s = this.roadState(id), run = this.state.park[id];
      return `${id}:${villaVehicleParked(id, s) ? 1 : 0}:${villaParkAvailable(id, s) ? 1 : 0}:${run.active ? 1 : 0}:${run.index}:${run.points.length}:${run.failed ?? ''}`;
    }).join('|');
    pub.setJson(data, 'villaPark', parkSig, () => VILLA_ROAD_VEHICLES.map(id => {
      const s = this.roadState(id), run = this.state.park[id];
      return { id, parked: villaVehicleParked(id, s), canPark: villaParkAvailable(id, s), active: run.active, index: run.index, of: run.points.length, failed: run.failed };
    }));
    pub.set(data, 'villaAccessVehicle', this.accessVehicle);
    pub.set(data, 'villaCarAccess', this.enterCarAt !== Infinity ? 'entering' : this.exitCarAt !== Infinity ? 'exiting' : this.closeCarAt !== Infinity ? 'closing' : 'idle');
    pub.set(data, 'villaScreenSource', this.state.screenSource);
    pub.set(data, 'villaDisplayLights', String(this.state.displayLights));
    pub.set(data, 'villaPointerLocked', String(document.pointerLockElement === this.canvas));
    pub.set(data, 'villaMouseLook', this.mouseLookEnabled ? 'active' : 'cursor');
    pub.set(data, 'villaRunning', String(this.keys.has('shift') && !this.motion.crouched && !this.state.seated && !this.state.snookerActive && !this.mapOpen && !this.terminal?.visible && !this.helpOpen && !this.state.elevator.riding));
    pub.set(data, 'villaImmersive', String(this.immersive));
    const eyeH = villaEyeHeight(this.motion);
    pub.setJson(data, 'villaMotion', `${this.motion.offset},${this.motion.velocity},${this.motion.crouched},${this.motion.stance},${eyeH}`, () => ({ ...this.motion, eyeHeight: eyeH }));
    const vehSig = (v: { x: number; z: number; yaw: number; speed: number; steering: number; distance: number; handbrake: boolean; braking?: boolean; contact: boolean; collisions: number }) =>
      `${v.x},${v.z},${v.yaw},${v.speed},${v.steering},${v.distance},${v.handbrake},${v.braking},${v.contact},${v.collisions}`;
    pub.setJson(data, 'villaDriving', vehSig(this.state.driving), () => this.state.driving);
    pub.setJson(data, 'villaPickup', vehSig(this.state.pickup), () => this.state.pickup);
    for(const id of SPORTS)pub.setJson(data,id==='roadster'?'villaRoadster':'villaCabriolet',vehSig(this.state[id]),()=>this.state[id]);
    pub.setJson(data, 'villaSuv', vehSig(this.state.suv), () => this.state.suv);
    pub.setJson(data, 'villaScooter', vehSig(this.state.scooter)+','+this.state.scooter.bank, () => this.state.scooter);
    const rc = this.state.race;
    pub.setJson(data, 'villaRace', `${rc.speed},${rc.distance},${rc.lane},${rc.laps},${rc.crashes}`, () => ({ speed: rc.speed, distance: rc.distance, lane: rc.lane, laps: rc.laps, crashes: rc.crashes }));
    const sn = this.state.snooker;
    pub.setJson(data, 'villaSnooker', `${this.state.snookerActive},${sn.moving},${sn.shots},${sn.score},${sn.target},${sn.aim},${sn.power},${sn.aimAssist}`, () => ({ active: this.state.snookerActive, moving: sn.moving, shots: sn.shots, score: sn.score, target: sn.target, aim: sn.aim, power: sn.power, aimAssist: sn.aimAssist }));
    const el = this.state.elevator, ely = +el.y.toFixed(3);
    pub.setJson(data, 'villaElevator', `${el.floor},${el.target},${ely},${el.phase},${el.riding}`, () => ({ floor: el.floor + 1, target: el.target + 1, y: ely, phase: el.phase, riding: el.riding }));
    const activeHotspotId = this.hotspot()?.id ?? '';
    pub.set(data, 'villaTarget', this.state.badminton.phase!=='idle'?'badminton':this.inElevator() ? 'elevator' : this.state.snookerActive ? 'snooker' : this.state.seated ?? activeHotspotId);
    pub.set(data, 'villaVisited', [...this.visited].join(','));
    pub.set(data, 'villaUseFeedback', this.time < this.toastUntil ? this.toast : '');
    // The same CSS/logical rectangles drive drawing and input, never shadow geometry.
    const safe = this.safe(), gp = this.groundPosition(), gr = this.location(), sc = this.uiScale(), zh = this.isZhLang();
    const utilSig = `${this.width},${this.height},${sc},${safe.top},${safe.right},${safe.bottom},${safe.left},${zh},${this.touchMode},${this.state.snookerActive},${isVillaPilotSeat(this.state.seated)?'air':this.state.seated==='jet-cabin'||this.state.seated==='grand-jet-cabin'?'cabin':inRoadCab?'road':villaFloor(gp.y)},${gr.id}`;
    pub.setJson(data, 'villaUtilities', utilSig, () => this.utilityButtons());
    const btnSig = [this.passage?.window,grandGuest.phase,!!this.transition,!!this.doorStepBack,this.shortActions(activeHotspotId).map(a=>a.label).join(),this.quickTaxi,this.groundPanel(),grandGuest.suite.systems.panel,grandGuest.suite.systems.version,grandGuest.selection,grandGuest.suite.revision,grandGuest.eye.z.toFixed(2),this.pilotFlight().phase].join()+`${utilSig},${this.state.roadTour.active},${this.pilotFlight().autopilot},${this.state.badminton.phase},${this.immersive},${this.state.seated ?? ''},${this.state.relaxSeatId ?? ''},${this.inElevator()},${this.state.elevator.target},${this.state.outdoor.camping.carried},${activeHotspotId}`;
    pub.setJson(data, 'villaButtons', btnSig, () => this.buttons());
  }

  /** Logical units are CSS pixels under the edge-to-edge viewport, so authored
   * sizes (44px buttons, 56px joystick radius) are already physical sizes. */
  private uiScale() {
    if (this.viewport || !this.touchMode) return 1;
    // Isolated legacy hosts can still contain a fixed logical canvas.
    return Math.min(3.5, Math.max(1.2, this.width / (this.canvas.clientWidth || this.width)));
  }

  /** Display safe-area insets (notch / system bars), zero before the first viewport. */
  private safe() {
    return this.viewport?.safeArea ?? { top: 0, right: 0, bottom: 0, left: 0 };
  }

  /** Keep the existing compact activity HUD on narrow or coarse-pointer displays. */
  private compactHud() {
    const safe = this.safe();
    return this.touchMode || this.width - safe.left - safe.right < 1110 || this.height - safe.top - safe.bottom < 600;
  }

  /** The location badge doubles as the map target. */
  private utilityButtons(): Button[] {
    const s = this.uiScale(), size = 44 * s, safe = this.safe(), compact = this.compactHud(), zh = this.isZhLang();
    const top = (compact ? 12 : 22) * s + safe.top, gap = 12 * s;
    const shellLeft = this.width - safe.right - (SHELL_BUTTON_MARGIN + SHELL_CLUSTER_WIDTH) * s;
    const x = (compact ? 12 : 24) * s + safe.left;
    const available = shellLeft - gap - x;
    const locationWidth = Math.max(size, Math.min((compact ? 56 : 294) * s, available));
    const locationY = available < size ? top + 56 * s : top;
    const p = this.groundPosition(), room = this.location();
    const location = this.state.snookerActive ? (zh ? '斯诺克厅' : 'Snooker') : (zh ? room.zh : room.name);
    const apron=this.state.seated==='jet-cabin'||this.state.seated==='grand-jet-cabin'||room.id==='private-stand'||room.id==='airport-terminal';
    const pilot = isVillaPilotSeat(this.state.seated);
    const showFloor = !pilot && !apron && p.z<180 && room.id!=='hangar' && !isVillaRoadVehicle(this.state.seated);
    const floor = `${villaFloor(p.y) + 1}F`;
    const shortLabel = showFloor ? floor : pilot ? (zh ? '航图' : 'Fly') : (zh ? (apron ? '机坪' : '地图') : 'Map');
    const map: Button = { id: 'map', x, y: locationY, w: locationWidth, h: size,
      label: compact ? shortLabel : location, floor: !compact && showFloor ? floor : undefined };
    // Isolated game hosts lack the page's pause control. Keep a compact
    // route to home controls, including the two fallback actions, there.
    if (this.host && !this.host.presentation?.setActions)
      return [map, { id:'menu', label:'Ⅱ', x:this.width-safe.right-12*s-size, y:top, w:size, h:size }];
    return [map];
  }

  private cabinNavButton():Button {
    return villaCabinTravelButton(this.width,this.height,this.uiScale(),this.safe(),this.touchMode,!!this.state.roadTour?.active,this.isZhLang());
  }

  private buttons(): Button[] {
    const s = this.uiScale(), zh = this.isZhLang(), safe = this.safe();
    const top = (this.compactHud() ? 12 : 22) + safe.top;
    const layout = this.drivingTouch();
    const buttons = this.utilityButtons();
    if (this.immersive) return buttons;
    if(this.trackMoving()){
      if(this.touchMode)buttons.push({id:'brake',label:zh?'急刹':'Brake',
        x:layout.portrait?layout.buttons[0]!.x:this.width-168*s-safe.right,
        y:layout.portrait?layout.buttons[0]!.y:this.height-151*s-safe.bottom,w:44*s,h:44*s});
      return buttons;
    }
    if (isVillaRoadVehicle(this.state.seated)) buttons.push(this.cabinNavButton());
    const target = this.hotspot()?.id;
    const extras=this.shortActions(target);
    let right=this.width-safe.right-14*s;
    for(const action of extras) {
      const label=this.touchMode?action.label:action.key.toUpperCase()+'  '+action.label;
      const w=Math.max(58, (zh?15:8)*action.label.length+(this.touchMode?19:48))*s;
      right-=w;
      const y=this.height-safe.bottom-(this.touchMode?203:62)*s;
      buttons.push({id:action.id,label,x:right,y,w,h:44*s});
      right-=8*s;
    }
    // Keep the flight equipment clear of the location and telemetry.
    const available = this.width-safe.left-safe.right;
    const beside = this.touchMode && available >= 470*s;
    const left = beside ? 188*s : 0;
    const lowerEdge = buttons[0].y+buttons[0].h;
    const stripY = Math.max(lowerEdge, this.touchMode && !beside ? top+98*s : top+44*s)+8*s;
    if(this.groundPanel()||target==='grand-jet'||this.state.seated==='grand-jet'||this.state.seated==='grand-jet-cabin'){
      const x=buttons[0].x+buttons[0].w+9*s;
      const w=Math.min((this.touchMode?86:126)*s,this.width-safe.right-(SHELL_BUTTON_MARGIN+SHELL_CLUSTER_WIDTH+6)*s-x);
      // Very narrow phones have only one pause button opposite the map.
      const bookWidth=w>=44*s?w:Math.min(78*s,available-155*s);
      if(bookWidth>=44*s)buttons.push({id:'flight-book',x,y:buttons[0].y,w:bookWidth,h:44*s,
        label:bookWidth<66*s?'G700':(this.touchMode?'':'N · ')+(zh?'航程册':'Flights')});
      if(this.state.seated==='grand-jet-cabin'&&this.passage?.looking){
        const w=Math.min(104*s,(available-32*s)*.5);
        const byStatus=this.touchMode?available<596*s:available<862*s;
        const wx=byStatus?safe.left+12*s:safe.left+(available-2*w-8*s)*.5;
        const y=byStatus?(this.touchMode?Math.max(stripY,top+98*s):Math.max(stripY,190+safe.top)):stripY;
        buttons.push({id:'window-back',label:zh?'回客舱':'Cabin',x:wx,y,w,h:44*s},
          {id:'suite-next',label:(this.touchMode?'':'Q · ')+(zh?'换侧':'Swap'),x:wx+w+8*s,y,w,h:44*s});
        return buttons;
      }
    }
    const equipment = (id:'sys'|'suite', label:string, index:number, count:number) => {
      const w=Math.min(204*s,available-left-114*s), h=44*s;
      const x=safe.left+left+(available-left-w)/2, y=stripY;
      buttons.push({id:id+'-prev',label:'‹',x:x-49*s,y,w:h,h},
        {id:id+'-use',label:label+'  '+(index+1)+'/'+count,x,y,w,h},
        {id:id+'-next',label:'›',x:x+w+5*s,y,w:h,h});
    };
    if(this.state.seated==='grand-jet-cabin'){
      const v=this.state.grandJetVisit;
      if(v.phase==='cabin'&&!v.action){
        const list=v.suite.choices(v.eye.z,zh),i=v.selection%list.length;
        equipment('suite',list[i].label,i,list.length);
      }
    }
    if(this.state.seated==='grand-jet'||this.groundPanel()){
      const sys=this.state.grandJetVisit.suite.systems,list=sys.controls(this.groundPanel(),zh);
      const i=sys.panel%list.length;
      equipment('sys',(this.touchMode?'':'F · ')+list[i].label,i,list.length);
    }
    const flightRow=this.state.seated==='grand-jet'?stripY+52*s:lowerEdge+8*s;
    if(this.canQuickTaxi())buttons.push({id:'quick-taxi',label:(zh?'滑行 ':'Taxi ')+(this.quickTaxi?'×4':'×1'),
      x:safe.left+12*s,y:Math.max(flightRow,top+106*s),w:92*s,h:44*s});
    if (this.touchMode && this.state.snookerActive) {
      const control = (id: string, label: string, x: number, y: number): Button => ({ id, label, x, y, w: 44 * s, h: 44 * s });
      return [...buttons,
        control('aim-left', '←', 12 * s + safe.left, top + 54 * s), control('aim-right', '→', 64 * s + safe.left, top + 54 * s),
        control('power-down', '−', 12 * s + safe.left, top + 106 * s), control('power-up', '+', 64 * s + safe.left, top + 106 * s),
        control('reset-activity', zh ? '重摆' : 'Reset', 12 * s + safe.left, this.height - 55 * s - safe.bottom),
        control('shoot', zh ? '击球' : 'Shot', this.width - 64 * s - safe.right, top + 54 * s)];
    }
    if (this.touchMode && isVillaPilotSeat(this.state.seated)) {
      const items=[['flight-ap',this.pilotFlight().autopilot?'AP ✓':'AP'],['flight-power-down','−'],['flight-power-up','+'],['brake',zh?'刹车':'Brake']];
      const jetPortrait=(this.state.seated==='jet'||this.state.seated==='grand-jet') && this.height>this.width;
      const topRow=jetPortrait?flightRow:Math.max(this.state.seated==='grand-jet'?flightRow:0,this.height-safe.bottom-203*s);
      items.forEach(([id,label],i)=>buttons.push({id:id!,label:label!,x:this.width-safe.right-(i%2?59:109)*s,y:topRow+(i<2?0:50*s),w:46*s,h:44*s}));
      return buttons;
    }
    if(this.touchMode && this.state.badminton.phase!=='idle') {
      buttons.push({id:'badminton-end',label:zh?'收拍':'Finish',x:this.width-safe.right-62*s,y:this.height-safe.bottom-151*s,w:48*s,h:44*s});return buttons;
    }
    if (this.touchMode && !this.inElevator()) {
      const actions = this.drivingSeat() ? [['brake', zh ? '急刹' : 'Brake'], ['reset-activity', zh ? '复位' : 'Reset']]
        : this.state.seated ? [] : [['crouch', zh ? '蹲' : 'C'], ['jump', zh ? '跳' : 'Jump']];
      actions.forEach(([id, label], i) => buttons.push({ id, label,
        x: layout.portrait ? layout.buttons[i]!.x : this.width - (this.state.seated ? 168 - i * 54 : 170 - i * 52) * s - safe.right,
        y: layout.portrait ? layout.buttons[i]!.y : this.height - (this.state.seated ? 151 : 93) * s - safe.bottom,
        w: 44 * s, h: 44 * s }));
    }
    if (this.touchMode && (isVillaRoadVehicle(this.state.seated) || this.state.seated === 'racing' || this.state.relaxSeatId === 'chair-pc'
      || (!this.state.seated && (isVillaRoadVehicle(target) || target === 'media' || target === 'camping-chair' || target === 'chair-pc')))) {
      const door = isVillaRoadVehicle(this.state.seated) || isVillaRoadVehicle(target);
      const camp = target === 'camping-chair', pc = target === 'chair-pc' || this.state.relaxSeatId === 'chair-pc';
      const label = zh ? (camp ? (this.state.outdoor.camping.carried ? '放下' : '搬起') : pc ? '电源' : door ? '车门' : '信号')
        : (camp ? (this.state.outdoor.camping.carried ? 'Place' : 'Carry') : pc ? 'Power' : door ? 'Door' : 'Input');
      buttons.push({ id: 'secondary', x: layout.buttons[2]!.x, y: layout.buttons[2]!.y, w: 44 * s, h: 44 * s, label });
    }
    if (this.touchMode && this.state.seated && isTeaRoomSeat(this.state.relaxSeatId)) {
      // The Exit circle still stands up; this painted button pours and sips.
      buttons.push({ id: 'secondary', x: layout.buttons[2]!.x, y: layout.buttons[2]!.y, w: 44 * s, h: 44 * s, label: zh ? '品茶' : 'Tea' });
    }
    if (this.inElevator()) {
      const w = (this.touchMode ? 46 : 64) * s, gap = 8 * s;
      // Two rows: floor buttons with the highest floor on top, then the door
      // open/close buttons, so the panel reads like a real lift operating panel.
      const rowY = this.touchMode ? top + (this.width - safe.left - safe.right < 640 ? 108 : 52) * s : this.height - 180 - safe.bottom;
      const floors = [2, 1, 0];
      floors.forEach((floor, column) => buttons.push({ id: `elevator-${floor}`, label: `${floor + 1}F`,
        x: (this.width - 3 * w - 2 * gap) / 2 + column * (w + gap), y: rowY, w, h: 44 * s }));
      const doorY = rowY + 50 * s;
      buttons.push({ id: 'elevator-open', label: zh ? '开门' : 'Open', x: this.width / 2 - w - gap / 2, y: doorY, w, h: 44 * s });
      buttons.push({ id: 'elevator-close', label: zh ? '关门' : 'Close', x: this.width / 2 + gap / 2, y: doorY, w, h: 44 * s });
    }
    return buttons;
  }

  private panelRect() {
    const s = this.uiScale(), safe = this.safe();
    return this.compactHud() ? { x: 12 * s + safe.left, y: 68 + safe.top, w: this.width - 24 * s - safe.left - safe.right, h: this.height - 80 - safe.top - safe.bottom }
      : { x: 88 + safe.left, y: 74 + safe.top, w: this.width - 176 - safe.left - safe.right, h: this.height - 148 - safe.top - safe.bottom };
  }

  private closeButton() {
    const p = this.panelRect(), s = this.uiScale();
    return this.compactHud() ? { x: p.x + p.w - 50 * s, y: p.y + 6 * s, w: 44 * s, h: 44 * s }
      : { x: p.x + p.w - 70, y: p.y + 12, w: 56, h: 50 };
  }

  private onApronMap(){return nearVillaPassengerGates(this.position) && !this.state.roadTour?.active && (!isVillaPilotSeat(this.state.seated)||this.pilotFlight().phase==='parked');}
  private mapTabs(): Button[] {
    const p = this.panelRect(), s = this.uiScale(),apron=this.onApronMap();
    const labels = this.isZhLang() ? ['1F  生活与花园', '2F  卧室与阅读', '3F  天台花园', apron?'机坪步行导览':'庄园与溪流'] : ['1F  Living', '2F  Bedrooms', '3F  Rooftop', apron?'Apron walks':'Estate & stream'];
    const compact = this.compactHud(), w = compact ? (p.w - 64 * s) / 4 - 4 * s : 146;
    return labels.map((label, f) => ({ id: String(f === 3 ? -1 : f), label: compact ? (f === 3 ? (this.isZhLang() ? (apron?'机坪':'庭院') : (apron?'Apron':'Estate')) : `${f + 1}F`) : label,
      x: p.x + (compact ? 8 * s + f * (w + 4 * s) : 28 + f * 156),
      y: p.y + (compact ? 6 * s : 65), w, h: compact ? 44 * s : 48,
    }));
  }

  private canQuickTaxi(){
    if(!isVillaPilotSeat(this.state.seated))return false;
    const f=this.pilotFlight();
    return f.autopilot&&!f.airborne&&['taxi','landing','parking'].includes(f.phase);
  }
  private activate(id: string) {
    if(this.state.holiday?.focus){
      if(['home','map','immersion'].includes(id))this.finishOuting();
      else if(id!=='help')return;
    }
    if(['take-bar','take-room','sip','read','stroke','draw-linen','call','cook'].includes(id)) {
      const action=this.shortActions(this.hotspot()?.id).find(a=>a.id===id);
      if(action)this.homeGesture(action);
      return;
    }
    if(id==='flight-book'){this.openGrandBook();return;}
    if(id==='window-back'){this.passage?.cancel();this.publishState();return;}
    if(id==='sys-prev'||id==='sys-next'||id==='sys-use'){this.systemsCommand(id==='sys-prev'?-1:id==='sys-next'?1:0);return;}
    if(id==='suite-prev'||id==='suite-next'){this.cycleSuite(id==='suite-prev'?-1:1);return;}
    if(id==='suite-use'){this.useGrandJetCabin();return;}
    if(id==='quick-taxi'&&this.canQuickTaxi()){
      this.quickTaxi=!this.quickTaxi;this.audio.cue('ui-tab');this.publishState();return;
    }
    if(id==='road-nav'){this.roadNavigationAction();return;}
    if(id==='flight-ap'){this.toggleFlightAP();return;}
    if(id==='badminton-end'){leaveVillaBadminton(this.state.badminton);this.clearInput();this.publishState();return;}
    if (id === 'elevator-open') { this.controlElevatorDoor(true); return; }
    if (id === 'elevator-close') { this.controlElevatorDoor(false); return; }
    if (id.startsWith('elevator-floor-')) { this.selectElevatorFloor(Number(id.slice(15))); return; }
    if (id.startsWith('elevator-')) { this.selectElevatorFloor(Number(id.slice(9))); return; }
    if (id === 'bath-door-west' || id === 'bath-door-east') {
      const which = id === 'bath-door-west' ? 'west' : 'east';
      if (!toggleVillaBathDoor(this.state.bathDoors, which)) return;
      const open = this.state.bathDoors[which];
      this.audio.cue(open ? 'slide-open' : 'slide-close');
      const progress = which === 'west' ? this.state.bathDoors.progressW : this.state.bathDoors.progressE;
      this.message(this.isZhLang() ? (open ? '正在开门。' : '正在关门。') : open ? 'Sliding open.' : 'Sliding closed.',
        Math.abs(Number(open) - progress) * VILLA_BATH_DOOR_DIMENSIONS.seconds);
      this.publishState(); return;
    }
    if (id === 'grill-west' || id === 'grill-centre' || id === 'grill-east') {
      const index = id === 'grill-west' ? 0 : id === 'grill-centre' ? 1 : 2;
      this.state.grillLids[index] = !this.state.grillLids[index];
      this.audio.cue(this.state.grillLids[index] ? 'grill-open' : 'grill-close');
      this.message(this.isZhLang() ? (this.state.grillLids[index] ? '烤炉盖已打开。' : '烤炉盖已盖上。') : this.state.grillLids[index] ? 'The grill lid is open.' : 'The grill lid is closed.');
      this.publishState(); return;
    }
    switch (id) {
      case 'menu':
      case 'terminal': this.setTerminal(!this.terminal?.visible); break;
      case 'map':
        this.terminal?.hide(); this.mapOpen = !this.mapOpen; if (this.mapOpen) this.immersive = false;
        this.audio.cue(this.mapOpen ? 'panel-open' : 'panel-close');
        this.mapFloor = isVillaPilotSeat(this.state.seated)||this.state.seated==='jet-cabin'||this.state.seated==='grand-jet-cabin'||this.state.roadTour.active?-1:villaDefaultMapFloor(this.position); this.clearInput();
        this.mouseLookEnabled = !this.mapOpen; if (this.mapOpen) this.unlock(); break;
      case 'time': cycleVillaTimeOfDay(this.state.home); this.clockCommand(true); break;
      case 'home':
        this.closeObjectDialogs(); leaveVillaBadminton(this.state.badminton);
        if(this.state.seated==='plane')this.state.flight=createVillaFlight();
        if(this.state.seated==='jet'||this.state.seated==='jet-cabin'){this.state.jet=createVillaExecutiveFlight();this.state.jetVisit=new VillaJetVisit();}
        if(this.state.seated==='grand-jet'||this.state.seated==='grand-jet-cabin'){this.state.grandJet=createVillaGrandJetFlight();this.state.grandJetVisit=new VillaGrandJetVisit();this.passage?.cancel();this.journal=new GrandJournal(this.state.grandJet);}
        this.position = { ...VILLA_ENTRANCE }; this.eyeY = 0; this.yaw = 0; this.pitch = 0.04;
        this.state.seated = null; this.state.relaxSeatId = null; this.state.relaxSeatPosition = this.state.relaxEntryPosition = null;
        this.state.carDoorOpen = false; this.state.pickupDoorOpen = false; this.state.suvDoorOpen = false;this.state.roadsterDoorOpen=false;this.state.cabrioletDoorOpen=false;
        this.transition = null; this.closeCarAt = this.enterCarAt = this.exitCarAt = Infinity;
        this.state.outdoor.camping.carried = false; this.terminal?.hide();
        this.motion = createVillaMotion(); this.state.snookerActive = false;
        this.resetRoadVehicles();
        this.state.elevator = createVillaElevator(); this.elevatorAudioPhase = 'closed'; this.driveAudioDirection.clear(); this.scene?.updateActivities(this.time, this.state);
        this.audio.cue('home');
        this.mapOpen = false; this.clearInput();
        this.scene?.beginHomeCameraCut?.(this.state);
        this.message(this.isZhLang() ? '回到家门口，欢迎回家。' : 'Back at the front door. Welcome home.'); break;
      case 'help':
        // Let the shell observe capture before it clears input/unlocks the mouse.
        if (this.host.presentation?.openControls) {
          this.mapOpen = false; this.host.presentation.openControls();
        }
        break;
      case 'interact': this.interact(); break;
      case 'secondary': this.secondaryInteraction(); break;
      case 'immersion':
        this.immersive = !this.immersive; this.mapOpen = false; this.clearInput(); this.audio.cue('setting');
        this.mouseLookEnabled = !this.shellOpen() && !this.terminal?.visible && !this.helpOpen;
        if (this.immersive) this.lockPointer(); break;
      case 'crouch':
        if (!this.state.seated && !this.state.snookerActive && !this.state.elevator.riding) {
          if (toggleVillaCrouch(this.motion, h => this.canFit(h))) this.audio.cue(this.motion.crouched ? 'crouch' : 'rise');
          else this.refuse(this.isZhLang() ? '上方空间不足，暂时不能站起。' : 'Not enough headroom to stand.');
        }
        break;
      case 'jump':
        if (!this.state.seated && !this.state.snookerActive && !this.state.elevator.riding && !this.transition && this.enterCarAt === Infinity) {
          if (jumpVillaMotion(this.motion)) { this.stepDistance = 0; this.audio.cue('jump'); }
          else this.audio.cue('busy');
        }
        break;
      case 'shoot':
        if (this.state.snookerActive && !this.transition) {
          if (shootVillaSnooker(this.state.snooker)) this.audio.snookerHit(this.state.snooker.power);
          else this.audio.cue('busy');
        }
        break;
      case 'reset-activity':
        this.clearInput();
        if (this.state.snookerActive) { this.state.snooker = createVillaSnooker(); this.audio.cue('reset'); }
        else if (this.state.seated === 'racing') { this.state.race = createVillaRace(); this.driveAudioDirection.delete('rally'); this.rallyAudioHandbrake = false; this.audio.cue('reset'); }
        else if (isVillaRoadVehicle(this.state.seated)) {
          const id = this.state.seated, spec = this.roadSpec(id), parked = spec.create();
          const blocked = spec.blocked(parked, this.roadObstacles(id));
          if (blocked) { this.refuse(this.isZhLang() ? '车库原位被占用了，请先移开障碍。' : 'The garage space is occupied. Clear it before resetting.'); break; }
          if(this.panelTravelLocked(id)){this.refuse(this.isZhLang()?'请先关好舱盖和车门。':'Latch doors and lids first.');break;}
          if(this.state.trial)cancelCircuit(this.state.trial);
          if(this.state.ride)this.state.ride[id]=createRide();
          this.audio.cue('reset'); this.driveAudioDirection.delete(id);
          this.state.roadTour=createVillaRoadTour();this.state.park[id].active=false;
          spec.setState(this.state, parked); rememberParking(this.state,id);
          this.position = { ...this.roadAnchors(id).seat }; this.eyeY = this.position.y;
          this.yaw = Math.PI; this.pitch = VILLA_ROAD_SIGHT[id].pitch; this.transition = null; this.setRoadDoor(id, false); this.closeCarAt = this.enterCarAt = this.exitCarAt = Infinity;
          this.scene?.updateActivities(this.time, this.state, this.groundPosition(), this.yaw);
        } else if (this.state.seated === 'scooter') {
          const parked = createVillaScooter();
          if (villaScooterPoseBlocked(parked, this.scene?.scooterObstacles ?? [])) { this.refuse(this.isZhLang() ? '张雪 820RR 的停车位被占用，请先移开障碍。' : 'The 820RR parking spot is occupied. Clear it before resetting.'); break; }
          if(this.state.trial)cancelCircuit(this.state.trial);
          this.audio.cue('reset'); this.driveAudioDirection.delete('scooter');
          this.state.scooter = parked; rememberParking(this.state,'scooter'); this.position = { ...villaScooterAnchors(parked).seat };
          this.yaw = VILLA_SCOOTER.yaw; this.pitch = VILLA_SCOOTER.pitch; this.transition = null; this.scene?.updateActivities(this.time, this.state);
        }
        break;
    }
    this.publishActions();
    this.publishState();
  }

  private refuse(text: string) { this.audio.cue('reject'); this.message(text); }
  private audioDistance(source: VillaPosition): number {
    const view = this.view();
    return Math.hypot(view.x - source.x, view.y + (view.eyeHeight ?? EYE_HEIGHT) - source.y, view.z - source.z);
  }
  private cueAt(cue: VillaInteractionCue, source: VillaPosition, range = 8) { this.audio.cue(cue, this.audioDistance(source), range); }
  private setFireplace(on: boolean, remote = false) {
    if (this.state.fireplace === on) return;
    this.state.fireplace = on;
    rememberVillaHouseLights(this.state.home,this.state);
    // The terminal confirms a remote command locally; hearth ignition itself
    // remains spatial and must not sound in an upstairs listener's lap.
    if (remote) this.audio.cue('setting');
    this.cueAt(on ? 'fire-on' : 'fire-off', { x: -10, y: .6, z: .95 }, 7);
  }
  private syncElevatorAudio() {
    const lift = this.state.elevator, before = this.elevatorAudioPhase;
    this.elevatorAudioPhase = lift.phase;
    if (before === lift.phase) return;
    const source = { x: VILLA_ELEVATOR.centerX, y: lift.y + 1.2, z: VILLA_ELEVATOR.frontZ };
    if (before === 'moving' && lift.phase === 'opening') this.cueAt('elevator-arrive', source, 12);
    if (lift.phase === 'opening' || lift.phase === 'closing') this.cueAt(lift.phase === 'opening' ? 'elevator-open' : 'elevator-close', source, 9);
  }
  private driveFeedback(id: string, before: { collisions: number; handbrake: boolean }, after: { speed: number; collisions: number; handbrake: boolean }) {
    if (after.collisions > before.collisions) this.audio.cue('collision');
    if (before.handbrake !== after.handbrake) this.audio.cue(after.handbrake ? 'handbrake-on' : 'handbrake-off');
    const direction = villaAudioDriveDirection(after.speed);
    if (direction && direction !== this.driveAudioDirection.get(id)) { this.driveAudioDirection.set(id, direction); this.audio.cue('gear'); }
  }

  private message(text: string, duration = 4.5) {
    this.toast = text; this.toastUntil = this.time + duration;
    this.toastTarget = this.state.relaxSeatId ?? this.state.seated ?? (this.state.snookerActive ? 'snooker' : this.inElevator() ? 'elevator' : this.hotspot()?.id ?? '');
  }

  private view(): VillaView {
    if(this.state.holiday?.focus){
      const view=holidayView(this.state.holiday,this.width/Math.max(1,this.height));
      if(view)return view;
    }
    const c=this.garageDialog?.camera;
    if(c)return garageView(c,c.id==='scooter'?this.state.scooter:this.roadState(c.id),this.width/Math.max(1,this.height),
      c.id==='scooter'?this.scene?.scooterObstacles??[]:this.roadObstacles(c.id));
    const arrangement=this.state.decor?.edit;
    if(arrangement)return decorView(decorSupport(arrangement.site)!,this.width,this.height);
    const seat=this.state.seated;
    let target:VillaView;
    if(seat==='grand-jet'&&this.state.grandJetVisit.suite.systems.rightSeat){
      const eye=grandCabin.driverEye;
      target=villaFlightView(this.state.grandJet,this.yaw,this.pitch,{...eye,x:-eye.x});
    }else if(isVillaPilotSeat(seat))target=villaFlightView(this.pilotFlight(),this.yaw,this.pitch);
    else if(seat==='jet-cabin'){
      const jet=this.state.jet,p=this.state.jetVisit.eye;
      target={...villaFlightLocalPoint(jet,p.x,p.y,p.z),yaw:this.yaw-jet.heading,pitch:this.pitch,eyeHeight:0,fov:68};
    }else if(seat==='grand-jet-cabin'){
      const jet=this.state.grandJet,v=this.state.grandJetVisit,p=v.suite.pose(v.eye);
      const pane=this.passage?.looking&&v.phase==='cabin'?grandWindowView(this.passage.window):null;
      target=pane?villaFlightView(jet,pane.yaw+this.passage.yaw,pane.pitch+this.passage.pitch,pane):villaFlightView(jet,this.yaw,this.pitch,{...p,gaze:0,fov:68});
    }else if(isVillaRoadVehicle(seat))target=villaRoadView(seat,this.roadState(seat),this.yaw,this.pitch,this.state.ride?.[seat]);
    else if(seat==='scooter')target=villaMotorcycleView(this.state.scooter,this.yaw,this.pitch);
    // Stay below the 3.4m ceiling. A wider top-down view fits the complete table.
    else if(this.state.snookerActive)target={x:VILLA_SNOOKER.center.x,y:3.15,z:VILLA_SNOOKER.center.z,yaw:0,pitch:-Math.PI/2,eyeHeight:0,fov:96};
    else {
      const rest=this.currentRelaxSeat(), eyeHeight=seat==='racing'?VILLA_RACING.eyeHeight:seat&&rest?rest.eyeHeight:villaEyeHeight(this.motion);
      target={...this.position,y:seat?this.position.y:this.eyeY,yaw:this.yaw,pitch:this.pitch,roll:0,eyeHeight,fov:seat==='racing'?70:64};
      const table=this.state.teaRoom;
      if(table?.gongfu!==undefined){
        const seated=isTeaRoomSeat(this.state.relaxSeatId), host=VILLA_TEA_ROOM_ANCHORS['tea-service'];
        const near=!seat&&Math.abs(this.position.y)<.55&&Math.hypot(this.position.x-host.x,this.position.z-host.z)<2.10;
        target=gongfuView(table,target,this.width/Math.max(this.height,1),seated||near);
      }
    }
    if (!this.transition) return target;
    const t = Math.min(1, Math.max(0, (this.time - this.transition.at) / 0.45)), s = t * t * (3 - 2 * t), from = this.transition.from;
    const mix = (a: number, b: number) => a + (b - a) * s;
    return { x: mix(from.x, target.x), y: mix(from.y, target.y), z: mix(from.z, target.z),
      yaw: from.yaw + Math.atan2(Math.sin(target.yaw - from.yaw), Math.cos(target.yaw - from.yaw)) * s,
      pitch: mix(from.pitch, target.pitch), roll: mix(from.roll ?? 0, target.roll ?? 0), eyeHeight: mix(from.eyeHeight ?? EYE_HEIGHT, target.eyeHeight ?? EYE_HEIGHT), fov: mix(from.fov ?? 64, target.fov ?? 64) };
  }

  private takeSeat(seat: VillaRoadVehicle | 'racing' | 'scooter') {
    const from = this.view(), road = isVillaRoadVehicle(seat);
    if(this.state.carriedTea?.source)this.returnCup();
    this.state.seated = seat; this.state.relaxSeatId = null; this.state.relaxSeatPosition = null;
    this.state.relaxEntryPosition = seat === 'racing' ? { ...this.groundPosition() } : null;
    this.position = { ...(road ? this.roadAnchors(seat).seat : seat === 'scooter' ? villaScooterAnchors(this.state.scooter).seat : VILLA_RACING.seat) };
    this.eyeY = this.position.y; this.motion = createVillaMotion();
    this.yaw = Math.PI + (road ? this.roadState(seat).yaw : seat === 'scooter' ? this.state.scooter.yaw : 0);
    this.pitch = road ? VILLA_ROAD_SIGHT[seat].pitch : seat === 'scooter' ? VILLA_SCOOTER.pitch : .225;
    if (seat === 'racing') this.state.screenSource = 'pc';
    this.audio.cue('sit'); this.driveAudioDirection.delete(seat === 'racing' ? 'rally' : seat);
    this.transition = { from, at: this.time }; this.clearInput();
    if (road) {this.state.roadTour=createVillaRoadTour();this.state.park[seat].active=false; this.accessVehicle = seat; this.closeCarAt = this.time + .5; }
    this.message(this.isZhLang() ? (road ? '已坐进驾驶位，车门将自动关闭。' : seat === 'scooter' ? '已骑上张雪 820RR。' : '已坐进驾驶模拟器。')
      : (road ? 'In the driver seat. The door will close automatically.' : seat === 'scooter' ? 'Riding the ZXMOTO 820RR.' : 'Seated in the driving simulator.'));
  }

  private takeRelaxSeat(id: string) {
    const seat = villaOutdoorSeat(this.state.outdoor, id) ?? villaRelaxSeat(id); if (!seat) return;
    const from = this.view(), entry = this.groundPosition(), resolved = resolveVillaSeatPosition(seat, entry);
    this.state.seated = seat.kind; this.state.relaxSeatId = seat.id;
    this.state.relaxEntryPosition = { ...entry }; this.state.relaxSeatPosition = { ...resolved };
    this.position = { ...resolved }; this.eyeY = resolved.y; this.yaw = seat.yaw; this.pitch = seat.pitch;
    this.motion = createVillaMotion(); this.transition = { from, at: this.time }; this.clearInput();
    this.audio.cue(seat.kind === 'bed' ? 'bed' : id === 'swing' ? 'swing' : 'sit');
    this.message(this.isZhLang() ? (seat.kind === 'bed' ? '已经躺好，可以慢慢环顾。' : id === 'swing' ? '坐稳了，秋千轻轻晃动。' : '坐下来歇一会儿。')
      : (seat.kind === 'bed' ? 'Resting on the bed. Feel free to look around.' : id === 'swing' ? 'Settled into a gentle swing.' : 'Take a quiet seat.'));
  }

  private leaveSeat() {
    const seat = this.state.seated; if (!seat) return;
    if(seat==='jet-cabin'){this.useJetCabin();return;}
    if(seat==='grand-jet-cabin'){this.useGrandJetCabin();return;}
    if(seat==='grand-jet'){
      if(!this.travelAvailable()||this.mapOpen||this.terminal?.visible)return;
      const flight=this.state.grandJet,v=this.state.grandJetVisit,cruising=flight.airborne&&flight.phase==='scenic'&&flight.autopilot;
      if((!cruising&&!villaFlightExit(flight))||!v.stand()){
        this.refuse(this.isZhLang()?'请在机位停稳或进入 AP 巡航后离座。':'Park on the stand or wait for AP cruise.');return;}
      v.suite.crew=cruising;v.suite.groundDoor=!cruising;v.suite.revision++;
      this.state.seated='grand-jet-cabin';this.pitch+=grandCabin.driverEye.gaze;this.clearInput();this.audio.cue('stand');
      this.message(cruising?(this.isZhLang()?'机组接管，返场后自动停机。':'Crew flying the return and parking.'):this.isZhLang()?'已离开驾驶位，沿过道走到左侧舱门可下机。':'Leave by the left entry, or explore the cabin.');return;
    }
    if(seat==='jet'){
      if(!this.travelAvailable()||this.mapOpen||this.terminal?.visible)return;
      if(!villaFlightExit(this.state.jet)||!this.state.jetVisit.stand()){
        this.refuse(this.isZhLang()?'请先回到云雀自己的机位并停稳，再离开驾驶座。':'Return to the Skylark stand and stop before leaving the flight controls.');return;}
      this.state.seated='jet-cabin';this.pitch+=jetCabin.driverEye.gaze;this.clearInput();this.audio.cue('stand');
      this.message(this.isZhLang()?'已离开驾驶位，沿过道走到左侧舱门可下机。':'Leave by the left entry, or explore the cabin.');return;
    }
    if(seat==='plane') {
      const flight=this.state.flight,exit=villaFlightExit(flight);
      if(!exit || !this.canFit(1.75,exit)){this.refuse(this.isZhLang()?'请返回私人停机位并完全停稳，再下机。':'Return to the private stand and stop before leaving.');return;}
      const from=this.view(); this.state.seated=null; this.position={...exit}; this.eyeY=exit.y; this.motion=createVillaMotion();this.yaw=-flight.heading;this.pitch=0;
      this.clearInput();this.transition={from,at:this.time};this.audio.cue('stand');this.message(this.isZhLang()?'已回到私人机位。':'Back on the private apron.');return;
    }
    const road = isVillaRoadVehicle(seat), scooter = seat === 'scooter', from = this.view(), rest = this.currentRelaxSeat();
    if ((road && Math.abs(this.roadState(seat).speed) > .12) || (scooter && Math.abs(this.state.scooter.speed) > .12)) {
      this.refuse(this.isZhLang() ? '请先停稳，再下车。' : 'Stop completely before getting off.'); return;
    }
    const exit = road ? this.roadSafeExit(seat) : scooter ? villaScooterSafeExit(this.state.scooter, this.scene?.scooterObstacles ?? [])
      : rest ? villaSeatExitCandidates(rest, this.position, this.state.relaxEntryPosition ?? undefined)
        .find(p => this.canFit(1.75, p) && this.approachClear(p, rest.id))
        : [this.state.relaxEntryPosition, VILLA_RACING.exit].filter((p): p is VillaPosition => !!p)
          .find(p => this.canFit(1.75, p) && this.approachClear(p, 'racing'));
    if (!exit || !this.canFit(1.75, exit)) {
      if (road) { this.accessVehicle = seat; this.closeCarAt = this.time + .25; }
      this.refuse(this.isZhLang() ? '旁边没有安全的站立空间，请稍候或换个位置。' : 'There is no safe standing space beside you. Wait or reposition.'); return;
    }
    if((road||scooter)&&this.state.trial)cancelCircuit(this.state.trial);
    this.position = { ...exit }; this.state.seated = null; this.state.relaxSeatId = null; this.state.relaxSeatPosition = this.state.relaxEntryPosition = null;
    this.eyeY = exit.y; this.motion = createVillaMotion(); this.pitch = -.06;
    if (road) {
      this.state.roadTour=createVillaRoadTour();
      const vehicle = this.roadState(seat); this.yaw = Math.atan2(exit.x - vehicle.x, exit.z - vehicle.z);
      this.stopVehicle(vehicle); this.accessVehicle = seat; this.closeCarAt = this.time + .55;
    }
    if (scooter) {
      this.yaw = Math.atan2(exit.x - this.state.scooter.x, exit.z - this.state.scooter.z);
      this.stopVehicle(this.state.scooter);
    }
    if(road||scooter) {
      rememberParking(this.state,seat);
      callVillaCompanions(this.state.pets,exit,'arrival');
    }
    this.transition = { from, at: this.time }; this.clearInput(); this.audio.cue('stand');
    this.message(this.isZhLang() ? (road ? '已下车，车门会自动关好。' : '已起身，可以继续参观。')
      : (road ? 'Stepped outside. The door will close automatically.' : 'Back on your feet. Continue exploring.'));
  }

  private inElevator(): boolean {
    return this.state.elevator.riding || villaElevatorCabinContains(this.groundPosition(), this.state.elevator);
  }

  /** Inside the lift cabin, the crosshair aims at the operating panel's real
   * buttons; the mouse keeps steering the view and E or a click presses the aimed one. */
  private elevatorAimButton(): VillaElevatorPanelButton | null {
    if (!this.inElevator() || this.state.seated || this.mapOpen || this.terminal?.visible || this.helpOpen || this.shellOpen()) return null;
    const view = this.view(), eyeY = view.y + (view.eyeHeight ?? EYE_HEIGHT);
    const cp = Math.cos(view.pitch), fx = -Math.sin(view.yaw) * cp, fy = Math.sin(view.pitch), fz = -Math.cos(view.yaw) * cp;
    let best: VillaElevatorPanelButton | null = null, bestDot = 0.965;
    for (const button of villaElevatorPanelButtons(this.state.elevator)) {
      const dx = button.x - view.x, dy = button.y - eyeY, dz = button.z - view.z;
      const distance = Math.hypot(dx, dy, dz);
      if (distance < .25 || distance > 1.7) continue;
      const dot = (dx * fx + dy * fy + dz * fz) / distance;
      if (dot > bestDot) { bestDot = dot; best = button; }
    }
    return best;
  }

  private selectElevatorFloor(floor: number) {
    if (!this.inElevator() || this.state.seated || this.transition || this.motion.offset > .001 || this.motion.velocity) return;
    if (villaElevatorDoorwayObstructed(this.position, this.state.elevator)) {
      this.refuse(this.isZhLang() ? '请完全走进轿厢，给电梯门留出空间。' : 'Step fully inside and clear the doorway.'); return;
    }
    if (!requestVillaElevator(this.state.elevator, floor, true)) {
      this.refuse(this.isZhLang() ? '电梯运行中，请稍候。' : 'Please wait for the elevator.'); return;
    }
    this.audio.cue('elevator-select'); this.syncElevatorAudio();
    this.clearInput();
    this.message(this.isZhLang() ? (this.state.elevator.riding ? `前往 ${floor + 1}F，可以自由环顾。` : '已在这一层，可以走出电梯。')
      : (this.state.elevator.riding ? `Going to ${floor + 1}F. Feel free to look around.` : 'Already on this floor. You may step out.'));
    this.publishState();
  }

  private controlElevatorDoor(open: boolean) {
    const zh = this.isZhLang(), lift = this.state.elevator;
    if (this.state.seated || this.transition || this.motion.offset > .001 || this.motion.velocity) return;
    if (!open && villaElevatorDoorwayObstructed(this.position, lift)) {
      this.refuse(zh ? '门口有人，暂时无法关门。' : 'Someone is in the doorway.'); return;
    }
    if (!requestVillaElevatorDoor(lift, open)) {
      this.refuse(zh ? (lift.phase === 'moving' ? '电梯运行中，请稍候。' : '门已经关好了。') : (lift.phase === 'moving' ? 'Please wait for the elevator.' : 'The doors are already closed.'));
      this.publishState(); return;
    }
    this.audio.cue('elevator-select'); this.syncElevatorAudio();
    this.clearInput();
    this.message(zh ? (open ? '正在开门。' : '正在关门。') : (open ? 'Opening the doors.' : 'Closing the doors.'));
    this.publishState();
  }

  /** The vehicle's local frame for door work: the door-hinge offset plus a
   * local→world position helper shared by every door-side method. */
  private doorFrame(id: VillaRoadVehicle) {
    const car = this.roadState(id), c = this.roadSpec(id).const;
    const cos = Math.cos(car.yaw), sin = Math.sin(car.yaw);
    const local = (x: number, z: number, y: number): VillaPosition => ({ x: car.x + x * cos + z * sin, y, z: car.z - x * sin + z * cos });
    return { car, hinge: { x: c.door.x - c.center.x, z: c.door.z - c.center.z }, local };
  }
  /** How far the player is from the driver door, and how far along its face. */
  private driverDoorOffset(id: VillaRoadVehicle, at?: VillaPosition): { along: number; lateral: number; height: number } {
    const from = at ?? this.position;
    const { car, hinge } = this.doorFrame(id);
    const dx = from.x - car.x, dz = from.z - car.z;
    const x = dx * Math.cos(car.yaw) - dz * Math.sin(car.yaw), z = dx * Math.sin(car.yaw) + dz * Math.cos(car.yaw);
    // Every road vehicle keeps door/center world anchors of the same shape, so
    // compare in the vehicle's own local frame.
    return { along: z - hinge.z, lateral: x - hinge.x,
      height: Math.abs(this.groundPosition().y - this.roadAnchors(id).exit.y) };
  }
  /** Standing anywhere in front of the driver door counts, so the player does
   * not have to hunt for one exact spot. A door that would be blocked first
   * moves the player back to a clear spot instead of refusing outright. */
  private atDriverDoor(id: VillaRoadVehicle = 'car', at?: VillaPosition): boolean {
    const offset = this.driverDoorOffset(id, at);
    // The arc starts just inside the body and must reach the vehicle's own
    // standing exit, which the wider pickup places further from its hinge.
    return offset.lateral >= -.35 && offset.lateral <= 2.9 && Math.abs(offset.along) <= 1.6 && offset.height < .4;
  }
  /** The nearest spot that still counts as standing at the driver doorway, so a
   * blocked swing only needs the shortest possible step before the door opens. */
  private driverDoorStance(id: VillaRoadVehicle): VillaPosition | null {
    const anchors = this.roadAnchors(id), offset = this.driverDoorOffset(id);
    const { hinge, local } = this.doorFrame(id);
    const candidates: VillaPosition[] = [];
    if (anchors.exits[0]) candidates.push(anchors.exits[0]);
    // Offsets are from the vehicle centre, so the hinge offset is added here.
    for (const out of [0, .25, .5, .8, 1.1, 1.5]) for (const slide of [offset.along, 0, .35, -.35, .7, -.7, 1.05, -1.05])
      candidates.push(local(hinge.x + offset.lateral + out, hinge.z + slide, anchors.exit.y));
    for (const candidate of candidates) if (this.atDriverDoor(id, candidate) && this.canFit(1.75, candidate)) return { ...candidate };
    return null;
  }
  /** Where the driver can stand so the door misses them: a real probe of the
   * scene and the vehicle boxes, searched outward from wherever they already are. */
  private stepBackFromDriverDoor(id: VillaRoadVehicle): VillaPosition | null {
    if (!this.scene) return null;
    const anchors = this.roadAnchors(id), offset = this.driverDoorOffset(id);
    const { hinge, local } = this.doorFrame(id);
    const nearest = Math.max(0, offset.lateral), along = Math.max(-1.5, Math.min(1.5, offset.along));
    const candidates: VillaPosition[] = [];
    // Straight out from the car's side first: it is the shortest clear move and
    // it never crosses the very obstruction that made the door blocked.
    for (const out of [nearest, nearest + .25, nearest + .55, nearest + .9, .5, 1, 1.5, 2.1, 2.7])
      candidates.push(local(out, hinge.z + along, anchors.exit.y));
    for (const out of [nearest + .2, nearest + .6, 1, 1.5, 2.1])
      for (const slide of [along + .45, along - .45, 0, .8, -.8, 1.3, -1.3])
        candidates.push(local(out, hinge.z + slide, anchors.exit.y));
    if (anchors.exits[0]) candidates.push(anchors.exits[0]);
    if (anchors.exits[1]) candidates.push(anchors.exits[1]);
    const height = 1.75;
    const standing = (p: VillaPosition) => {
      if (Math.abs(p.y - anchors.exit.y) > .3) return false;
      const support = this.supportAt(p.x, p.z, p.y, height);
      return support != null && Math.abs(support - p.y) <= .12 && this.canFit(height, p);
    };
    // The door swings out and forward from its hinge; standing beyond the tip
    // clears the whole arc even when the exact route has been walled in.
    const clearOfSwing = (p: VillaPosition) => {
      const tip = local(hinge.x + .82, hinge.z + .34, anchors.exit.y);
      return Math.hypot(p.x - tip.x, p.z - tip.z) > .5;
    };
    let best: VillaPosition | null = null, bestDistance = Infinity;
    for (const candidate of candidates) {
      if (!standing(candidate) || !clearOfSwing(candidate)) continue;
      const distance = Math.hypot(candidate.x - this.position.x, candidate.z - this.position.z);
      if (distance < bestDistance) { best = candidate; bestDistance = distance; }
    }
    return best ? { ...best } : null;
  }

  /** Exempt only the selected cushion; walls, tables and other chairs still block entry. */
  private approachClear(target: VillaPosition, seatId?: string): boolean {
    if (!this.scene) return false;
    const from = this.groundPosition(), obstacles = seatId ? this.scene.colliders.filter(collider => villaSeatColliderId(collider) !== seatId) : this.scene.colliders;
    const steps = Math.max(1, Math.ceil(Math.hypot(target.x - from.x, target.z - from.z) / .1));
    let height = from.y;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, x = from.x + (target.x - from.x) * t, z = from.z + (target.z - from.z) * t;
      const support = this.supportAt(x, z, height, 1.75);
      if (support == null || villaCollides({ x, y: support, z }, obstacles, 1.75)) return false;
      height = support;
    }
    return Math.abs(height - target.y) <= .1;
  }

  private requestCarAccess(id: VillaRoadVehicle = isVillaRoadVehicle(this.state.seated) ? this.state.seated : 'car') {
    const zh = this.isZhLang(), leaving = this.state.seated === id;
    if (this.transition || this.enterCarAt !== Infinity || this.exitCarAt !== Infinity) return;
    if (this.state.outdoor.camping.carried) { this.refuse(zh ? '请先放下露营椅。' : 'Put the camping chair down first.'); return; }
    if (Math.abs(this.roadState(id).speed) > .12) { this.refuse(zh ? '请先刹停，再打开车门。' : 'Stop the car before opening the door.'); return; }
    if (!leaving && !this.atDriverDoor(id)) {
      this.refuse(zh ? '请走到驾驶位车门旁再上车。' : 'Walk up to the driver door to get in.'); return;
    }
    if (!(leaving ? this.roadSafeExit(id) : this.roadExitClear(id))) {
      // The swing is blocked: back the player off to a clear spot first, then
      // open. Only a genuinely sealed bay has no such spot.
      const spot = this.stepBackFromDriverDoor(id);
      if (!spot) {
        this.refuse(zh ? '车门完全被挡住了，请把车挪到空旷位置。' : 'The door has no room to open. Move the vehicle to a clear space.'); return;
      }
      if(leaving && this.state.roadTour.active)cancelVillaRoadTour(this.state.roadTour);
      this.state.park[id].active=false;
      this.beginDoorStepBack(spot, id, leaving);
      return;
    }
    if(leaving && this.state.roadTour.active)cancelVillaRoadTour(this.state.roadTour);
    this.state.park[id].active=false;
    if (this.accessVehicle !== id) this.cancelCarAccess();
    this.clearInput(); this.accessVehicle = id; this.closeCarAt = Infinity; this.setRoadDoor(id, true);
    const readyAt = this.time + Math.max(.02, (1 - this.roadDoorProgress(id)) * CAR_DOOR_SECONDS);
    if (leaving) this.exitCarAt = readyAt; else this.enterCarAt = readyAt;
    this.message(zh ? (leaving ? '正在开门，下车后会自动关门…' : '正在开门，随后自动坐进驾驶位…')
      : (leaving ? 'Opening the door. Step out, then it closes automatically…' : 'Opening the door, then taking the driver seat automatically…'));
    this.scene?.updateActivities(this.time, this.state, this.groundPosition(), this.yaw); this.publishState();
  }

  /** Glide the player clear of the blocked swing, then run the normal door
   * sequence, so the player sees the character step back instead of a refusal. */
  private beginDoorStepBack(spot: VillaPosition, id: VillaRoadVehicle, leaving: boolean) {
    const from = this.groundPosition();
    this.clearInput(); this.transition = null;
    this.doorStepBack = { from: { ...from }, to: { ...spot }, at: this.time, seconds: .45 };
    this.doorStepBackLeaving = leaving; this.doorStepBackVehicle = id;
    this.audio.cue('busy');
    this.message(this.isZhLang() ? '车门会挡住，先退开一点再开门。' : 'The door would be blocked, so step back first.');
    this.publishState();
  }

  private toggleCampingCarry() {
    const zh = this.isZhLang();
    if (this.state.seated || this.motion.offset > .001 || this.motion.velocity) return;
    if (this.state.outdoor.camping.carried) {
      const placed = placeVillaCampingChair(this.state.outdoor, this.groundPosition(), this.yaw, this.scene?.petObstacles ?? this.scene?.colliders ?? []);
      this.audio.cue(placed ? 'place-chair' : 'reject');
      this.message(zh ? (placed ? '露营椅已放稳，可以坐下。' : '这里放不稳，请找一块空旷平整的地面。')
        : (placed ? 'Chair placed safely. Take a seat.' : 'Find clear, level ground to place the chair.'));
    } else if (this.hotspot()?.id === 'camping-chair') {
      const chair = villaCampingSeat(this.state.outdoor);
      if (this.approachClear(chair.seat, chair.id) && pickUpVillaCampingChair(this.state.outdoor, this.groundPosition())) {
        this.returnCup();
        this.audio.cue('carry-chair');
        this.message(zh ? '已拿起露营椅，走到喜欢的地方再放下。' : 'Carrying the chair. Find your favourite spot.');
      } else this.refuse(zh ? '请走近露营椅，不要隔着障碍搬动。' : 'Move closer with a clear reach to the chair.');
    }
    this.scene?.updateActivities(this.time, this.state, this.groundPosition(), this.yaw); this.publishState();
  }

  private secondaryInteraction() {
    if (this.transition || this.enterCarAt !== Infinity || this.exitCarAt !== Infinity) return;
    if(this.state.badminton.phase!=='idle'){this.activate('badminton-end');return;}
    // Seated at the tea table the secondary action is the service itself, so
    // the tasting keeps E free for standing up.
    if(this.state.seated && isTeaRoomSeat(this.state.relaxSeatId)){this.useTeaService();return;}
    const id = this.hotspot()?.id;
    if (this.state.outdoor.camping.carried || (!this.state.seated && id === 'camping-chair')) { this.toggleCampingCarry(); return; }
    if (isVillaRoadVehicle(this.state.seated) || (!this.state.seated && isVillaRoadVehicle(id))) {
      this.requestCarAccess(isVillaRoadVehicle(this.state.seated) ? this.state.seated : id as VillaRoadVehicle); return;
    } else if (this.state.relaxSeatId === 'chair-pc' || (!this.state.seated && id === 'chair-pc')) {
      this.state.gaming = !this.state.gaming; this.audio.cue(this.state.gaming ? 'device-on' : 'device-off');
    } else if (this.state.seated === 'racing' || (!this.state.seated && (id === 'media' || id === 'racing'))) {
      this.state.screenSource = nextVillaScreen(this.state.screenSource); this.audio.cue('media');
      const name = this.state.screenSource === 'pc' ? 'PC' : this.state.screenSource === 'ps' ? 'PlayStation' : 'Switch';
      this.message(this.isZhLang() ? `大屏虚拟信号源：${name}` : `Virtual screen input: ${name}`);
    }
    this.scene?.updateActivities(this.time, this.state); this.publishState();
  }

  private interactionHint(): string | null {
    const zh = this.isZhLang();
    if (this.enterCarAt !== Infinity || this.exitCarAt !== Infinity) return zh ? '车门正在打开，随后自动进出…' : 'Opening the door, then stepping through…';
    if (this.inElevator()) {
      const lift = this.state.elevator;
      if (lift.phase === 'open') return zh ? '1 / 2 / 3 选择楼层 · 开门后步行进出' : '1 / 2 / 3 select floor · Walk through open doors';
      if (lift.phase === 'closed') return zh ? 'E 打开电梯门' : 'E open elevator doors';
      return zh ? `电梯 → ${lift.target + 1}F · 请稍候，可自由环顾` : `Elevator → ${lift.target + 1}F · Please wait, look around`;
    }
    if(this.state.seated==='jet-cabin')return this.cabinUse(zh);
    if(this.state.seated==='grand-jet-cabin')return this.grandCabinUse(zh);
    if(isVillaPilotSeat(this.state.seated))return villaFlightHud(this.pilotFlight(),zh,this.touchMode).guidance;
    if(this.state.badminton.phase!=='idle')return villaBadmintonPrompt(this.state.badminton,this.groundPosition(),zh);
    if (this.state.snookerActive) return zh ? '鼠标 / ←→ 瞄准 · ↑↓ 力度 · 空格击球 · R 重摆 · E 离开' : 'Mouse / ←→ aim · ↑↓ power · Space shoot · R reset · E leave';
    if (isVillaRoadVehicle(this.state.seated)) {
      if(this.state.roadTour.active)return zh?'自动驾驶中 · 方向、油门或刹车可随时接管':'Autodrive · steer, accelerate or brake to take control';
      if (this.state.park[this.state.seated].active) return zh ? '自动泊车中 · 按任意驾驶键接管' : 'Auto-parking · press any driving key to take over';
      return zh ? 'G 车载导航 · W 加速 · S 刹停后再按倒车 · A/D 转向 · 空格急刹 · 停稳后 E 下车' : 'G navigation · W drive · S brake, press again to reverse · A/D steer · Space emergency brake · E exit when stopped';
    }
    if (this.state.seated === 'racing') return zh ? `拉力赛 · W 油门 / S 刹车 · A/D 转向 · 空格手刹 · E 起身 · Q ${this.state.screenSource.toUpperCase()}` : `Rally · W throttle / S brake · A/D steer · Space handbrake · E exit · Q ${this.state.screenSource.toUpperCase()}`;
    if (this.state.seated === 'scooter') return zh ? 'W 加速 · S 刹停后再按后推 · A/D 转向 · 空格急刹 · 停稳后 E 下车 · R 复位' : 'W accelerate · S brake, press again to walk back · A/D steer · Space emergency brake · E dismount · R reset';
    if (this.state.seated) {
      if (isTeaRoomSeat(this.state.relaxSeatId)) {
        const prompt = teaRoomPrompt(this.state.teaRoom, 'tea-service');
        return this.touchMode
          ? (zh ? `品茶：${prompt.zh} · 点“离开”起身` : `Tea: ${prompt.name} · Exit to stand`)
          : (zh ? `Q  ${prompt.zh} · E 起身` : `Q  ${prompt.name} · E stand`);
      }
      return zh ? '坐下来慢慢看风景 · E 或点离开起身' : 'Sit back and enjoy the view · E or Exit to stand';
    }
    const hotspot = this.hotspot();
    if (!hotspot) return null;
    if (isVillaRoadVehicle(hotspot.id)) return zh ? 'E 或 Q 开门并自动入座' : 'E or Q opens the door and seats you automatically';
    return `E  ${zh ? hotspot.zh : hotspot.name}`;
  }

  private interact() {
    if (this.transition || this.enterCarAt !== Infinity || this.exitCarAt !== Infinity) { this.refuse(this.isZhLang() ? '正在切换位置，请稍候。' : 'Please wait for the movement to finish.'); return; }
    if(this.state.badminton.phase!=='idle') {
      const b=this.state.badminton,accepted=interactVillaBadminton(b,this.position,this.yaw);
      if(accepted && (b.event==='return'||b.event==='serve'))this.audio.cue('shuttle-strike');
      else if(!accepted)this.message(villaBadmintonGuidance(b,this.position,this.isZhLang()));
      this.publishState();return;
    }
    if (this.motion.offset > .001 || this.motion.velocity) { this.refuse(this.isZhLang() ? '请先落地，再互动。' : 'Land before interacting.'); return; }
    if (this.state.snookerActive) {
      const from = this.view(); this.state.snookerActive = false; this.transition = { from, at: this.time }; this.clearInput(); this.audio.cue('stand'); this.publishState(); return;
    }

    const hotspot = this.hotspot();
    const zh = this.isZhLang();
    if (this.inElevator()) {
      if (hotspot?.id.startsWith('elevator-')) { this.activate(hotspot.id); return; }
      if (this.state.elevator.phase === 'closed') {
        if (requestVillaElevator(this.state.elevator, this.state.elevator.floor)) { this.audio.cue('elevator-select'); this.syncElevatorAudio(); }
      } else this.audio.cue('busy');
      this.message(this.interactionHint() ?? ''); this.publishState(); return;
    }
    if (this.state.outdoor.camping.carried) { this.toggleCampingCarry(); return; }
    if (isVillaRoadVehicle(this.state.seated)) { this.requestCarAccess(this.state.seated); return; }
    if (this.state.seated) { this.leaveSeat(); this.publishState(); return; }
    // Pressing Use with nothing in range is a no-op, not an error: the proximity
    // badges already say what is reachable, so a toast here is only noise.
    if (!hotspot) return;
    if(hotspot.id==='holiday'){this.nearHoliday();return;}
    if (isLandingShelfId(hotspot.id)) { this.browseShelf(hotspot.id); return; }
    const rest = villaOutdoorSeat(this.state.outdoor, hotspot.id) ?? villaRelaxSeat(hotspot.id);
    if (rest) {
      if (this.approachClear(resolveVillaSeatPosition(rest, this.groundPosition()), rest.id)) this.takeRelaxSeat(rest.id);
      else this.refuse(zh ? '请从座位前方或侧面靠近，不要隔着家具入座。' : 'Approach the front or side of the seat, without furniture in between.');
      this.publishState(); return;
    }
    if (VILLA_WARDROBES.some(wardrobe => wardrobe.id === hotspot.id)) {
      if (!toggleVillaWardrobe(this.state.wardrobes, hotspot.id)) { this.audio.cue('reject'); return; }
      const open = this.state.wardrobes.wardrobes[hotspot.id].open, fridge = hotspot.id === VILLA_FRIDGE_FREEZER.id;
      this.audio.cue(fridge ? open ? 'fridge-open' : 'fridge-close' : open ? 'wardrobe-open' : 'wardrobe-close');
      this.message(zh ? (fridge ? open ? '正在打开冰箱。' : '正在关闭冰箱。' : open ? '正在打开衣柜。' : '正在关闭衣柜。')
        : fridge ? open ? 'Opening the fridge.' : 'Closing the fridge.' : open ? 'Opening the wardrobe.' : 'Closing the wardrobe.');
      this.scene?.updateActivities(this.time, this.state, this.groundPosition(), this.yaw); this.publishState(); return;
    }
    const pet = this.state.pets.pets.find(p => `pet-${p.id}` === hotspot.id);
    if (pet) {
      const labels = villaPetLabel(pet), name = zh ? labels.zh : labels.en;
      if (wakeVillaPet(this.state.pets,pet.id)) {
        this.audio.cue('moment'); this.message(zh ? `${name}慢慢醒来了。等它起身后再喂。` : `${name} is waking up. Give it a moment before offering food.`);
      } else if (feedVillaPet(this.state.pets, pet.id)) {
        this.audio.cue(`feed-${pet.kind}`);
        this.message(zh ? `给${name}添了${labels.foodZh}。` : `${name} has some ${labels.foodEn.toLowerCase()}.`);
      } else this.refuse(zh ? (pet.cooldown > 0 ? `${name}吃饱了，先歇一会儿。` : '再靠近一点，等它停稳。')
        : (pet.cooldown > 0 ? `${name} is full. Let it rest a little.` : 'Come a little closer and let it settle.'));
      this.scene?.updatePets(this.time, this.state.pets); this.publishState(); return;
    }
    if(this.state.carriedTea.source && ['private-plane','executive-jet','grand-jet','badminton','snooker'].includes(hotspot.id)) this.returnCup();
    switch (hotspot.id) {
      case 'executive-jet':this.boardExecutiveCabin();break;
      case 'grand-jet':this.boardGrandJetCabin();break;
      case 'private-plane': {
        if(!villaFlightCanBoard(this.state.flight,this.groundPosition()))break;
        this.transition={from:this.view(),at:this.time};this.state.seated='plane';this.state.relaxSeatId=null;this.state.relaxEntryPosition=null;this.motion=createVillaMotion();
        this.yaw=0;this.pitch=0;this.clearInput();this.audio.cue('sit');
        this.message(zh?'坐进驾驶舱了。可手飞，也可开启 AP 游览后返回。':'In the cockpit. Fly manually or use AP for a scenic circuit.');break;
      }
      case 'badminton':
        if(interactVillaBadminton(this.state.badminton,this.groundPosition(),this.yaw)){this.audio.cue('moment');this.message(villaBadmintonGuidance(this.state.badminton,this.groundPosition(),zh));}break;
      case 'pet-feeders': this.setTerminal(true,'pets');break;
      case 'tea-cabinet': this.selectCabinetTea();break;
      case 'tea-service': this.useTeaService(); break;
      case 'tea-bar': {
        if(this.state.tea.carried){this.returnCup();break;}
        const action = interactVillaTea(this.state.tea);
        this.audio.cue(action === 'brewing' ? 'tea-brew' : action === 'drinking' ? 'tea-drink' : 'busy');
        if (action === 'brewing') { this.state.teaUntil = this.time + VILLA_TEA_BAR.duration; this.message(zh ? '从空杯开始，慢慢冲一杯茶。' : 'Brewing a fresh cup from empty.'); }
        else if (action === 'drinking') this.message(zh ? '端起茶杯，慢慢喝。' : 'Lift the cup and enjoy the tea.');
        else this.message(zh ? (this.state.tea.phase === 'brewing' ? '茶正在泡着，稍等片刻。' : '正在喝茶。') : (this.state.tea.phase === 'brewing' ? 'The tea is steeping.' : 'Enjoying the tea.'));
        break;
      }
      case 'faucet':
        this.state.faucetOn = !this.state.faucetOn; this.audio.cue(this.state.faucetOn ? 'faucet-on' : 'faucet-off');
        this.message(zh ? (this.state.faucetOn ? '水龙头打开了，清水流入水槽。' : '水龙头关好了。') : (this.state.faucetOn ? 'Fresh water is flowing into the sink.' : 'The tap is off.')); break;
      case 'bath-door-west': case 'bath-door-east':
      case 'grill-west': case 'grill-centre': case 'grill-east':
        this.activate(hotspot.id); return;
      case 'snooker': {
        const from = this.view(); this.state.snookerActive = true; this.motion = createVillaMotion();
        this.transition = { from, at: this.time }; this.clearInput(); this.audio.cue('snooker-enter');
        this.message(zh ? '练习开始，先瞄准红球。' : 'Ready for practice. Aim for a red.'); break;
      }
      case 'elevator': {
        const accepted = requestVillaElevator(this.state.elevator, villaFloor(this.position.y));
        this.audio.cue(accepted ? 'elevator-call' : 'reject'); this.syncElevatorAudio();
        this.message(zh ? (accepted ? '电梯已呼叫。开门后走入，按 1 / 2 / 3 选层。' : '电梯正在运行，请稍候。')
          : (accepted ? 'Elevator called. Walk inside, then press 1 / 2 / 3.' : 'The elevator is busy. Please wait.'));
        break;
      }
      case 'car': case 'pickup': case 'suv': case 'roadster': case 'cabriolet': this.requestCarAccess(hotspot.id); break;
      case 'scooter': {
        const bike = this.state.scooter;
        const clear = villaScooterAnchors(bike).exits.some((exit, i) =>
          villaScooterExitClear(bike, this.scene?.scooterObstacles ?? [], i === 0 ? 1 : -1) && this.approachClear(exit));
        if (clear) this.takeSeat('scooter');
        else this.refuse(zh ? '请从摩托车两侧的空旷位置靠近。' : 'Approach a clear side of the 820RR.');
        break;
      }
      case 'racing':
        if (this.canFit(1.75) && this.approachClear(VILLA_RACING.seat, 'racing')) this.takeSeat('racing');
        else this.refuse(zh ? '请从没有障碍的一侧靠近模拟器。' : 'Approach the simulator through a clear route.');
        break;
      case 'media': this.secondaryInteraction(); break;
      case 'figures': case 'replicas':
        this.state.displayLights = !this.state.displayLights; this.audio.lightClick(); rememberVillaHouseLights(this.state.home,this.state);
        this.message(zh ? (this.state.displayLights ? '展示架射灯已开启。' : '展示架射灯已关闭。') : (this.state.displayLights ? 'Display lights on.' : 'Display lights off.')); break;
      case 'aquarium':
        this.state.fedUntil = this.time + 8; this.audio.cue('feed-fish');
        this.message(zh ? '小鱼们游过来了。今天也要好好吃饭。' : 'The fish gather for dinner. A little everyday happiness.'); break;
      case 'fireplace':
        this.setFireplace(!this.state.fireplace);
        this.message(zh ? (this.state.fireplace ? '炉火亮起来了，屋子又暖了一点。' : '壁炉已经熄灭。') : (this.state.fireplace ? 'The fire is lit. A little warmer, a little slower.' : 'The fireplace is off.')); break;
      case 'gaming':
        this.state.gaming = !this.state.gaming; this.audio.cue(this.state.gaming ? 'device-on' : 'device-off');
        this.message(zh ? (this.state.gaming ? '电竞设备已开启，今晚一起玩。' : '设备已关闭，好好休息。') : (this.state.gaming ? 'The setup is on. One more game together?' : 'Screens off. Time to unwind.')); break;
      case 'tea': this.audio.cue('moment'); this.message(zh ? '热茶刚好。把今天的疲惫留在门外。' : 'Your tea is warm. Leave the busy day at the door.'); break;
      case 'roof':
        if (this.state.home.clock.mode==='custom' && this.state.home.timeOfDay!=='evening') this.clockCommand(setVillaTimeOfDay(this.state.home,'evening'));
        else this.audio.cue('moment'); // Enjoy the view without silently disabling real time.
        this.message(zh ? '从天台向北望，雪峰就在丘陵后面。' : 'Look north from the terrace. The snow peaks rise beyond the hills.'); break;
    }
    this.publishState();
  }

  private hit(point: Point, b: { x: number; y: number; w: number; h: number }) {
    return point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h;
  }

  private clickUi(point: Point): boolean {
    if (this.terminal?.visible) return true;
    if (this.mapOpen || this.helpOpen) {
      const p = this.panelRect();
      if (!this.hit(point, p) || this.hit(point, this.closeButton())) {
        if (this.mapOpen) this.audio.cue('panel-close');
        this.mapOpen = false; this.clearInput(); this.mouseLookEnabled = true; this.publishState(); return true;
      }
      if (this.mapOpen) {
        const tab = this.mapTabs().find(tab => this.hit(point, tab));
        if (tab) { if (this.mapFloor !== Number(tab.id)) this.audio.cue('ui-tab'); this.mapFloor = Number(tab.id); this.publishState(); }
      }
      return true;
    }
    const button = this.buttons().find(b => this.hit(point, b));
    if (button) { this.activate(button.id); return true; }
    if (this.touchMode && !this.immersive&&!this.trackMoving()) {
      const s = this.uiScale(), circle = this.useCircle();
      if (Math.hypot(point.x - circle.x, point.y - circle.y) < circle.radius + 2 * s) { this.use(); return true; }
    }
    return false;
  }

  handleInput(e: KeyboardEvent | TouchEvent | MouseEvent) {
    if (!this.running || this.scene?.recovering || this.objectDialogOpen()) return;
    if (['keydown', 'mousedown', 'touchstart', 'touchend'].includes(e.type)) this.primeAudio(e);
    if (e instanceof KeyboardEvent) {
      const key = e.key.toLowerCase();
      if (e.type === 'keyup') {
        if (this.keys.delete(key)) this.releaseDrivingPedal();
        return;
      }
      const target = e.target instanceof Element ? e.target : null;
      if (this.shellOpen() || target?.closest('input, textarea, select, [contenteditable="true"], .header-actions')) { this.clearInput(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if(this.state.holiday?.focus){
        if(key==='escape'){if(!e.repeat)this.openVillaMenu();e.preventDefault();return;}
        if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){
          e.preventDefault();this.keys.add(key);return;
        }
        if(target?.closest('.villa-outing button')&&(key==='enter'||key===' '&&!this.state.holiday.buggy.active))return;
        if(this.holidayControls.key(key,e.repeat))e.preventDefault();
        return;
      }
      if(isVillaPilotSeat(this.state.seated) && ['+','=','-'].includes(key)){if(!this.mapOpen&&!this.terminal?.visible&&!this.helpOpen){e.preventDefault();this.keys.add(key);}return;}
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(key)) {
        e.preventDefault();
        if (!this.mapOpen && !this.terminal?.visible && !this.helpOpen) {
          if (!e.repeat && !this.keys.has(key) && key !== 'shift') {
            this.scene?.beginMovementInput?.();
            this.pressDrivingKey(key);
          }
          this.keys.add(key);
        }
        return;
      }
      if (key === ' ') {
        e.preventDefault();
        if (!this.mapOpen && !this.terminal?.visible && !this.helpOpen) {
          if (this.drivingSeat()) {
            if (!e.repeat) this.pressDrivingKey(key);
            this.keys.add(key);
          }
          else if (!this.state.seated && !e.repeat) this.activate(this.state.snookerActive ? 'shoot' : 'jump');
        }
        return;
      }
      if (e.repeat) return;
      if (key === 'escape') {
        if (this.terminal?.visible) { this.setTerminal(false); return; }
        const wasPanel = this.mapOpen || this.terminal?.visible || this.helpOpen;
        if (!wasPanel) { e.preventDefault(); this.openVillaMenu(); }
        if (this.mapOpen) this.audio.cue('panel-close');
        this.mapOpen = false; this.clearInput(); this.unlock(); this.mouseLookEnabled = wasPanel;
      }
      else if (this.mapOpen && ['1', '2', '3'].includes(key)) {
        if (this.mapFloor !== Number(key) - 1) this.audio.cue('ui-tab'); this.mapFloor = Number(key) - 1;
      }
      else if (!this.helpOpen && ['1', '2', '3'].includes(key) && this.inElevator()) this.selectElevatorFloor(Number(key) - 1);
      else if (!this.helpOpen && (key === 'o' || key === 'k') && this.inElevator()) this.controlElevatorDoor(key === 'o');
      // Under pointer lock the browser reports no cursor, so the HUD is only
      // mouse-reachable once the lock is released. Tab does exactly that and
      // Tab again (or a click on the world) takes the lock back.
      else if (key === 'tab' && !this.mapOpen && !this.terminal?.visible && !this.helpOpen) {
        e.preventDefault();
        if (document.pointerLockElement === this.canvas) { this.unlock(); this.mouseLookEnabled = false; this.message(this.isZhLang() ? '鼠标已释放。再按 Tab 或点击画面回到视角控制。' : 'Cursor released. Tab or a click on the world returns to camera control.'); }
        else this.lockPointer();
      }
      else if(key==='n'&&!this.mapOpen&&!this.terminal?.visible&&!this.helpOpen){e.preventDefault();this.openGrandBook();}
      else if (key === 'u' && !this.mapOpen && !this.terminal?.visible && !this.helpOpen) {e.preventDefault();this.openHolidayGuide();}
      else if (key === 'y' && !this.mapOpen && !this.terminal?.visible && !this.helpOpen) { e.preventDefault(); this.openGarage(); }
      else if (key === 'j' && !this.mapOpen && !this.terminal?.visible && !this.helpOpen) { e.preventDefault(); this.arrangeHome(); }
      else if (key === 'p') { e.preventDefault(); this.activate('terminal'); }
      else if (key === 'g' && isVillaRoadVehicle(this.state.seated)) { e.preventDefault(); this.roadNavigationAction(); }
      else if (key === 'v') {
        if(isVillaPilotSeat(this.state.seated)){this.toggleFlightAP();return;}
        if(this.state.seated==='jet-cabin'||this.state.seated==='grand-jet-cabin')return;
        const target = isVillaRoadVehicle(this.state.seated) ? this.state.seated : this.nearestParkVehicle();
        if (target) this.parkVehicleHome(target);
        else this.refuse(this.isZhLang() ? '附近没有可以自动泊车的车辆。' : 'No car nearby that can park itself.');
      }
      else if (key === 'm') this.activate('map');
      else if (key === 't') this.activate('time');
      else if (key === 'h') this.activate('home');
      else if (key === '?' || key === '/') this.activate('help');
      else if (key === 'e' && !this.mapOpen && !this.terminal?.visible && !this.helpOpen) this.interact();
      else if((key==='q'||key==='f')&&(this.state.seated==='grand-jet'||this.groundPanel()))this.systemsCommand(key==='f'?0:e.shiftKey?-1:1);
      else if(['f','b','x'].includes(key) && !this.mapOpen && !this.terminal?.visible && !this.helpOpen){
        const action=this.shortActions(this.hotspot()?.id).find(a=>a.key===key);
        if(action){e.preventDefault();this.homeGesture(action);}
      }
      else if(key==='q'&&this.state.seated==='grand-jet-cabin')this.cycleSuite(e.shiftKey?-1:1);
      else if(key==='g'&&this.canQuickTaxi()&&!this.mapOpen&&!this.terminal?.visible&&!this.helpOpen)this.activate('quick-taxi');
      else if (key === 'q' && !this.mapOpen && !this.terminal?.visible && !this.helpOpen) this.secondaryInteraction();
      else if (key === 'l' && !this.mapOpen && !this.terminal?.visible && !this.helpOpen) this.lockPointer();
      else if (key === 'i') this.activate('immersion');
      else if (key === 'c' && !this.mapOpen && !this.terminal?.visible && !this.helpOpen) this.activate('crouch');
      else if (key === 'r' && !this.mapOpen && !this.terminal?.visible && !this.helpOpen) this.activate('reset-activity');
      this.publishState();
    } else if (this.state.holiday?.focus) return;
    else if (e instanceof MouseEvent) {
      if (this.shellOpen()) return;
      const point = this.canvasPoint(e.clientX, e.clientY);
      if (document.pointerLockElement === this.canvas) {
        // Locked: the browser reports no cursor position, so a click acts through
        // the crosshair — in the car it presses the aimed panel button.
        if (e.type === 'mousedown' && e.button === 0) {
          const aimed = this.elevatorAimButton();
          if (aimed) this.activate(aimed.id);
        }
        return;
      }
      if (e.type === 'mousedown' && e.button === 0) {
        if (this.clickUi(point)) return;
        this.mouseLookEnabled = true; this.lastMouse = point; this.lockPointer();
      } else if (e.type === 'mousemove') {
        const overControl = this.buttons().some(b => this.hit(point, b));
        if (this.mouseLookEnabled && this.lastMouse && !this.mapOpen && !this.terminal?.visible && !this.helpOpen && !overControl) {
          const sensitivity = LOCK_LOOK_SENSITIVITY * (this.canvas.clientWidth || this.width) / this.width;
          this.look(point.x - this.lastMouse.x, point.y - this.lastMouse.y, sensitivity);
        }
        this.lastMouse = point;
      }
    } else if (e instanceof TouchEvent) {
      e.preventDefault(); this.touchMode = true;
      for (const touch of Array.from(e.changedTouches)) {
        const point = this.canvasPoint(touch.clientX, touch.clientY);
        if (e.type === 'touchend' || e.type === 'touchcancel') {
          if (e.type === 'touchcancel' && this.touchActions.get(touch.identifier) === 'brake') this.drivePresses.delete(' ');
          this.touchActions.delete(touch.identifier);
          if (this.joystick?.id === touch.identifier) { this.joystick = null; this.releaseDrivingPedal(); }
          if (this.lookTouch?.id === touch.identifier) this.lookTouch = null;
        } else if (e.type === 'touchstart') {
          const button = !this.mapOpen && !this.terminal?.visible && !this.helpOpen && this.buttons().find(b => this.hit(point, b));
          if (button && ['brake','flight-power-up','flight-power-down', 'aim-left', 'aim-right', 'power-up', 'power-down'].includes(button.id)) {
            if (button.id === 'brake') this.pressDrivingKey(' ');
            this.touchActions.set(touch.identifier, button.id); continue;
          }
          if (this.clickUi(point)) continue;
          if (point.x < this.width * 0.44 && !this.joystick && (!this.state.seated || this.drivingSeat() || this.state.seated==='jet-cabin'||this.state.seated==='grand-jet-cabin')) {
            this.scene?.beginMovementInput?.(); this.joystick = { id: touch.identifier, origin: point, point };
          } else if (!this.lookTouch) this.lookTouch = { id: touch.identifier, point };
        } else if (e.type === 'touchmove') {
          if (this.joystick?.id === touch.identifier) this.joystick.point = point;
          if (this.lookTouch?.id === touch.identifier) {
            this.look(point.x - this.lookTouch.point.x, point.y - this.lookTouch.point.y, TOUCH_LOOK_SENSITIVITY); this.lookTouch.point = point;
          }
        }
      }
    }
  }

  private rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius = 8) {
    ctx.beginPath(); ctx.roundRect(x, y, w, h, radius); ctx.fill();
  }

  /** A very restrained photographic edge vignette, never page-level chrome. */
  private drawVignette(ctx: CanvasRenderingContext2D) {
    const vignette = ctx.createRadialGradient(this.width / 2, this.height * 0.45, this.height * 0.32, this.width / 2, this.height / 2, this.width * 0.7);
    vignette.addColorStop(0, 'rgba(27,21,13,0)'); vignette.addColorStop(1, 'rgba(27,21,13,.17)');
    ctx.fillStyle = vignette; ctx.fillRect(0, 0, this.width, this.height);
  }

  draw(ctx: CanvasRenderingContext2D) {
    if (this.scene?.recovering) {
      // The shared 2D canvas still holds the last presented world. Leave it
      // intact while the browser repairs the separate WebGL context.
      const x = this.width / 2, y = this.height / 2;
      ctx.fillStyle = '#252e2e'; ctx.fillRect(x - 126, y - 24, 252, 48);
      ctx.fillStyle = '#f2e9d8'; ctx.font = `17px ${UI_FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(this.isZhLang() ? '正在恢复 3D 画面…' : 'Restoring the 3D view…', x, y);
      return;
    }
    const reading = this.objectDialogOpen();
    if (!reading) this.syncUseButton();
    const zh = this.isZhLang(), dark = this.isDarkTheme();
    if (zh !== this.lastLang || this.touchMode !== this.lastTouchMode) {
      this.lastLang = zh; this.lastTouchMode = this.touchMode;
      this.canvas.setAttribute('aria-label', this.touchMode
        ? (zh ? `暖居别墅 ${VILLA_VERSION}。左杆移动，右侧拖动环顾，靠近物品点互动。点位置信息打开导览图，点右上角暂停进入住宅控制或操作指南。` : `Warm Villa ${VILLA_VERSION}. Left stick moves, right drag looks, Use interacts nearby. Tap the location for the map, or pause for home controls and help.`)
        : (zh ? `暖居别墅 ${VILLA_VERSION}。坐北朝南的 3D 漫游。WASD 移动，E 靠近互动，Esc 庄园菜单，P 住宅控制，M 导览图，? 查看完整操作。` : `Warm Villa ${VILLA_VERSION}. A south-facing 3D home. WASD moves, E interacts nearby, Esc opens the Villa menu, P opens home controls, M opens the map, ? shows all controls.`));
    }
    ctx.fillStyle = dark ? '#252e2e' : '#d9d4c9'; ctx.fillRect(0, 0, this.width, this.height);
    if(this.decorDialog?.visible||this.garageDialog?.visible){
      this.scene?.render(ctx,this.width,this.height,this.pixelRatio,this.view(),this.time,this.state);
      const id=this.state.garageFocus;
      if(isVillaRoadVehicle(id))this.garageDialog?.sync(this.scene?.roadPanelProgress?.(id));
      this.drawVignette(ctx);
      return;
    }
    if (reading) {
      if (this.canvas.dataset.villaPrompt !== '') this.canvas.dataset.villaPrompt='';
      this.scene?.drawBackdrop?.(ctx,this.width,this.height,this.pixelRatio,this.view(),this.time,this.state);return;
    }
    if (this.terminal?.visible) {
      if (this.canvas.dataset.villaPrompt !== '') this.canvas.dataset.villaPrompt = '';
      if (this.scene?.drawBackdrop?.(ctx, this.width, this.height, this.pixelRatio, this.view(), this.time, this.state)) {
        this.drawVignette(ctx);
      }
      this.terminal.update(this.terminalSnapshot());
      const camera = this.terminal.cameraId;
      if (camera) this.terminal.presentCamera(this.scene?.renderSecurityFeed(camera, this.time, this.state) ?? null);
      return;
    }
    const rendered = this.scene?.render(ctx, this.width, this.height, this.pixelRatio, this.view(), this.time, this.state,
      this.presentationPaused ? 'paused' : 'live');
    if (!rendered) {
      if (this.scene?.recovering) return;
      ctx.textAlign = 'center'; ctx.fillStyle = dark ? '#f2e9d8' : '#493e30';
      ctx.font = `600 27px ${TITLE_FONT}`;
      ctx.fillText(zh ? '3D 漫游需要 WebGL 2' : 'This home needs WebGL 2', this.width / 2, this.height / 2 - 25);
      ctx.font = `17px ${UI_FONT}`;
      ctx.fillText(zh ? '请启用浏览器硬件加速，然后从菜单重新开始。' : 'Enable browser hardware acceleration, then restart from the menu.', this.width / 2, this.height / 2 + 18);
      return;
    }
    this.drawVignette(ctx);
    if(this.state.holiday?.focus){
      this.canvas.dataset.villaPrompt='';
      if(this.houseActive())this.showOuting();
      else this.holidayControls.hide();
      return;
    }
    this.drawHud(ctx);
    if (this.mapOpen) this.drawMap(ctx);
  }

  /** The floor, room and chevron share one hit target, including in immersive mode. */
  private drawLocation(ctx: CanvasRenderingContext2D, b: Button, s: number, compact: boolean) {
    const y = b.y + b.h / 2, right = b.x + b.w - (compact ? 11 : 19) * s;
    const accent = '#eed6a3';
    ctx.save();
    ctx.fillStyle = accent;
    if (b.floor) {
      ctx.font = `500 ${15 * s}px ${DATA_FONT}`;
      ctx.fillText(b.floor, b.x + 26 * s, y);
      ctx.fillRect(b.x + 51 * s, y - 9 * s, s, 18 * s);
    }
    const start = b.x + (b.floor ? 66 : compact ? 3 : 18) * s;
    const width = right - start - (compact ? 8 : 14) * s;
    ctx.fillStyle = '#fff9ea';
    ctx.font = compact && b.label.endsWith('F') ? `500 ${16 * s}px ${DATA_FONT}`
      : `600 ${(compact ? 15 : 18) * s}px ${TITLE_FONT}`;
    ctx.textAlign = compact ? 'center' : 'left';
    ctx.fillText(b.label, compact ? start + width / 2 : start, y, width);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(right - 4 * s, y - 2 * s);
    ctx.lineTo(right, y + 2 * s);
    ctx.lineTo(right + 4 * s, y - 2 * s);
    ctx.stroke();
    ctx.restore();
  }

  private drawHud(ctx: CanvasRenderingContext2D) {
    if (this.canvas.dataset.villaPrompt !== '') this.canvas.dataset.villaPrompt = '';
    if (this.canvas.dataset.villaContextFeedback !== '') this.canvas.dataset.villaContextFeedback = '';
    const zh = this.isZhLang(), s = this.uiScale(), compact = this.compactHud();
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    if(this.state.seated==='grand-jet'){
      const f=this.state.grandJet,sys=this.state.grandJetVisit.suite.systems;
      if(sys.hud){
        ctx.save();ctx.translate(this.width/2,this.height/2);ctx.globalAlpha=.86*sys.brightness;
        ctx.strokeStyle=ctx.fillStyle='#a5ffce';ctx.lineWidth=1.7;ctx.font=`500 15px ${DATA_FONT}`;
        ctx.fillText(Math.round(f.speed*1.94384)+' kt',-91,0);
        ctx.fillText(Math.round((f.y-f.groundY)/.3048)+' ft',91,0);
        ctx.fillText(Math.round((f.heading*180/Math.PI+360)%360)+'°',0,-54);
        if(sys.hud===2){
          ctx.rotate(-f.bank);ctx.translate(0,Math.tan(f.pitch)*this.height*.74);
          ctx.beginPath();ctx.moveTo(-55,0);ctx.lineTo(-10,0);ctx.moveTo(10,0);ctx.lineTo(55,0);ctx.stroke();
        }
        ctx.restore();
      }
    }
    for (const b of this.buttons()) {
      ctx.fillStyle = b.id === 'map' || b.id === 'menu' ? 'rgba(20,44,38,.88)'
        : b.id === `elevator-${this.state.elevator.target}` ? 'rgba(79,103,69,.92)' : 'rgba(33,35,31,.76)';
      this.rounded(ctx, b.x, b.y, b.w, b.h);
      if (b.id === 'map') {
        this.drawLocation(ctx, b, s, compact);
        continue;
      }
      const fontSize = compact ? 17 * s : 14;
      ctx.fillStyle = '#fff9ea';
      ctx.font = `600 ${fontSize}px ${UI_FONT}`;
      ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2, b.w - 8 * s);
    }
    if (this.immersive) { ctx.textBaseline = 'alphabetic'; return; }
    ctx.textAlign = 'center';
    if (this.touchMode) {
      if (!this.state.snookerActive && (!this.state.seated || this.drivingSeat() || this.state.seated==='jet-cabin'||this.state.seated==='grand-jet-cabin')) {
      const origin = this.joystick?.origin ?? this.drivingTouch().stick;
      ctx.strokeStyle = 'rgba(255,251,236,.45)'; ctx.lineWidth = 1.5 * s; ctx.fillStyle = 'rgba(29,35,31,.20)';
      ctx.beginPath(); ctx.arc(origin.x, origin.y, 51 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      let dx = (this.joystick?.point.x ?? origin.x) - origin.x, dy = (this.joystick?.point.y ?? origin.y) - origin.y;
      const length = Math.hypot(dx, dy); if (length > 42 * s) { dx *= 42 * s / length; dy *= 42 * s / length; }
      ctx.fillStyle = 'rgba(255,251,236,.45)'; ctx.beginPath(); ctx.arc(origin.x + dx, origin.y + dy, 20 * s, 0, Math.PI * 2); ctx.fill();
      ctx.font = `600 ${13 * s}px ${UI_FONT}`; ctx.fillStyle = '#fffaee'; ctx.fillText(this.drivingSeat() ? (zh ? '驾驶' : 'Drive') : (zh ? '行走' : 'Walk'), origin.x, origin.y + 68 * s);
      }
      if(!this.trackMoving()){
      const use = this.useCircle();
      ctx.fillStyle = this.time < this.usePressedUntil ? 'rgba(88,129,72,.95)' : 'rgba(33,35,31,.60)';
      ctx.beginPath(); ctx.arc(use.x, use.y, use.radius, 0, Math.PI * 2); ctx.fill();
      ctx.font = `600 ${16 * s}px ${TITLE_FONT}`; ctx.fillStyle = '#fff7e9'; ctx.fillText(this.state.seated==='jet-cabin'?this.cabinUse(zh,true):this.state.seated==='grand-jet-cabin'?this.grandCabinUse(zh,true):this.state.seated==='jet'||this.state.seated==='grand-jet'?(zh?'离座':'Stand'):this.state.seated || this.state.snookerActive ? (zh ? '离开' : 'Exit') : this.state.badminton.phase!=='idle'?(villaBadmintonPrompt(this.state.badminton,this.position,zh)||(zh?'练球':'Play')):(zh ? '互动' : 'Use'), use.x, use.y);
      }
    } else if (!this.state.snookerActive) {
      ctx.fillStyle = 'rgba(255,251,238,.65)'; ctx.beginPath(); ctx.arc(this.width / 2, this.height / 2, 2, 0, Math.PI * 2); ctx.fill();
    }
    this.drawActivityHud(ctx);
    this.drawInteractionPrompt(ctx); this.drawContextFeedback(ctx);
    // No bottom instruction bar: only proximity badges and actual activity HUDs.
    ctx.textBaseline = 'alphabetic';
  }

  /** A short-lived response to the player's own action, never a persistent
   *  bottom instruction bar. It attaches to the occupied object when there is
   *  one, and otherwise appears as a brief centred toast. */
  private drawContextFeedback(ctx: CanvasRenderingContext2D) {
    if (this.mapOpen || this.helpOpen || this.terminal?.visible || this.shellOpen() || this.time >= this.toastUntil || !this.toast) return;
    const active = this.state.relaxSeatId ?? this.state.seated ?? (this.state.snookerActive ? 'snooker' : this.inElevator() ? 'elevator' : null);
    if (active && active !== this.toastTarget) return;
    const s = this.uiScale(), safe = this.safe(); ctx.save(); ctx.font = `500 ${14 * s}px ${UI_FONT}`;
    const maxWidth = Math.min(460 * s, this.width - 32 - safe.left - safe.right);
    const lines = wrapVillaTouchHint(this.toast, maxWidth - 28 * s, text => ctx.measureText(text).width);
    const width = Math.min(maxWidth, Math.max(...lines.map(line => ctx.measureText(line).width)) + 28 * s), height = (18 + 17 * lines.length) * s;
    const x = safe.left + (this.width - safe.left - safe.right - width) / 2;
    const narrowPanel=this.touchMode&&this.width-safe.left-safe.right<470*s&&
      (this.groundPanel()||this.state.seated==='grand-jet'||this.state.seated==='grand-jet-cabin');
    const y = narrowPanel ? this.height*.5-height*.5 : active
      ? Math.min(this.height - safe.bottom - height - 12, Math.max(122 + safe.top, this.height * .3))
      : (this.compactHud() ? 12 : 22) + safe.top + 104 * s;
    ctx.globalAlpha = Math.min(1, this.toastUntil - this.time); ctx.fillStyle = 'rgba(32,39,33,.86)'; this.rounded(ctx, x, y, width, height, 8 * s);
    ctx.fillStyle = '#fff7e9'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    lines.forEach((line, i) => ctx.fillText(line, x + width / 2, y + height / 2 + (i - (lines.length - 1) / 2) * 17 * s));
    this.canvas.dataset.villaContextFeedback = this.toast; ctx.restore();
  }

  private drawActivityHud(ctx: CanvasRenderingContext2D) {
    const zh = this.isZhLang(), s = this.uiScale(), safe = this.safe(), lines: string[] = [];
    const hudTop = (this.compactHud() ? 12 : 22) + safe.top;
    if (this.state.snookerActive) {
      const table = this.state.snooker;
      const names: Record<string, string> = { red: '红球', color: '任意彩球', yellow: '黄球', green: '绿球', brown: '棕球', blue: '蓝球', pink: '粉球', black: '黑球' };
      const target = zh ? names[table.target] : table.target;
      const fouls: Record<string, string> = { 'Cue ball potted': '白球落袋', 'No object ball hit': '未碰到目标球', 'Wrong first ball': '首碰球不符', 'Wrong ball potted': '落袋球不符' };
      if (this.touchMode) {
        ctx.fillStyle = 'rgba(33,35,31,.76)'; this.rounded(ctx, 8 * s + safe.left, hudTop + 45 * s, 106 * s, 23 * s);
        ctx.textAlign = 'left'; ctx.fillStyle = '#fff7e9'; ctx.font = `${10 * s}px ${UI_FONT}`;
        const complete = table.phase === 'complete', power = `${Math.round(table.power * 100)}%`;
        const status = complete ? (zh ? '清台' : 'Cleared') : table.foul ? (zh ? '犯规' : 'Foul') : target;
        const shortFouls: Record<string, string> = { 'Cue ball potted': 'Scratch', 'No object ball hit': 'No contact', 'Wrong first ball': 'Wrong first', 'Wrong ball potted': 'Wrong pot' };
        const detail = complete ? (zh ? '点重摆再开一局' : 'Tap Reset to restart')
          : table.foul ? `${zh ? fouls[table.foul] : shortFouls[table.foul]} · ${power}`
            : `${table.moving ? (zh ? '滚动中' : 'Rolling') : (zh ? '力度' : 'Power')} ${power}`;
        ctx.fillText(`${zh ? '得分' : 'Score'} ${table.score} · ${status}`, 12 * s + safe.left, hudTop + 52 * s, 105 * s);
        ctx.fillText(detail, 12 * s + safe.left, hudTop + 63 * s, 105 * s);
        ctx.textAlign = 'center'; return;
      }
      lines.push(zh ? '斯诺克 · 单人练习' : 'Snooker · Solo practice', `${zh ? '得分' : 'Score'} ${table.score} · ${zh ? '出杆' : 'Shots'} ${table.shots}`,
        `${zh ? '目标' : 'Target'}: ${target} · ${zh ? '力度' : 'Power'} ${Math.round(table.power * 100)}%`,
        table.moving ? (zh ? '球正在滚动…' : 'Balls rolling…') : table.phase === 'complete' ? (zh ? '清台成功！R 开新局' : 'Table cleared! R for a fresh rack')
          : table.foul ? (zh ? `犯规：${fouls[table.foul] ?? '请按目标击球'}` : table.foul) : (zh ? '先红后彩；彩球清台按顺序' : 'Red, colour; then colours in order'));
    } else if(this.state.seated==='jet-cabin'){
      const action=this.state.jetVisit.action;lines.push(zh?'云雀 · 客舱':'Skylark · guest cabin',action?this.cabinUse(zh):(zh?'往机头可驾驶 · 左舷门下机':'Pilot seat forward · exit on left'));
    } else if(this.state.seated==='grand-jet-cabin'){
      const zone=G700_ZONES[g700Zone(this.state.grandJetVisit.eye.z)];
      const pane=this.passage?.window??-1;
      if(pane>=0){
        const f=this.state.grandJet;
        const point=f.phase==='scenic'?getGrandTour(f).posts[f.leg]:undefined;
        lines.push('G700 · '+(pane<10?zh?'左舷':'Port':zh?'右舷':'Starboard')+' '+(pane%10+1),
        (point?(zh?point.zh:point.en)+' · ':'')+Math.round(f.y-f.groundY)+' m'+(this.touchMode?'':'   '+this.grandCabinUse(zh)));
      }
      else lines.push('G700 · '+(zh?zone.zh:zone.en),this.grandCabinUse(zh));
    } else if(isVillaPilotSeat(this.state.seated)) {
      const h=villaFlightHud(this.pilotFlight(),zh,this.touchMode);
      const reading=this.state.seated==='grand-jet'?this.state.grandJetVisit.suite.systems.readout(this.state.grandJet,zh):'';
      lines.push(h.title,h.telemetry,reading||h.guidance);
    } else if(this.state.badminton.phase!=='idle') {
      const b=this.state.badminton;lines.push(zh?`羽毛球 · 连击 ${b.rally}  /  最佳 ${b.best}`:`Badminton · rally ${b.rally}  /  best ${b.best}`,villaBadmintonGuidance(b,this.groundPosition(),zh));
    } else if (this.state.seated && isTeaRoomSeat(this.state.relaxSeatId)) {
      // Seated at the tea table the secondary action is the service, so the
      // tasting hint has to be on screen: the prompt badge is hidden while seated.
      lines.push(zh ? '茶室 · 茶席' : 'Tea room · tea table', this.interactionHint() ?? '');
    } else if (isVillaRoadVehicle(this.state.seated) || this.state.seated === 'scooter') {
      const vehicle = this.state.seated === 'scooter' ? this.state.scooter : this.roadState(this.state.seated);
      const motor=isVillaRoadVehicle(this.state.seated)?villaDriveInfo(this.state.seated,vehicle.speed,this.state.ride?.[this.state.seated]?.throttle):null;
      const gear=this.state.seated === 'scooter'
        ? (vehicle.speed < -.05 ? (zh ? '推行' : 'WALK') : (villaBikeDrive(vehicle.speed).gear || 'N'))
        : villaRoadGear(vehicle.speed,vehicle.handbrake);
      const display=gear==='D'&&motor&&!motor.electric?'D'+motor.gear:gear==='P'?'Ⓟ':gear;
      lines.push(`${display}  ${Math.abs(vehicle.speed * 3.6).toFixed(0)} km/h`+(motor?'    '+motor.rpm+' rpm':''));
      const t=this.state.trial;
      if(t?.id&&t.vehicle===this.state.seated){
        const compact=this.compactHud(),small=this.height-safe.top-safe.bottom<410;
        const scale=Math.min(s,(this.width-safe.left-safe.right-24)/(compact?210:294),small?.84:1.35);
        drawCircuitHud(ctx,t,{x:safe.left+(compact?12:24),y:hudTop+50*s,scale,compact,zh,
          speed:lines[0],braking:!!vehicle.braking&&!this.safetyBrake,handbrake:vehicle.handbrake});
        return;
      }else if(isVillaRoadVehicle(this.state.seated)&&(this.panelTravelLocked(this.state.seated)||this.roadDoorOpen(this.state.seated)&&this.closeCarAt===Infinity&&this.exitCarAt===Infinity)){
        lines.push(zh?'收藏车库 · 请关好车门和舱盖':'Collection · Latch doors and lids');
      }
      const tour=this.state.roadTour;
      if (isVillaRoadVehicle(this.state.seated) && tour?.vehicle===this.state.seated && (tour.active || tour.phase==='arrived')) {
        lines.push(villaCabinGuidance(tour,zh,this.touchMode));
      } else if (vehicle.handbrake) lines.push(zh ? '紧急制动' : 'Emergency brake');
      else if (vehicle.braking && !this.safetyBrake) lines.push(Math.abs(vehicle.speed) > .05
        ? (zh ? '制动中' : 'Braking') : (zh ? '已停稳' : 'Stopped'));
      else if (vehicle.contact) lines.push(zh ? '前方有障碍，请减速调整' : 'Obstacle ahead — stop and adjust');
    }
    if (!lines.length) return;
    const x = (this.touchMode ? 12 : 24) + safe.left, y = this.touchMode ? hudTop + 47 * s : 108 + safe.top, w = this.touchMode ? 168 * s : 294;
    const lineHeight = this.touchMode ? 13 * s : 22, pad = this.touchMode ? 6 * s : 14;
    ctx.fillStyle = 'rgba(33,35,31,.76)'; this.rounded(ctx, x, y, w, pad * 2 + lines.length * lineHeight);
    const road = isVillaRoadVehicle(this.state.seated) || this.state.seated === 'scooter';
    ctx.textAlign = 'left';
    lines.forEach((line, i) => {
      const data = (i === 0 && road) || (i === 1 && isVillaPilotSeat(this.state.seated));
      const title = i === 0 && !data;
      const size = this.touchMode ? 11 * s : title ? 16 : 14;
      ctx.fillStyle = data ? '#eed6a3' : '#fff7e9';
      ctx.font = `${title ? 600 : 500} ${size}px ${data ? DATA_FONT : title ? TITLE_FONT : UI_FONT}`;
      ctx.fillText(line, x + pad, y + pad + (i + .5) * lineHeight, w - pad * 2);
    });
    ctx.textAlign = 'center';
  }

  private drawInteractionPrompt(ctx: CanvasRenderingContext2D) {
    if (this.mapOpen || this.terminal?.visible || this.helpOpen || this.state.seated || this.state.snookerActive || this.state.badminton.phase!=='idle' || (this.inElevator() && !this.elevatorAimButton()) || this.motion.offset > .001 || this.promptAlpha < .02) return;
    const target = this.hotspot(); if (!target || !this.scene) return;
    if (target.id.startsWith('bath-door-') && !target.anchor) { this.canvas.dataset.villaPrompt = ''; return; }
    // Hotspots describe where a visitor stands; badges belong on the actual prop,
    // not at that approach point (which can be behind the camera when close).
    const anchors: Partial<Record<VillaHotspot['id'], VillaPosition>> = {
      ...VILLA_TEA_ROOM_ANCHORS, badminton: {...VILLA_BADMINTON.rack,y:1.18},
      figures: { x: 2.58, y: 1.4, z: 6.45 }, replicas: { x: 9.15, y: 1.4, z: 2.72 },
      racing: { ...VILLA_RACING.seat, y: 1.3 }, gaming: { x: 7.05, y: 1.5, z: 3.7 },
      media: { ...VILLA_RACING.screen }, snooker: { ...VILLA_SNOOKER.center, y: VILLA_SNOOKER.height + .15 },
      fireplace: { x: -10, y: 1.35, z: .78 }, aquarium: { ...VILLA_AQUARIUM.anchor },
      scooter: { ...villaScooterAnchors(this.state.scooter).seat, y: villaScooterAnchors(this.state.scooter).seat.y + 1.15 },
      'wardrobe-master': { x: target.x, y: VILLA_WARDROBES[0].anchor.y, z: VILLA_WARDROBES[0].anchor.z },
      'fridge-freezer': { x: VILLA_FRIDGE_FREEZER.anchor.x, y: VILLA_FRIDGE_FREEZER.anchor.y, z: VILLA_FRIDGE_FREEZER.anchor.z },
      elevator: { x: VILLA_ELEVATOR.centerX, y: target.y + 1.45, z: VILLA_ELEVATOR.frontZ + .06 },
      faucet: { ...VILLA_FAUCET.outlet, y: 1.4 }, 'tea-bar': VILLA_TEA_BAR.anchor,
    };
    const seat = villaOutdoorSeat(this.state.outdoor, target.id) ?? villaRelaxSeat(target.id);
    const resolved = seat ? resolveVillaSeatPosition(seat, this.groundPosition()) : null;
    const pet = this.state.pets.pets.find(item => `pet-${item.id}` === target.id);
    const anchor = { ...(target.anchor ?? anchors[target.id] ?? (resolved ? { ...resolved, y: resolved.y + .85 }
      : pet ? { x: pet.x, y: pet.y + (pet.kind === 'parrot' ? .53 : .78), z: pet.z }
        : { x: target.x, y: target.y + 1.4, z: target.z })) };
    if (!target.anchor) anchor.y = Math.min(anchor.y, target.y + villaEyeHeight(this.motion) + .2);
    const point = this.scene.projectInteraction(anchor, this.width, this.height);
    if (!point) { if (this.canvas.dataset.villaPrompt !== '') this.canvas.dataset.villaPrompt = ''; return; }
    const zh = this.isZhLang(), s = this.touchMode ? this.uiScale() * .85 : 1, safe = this.safe();
    const roofLabel: [string, string] = this.state.home.clock.mode === 'real' || this.state.home.timeOfDay === 'evening' ? ['北望雪峰', 'View the northern peaks'] : ['切换天台傍晚', 'Rooftop evening'];
    const labels: Record<string, [string, string]> = { car: ['开门并入座', 'Open & sit'], pickup: ['开门并入座', 'Open & sit'], suv: ['开门并入座', 'Open & sit'], roadster:['开门并入座','Open & sit'], cabriolet:['开门并入座','Open & sit'], racing: ['开始拉力赛', 'Rally'], scooter: ['骑张雪 820RR', 'Ride 820RR'], snooker: ['打斯诺克', 'Play snooker'], elevator: ['呼叫电梯', 'Call lift'], figures: ['开关柜灯', 'Display lights'], replicas: ['开关射灯', 'Display lights'], fireplace: ['开关壁炉', 'Fireplace'], aquarium: ['喂鱼', 'Feed fish'], gaming: ['开关电脑', 'PC power'], media: ['切换信号', 'Screen input'], tea: ['喝茶', 'Have tea'], roof: roofLabel };
    const label = !target.id.startsWith('bath-door-') && this.time < this.toastUntil && this.toastTarget === target.id ? this.toast
      : labels[target.id]?.[zh ? 0 : 1] ?? (zh ? target.zh : target.name);
    if (this.canvas.dataset.villaPrompt !== target.id) this.canvas.dataset.villaPrompt = target.id;
    ctx.save(); ctx.globalAlpha = Math.min(1, this.promptAlpha) * .94; ctx.font = `500 ${14 * s}px ${UI_FONT}`; ctx.textBaseline = 'middle';
    const maxWidth = Math.max(90 * s, Math.min(440 * s, this.width - 32 - safe.left - safe.right));
    const lines = wrapVillaTouchHint(label, maxWidth - 54 * s, text => ctx.measureText(text).width);
    const width = Math.min(maxWidth, Math.max(...lines.map(line => ctx.measureText(line).width)) + 54 * s), height = (18 + 16 * lines.length) * s;
    const x = Math.max(16 + safe.left, Math.min(this.width - width - 16 - safe.right, point.x - width / 2));
    const y = Math.max(112 + safe.top, Math.min(this.height - 110 - safe.bottom - height, point.y - height / 2));
    ctx.fillStyle = 'rgba(32,39,33,.82)'; this.rounded(ctx, x, y, width, height, 7 * s);
    ctx.strokeStyle = 'rgba(241,239,215,.62)'; ctx.lineWidth = s; ctx.beginPath(); ctx.roundRect(x + 6 * s, y + (height - 22 * s) / 2, 22 * s, 22 * s, 4 * s); ctx.stroke();
    ctx.fillStyle = '#eed6a3'; ctx.font = `500 ${14 * s}px ${DATA_FONT}`; ctx.textAlign = 'center';
    ctx.fillText(this.touchMode ? '·' : 'E', x + 17 * s, y + height / 2);
    ctx.fillStyle = '#fff7e9'; ctx.font = `500 ${14 * s}px ${UI_FONT}`;
    ctx.textAlign = 'left'; lines.forEach((line, i) => ctx.fillText(line, x + 36 * s, y + height / 2 + (i - (lines.length - 1) / 2) * 16 * s)); ctx.restore();
  }

  private drawMap(ctx: CanvasRenderingContext2D) {
    drawVillaMapPanel(ctx, this.width, this.height, {
      zh: this.isZhLang(),
      dark: this.isDarkTheme(),
      compact: this.compactHud(),
      touchMode: this.touchMode,
      scale: this.uiScale(),
      mapFloor: this.mapFloor,
      panel: this.panelRect(),
      close: this.closeButton(),
      tabs: this.mapTabs(),
      position: this.position,
      yaw: isVillaPilotSeat(this.state.seated)?-this.pilotFlight().heading:this.state.seated==='jet-cabin'?this.yaw-this.state.jet.heading:this.state.seated==='grand-jet-cabin'?this.yaw-this.state.grandJet.heading:
        isVillaRoadVehicle(this.state.seated) && this.state.roadTour.active ? Math.PI+this.roadState(this.state.seated).yaw : this.yaw,
      apronGuide:this.onApronMap(),
      journey: this.state.roadTour.active && this.state.roadTour.destination ? {destination:this.state.roadTour.destination,points:this.state.roadTour.mapPath} : undefined,
      state: this.state,
    });
  }

  destroy() {
    this.feeders.dispose();
    this.teaDialog?.destroy();this.teaDialog=null;
    this.holidayGuide?.close();this.holidayControls?.remove();this.saveGarden();
    this.grandBook?.close();this.passage?.cancel();this.garageDialog?.close();this.decorDialog?.close();this.reading?.close();this.libraryDialog?.destroy();this.libraryDialog=null;
    this.terminal?.destroy(); this.terminal = null;
    this.useButton?.destroy();
    super.destroy(); this.audio.close(); this.scene?.dispose(); this.scene = null; this.unlock();
    this.telemetry.clear(this.canvas.dataset);
    if (this.oldAriaLabel == null) this.canvas.removeAttribute('aria-label'); else this.canvas.setAttribute('aria-label', this.oldAriaLabel);
  }
}
