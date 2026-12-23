import type { WishId } from './wishes';
import type { MotifId } from './drawer';
import type { AppearanceRecipe, CharacterPresetId, SavedLook } from './appearance';
import type { DesignPlacement, DrawerDesign, DrawerState } from './drawer';
import type { ItemCatalogId, OwnedItem, PlacedItem, ShellLayout } from '../room/catalog';
import type {
  ActiveRoutine,
  GardenBoxState,
  InvitationKind,
  LifeState,
  PetCoat,
  PetSpecies,
  PetStatus,
  PetTemperament,
  RoutineKind,
  TinRoofTune,
} from './life';

export const SCHEMA_VERSION = 1 as const;

export type TradeId = 'baker' | 'stitcher' | 'gardener';
export type ActivityKind = 'errand' | 'work_order' | 'practice' | 'nap';
export type ActivityMode = 'away' | 'home';
export type HomeShellId = 'mesquite_cottage' | 'brick_street_loft' | 'creekside_cabin';
export type PresetId = CharacterPresetId;
export type CardiganColor = 'mesquite' | 'brick';
export type ChairSpot = 'window' | 'hearth';

export type LoafShape = 'round' | 'long';
export type LoafDoughColor = 'honey' | 'rye' | 'oat';
export type LoafBakeColor = 'golden' | 'deep' | 'pale';
export type StrokeDepth = 'shallow' | 'deep';
export type NormPoint = [number, number];

export interface LoafStroke {
  points: NormPoint[];
  depth: StrokeDepth;
}

export interface LoafRecipe {
  id: string;
  shape: LoafShape;
  doughColor: LoafDoughColor;
  bakeColor: LoafBakeColor;
  strokes: LoafStroke[];
  bakedAt: number;
}

export type LoafResponseOutcome = 'saved_slice_plate' | 'wrapped_heel' | 'cat_claims_sun';

export interface ExtraPlateState {
  loafId: string;
  outcome: LoafResponseOutcome;
  line: string;
  loaf: LoafRecipe;
  resolvedAt: number;
}

export interface PendingInvitation {
  id: string;
  kind: InvitationKind;
  loafId: string;
  loaf: LoafRecipe;
  anchor: 'table' | 'chime' | 'chair';
  createdAt: number;
  dueAt: number;
  seed: number;
  payloadLabel?: string;
  fabricColors?: [string, string];
  tuneId?: string;
}

export interface NotebookEntry {
  id: string;
  invitationId: string;
  kind: InvitationKind;
  outcome: LoafResponseOutcome;
  line: string;
  loaf: LoafRecipe;
  resolvedAt: number;
  pinned: boolean;
  payloadLabel?: string;
}

export interface Clock {
  now(): number;
  monotonic(): number;
}

export interface RngResult {
  value: number;
  nextCalls: number;
}

export interface Meters {
  stamina: number;
  fullness: number;
  joy: number;
}

export interface ClockRemainders {
  staminaRemainderMs: number;
  fullnessRemainderMs: number;
  joyRemainderMs: number;
}

export interface CostReceipt {
  stamina: number;
  fullness: number;
  coins: number;
}

export interface RewardReceipt {
  coins: number;
  xp: number;
  version: number;
}

export interface ActivitySlot {
  id: string;
  kind: ActivityKind;
  trade: TradeId;
  status: 'active';
  startedAt: number;
  finishesAt: number;
  undoUntil: number;
  costReceipt: CostReceipt;
  reward: RewardReceipt;
  mode?: ActivityMode;
  staminaRestore?: number;
}

export interface SaveHeader {
  schemaVersion: typeof SCHEMA_VERSION;
  saveId: string;
  revision: number;
  lastSettledAt: number;
  remainders: ClockRemainders;
  seed: number;
  rngCalls: number;
}

export interface ResidentState {
  name: string;
  presetId: PresetId;
  cardiganColor: CardiganColor;
  meters: Meters;
  skills: Record<TradeId, number>;
  appearance: AppearanceRecipe;
  savedLooks: SavedLook[];
  mirrorDraft: AppearanceRecipe | null;
}

export interface HomeState {
  shellId: HomeShellId;
  movedIn: boolean;
  chairSpot: ChairSpot;
  latestLoaf: LoafRecipe | null;
  extraPlate: ExtraPlateState | null;
  drawer: DrawerState;
  inventory: OwnedItem[];
  layouts: Record<HomeShellId, ShellLayout>;
  unlockedMilestones: string[];
  activeTrade: TradeId;
  life: LifeState;
}

export interface HistoryState {
  settledActionIds: string[];
  settledEventIds: string[];
  pendingInvitation: PendingInvitation | null;
  returnedOffer: LoafRecipe | null;
  notebook: NotebookEntry[];
  savedLoaves: LoafRecipe[];
  recentOutcomes: LoafResponseOutcome[];
  firstLoafResponded: boolean;
}

