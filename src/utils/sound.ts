import type {
  GameSoundEffectType,
  GameSoundEvent,
  RareComboType,
} from '../game/types';

export type SoundCueName =
  | 'click'
  | 'diceRoll'
  | 'tokenHop'
  | 'cashGain'
  | 'buyProperty'
  | 'monopolyComplete'
  | 'buildHouse'
  | 'buildHotel'
  | 'mortgageProperty'
  | 'redeemProperty'
  | 'enterJail'
  | 'exitJail'
  | 'incomeGain'
  | 'rentReceived'
  | 'rentPaid'
  | 'taxPaid'
  | 'cardDraw'
  | 'auctionStart'
  | 'auctionBid'
  | 'auctionPass'
  | 'auctionWin'
  | 'bankruptcy'
  | 'turnChange'
  | 'alertSting'
  | 'rareCombo'
  | 'victory';

export function resolveSoundCueForGameEvent(
  event: GameSoundEvent,
  localPlayerId?: string
): SoundCueName {
  switch (event.type) {
    case 'property_buy':
      return 'buyProperty';
    case 'monopoly_complete':
      return 'monopolyComplete';
    case 'build_house':
      return 'buildHouse';
    case 'build_hotel':
      return 'buildHotel';
    case 'mortgage':
      return 'mortgageProperty';
    case 'redeem':
      return 'redeemProperty';
    case 'jail_enter':
      return 'enterJail';
    case 'jail_exit':
      return 'exitJail';
    case 'income_salary':
      return 'incomeGain';
    case 'rent_received':
      if (localPlayerId && event.actorId === localPlayerId && event.beneficiaryId !== localPlayerId) {
        return 'rentPaid';
      }
      return 'rentReceived';
    case 'rent_paid':
      return 'rentPaid';
    case 'tax_paid':
      return 'taxPaid';
    case 'card_draw':
      return 'cardDraw';
    case 'auction_start':
      return 'auctionStart';
    case 'auction_bid':
      return 'auctionBid';
    case 'auction_pass':
      return 'auctionPass';
    case 'auction_win':
      return 'auctionWin';
    case 'bankruptcy':
      return 'bankruptcy';
    case 'turn_change':
      return 'turnChange';
    default:
      return 'click';
  }
}

class SoundSynth {
  private ctx: AudioContext | null = null;
  private muted = false;
  private recentCues: SoundCueName[] = [];

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private recordCue(cue: SoundCueName) {
    if (this.muted) return;
    this.recentCues.push(cue);
    if (this.recentCues.length > 25) {
      this.recentCues.shift();
    }
  }

  getRecentCues(): SoundCueName[] {
    return [...this.recentCues];
  }

  clearRecentCues() {
    this.recentCues = [];
  }

