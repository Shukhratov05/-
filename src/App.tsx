import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FriendsLobbyModal } from './components/FriendsLobbyModal';
import { GameArena } from './components/GameArena';
import { HubOverlay, HubTab } from './components/HubOverlay';
import { RareComboOverlay } from './components/RareComboOverlay';
import { GameOverModal, PauseModal } from './components/StatusModals';
import { TitleScreen } from './components/TitleScreen';
import { createDefaultProfile } from './game/economyEngine';
import {
  DEFAULT_BOT_PROFILES,
  buildHouse,
  buyCurrentProperty,
  chooseBotAction,
  createInitialGameState,
  declareEarlyFinishByNetWorth,
  declineCurrentProperty,
  endTurn,
  payJailBail,
  rollDiceAndMove,
  toggleMortgage,
  useJailFreeCard,
} from './game/monopolyEngine';
import type {
  ChatMessage,
  MonopolyEditionId,
  MonopolyGameState,
  MultiplayerRoom,
  PlayerProfile,
  RareComboInfo,
  ShellState,
  ShopCategory,
} from './game/types';
import { getUiTheme } from './game/themes';
import {
  bootstrapSession,
  buildWsUrl,
  completeBotMatchApi,
  equipShopItemApi,
  fetchProfile,
} from './utils/api';
import { soundFX } from './utils/sound';
import {
  getTelegramAuthSeed,
  hapticImpact,
  initTelegramMiniApp,
} from './utils/telegram';

