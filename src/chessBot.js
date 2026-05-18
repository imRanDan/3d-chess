const PIECE_VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

const DEPTH = { easy: 1, medium: 2, hard: 3 };

export function depthForDifficulty(difficulty) {
  return DEPTH[difficulty] ?? DEPTH.medium;
}

function evaluate(chess) {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -100000 : 100000;
  }
  if (chess.isStalemate() || chess.isDraw()) return 0;

  let score = 0;
  for (const row of chess.board()) {
    for (const piece of row) {
      if (!piece) continue;
      const v = PIECE_VALUE[piece.type] ?? 0;
      score += piece.color === 'w' ? v : -v;
    }
  }

  const moves = chess.moves().length;
  score += (chess.turn() === 'w' ? moves : -moves) * 3;

  return score;
}

function search(chess, depth, alpha, beta) {
  if (depth === 0 || chess.isGameOver()) {
    return evaluate(chess);
  }

  const moves = chess.moves({ verbose: true });
  const maximizing = chess.turn() === 'w';

  if (maximizing) {
    let best = -Infinity;
    for (const move of moves) {
      chess.move(moveToUci(move));
      const score = search(chess, depth - 1, alpha, beta);
      chess.undo();
      best = Math.max(best, score);
      alpha = Math.max(alpha, score);
      if (beta <= alpha) break;
    }
    return best;
  }

  let best = Infinity;
  for (const move of moves) {
    chess.move(moveToUci(move));
    const score = search(chess, depth - 1, alpha, beta);
    chess.undo();
    best = Math.min(best, score);
    beta = Math.min(beta, score);
    if (beta <= alpha) break;
  }
  return best;
}

function moveToUci(move) {
  if (move.promotion) {
    return { from: move.from, to: move.to, promotion: 'q' };
  }
  return { from: move.from, to: move.to };
}

export function pickBotMove(chess, difficulty) {
  const depth = depthForDifficulty(difficulty);
  const moves = chess.moves({ verbose: true });
  if (!moves.length) return null;

  const isWhite = chess.turn() === 'w';
  let bestScore = isWhite ? -Infinity : Infinity;
  let candidates = [];

  for (const move of moves) {
    chess.move(moveToUci(move));
    const score = search(chess, depth - 1, -Infinity, Infinity);
    chess.undo();

    const better = isWhite ? score > bestScore : score < bestScore;
    if (better) {
      bestScore = score;
      candidates = [move];
    } else if (score === bestScore) {
      candidates.push(move);
    }
  }

  return candidates[Math.floor(Math.random() * candidates.length)];
}
