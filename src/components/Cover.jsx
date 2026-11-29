import Network from './Network'
import { MONTHS } from '../lib/constants'
import logoIcise from '../assets/logo-icise.svg'
import logoScu from '../assets/logo-scu.svg'

export default function Cover({ go }) {
  const full = MONTHS[11]
  return (
    <section className="page cover">
      <div className="cover-top">
        <img src={logoIcise} alt="ICISE" className="logo-icise" />
        <img src={logoScu} alt="Sabaragamuwa University (SCU)" className="logo-scu" />
      </div>

      <div className="cover-body">
        <div className="cover-text">
          <p className="eyebrow">ICISE RESEARCH CALENDAR</p>
          <h1 className="cover-year">2027</h1>
          <p className="cover-lede">
            Twelve months, twelve steps of the research cycle: from the first question to the final presentation.
          </p>
          <button className="pill" onClick={() => go(1)}>
            <span className="pill-dot">↻</span> THE CONVERGENCE ERA
          </button>
          <button className="link-btn" onClick={() => go(1)}>Open January →</button>
        </div>

        <div className="cover-ring">
          <div className="cover-net">
            <Network data={full} square label="The 12-step research cycle network" />
          </div>
          <div className="cover-badge" aria-hidden="true">
            <strong>12</strong>
            <span>STEPS</span>
          </div>
          {MONTHS.map((m, i) => {
            const a = (i / 12) * Math.PI * 2 - Math.PI / 2
            return (
              <button
                key={m.step}
                className="ring-step"
                style={{ left: `${50 + Math.cos(a) * 46}%`, top: `${50 + Math.sin(a) * 46}%`, animationDelay: `${0.6 + i * 0.08}s` }}
                onClick={() => go(i + 1)}
                title={`${m.name}: ${m.tipTitle}`}
              >
                <span className="ring-dot" />
                {m.step}
              </button>
            )
          })}
        </div>
      </div>

      <footer className="cover-foot">
        <span>icise.scu.lk</span>
        <span>The Convergence Era: AI for Sustainable, Intelligent, and Inclusive Futures</span>
      </footer>
    </section>
  )
}
