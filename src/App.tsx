import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FriendsLobbyModal } from './components/FriendsLobbyModal';
import { GameArena } from './components/GameArena';
import { HubOverlay, HubTab } from './components/HubOverlay';
import { TitleScreen } from './components/TitleScreen';
import { createDefaultProfile } from './game/economyEngine';
import {
  DEFAULT_BOT_PROFILES,
  acceptTrade,
  buildHouse,
  buildHouseRound,
  buyCurrentProperty,
  cancelCreditPurchase,
  botActionDelayMs,
  botProposeTrade,
  chooseBotAction,
  createInitialGameState,
  declareBankruptcy,
  declareEarlyFinishByNetWorth,
  declineCurrentProperty,
  declineTrade,
  endTurn,
  passAuction,
  payJailBail,
  placeAuctionBid,
  proposeTrade,
  refreshPlayerColors,
  rollDiceAndMove,
  sellHouse,
  toggleMortgage,
  useJailFreeCard,
  type ProposeTradeInput,
} from './game/monopolyEngine';
import type {
  ActiveRoomSummary,
  ChatMessage,
  MonopolyEditionId,
  MonopolyGameState,
  MultiplayerRoom,
  PlayerProfile,
  RareComboInfo,
  ShellState,
  ShopCategory,
  MatchRules,
} from './game/types';
import { DEFAULT_MATCH_RULES, sanitizeMatchRules } from './game/types';
import { getUiTheme } from './game/themes';
import {
  bootstrapSession,
  buildWsUrl,
  equipShopItemApi,
  fetchBotStatusApi,
  fetchMyActiveRoomApi,
  fetchProfile,
} from './utils/api';
import { soundFX } from './utils/sound';
import {
  extractInviteRoomCode,
  getTelegramAuthSeed,
  hapticImpact,
  initTelegramMiniApp,
  paintAppChrome,
} from './utils/telegram';

const SOLO_SAVE_TTL_MS = 24 * 60 * 60 * 1000;

function getSoloSaveKey(userId: string): string {
  return `monopoly_solo_save_${userId}`;
}

function loadSavedSoloGame(userId: string): MonopolyGameState | null {
  try {
    const raw = window.localStorage.getItem(getSoloSaveKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      gameState?: MonopolyGameState;
      savedAt?: number;
    };
    if (
      !parsed?.gameState ||
      !Array.isArray(parsed.gameState.players) ||
      parsed.gameState.phase === 'game_over'
    ) {
      return null;
    }
    if (parsed.savedAt && Date.now() - parsed.savedAt > SOLO_SAVE_TTL_MS) {
      window.localStorage.removeItem(getSoloSaveKey(userId));
      return null;
    }
    refreshPlayerColors(parsed.gameState);
    return parsed.gameState;
  } catch {
    return null;
  }
}