export default function App() {
  const [shellState, setShellState] = useState<ShellState>('title');
  const [selectedEdition, setSelectedEdition] = useState<MonopolyEditionId>('world');
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [soloGame, setSoloGame] = useState<MonopolyGameState | null>(null);
  const [soloChat, setSoloChat] = useState<ChatMessage[]>([]);
  const [rollingAnim, setRollingAnim] = useState(false);
  const [activeCombo, setActiveCombo] = useState<RareComboInfo | null>(null);
  const [muted, setMuted] = useState(false);

  // Hub & Friends Lobby Modals
  const [hubOpen, setHubOpen] = useState(false);
  const [hubTab, setHubTab] = useState<HubTab>('shop');
  const [hubShopCategory, setHubShopCategory] = useState<ShopCategory>('theme');
  const [friendsOpen, setFriendsOpen] = useState(false);

  // Live WebSocket Multiplayer Room State
  const wsRef = useRef<WebSocket | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [activeRoom, setActiveRoom] = useState<MultiplayerRoom | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);

  const reportedMatchIds = useRef<Set<string>>(new Set());
  const lastComboTimestampRef = useRef<number>(0);
  const rollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
  }, [activeTheme.id]);

  // Trigger Rare Combo FX + Web Audio whenever lastCombo updates
  useEffect(() => {
    const combo = activeGameState?.lastCombo;
    if (!combo || combo.timestamp === lastComboTimestampRef.current) return;
    lastComboTimestampRef.current = combo.timestamp;
    setActiveCombo(combo);
    soundFX.rareCombo(combo.type);
    hapticImpact('heavy');
  }, [activeGameState?.lastCombo]);

  // Transition to gameover when activeGameState ends, and persist solo match coins
  useEffect(() => {
    if (!activeGameState || activeGameState.phase !== 'game_over') return;
    if (shellState !== 'gameover') {
      setShellState('gameover');
      soundFX.victory();
    }

    if (
      profile &&
      activeGameState.mode === 'bots' &&
      !activeRoom &&
      !reportedMatchIds.current.has(activeGameState.id)
    ) {
      reportedMatchIds.current.add(activeGameState.id);
      const localP = activeGameState.players.find((p) => p.id === profile.userId);
      completeBotMatchApi({
        won: activeGameState.winnerId === profile.userId,
        propertiesBought: localP?.matchStats.propertiesBought ?? 0,
        doublesRolled: localP?.matchStats.doublesRolled ?? 0,
        housesBuilt: localP?.matchStats.housesBuilt ?? 0,
      })
        .then((res) => setProfile(res.profile))
        .catch(() => {});
    } else if (activeRoom && activeRoom.status === 'finished') {
      // Refresh server-persisted profile after multiplayer match finishes
      fetchProfile()
        .then(setProfile)
        .catch(() => {});
    }
  }, [activeGameState, activeRoom, profile, shellState]);

  const startSoloBotMatch = useCallback(
    (profOverride?: PlayerProfile | null, editionOverride?: MonopolyEditionId) => {
      const p = profOverride || profile;
      if (!p) return;
      const edition = editionOverride || selectedEdition;
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      clearRollTimer();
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
          ...DEFAULT_BOT_PROFILES.map((b, i) => ({
            id: `bot_${i + 1}`,
            name: b.name,
            isBot: true,
            equipped: b.equipped,
          })),
        ],
        'bots',
        undefined,
        edition
      );
      setSoloGame(initial);
      setSoloChat([
        {
          id: `welcome_${Date.now()}`,
          roomId: 'solo',
          senderId: 'bot_1',
          senderName: DEFAULT_BOT_PROFILES[0].name,
          frameId: DEFAULT_BOT_PROFILES[0].equipped.frame,
          text: 'Удачной 3D-партии! Скупай столицы мира и собирай монополию!',
          timestamp: Date.now(),
        },
      ]);
      setHubOpen(false);
      setFriendsOpen(false);
      setShellState('playing');
      soundFX.click();
    },
    [profile, selectedEdition]
  );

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

  // Connect WebSocket for real multiplayer rooms
  const connectWebSocket = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;
    try {
      const ws = new WebSocket(buildWsUrl());
      wsRef.current = ws;
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => {
        setWsConnected(false);
        wsRef.current = null;
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'room:state' && msg.room) {
            const nextRoom = msg.room as MultiplayerRoom;
            setActiveRoom(nextRoom);
            setRoomError(null);
            if (nextRoom.status === 'playing') {
              setFriendsOpen(false);
              setShellState('playing');
            }
          } else if (msg.type === 'chat:message' && msg.message) {
            setActiveRoom((prev) =>
              prev
                ? { ...prev, chat: [...prev.chat, msg.message as ChatMessage].slice(-50) }
                : prev
            );
          } else if (msg.type === 'room:left') {
            setActiveRoom(null);
          } else if (msg.type === 'room:error') {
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

  // Bootstrap Telegram Mini App & Server Session on Mount
  useEffect(() => {
    initTelegramMiniApp();
    const seed = getTelegramAuthSeed();
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const roomParam = params.get('room') || seed.startRoomCode;

    bootstrapSession(seed)
      .then((loaded) => {
        setProfile(loaded);
        connectWebSocket();
        if (autostart) {
          startSoloBotMatch(loaded);
        } else if (roomParam) {
          setFriendsOpen(true);
        }
      })
      .catch(() => {
        // Offline resilience fallback so the game never dead-ends
        const fallback = createDefaultProfile(
          'local_player',
          seed.displayName || 'Неон Игрок',
          seed.username || 'neon_player'
        );
        if (seed.avatarUrl) fallback.avatarUrl = seed.avatarUrl;
        setProfile(fallback);
        if (autostart) {
          startSoloBotMatch(fallback);
        }
      });

    return () => {
      if (rollTimerRef.current) {
        clearTimeout(rollTimerRef.current);
        rollTimerRef.current = null;
      }
      wsRef.current?.close();
    };
  }, []);

  // Automated AI Bot Turn Runner for Solo Bot Mode
  useEffect(() => {
    if (shellState !== 'playing' || !soloGame || activeRoom) return;
    const active = soloGame.players[soloGame.currentPlayerIndex];
    if (!active || !active.isBot || soloGame.phase === 'game_over') return;

    const timer = setTimeout(() => {
      const action = chooseBotAction(soloGame);
      if (!action) return;

      if (action.type === 'roll') {
        soundFX.diceRoll();
        setSoloGame((prev) => (prev ? rollDiceAndMove(prev) : prev));
      } else if (action.type === 'buy') {
        soundFX.buyProperty();
        setSoloGame((prev) => (prev ? buyCurrentProperty(prev) : prev));
      } else if (action.type === 'decline') {
        setSoloGame((prev) => (prev ? declineCurrentProperty(prev) : prev));
      } else if (action.type === 'jail_bail') {
        setSoloGame((prev) => (prev ? payJailBail(prev) : prev));
      } else if (action.type === 'jail_card') {
        setSoloGame((prev) => (prev ? useJailFreeCard(prev) : prev));
      } else if (action.type === 'build') {
        soundFX.cashGain();
        setSoloGame((prev) => (prev ? buildHouse(prev, action.tileId) : prev));
      } else if (action.type === 'end_turn') {
        setSoloGame((prev) => (prev ? endTurn(prev) : prev));
      }
    }, 780);

    return () => clearTimeout(timer);
  }, [soloGame, shellState, activeRoom]);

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

  // Player Gameplay Actions (routed either to Solo state or WebSocket server)
  const dispatchAction = (action: string, tileId?: number) => {
    if (activeRoom && activeRoom.status === 'playing') {
      sendWs({ type: 'game:action', action, tileId });
      return;
    }
    if (!profile) return;
    setSoloGame((prev) => {
      if (!prev) return prev;
      if (action === 'roll') return rollDiceAndMove(prev);
      if (action === 'buy') return buyCurrentProperty(prev);
      if (action === 'decline') return declineCurrentProperty(prev);
      if (action === 'jail_bail') return payJailBail(prev);
      if (action === 'jail_card') return useJailFreeCard(prev);
      if (action === 'build' && tileId !== undefined)
        return buildHouse(prev, tileId, profile.userId);
      if (action === 'mortgage' && tileId !== undefined)
        return toggleMortgage(prev, tileId, profile.userId);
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
    }, 360);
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
          onSelectEdition={(ed) => {
            soundFX.click();
            setSelectedEdition(ed);
          }}
          onQuickEquipTheme={handleQuickEquipTheme}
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
            onToggleMute={handleToggleMute}
            onOpenPause={() => setShellState('paused')}
            onOpenHub={handleOpenHub}
            onRoll={handleRoll}
            onBuy={() => {
              soundFX.buyProperty();
              hapticImpact('medium');
              dispatchAction('buy');
            }}
            onDecline={() => {
              soundFX.click();
              dispatchAction('decline');
            }}
            onPayBail={() => {
              soundFX.cashGain();
              dispatchAction('jail_bail');
            }}
            onUseJailCard={() => {
              soundFX.cashGain();
              dispatchAction('jail_card');
            }}
            onBuildHouse={(tileId) => {
              soundFX.buyProperty();
              dispatchAction('build', tileId);
            }}
            onToggleMortgage={(tileId) => {
              soundFX.click();
              dispatchAction('mortgage', tileId);
            }}
            onEndTurn={() => {
              soundFX.click();
              dispatchAction('end_turn');
            }}
            onSendChat={handleSendChat}
          />
        )}

      {/* Rare Dice Combo FX Overlay */}
      <RareComboOverlay
        combo={activeCombo}
        onDismiss={() => setActiveCombo(null)}
      />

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
        roomError={roomError}
        wsConnected={wsConnected}
        selectedEdition={selectedEdition}
        onSelectEdition={setSelectedEdition}
        onCreateRoom={(name, editionId) =>
          sendWs({ type: 'room:create', name, editionId })
        }
        onJoinRoom={(code) => sendWs({ type: 'room:join', code })}
        onSetRoomEdition={(editionId) =>
          sendWs({ type: 'room:set_edition', editionId })
        }
        onAddBot={() => sendWs({ type: 'room:add_bot' })}
        onStartRoom={() => sendWs({ type: 'room:start' })}
        onLeaveRoom={() => {
          sendWs({ type: 'room:leave' });
          setActiveRoom(null);
        }}
        onSendChat={handleSendChat}
        onClose={() => setFriendsOpen(false)}
      />

      {/* Pause Modal */}
      <PauseModal
        open={shellState === 'paused'}
        canFinishEarly={!activeRoom || activeRoom.hostId === profile?.userId}
        canRestart={!activeRoom}
        onResume={() => setShellState('playing')}
        onFinishEarly={() => {
          clearRollTimer();
          dispatchAction('finish_early');
          setShellState('playing');
        }}
        onRestart={() => startSoloBotMatch()}
        onExitToTitle={() => {
          clearRollTimer();
          if (activeRoom) {
            sendWs({ type: 'room:leave' });
          }
          setActiveRoom(null);
          setSoloGame(null);
          setShellState('title');
        }}
      />

      {/* Victory / Game Over Modal */}
      <GameOverModal
        open={shellState === 'gameover'}
        gameState={activeGameState}
        localPlayerId={profile?.userId || ''}
        onPlayAgain={() => startSoloBotMatch()}
        onExitToTitle={() => {
          clearRollTimer();
          if (activeRoom) {
            sendWs({ type: 'room:leave' });
          }
          setActiveRoom(null);
          setSoloGame(null);
          setShellState('title');
        }}
      />
    </div>
  );
}
