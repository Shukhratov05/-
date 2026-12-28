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
  /** Player the debtor owes (rent, card payment); null when the debt is to the bank. */
  creditorId?: string | null;
  fastStart?: boolean;
  turnTimerSec?: number;
  turnDeadlineAt?: number | null;
  lastCard: EventCard | null;
  lastCombo: RareComboInfo | null;
  lastSoundEvent: GameSoundEvent | null;
  lastDiceRollSeq?: number;
  chanceDeckOrder?: number[];
  treasuryDeckOrder?: number[];
  winnerId: string | null;
  /** Set when the host finished the match early by net worth (no ranked points) */
  endedEarly?: boolean;
  parkingPool: number;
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