function persistSavedSoloGame(userId: string, state: MonopolyGameState | null) {
  try {
    const key = getSoloSaveKey(userId);
    if (!state || state.phase === 'game_over') {
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(
      key,
      JSON.stringify({ gameState: state, savedAt: Date.now() })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function clearInviteParamsFromUrl() {
  try {
    const url = new URL(window.location.href);
    let changed = false;
    for (const key of ['room', 'startapp', 'tgWebAppStartParam']) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    }
    if (changed) {
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  } catch {
    // Ignore history API restrictions
  }
}

export default function App() {
  const [shellState, setShellState] = useState<ShellState>('title');
  const [selectedEdition, setSelectedEdition] = useState<MonopolyEditionId>('world');
  const [fastStart, setFastStart] = useState(false);
  // Bot matches: bots act faster (remembered between matches)
  const [botsFast, setBotsFast] = useState<boolean>(() => {
    try {
      // fast bots by default (jury: ×1 felt slow); an explicit choice of ×1 is kept
      return localStorage.getItem('neon_bots_fast') !== '0';
    } catch {
      return true;
    }
  });
  const [matchRules, setMatchRules] = useState<MatchRules>(() => {
    try {
      return sanitizeMatchRules(JSON.parse(localStorage.getItem('neon_match_rules') || 'null'));
    } catch {
      return DEFAULT_MATCH_RULES;
    }
  });
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [soloGame, setSoloGame] = useState<MonopolyGameState | null>(null);
  // Offline-only fallback save (when the server is unreachable)
  const [savedSoloGame, setSavedSoloGame] = useState<MonopolyGameState | null>(null);
  // Unfinished server-side match against bots, resumable from any device
  const [soloRoomSummary, setSoloRoomSummary] = useState<ActiveRoomSummary | null>(null);
  const serverSessionRef = useRef(false);
  const [soloChat, setSoloChat] = useState<ChatMessage[]>([]);
  const [rollingAnim, setRollingAnim] = useState(false);
  const [activeCombo, setActiveCombo] = useState<RareComboInfo | null>(null);
  const [muted, setMuted] = useState(false);
  const [botUsername, setBotUsername] = useState<string | null>(null);

  // Hub & Friends Lobby Modals
  const [hubOpen, setHubOpen] = useState(false);
  const [hubTab, setHubTab] = useState<HubTab>('shop');
  const [hubShopCategory, setHubShopCategory] = useState<ShopCategory>('theme');
  const [friendsOpen, setFriendsOpen] = useState(false);

  // Live WebSocket Multiplayer Room State & Seamless Rejoin
  const wsRef = useRef<WebSocket | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [activeRoom, setActiveRoom] = useState<MultiplayerRoom | null>(null);
  const [rejoinableRoom, setRejoinableRoom] = useState<ActiveRoomSummary | null>(null);
  const [joiningInviteCode, setJoiningInviteCode] = useState<string | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);

  // Refs for fresh state inside WS event handlers & reconnect loops
  const shellStateRef = useRef<ShellState>('title');
  const activeRoomCodeRef = useRef<string | null>(null);
  const pendingInviteCodeRef = useRef<string | null>(null);
  const explicitlyExitedRoomRef = useRef<boolean>(false);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectAttemptsRef = useRef<number>(0);
  const unmountedRef = useRef<boolean>(false);
  const pendingSoloStartRef = useRef<
    ({ editionId: MonopolyEditionId; fastStart: boolean; botsFast: boolean } & MatchRules) | null
  >(
    null
  );
  const soloStartFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reportedMatchIds = useRef<Set<string>>(new Set());
  const lastComboTimestampRef = useRef<number>(0);
  const lastSoundEventIdRef = useRef<string | null>(null);
  const rollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    shellStateRef.current = shellState;
  }, [shellState]);

  const clearRollTimer = useCallback(() => {
    if (rollTimerRef.current) {
      clearTimeout(rollTimerRef.current);
      rollTimerRef.current = null;
    }
    setRollingAnim(false);
  }, []);

  // Active game state is either the live multiplayer room or solo bot game
  const activeGameState =
    activeRoom && activeRoom.status !== 'lobby' && activeRoom.gameState
      ? activeRoom.gameState
      : soloGame;

  const activeChat =
    activeRoom && activeRoom.status !== 'lobby' ? activeRoom.chat : soloChat;

  const activeTheme = getUiTheme(profile?.equipped.theme);

  // Mirror shell state and active UI theme to document root
  useEffect(() => {
    document.body.dataset.state = shellState;
  }, [shellState]);

  useEffect(() => {
    document.documentElement.dataset.uiTheme = activeTheme.id;
    paintAppChrome(activeTheme.bgHex);
  }, [activeTheme.id, activeTheme.bgHex]);

  // Persist solo match progress to localStorage so closing Telegram never loses a solo match
  useEffect(() => {
    if (!profile || !soloGame) return;
    persistSavedSoloGame(profile.userId, soloGame);
    if (soloGame.phase === 'game_over') {
      setSavedSoloGame(null);
    } else {
      setSavedSoloGame(soloGame);
    }
  }, [soloGame, profile]);

  // Trigger Rare Combo FX + Web Audio whenever lastCombo updates
  useEffect(() => {
    const combo = activeGameState?.lastCombo;
    if (!combo || combo.timestamp === lastComboTimestampRef.current) return;
    lastComboTimestampRef.current = combo.timestamp;
    // A lucky seven comes up about once a round: chronicle only, no banner over the board
    if (combo.type === 'lucky_seven') return;
    setActiveCombo(combo);
    soundFX.rareCombo(combo.type);
    hapticImpact('heavy');
  }, [activeGameState?.lastCombo]);

  // Trigger unique Web Audio soundFX whenever any Monopoly gameplay event occurs (solo & multiplayer)
  useEffect(() => {
    const ev = activeGameState?.lastSoundEvent;
    if (!ev || ev.id === lastSoundEventIdRef.current) return;
    lastSoundEventIdRef.current = ev.id;
    soundFX.playGameEvent(ev, profile?.userId);
    if (ev.type === 'jail_enter' || ev.type === 'bankruptcy' || ev.type === 'auction_win') {
      hapticImpact('heavy');
    } else if (
      ev.type === 'property_buy' ||
      ev.type === 'monopoly_complete' ||
      ev.type === 'auction_start' ||
      ev.type === 'income_salary' ||
      ev.type === 'rent_received'
    ) {
      hapticImpact('medium');
    }
  }, [activeGameState?.lastSoundEvent, profile?.userId]);

  // Transition to gameover when activeGameState ends, and persist solo match coins
  useEffect(() => {
    if (!activeGameState || activeGameState.phase !== 'game_over') return;
    if (shellState !== 'gameover') {
      setShellState('gameover');
      soundFX.victory();
    }

    if (
      profile &&
      !activeRoom &&
      !reportedMatchIds.current.has(activeGameState.id)
    ) {
      // Offline fallback match: nothing to report (rewards come only from server matches)
      reportedMatchIds.current.add(activeGameState.id);
      persistSavedSoloGame(profile.userId, null);
      setSavedSoloGame(null);
    } else if (
      activeRoom &&
      activeRoom.status === 'finished' &&
      !reportedMatchIds.current.has(activeRoom.code)
    ) {
      reportedMatchIds.current.add(activeRoom.code);
      if (activeRoom.solo) setSoloRoomSummary(null);
      else setRejoinableRoom(null);
      // Refresh server-persisted profile (coins, stats) after a server match finishes
      fetchProfile()
        .then(setProfile)
        .catch(() => {});
    }
  }, [activeGameState, activeRoom, profile, shellState]);

  /** Local in-browser match: used only when the server can't be reached (no rewards). */
  const startOfflineSoloMatch = useCallback(
    (profOverride?: PlayerProfile | null, editionOverride?: MonopolyEditionId) => {
      const p = profOverride || profile;
      if (!p) return;
      const edition = editionOverride || selectedEdition;
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      clearRollTimer();
      activeRoomCodeRef.current = null;
      setActiveRoom(null);
      const initial = createInitialGameState(
        [
          {
            id: p.userId,
            name: p.displayName,
            avatarUrl: p.avatarUrl,
            isBot: false,
            equipped: p.equipped,
          },
          ...DEFAULT_BOT_PROFILES.slice(0, matchRules.botCount).map((b, i) => ({
            id: `bot_${i + 1}`,
            name: b.name,
            isBot: true,
            equipped: b.equipped,
          })),
        ],
        'bots',
        undefined,
        edition,
        { fastStart, turnTimerSec: 0, ...matchRules }
      );
      setSoloGame(initial);
      setSavedSoloGame(initial);
      persistSavedSoloGame(p.userId, initial);
      setSoloChat([
        {
          id: `welcome_${Date.now()}`,
          roomId: 'solo',
          senderId: 'bot_1',
          senderName: DEFAULT_BOT_PROFILES[0].name,
          frameId: DEFAULT_BOT_PROFILES[0].equipped.frame,
          text: '📴 Нет связи с сервером: партия идёт офлайн, без награды коинами.',
          timestamp: Date.now(),
        },
      ]);
      setHubOpen(false);
      setFriendsOpen(false);
      setShellState('playing');
      soundFX.click();
    },
    [profile, selectedEdition, fastStart, matchRules, clearRollTimer]
  );

  const clearSoloStartFallback = useCallback(() => {
    pendingSoloStartRef.current = null;
    if (soloStartFallbackTimerRef.current) {
      clearTimeout(soloStartFallbackTimerRef.current);
      soloStartFallbackTimerRef.current = null;
    }
  }, []);

  const resumeSavedSoloMatch = useCallback(() => {
    if (!savedSoloGame) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    clearRollTimer();
    activeRoomCodeRef.current = null;
    setActiveRoom(null);
    setSoloGame(savedSoloGame);
    setHubOpen(false);
    setFriendsOpen(false);
    setShellState('playing');
    soundFX.click();
  }, [savedSoloGame, clearRollTimer]);

  // Sync live player cosmetics into active solo game when player equips new items in Shop
  useEffect(() => {
    if (!profile || !soloGame) return;
    setSoloGame((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        players: prev.players.map((pl) =>
          pl.id === profile.userId
            ? {
                ...pl,
                name: profile.displayName,
                avatarUrl: profile.avatarUrl,
                equipped: { ...profile.equipped },
              }
            : pl
        ),
      };
    });
  }, [profile?.equipped, profile?.displayName, profile?.avatarUrl]);

  // Connect WebSocket for real multiplayer rooms with auto-reconnect, keepalive & auto-join
  const connectWebSocket = useCallback(() => {
    if (unmountedRef.current) return;
    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }

    try {
      const ws = new WebSocket(buildWsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) {
          ws.close();
          return;
        }
        reconnectAttemptsRef.current = 0;
        setWsConnected(true);

        if (pingTimerRef.current) clearInterval(pingTimerRef.current);
        pingTimerRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'room:ping' }));
          }
        }, 20_000);

        // Priority 1: Direct Telegram invite link -> immediately join that exact room
        if (pendingInviteCodeRef.current) {
          const inviteCode = pendingInviteCodeRef.current;
          pendingInviteCodeRef.current = null;
          explicitlyExitedRoomRef.current = false;
          setJoiningInviteCode(inviteCode);
          clearInviteParamsFromUrl();
          ws.send(JSON.stringify({ type: 'room:join', code: inviteCode }));
          return;
        }

        // Priority 2: a match against bots was requested before the socket opened
        if (pendingSoloStartRef.current) {
          const req = pendingSoloStartRef.current;
          pendingSoloStartRef.current = null;
          explicitlyExitedRoomRef.current = false;
          ws.send(JSON.stringify({ type: 'solo:start', ...req }));
          return;
        }

        // Priority 3: Reattach silently after a mobile network drop
        if (activeRoomCodeRef.current) {
          ws.send(
            JSON.stringify({ type: 'room:join', code: activeRoomCodeRef.current })
          );
        }
      };

      ws.onclose = () => {
        if (pingTimerRef.current) {
          clearInterval(pingTimerRef.current);
          pingTimerRef.current = null;
        }
        setWsConnected(false);
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        if (!unmountedRef.current) {
          const delay = Math.min(5000, 1000 * Math.pow(1.6, reconnectAttemptsRef.current));
          reconnectAttemptsRef.current += 1;
          reconnectTimerRef.current = setTimeout(() => {
            reconnectTimerRef.current = null;
            connectWebSocket();
          }, delay);
        }
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'room:pong') return;

          if (msg.type === 'room:active_summary') {
            const summary = (msg.activeRoom ?? null) as ActiveRoomSummary | null;
            setRejoinableRoom(summary);
            if ('soloRoom' in msg) {
              setSoloRoomSummary((msg.soloRoom ?? null) as ActiveRoomSummary | null);
            }
            // If user reopened Telegram while in an active live match (and wasn't invited elsewhere & didn't explicitly exit to Title),
            // seamlessly put them right back onto the live board!
            if (
              summary &&
              summary.status === 'playing' &&
              !activeRoomCodeRef.current &&
              !pendingInviteCodeRef.current &&
              !explicitlyExitedRoomRef.current &&
              shellStateRef.current === 'title' &&
              ws.readyState === WebSocket.OPEN
            ) {
              setJoiningInviteCode(summary.code);
              ws.send(JSON.stringify({ type: 'room:join', code: summary.code }));
            }
          } else if (msg.type === 'room:state' && msg.room) {
            const nextRoom = msg.room as MultiplayerRoom;
            activeRoomCodeRef.current = nextRoom.code;
            setActiveRoom(nextRoom);
            setJoiningInviteCode(null);
            setRoomError(null);
            if (nextRoom.solo) {
              // The server-side bot match is live: cancel the offline fallback
              pendingSoloStartRef.current = null;
              if (soloStartFallbackTimerRef.current) {
                clearTimeout(soloStartFallbackTimerRef.current);
                soloStartFallbackTimerRef.current = null;
              }
              setSoloGame(null);
              setSoloRoomSummary(null);
              if (nextRoom.status === 'playing') {
                setHubOpen(false);
                setFriendsOpen(false);
                setShellState('playing');
              }
            } else if (nextRoom.status === 'finished') {
              setRejoinableRoom(null);
            } else if (nextRoom.status === 'playing') {
              setRejoinableRoom(null);
              setFriendsOpen(false);
              setShellState('playing');
            } else if (nextRoom.status === 'lobby' && shellStateRef.current === 'title') {
              setFriendsOpen(true);
            }
          } else if (msg.type === 'chat:message' && msg.message) {
            setActiveRoom((prev) =>
              prev
                ? { ...prev, chat: [...prev.chat, msg.message as ChatMessage].slice(-50) }
                : prev
            );
          } else if (msg.type === 'room:left') {
            activeRoomCodeRef.current = null;
            setActiveRoom(null);
            setJoiningInviteCode(null);
            setRejoinableRoom((msg.activeRoom ?? null) as ActiveRoomSummary | null);
            if (msg.soloRoom) setSoloRoomSummary(msg.soloRoom as ActiveRoomSummary);
          } else if (msg.type === 'room:kicked') {
            activeRoomCodeRef.current = null;
            explicitlyExitedRoomRef.current = true;
            setActiveRoom(null);
            setJoiningInviteCode(null);
            setRejoinableRoom(null);
            setRoomError(msg.message || 'Хост исключил вас из комнаты');
            setShellState('title');
            setFriendsOpen(true);
          } else if (msg.type === 'room:error') {
            setJoiningInviteCode(null);
            setRoomError(msg.error || 'Ошибка комнаты');
          }
        } catch {
          // Ignore malformed WS message
        }
      };
    } catch {
      setWsConnected(false);
    }
  }, []);

  /** Starts a match against bots on the server; falls back to an offline match if unreachable */
  const startSoloBotMatch = useCallback(
    (profOverride?: PlayerProfile | null, editionOverride?: MonopolyEditionId) => {
      const p = profOverride || profile;
      if (!p) return;
      if (!serverSessionRef.current) {
        startOfflineSoloMatch(p, editionOverride);
        return;
      }
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      clearRollTimer();
      clearSoloStartFallback();
      soundFX.click();
      const request = { editionId: editionOverride || selectedEdition, fastStart, botsFast, ...matchRules };
      explicitlyExitedRoomRef.current = false;
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'solo:start', ...request }));
      } else {
        pendingSoloStartRef.current = request;
        connectWebSocket();
      }
      // If the server doesn't answer, don't leave the player stuck on the title screen
      soloStartFallbackTimerRef.current = setTimeout(() => {
        soloStartFallbackTimerRef.current = null;
        pendingSoloStartRef.current = null;
        if (shellStateRef.current === 'title') {
          startOfflineSoloMatch(p, editionOverride);
        }
      }, 6000);
    },
    [
      profile,
      selectedEdition,
      fastStart,
      botsFast,
      matchRules,
      clearRollTimer,
      clearSoloStartFallback,
      connectWebSocket,
      startOfflineSoloMatch,
    ]
  );

  const resumeSoloMatch = useCallback(() => {
    if (soloRoomSummary) {
      explicitlyExitedRoomRef.current = false;
      soundFX.click();
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'room:join', code: soloRoomSummary.code }));
      } else {
        pendingInviteCodeRef.current = soloRoomSummary.code;
        connectWebSocket();
      }
      return;
    }
    resumeSavedSoloMatch();
  }, [soloRoomSummary, connectWebSocket, resumeSavedSoloMatch]);

  // Resync room state when user switches back to Telegram or unlocks their phone
  useEffect(() => {
    const handleResumeForeground = () => {
      if (document.visibilityState === 'hidden') return;
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        connectWebSocket();
      } else if (activeRoomCodeRef.current) {
        wsRef.current.send(JSON.stringify({ type: 'room:sync' }));
      }
    };
    document.addEventListener('visibilitychange', handleResumeForeground);
    window.addEventListener('focus', handleResumeForeground);
    return () => {
      document.removeEventListener('visibilitychange', handleResumeForeground);
      window.removeEventListener('focus', handleResumeForeground);
    };
  }, [connectWebSocket]);

  // Bootstrap Telegram Mini App & Server Session on Mount
  useEffect(() => {
    unmountedRef.current = false;
    initTelegramMiniApp();
    const seed = getTelegramAuthSeed();
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const initialTabParam = params.get('tab');
    const inviteRoomCode = extractInviteRoomCode() || seed.startRoomCode;

    if (inviteRoomCode) {
      pendingInviteCodeRef.current = inviteRoomCode;
      setJoiningInviteCode(inviteRoomCode);
      setFriendsOpen(true);
    } else if (initialTabParam === 'shop') {
      setHubTab('shop');
      setHubOpen(true);
    }

    bootstrapSession(seed)
      .then((loaded) => {
        if (unmountedRef.current) return;
        setProfile(loaded);
        serverSessionRef.current = true;
        // Matches against bots now live on the server; drop old in-browser saves
        persistSavedSoloGame(loaded.userId, null);

        // Load configured Telegram bot username so invite links use https://t.me/<bot>?startapp=room_<CODE>
        fetchBotStatusApi()
          .then((status) => {
            if (!unmountedRef.current && status.botUsername) {
              setBotUsername(status.botUsername);
            }
          })
          .catch(() => {});

        // Pre-fetch active room summary via HTTP in parallel with WebSocket connect
        fetchMyActiveRoomApi()
          .then(({ activeRoom: friendsSummary, soloRoom }) => {
            if (unmountedRef.current) return;
            if (friendsSummary) setRejoinableRoom(friendsSummary);
            if (soloRoom) setSoloRoomSummary(soloRoom);
          })
          .catch(() => {});

        connectWebSocket();

        if (autostart && !inviteRoomCode) {
          startSoloBotMatch(loaded);
        }
      })
      .catch(() => {
        if (unmountedRef.current) return;
        // Offline resilience fallback so the game never dead-ends
        const fallback = createDefaultProfile(
          'local_player',
          seed.displayName || 'Игрок',
          seed.username || 'player'
        );
        if (seed.avatarUrl) fallback.avatarUrl = seed.avatarUrl;
        setProfile(fallback);
        const persistedSolo = loadSavedSoloGame(fallback.userId);
        if (persistedSolo) setSavedSoloGame(persistedSolo);
        if (autostart) {
          startOfflineSoloMatch(fallback);
        }
      });

    return () => {
      unmountedRef.current = true;
      if (rollTimerRef.current) {
        clearTimeout(rollTimerRef.current);
        rollTimerRef.current = null;
      }
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (pingTimerRef.current) {
        clearInterval(pingTimerRef.current);
        pingTimerRef.current = null;
      }
      if (soloStartFallbackTimerRef.current) {
        clearTimeout(soloStartFallbackTimerRef.current);
        soloStartFallbackTimerRef.current = null;
      }
      wsRef.current?.close();
    };
    // Runs once on mount; startSoloBotMatch is only used for the ?autostart=1 entry
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectWebSocket]);

  // Automated AI Bot Turn & Auction Runner for Solo Bot Mode
  useEffect(() => {
    if (shellState !== 'playing' || !soloGame || activeRoom) return;
    if (soloGame.phase === 'game_over') return;

    const action = chooseBotAction(soloGame);
    if (!action) return;

    const delayMs = botActionDelayMs(action, botsFast);

    const timer = setTimeout(() => {
      if (action.type === 'roll') {
        soundFX.diceRoll();
        setSoloGame((prev) => (prev ? rollDiceAndMove(prev) : prev));
      } else if (action.type === 'buy') {
        setSoloGame((prev) => (prev ? buyCurrentProperty(prev) : prev));
      } else if (action.type === 'decline') {
        setSoloGame((prev) => (prev ? declineCurrentProperty(prev) : prev));
      } else if (action.type === 'auction_bid') {
        setSoloGame((prev) =>
          prev ? placeAuctionBid(prev, action.playerId, action.amount) : prev
        );
      } else if (action.type === 'auction_pass') {
        setSoloGame((prev) => (prev ? passAuction(prev, action.playerId) : prev));
      } else if (action.type === 'jail_bail') {
        setSoloGame((prev) => (prev ? payJailBail(prev) : prev));
      } else if (action.type === 'jail_card') {
        setSoloGame((prev) => (prev ? useJailFreeCard(prev) : prev));
      } else if (action.type === 'trade_propose') {
        setSoloGame((prev) => (prev ? botProposeTrade(prev, action.playerId) : prev));
      } else if (action.type === 'trade_accept') {
        setSoloGame((prev) => (prev ? acceptTrade(prev, action.playerId) : prev));
      } else if (action.type === 'trade_decline') {
        setSoloGame((prev) => (prev ? declineTrade(prev, action.playerId) : prev));
      } else if (action.type === 'build') {
        setSoloGame((prev) => (prev ? buildHouse(prev, action.tileId) : prev));
      } else if (action.type === 'end_turn') {
        setSoloGame((prev) => (prev ? endTurn(prev) : prev));
      }
    }, delayMs);

    return () => clearTimeout(timer);
  }, [soloGame, shellState, activeRoom, botsFast]);

  // Global keyboard shortcuts (Escape / P for Pause, M for Mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'm' || e.key === 'M') {
        setMuted((prev) => {
          const next = !prev;
          soundFX.setMuted(next);
          return next;
        });
      } else if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (hubOpen) {
          setHubOpen(false);
          return;
        }
        if (friendsOpen) {
          setFriendsOpen(false);
          return;
        }
        if (shellState === 'playing') {
          // Esc closes the topmost in-game window first, then pauses
          if (e.key === 'Escape') {
            const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"]');
            const top = dialogs[dialogs.length - 1];
            const closeBtn = top?.querySelector<HTMLButtonElement>('button[aria-label^="Закрыть"]');
            if (closeBtn) {
              closeBtn.click();
              return;
            }
          }
          setShellState('paused');
        } else if (shellState === 'paused') {
          setShellState('playing');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shellState, hubOpen, friendsOpen]);

  const sendWs = (payload: Record<string, unknown>) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      connectWebSocket();
      setRoomError('Соединение восстанавливается, повторите действие...');
      return;
    }
    wsRef.current.send(JSON.stringify(payload));
  };

  const handleJoinOrRejoinRoom = (code: string) => {
    const clean = code.trim().toUpperCase().replace(/^ROOM_/, '');
    if (!clean) return;
    explicitlyExitedRoomRef.current = false;
    setRoomError(null);
    setJoiningInviteCode(clean);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'room:join', code: clean }));
    } else {
      pendingInviteCodeRef.current = clean;
      connectWebSocket();
    }
  };

  // Player Gameplay Actions (routed either to Solo state or WebSocket server)
  const dispatchAction = (
    action: string,
    tileId?: number,
    amount?: number,
    trade?: Omit<ProposeTradeInput, 'fromPlayerId'>
  ) => {
    if (activeRoom && activeRoom.status === 'playing') {
      sendWs({ type: 'game:action', action, tileId, amount, trade });
      return;
    }
    if (!profile) return;
    setSoloGame((prev) => {
      if (!prev) return prev;
      if (action === 'roll') return rollDiceAndMove(prev);
      if (action === 'buy') return buyCurrentProperty(prev);
      if (action === 'decline') return declineCurrentProperty(prev);
      if (action === 'auction_bid' && amount !== undefined)
        return placeAuctionBid(prev, profile.userId, amount);
      if (action === 'auction_pass') return passAuction(prev, profile.userId);
      if (action === 'jail_bail') return payJailBail(prev);
      if (action === 'jail_card') return useJailFreeCard(prev);
      if (action === 'build' && tileId !== undefined)
        return buildHouse(prev, tileId, profile.userId);
      if (action === 'build_round' && tileId !== undefined)
        return buildHouseRound(prev, tileId, profile.userId);
      if (action === 'sell_house' && tileId !== undefined)
        return sellHouse(prev, tileId, profile.userId);
      if (action === 'mortgage' && tileId !== undefined)
        return toggleMortgage(prev, tileId, profile.userId);
      if (action === 'bankrupt') return declareBankruptcy(prev, profile.userId);
      if (action === 'cancel_purchase') return cancelCreditPurchase(prev, profile.userId);
      if (action === 'trade_propose' && trade)
        return proposeTrade(prev, { ...trade, fromPlayerId: profile.userId });
      if (action === 'trade_accept') return acceptTrade(prev, profile.userId);
      if (action === 'trade_decline') return declineTrade(prev, profile.userId);
      if (action === 'end_turn') return endTurn(prev);
      if (action === 'finish_early') return declareEarlyFinishByNetWorth(prev);
      return prev;
    });
  };

  const handleRoll = () => {
    if (rollingAnim) return;
    clearRollTimer();
    setRollingAnim(true);
    soundFX.diceRoll();
    hapticImpact('medium');
    rollTimerRef.current = setTimeout(() => {
      rollTimerRef.current = null;
      dispatchAction('roll');
      soundFX.tokenHop(1);
      setRollingAnim(false);
    }, 540);
  };

  const handleSendChat = (text?: string, emojiId?: string) => {
    if (!profile) return;
    soundFX.click();
    if (activeRoom) {
      sendWs({ type: 'chat:send', text, emojiId });
    } else {
      const msg: ChatMessage = {
        id: `local_${Date.now()}`,
        roomId: 'solo',
        senderId: profile.userId,
        senderName: profile.displayName,
        frameId: profile.equipped.frame,
        text,
        emojiId,
        timestamp: Date.now(),
      };
      setSoloChat((prev) => [...prev, msg].slice(-40));
    }
  };

  const handleOpenHub = (tab: HubTab, category?: ShopCategory) => {
    soundFX.click();
    setHubTab(tab);
    if (category) {
      setHubShopCategory(category);
    }
    setHubOpen(true);
  };

  const handleQuickEquipTheme = async (themeId: string) => {
    if (!profile || !profile.ownedItems.includes(themeId)) return;
    soundFX.click();
    try {
      const updated = await equipShopItemApi(themeId);
      setProfile(updated);
    } catch {
      setProfile((prev) =>
        prev ? { ...prev, equipped: { ...prev.equipped, theme: themeId } } : prev
      );
    }
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      soundFX.setMuted(next);
      return next;
    });
  };

  const handleExitGameToTitle = () => {
    clearRollTimer();
    if (activeRoom) {
      explicitlyExitedRoomRef.current = true;
      const wasPlaying = activeRoom.status === 'playing';
      const fallbackSummary: ActiveRoomSummary | null = wasPlaying
        ? {
            code: activeRoom.code,
            name: activeRoom.name,
            editionId: activeRoom.editionId,
            status: 'playing',
            playersCount: activeRoom.members.length,
            turnNumber: activeRoom.gameState?.turnNumber ?? 1,
            isMyTurn:
              activeRoom.gameState?.players[
                activeRoom.gameState.currentPlayerIndex
              ]?.id === profile?.userId,
          }
        : null;
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'room:leave' }));
      }
      activeRoomCodeRef.current = null;
      setActiveRoom(null);
      if (fallbackSummary) {
        if (activeRoom.solo) setSoloRoomSummary({ ...fallbackSummary, solo: true });
        else setRejoinableRoom(fallbackSummary);
      }
    }
    setSoloGame(null);
    setShellState('title');
  };

  return (
    <div
      data-ui-theme={activeTheme.id}
      className="min-h-screen w-full"
      style={{ backgroundColor: 'var(--t-bg)', color: 'var(--t-text)' }}
    >
      {shellState === 'title' && (
        <TitleScreen
          profile={profile}
          selectedEdition={selectedEdition}
          fastStart={fastStart}
          matchRules={matchRules}
          onChangeMatchRules={(next) => {
            soundFX.click();
            setMatchRules(next);
            try {
              localStorage.setItem('neon_match_rules', JSON.stringify(next));
            } catch {
              /* private mode: keep it for this session only */
            }
          }}
          rejoinableRoom={rejoinableRoom}
          savedSoloTurn={
            soloRoomSummary
              ? soloRoomSummary.turnNumber
              : savedSoloGame && savedSoloGame.phase !== 'game_over'
                ? savedSoloGame.turnNumber
                : null
          }
          onSelectEdition={(ed) => {
            soundFX.click();
            setSelectedEdition(ed);
          }}
          onToggleFastStart={(next) => {
            soundFX.click();
            setFastStart(next);
          }}
          onQuickEquipTheme={handleQuickEquipTheme}
          onRejoinRoom={(code) => {
            soundFX.click();
            handleJoinOrRejoinRoom(code);
          }}
          onResumeSolo={resumeSoloMatch}
          onStartBots={() => startSoloBotMatch()}
          onOpenFriends={() => {
            soundFX.click();
            connectWebSocket();
            setFriendsOpen(true);
          }}
          onOpenHub={handleOpenHub}
        />
      )}

      {(shellState === 'playing' || shellState === 'paused' || shellState === 'gameover') &&
        activeGameState &&
        profile && (
          <GameArena
            gameState={activeGameState}
            profile={profile}
            localPlayerId={profile.userId}
            rollingAnim={rollingAnim}
            muted={muted}
            chatMessages={activeChat}
            roomCode={activeRoom && !activeRoom.solo ? activeRoom.code : null}
            isHost={Boolean(activeRoom && activeRoom.hostId === profile.userId)}
            connectedUserIds={activeRoom?.connectedUserIds}
            activeCombo={activeCombo}
            onDismissCombo={() => setActiveCombo(null)}
            shellState={shellState}
            canFinishEarly={!activeRoom || activeRoom.hostId === profile.userId}
            canRestart={!activeRoom || Boolean(activeRoom.solo)}
            botsFast={
              !activeRoom || activeRoom.solo ? Boolean(activeRoom ? activeRoom.botsFast : botsFast) : undefined
            }
            onToggleBotsFast={
              !activeRoom || activeRoom.solo
                ? () => {
                    const next = !(activeRoom ? activeRoom.botsFast : botsFast);
                    setBotsFast(next);
                    try {
                      localStorage.setItem('neon_bots_fast', next ? '1' : '0');
                    } catch {
                      /* ignore */
                    }
                    if (activeRoom) sendWs({ type: 'room:set_bots_fast', fast: next });
                  }
                : undefined
            }
            onResumePause={() => setShellState('playing')}
            onFinishEarly={() => {
              clearRollTimer();
              dispatchAction('finish_early');
              setShellState('playing');
            }}
            onRestartMatch={() => startSoloBotMatch()}
            onExitToTitle={handleExitGameToTitle}
            onKickMember={
              activeRoom && !activeRoom.solo && activeRoom.hostId === profile.userId
                ? (targetUserId) => sendWs({ type: 'room:kick', targetUserId })
                : undefined
            }
            onToggleMute={handleToggleMute}
            onOpenPause={() => setShellState('paused')}
            onOpenHub={handleOpenHub}
            onRoll={handleRoll}
            onBuy={() => {
              dispatchAction('buy');
            }}
            onDecline={() => {
              dispatchAction('decline');
            }}
            onAuctionBid={(amount) => {
              dispatchAction('auction_bid', undefined, amount);
            }}
            onAuctionPass={() => {
              dispatchAction('auction_pass');
            }}
            onPayBail={() => {
              dispatchAction('jail_bail');
            }}
            onUseJailCard={() => {
              dispatchAction('jail_card');
            }}
            onBuildHouse={(tileId) => {
              dispatchAction('build', tileId);
            }}
            onBuildRound={(tileId) => {
              dispatchAction('build_round', tileId);
            }}
            onSellHouse={(tileId) => {
              dispatchAction('sell_house', tileId);
            }}
            onToggleMortgage={(tileId) => {
              dispatchAction('mortgage', tileId);
            }}
            onCancelPurchase={() => dispatchAction('cancel_purchase')}
            onDeclareBankruptcy={() => {
              dispatchAction('bankrupt');
            }}
            onProposeTrade={(trade) => {
              dispatchAction('trade_propose', undefined, undefined, trade);
            }}
            onAcceptTrade={() => {
              dispatchAction('trade_accept');
            }}
            onDeclineTrade={() => {
              dispatchAction('trade_decline');
            }}
            onEndTurn={() => {
              dispatchAction('end_turn');
            }}
            onSendChat={handleSendChat}
          />
        )}

      {/* 5-Tab Hub Overlay (Shop, Leaderboard, Quests/Daily, Seasonal Event, Shared Bot) */}
      <HubOverlay
        open={hubOpen}
        initialTab={hubTab}
        initialShopCategory={hubShopCategory}
        profile={profile}
        onProfileUpdate={setProfile}
        onLaunchMiniApp={() => {
          setHubOpen(false);
          if (shellState === 'title') {
            startSoloBotMatch();
          }
        }}
        onOpenFriendsLobby={() => {
          setHubOpen(false);
          connectWebSocket();
          setFriendsOpen(true);
        }}
        onClose={() => setHubOpen(false)}
      />

      {/* Friends Multiplayer Room Modal */}
      <FriendsLobbyModal
        open={friendsOpen}
        profile={profile}
        room={activeRoom}
        rejoinableRoom={rejoinableRoom}
        joiningInviteCode={joiningInviteCode}
        botUsername={botUsername}
        roomError={roomError}
        wsConnected={wsConnected}
        selectedEdition={selectedEdition}
        onSelectEdition={setSelectedEdition}
        onCreateRoom={(name, editionId, options) => {
          explicitlyExitedRoomRef.current = false;
          sendWs({
            type: 'room:create',
            name,
            editionId,
            fastStart: options?.fastStart,
            turnTimerSec: options?.turnTimerSec,
            ...matchRules,
          });
        }}
        onJoinRoom={(code) => handleJoinOrRejoinRoom(code)}
        onRejoinRoom={(code) => handleJoinOrRejoinRoom(code)}
        onSetRoomEdition={(editionId) =>
          sendWs({ type: 'room:set_edition', editionId })
        }
        onUpdateRoomSettings={(settings) =>
          sendWs({ type: 'room:set_settings', ...settings })
        }
        onAddBot={() => sendWs({ type: 'room:add_bot' })}
        onKickMember={(targetUserId) => sendWs({ type: 'room:kick', targetUserId })}
        onStartRoom={() => sendWs({ type: 'room:start' })}
        onLeaveRoom={() => {
          explicitlyExitedRoomRef.current = true;
          sendWs({ type: 'room:leave' });
          activeRoomCodeRef.current = null;
          setActiveRoom(null);
        }}
        onSendChat={handleSendChat}
        onClose={() => setFriendsOpen(false)}
      />
    </div>
  );
}
