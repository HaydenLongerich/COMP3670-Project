import { useEffect, useState } from 'react';
import type { Seat, SosLetter } from '@group22/shared';
import type { BoardProps } from '../boards';
import './sos.css';

/** Live SOS: pick S or O, then click an empty square. Each SOS is struck through in its maker's colour. */
export default function SosBoard({ view, table, over, winner, send }: BoardProps<'sos'>) {
  const you = table.you;
  const them: Seat = you === 0 ? 1 : 0;
  const name = (seat: Seat) => table.players[seat]?.user.username ?? `Player ${seat + 1}`;
  const yourTurn = !over && view.turn === you;
  const [letter, setLetter] = useState<SosLetter>('S');
  const n = view.squares;

  // S and O on the keyboard switch the letter.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
      const key = event.key.toUpperCase();
      if (key === 'S' || key === 'O') setLetter(key);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  let status: string;
  if (over) {
    status = winner === you ? 'You win!' : winner === them ? `${name(them)} wins` : "It's a draw!";
  } else if (yourTurn) {
    const again = view.last !== null && view.writer[view.last] === you;
    status = again ? 'SOS! Go again.' : 'Your turn: pick a letter, then a square.';
  } else {
    status = `Waiting for ${name(them)}...`;
  }

  const rule =
    view.options.mode === 'first'
      ? 'First SOS wins.'
      : `Most SOSs when the grid is full wins.${view.options.bonus ? ' Making an SOS gives you another turn.' : ''}`;

  const center = (i: number) => ({ x: (i % n) + 0.5, y: Math.floor(i / n) + 0.5 });

  const player = (seat: Seat) => (
    <div className={`sos-player seat${seat} ${!over && view.turn === seat ? 'to-move' : ''}`}>
      <span className="who" title={name(seat)}>
        {seat === you ? 'You' : name(seat)}
      </span>
      <span className="points">{view.score[seat]}</span>
      <span className="note">{seat === view.first ? 'went first' : 'went second'}</span>
    </div>
  );

  return (
    <div className="sos live">
      <div className="sos-top">
        {player(you)}
        <div className="sos-middle">
          <p id="status" className={over ? 'done' : ''}>
            {status}
          </p>
          <p className="rule">{rule}</p>
          <div className="letter-pick" role="radiogroup" aria-label="Letter to write">
            {(['S', 'O'] as const).map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={letter === l}
                className={letter === l ? 'chosen' : ''}
                disabled={over}
                onClick={() => setLetter(l)}
              >
                {l}
              </button>
            ))}
          </div>
          <p className="hint">Press S or O on your keyboard to switch.</p>
        </div>
        {player(them)}
      </div>

      <div className={`sos-grid size-${view.options.size} ${yourTurn ? 'your-turn' : ''}`}>
        <div className="cells" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
          {view.board.map((cell, square) => {
            const writer = view.writer[square];
            return (
              <button
                key={square}
                type="button"
                className={[
                  'cell',
                  cell ? `filled seat${writer}` : '',
                  view.last === square ? 'last' : '',
                ].join(' ')}
                data-ghost={cell ? undefined : letter}
                aria-label={`Row ${Math.floor(square / n) + 1}, column ${(square % n) + 1}${cell ? `: ${cell}` : ''}`}
                disabled={!yourTurn || cell !== null}
                onClick={() => send({ square, letter })}
              >
                {cell ?? ''}
              </button>
            );
          })}
        </div>
        <svg className="strikes" viewBox={`0 0 ${n} ${n}`} aria-hidden="true">
          {view.lines.map((line, i) => {
            const a = center(line.cells[0]);
            const b = center(line.cells[2]);
            return (
              <line
                key={i}
                className={`strike seat${line.seat}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}