export interface SettingsState {
  soundEnabled: boolean;
  reducedMotion: boolean;
  lightOverride: 'auto' | 'dawn' | 'noon' | 'afternoon' | 'dusk' | 'night';
}

/** Pure JSON-serializable game state grouped per §10 save specification. */
export interface PorchlightState {
  header: SaveHeader;
  resident: ResidentState;
  coins: number;
  home: HomeState;
  activity: ActivitySlot | null;
  history: HistoryState;
  settings: SettingsState;
}

interface CommandBase {
  actionId: string;
  expectedRevision: number;
  now: number;
  visibleElapsed?: number;
}

export interface StartErrandCommand extends CommandBase {
  type: 'start_errand';
  trade?: TradeId;
  activityId?: string;
  mode?: ActivityMode;
}

export interface StartWorkOrderCommand extends CommandBase {
  type: 'start_work_order';
  trade?: TradeId;
  activityId?: string;
  mode?: ActivityMode;
}

export interface StartPracticeCommand extends CommandBase {
  type: 'start_practice';
  trade?: TradeId;
  activityId?: string;
  mode?: ActivityMode;
}

export interface StartNapCommand extends CommandBase {
  type: 'start_nap';
  activityId?: string;
}

export interface EatFavoriteMealCommand extends CommandBase {
  type: 'eat_favorite_meal';
}

export interface SwitchTradeCommand extends CommandBase {
  type: 'switch_trade';
  trade: TradeId;
}

export interface BuyItemCommand extends CommandBase {
  type: 'buy_item';
  catalogId: ItemCatalogId;
  itemId?: string;
  color?: string;
}

export interface RecolorItemCommand extends CommandBase {
  type: 'recolor_item';
  itemId: string;
  color: string;
}

export interface CommitRoomLayoutCommand extends CommandBase {
  type: 'commit_room_layout';
  shellId?: HomeShellId;
  placements: PlacedItem[];
}

export interface SwitchShellCommand extends CommandBase {
  type: 'switch_shell';
  shellId: HomeShellId;
}

export interface StepRoutineCommand extends CommandBase {
  type: 'step_routine';
  lightKey?: SettingsState['lightOverride'];
  forcedKind?: RoutineKind;
}

export interface RespondPreferenceSuggestionCommand extends CommandBase {
  type: 'respond_preference_suggestion';
  accept: boolean;
}

export interface ClearUsualPreferenceCommand extends CommandBase {
  type: 'clear_usual_preference';
  kind?: RoutineKind;
}

export interface SaveTuneCommand extends CommandBase {
  type: 'save_tune';
  tune: TinRoofTune;
}

export interface UpdateGardenCommand extends CommandBase {
  type: 'update_garden';
  pots: GardenBoxState['pots'];
  waterSlots: number[];
  harvest?: boolean;
  bloomLabel?: string;
}

export interface ConfigurePetCommand extends CommandBase {
  type: 'configure_pet';
  status?: PetStatus;
  species?: PetSpecies;
  name?: string;
  coat?: PetCoat;
  collarColor?: string;
  temperament?: PetTemperament;
  favoriteSpot?: 'window_chair' | 'rug' | 'hearth';
}

export interface PetCompanionCommand extends CommandBase {
  type: 'pet_companion';
}

export interface LeaveInvitationCommand extends CommandBase {
  type: 'leave_invitation';
  kind: InvitationKind;
  invitationId?: string;
  payloadLabel?: string;
  fabricColors?: [string, string];
  tuneId?: string;
  loafId?: string;
}

export interface SetPorchLightMotifCommand extends CommandBase {
  type: 'set_porch_light_motif';
  motifId: string | null;
}

export interface UpdateSettingsCommand extends CommandBase {
  type: 'update_settings';
  soundEnabled?: boolean;
  reducedMotion?: boolean;
  lightOverride?: SettingsState['lightOverride'];
  rainEnabled?: boolean;
}

export interface UndoActivityCommand extends CommandBase {
  type: 'undo_activity';
}

export interface RecallActivityCommand extends CommandBase {
  type: 'recall_activity';
}

export interface EatFreeToastCommand extends CommandBase {
  type: 'eat_free_toast';
}

export interface PlayTogetherCommand extends CommandBase {
  type: 'play_together';
}

export interface SettleCommand extends CommandBase {
  type: 'settle';
}

export interface MoveInCommand extends CommandBase {
  type: 'move_in';
  /** A look put together on the welcome card. */
  appearance?: AppearanceRecipe;
  name: string;
  presetId?: PresetId;
  cardiganColor: CardiganColor;
  shellId?: HomeShellId;
}

