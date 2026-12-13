const FLAKE_SEED = 20261122
const FLAKE_COUNT = 40

// Два оттенка: белые снежинки и «менее белые» — светлая поверхность #F6F7FC.
const SNOW_TONES = [
  { color: '#ffffff', weight: 0.65 },
  { color: '#f6f7fc', weight: 0.35 },
]

// Детерминированный генератор: рисунок снега одинаков при каждом рендере
// и не «прыгает» при переключении экранов и обновлении страницы.
function mulberry32(seed) {
  let value = seed >>> 0
  return () => {
    value = (value + 0x6d2b79f5) >>> 0
    let t = value
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const FLAKES = (() => {
  const random = mulberry32(FLAKE_SEED)

  const toneFor = (value) => {
    let edge = 0
    for (const tone of SNOW_TONES) {
      edge += tone.weight
      if (value < edge) return tone.color
    }
    return SNOW_TONES[SNOW_TONES.length - 1].color
  }

  return Array.from({ length: FLAKE_COUNT }, (_, index) => {
    // Каждый четвёртый — крупный расфокусированный «боке»: он даёт глубину.
    const bokeh = index % 4 === 3
    const size = bokeh ? 10 + random() * 8 : 3.5 + random() * 3.5
    const duration = bokeh ? 24 + random() * 10 : 16 + random() * 14

    return {
      id: index,
      left: 2 + random() * 96,
      size,
      duration,
      // Отрицательная задержка: к моменту первого кадра снег уже идёт.
      delay: -random() * duration,
      drift: (random() - 0.5) * 160,
      blur: bokeh ? 1.4 + random() * 0.8 : 0,
      color: toneFor(random()),
    }
  })
})()

export default function SnowBackground() {
  return (
    <div className="page-bg" aria-hidden="true">
      {FLAKES.map((flake) => (
        <span
          key={flake.id}
          className="snowflake"
          style={{
            '--snow-left': `${flake.left.toFixed(2)}%`,
            '--snow-size': `${flake.size.toFixed(1)}px`,
            '--snow-duration': `${flake.duration.toFixed(2)}s`,
            '--snow-delay': `${flake.delay.toFixed(2)}s`,
            '--snow-drift': `${flake.drift.toFixed(1)}px`,
            '--snow-color': flake.color,
            filter: flake.blur ? `blur(${flake.blur}px)` : undefined,
          }}
        />
      ))}
    </div>
  )
}
