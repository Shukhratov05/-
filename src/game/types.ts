export type GameMode = 'bots' | 'friends';
export type ShellState = 'title' | 'playing' | 'paused' | 'gameover';
export type MonopolyEditionId = 'world' | 'classic_ru' | 'banking' | 'speed';

export type TileKind =
  | 'corner_go'
  | 'corner_jail'
  | 'corner_parking'
  | 'corner_goto_jail'
  | 'property'
  | 'station'
  | 'utility'
  | 'chance'
  | 'treasury'
  | 'tax';

export type DistrictColor =
  | 'brown'
  | 'lightblue'
  | 'pink'
  | 'orange'
  | 'red'
  | 'yellow'
  | 'green'
  | 'darkblue';

export interface CityPhotoSpec {
  atlas: string;
  col: 0 | 1;
  row: 0 | 1;
  landmark?: string;
  /** Whose photo it is: other cities may borrow it, but not its caption. */
  city?: string;
}

export interface BoardTile {
  id: number;
  name: string;
  shortName: string;
  country?: string;
  photo?: CityPhotoSpec;
  kind: TileKind;
  group?: DistrictColor;
  price: number;
  houseCost?: number;
  rents?: number[]; // [base, 1 house, 2 houses, 3 houses, 4 houses, hotel]
  taxAmount?: number;
  gridRow: number; // 0..10
  gridCol: number; // 0..10
  side: 'bottom' | 'left' | 'top' | 'right' | 'corner';
}

export interface EditionDefinition {
  id: MonopolyEditionId;
  name: string;
  shortName: string;
  tagline: string;
  ruleTwist: string;
  currencySymbol: string;
  startingMoney: number;
  goSalary: number;
  rentMultiplier: number;
  accentHex: string;
  tiles: BoardTile[];
  chanceCards: EventCard[];
  treasuryCards: EventCard[];
}

export type ShopCategory =
  | 'theme'
  | 'board'
  | 'token'
  | 'dice'
  | 'frame'
  | 'background'
  | 'emoji';

export type ItemRarity = 'standard' | 'rare' | 'epic' | 'seasonal';

export type BoardSculptureStyle =
  | 'table'
  | 'tower'
  | 'pagoda'
  | 'pyramid'
  | 'crystal'
  | 'bank_dome'
  | 'compass'
  | 'spire'
  | 'volcano';

export interface Board3DTheme {
  slabHex: string;
  innerHex: string;
  tileBgHex: string;
  trimHex: string;
  sculpture: BoardSculptureStyle;
}

export interface ShopItem {
  id: string;
  category: ShopCategory;
  name: string;
  description: string;
  price: number;
  seasonalCost?: number;
  rarity: ItemRarity;
  accentHex: string;
  secondaryHex: string;
  isSeasonal?: boolean;
  previewImage?: string;
  effectLabel?: string;
  board3D?: Board3DTheme;
}

export interface EquippedLoadout {
  theme?: string;
  board: string;
  token: string;
  dice: string;
  frame: string;
  background: string;
}

export type SharedBotGameId = 'monopoly' | 'mafia' | 'crocodile' | 'durak';

export interface SharedGameStats {
  games: number;
  wins: number;
  coinsEarned: number;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  rewardCoins: number;
  target: number;
  metric:
    | 'propertiesBought'
    | 'doublesRolled'
    | 'housesBuilt'
    | 'friendsWins'
    | 'botWins'
    | 'itemsOwned'
    | 'totalCoinsEarned'
    | 'sharedBotGames';
}

export interface DailyRewardDay {
  day: number;
  coins: number;
  seasonalPoints: number;
  label: string;
  bonusItemId?: string;
}

export interface PlayerProfile {
  userId: string;
  displayName: string;
  username: string;
  telegramId?: string;
  avatarUrl?: string;
  coins: number;
  seasonalPoints: number;
  rankedPoints: number; // Strictly earned from games with friends only
  friendsWins: number;
  friendsGames: number;
  botWins: number;
  botGames: number;
  ownedItems: string[];
  equipped: EquippedLoadout;
  claimedAchievements: string[];
  stats: {
    propertiesBought: number;
    doublesRolled: number;
    housesBuilt: number;
    totalCoinsEarned: number;
  };
  sharedBotStats: Record<SharedBotGameId, SharedGameStats>;
  dailyStreak: number;
  lastDailyClaimDate: string | null; // YYYY-MM-DD
  claimedSeasonalMilestones: string[];
}

export interface LeaderboardEntry {
  userId: string;
  displayName: string;
  username: string;
  avatarUrl?: string;
  frameId: string;
  tokenId: string;
  rankedPoints: number;
  friendsWins: number;
  friendsGames: number;
  sharedBotGames: number;
}

export type RareComboType =
  | 'none'
  | 'double'
  | 'double_one'
  | 'double_six'
  | 'lucky_seven'
  | 'triple_double';