export interface UpdateLookCommand extends CommandBase {
  type: 'update_look';
  name?: string;
  cardiganColor?: CardiganColor;
}

export interface SwapChairSpotCommand extends CommandBase {
  type: 'swap_chair_spot';
  spot?: ChairSpot;
}

export interface BakeLoafCommand extends CommandBase {
  type: 'bake_loaf';
  loafId?: string;
  shape: LoafShape;
  doughColor: LoafDoughColor;
  bakeColor: LoafBakeColor;
  strokes: LoafStroke[];
  eatNow?: boolean;
}

export interface LeaveItOutCommand extends CommandBase {
  type: 'leave_it_out';
  invitationId?: string;
  loafId?: string;
}

export interface PickUpInvitationCommand extends CommandBase {
  type: 'pick_up_invitation';
  reason?: 'picked_up' | 'target_removed';
}

export interface DeleteNotebookEntryCommand extends CommandBase {
  type: 'delete_notebook_entry';
  entryId: string;
}

export interface TogglePinNotebookEntryCommand extends CommandBase {
  type: 'toggle_pin_notebook_entry';
  entryId: string;
}

export interface ReplayNotebookEntryCommand extends CommandBase {
  type: 'replay_notebook_entry';
  entryId: string;
}

export interface UpdateAppearanceCommand extends CommandBase {
  type: 'update_appearance';
  appearance: AppearanceRecipe;
}

export interface SaveMirrorDraftCommand extends CommandBase {
  type: 'save_mirror_draft';
  draft: AppearanceRecipe;
}

export interface DiscardMirrorDraftCommand extends CommandBase {
  type: 'discard_mirror_draft';
}

export interface SaveLookCommand extends CommandBase {
  type: 'save_look';
  lookId?: string;
  label: string;
  appearance: AppearanceRecipe;
}

export interface DeleteSavedLookCommand extends CommandBase {
  type: 'delete_saved_look';
  lookId: string;
}

export interface OpenDrawerCommand extends CommandBase {
  type: 'open_drawer';
}

export interface UnlockAllMotifsCommand extends CommandBase {
  type: 'unlock_all_motifs';
}

export interface GrantWishCommand extends CommandBase {
  type: 'grant_wish';
  wish: WishId;
}

export interface ClaimGoalCommand extends CommandBase {
  type: 'claim_goal';
  goalId: WishId;
}

export interface UpsertDesignCommand extends CommandBase {
  type: 'upsert_design';
  design: DrawerDesign;
}

export interface CloneDesignCommand extends CommandBase {
  type: 'clone_design';
  designId: string;
  newId?: string;
}

export interface PlaceDesignCommand extends CommandBase {
  type: 'place_design';
  placement: DesignPlacement;
}

export interface UpdatePlacementCommand extends CommandBase {
  type: 'update_placement';
  placement: DesignPlacement;
}

export interface RemovePlacementCommand extends CommandBase {
  type: 'remove_placement';
  placementId: string;
}

export interface DeleteDesignEverywhereCommand extends CommandBase {
  type: 'delete_design_everywhere';
  designId: string;
}

export type Command =
  | StartErrandCommand
  | StartWorkOrderCommand
  | StartPracticeCommand
  | StartNapCommand
  | UndoActivityCommand
  | RecallActivityCommand
  | EatFreeToastCommand
  | EatFavoriteMealCommand
  | PlayTogetherCommand
  | SwitchTradeCommand
  | BuyItemCommand
  | RecolorItemCommand
  | CommitRoomLayoutCommand
  | SwitchShellCommand
  | StepRoutineCommand
  | RespondPreferenceSuggestionCommand
  | ClearUsualPreferenceCommand
  | SaveTuneCommand
  | UpdateGardenCommand
  | ConfigurePetCommand
  | PetCompanionCommand
  | LeaveInvitationCommand
  | SetPorchLightMotifCommand
  | UpdateSettingsCommand
  | SettleCommand
  | MoveInCommand
  | UpdateLookCommand
  | SwapChairSpotCommand
  | BakeLoafCommand
  | LeaveItOutCommand
  | PickUpInvitationCommand
  | DeleteNotebookEntryCommand
  | TogglePinNotebookEntryCommand
  | ReplayNotebookEntryCommand
  | UpdateAppearanceCommand
  | SaveMirrorDraftCommand
  | DiscardMirrorDraftCommand
  | SaveLookCommand
  | DeleteSavedLookCommand
  | OpenDrawerCommand
  | UnlockAllMotifsCommand
  | GrantWishCommand
  | ClaimGoalCommand
  | UpsertDesignCommand
  | CloneDesignCommand
  | PlaceDesignCommand
  | UpdatePlacementCommand
  | RemovePlacementCommand
  | DeleteDesignEverywhereCommand;

