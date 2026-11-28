import { useCallback } from 'react';
import { usePet } from '@/state/pet';
import { useGarden } from '@/state/garden';
import { gameScore, type Game } from '@/pet/garden';

export type GameResult = { stars: number; best: number; newBest: boolean };

/** End a game: Kin gets joy and xp, you get moon stars, and the best score is kept. */
export function useFinishGame() {
  return useCallback((game: Game, points: number): GameResult => {
    const before = useGarden.getState().best[game] ?? 0;
    usePet.getState().play(gameScore(game, points));
    const stars = useGarden.getState().finishGame(game, points);
    return { stars, best: Math.max(before, points), newBest: points > before };
  }, []);
}
