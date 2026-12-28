import { BANDS } from "@/lib/markets/mood";
import styles from "./markets.module.css";

// Blue to orange with a grey middle. Not red and green: greed is not "good" and fear is not "bad".
const COLOURS = ["#5b8def", "#43639f", "#5b606b", "#96603a", "#d9813f"];
const R = 88;
const CX = 110;
const CY = 104;

function at(score: number, r = R): [number, number] {
  const a = Math.PI * (1 - score / 100);
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)];
}

export function Gauge({ score, rating }: { score: number; rating: string }) {
  const [mx, my] = at(score);
  return (
    <figure className={styles.gauge}>
      <svg viewBox="0 0 220 126" width="100%" role="img" aria-label={`Market mood: ${score} out of 100, ${rating}`}>
        {BANDS.map((b, i) => {
          // A small gap between bands.
          const [x1, y1] = at(b.from + (i > 0 ? 0.4 : 0));
          const [x2, y2] = at(b.to - (i < BANDS.length - 1 ? 0.4 : 0));
          return (
            <path key={b.rating} d={`M${x1} ${y1}A${R} ${R} 0 0 1 ${x2} ${y2}`} fill="none" stroke={COLOURS[i]} strokeWidth="12">
              <title>{`${b.rating}: ${b.from} to ${b.to}`}</title>
            </path>
          );
        })}
        <circle cx={mx} cy={my} r="9" fill="var(--text)" stroke="var(--card)" strokeWidth="3" />
        <text x={CX - R} y="122" textAnchor="middle" className={styles.end}>Fear</text>
        <text x={CX + R} y="122" textAnchor="middle" className={styles.end}>Greed</text>
      </svg>
      <figcaption className={styles.reading}>
        <span className={styles.score}>{score}</span>
        <span className={styles.rating}>{rating}</span>
      </figcaption>
    </figure>
  );
}