export interface RareComboInfo {
  type: RareComboType;
  title: string;
  subtitle: string;
  bonusCash: number;
  diceSkinId: string;
  playerId: string;
  playerName: string;
  dice: [number, number];
  timestamp: number;
}

export interface GamePlayer {
  id: string;
  name: string;
  isBot: boolean;
  avatarUrl?: string;
  color: string;
  money: number;
  position: number;
  inJail: boolean;
  jailTurns: number;
  jailFreeCards: number;
  bankrupt: boolean;
  equipped: EquippedLoadout;
  matchStats: {
    propertiesBought: number;
    doublesRolled: number;
    housesBuilt: number;
    rentCollected: number;
  };
}

export interface TileOwnership {
  ownerId: string;
  houses: number; // 0..4 houses, 5 = hotel
  mortgaged: boolean;
}

export interface EventCard {
  id: string;
  deck: 'chance' | 'treasury';
  title: string;
  description: string;
  cashDelta?: number;
  moveTo?: number;
  moveSteps?: number;
  collectFromEach?: number;
  payEach?: number;
  jailFree?: boolean;
  goToJail?: boolean;
  /** Move ahead to the nearest station (airport); its owner gets double rent. */
  moveToNearest?: 'station';
  /** Repairs: pay this much for each house (levels 1-4) and each hotel the player owns. */
  repairPerHouse?: number;
  repairPerHotel?: number;
}

/** A card turned over during the current throw (a card can lead to another one). */
export interface DrawnCardRecord {
  card: EventCard;
  playerId: string;
  /** What it brought or cost that player, the salary on the way included. */
  cash: number;
}

export type TurnPhase =
  | 'awaiting_roll'
  | 'awaiting_buy'
  | 'awaiting_auction'
  | 'awaiting_debt'
  | 'awaiting_end_turn'
  | 'game_over';

export interface TradeOffer {
  id: string;
  fromPlayerId: string;
  toPlayerId: string;
  offerTileIds: number[];
  requestTileIds: number[];
  offerMoney: number;
  requestMoney: number;
  offerJailCards: number;
  requestJailCards: number;
  createdAt: number;
}

export type GameSoundEffectType =
  | 'property_buy'
  | 'monopoly_complete'
  | 'build_house'
  | 'build_hotel'
  | 'mortgage'
  | 'redeem'
  | 'jail_enter'
  | 'jail_exit'
  | 'income_salary'
  | 'rent_received'
  | 'rent_paid'
  | 'tax_paid'
  | 'card_draw'
  | 'auction_start'
  | 'auction_bid'
  | 'auction_pass'
  | 'auction_win'
  | 'bankruptcy'
  | 'turn_change';

export interface GameSoundEvent {
  id: string;
  type: GameSoundEffectType;
  actorId?: string;
  beneficiaryId?: string;
  amount?: number;
  step?: number;
  timestamp: number;
}

export interface AuctionState {
  tileId: number;
  currentBid: number;
  highestBidderId: string | null;
  activeBidderIds: string[];
  turnBidderIndex: number;
  minIncrement: number;
  bidsCount: number;
}

export interface GameLogEntry {
  id: string;
  text: string;
  tone: 'info' | 'cash' | 'combo' | 'alert';
  timestamp: number;
}

export interface MonopolyGameState {
  id: string;
  mode: GameMode;
  editionId: MonopolyEditionId;
  currencySymbol: string;
  rentMultiplier: number;
  goSalary: number;
  turnNumber: number;
  currentPlayerIndex: number;
  phase: TurnPhase;
  players: GamePlayer[];
  ownership: Record<number, TileOwnership>;
  lastDice: [number, number] | null;
  consecutiveDoubles: number;
  pendingTileId: number | null;
  auction: AuctionState | null;
  pendingTrade?: TradeOffer | null;
  debtorId?: string | null;
  /** The debt comes from buying this street on credit: it can still be called off (street goes to auction). */
  purchaseDebtTileId?: number | null;
  /** Player the debtor owes (rent, card payment); null when the debt is to the bank. */
  creditorId?: string | null;
  fastStart?: boolean;
  turnTimerSec?: number;
  turnDeadlineAt?: number | null;
  lastCard: EventCard | null;
  /** All cards of the current throw, kept for the table even after one has moved the figure on. */
  draws?: DrawnCardRecord[];
  drawnAt?: number;
  lastCombo: RareComboInfo | null;
  lastSoundEvent: GameSoundEvent | null;
  lastDiceRollSeq?: number;
  chanceDeckOrder?: number[];
  treasuryDeckOrder?: number[];
  winnerId: string | null;
  /** Set when the host finished the match early by net worth (no ranked points) */
  endedEarly?: boolean;
  parkingPool: number;
  /**
   * House rules on top of the board game. Missing means all on (matches
   * created before the rules became switchable).
   */
  houseRules?: HouseRules;
  /** The match ends by net worth after this many rounds; 0 or missing = no limit. */
  maxRounds?: number;
  /** Bot strength for this match (missing = normal). */
  botLevel?: BotLevel;
  /** Money everybody started with (missing = the edition's): bots keep a part of it aside. */
  startingMoney?: number;
  /** Net worth of each player at the start of every round (for the final chart). */
  worthHistory?: Record<string, number[]>;
  /** Bot trade offers already made: `${botId}:${tileId}` -> round, so bots don't repeat them every turn. */
  botTradeAttempts?: Record<string, number>;
  /** More players short of cash (a card made everyone pay); they settle one after another. */
  debtQueue?: Array<{ debtorId: string; creditorId: string | null }>;
  /** The third failed try in jail: this roll is walked once the fine is paid. */
  jailExitRoll?: number | null;
  /** Streets of players who went bankrupt to the bank, waiting to be auctioned. */
  bankAuctionQueue?: number[];
  /** After the running auctions the current player starts their turn (the previous one gave up). */
  rollAfterAuction?: boolean;
  /** Decks whose jail pass is in some player's hand. */
  jailPassesOut?: string[];
  /** Set only while a card's "double rent" landing resolves. */
  nextRentMultiplier?: number;
  logs: GameLogEntry[];
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  frameId: string;
  text?: string;
  emojiId?: string;
  timestamp: number;
}

