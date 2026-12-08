import { useEffect, useState } from 'react'

const stars = [
  [5, 13, 1], [12, 31, 4], [19, 8, 7], [24, 72, 2], [30, 43, 6], [36, 17, 3],
  [42, 84, 8], [48, 28, 5], [54, 59, 2], [60, 11, 9], [66, 75, 4], [72, 37, 1],
  [78, 19, 6], [84, 63, 3], [91, 29, 8], [96, 81, 5], [8, 91, 7], [16, 55, 2],
  [27, 24, 9], [33, 91, 4], [45, 49, 1], [57, 91, 6], [69, 5, 3], [75, 89, 8],
  [88, 46, 5], [94, 12, 2],
]

function AnimatedBackground({ intensity = 'full' }) {
  const [isVisible, setIsVisible] = useState(() => !document.hidden)

  useEffect(() => {
    const updateVisibility = () => setIsVisible(!document.hidden)
    document.addEventListener('visibilitychange', updateVisibility)
    return () => document.removeEventListener('visibilitychange', updateVisibility)
  }, [])

  return (
    <div
      className="animated-background"
      data-intensity={intensity}
      data-paused={!isVisible}
      aria-hidden="true"
    >
      <div className="background-conic-glow" />
      <div className="background-aurora" />
      <div className="background-grid" />
      <div className="background-orbs">
        <span className="background-orb background-orb-one" />
        <span className="background-orb background-orb-two" />
        <span className="background-orb background-orb-three" />
        <span className="background-orb background-orb-four" />
        <span className="background-orb background-orb-five" />
        <span className="background-orb background-orb-six" />
      </div>
      <div className="background-bubbles">
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="background-stars">
        {stars.map(([x, y, delay], index) => (
          <span
            key={index}
            className="background-star"
            style={{ left: `${x}%`, top: `${y}%`, animationDelay: `-${delay}s` }}
          />
        ))}
      </div>
    </div>
  )
}

export default AnimatedBackground
