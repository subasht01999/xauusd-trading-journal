import type { Direction } from '../types/trade';

export type TfBias = 'UP' | 'DOWN';
export type RuleSeverity = 'RED' | 'ORANGE' | 'YELLOW' | 'GREEN';

export interface TimeframeBiases {
  tf4H: TfBias;
  tf1H: TfBias;
  tf15m: TfBias;
  tf5m: TfBias;
  tf3m: TfBias;
  tf1m: TfBias;
}

export interface DirectionEvaluation {
  severity: RuleSeverity;
  badge: string;
  title: string;
  logic: string;
  alignedCount: number;
}

export const DEFAULT_TIMEFRAMES: TimeframeBiases = {
  tf4H: 'UP',
  tf1H: 'UP',
  tf15m: 'UP',
  tf5m: 'UP',
  tf3m: 'UP',
  tf1m: 'UP',
};

export function evaluateDirectionAlignment(
  interestedDirection: Direction,
  tf: TimeframeBiases
): DirectionEvaluation {
  const target: TfBias = interestedDirection === 'Long' ? 'UP' : 'DOWN';
  const opp: TfBias = target === 'UP' ? 'DOWN' : 'UP';
  const dirWord = interestedDirection === 'Long' ? 'Buy' : 'Sell';
  const oppBiasWord = target === 'UP' ? 'Bearish' : 'Bullish';
  const targetBiasWord = target === 'UP' ? 'bullish' : 'bearish';
  const oppZoneWord = target === 'UP' ? 'premium' : 'discount';
  const extremumWord = target === 'UP' ? 'bottom' : 'top';
  const pushDirWord = target === 'UP' ? 'down' : 'up';

  const tfList: TfBias[] = [
    tf.tf4H,
    tf.tf1H,
    tf.tf15m,
    tf.tf5m,
    tf.tf3m,
    tf.tf1m,
  ];
  const alignedCount = tfList.filter((b) => b === target).length;

  const is4HAligned = tf.tf4H === target;
  const is1HAligned = tf.tf1H === target;
  const is15mAligned = tf.tf15m === target;
  const is5mAligned = tf.tf5m === target;
  const is3mAligned = tf.tf3m === target;
  const is1mAligned = tf.tf1m === target;
  const isLtf5m3mAligned = is5mAligned && is3mAligned;

  // Rule 1: 4H=O, 1H=O, 15m=O, 5m/3m=Any -> RED (Hard Warning)
  if (!is4HAligned && !is1HAligned && !is15mAligned) {
    return {
      severity: 'RED',
      badge: 'RED (Hard Warning)',
      title: `CRITICAL: Counter-Trend ${dirWord}`,
      logic:
        'Fighting the entire institutional stack. High probability of getting swept.',
      alignedCount,
    };
  }

  // Rule 2: 4H=O, 1H=O, 15m=T, 5m/3m=T -> ORANGE (Caution)
  if (!is4HAligned && !is1HAligned && is15mAligned && isLtf5m3mAligned) {
    return {
      severity: 'ORANGE',
      badge: 'ORANGE (Caution)',
      title: 'PULLBACK ONLY: Tight TP',
      logic: `HTF is ${oppBiasWord.toLowerCase()}; 15m/5m is just a retracement into a 1H/4H ${oppZoneWord} zone.`,
      alignedCount,
    };
  }

  // Rule 3: 4H=O, 1H=T, 15m=O, 5m/3m=T -> YELLOW (Chop)
  if (!is4HAligned && is1HAligned && !is15mAligned && isLtf5m3mAligned) {
    return {
      severity: 'YELLOW',
      badge: 'YELLOW (Chop)',
      title: 'WARNING: HTF Conflict / Chop',
      logic:
        '4H and 1H disagree, and 15m is fighting 1H. Low-probability whipsaw zone.',
      alignedCount,
    };
  }

  // Rule 4: 4H=T, 1H=O, 15m=O, 5m/3m=T -> YELLOW (Wait)
  if (is4HAligned && !is1HAligned && !is15mAligned && isLtf5m3mAligned) {
    return {
      severity: 'YELLOW',
      badge: 'YELLOW (Wait)',
      title: 'WAIT: 15m Not Aligned',
      logic: `4H is ${targetBiasWord}, but 1H and 15m are still pushing ${pushDirWord}. Wait for a 15m flip.`,
      alignedCount,
    };
  }

  // Rule 5: 4H=T, 1H=T, 15m=O, 5m/3m=T -> YELLOW (Early)
  if (is4HAligned && is1HAligned && !is15mAligned && isLtf5m3mAligned) {
    return {
      severity: 'YELLOW',
      badge: 'YELLOW (Early)',
      title: `EARLY: 15m Still ${oppBiasWord}`,
      logic: `Trying to catch the exact ${extremumWord} before the 15m structure confirms the turn.`,
      alignedCount,
    };
  }

  // Rule 6: 4H=T, 1H=T, 15m=T, 5m/3m=T -> GREEN (Cleared)
  if (is4HAligned && is1HAligned && is15mAligned && isLtf5m3mAligned) {
    return {
      severity: 'GREEN',
      badge: 'GREEN (Cleared)',
      title: `ALIGNED: Valid ${dirWord}`,
      logic: is1mAligned
        ? 'Full fractal alignment across all timeframes (4H, 1H, 15m, 5m, 3m & 1m).'
        : '4H, 1H, 15m, 5m & 3m aligned. Watch 1m for final entry trigger.',
      alignedCount,
    };
  }

  // Additional combination: 4H=O, 1H=T, 15m=T, 5m/3m=T
  if (!is4HAligned && is1HAligned && is15mAligned && isLtf5m3mAligned) {
    return {
      severity: 'ORANGE',
      badge: 'ORANGE (Caution)',
      title: `COUNTER-4H: 1H & 15m ${dirWord}`,
      logic: `1H, 15m & 5m/3m are ${targetBiasWord}, but 4H is still ${opp}. Target 4H liquidity / tight TP.`,
      alignedCount,
    };
  }

  // Fallback when 5m and/or 3m are not aligned with the interested direction
  return {
    severity: 'YELLOW',
    badge: 'YELLOW (LTF Wait)',
    title: 'WAIT: 5m / 3m Not Aligned',
    logic: `5m or 3m is still ${oppBiasWord.toLowerCase()}. Wait for both 5m and 3m to align ${target} before ${dirWord.toLowerCase()} entry.`,
    alignedCount,
  };
}