export interface RoomMember {
  userId: string;
  displayName: string;
  avatarUrl?: string;
  isBot: boolean;
  ready: boolean;
  equipped: EquippedLoadout;
}

export interface MultiplayerRoom {
  code: string;
  hostId: string;
  name: string;
  editionId: MonopolyEditionId;
  fastStart?: boolean;
  turnTimerSec?: number;
  /** Rule set and length chosen by the host. */
  matchRules?: MatchRules;
  /** Bot matches: bots act at the faster pace. */
  botsFast?: boolean;
  status: 'lobby' | 'playing' | 'finished';
  /** Private server-side match against bots (not joinable, not listed) */
  solo?: boolean;
  members: RoomMember[];
  connectedUserIds?: string[];
  gameState: MonopolyGameState | null;
  chat: ChatMessage[];
  createdAt: number;
  updatedAt?: number;
}

export interface ActiveRoomSummary {
  code: string;
  name: string;
  editionId: MonopolyEditionId;
  status: 'lobby' | 'playing';
  playersCount: number;
  turnNumber: number;
  isMyTurn: boolean;
  /** Private match against bots */
  solo?: boolean;
}

/** Optional house rules; the classic board game has them all off. */
export interface HouseRules {
  /** Taxes and fines go to a pot that whoever stops on Free Parking takes. */
  parkingJackpot: boolean;
  /** +500 for stopping exactly on Start. */
  exactGoBonus: boolean;
  /** Cash bonuses for lucky dice (6-6, 1-1, sevens and so on). */
  diceBonuses: boolean;
  /** Unbought streets go to auction (missing = yes). */
  auctions?: boolean;
  /** 10% fee on mortgaged streets received in a trade (missing = no). */
  mortgageFee?: boolean;
}

/** Match settings picked before a game: rule set, length, bots, house rules. */
export interface MatchRules {
  /** Classic board-game rules (no house rules). */
  classicRules: boolean;
  /** Rounds before the match ends by net worth; 0 = no limit. */
  maxRounds: number;
  /** Bot strength. */
  botLevel: BotLevel;
  /** Bots in a match against bots (1-3). */
  botCount: number;
  /** Unbought streets go to auction. */
  auctions: boolean;
  /** 10% fee when a mortgaged street changes hands in a trade. */
  mortgageFee: boolean;
  /** Starting money: 0.5, 1 or 1.5 of the edition's. */
  startMoneyFactor: number;
}

export type BotLevel = 'easy' | 'normal' | 'hard';

export const DEFAULT_MATCH_RULES: MatchRules = {
  classicRules: false,
  maxRounds: 30,
  botLevel: 'normal',
  botCount: 3,
  auctions: true,
  mortgageFee: false,
  startMoneyFactor: 1,
};

/** Allowed round limits, shortest first (0 = no limit). */
export const MATCH_ROUND_OPTIONS = [15, 30, 0] as const;

/** Keeps only known values (input from the network or storage). */
export function sanitizeMatchRules(raw: unknown): MatchRules {
  const r = (raw ?? {}) as Partial<Record<keyof MatchRules, unknown>>;
  const rounds = Number(r.maxRounds);
  const bots = Number(r.botCount);
  const money = Number(r.startMoneyFactor);
  return {
    classicRules: r.classicRules === true,
    maxRounds: (MATCH_ROUND_OPTIONS as readonly number[]).includes(rounds) ? rounds : DEFAULT_MATCH_RULES.maxRounds,
    botLevel: r.botLevel === 'easy' || r.botLevel === 'hard' ? r.botLevel : 'normal',
    botCount: bots === 1 || bots === 2 ? bots : 3,
    auctions: r.auctions !== false,
    mortgageFee: r.mortgageFee === true,
    startMoneyFactor: money === 0.5 || money === 1.5 ? money : 1,
  };
}