  setMuted(value: boolean) {
    this.muted = value;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.09,
    delay = 0,
    endFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq > 0) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoiseBurst(
    duration: number,
    filterFreq: number,
    q = 2.5,
    volume = 0.08,
    delay = 0,
    filterType: BiquadFilterType = 'bandpass'
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.35));
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  click() {
    this.recordCue('click');
    this.playTone(540 + Math.random() * 40, 0.055, 'triangle', 0.06);
  }

  diceRoll() {
    this.recordCue('diceRoll');
    [0, 0.055, 0.11, 0.175, 0.25].forEach((d, idx) => {
      this.playNoiseBurst(0.035, 1100 + idx * 180, 3.2, 0.055, d);
      this.playTone(230 + idx * 65 + Math.random() * 55, 0.05, 'square', 0.035, d);
    });
  }

  tokenHop(stepIndex = 0) {
    this.recordCue('tokenHop');
    const pitch = 390 + (stepIndex % 6) * 36;
    this.playTone(pitch, 0.075, 'sine', 0.075, 0, pitch * 1.18);
  }

  /** Покупка недвижимости: чёткий звон сделки + восходящий аккорд собственности */
  buyProperty() {
    this.recordCue('buyProperty');
    this.playNoiseBurst(0.03, 3600, 4, 0.04, 0, 'highpass');
    this.playTone(523.25, 0.12, 'triangle', 0.095, 0);
    this.playTone(659.25, 0.12, 'triangle', 0.095, 0.065);
    this.playTone(783.99, 0.14, 'triangle', 0.095, 0.13);
    this.playTone(1046.5, 0.28, 'sine', 0.11, 0.195);
    this.playTone(2093, 0.2, 'sine', 0.045, 0.21);
  }

  /** Сбор полной цветовой монополии: торжественный золотой фанфарный перелив */
  monopolyComplete() {
    this.recordCue('monopolyComplete');
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((f, idx) => {
      this.playTone(f, 0.24, idx % 2 === 0 ? 'triangle' : 'sine', 0.095, idx * 0.055);
    });
    this.playTone(1046.5, 0.4, 'sine', 0.08, 0.33);
  }

  /** Постройка дома: двойной удар молотка + восходящий строительный звон */
  buildHouse() {
    this.recordCue('buildHouse');
    this.playNoiseBurst(0.045, 650, 2.2, 0.09, 0);
    this.playTone(165, 0.06, 'triangle', 0.09, 0, 95);
    this.playNoiseBurst(0.045, 780, 2.4, 0.085, 0.1);
    this.playTone(190, 0.06, 'triangle', 0.085, 0.1, 110);
    this.playTone(659.25, 0.14, 'triangle', 0.085, 0.19);
    this.playTone(880, 0.2, 'sine', 0.09, 0.26);
  }

  /** Постройка отеля: торжественное открытие 5-го уровня */
  buildHotel() {
    this.recordCue('buildHotel');
    this.playNoiseBurst(0.05, 580, 2, 0.09, 0);
    this.playTone(145, 0.08, 'triangle', 0.1, 0, 88);
    [587.33, 739.99, 880, 1174.66].forEach((f, idx) => {
      this.playTone(f, 0.26, 'triangle', 0.095, 0.09 + idx * 0.065);
    });
    this.playTone(2349.32, 0.24, 'sine', 0.045, 0.34);
  }

  /** Залог собственности: глухой банковский штамп */
  mortgageProperty() {
    this.recordCue('mortgageProperty');
    this.playNoiseBurst(0.05, 420, 1.8, 0.075, 0, 'lowpass');
    this.playTone(329.63, 0.12, 'triangle', 0.075, 0, 261.63);
    this.playTone(246.94, 0.18, 'sine', 0.07, 0.1, 196);
  }

  /** Выкуп собственности из залога: светлый аккорд возврата */
  redeemProperty() {
    this.recordCue('redeemProperty');
    this.playTone(392, 0.1, 'triangle', 0.08, 0);
    this.playTone(523.25, 0.12, 'triangle', 0.085, 0.07);
    this.playTone(659.25, 0.2, 'sine', 0.095, 0.14);
  }

  /** Попадание в тюрьму: лязг металлической решётки + тревожный нисходящий сигнал */
  enterJail() {
    this.recordCue('enterJail');
    // Iron cell door slam + metallic clang
    this.playNoiseBurst(0.11, 1450, 5.5, 0.12, 0);
    this.playTone(125, 0.16, 'sawtooth', 0.09, 0, 72);
    this.playTone(980, 0.14, 'square', 0.035, 0.01, 420);
    // Descending tritone prison warning sting
    this.playTone(370, 0.19, 'sawtooth', 0.065, 0.15, 340);
    this.playTone(261.63, 0.34, 'sawtooth', 0.07, 0.33, 215);
  }

  /** Выход из тюрьмы: звон ключей + аккорд освобождения */
  exitJail() {
    this.recordCue('exitJail');
    this.playTone(2489, 0.06, 'sine', 0.05, 0);
    this.playTone(2960, 0.07, 'sine', 0.05, 0.055);
    this.playTone(392, 0.12, 'triangle', 0.085, 0.12);
    this.playTone(493.88, 0.12, 'triangle', 0.085, 0.19);
    this.playTone(587.33, 0.14, 'triangle', 0.09, 0.26);
    this.playTone(783.99, 0.26, 'sine', 0.1, 0.33);
  }

  /** Получение дохода (круг Старт, Бонус-Зона, дивиденды с карты): перелив золотых монет */
  incomeGain() {
    this.recordCue('incomeGain');
    const coins = [987.77, 1318.51, 1567.98, 1975.53];
    coins.forEach((f, idx) => {
      this.playTone(f, 0.14, 'sine', 0.085, idx * 0.055);
      this.playTone(f * 2, 0.08, 'sine', 0.03, idx * 0.055 + 0.01);
    });
  }

  /** Получение ренты от соперника: двойной кассовый «дзинь» */
  rentReceived() {
    this.recordCue('rentReceived');
    this.playNoiseBurst(0.025, 4200, 3, 0.045, 0, 'highpass');
    this.playTone(1174.66, 0.1, 'triangle', 0.09, 0);
    this.playTone(1760, 0.26, 'sine', 0.1, 0.075);
    this.playTone(2637.02, 0.22, 'sine', 0.045, 0.095);
  }

  /** Оплата ренты: мягкий нисходящий тон списания */
  rentPaid() {
    this.recordCue('rentPaid');
    this.playTone(392, 0.12, 'triangle', 0.075, 0, 329.63);
    this.playTone(293.66, 0.2, 'sine', 0.075, 0.1, 220);
  }

  /** Оплата налога или штрафа: строгий фискальный аккорд вниз */
  taxPaid() {
    this.recordCue('taxPaid');
    this.playTone(311.13, 0.12, 'sawtooth', 0.05, 0);
    this.playTone(261.63, 0.14, 'sawtooth', 0.05, 0.1);
    this.playTone(196, 0.24, 'triangle', 0.075, 0.2, 164.81);
  }

  /** Открытие карты Шанс / Казна: шелест карты + загадочный перезвон */
  cardDraw() {
    this.recordCue('cardDraw');
    this.playNoiseBurst(0.07, 2200, 1.5, 0.06, 0, 'bandpass');
    this.playTone(587.33, 0.11, 'sine', 0.075, 0.05);
    this.playTone(739.99, 0.12, 'sine', 0.075, 0.11);
    this.playTone(1108.73, 0.2, 'triangle', 0.08, 0.17);
  }

  /** Старт аукциона: двойной удар молотка аукциониста + колокольчик внимания */
  auctionStart() {
    this.recordCue('auctionStart');
    // Double wooden gavel knock
    this.playNoiseBurst(0.04, 820, 3.0, 0.11, 0);
    this.playTone(185, 0.055, 'triangle', 0.1, 0, 105);
    this.playNoiseBurst(0.04, 860, 3.0, 0.11, 0.13);
    this.playTone(195, 0.055, 'triangle', 0.1, 0.13, 110);
    // Attention auction bell
    this.playTone(880, 0.24, 'sine', 0.09, 0.25);
    this.playTone(1318.51, 0.26, 'sine', 0.07, 0.27);
  }

  /** Повышение ставки на аукционе: чёткий клик с повышением тона по мере торгов */
  auctionBid(bidStep = 1) {
    this.recordCue('auctionBid');
    const clamped = Math.min(10, Math.max(0, bidStep));
    const baseFreq = 480 + clamped * 44;
    this.playNoiseBurst(0.025, 1600, 3, 0.05, 0);
    this.playTone(baseFreq, 0.08, 'triangle', 0.085, 0);
    this.playTone(baseFreq * 1.25, 0.12, 'sine', 0.09, 0.055);
  }

  /** Пас на аукционе: приглушённый отбой */
  auctionPass() {
    this.recordCue('auctionPass');
    this.playTone(310, 0.09, 'triangle', 0.06, 0, 220);
  }

  /** Выигрыш в аукционе: «Продано!» — тройной удар молотка + триумфальная фанфара */
  auctionWin() {
    this.recordCue('auctionWin');
    // Triple gavel slam: Going once, going twice, SOLD!
    [0, 0.11, 0.22].forEach((d, idx) => {
      const vol = idx === 2 ? 0.13 : 0.095;
      this.playNoiseBurst(0.045, 760 + idx * 70, 2.8, vol, d);
      this.playTone(175 + idx * 14, 0.065, 'triangle', vol, d, 92);
    });
    // Celebratory auction win chord fanfare
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    fanfare.forEach((f, idx) => {
      this.playTone(f, 0.26, idx >= 3 ? 'sine' : 'triangle', 0.105, 0.34 + idx * 0.065);
    });
    this.playTone(2093, 0.28, 'sine', 0.05, 0.6);
  }

  /** Банкротство: драматический нисходящий проигрыш */
  bankruptcy() {
    this.recordCue('bankruptcy');
    this.playTone(311.13, 0.2, 'sawtooth', 0.07, 0, 293.66);
    this.playTone(277.18, 0.22, 'sawtooth', 0.07, 0.2, 261.63);
    this.playTone(246.94, 0.24, 'sawtooth', 0.07, 0.42, 233.08);
    this.playTone(220, 0.48, 'sawtooth', 0.075, 0.66, 146.83);
  }

  /** Смена хода: лёгкий кристальный тик */
  turnChange() {
    this.recordCue('turnChange');
    this.playTone(620, 0.055, 'sine', 0.05, 0, 740);
  }

  cashGain() {
    this.recordCue('cashGain');
    this.playTone(587.33, 0.11, 'triangle', 0.09, 0);
    this.playTone(880, 0.18, 'triangle', 0.1, 0.08);
  }

  alertSting() {
    this.recordCue('alertSting');
    this.playTone(260, 0.14, 'sawtooth', 0.06, 0);
    this.playTone(195, 0.22, 'sawtooth', 0.06, 0.11);
  }

  rareCombo(type: RareComboType) {
    this.recordCue('rareCombo');
    if (type === 'double_six') {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        this.playTone(f, 0.22, 'triangle', 0.1, i * 0.065);
      });
    } else if (type === 'double_one') {
      [440, 554.37, 659.25, 880].forEach((f, i) => {
        this.playTone(f, 0.18, 'sine', 0.09, i * 0.07);
      });
    } else if (type === 'triple_double') {
      this.enterJail();
    } else {
      [493.88, 739.99, 987.77].forEach((f, i) => {
        this.playTone(f, 0.16, 'triangle', 0.08, i * 0.06);
      });
    }
  }

  victory() {
    this.recordCue('victory');
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.28, 'triangle', 0.11, idx * 0.09);
    });
  }

  /** Автоматический проигрыватель уникального звука по событию игрового движка */
  playGameEvent(event: GameSoundEvent, localPlayerId?: string): SoundCueName {
    const cue = resolveSoundCueForGameEvent(event, localPlayerId);
    switch (cue) {
      case 'buyProperty':
        this.buyProperty();
        break;
      case 'monopolyComplete':
        this.monopolyComplete();
        break;
      case 'buildHouse':
        this.buildHouse();
        break;
      case 'buildHotel':
        this.buildHotel();
        break;
      case 'mortgageProperty':
        this.mortgageProperty();
        break;
      case 'redeemProperty':
        this.redeemProperty();
        break;
      case 'enterJail':
        this.enterJail();
        break;
      case 'exitJail':
        this.exitJail();
        break;
      case 'incomeGain':
        this.incomeGain();
        break;
      case 'rentReceived':
        this.rentReceived();
        break;
      case 'rentPaid':
        this.rentPaid();
        break;
      case 'taxPaid':
        this.taxPaid();
        break;
      case 'cardDraw':
        this.cardDraw();
        break;
      case 'auctionStart':
        this.auctionStart();
        break;
      case 'auctionBid':
        this.auctionBid(event.step ?? 1);
        break;
      case 'auctionPass':
        this.auctionPass();
        break;
      case 'auctionWin':
        this.auctionWin();
        break;
      case 'bankruptcy':
        this.bankruptcy();
        break;
      case 'turnChange':
        this.turnChange();
        break;
      default:
        this.click();
        break;
    }
    return cue;
  }
}

export const soundFX = new SoundSynth();

export type { GameSoundEffectType, GameSoundEvent };