export type PresentationEvent =
  | {
      type: 'activity_started';
      activityId: string;
      kind: ActivityKind;
      trade: TradeId;
      finishesAt: number;
      cost: CostReceipt;
    }
  | {
      type: 'activity_completed';
      activityId: string;
      kind: ActivityKind;
      trade: TradeId;
      reward: RewardReceipt;
    }
  | {
      type: 'activity_undone';
      activityId: string;
      refund: CostReceipt;
    }
  | {
      type: 'activity_recalled';
      activityId: string;
      refund: CostReceipt;
    }
  | {
      type: 'meal_eaten';
      kind: 'free_toast' | 'favorite_meal';
      staminaGained: number;
      fullnessGained: number;
      joyGained?: number;
      coinsSpent?: number;
    }
  | {
      type: 'played_together';
      joyGained: number;
    }
  | {
      type: 'meters_updated';
      meters: Meters;
    }
  | {
      type: 'moved_in';
      name: string;
      presetId: PresetId;
      cardiganColor: CardiganColor;
      shellId?: HomeShellId;
    }
  | {
      type: 'look_updated';
      name: string;
      cardiganColor: CardiganColor;
    }
  | {
      type: 'chair_moved';
      spot: ChairSpot;
    }
  | {
      type: 'loaf_baked';
      loaf: LoafRecipe;
      ateSlice: boolean;
      staminaGained: number;
      fullnessGained: number;
      joyGained: number;
    }
  | {
      type: 'invitation_left';
      invitation: PendingInvitation;
    }
  | {
      type: 'invitation_returned';
      invitationId: string;
      loaf: LoafRecipe;
      reason: 'picked_up' | 'target_removed';
    }
  | {
      type: 'invitation_resolved';
      entry: NotebookEntry;
      extraPlate: ExtraPlateState;
    }
  | {
      type: 'invitation_replayed';
      entry: NotebookEntry;
    }
  | {
      type: 'appearance_updated';
      appearance: AppearanceRecipe;
    }
  | {
      type: 'mirror_draft_saved';
      draft: AppearanceRecipe;
    }
  | {
      type: 'look_saved';
      look: SavedLook;
    }
  | {
      type: 'look_deleted';
      lookId: string;
    }
  | {
      type: 'drawer_opened';
      unlockedMotifs: string[];
    }
  | {
      type: 'design_saved';
      design: DrawerDesign;
    }
  | {
      type: 'design_placed';
      placement: DesignPlacement;
    }
  | {
      type: 'design_deleted';
      designId: string;
      removedSourceId: string | null;
      removedPlacements: number;
    }
  | {
      type: 'milestone_unlocked';
      trade: TradeId;
      xp: number;
      label: string;
    }
  | {
      type: 'item_purchased';
      item: OwnedItem;
      price: number;
    }
  | {
      type: 'layout_updated';
      shellId: HomeShellId;
      placedCount: number;
    }
  | {
      type: 'shell_switched';
      shellId: HomeShellId;
      returnedItemIds: string[];
    }
  | {
      type: 'nap_woken';
      activityId: string;
      staminaGained: number;
      early: boolean;
    }
  | {
      type: 'routine_started';
      routine: ActiveRoutine;
    }
  | {
      type: 'porch_light_unlocked';
      displayedCreationsCount: number;
    }
  | {
      type: 'garden_harvested';
      herbs: string[];
      bloomLabel: string;
    }
  | {
      type: 'tune_saved';
      tune: TinRoofTune;
    }
  | {
      type: 'wish_granted';
      wish: WishId;
      coins: number;
      motifId: MotifId | null;
    }
  | {
      type: 'goal_ready';
      goalId: WishId;
    }
  | {
      type: 'goal_completed';
      goalId: WishId;
      coins: number;
      xp: number;
    }
  | {
      type: 'level_up';
      level: number;
      rank: string;
      unlocks: readonly string[];
    }
  | {
      type: 'pet_updated';
      status: PetStatus;
      species: PetSpecies;
      name: string;
      bond: number;
    };

export interface AdvanceResult {
  state: PorchlightState;
  events: PresentationEvent[];
  changed: boolean;
}

export type RejectionReason =
  | 'stale_revision'
  | 'duplicate_action'
  | 'slot_busy'
  | 'insufficient_stamina'
  | 'insufficient_fullness'
  | 'insufficient_coins'
  | 'invalid_layout'
  | 'no_active_activity'
  | 'undo_expired'
  | 'invalid_command';

export type ApplyResult =
  | { ok: true; state: PorchlightState; events: PresentationEvent[] }
  | { ok: false; reason: RejectionReason; detail?: string; state: PorchlightState; events: [] };
